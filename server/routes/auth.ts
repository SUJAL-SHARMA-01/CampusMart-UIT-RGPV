import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  type AuthRequest,
  hashOtpOrToken,
  loadUserById,
  logAdminAudit,
  requireAuth,
  signSessionToken,
} from '../auth.ts';
import { db } from '../db.ts';
import { sendOtpEmail } from '../mailer.ts';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
});

const ALLOWED_BRANCHES = [
  'Computer Science and Engineering',
  'Information Technology',
  'Electronics and Communication Engineering',
  'Electrical and Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Other Approved Branch',
] as const;

const checkEnrollmentSchema = z.object({
  enrollmentNumber: z
    .string()
    .trim()
    .min(6, 'Enrollment number must be at least 6 characters')
    .max(24, 'Enrollment number is too long')
    .regex(/^[A-Za-z0-9-]+$/, 'Enrollment number may only contain letters, digits, or hyphens'),
});

const registerSchema = z
  .object({
    enrollmentNumber: z.string().trim().min(6).max(24),
    fullName: z.string().trim().min(2, 'Full name is required').max(100),
    collegeEmail: z
      .string()
      .trim()
      .email('Invalid college email')
      .optional()
      .or(z.literal('')),
    personalEmail: z.string().trim().email('Valid personal email is required'),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
    branch: z.string().trim().min(2).max(100),
    admissionYear: z.coerce.number().int().min(2015).max(2030),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password too long'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  enrollmentNumber: z.string().trim().min(3, 'Enrollment number is required').max(30),
  password: z.string().min(1, 'Password is required'),
});

const bootstrapAdminSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().email(),
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit mobile number required'),
    password: z.string().min(10, 'Admin password must be at least 10 characters').max(72),
    confirmPassword: z.string(),
    setupKey: z.string().optional(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

// Check whether first-run Super Admin setup is still available
authRouter.get('/bootstrap-status', (_req, res) => {
  const row = db
    .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin'`)
    .get() as { cnt: number };
  const requiresSetupKey = Boolean(process.env.SUPER_ADMIN_SETUP_KEY?.trim());
  res.json({
    hasSuperAdmin: row.cnt > 0,
    requiresSetupKey,
  });
});

// One-time atomic Super Admin claim route
authRouter.post('/admin/bootstrap', authLimiter, async (req, res) => {
  const parsed = bootstrapAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
    return;
  }

  const configuredKey = process.env.SUPER_ADMIN_SETUP_KEY?.trim();
  if (configuredKey && parsed.data.setupKey !== configuredKey) {
    res.status(403).json({ error: 'Invalid Super Admin setup key.' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const adminId = crypto.randomUUID();
  const enrollmentId = 'UIT-ADMIN-001';

  try {
    const claimed = db.transaction(() => {
      const existing = db
        .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin'`)
        .get() as { cnt: number };
      if (existing.cnt > 0) {
        return false;
      }

      db.prepare(
        `INSERT INTO users (id, enrollmentNumber, fullName, email, phone, branch, admissionYear, passwordHash, role, verificationStatus, accountStatus)
         VALUES (?, ?, ?, ?, ?, 'Administration', 2026, ?, 'super_admin', 'verified', 'active')`
      ).run(
        adminId,
        enrollmentId,
        parsed.data.fullName,
        parsed.data.email.toLowerCase(),
        parsed.data.phone,
        passwordHash
      );

      logAdminAudit(adminId, 'super_admin', 'BOOTSTRAP_SUPER_ADMIN', 'user', adminId, {
        enrollmentNumber: enrollmentId,
      });
      return true;
    })();

    if (!claimed) {
      res.status(409).json({ error: 'Super Administrator has already been configured.' });
      return;
    }

    const user = loadUserById(adminId);
    const token = signSessionToken(adminId, 'super_admin');
    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Bootstrap admin error:', err);
    res.status(500).json({ error: 'Unable to complete Super Admin setup.' });
  }
});

// STEP 1 & 2: Check enrollment number against official UIT RGPV Student Registry
authRouter.post('/check-enrollment', authLimiter, (req, res) => {
  const parsed = checkEnrollmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid enrollment number' });
    return;
  }

  const enrollment = parsed.data.enrollmentNumber.toUpperCase();
  const reg = db
    .prepare(
      `SELECT id, enrollmentNumber, officialName, branch, admissionYear, studentStatus, claimedBy
       FROM student_registry WHERE enrollmentNumber = ?`
    )
    .get(enrollment) as
    | {
        id: string;
        enrollmentNumber: string;
        officialName: string;
        branch: string;
        admissionYear: number;
        studentStatus: 'Active' | 'Graduated' | 'Suspended';
        claimedBy: string | null;
      }
    | undefined;

  if (!reg) {
    res.status(404).json({
      eligible: false,
      error:
        'Enrollment number not found in the official UIT RGPV student registry. Please contact the CampusMart administrator to verify your record.',
    });
    return;
  }

  if (reg.studentStatus === 'Graduated') {
    res.status(403).json({
      eligible: false,
      error: 'Graduated enrollment records are not eligible for active student registration.',
    });
    return;
  }

  if (reg.studentStatus === 'Suspended') {
    res.status(403).json({
      eligible: false,
      error: 'This enrollment record is currently suspended in the official registry.',
    });
    return;
  }

  if (reg.claimedBy) {
    res.status(409).json({
      eligible: false,
      error: 'This enrollment number has already been registered. Please sign in or reset your password.',
    });
    return;
  }

  // Mask official name slightly for privacy before full verification (e.g., "Aa*** Sh***")
  const maskedName = reg.officialName
    .split(/\s+/)
    .map((part) => (part.length <= 2 ? part[0] + '*' : part.slice(0, 2) + '*'.repeat(Math.min(4, part.length - 2))))
    .join(' ');

  res.json({
    eligible: true,
    enrollmentNumber: reg.enrollmentNumber,
    branch: reg.branch,
    admissionYear: reg.admissionYear,
    maskedName,
    allowedBranches: ALLOWED_BRANCHES,
  });
});

// STEP 3, 4, 5: Register student by claiming official registry record
authRouter.post('/register', authLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Validation error' });
    return;
  }

  const data = parsed.data;
  const enrollment = data.enrollmentNumber.toUpperCase();
  const passwordHash = await bcrypt.hash(data.password, 10);
  const userId = crypto.randomUUID();
  const otpCode = String(crypto.randomInt(100000, 999999));
  const otpHash = hashOtpOrToken(otpCode);
  const otpExpiry = Date.now() + 15 * 60 * 1000;

  try {
    const txResult = db.transaction(() => {
      const reg = db
        .prepare(
          `SELECT id, enrollmentNumber, branch, admissionYear, studentStatus, claimedBy
           FROM student_registry WHERE enrollmentNumber = ?`
        )
        .get(enrollment) as
        | {
            id: string;
            enrollmentNumber: string;
            branch: string;
            admissionYear: number;
            studentStatus: string;
            claimedBy: string | null;
          }
        | undefined;

      if (!reg) {
        return { error: 'Enrollment number not found in official UIT RGPV registry.', status: 404 };
      }
      if (reg.studentStatus !== 'Active') {
        return { error: `Enrollment record status is ${reg.studentStatus} and cannot register.`, status: 403 };
      }
      if (reg.claimedBy) {
        return { error: 'Enrollment number already claimed by an existing account.', status: 409 };
      }

      const duplicateUser = db
        .prepare(`SELECT id FROM users WHERE enrollmentNumber = ? OR email = ?`)
        .get(enrollment, data.personalEmail.toLowerCase());
      if (duplicateUser) {
        return { error: 'An account with this enrollment number or email already exists.', status: 409 };
      }

      // Enforce authoritative branch and admissionYear from official registry
      db.prepare(
        `INSERT INTO users (
          id, enrollmentNumber, fullName, collegeEmail, email, phone, branch, admissionYear,
          passwordHash, role, verificationStatus, accountStatus, emailOtpHash, emailOtpExpiresAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'student', 'pending_otp', 'active', ?, ?)`
      ).run(
        userId,
        reg.enrollmentNumber,
        data.fullName,
        data.collegeEmail ? data.collegeEmail.toLowerCase() : null,
        data.personalEmail.toLowerCase(),
        data.phone,
        reg.branch,
        reg.admissionYear,
        passwordHash,
        otpHash,
        otpExpiry
      );

      db.prepare(`UPDATE student_registry SET claimedBy = ? WHERE id = ?`).run(userId, reg.id);

      return { ok: true as const };
    })();

    if ('error' in txResult && txResult.error) {
      res.status(txResult.status ?? 400).json({ error: txResult.error });
      return;
    }

    const targetEmail = data.collegeEmail?.trim() || data.personalEmail;
    let deliveryMode: 'smtp' | 'unconfigured' = 'unconfigured';
    try {
      const mailResult = await sendOtpEmail(targetEmail, data.fullName, otpCode);
      deliveryMode = mailResult.mode;
    } catch (mailErr) {
      console.error('SMTP OTP send failed:', mailErr);
    }

    const user = loadUserById(userId);
    const token = signSessionToken(userId, 'student');

    res.status(201).json({
      token,
      user,
      otpDeliveryMode: deliveryMode,
      maskedTargetEmail: targetEmail.replace(/(^.).*(@.*$)/, '$1***$2'),
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Unable to complete registration.' });
  }
});

// Verify Email OTP
authRouter.post('/verify-otp', authLimiter, requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({ otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid OTP format' });
    return;
  }

  const userRow = db
    .prepare(`SELECT id, emailOtpHash, emailOtpExpiresAt, verificationStatus FROM users WHERE id = ?`)
    .get(req.user!.id) as
    | { id: string; emailOtpHash: string | null; emailOtpExpiresAt: number | null; verificationStatus: string }
    | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (userRow.verificationStatus === 'verified') {
    res.json({ user: loadUserById(userRow.id) });
    return;
  }

  if (!userRow.emailOtpHash || !userRow.emailOtpExpiresAt || Date.now() > userRow.emailOtpExpiresAt) {
    res.status(400).json({ error: 'Verification code has expired. Please request a new code or request manual admin verification.' });
    return;
  }

  const providedHash = hashOtpOrToken(parsed.data.otp);
  if (providedHash !== userRow.emailOtpHash) {
    res.status(400).json({ error: 'Incorrect verification code.' });
    return;
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE users SET verificationStatus = 'verified', emailOtpHash = NULL, emailOtpExpiresAt = NULL WHERE id = ?`
    ).run(userRow.id);
    db.prepare(
      `UPDATE student_registry SET verificationDate = datetime('now') WHERE claimedBy = ?`
    ).run(userRow.id);
  })();

  res.json({ user: loadUserById(userRow.id) });
});

// Alternative verification when institutional email / SMTP is unavailable
authRouter.post('/request-admin-verification', requireAuth, (req: AuthRequest, res) => {
  const user = req.user!;
  if (user.verificationStatus === 'verified') {
    res.json({ user });
    return;
  }
  db.prepare(`UPDATE users SET verificationStatus = 'pending_admin' WHERE id = ?`).run(user.id);
  res.json({
    user: loadUserById(user.id),
    message: 'Your verification request has been queued for CampusMart administrator review.',
  });
});

// Resend Email OTP
authRouter.post('/resend-otp', authLimiter, requireAuth, async (req: AuthRequest, res) => {
  const user = req.user!;
  if (user.verificationStatus === 'verified') {
    res.json({ message: 'Account is already verified.' });
    return;
  }
  const otpCode = String(crypto.randomInt(100000, 999999));
  const otpHash = hashOtpOrToken(otpCode);
  const otpExpiry = Date.now() + 15 * 60 * 1000;

  db.prepare(`UPDATE users SET emailOtpHash = ?, emailOtpExpiresAt = ? WHERE id = ?`).run(
    otpHash,
    otpExpiry,
    user.id
  );

  const targetEmail = user.collegeEmail || user.email;
  let deliveryMode: 'smtp' | 'unconfigured' = 'unconfigured';
  try {
    const mailResult = await sendOtpEmail(targetEmail, user.fullName, otpCode);
    deliveryMode = mailResult.mode;
  } catch (err) {
    console.error('Resend OTP error:', err);
  }

  res.json({ otpDeliveryMode: deliveryMode });
});

// STEP 7: Enrollment Number + Password Login
authRouter.post('/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials' });
    return;
  }

  const enrollment = parsed.data.enrollmentNumber.toUpperCase();
  const row = db
    .prepare(
      `SELECT id, passwordHash, role, accountStatus FROM users WHERE enrollmentNumber = ?`
    )
    .get(enrollment) as
    | { id: string; passwordHash: string | null; role: string; accountStatus: string }
    | undefined;

  if (!row || !row.passwordHash) {
    res.status(401).json({ error: 'Invalid enrollment number or password.' });
    return;
  }

  if (row.accountStatus === 'suspended') {
    res.status(403).json({
      error: 'This account has been suspended. Please contact a UIT CampusMart administrator.',
    });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, row.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid enrollment number or password.' });
    return;
  }

  const user = loadUserById(row.id);
  const token = signSessionToken(row.id, row.role);
  res.json({ token, user });
});

// Forgot password initiation
authRouter.post('/forgot-password', authLimiter, async (req, res) => {
  const schema = z.object({
    enrollmentNumber: z.string().trim().min(3).max(30),
    email: z.string().trim().email(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid enrollment number and registered email.' });
    return;
  }

  const enrollment = parsed.data.enrollmentNumber.toUpperCase();
  const user = db
    .prepare(`SELECT id, fullName, email, collegeEmail FROM users WHERE enrollmentNumber = ?`)
    .get(enrollment) as
    | { id: string; fullName: string; email: string; collegeEmail: string | null }
    | undefined;

  if (
    user &&
    (user.email.toLowerCase() === parsed.data.email.toLowerCase() ||
      user.collegeEmail?.toLowerCase() === parsed.data.email.toLowerCase())
  ) {
    const resetCode = String(crypto.randomInt(100000, 999999));
    const resetHash = hashOtpOrToken(resetCode);
    const resetExpiry = Date.now() + 15 * 60 * 1000;
    db.prepare(`UPDATE users SET resetTokenHash = ?, resetTokenExpiresAt = ? WHERE id = ?`).run(
      resetHash,
      resetExpiry,
      user.id
    );
    try {
      await sendOtpEmail(parsed.data.email, user.fullName, resetCode);
    } catch (err) {
      console.error('Reset password email error:', err);
    }
  }

  // Always return generic non-enumerating confirmation
  res.json({
    message:
      'If your enrollment number and email match an active account, a 6-digit password reset code has been dispatched via configured email.',
  });
});

// Reset password completion
authRouter.post('/reset-password', authLimiter, async (req, res) => {
  const schema = z
    .object({
      enrollmentNumber: z.string().trim().min(3).max(30),
      resetCode: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit reset code'),
      newPassword: z.string().min(8).max(72),
      confirmPassword: z.string(),
    })
    .refine((d) => d.newPassword === d.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request' });
    return;
  }

  const enrollment = parsed.data.enrollmentNumber.toUpperCase();
  const row = db
    .prepare(`SELECT id, resetTokenHash, resetTokenExpiresAt FROM users WHERE enrollmentNumber = ?`)
    .get(enrollment) as
    | { id: string; resetTokenHash: string | null; resetTokenExpiresAt: number | null }
    | undefined;

  if (
    !row ||
    !row.resetTokenHash ||
    !row.resetTokenExpiresAt ||
    Date.now() > row.resetTokenExpiresAt ||
    hashOtpOrToken(parsed.data.resetCode) !== row.resetTokenHash
  ) {
    res.status(400).json({ error: 'Invalid or expired password reset code.' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  db.prepare(
    `UPDATE users SET passwordHash = ?, resetTokenHash = NULL, resetTokenExpiresAt = NULL WHERE id = ?`
  ).run(passwordHash, row.id);

  res.json({ message: 'Password updated successfully. You may now sign in.' });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

authRouter.patch('/me', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit mobile number required').optional(),
    collegeEmail: z.string().trim().email().optional().or(z.literal('')),
    profilePicture: z.string().trim().max(500).optional().or(z.literal('')),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update' });
    return;
  }

  const current = req.user!;
  db.prepare(
    `UPDATE users SET fullName = ?, phone = ?, collegeEmail = ?, profilePicture = ? WHERE id = ?`
  ).run(
    parsed.data.fullName ?? current.fullName,
    parsed.data.phone ?? current.phone,
    parsed.data.collegeEmail !== undefined
      ? parsed.data.collegeEmail || null
      : current.collegeEmail,
    parsed.data.profilePicture !== undefined
      ? parsed.data.profilePicture || null
      : current.profilePicture,
    current.id
  );

  res.json({ user: loadUserById(current.id) });
});
