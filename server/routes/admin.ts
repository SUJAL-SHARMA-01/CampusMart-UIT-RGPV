import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { type AuthRequest, logAdminAudit, requireAdmin, requireSuperAdmin } from '../auth.ts';
import { db } from '../db.ts';

export const adminRouter = Router();

// Marketplace KPI stats & analytics
adminRouter.get('/stats', requireAdmin, (_req, res) => {
  const totalStudents = (
    db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'student'`).get() as { cnt: number }
  ).cnt;
  const verifiedStudents = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'student' AND verificationStatus = 'verified'`)
      .get() as { cnt: number }
  ).cnt;
  const pendingVerification = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM users WHERE role = 'student' AND verificationStatus IN ('pending_otp', 'pending_admin')`
      )
      .get() as { cnt: number }
  ).cnt;
  const suspendedAccounts = (
    db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE accountStatus = 'suspended'`).get() as { cnt: number }
  ).cnt;
  const activeProducts = (
    db.prepare(`SELECT COUNT(*) as cnt FROM products WHERE status = 'active'`).get() as { cnt: number }
  ).cnt;
  const soldProducts = (
    db.prepare(`SELECT COUNT(*) as cnt FROM products WHERE status = 'sold'`).get() as { cnt: number }
  ).cnt;
  const totalListings = (
    db.prepare(`SELECT COUNT(*) as cnt FROM products WHERE status != 'removed'`).get() as { cnt: number }
  ).cnt;
  const reportedListings = (
    db.prepare(`SELECT COUNT(*) as cnt FROM reports WHERE status = 'open'`).get() as { cnt: number }
  ).cnt;

  const popularCategories = db
    .prepare(
      `SELECT c.name, COUNT(p.id) as count
       FROM categories c
       LEFT JOIN products p ON p.categoryId = c.id AND p.status != 'removed'
       GROUP BY c.id
       ORDER BY count DESC
       LIMIT 6`
    )
    .all();

  const activeSellers = db
    .prepare(
      `SELECT u.id, u.fullName, u.branch, u.admissionYear, COUNT(p.id) as listingCount
       FROM users u
       JOIN products p ON p.sellerId = u.id AND p.status != 'removed'
       GROUP BY u.id
       ORDER BY listingCount DESC
       LIMIT 5`
    )
    .all();

  const listingTrends = db
    .prepare(
      `SELECT strftime('%Y-%m', createdAt) as month, COUNT(*) as count
       FROM products
       WHERE status != 'removed'
       GROUP BY month
       ORDER BY month DESC
       LIMIT 6`
    )
    .all();

  const monthlyRegistrations = db
    .prepare(
      `SELECT strftime('%Y-%m', createdAt) as month, COUNT(*) as count
       FROM users
       WHERE role = 'student'
       GROUP BY month
       ORDER BY month DESC
       LIMIT 6`
    )
    .all();

  res.json({
    stats: {
      totalStudents,
      verifiedStudents,
      pendingVerification,
      suspendedAccounts,
      activeProducts,
      soldProducts,
      totalListings,
      reportedListings,
    },
    analytics: {
      popularCategories,
      activeSellers,
      listingTrends,
      monthlyRegistrations,
    },
  });
});

