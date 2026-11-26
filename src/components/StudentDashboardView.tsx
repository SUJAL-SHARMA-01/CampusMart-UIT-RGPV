import { CheckCircle2, LogOut, Moon, Package, ShieldAlert, Sun } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { apiRequest, formatINR, formatShortDate } from '../lib/api.ts';
import type { AppRoute, Offer, Product, Review, User } from '../types.ts';
import { ChatPanel } from './ChatPanel.tsx';
import { ProductCard } from './ProductCard.tsx';

interface StudentDashboardViewProps {
  user: User;
  token: string;
  socket: Socket | null;
  initialTab?: 'listings' | 'wishlist' | 'messages' | 'offers' | 'reviews' | 'settings';
  initialConversationId?: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onNavigate: (route: AppRoute) => void;
  onToggleWishlist: (productId: string, currentlyWishlisted: boolean) => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function StudentDashboardView({
  user,
  token,
  socket,
  initialTab = 'listings',
  initialConversationId,
  darkMode,
  onToggleDarkMode,
  onUserUpdated,
  onLogout,
  onNavigate,
  onToggleWishlist,
  onToast,
}: StudentDashboardViewProps) {
  const [tab, setTab] = useState<'listings' | 'wishlist' | 'messages' | 'offers' | 'reviews' | 'settings'>(
    initialTab
  );
  const [listingFilter, setListingFilter] = useState<'all' | 'active' | 'sold' | 'draft' | 'paused'>('all');
  const [myListings, setMyListings] = useState<Product[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [counterValues, setCounterValues] = useState<Record<string, string>>({});

  // Profile Settings
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone);
  const [collegeEmail, setCollegeEmail] = useState(user.collegeEmail || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadTabData = async () => {
    try {
      const [listRes, wishRes, offerRes, revRes] = await Promise.all([
        apiRequest<{ products: Product[] }>('/api/products/mine', { token }),
        apiRequest<{ products: Product[] }>('/api/wishlist', { token }),
        apiRequest<{ offers: Offer[] }>('/api/offers', { token }),
        apiRequest<{ reviews: Review[] }>('/api/reviews/mine', { token }),
      ]);
      setMyListings(listRes.products);
      setWishlist(wishRes.products);
      setOffers(offerRes.offers);
      setReviews(revRes.reviews);
    } catch (err: any) {
      onToast(err.message || 'Failed to load dashboard data', 'error');
    }
  };

  useEffect(() => {
    loadTabData();
  }, [token]);

  useEffect(() => {
    if (!socket) return;
    const onOfferUpdate = () => loadTabData();
    socket.on('offer:updated', onOfferUpdate);
    return () => {
      socket.off('offer:updated', onOfferUpdate);
    };
  }, [socket]);

  const handleListingStatus = async (productId: string, status: 'active' | 'paused' | 'sold') => {
    try {
      await apiRequest(`/api/products/${productId}`, { method: 'PATCH', token, body: { status } });
      onToast(`Listing marked as ${status}.`, 'success');
      await loadTabData();
    } catch (err: any) {
      onToast(err.message || 'Update failed', 'error');
    }
  };

  const handleDeleteListing = async (productId: string) => {
    try {
      await apiRequest(`/api/products/${productId}`, { method: 'DELETE', token });
      onToast('Listing deleted.', 'success');
      await loadTabData();
    } catch (err: any) {
      onToast(err.message || 'Delete failed', 'error');
    }
  };

  const handleOfferAction = async (offerId: string, action: 'accept' | 'reject' | 'counter') => {
    try {
      const counterAmount = action === 'counter' ? Number(counterValues[offerId]) : undefined;
      await apiRequest(`/api/offers/${offerId}`, {
        method: 'PATCH',
        token,
        body: { action, counterAmount },
      });
      onToast(`Offer ${action}ed.`, 'success');
      await loadTabData();
    } catch (err: any) {
      onToast(err.message || 'Offer update failed', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingProfile(true);
      const res = await apiRequest<{ user: User }>('/api/auth/me', {
        method: 'PATCH',
        token,
        body: { fullName, phone, collegeEmail },
      });
      onUserUpdated(res.user);
      onToast('Account settings updated.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Unable to update settings', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const filteredListings =
    listingFilter === 'all' ? myListings : myListings.filter((p) => p.status === listingFilter);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-24 space-y-6">
      {/* Header Card */}
      <div className="p-6 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Welcome back to UIT CampusMart
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0F1E36] dark:text-white">
            {user.fullName}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-mono">Enrollment: {user.enrollmentNumber}</span>
            <span aria-hidden="true">·</span>
            <span>{user.branch}</span>
            <span aria-hidden="true">·</span>
            <span>Batch {user.admissionYear}</span>
            <span aria-hidden="true">·</span>
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                user.verificationStatus === 'verified'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {user.verificationStatus === 'verified' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              <span>
                {user.verificationStatus === 'verified'
                  ? 'Verified Student'
                  : `Verification: ${user.verificationStatus.replace('_', ' ')}`}
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user.verificationStatus !== 'verified' && user.role === 'student' && (
            <button
              type="button"
              onClick={() => onNavigate({ name: 'auth', mode: 'register' })}
              className="px-3.5 py-2 text-xs font-medium bg-amber-600 text-white rounded-lg"
            >
              Verify Account
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate({ name: 'sell' })}
            className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
          >
            + New Listing
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-[#1E2D45] rounded-lg inline-flex items-center gap-1.5 hover:text-rose-600"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg overflow-x-auto">
        {(
          [
            { id: 'listings', label: `My Listings (${myListings.length})` },
            { id: 'wishlist', label: `Wishlist (${wishlist.length})` },
            { id: 'messages', label: 'Messages' },
            { id: 'offers', label: `Offers (${offers.length})` },
            { id: 'reviews', label: `Reviews (${reviews.length})` },
            { id: 'settings', label: 'Account Settings' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white dark:bg-[#0A1220] text-[#0F1E36] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#0F1E36] dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB: MY LISTINGS */}
      {tab === 'listings' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'active', 'sold', 'paused', 'draft'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setListingFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border capitalize ${
                  listingFilter === st
                    ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-emerald-600 dark:border-emerald-600'
                    : 'bg-white dark:bg-[#111C2F] border-slate-200 dark:border-[#1E2D45]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredListings.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
              <Package className="w-8 h-8 mx-auto text-slate-400 mb-2" />
              <p className="text-sm font-medium mb-1">No listings in this status</p>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'sell' })}
                className="mt-2 px-4 py-2 bg-emerald-700 text-white text-xs font-medium rounded-lg"
              >
                Post Your First Product
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredListings.map((item) => (
                <div
                  key={item.id}
                  className="p-4 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl flex gap-4"
                >
                  <div className="w-24 h-20 rounded-lg bg-slate-100 dark:bg-[#0A1220] overflow-hidden shrink-0">
                    {item.images[0] ? (
                      <img src={item.images[0]} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Package className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="capitalize font-medium text-emerald-700 dark:text-emerald-400">
                          {item.status}
                        </span>
                        <span className="font-mono tabular-nums">{item.viewsCount} views</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate({ name: 'product', id: item.id })}
                        className="text-sm font-semibold text-[#0F1E36] dark:text-white truncate block text-left hover:underline"
                      >
                        {item.title}
                      </button>
                      <p className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatINR(item.sellingPrice, item.productType)}
                      </p>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onNavigate({ name: 'sell', editId: item.id })}
                        className="px-2.5 py-1 text-[11px] border border-slate-200 dark:border-[#1E2D45] rounded"
                      >
                        Edit
                      </button>
                      {item.status !== 'sold' && (
                        <button
                          type="button"
                          onClick={() => handleListingStatus(item.id, 'sold')}
                          className="px-2.5 py-1 text-[11px] bg-emerald-700 text-white rounded"
                        >
                          Mark Sold
                        </button>
                      )}
                      {item.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleListingStatus(item.id, 'paused')}
                          className="px-2.5 py-1 text-[11px] border border-slate-200 dark:border-[#1E2D45] rounded"
                        >
                          Pause
                        </button>
                      ) : item.status === 'paused' || item.status === 'draft' ? (
                        <button
                          type="button"
                          onClick={() => handleListingStatus(item.id, 'active')}
                          className="px-2.5 py-1 text-[11px] bg-[#0F1E36] text-white rounded"
                        >
                          Publish
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleDeleteListing(item.id)}
                        className="px-2.5 py-1 text-[11px] text-rose-600 border border-rose-200 dark:border-rose-900 rounded"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: WISHLIST */}
      {tab === 'wishlist' && (
        <div>
          {wishlist.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl text-sm text-slate-500">
              Your wishlist is empty. Save items while browsing to track prices.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {wishlist.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onOpen={(id) => onNavigate({ name: 'product', id })}
                  onToggleWishlist={async (id, cur) => {
                    await onToggleWishlist(id, cur);
                    await loadTabData();
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: MESSAGES */}
      {tab === 'messages' && (
        <ChatPanel
          user={user}
          token={token}
          socket={socket}
          initialConversationId={initialConversationId}
          onToast={onToast}
        />
      )}

      {/* TAB: OFFERS & NEGOTIATIONS */}
      {tab === 'offers' && (
        <div className="space-y-4">
          {offers.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl text-sm text-slate-500">
              No price negotiations yet.
            </div>
          ) : (
            offers.map((offer) => {
              const isSeller = offer.sellerId === user.id;
              return (
                <div
                  key={offer.id}
                  className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isSeller ? `Offer from ${offer.buyerName} (${offer.buyerBranch})` : `Your offer to ${offer.sellerName}`} ·{' '}
                        <span className="capitalize font-semibold text-[#0F1E36] dark:text-white">{offer.status}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate({ name: 'product', id: offer.productId })}
                        className="font-display text-base font-semibold hover:underline text-left"
                      >
                        {offer.productTitle}
                      </button>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        {offer.status === 'countered' && offer.counterAmount
                          ? `Counter: ₹${offer.counterAmount}`
                          : `Offer: ₹${offer.amount}`}
                      </p>
                      <p className="text-xs text-slate-500">Asking: ₹{offer.askingPrice}</p>
                    </div>
                  </div>

                  {/* Offer Negotiation History */}
                  <div className="pt-2 border-t border-slate-100 dark:border-[#1E2D45] space-y-1">
                    {offer.history.map((h, i) => (
                      <p key={i} className="text-xs text-slate-600 dark:text-slate-400">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{h.actorName}</span>{' '}
                        {h.action} <span className="font-mono">₹{h.amount}</span>
                        {h.note ? ` — "${h.note}"` : ''} ·{' '}
                        <span className="font-mono text-[11px]">{formatShortDate(h.timestamp)}</span>
                      </p>
                    ))}
                  </div>

                  {/* Actions */}
                  {((isSeller && offer.status === 'pending') || (!isSeller && offer.status === 'countered')) && (
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOfferAction(offer.id, 'accept')}
                        className="px-3.5 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-lg"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOfferAction(offer.id, 'reject')}
                        className="px-3.5 py-1.5 text-xs font-medium bg-rose-600 text-white rounded-lg"
                      >
                        Reject
                      </button>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          placeholder="Counter ₹"
                          value={counterValues[offer.id] || ''}
                          onChange={(e) =>
                            setCounterValues((prev) => ({ ...prev, [offer.id]: e.target.value }))
                          }
                          className="w-28 px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => handleOfferAction(offer.id, 'counter')}
                          className="px-3 py-1.5 text-xs font-medium bg-[#0F1E36] dark:bg-[#1E2D45] text-white rounded-lg"
                        >
                          Counteroffer
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB: REVIEWS */}
      {tab === 'reviews' && (
        <div className="space-y-3">
          {reviews.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl text-sm text-slate-500">
              You have not received any seller reviews yet.
            </div>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.id}
                className="p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#0F1E36] dark:text-white">
                    {rev.reviewerName} · {rev.reviewerBranch}
                  </span>
                  <span className="font-mono text-amber-600">{rev.rating}/5 ★</span>
                </div>
                <p className="text-xs text-slate-500 mb-1">On: {rev.productTitle}</p>
                <p className="text-sm text-slate-700 dark:text-slate-300">{rev.comment}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: ACCOUNT SETTINGS */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 p-6 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#0F1E36] dark:text-white">
              Account Settings
            </h2>
            <div>
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Phone Number</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">College Email</label>
              <input
                type="email"
                value={collegeEmail}
                onChange={(e) => setCollegeEmail(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 bg-emerald-700 text-white text-sm font-medium rounded-lg"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>

          <div className="lg:col-span-5 p-6 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl space-y-4 h-fit">
            <h2 className="font-display text-lg font-bold text-[#0F1E36] dark:text-white">
              Appearance & Privacy
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Switch between light and dark marketplace themes. Your enrollment number (<span className="font-mono">{user.enrollmentNumber}</span>) is never exposed on public listings.
            </p>
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="w-full py-2.5 px-4 border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-medium flex items-center justify-center gap-2"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>Switch to {darkMode ? 'Light' : 'Dark'} Mode</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
