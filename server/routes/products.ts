import crypto from 'crypto';
import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { z } from 'zod';
import { type AuthRequest, optionalAuth, requireAuth, requireVerifiedStudent } from '../auth.ts';
import { db } from '../db.ts';

export const productsRouter = Router();

const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, and WebP product images are allowed.'));
    }
  },
});

const productSchema = z.object({
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(140),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2500),
  categoryId: z.string().trim().min(1),
  sellingPrice: z.coerce.number().int().min(0).max(500000),
  originalPrice: z.coerce.number().int().min(0).max(1000000).nullable().optional(),
  condition: z.enum(['Brand New', 'Like New', 'Good', 'Fair']),
  productType: z.enum(['Sell', 'Exchange', 'Donate']),
  images: z.array(z.string().trim().min(1).max(500)).max(8, 'Maximum 8 images allowed'),
  contactPreference: z.enum(['Chat Only', 'Chat & Phone']).default('Chat Only'),
  availability: z.string().trim().min(2).max(80).default('Campus Pickup'),
  status: z.enum(['draft', 'active', 'paused', 'sold']).default('active'),
});

// Public categories list with active counts
productsRouter.get('/categories', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.slug, c.description, c.sortOrder,
              COUNT(p.id) as activeCount
       FROM categories c
       LEFT JOIN products p ON p.categoryId = c.id AND p.status = 'active'
       GROUP BY c.id
       ORDER BY c.sortOrder ASC, c.name ASC`
    )
    .all();
  res.json({ categories: rows });
});

// Secure image upload (verified students & admins)
productsRouter.post('/upload', requireVerifiedStudent, (req, res) => {
  upload.array('images', 8)(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Image upload failed' });
      return;
    }
    const files = (req.files as Express.Multer.File[]) || [];
    const urls = files.map((f) => `/uploads/${f.filename}`);
    res.status(201).json({ urls });
  });
});

// Featured homepage collections (all backed by real DB queries)
productsRouter.get('/products/featured', optionalAuth, (req: AuthRequest, res) => {
  const viewerId = req.user?.id || null;

  const baseSelect = `
    SELECT p.id, p.title, p.description, p.categoryId, c.name as categoryName, c.slug as categorySlug,
           p.sellingPrice, p.originalPrice, p.condition, p.productType, p.images,
           p.contactPreference, p.availability, p.status, p.viewsCount, p.createdAt, p.updatedAt,
           u.id as sellerId, u.fullName as sellerName, u.branch as sellerBranch,
           u.admissionYear as sellerAdmissionYear, u.verificationStatus as sellerVerificationStatus,
           COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.sellerId = u.id), 0) as sellerRating,
           (SELECT COUNT(*) FROM reviews r WHERE r.sellerId = u.id) as sellerReviewCount,
           CASE WHEN ? IS NOT NULL AND EXISTS (SELECT 1 FROM wishlists w WHERE w.userId = ? AND w.productId = p.id) THEN 1 ELSE 0 END as isWishlisted
    FROM products p
    JOIN categories c ON c.id = p.categoryId
    JOIN users u ON u.id = p.sellerId
    WHERE u.accountStatus = 'active'
  `;

  const mapRows = (rows: any[]) =>
    rows.map((r) => ({
      ...r,
      images: JSON.parse(r.images || '[]'),
      isWishlisted: Boolean(r.isWishlisted),
      sellerRating: Number(Number(r.sellerRating).toFixed(1)),
    }));

  const recent = mapRows(
    db.prepare(`${baseSelect} AND p.status = 'active' ORDER BY p.createdAt DESC LIMIT 8`).all(viewerId, viewerId)
  );
  const trending = mapRows(
    db.prepare(`${baseSelect} AND p.status = 'active' ORDER BY p.viewsCount DESC, p.createdAt DESC LIMIT 4`).all(viewerId, viewerId)
  );
  const donations = mapRows(
    db
      .prepare(`${baseSelect} AND p.status = 'active' AND p.productType = 'Donate' ORDER BY p.createdAt DESC LIMIT 4`)
      .all(viewerId, viewerId)
  );
  const recentlySold = mapRows(
    db.prepare(`${baseSelect} AND p.status = 'sold' ORDER BY p.updatedAt DESC LIMIT 4`).all(viewerId, viewerId)
  );

  const settingsRows = db.prepare(`SELECT key, value FROM platform_settings`).all() as { key: string; value: string }[];
  const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));

  res.json({ recent, trending, donations, recentlySold, settings });
});

// Full product discovery with search, filters, sorting, and pagination
productsRouter.get('/products', optionalAuth, (req: AuthRequest, res) => {
  const viewerId = req.user?.id || null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const condition = typeof req.query.condition === 'string' ? req.query.condition.trim() : '';
  const productType = typeof req.query.productType === 'string' ? req.query.productType.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'active';
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(24, Math.max(1, Number(req.query.limit || 12)));
  const offset = (page - 1) * limit;

  const where: string[] = [`u.accountStatus = 'active'`];
  const params: unknown[] = [];

  if (status === 'sold') {
    where.push(`p.status = 'sold'`);
  } else {
    where.push(`p.status = 'active'`);
  }

  if (q) {
    where.push(`(p.title LIKE ? OR p.description LIKE ? OR c.name LIKE ?)`);
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (category && category !== 'all') {
    where.push(`(c.slug = ? OR c.id = ?)`);
    params.push(category, category);
  }
  if (condition && condition !== 'all') {
    where.push(`p.condition = ?`);
    params.push(condition);
  }
  if (productType && productType !== 'all') {
    where.push(`p.productType = ?`);
    params.push(productType);
  }
  if (minPrice !== null && !Number.isNaN(minPrice)) {
    where.push(`p.sellingPrice >= ?`);
    params.push(minPrice);
  }
  if (maxPrice !== null && !Number.isNaN(maxPrice)) {
    where.push(`p.sellingPrice <= ?`);
    params.push(maxPrice);
  }

  let orderBy = `p.createdAt DESC`;
  if (sort === 'price_asc') orderBy = `p.sellingPrice ASC, p.createdAt DESC`;
  if (sort === 'price_desc') orderBy = `p.sellingPrice DESC, p.createdAt DESC`;
  if (sort === 'popular') orderBy = `p.viewsCount DESC, p.createdAt DESC`;

  const whereSql = where.join(' AND ');

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) as total
       FROM products p
       JOIN categories c ON c.id = p.categoryId
       JOIN users u ON u.id = p.sellerId
       WHERE ${whereSql}`
    )
    .get(...params) as { total: number };

  const rows = db
    .prepare(
      `SELECT p.id, p.title, p.description, p.categoryId, c.name as categoryName, c.slug as categorySlug,
              p.sellingPrice, p.originalPrice, p.condition, p.productType, p.images,
              p.contactPreference, p.availability, p.status, p.viewsCount, p.createdAt, p.updatedAt,
              u.id as sellerId, u.fullName as sellerName, u.branch as sellerBranch,
              u.admissionYear as sellerAdmissionYear, u.verificationStatus as sellerVerificationStatus,
              COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.sellerId = u.id), 0) as sellerRating,
              (SELECT COUNT(*) FROM reviews r WHERE r.sellerId = u.id) as sellerReviewCount,
              CASE WHEN ? IS NOT NULL AND EXISTS (SELECT 1 FROM wishlists w WHERE w.userId = ? AND w.productId = p.id) THEN 1 ELSE 0 END as isWishlisted
       FROM products p
       JOIN categories c ON c.id = p.categoryId
       JOIN users u ON u.id = p.sellerId
       WHERE ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`
    )
    .all(viewerId, viewerId, ...params, limit, offset) as any[];

  res.json({
    products: rows.map((r) => ({
      ...r,
      images: JSON.parse(r.images || '[]'),
      isWishlisted: Boolean(r.isWishlisted),
      sellerRating: Number(Number(r.sellerRating).toFixed(1)),
    })),
    pagination: {
      page,
      limit,
      total: totalRow.total,
      totalPages: Math.max(1, Math.ceil(totalRow.total / limit)),
    },
  });
});

