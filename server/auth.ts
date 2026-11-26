import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

// Keep signing secret in process.env with a secure in-memory random fallback
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export interface AuthenticatedUser {
  id: string;
  enrollmentNumber: string;
  fullName: string;
  collegeEmail: string | null;
  email: string;
  phone: string;
  branch: string;
  admissionYear: number;
  role: 'student' | 'admin' | 'super_admin';
  verificationStatus: 'pending_otp' | 'pending_admin' | 'verified' | 'rejected';
  accountStatus: 'active' | 'suspended';
  profilePicture: string | null;
  createdAt: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

interface TokenPayload {
  uid: string;
  role: string;
  exp: number;
}

export function signSessionToken(userId: string, role: string): string {
  const payload: TokenPayload = {
    uid: userId,
    role,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.uid || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function hashOtpOrToken(raw: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(raw).digest('hex');
}

export function loadUserById(userId: string): AuthenticatedUser | null {
  const row = db
    .prepare(
      `SELECT id, enrollmentNumber, fullName, collegeEmail, email, phone, branch, admissionYear,
              role, verificationStatus, accountStatus, profilePicture, createdAt
       FROM users WHERE id = ?`
    )
    .get(userId) as AuthenticatedUser | undefined;
  return row ?? null;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      const user = loadUserById(payload.uid);
      if (user && user.accountStatus === 'active') {
        req.user = user;
      }
    }
  }
  next();
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const user = loadUserById(payload.uid);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  if (user.accountStatus === 'suspended') {
    res.status(403).json({ error: 'Your account has been suspended. Contact UIT CampusMart administration.' });
    return;
  }
  req.user = user;
  next();
}

export function requireVerifiedStudent(req: AuthRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.user) return;
    if (req.user.verificationStatus !== 'verified' && req.user.role === 'student') {
      res.status(403).json({
        error: 'Only verified UIT RGPV students can perform this action. Complete email OTP or admin verification first.',
      });
      return;
    }
    next();
  });
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.user) return;
    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

export function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.user) return;
    if (req.user.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Administrator access required.' });
      return;
    }
    next();
  });
}

export function logAdminAudit(
  actorId: string,
  actorRole: string,
  action: string,
  targetType: string,
  targetId: string | null,
  details?: Record<string, unknown>
): void {
  db.prepare(
    `INSERT INTO admin_audit_logs (id, actorId, actorRole, action, targetType, targetId, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    actorId,
    actorRole,
    action,
    targetType,
    targetId,
    details ? JSON.stringify(details) : null
  );
}
