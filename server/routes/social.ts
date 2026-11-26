import crypto from 'crypto';
import { Router } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import { type AuthRequest, requireAuth, requireVerifiedStudent } from '../auth.ts';
import { db } from '../db.ts';

export const socialRouter = Router();

function createNotification(
  io: SocketIOServer | undefined,
  userId: string,
  type: string,
  title: string,
  body: string,
  link?: string
) {
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO notifications (id, userId, type, title, body, link) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, userId, type, title, body, link ?? null);

  if (io) {
    io.to(`user:${userId}`).emit('notification:new', {
      id,
      userId,
      type,
      title,
      body,
      link: link ?? null,
      isRead: 0,
      createdAt: new Date().toISOString(),
    });
  }
}

// ---------- WISHLIST ----------
socialRouter.get('/wishlist', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, c.name as categoryName, c.slug as categorySlug,
              u.fullName as sellerName, u.branch as sellerBranch, u.admissionYear as sellerAdmissionYear,
              u.verificationStatus as sellerVerificationStatus
       FROM wishlists w
       JOIN products p ON p.id = w.productId
       JOIN categories c ON c.id = p.categoryId
       JOIN users u ON u.id = p.sellerId
       WHERE w.userId = ? AND p.status != 'removed'
       ORDER BY w.createdAt DESC`
    )
    .all(req.user!.id) as any[];

  res.json({
    products: rows.map((r) => ({
      ...r,
      images: JSON.parse(r.images || '[]'),
      isWishlisted: true,
    })),
  });
});

socialRouter.post('/wishlist/:productId', requireAuth, (req: AuthRequest, res) => {
  const product = db.prepare(`SELECT id FROM products WHERE id = ? AND status != 'removed'`).get(req.params.productId);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  db.prepare(`INSERT OR IGNORE INTO wishlists (id, userId, productId) VALUES (?, ?, ?)`).run(
    crypto.randomUUID(),
    req.user!.id,
    req.params.productId
  );
  res.status(201).json({ wishlisted: true });
});

socialRouter.delete('/wishlist/:productId', requireAuth, (req: AuthRequest, res) => {
  db.prepare(`DELETE FROM wishlists WHERE userId = ? AND productId = ?`).run(
    req.user!.id,
    req.params.productId
  );
  res.json({ wishlisted: false });
});

// ---------- OFFERS & PRICE NEGOTIATION ----------
socialRouter.get('/offers', requireAuth, (req: AuthRequest, res) => {
  const uid = req.user!.id;
  const rows = db
    .prepare(
      `SELECT o.*, p.title as productTitle, p.sellingPrice as askingPrice, p.images as productImages, p.status as productStatus,
              buyer.fullName as buyerName, buyer.branch as buyerBranch,
              seller.fullName as sellerName, seller.branch as sellerBranch
       FROM offers o
       JOIN products p ON p.id = o.productId
       JOIN users buyer ON buyer.id = o.buyerId
       JOIN users seller ON seller.id = o.sellerId
       WHERE o.buyerId = ? OR o.sellerId = ?
       ORDER BY o.updatedAt DESC`
    )
    .all(uid, uid) as any[];

  res.json({
    offers: rows.map((r) => ({
      ...r,
      productImages: JSON.parse(r.productImages || '[]'),
      history: JSON.parse(r.history || '[]'),
    })),
  });
});

socialRouter.post('/offers', requireVerifiedStudent, (req: AuthRequest, res) => {
  const schema = z.object({
    productId: z.string().trim().min(1),
    amount: z.coerce.number().int().min(1).max(500000),
    note: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid offer' });
    return;
  }

  const product = db
    .prepare(`SELECT id, sellerId, title, status, productType FROM products WHERE id = ?`)
    .get(parsed.data.productId) as
    | { id: string; sellerId: string; title: string; status: string; productType: string }
    | undefined;

  if (!product || product.status !== 'active') {
    res.status(404).json({ error: 'This product is no longer accepting offers.' });
    return;
  }
  if (product.sellerId === req.user!.id) {
    res.status(400).json({ error: 'You cannot submit an offer on your own listing.' });
    return;
  }

  const offerId = crypto.randomUUID();
  const initialHistory = [
    {
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      action: 'submitted',
      amount: parsed.data.amount,
      note: parsed.data.note || null,
      timestamp: new Date().toISOString(),
    },
  ];

  db.prepare(
    `INSERT INTO offers (id, productId, buyerId, sellerId, amount, note, status, history)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    offerId,
    product.id,
    req.user!.id,
    product.sellerId,
    parsed.data.amount,
    parsed.data.note ?? null,
    JSON.stringify(initialHistory)
  );

  const io = req.app.get('io') as SocketIOServer | undefined;
  createNotification(
    io,
    product.sellerId,
    'offer',
    'New Price Offer Received',
    `${req.user!.fullName} offered ₹${parsed.data.amount} for "${product.title}"`,
    `dashboard:offers`
  );
  if (io) {
    io.to(`user:${product.sellerId}`).emit('offer:updated', { offerId });
  }

  const created = db.prepare(`SELECT * FROM offers WHERE id = ?`).get(offerId) as any;
  res.status(201).json({ offer: { ...created, history: JSON.parse(created.history || '[]') } });
});