// My listings (student dashboard)
productsRouter.get('/products/mine', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, c.name as categoryName, c.slug as categorySlug,
              (SELECT COUNT(*) FROM wishlists w WHERE w.productId = p.id) as wishlistCount,
              (SELECT COUNT(*) FROM offers o WHERE o.productId = p.id AND o.status = 'pending') as pendingOffersCount
       FROM products p
       JOIN categories c ON c.id = p.categoryId
       WHERE p.sellerId = ? AND p.status != 'removed'
       ORDER BY p.updatedAt DESC`
    )
    .all(req.user!.id) as any[];

  res.json({
    products: rows.map((r) => ({
      ...r,
      images: JSON.parse(r.images || '[]'),
    })),
  });
});

// Product details (never exposes private enrollmentNumber or personal email)
productsRouter.get('/products/:id', optionalAuth, (req: AuthRequest, res) => {
  const viewerId = req.user?.id || null;
  const row = db
    .prepare(
      `SELECT p.id, p.title, p.description, p.categoryId, c.name as categoryName, c.slug as categorySlug,
              p.sellingPrice, p.originalPrice, p.condition, p.productType, p.images,
              p.contactPreference, p.availability, p.status, p.viewsCount, p.createdAt, p.updatedAt,
              u.id as sellerId, u.fullName as sellerName, u.branch as sellerBranch,
              u.admissionYear as sellerAdmissionYear, u.verificationStatus as sellerVerificationStatus,
              u.profilePicture as sellerProfilePicture,
              CASE WHEN ? IS NOT NULL AND p.contactPreference = 'Chat & Phone' THEN u.phone ELSE NULL END as sellerPhone,
              COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.sellerId = u.id), 0) as sellerRating,
              (SELECT COUNT(*) FROM reviews r WHERE r.sellerId = u.id) as sellerReviewCount,
              CASE WHEN ? IS NOT NULL AND EXISTS (SELECT 1 FROM wishlists w WHERE w.userId = ? AND w.productId = p.id) THEN 1 ELSE 0 END as isWishlisted
       FROM products p
       JOIN categories c ON c.id = p.categoryId
       JOIN users u ON u.id = p.sellerId
       WHERE p.id = ? AND p.status != 'removed'`
    )
    .get(viewerId, viewerId, viewerId, req.params.id) as any;

  if (!row) {
    res.status(404).json({ error: 'Product listing not found.' });
    return;
  }

  db.prepare(`UPDATE products SET viewsCount = viewsCount + 1 WHERE id = ?`).run(row.id);

  const reviews = db
    .prepare(
      `SELECT r.id, r.rating, r.comment, r.createdAt, u.fullName as reviewerName, u.branch as reviewerBranch
       FROM reviews r
       JOIN users u ON u.id = r.reviewerId
       WHERE r.sellerId = ?
       ORDER BY r.createdAt DESC
       LIMIT 10`
    )
    .all(row.sellerId);

  res.json({
    product: {
      ...row,
      images: JSON.parse(row.images || '[]'),
      isWishlisted: Boolean(row.isWishlisted),
      sellerRating: Number(Number(row.sellerRating).toFixed(1)),
    },
    reviews,
  });
});

// Create listing (verified students only)
productsRouter.post('/products', requireVerifiedStudent, (req: AuthRequest, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product details' });
    return;
  }

  const data = parsed.data;
  const categoryExists = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(data.categoryId);
  if (!categoryExists) {
    res.status(400).json({ error: 'Selected category does not exist.' });
    return;
  }

  const finalPrice = data.productType === 'Donate' || data.productType === 'Exchange' ? 0 : data.sellingPrice;
  const id = `prod_${crypto.randomUUID().slice(0, 12)}`;

  db.prepare(
    `INSERT INTO products (
      id, sellerId, title, description, categoryId, sellingPrice, originalPrice,
      condition, productType, images, contactPreference, availability, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.id,
    data.title,
    data.description,
    data.categoryId,
    finalPrice,
    data.originalPrice ?? null,
    data.condition,
    data.productType,
    JSON.stringify(data.images),
    data.contactPreference,
    data.availability,
    data.status
  );

  const created = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id) as any;
  res.status(201).json({
    product: { ...created, images: JSON.parse(created.images || '[]') },
  });
});

