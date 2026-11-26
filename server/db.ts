import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'campusmart.db');
export const db = new Database(dbPath);

// Performance and referential integrity pragmas
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      enrollmentNumber TEXT NOT NULL UNIQUE COLLATE NOCASE,
      fullName TEXT NOT NULL,
      collegeEmail TEXT,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      branch TEXT NOT NULL,
      admissionYear INTEGER NOT NULL,
      passwordHash TEXT,
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin', 'super_admin')),
      verificationStatus TEXT NOT NULL DEFAULT 'pending_otp' CHECK (verificationStatus IN ('pending_otp', 'pending_admin', 'verified', 'rejected')),
      accountStatus TEXT NOT NULL DEFAULT 'active' CHECK (accountStatus IN ('active', 'suspended')),
      profilePicture TEXT,
      emailOtpHash TEXT,
      emailOtpExpiresAt INTEGER,
      resetTokenHash TEXT,
      resetTokenExpiresAt INTEGER,
      createdAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_users_enrollment ON users(enrollmentNumber);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_users_verification ON users(verificationStatus);

    CREATE TABLE IF NOT EXISTS student_registry (
      id TEXT PRIMARY KEY,
      enrollmentNumber TEXT NOT NULL UNIQUE COLLATE NOCASE,
      officialName TEXT NOT NULL,
      branch TEXT NOT NULL,
      admissionYear INTEGER NOT NULL,
      studentStatus TEXT NOT NULL DEFAULT 'Active' CHECK (studentStatus IN ('Active', 'Graduated', 'Suspended')),
      claimedBy TEXT REFERENCES users(id) ON DELETE SET NULL,
      verificationDate TEXT,
      createdAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_registry_enrollment ON student_registry(enrollmentNumber);
    CREATE INDEX IF NOT EXISTS idx_registry_status ON student_registry(studentStatus);

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      sortOrder INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sellerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      categoryId TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      sellingPrice INTEGER NOT NULL DEFAULT 0,
      originalPrice INTEGER,
      condition TEXT NOT NULL CHECK (condition IN ('Brand New', 'Like New', 'Good', 'Fair')),
      productType TEXT NOT NULL CHECK (productType IN ('Sell', 'Exchange', 'Donate')),
      images TEXT NOT NULL DEFAULT '[]',
      contactPreference TEXT NOT NULL DEFAULT 'Chat Only' CHECK (contactPreference IN ('Chat Only', 'Chat & Phone')),
      availability TEXT NOT NULL DEFAULT 'Campus Pickup',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'paused', 'sold', 'removed')),
      viewsCount INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_seller ON products(sellerId);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(categoryId);
    CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
    CREATE INDEX IF NOT EXISTS idx_products_type ON products(productType);
    CREATE INDEX IF NOT EXISTS idx_products_created ON products(createdAt DESC);

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      productId TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      buyerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sellerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blockedBy TEXT REFERENCES users(id) ON DELETE SET NULL,
      lastMessageAt TEXT NOT NULL DEFAULT (datetime('now')),
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(productId, buyerId, sellerId)
    );

    CREATE INDEX IF NOT EXISTS idx_conv_buyer ON conversations(buyerId);
    CREATE INDEX IF NOT EXISTS idx_conv_seller ON conversations(sellerId);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversationId TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      senderId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      imageUrl TEXT,
      isRead INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversationId, createdAt);

    CREATE TABLE IF NOT EXISTS wishlists (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      productId TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(userId, productId)
    );

    CREATE TABLE IF NOT EXISTS offers (
      id TEXT PRIMARY KEY,
      productId TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      buyerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sellerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      counterAmount INTEGER,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'countered')),
      history TEXT NOT NULL DEFAULT '[]',
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_offers_product ON offers(productId);
    CREATE INDEX IF NOT EXISTS idx_offers_buyer ON offers(buyerId);
    CREATE INDEX IF NOT EXISTS idx_offers_seller ON offers(sellerId);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      link TEXT,
      isRead INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(userId, isRead, createdAt DESC);

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      productId TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      reviewerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sellerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(productId, reviewerId)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporterId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      targetType TEXT NOT NULL CHECK (targetType IN ('product', 'user')),
      targetProductId TEXT REFERENCES products(id) ON DELETE CASCADE,
      targetUserId TEXT REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      details TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
      resolutionNote TEXT,
      resolvedBy TEXT REFERENCES users(id) ON DELETE SET NULL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      actorId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      actorRole TEXT NOT NULL,
      action TEXT NOT NULL,
      targetType TEXT NOT NULL,
      targetId TEXT,
      details TEXT,
      createdAt TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_logs(createdAt DESC);

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}
