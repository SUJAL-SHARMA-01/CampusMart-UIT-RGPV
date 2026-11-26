import {
  ArrowLeft,
  Check,
  Flag,
  Heart,
  IndianRupee,
  MessageSquare,
  Package,
  Share2,
  Star,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest, formatINR, formatShortDate } from '../lib/api.ts';
import type { AppRoute, Product, Review, User } from '../types.ts';

interface ProductDetailViewProps {
  productId: string;
  user: User | null;
  token: string | null;
  onNavigate: (route: AppRoute) => void;
  onToggleWishlist: (productId: string, currentlyWishlisted: boolean) => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function ProductDetailView({
  productId,
  user,
  token,
  onNavigate,
  onToggleWishlist,
  onToast,
}: ProductDetailViewProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  const [offerOpen, setOfferOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [offerNote, setOfferNote] = useState('');
  const [submittingOffer, setSubmittingOffer] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Misleading price or condition');
  const [reportDetails, setReportDetails] = useState('');

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);

  const loadProduct = async () => {
    try {
      setLoading(true);
      const data = await apiRequest<{ product: Product; reviews: Review[] }>(`/api/products/${productId}`, {
        token,
      });
      setProduct(data.product);
      setReviews(data.reviews);
      setActiveImgIdx(0);
    } catch (err: any) {
      onToast(err.message || 'Unable to load listing', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProduct();
  }, [productId, token]);

  const requireVerifiedAction = (): boolean => {
    if (!user || !token) {
      onNavigate({ name: 'auth', mode: 'login' });
      return false;
    }
    if (user.verificationStatus !== 'verified' && user.role === 'student') {
      onToast('Complete email OTP or admin verification in your Dashboard to message or make offers.', 'error');
      return false;
    }
    return true;
  };

  const handleStartChat = async () => {
    if (!product || !requireVerifiedAction()) return;
    try {
      const res = await apiRequest<{ conversationId: string }>('/api/conversations', {
        method: 'POST',
        token,
        body: { productId: product.id },
      });
      onNavigate({ name: 'dashboard', tab: 'messages', conversationId: res.conversationId });
    } catch (err: any) {
      onToast(err.message || 'Unable to start chat', 'error');
    }
  };

  const handleOfferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !requireVerifiedAction()) return;
    try {
      setSubmittingOffer(true);
      await apiRequest('/api/offers', {
        method: 'POST',
        token,
        body: {
          productId: product.id,
          amount: Number(offerAmount),
          note: offerNote.trim() || undefined,
        },
      });
      setOfferOpen(false);
      setOfferAmount('');
      setOfferNote('');
      onToast('Price offer sent to the seller!', 'success');
    } catch (err: any) {
      onToast(err.message || 'Failed to submit offer', 'error');
    } finally {
      setSubmittingOffer(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !user || !token) {
      onNavigate({ name: 'auth', mode: 'login' });
      return;
    }
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        token,
        body: {
          targetType: 'product',
          targetProductId: product.id,
          reason: reportReason,
          details: reportDetails.trim() || undefined,
        },
      });
      setReportOpen(false);
      setReportDetails('');
      onToast('Report submitted for moderator review.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Failed to submit report', 'error');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !requireVerifiedAction()) return;
    try {
      await apiRequest('/api/reviews', {
        method: 'POST',
        token,
        body: { productId: product.id, rating: reviewRating, comment: reviewComment },
      });
      setReviewComment('');
      onToast('Review published!', 'success');
      await loadProduct();
    } catch (err: any) {
      onToast(err.message || 'Unable to submit review', 'error');
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      onToast('Copy the page URL from your browser bar to share.', 'success');
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="h-96 rounded-xl bg-slate-200/70 dark:bg-[#111C2F] animate-pulse" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-xl font-bold mb-2">Listing not found</h1>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'browse' })}
          className="px-4 py-2 bg-[#0F1E36] text-white text-sm rounded-lg"
        >
          Back to Browse
        </button>
      </div>
    );
  }

  const isOwner = user?.id === product.sellerId;
  const activeImg = product.images?.[activeImgIdx];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 pb-24">
      <button
        type="button"
        onClick={() => onNavigate({ name: 'browse' })}
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-[#0F1E36] dark:hover:text-white mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Marketplace</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Sticky Image Gallery */}
        <div className="lg:col-span-7 space-y-3 lg:sticky lg:top-20">
          <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl overflow-hidden flex items-center justify-center">
            {activeImg ? (
              <img
                src={activeImg}
                alt={product.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center text-slate-400">
                <Package className="w-12 h-12 mb-2" />
                <span className="text-sm">No product image uploaded</span>
              </div>
            )}
          </div>

          {product.images && product.images.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {product.images.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImgIdx(i)}
                  className={`w-20 h-16 rounded-lg overflow-hidden border-2 shrink-0 ${
                    i === activeImgIdx
                      ? 'border-emerald-700 dark:border-emerald-400'
                      : 'border-slate-200 dark:border-[#1E2D45]'
                  }`}
                >
                  <img src={img} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {/* Description & Specs */}
          <div className="p-6 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#0F1E36] dark:text-white">
              Product Details
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {product.description}
            </p>
            <div className="pt-4 border-t border-slate-100 dark:border-[#1E2D45] grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <span className="block text-slate-500 dark:text-slate-400">Condition</span>
                <span className="font-medium text-[#0F1E36] dark:text-white">{product.condition}</span>
              </div>
              <div>
                <span className="block text-slate-500 dark:text-slate-400">Listing Type</span>
                <span className="font-medium text-[#0F1E36] dark:text-white">{product.productType}</span>
              </div>
              <div>
                <span className="block text-slate-500 dark:text-slate-400">Pickup Preference</span>
                <span className="font-medium text-[#0F1E36] dark:text-white">{product.availability}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Contiguous Purchase & Seller Module */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-20">
          <div className="p-6 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl space-y-5">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span>{product.categoryName}</span>
                <span aria-hidden="true">·</span>
                <span>Listed {formatShortDate(product.createdAt)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{product.viewsCount} views</span>
              </div>
              <h1 className="font-display text-2xl font-bold text-[#0F1E36] dark:text-white leading-snug mb-3">
                {product.title}
              </h1>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatINR(product.sellingPrice, product.productType)}
                </span>
                {product.originalPrice && product.originalPrice > product.sellingPrice && (
                  <span className="font-mono text-sm text-slate-400 line-through tabular-nums">
                    ₹{product.originalPrice}
                  </span>
                )}
              </div>
            </div>

            {product.status === 'sold' ? (
              <div className="p-3 bg-slate-100 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-medium text-center text-slate-700 dark:text-slate-300">
                This item has already been sold.
              </div>
            ) : isOwner ? (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'sell', editId: product.id })}
                  className="w-full py-2.5 bg-[#0F1E36] dark:bg-emerald-600 text-white text-sm font-medium rounded-lg"
                >
                  Edit Your Listing
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'dashboard', tab: 'listings' })}
                  className="w-full py-2.5 border border-slate-300 dark:border-[#243652] text-sm font-medium rounded-lg"
                >
                  Manage in Dashboard
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleStartChat}
                  className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Chat with Seller</span>
                </button>

                {product.productType === 'Sell' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (requireVerifiedAction()) setOfferOpen(true);
                    }}
                    className="w-full py-2.5 px-4 bg-[#0F1E36] hover:bg-slate-800 dark:bg-[#1A2B48] dark:hover:bg-[#24395D] text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <IndianRupee className="w-4 h-4" />
                    <span>Make an Offer</span>
                  </button>
                )}

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!user) {
                        onNavigate({ name: 'auth', mode: 'login' });
                        return;
                      }
                      await onToggleWishlist(product.id, Boolean(product.isWishlisted));
                      await loadProduct();
                    }}
                    className={`py-2 px-2 text-xs font-medium rounded-lg border flex items-center justify-center gap-1.5 ${
                      product.isWishlisted
                        ? 'border-emerald-700 text-emerald-700 dark:border-emerald-400 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-[#1E2D45] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${product.isWishlisted ? 'fill-current' : ''}`} />
                    <span>{product.isWishlisted ? 'Saved' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="py-2 px-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E2D45] text-slate-700 dark:text-slate-300 flex items-center justify-center gap-1.5"
                  >
                    {copiedShare ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                    <span>{copiedShare ? 'Copied' : 'Share'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) onNavigate({ name: 'auth', mode: 'login' });
                      else setReportOpen(true);
                    }}
                    className="py-2 px-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E2D45] text-slate-700 dark:text-slate-300 hover:text-rose-600 flex items-center justify-center gap-1.5"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Report</span>
                  </button>
                </div>
              </div>
            )}

            {/* Seller Public Card (No enrollment number exposed!) */}
            <div className="pt-5 border-t border-slate-100 dark:border-[#1E2D45]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Seller Profile
              </p>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#0F1E36] dark:text-white">{product.sellerName}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {product.sellerBranch} · Admission Batch {product.sellerAdmissionYear}
                  </p>
                  {product.sellerPhone && (
                    <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                      Phone: {product.sellerPhone}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-1 text-sm font-mono font-semibold text-[#0F1E36] dark:text-white tabular-nums">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <span>{product.sellerRating > 0 ? product.sellerRating.toFixed(1) : 'New'}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {product.sellerReviewCount} reviews
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Seller Reviews */}
          <div className="p-6 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl space-y-4">
            <h3 className="font-display text-base font-semibold text-[#0F1E36] dark:text-white">
              Seller Reviews
            </h3>
            {reviews.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No reviews recorded for this seller yet.
              </p>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div key={rev.id} className="pb-3 border-b last:border-b-0 border-slate-100 dark:border-[#1E2D45]">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-[#0F1E36] dark:text-white">
                        {rev.reviewerName} · {rev.reviewerBranch}
                      </span>
                      <span className="font-mono text-amber-600 tabular-nums">{rev.rating}/5 ★</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}

            {user && !isOwner && (
              <form onSubmit={handleReviewSubmit} className="pt-3 border-t border-slate-100 dark:border-[#1E2D45] space-y-2.5">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Leave a Seller Review</p>
                <div className="flex items-center gap-2">
                  <select
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="px-2.5 py-1.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Stars
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share your campus exchange experience..."
                    className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-[#0F1E36] dark:bg-emerald-600 text-white text-xs font-medium rounded-lg"
                  >
                    Post
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Make an Offer Modal */}
      {offerOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleOfferSubmit}
            className="w-full max-w-md bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#0F1E36] dark:text-white">
              Submit Price Offer
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Asking price: <span className="font-mono font-semibold">₹{product.sellingPrice}</span>
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">Your Offer Amount (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={offerAmount}
                onChange={(e) => setOfferAmount(e.target.value)}
                placeholder="e.g. 550"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Message to Seller (Optional)</label>
              <textarea
                rows={2}
                value={offerNote}
                onChange={(e) => setOfferNote(e.target.value)}
                placeholder="Can pick up near Academic Block tomorrow at 2 PM..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOfferOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#1E2D45] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingOffer}
                className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-lg disabled:opacity-50"
              >
                {submittingOffer ? 'Sending...' : 'Send Offer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Listing Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#0F1E36] dark:text-white">
              Report Listing
            </h2>
            <div>
              <label className="block text-xs font-medium mb-1">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              >
                <option>Misleading price or condition</option>
                <option>Prohibited or restricted item</option>
                <option>Suspected scam or impersonation</option>
                <option>Duplicate spam listing</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Additional Details</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Provide specific context for UIT CampusMart moderators..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#1E2D45] rounded-lg"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-medium bg-rose-600 text-white rounded-lg">
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