socialRouter.patch('/offers/:id', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    action: z.enum(['accept', 'reject', 'counter']),
    counterAmount: z.coerce.number().int().min(1).max(500000).optional(),
    note: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid offer action' });
    return;
  }

  const offer = db
    .prepare(
      `SELECT o.*, p.title as productTitle FROM offers o JOIN products p ON p.id = o.productId WHERE o.id = ?`
    )
    .get(req.params.id) as any;

  if (!offer) {
    res.status(404).json({ error: 'Offer not found.' });
    return;
  }

  const isSeller = offer.sellerId === req.user!.id;
  const isBuyer = offer.buyerId === req.user!.id;
  if (!isSeller && !isBuyer) {
    res.status(403).json({ error: 'Unauthorized to update this offer.' });
    return;
  }

  const history = JSON.parse(offer.history || '[]') as any[];
  let nextStatus = offer.status;
  let nextCounter = offer.counterAmount;
  let nextAmount = offer.amount;

  if (parsed.data.action === 'accept') {
    // Seller accepts buyer's offer, or buyer accepts seller's counteroffer
    if (offer.status === 'countered' && isBuyer) {
      nextAmount = offer.counterAmount;
    } else if (!isSeller) {
      res.status(403).json({ error: 'Only the seller can accept an initial offer.' });
      return;
    }
    nextStatus = 'accepted';
  } else if (parsed.data.action === 'reject') {
    nextStatus = 'rejected';
  } else if (parsed.data.action === 'counter') {
    if (!parsed.data.counterAmount) {
      res.status(400).json({ error: 'Counteroffer amount is required.' });
      return;
    }
    nextStatus = 'countered';
    nextCounter = parsed.data.counterAmount;
  }

  history.push({
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    action: parsed.data.action,
    amount: nextCounter ?? nextAmount,
    note: parsed.data.note || null,
    timestamp: new Date().toISOString(),
  });

  db.prepare(
    `UPDATE offers SET amount = ?, counterAmount = ?, status = ?, history = ?, updatedAt = datetime('now') WHERE id = ?`
  ).run(nextAmount, nextCounter, nextStatus, JSON.stringify(history), offer.id);

  const recipientId = isSeller ? offer.buyerId : offer.sellerId;
  const io = req.app.get('io') as SocketIOServer | undefined;
  createNotification(
    io,
    recipientId,
    'offer',
    `Offer ${nextStatus}`,
    `${req.user!.fullName} ${nextStatus} the offer on "${offer.productTitle}"`,
    `dashboard:offers`
  );
  if (io) {
    io.to(`user:${recipientId}`).emit('offer:updated', { offerId: offer.id });
  }

  const updated = db.prepare(`SELECT * FROM offers WHERE id = ?`).get(offer.id) as any;
  res.json({ offer: { ...updated, history: JSON.parse(updated.history || '[]') } });
});