// Student management (search by enrollment number, name, or status)
adminRouter.get('/students', requireAdmin, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const where: string[] = [`1=1`];
  const params: unknown[] = [];

  if (q) {
    where.push(`(enrollmentNumber LIKE ? OR fullName LIKE ? OR branch LIKE ?)`);
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT id, enrollmentNumber, fullName, collegeEmail, email, phone, branch, admissionYear,
              role, verificationStatus, accountStatus, createdAt
       FROM users
       WHERE ${where.join(' AND ')}
       ORDER BY createdAt DESC
       LIMIT 100`
    )
    .all(...params);

  res.json({ students: rows });
});

adminRouter.patch('/students/:id', requireAdmin, (req: AuthRequest, res) => {
  const schema = z.object({
    verificationStatus: z.enum(['pending_otp', 'pending_admin', 'verified', 'rejected']).optional(),
    accountStatus: z.enum(['active', 'suspended']).optional(),
    role: z.enum(['student', 'admin']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update' });
    return;
  }

  const target = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.params.id) as any;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.role === 'super_admin' && req.user!.id !== target.id) {
    res.status(403).json({ error: 'Cannot modify Super Administrator account.' });
    return;
  }
  if (parsed.data.role && req.user!.role !== 'super_admin') {
    res.status(403).json({ error: 'Only Super Administrators can assign or revoke Admin roles.' });
    return;
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE users SET verificationStatus = ?, accountStatus = ?, role = ? WHERE id = ?`
    ).run(
      parsed.data.verificationStatus ?? target.verificationStatus,
      parsed.data.accountStatus ?? target.accountStatus,
      parsed.data.role ?? target.role,
      target.id
    );

    if (parsed.data.verificationStatus === 'verified') {
      db.prepare(`UPDATE student_registry SET verificationDate = datetime('now') WHERE claimedBy = ?`).run(
        target.id
      );
    }

    logAdminAudit(req.user!.id, req.user!.role, 'UPDATE_USER_STATUS', 'user', target.id, parsed.data);
  })();

  const updated = db
    .prepare(
      `SELECT id, enrollmentNumber, fullName, collegeEmail, email, phone, branch, admissionYear,
              role, verificationStatus, accountStatus, createdAt
       FROM users WHERE id = ?`
    )
    .get(target.id);
  res.json({ student: updated });
});

// Student Registry Management + CSV Import
adminRouter.get('/registry', requireAdmin, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const where = q ? `WHERE enrollmentNumber LIKE ? OR officialName LIKE ? OR branch LIKE ?` : '';
  const params = q ? [`%${q}%`, `%${q}%`, `%${q}%`] : [];
  const rows = db
    .prepare(`SELECT * FROM student_registry ${where} ORDER BY createdAt DESC LIMIT 200`)
    .all(...params);
  res.json({ registry: rows });
});

