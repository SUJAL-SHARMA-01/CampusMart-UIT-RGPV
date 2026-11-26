import crypto from 'crypto';
import { db } from './db.ts';

export const OFFICIAL_CATEGORIES = [
  { name: 'Books and Notes', slug: 'books-and-notes', description: 'Semester notes, lab manuals, and reference guides', sortOrder: 1 },
  { name: 'Engineering Textbooks', slug: 'engineering-textbooks', description: 'Core RGPV curriculum textbooks across all branches', sortOrder: 2 },
  { name: 'Calculators', slug: 'calculators', description: 'Scientific and programmable calculators for exams', sortOrder: 3 },
  { name: 'Laptops and Computers', slug: 'laptops-and-computers', description: 'Student laptops, monitors, keyboards, and storage', sortOrder: 4 },
  { name: 'Mobile Phones', slug: 'mobile-phones', description: 'Smartphones, chargers, and accessories', sortOrder: 5 },
  { name: 'Electronics', slug: 'electronics', description: 'Arduino kits, breadboards, multimeters, and audio gear', sortOrder: 6 },
  { name: 'Cycles', slug: 'cycles', description: 'Campus commuter bicycles and locks', sortOrder: 7 },
  { name: 'Hostel Essentials', slug: 'hostel-essentials', description: 'Study lamps, kettles, extension boards, and organizers', sortOrder: 8 },
  { name: 'Furniture', slug: 'furniture', description: 'Study tables, chairs, bookshelves, and racks', sortOrder: 9 },
  { name: 'Mattresses', slug: 'mattresses', description: 'Single hostel mattresses, pillows, and bedding', sortOrder: 10 },
  { name: 'Coolers and Fans', slug: 'coolers-and-fans', description: 'Room coolers, table fans, and summer essentials', sortOrder: 11 },
  { name: 'Sports Equipment', slug: 'sports-equipment', description: 'Badminton rackets, footballs, gym gear, and TT paddles', sortOrder: 12 },
  { name: 'Cricket Equipment', slug: 'cricket-equipment', description: 'Bats, pads, gloves, and leather balls', sortOrder: 13 },
  { name: 'Clothing', slug: 'clothing', description: 'Lab coats, workshop aprons, and college hoodies', sortOrder: 14 },
  { name: 'Other Products', slug: 'other-products', description: 'Miscellaneous student items and drafting tools', sortOrder: 15 },
];

export const SAMPLE_REGISTRY_RECORDS = [
  { enrollmentNumber: '0101IT241068', officialName: 'Aarav Sharma', branch: 'Information Technology', admissionYear: 2024, studentStatus: 'Active' },
  { enrollmentNumber: '0101CS231042', officialName: 'Ananya Verma', branch: 'Computer Science and Engineering', admissionYear: 2023, studentStatus: 'Active' },
  { enrollmentNumber: '0101EC221015', officialName: 'Rohan Tiwari', branch: 'Electronics and Communication Engineering', admissionYear: 2022, studentStatus: 'Active' },
  { enrollmentNumber: '0101ME241089', officialName: 'Kabir Patel', branch: 'Mechanical Engineering', admissionYear: 2024, studentStatus: 'Active' },
  { enrollmentNumber: '0101EE231031', officialName: 'Sneha Mishra', branch: 'Electrical and Electronics Engineering', admissionYear: 2023, studentStatus: 'Active' },
  { enrollmentNumber: '0101CE221008', officialName: 'Vikram Chouhan', branch: 'Civil Engineering', admissionYear: 2022, studentStatus: 'Active' },
  { enrollmentNumber: '0101CS241105', officialName: 'Diya Dubey', branch: 'Computer Science and Engineering', admissionYear: 2024, studentStatus: 'Active' },
  { enrollmentNumber: '0101IT231019', officialName: 'Pranav Joshi', branch: 'Information Technology', admissionYear: 2023, studentStatus: 'Active' },
  { enrollmentNumber: '0101CS191004', officialName: 'Nikhil Jain', branch: 'Computer Science and Engineering', admissionYear: 2019, studentStatus: 'Graduated' },
  { enrollmentNumber: '0101ME221099', officialName: 'Suspended Test Record', branch: 'Mechanical Engineering', admissionYear: 2022, studentStatus: 'Suspended' },
];