// ---------- REVIEWS ----------
socialRouter.post('/reviews', requireVerifiedStudent, (req: AuthRequest, res) => {
  const schema = z.object({
    productId: z.string().trim().min(1),
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().min(5, 'Review must be at least 5 characters').max(600),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review' });
    return;
  }

  const product = db.prepare(`SELECT id, sellerId FROM products WHERE id = ?`).get(parsed.data.productId) as
    | { id: string; sellerId: string }
    | undefined;
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (product.sellerId === req.user!.id) {
    res.status(400).json({ error: 'You cannot review your own listing.' });
    return;
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO reviews (id, productId, reviewerId, sellerId, rating, comment)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(productId, reviewerId) DO UPDATE SET rating = excluded.rating, comment = excluded.comment`
  ).run(id, product.id, req.user!.id, product.sellerId, parsed.data.rating, parsed.data.comment);

  res.status(201).json({ success: true });
});

socialRouter.get('/reviews/mine', requireAuth, (req: AuthRequest, res) => {
  const received = db
    .prepare(
      `SELECT r.*, p.title as productTitle, u.fullName as reviewerName, u.branch as reviewerBranch
       FROM reviews r
       JOIN products p ON p.id = r.productId
       JOIN users u ON u.id = r.reviewerId
       WHERE r.sellerId = ?
       ORDER BY r.createdAt DESC`
    )
    .all(req.user!.id);

  res.json({ reviews: received });
});

// ---------- REPORTS ----------
socialRouter.post('/reports', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    targetType: z.enum(['product', 'user']),
    targetProductId: z.string().optional(),
    targetUserId: z.string().optional(),
    reason: z.string().trim().min(3).max(120),
    details: z.string().trim().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid report' });
    return;
  }

  const d = parsed.data;
  if (d.targetType === 'product' && !d.targetProductId) {
    res.status(400).json({ error: 'Target product ID is required.' });
    return;
  }
  if (d.targetType === 'user' && !d.targetUserId) {
    res.status(400).json({ error: 'Target user ID is required.' });
    return;
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO reports (id, reporterId, targetType, targetProductId, targetUserId, reason, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.id,
    d.targetType,
    d.targetProductId ?? null,
    d.targetUserId ?? null,
    d.reason,
    d.details ?? null
  );

  res.status(201).json({ id, message: 'Report submitted to UIT CampusMart moderators.' });
});

// ---------- NOTIFICATIONS ----------
socialRouter.get('/notifications', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare(`SELECT * FROM notifications WHERE userId = ? ORDER BY createdAt DESC LIMIT 30`)
    .all(req.user!.id);
  const unreadCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM notifications WHERE userId = ? AND isRead = 0`).get(req.user!.id) as {
      cnt: number;
    }
  ).cnt;
  res.json({ notifications: rows, unreadCount });
});

socialRouter.patch('/notifications/read', requireAuth, (req: AuthRequest, res) => {
  db.prepare(`UPDATE notifications SET isRead = 1 WHERE userId = ?`).run(req.user!.id);
  res.json({ success: true });
});

// ---------- CONVERSATIONS & REAL-TIME CHAT ----------
socialRouter.get('/conversations', requireAuth, (req: AuthRequest, res) => {
  const uid = req.user!.id;
  const rows = db
    .prepare(
      `SELECT c.*, p.title as productTitle, p.sellingPrice as productPrice, p.images as productImages, p.status as productStatus,
              buyer.fullName as buyerName, buyer.branch as buyerBranch,
              seller.fullName as sellerName, seller.branch as sellerBranch,
              (SELECT m.content FROM messages m WHERE m.conversationId = c.id ORDER BY m.createdAt DESC LIMIT 1) as lastMessage,
              (SELECT COUNT(*) FROM messages m WHERE m.conversationId = c.id AND m.senderId != ? AND m.isRead = 0) as unreadCount
       FROM conversations c
       JOIN products p ON p.id = c.productId
       JOIN users buyer ON buyer.id = c.buyerId
       JOIN users seller ON seller.id = c.sellerId
       WHERE c.buyerId = ? OR c.sellerId = ?
       ORDER BY c.lastMessageAt DESC`
    )
    .all(uid, uid, uid) as any[];

  res.json({
    conversations: rows.map((r) => ({
      ...r,
      productImages: JSON.parse(r.productImages || '[]'),
    })),
  });
});