adminRouter.post('/registry/add', requireAdmin, (req: AuthRequest, res) => {
  const schema = z.object({
    enrollmentNumber: z.string().trim().min(6).max(24),
    officialName: z.string().trim().min(2).max(100),
    branch: z.string().trim().min(2).max(100),
    admissionYear: z.coerce.number().int().min(2015).max(2030),
    studentStatus: z.enum(['Active', 'Graduated', 'Suspended']).default('Active'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registry record' });
    return;
  }

  const enr = parsed.data.enrollmentNumber.toUpperCase();
  const id = `reg_${enr}`;
  db.prepare(
    `INSERT INTO student_registry (id, enrollmentNumber, officialName, branch, admissionYear, studentStatus)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(enrollmentNumber) DO UPDATE SET
       officialName = excluded.officialName,
       branch = excluded.branch,
       admissionYear = excluded.admissionYear,
       studentStatus = excluded.studentStatus`
  ).run(id, enr, parsed.data.officialName, parsed.data.branch, parsed.data.admissionYear, parsed.data.studentStatus);

  logAdminAudit(req.user!.id, req.user!.role, 'UPSERT_REGISTRY_RECORD', 'student_registry', enr);
  res.status(201).json({ success: true });
});

adminRouter.post('/registry/import', requireAdmin, (req: AuthRequest, res) => {
  const schema = z.object({
    csvContent: z.string().trim().min(10, 'CSV content is empty').max(500000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid CSV payload' });
    return;
  }

  const lines = parsed.data.csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    res.status(400).json({ error: 'No rows found in CSV.' });
    return;
  }

  const headerParts = lines[0].toLowerCase().split(',').map((h) => h.trim());
  const hasHeader = headerParts.includes('enrollmentnumber') || headerParts.includes('enrollment_number');
  const startIdx = hasHeader ? 1 : 0;

  let imported = 0;
  let skipped = 0;

  const upsert = db.prepare(
    `INSERT INTO student_registry (id, enrollmentNumber, officialName, branch, admissionYear, studentStatus)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(enrollmentNumber) DO UPDATE SET
       officialName = excluded.officialName,
       branch = excluded.branch,
       admissionYear = excluded.admissionYear,
       studentStatus = excluded.studentStatus`
  );

  db.transaction(() => {
    for (let i = startIdx; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      if (cols.length < 4) {
        skipped++;
        continue;
      }
      const enrollmentNumber = cols[0].toUpperCase();
      const officialName = cols[1];
      const branch = cols[2];
      const admissionYear = Number(cols[3]);
      const rawStatus = cols[4] || 'Active';
      const studentStatus = ['Active', 'Graduated', 'Suspended'].includes(rawStatus)
        ? rawStatus
        : 'Active';

      if (!enrollmentNumber || !officialName || !branch || Number.isNaN(admissionYear)) {
        skipped++;
        continue;
      }

      upsert.run(`reg_${enrollmentNumber}`, enrollmentNumber, officialName, branch, admissionYear, studentStatus);
      imported++;
    }

    logAdminAudit(req.user!.id, req.user!.role, 'IMPORT_STUDENT_REGISTRY_CSV', 'student_registry', null, {
      imported,
      skipped,
    });
  })();

  res.status(201).json({ imported, skipped });
});

adminRouter.patch('/registry/:id', requireAdmin, (req: AuthRequest, res) => {
  const schema = z.object({
    studentStatus: z.enum(['Active', 'Graduated', 'Suspended']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  db.prepare(`UPDATE student_registry SET studentStatus = ? WHERE id = ?`).run(
    parsed.data.studentStatus,
    req.params.id
  );
  logAdminAudit(req.user!.id, req.user!.role, 'UPDATE_REGISTRY_STATUS', 'student_registry', req.params.id, {
    studentStatus: parsed.data.studentStatus,
  });
  res.json({ success: true });
});

// Product Moderation
adminRouter.get('/products', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, c.name as categoryName, u.fullName as sellerName, u.enrollmentNumber as sellerEnrollment
       FROM products p
       JOIN categories c ON c.id = p.categoryId
       JOIN users u ON u.id = p.sellerId
       ORDER BY p.createdAt DESC
       LIMIT 150`
    )
    .all() as any[];

  res.json({
    products: rows.map((r) => ({ ...r, images: JSON.parse(r.images || '[]') })),
  });
});

adminRouter.patch('/products/:id/moderate', requireAdmin, (req: AuthRequest, res) => {
  const schema = z.object({ status: z.enum(['active', 'paused', 'removed']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid moderation status' });
    return;
  }
  db.prepare(`UPDATE products SET status = ?, updatedAt = datetime('now') WHERE id = ?`).run(
    parsed.data.status,
    req.params.id
  );
  logAdminAudit(req.user!.id, req.user!.role, 'MODERATE_PRODUCT', 'product', req.params.id, {
    status: parsed.data.status,
  });
  res.json({ success: true });
});

// Category Management
adminRouter.post('/categories', requireAdmin, (req: AuthRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category' });
    return;
  }

  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const id = `cat_${slug}`;

  try {
    db.prepare(
      `INSERT INTO categories (id, name, slug, description, sortOrder) VALUES (?, ?, ?, ?, 99)`
    ).run(id, parsed.data.name, slug, parsed.data.description ?? null);
    logAdminAudit(req.user!.id, req.user!.role, 'CREATE_CATEGORY', 'category', id, { name: parsed.data.name });
    res.status(201).json({ id, name: parsed.data.name, slug });
  } catch {
    res.status(409).json({ error: 'Category already exists.' });
  }
});

adminRouter.delete('/categories/:id', requireAdmin, (req: AuthRequest, res) => {
  const count = (
    db.prepare(`SELECT COUNT(*) as cnt FROM products WHERE categoryId = ? AND status != 'removed'`).get(req.params.id) as {
      cnt: number;
    }
  ).cnt;
  if (count > 0) {
    res.status(409).json({ error: 'Cannot delete category with active listings.' });
    return;
  }
  db.prepare(`DELETE FROM categories WHERE id = ?`).run(req.params.id);
  logAdminAudit(req.user!.id, req.user!.role, 'DELETE_CATEGORY', 'category', req.params.id);
  res.json({ success: true });
});

// Reports & Complaints
adminRouter.get('/reports', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT r.*,
              rep.fullName as reporterName, rep.enrollmentNumber as reporterEnrollment,
              p.title as productTitle, p.status as productStatus,
              tu.fullName as targetUserName, tu.enrollmentNumber as targetUserEnrollment
       FROM reports r
       JOIN users rep ON rep.id = r.reporterId
       LEFT JOIN products p ON p.id = r.targetProductId
       LEFT JOIN users tu ON tu.id = r.targetUserId
       ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.createdAt DESC`
    )
    .all();
  res.json({ reports: rows });
});

adminRouter.patch('/reports/:id', requireAdmin, (req: AuthRequest, res) => {
  const schema = z.object({
    status: z.enum(['resolved', 'dismissed']),
    resolutionNote: z.string().trim().max(500).optional(),
    removeTargetProduct: z.boolean().optional(),
    suspendTargetUser: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid report resolution' });
    return;
  }

  const report = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(req.params.id) as any;
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE reports SET status = ?, resolutionNote = ?, resolvedBy = ?, updatedAt = datetime('now') WHERE id = ?`
    ).run(parsed.data.status, parsed.data.resolutionNote ?? null, req.user!.id, report.id);

    if (parsed.data.removeTargetProduct && report.targetProductId) {
      db.prepare(`UPDATE products SET status = 'removed', updatedAt = datetime('now') WHERE id = ?`).run(
        report.targetProductId
      );
    }
    if (parsed.data.suspendTargetUser && report.targetUserId) {
      db.prepare(`UPDATE users SET accountStatus = 'suspended' WHERE id = ? AND role != 'super_admin'`).run(
        report.targetUserId
      );
    }

    logAdminAudit(req.user!.id, req.user!.role, 'RESOLVE_REPORT', 'report', report.id, parsed.data);
  })();

  res.json({ success: true });
});

// Super Admin Audit Logs & Settings
adminRouter.get('/audit-logs', requireSuperAdmin, (_req, res) => {
  const logs = db
    .prepare(
      `SELECT l.*, u.fullName as actorName, u.enrollmentNumber as actorEnrollment
       FROM admin_audit_logs l
       JOIN users u ON u.id = l.actorId
       ORDER BY l.createdAt DESC
       LIMIT 150`
    )
    .all();
  res.json({ logs });
});

adminRouter.get('/settings', requireSuperAdmin, (_req, res) => {
  const rows = db.prepare(`SELECT key, value, updatedAt FROM platform_settings`).all();
  res.json({ settings: rows });
});

adminRouter.patch('/settings', requireSuperAdmin, (req: AuthRequest, res) => {
  const schema = z.record(z.string(), z.string().max(500));
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings format' });
    return;
  }

  const stmt = db.prepare(
    `INSERT INTO platform_settings (key, value, updatedAt) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = datetime('now')`
  );

  db.transaction(() => {
    for (const [k, v] of Object.entries(parsed.data)) {
      stmt.run(k, v);
    }
    logAdminAudit(req.user!.id, req.user!.role, 'UPDATE_PLATFORM_SETTINGS', 'platform_settings', null, parsed.data);
  })();

  res.json({ success: true });
});