export function seedInitialData(): void {
  const insertCat = db.prepare(
    `INSERT OR IGNORE INTO categories (id, name, slug, description, sortOrder) VALUES (?, ?, ?, ?, ?)`
  );
  for (const c of OFFICIAL_CATEGORIES) {
    insertCat.run(`cat_${c.slug}`, c.name, c.slug, c.description, c.sortOrder);
  }

  const insertReg = db.prepare(
    `INSERT OR IGNORE INTO student_registry (id, enrollmentNumber, officialName, branch, admissionYear, studentStatus)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const r of SAMPLE_REGISTRY_RECORDS) {
    insertReg.run(
      `reg_${r.enrollmentNumber}`,
      r.enrollmentNumber,
      r.officialName,
      r.branch,
      r.admissionYear,
      r.studentStatus
    );
  }

  // Default platform settings
  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES (?, ?)`
  );
  insertSetting.run('allowAdminVerificationFallback', 'true');
  insertSetting.run('maxImagesPerProduct', '8');
  insertSetting.run('maxActiveListingsPerStudent', '25');
  insertSetting.run('campusBannerNotice', 'Verified UIT RGPV Bhopal Students Only · Always meet at Academic Block or Hostel Common Areas');

  // Seed initial catalog items if products table is empty
  const productCount = (db.prepare(`SELECT COUNT(*) as cnt FROM products`).get() as { cnt: number }).cnt;
  if (productCount === 0) {
    seedShowcaseCatalog();
  }
}