socialRouter.post('/conversations', requireVerifiedStudent, (req: AuthRequest, res) => {
  const schema = z.object({ productId: z.string().trim().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Product ID is required.' });
    return;
  }

  const product = db
    .prepare(`SELECT id, sellerId, title FROM products WHERE id = ? AND status != 'removed'`)
    .get(parsed.data.productId) as { id: string; sellerId: string; title: string } | undefined;

  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (product.sellerId === req.user!.id) {
    res.status(400).json({ error: 'You cannot start a chat with yourself.' });
    return;
  }

  const existing = db
    .prepare(`SELECT id FROM conversations WHERE productId = ? AND buyerId = ? AND sellerId = ?`)
    .get(product.id, req.user!.id, product.sellerId) as { id: string } | undefined;

  const convId = existing?.id || crypto.randomUUID();
  if (!existing) {
    db.prepare(
      `INSERT INTO conversations (id, productId, buyerId, sellerId) VALUES (?, ?, ?, ?)`
    ).run(convId, product.id, req.user!.id, product.sellerId);
  }

  res.status(201).json({ conversationId: convId });
});

socialRouter.get('/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
  const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(req.params.id) as any;
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  if (conv.buyerId !== req.user!.id && conv.sellerId !== req.user!.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  // Mark incoming messages as read
  const updated = db
    .prepare(`UPDATE messages SET isRead = 1 WHERE conversationId = ? AND senderId != ? AND isRead = 0`)
    .run(conv.id, req.user!.id);

  if (updated.changes > 0) {
    const io = req.app.get('io') as SocketIOServer | undefined;
    const otherUserId = conv.buyerId === req.user!.id ? conv.sellerId : conv.buyerId;
    io?.to(`conv:${conv.id}`).emit('message:read', { conversationId: conv.id, readerId: req.user!.id });
    io?.to(`user:${otherUserId}`).emit('message:read', { conversationId: conv.id, readerId: req.user!.id });
  }

  const messages = db
    .prepare(
      `SELECT m.*, u.fullName as senderName
       FROM messages m
       JOIN users u ON u.id = m.senderId
       WHERE m.conversationId = ?
       ORDER BY m.createdAt ASC`
    )
    .all(conv.id);

  res.json({ conversation: conv, messages });
});

socialRouter.post('/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    content: z.string().trim().max(1500).default(''),
    imageUrl: z.string().trim().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || (!parsed.data.content && !parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Message text or image is required.' });
    return;
  }

  const conv = db
    .prepare(
      `SELECT c.*, p.title as productTitle FROM conversations c JOIN products p ON p.id = c.productId WHERE c.id = ?`
    )
    .get(req.params.id) as any;

  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  if (conv.buyerId !== req.user!.id && conv.sellerId !== req.user!.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (conv.blockedBy) {
    res.status(403).json({ error: 'Messaging is disabled because a participant blocked this conversation.' });
    return;
  }

  const msgId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO messages (id, conversationId, senderId, content, imageUrl, isRead, createdAt)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(msgId, conv.id, req.user!.id, parsed.data.content, parsed.data.imageUrl ?? null, createdAt);

  db.prepare(`UPDATE conversations SET lastMessageAt = ? WHERE id = ?`).run(createdAt, conv.id);

  const messagePayload = {
    id: msgId,
    conversationId: conv.id,
    senderId: req.user!.id,
    senderName: req.user!.fullName,
    content: parsed.data.content,
    imageUrl: parsed.data.imageUrl ?? null,
    isRead: 0,
    createdAt,
  };

  const io = req.app.get('io') as SocketIOServer | undefined;
  const recipientId = conv.buyerId === req.user!.id ? conv.sellerId : conv.buyerId;
  if (io) {
    io.to(`conv:${conv.id}`).emit('message:new', messagePayload);
    io.to(`user:${recipientId}`).emit('message:new', messagePayload);
  }
  createNotification(
    io,
    recipientId,
    'message',
    `New message from ${req.user!.fullName}`,
    parsed.data.content || 'Sent an image attachment',
    `chat:${conv.id}`
  );

  res.status(201).json({ message: messagePayload });
});

socialRouter.post('/conversations/:id/block', requireAuth, (req: AuthRequest, res) => {
  const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(req.params.id) as any;
  if (!conv || (conv.buyerId !== req.user!.id && conv.sellerId !== req.user!.id)) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const nextBlocked = conv.blockedBy === req.user!.id ? null : req.user!.id;
  db.prepare(`UPDATE conversations SET blockedBy = ? WHERE id = ?`).run(nextBlocked, conv.id);
  res.json({ blockedBy: nextBlocked });
});