// Update listing (owner or admin)
productsRouter.patch('/products/:id', requireAuth, (req: AuthRequest, res) => {
  const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(req.params.id) as any;
  if (!existing || existing.status === 'removed') {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }

  const isAdmin = req.user!.role === 'admin' || req.user!.role === 'super_admin';
  if (existing.sellerId !== req.user!.id && !isAdmin) {
    res.status(403).json({ error: 'You do not have permission to edit this listing.' });
    return;
  }

  const partialSchema = productSchema.partial();
  const parsed = partialSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload' });
    return;
  }

  const d = parsed.data;
  const nextType = d.productType ?? existing.productType;
  const nextPrice =
    nextType === 'Donate' || nextType === 'Exchange'
      ? 0
      : d.sellingPrice !== undefined
      ? d.sellingPrice
      : existing.sellingPrice;

  db.prepare(
    `UPDATE products SET
      title = ?, description = ?, categoryId = ?, sellingPrice = ?, originalPrice = ?,
      condition = ?, productType = ?, images = ?, contactPreference = ?, availability = ?,
      status = ?, updatedAt = datetime('now')
     WHERE id = ?`
  ).run(
    d.title ?? existing.title,
    d.description ?? existing.description,
    d.categoryId ?? existing.categoryId,
    nextPrice,
    d.originalPrice !== undefined ? d.originalPrice : existing.originalPrice,
    d.condition ?? existing.condition,
    nextType,
    d.images ? JSON.stringify(d.images) : existing.images,
    d.contactPreference ?? existing.contactPreference,
    d.availability ?? existing.availability,
    d.status ?? existing.status,
    existing.id
  );

  const updated = db.prepare(`SELECT * FROM products WHERE id = ?`).get(existing.id) as any;
  res.json({ product: { ...updated, images: JSON.parse(updated.images || '[]') } });
});

// Delete listing (owner or admin)
productsRouter.delete('/products/:id', requireAuth, (req: AuthRequest, res) => {
  const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(req.params.id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }
  const isAdmin = req.user!.role === 'admin' || req.user!.role === 'super_admin';
  if (existing.sellerId !== req.user!.id && !isAdmin) {
    res.status(403).json({ error: 'You do not have permission to delete this listing.' });
    return;
  }

  db.prepare(`UPDATE products SET status = 'removed', updatedAt = datetime('now') WHERE id = ?`).run(existing.id);
  res.json({ success: true });
});