function seedShowcaseCatalog(): void {
  // Showcase seller profiles have passwordHash = NULL (cannot be logged into; no hardcoded credentials)
  const showcaseSellers = [
    {
      id: 'showcase_seller_1',
      enrollmentNumber: '0101CS221011',
      fullName: 'Siddharth Kulkarni',
      email: 'showcase-cs@campusmart.local',
      phone: '9800000001',
      branch: 'Computer Science and Engineering',
      admissionYear: 2022,
    },
    {
      id: 'showcase_seller_2',
      enrollmentNumber: '0101EC231028',
      fullName: 'Meera Deshmukh',
      email: 'showcase-ec@campusmart.local',
      phone: '9800000002',
      branch: 'Electronics and Communication Engineering',
      admissionYear: 2023,
    },
    {
      id: 'showcase_seller_3',
      enrollmentNumber: '0101ME221044',
      fullName: 'Aditya Rajpoot',
      email: 'showcase-me@campusmart.local',
      phone: '9800000003',
      branch: 'Mechanical Engineering',
      admissionYear: 2022,
    },
  ];

  const insertSeller = db.prepare(
    `INSERT OR IGNORE INTO users (id, enrollmentNumber, fullName, email, phone, branch, admissionYear, passwordHash, role, verificationStatus, accountStatus)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'student', 'verified', 'active')`
  );
  const insertReg = db.prepare(
    `INSERT OR IGNORE INTO student_registry (id, enrollmentNumber, officialName, branch, admissionYear, studentStatus, claimedBy, verificationDate)
     VALUES (?, ?, ?, ?, ?, 'Active', ?, datetime('now'))`
  );

  for (const s of showcaseSellers) {
    insertSeller.run(s.id, s.enrollmentNumber, s.fullName, s.email, s.phone, s.branch, s.admissionYear);
    insertReg.run(`reg_${s.enrollmentNumber}`, s.enrollmentNumber, s.fullName, s.branch, s.admissionYear, s.id);
  }

  const catalog = [
    {
      id: 'prod_seed_clrs',
      sellerId: 'showcase_seller_1',
      title: 'CLRS Introduction to Algorithms & Operating Systems Bundle',
      description:
        'Clean hardcover copies of Cormen (CLRS 4th Ed), Silberschatz OS Concepts, and handwritten spiral DSA lecture notes from 4th semester CSE. No torn pages, neat pencil annotations only. Pickup near CSE Department Block.',
      categoryId: 'cat_engineering-textbooks',
      sellingPrice: 680,
      originalPrice: 1450,
      condition: 'Like New',
      productType: 'Sell',
      images: JSON.stringify(['/src/assets/images/prod_engineering_books_1795713317234.jpg']),
      contactPreference: 'Chat Only',
      availability: 'Department Block',
      status: 'active',
      viewsCount: 94,
    },
    {
      id: 'prod_seed_calc',
      sellerId: 'showcase_seller_2',
      title: 'Scientific Engineering Calculator (Matrix & Integration Ready)',
      description:
        'Exam-approved non-programmable scientific calculator with matrix solver, definite integral calculation, and fresh battery. Used carefully across 3 semesters of ECE.',
      categoryId: 'cat_calculators',
      sellingPrice: 550,
      originalPrice: 1195,
      condition: 'Like New',
      productType: 'Sell',
      images: JSON.stringify(['/src/assets/images/prod_scientific_calc_1795713316459.jpg']),
      contactPreference: 'Chat Only',
      availability: 'Campus Pickup',
      status: 'active',
      viewsCount: 128,
    },
    {
      id: 'prod_seed_laptop',
      sellerId: 'showcase_seller_1',
      title: 'Slim Aluminum Student Ultrabook 16GB RAM / 512GB NVMe',
      description:
        'Great for coding, MATLAB, VS Code, and CAD coursework. Battery holds 6.5 hours easily. Comes with original Type-C charger and padded sleeve. Open to serious campus buyers inspecting in person.',
      categoryId: 'cat_laptops-and-computers',
      sellingPrice: 31500,
      originalPrice: 58000,
      condition: 'Good',
      productType: 'Sell',
      images: JSON.stringify(['/src/assets/images/prod_student_laptop_1795713316938.jpg']),
      contactPreference: 'Chat Only',
      availability: 'Campus Pickup',
      status: 'active',
      viewsCount: 215,
    },
    {
      id: 'prod_seed_cycle',
      sellerId: 'showcase_seller_3',
      title: 'Navy & Silver Commuter Gear Bicycle with U-Lock & Rack',
      description:
        'Smooth 7-speed commuter cycle ideal for riding between UIT hostels, main library, and Bhopal campus gates. Recently serviced brakes and chain. Includes frame bag and heavy-duty U-lock.',
      categoryId: 'cat_cycles',
      sellingPrice: 4800,
      originalPrice: 9200,
      condition: 'Good',
      productType: 'Sell',
      images: JSON.stringify(['/src/assets/images/prod_campus_cycle_1795713317285.jpg']),
      contactPreference: 'Chat Only',
      availability: 'Hostel Delivery',
      status: 'active',
      viewsCount: 162,
    },
    {
      id: 'prod_seed_hostel',
      sellerId: 'showcase_seller_2',
      title: 'LED Study Desk Lamp + Wooden Organizer + Stainless Kettle Set',
      description:
        'Complete hostel study desk combo: adjustable warm/cool LED lamp, 1.5L stainless electric kettle (auto shut-off), and oak desk caddy. Available individually or as a bundle.',
      categoryId: 'cat_hostel-essentials',
      sellingPrice: 950,
      originalPrice: 2100,
      condition: 'Like New',
      productType: 'Sell',
      images: JSON.stringify(['/src/assets/images/prod_hostel_lamp_kit_1795713318396.jpg']),
      contactPreference: 'Chat Only',
      availability: 'Hostel Delivery',
      status: 'active',
      viewsCount: 81,
    },
    {
      id: 'prod_seed_donate_notes',
      sellerId: 'showcase_seller_1',
      title: '1st & 2nd Semester RGPV Physics, Maths & BEEE Notes (Free)',
      description:
        'Passing forward neatly bound RGPV B.Tech 1st year notes, previous 5-year solved question banks, and lab records for incoming juniors. Free pickup at Central Library.',
      categoryId: 'cat_books-and-notes',
      sellingPrice: 0,
      originalPrice: 450,
      condition: 'Good',
      productType: 'Donate',
      images: JSON.stringify(['/src/assets/images/prod_engineering_books_1795713317234.jpg']),
      contactPreference: 'Chat Only',
      availability: 'Campus Pickup',
      status: 'active',
      viewsCount: 143,
    },
    {
      id: 'prod_seed_exchange_calc',
      sellerId: 'showcase_seller_3',
      title: 'Scientific Calculator — Exchange for Engineering Drawing Mini Drafter',
      description:
        'Looking to exchange my spare scientific calculator in crisp condition for a clean Omega/Camlin mini drafter and set-square kit for 2nd semester.',
      categoryId: 'cat_calculators',
      sellingPrice: 0,
      originalPrice: 950,
      condition: 'Good',
      productType: 'Exchange',
      images: JSON.stringify(['/src/assets/images/prod_scientific_calc_1795713316459.jpg']),
      contactPreference: 'Chat Only',
      availability: 'Department Block',
      status: 'active',
      viewsCount: 47,
    },
    {
      id: 'prod_seed_sold_lamp',
      sellerId: 'showcase_seller_3',
      title: 'Hostel Study Table Lamp & Organizer (Sold to Junior)',
      description:
        'Minimalist matte white study lamp and wooden stationery tray handed over at Hostel Block B.',
      categoryId: 'cat_hostel-essentials',
      sellingPrice: 480,
      originalPrice: 1100,
      condition: 'Like New',
      productType: 'Sell',
      images: JSON.stringify(['/src/assets/images/prod_hostel_lamp_kit_1795713318396.jpg']),
      contactPreference: 'Chat Only',
      availability: 'Hostel Delivery',
      status: 'sold',
      viewsCount: 112,
    },
  ];

  const insertProd = db.prepare(
    `INSERT OR IGNORE INTO products (id, sellerId, title, description, categoryId, sellingPrice, originalPrice, condition, productType, images, contactPreference, availability, status, viewsCount)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const p of catalog) {
    insertProd.run(
      p.id,
      p.sellerId,
      p.title,
      p.description,
      p.categoryId,
      p.sellingPrice,
      p.originalPrice,
      p.condition,
      p.productType,
      p.images,
      p.contactPreference,
      p.availability,
      p.status,
      p.viewsCount
    );
  }

  // Seed a sample verified review on showcase seller 1
  db.prepare(
    `INSERT OR IGNORE INTO reviews (id, productId, reviewerId, sellerId, rating, comment)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    'prod_seed_sold_lamp',
    'showcase_seller_2',
    'showcase_seller_3',
    5,
    'Prompt handover near the hostel gate and item matched the photos accurately.'
  );
}
