# UIT CampusMart

**Your Campus. Your Marketplace.**  
An exclusive peer-to-peer second-hand marketplace built for students of the **University Institute of Technology, Rajiv Gandhi Proudyogiki Vishwavidyalaya (UIT RGPV), Bhopal, Madhya Pradesh**.

> **Community Disclaimer:** UIT CampusMart is an independent student community marketplace platform and does not imply official university administration endorsement.

---

## Core Architecture & Features

- **Enrollment-Verified Student Onboarding**:
  - Students register using official RGPV enrollment numbers (stored as uppercase `TEXT` strings to preserve leading zeros like `0101IT241068`).
  - Enrollment numbers are validated against the administrator-imported **Student Registry** (`student_registry`)—only `Active` unclaimed records may register (rejecting `Graduated`, `Suspended`, or duplicate claims).
  - Supports **Email OTP verification** via Nodemailer SMTP as well as **Manual Administrator Verification** for students without institutional email access.
  - Private student fields (`enrollmentNumber`, `email`, `passwordHash`) are never exposed publicly on listings.
- **Role-Based Access Control (RBAC)**:
  - `student`: Browse, post up to 8 images per listing (Sell / Exchange / Donate), save drafts, mark sold/paused, wishlist, real-time chat, submit price offers/counteroffers, review sellers, report suspicious listings.
  - `admin`: Verify/suspend students, batch-import CSV student registries, moderate products, manage categories, resolve reports, inspect marketplace analytics.
  - `super_admin`: All admin capabilities plus Admin role promotion/demotion, immutable `admin_audit_logs`, and platform settings.
- **Real-Time Messaging & Price Negotiation**:
  - Socket.IO server attached to the Express HTTP server on port `3000`.
  - One-to-one product-specific chat threads with read receipts, unread badges, image attachments, and block/report controls.
  - Structured buyer/seller price negotiation with full counteroffer history.

---

## Folder Structure

```
├── server.ts                  # Express + Socket.IO + Vite unified server (port 3000)
├── server/
│   ├── db.ts                  # SQLite database initialization, tables & indexes (12 entities)
│   ├── auth.ts                # HMAC session tokens, RBAC guards, audit logging
│   ├── mailer.ts              # Nodemailer SMTP OTP dispatcher
│   ├── seed.ts                # Idempotent seed for 15 categories, sample registry & catalog
│   └── routes/
│       ├── auth.ts            # Enrollment check, registration, OTP, login, reset, Super Admin claim
│       ├── products.ts        # Discovery search/filters/pagination, CRUD, multer image uploads
│       ├── social.ts          # Wishlist, offers, reviews, reports, notifications, Socket.IO chat
│       └── admin.ts           # Stats, student verification, CSV import, moderation, audit logs
├── scripts/
│   └── seed.ts                # CLI seed script (`npm run seed`)
├── templates/
│   └── student_registry_template.csv
└── src/
    ├── App.tsx                # SPA root, theme toggle, Socket.IO client, memory-held auth token
    ├── types.ts               # Shared TypeScript interfaces
    ├── lib/api.ts             # Fetch client & INR/date formatters
    └── components/            # Navbar, HomeView, BrowseView, ProductDetailView, AuthView, etc.
```

---

## Database Entities

Implemented in `server/db.ts` (`./data/campusmart.db`) with foreign keys and query indexes:
1. `users` (`enrollmentNumber` UNIQUE TEXT, `passwordHash`, `role`, `verificationStatus`, `accountStatus`)
2. `student_registry` (`enrollmentNumber` UNIQUE TEXT, `officialName`, `branch`, `admissionYear`, `studentStatus`, `claimedBy`, `verificationDate`)
3. `categories` (15 official UIT RGPV categories + admin-created categories)
4. `products`
5. `conversations`
6. `messages`
7. `wishlists`
8. `offers`
9. `notifications`
10. `reviews`
11. `reports`
12. `admin_audit_logs` (+ `platform_settings`)

---

## Initial Super Admin Setup & Student Registry Testing

1. **First-Run Super Admin Claim**:
   - No hardcoded admin passwords exist in the codebase.
   - Open **Login / Register** and click **Claim Admin** (or **Initialize Super Admin**) to set your own Super Admin password for `UIT-ADMIN-001`. Once claimed, the bootstrap endpoint permanently locks itself.
   - Optionally set `SUPER_ADMIN_SETUP_KEY` in environment secrets to require a setup passcode before claiming.
2. **Sample Student Registry Records (Pre-seeded for Testing)**:
   - `0101IT241068` (Active — Information Technology, 2024)
   - `0101CS231042` (Active — Computer Science and Engineering, 2023)
   - `0101EC221015` (Active — Electronics and Communication Engineering, 2022)
   - `0101CS191004` (Graduated — blocked from active student registration)
   - `0101ME221099` (Suspended — blocked from registration)
3. **CSV Registry Import**:
   - Use `/templates/student_registry_template.csv` in the Admin Console under **Enrollment Registry & CSV** to import batches of student records.

---

## Local Setup & Free Deployment

```bash
# 1. Install dependencies
npm install

# 2. Seed categories, sample registry, and initial campus items
npm run seed

# 3. Start development server (port 3000)
npm run dev

# 4. Production build & run
npm run build
NODE_ENV=production npm start
```

### Environment Variables (`.env.example`)
- `SESSION_SECRET`: Secret key for signing session tokens (set a strong random string in production).
- `SUPER_ADMIN_SETUP_KEY`: Optional secret passcode guarding first-run Super Admin setup.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Optional Nodemailer SMTP credentials for Email OTP delivery. When unset, students can request Manual Administrator Verification directly in the UI.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Optional Cloudinary configuration (product uploads persist locally in `/uploads` when unset).
