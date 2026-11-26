export type UserRole = 'student' | 'admin' | 'super_admin';
export type VerificationStatus = 'pending_otp' | 'pending_admin' | 'verified' | 'rejected';
export type AccountStatus = 'active' | 'suspended';

export interface User {
  id: string;
  enrollmentNumber: string;
  fullName: string;
  collegeEmail: string | null;
  email: string;
  phone: string;
  branch: string;
  admissionYear: number;
  role: UserRole;
  verificationStatus: VerificationStatus;
  accountStatus: AccountStatus;
  profilePicture: string | null;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  activeCount?: number;
}

export type ProductCondition = 'Brand New' | 'Like New' | 'Good' | 'Fair';
export type ProductType = 'Sell' | 'Exchange' | 'Donate';
export type ProductStatus = 'draft' | 'active' | 'paused' | 'sold' | 'removed';

export interface Product {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  sellingPrice: number;
  originalPrice: number | null;
  condition: ProductCondition;
  productType: ProductType;
  images: string[];
  contactPreference: 'Chat Only' | 'Chat & Phone';
  availability: string;
  status: ProductStatus;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
  sellerName: string;
  sellerBranch: string;
  sellerAdmissionYear: number;
  sellerVerificationStatus: VerificationStatus;
  sellerRating: number;
  sellerReviewCount: number;
  sellerPhone?: string | null;
  sellerProfilePicture?: string | null;
  isWishlisted?: boolean;
  wishlistCount?: number;
  pendingOffersCount?: number;
}

export interface Review {
  id: string;
  productId: string;
  productTitle?: string;
  reviewerName: string;
  reviewerBranch: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface OfferHistoryEntry {
  actorId: string;
  actorName: string;
  action: 'submitted' | 'accept' | 'reject' | 'counter';
  amount: number;
  note: string | null;
  timestamp: string;
}

export interface Offer {
  id: string;
  productId: string;
  productTitle: string;
  askingPrice: number;
  productImages: string[];
  productStatus: ProductStatus;
  buyerId: string;
  buyerName: string;
  buyerBranch: string;
  sellerId: string;
  sellerName: string;
  sellerBranch: string;
  amount: number;
  counterAmount: number | null;
  note: string | null;
  status: 'pending' | 'accepted' | 'rejected' | 'countered';
  history: OfferHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface Conversation {
  id: string;
  productId: string;
  productTitle: string;
  productPrice: number;
  productImages: string[];
  productStatus: ProductStatus;
  buyerId: string;
  buyerName: string;
  buyerBranch: string;
  sellerId: string;
  sellerName: string;
  sellerBranch: string;
  blockedBy: string | null;
  lastMessage: string | null;
  unreadCount: number;
  lastMessageAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  content: string;
  imageUrl: string | null;
  isRead: number;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  isRead: number;
  createdAt: string;
}

export interface StudentRegistryEntry {
  id: string;
  enrollmentNumber: string;
  officialName: string;
  branch: string;
  admissionYear: number;
  studentStatus: 'Active' | 'Graduated' | 'Suspended';
  claimedBy: string | null;
  verificationDate: string | null;
  createdAt: string;
}

export type AppRoute =
  | { name: 'home' }
  | { name: 'browse'; category?: string; query?: string; productType?: string }
  | { name: 'categories' }
  | { name: 'product'; id: string }
  | { name: 'sell'; editId?: string }
  | { name: 'dashboard'; tab?: 'listings' | 'wishlist' | 'messages' | 'offers' | 'reviews' | 'settings'; conversationId?: string }
  | { name: 'admin'; tab?: 'overview' | 'students' | 'registry' | 'products' | 'reports' | 'analytics' | 'audit' }
  | { name: 'auth'; mode?: 'login' | 'register' | 'reset' | 'admin_bootstrap' }
  | { name: 'about' };
