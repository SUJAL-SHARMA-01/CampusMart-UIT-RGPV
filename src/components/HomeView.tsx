import {
  ArrowRight,
  BookOpen,
  Calculator,
  Laptop,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  UserCheck,
  MessageSquare,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import type { AppRoute, Category, Product, User } from '../types.ts';
import { ProductCard } from './ProductCard.tsx';

interface HomeViewProps {
  user: User | null;
  token: string | null;
  categories: Category[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onNavigate: (route: AppRoute) => void;
  onToggleWishlist: (productId: string, currentlyWishlisted: boolean) => Promise<void>;
}

interface FeaturedPayload {
  recent: Product[];
  trending: Product[];
  donations: Product[];
  recentlySold: Product[];
  settings: Record<string, string>;
}

export function HomeView({
  user,
  token,
  categories,
  darkMode,
  onToggleDarkMode,
  onNavigate,
  onToggleWishlist,
}: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [activeShelf, setActiveShelf] = useState<'recent' | 'trending' | 'donations' | 'sold'>('recent');
  const [featured, setFeatured] = useState<FeaturedPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadFeatured = async () => {
    try {
      setLoading(true);
      const data = await apiRequest<FeaturedPayload>('/api/products/featured', { token });
      setFeatured(data);
    } catch (err) {
      console.error('Failed to load featured products:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeatured();
  }, [token]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate({
      name: 'browse',
      query: searchQuery.trim() || undefined,
      category: selectedCategory !== 'all' ? selectedCategory : undefined,
    });
  };

  const handleWishlistClick = async (productId: string, currentlyWishlisted: boolean) => {
    await onToggleWishlist(productId, currentlyWishlisted);
    await loadFeatured();
  };

  const shelfProducts =
    activeShelf === 'recent'
      ? featured?.recent || []
      : activeShelf === 'trending'
      ? featured?.trending || []
      : activeShelf === 'donations'
      ? featured?.donations || []
      : featured?.recentlySold || [];

  const quickCategories = [
    { slug: 'books-and-notes', label: 'Books & Notes', icon: BookOpen },
    { slug: 'engineering-textbooks', label: 'Textbooks', icon: BookOpen },
    { slug: 'calculators', label: 'Calculators', icon: Calculator },
    { slug: 'laptops-and-computers', label: 'Laptops', icon: Laptop },
    { slug: 'cycles', label: 'Cycles', icon: ArrowRight },
    { slug: 'hostel-essentials', label: 'Hostel Essentials', icon: ArrowRight },
    { slug: 'sports-equipment', label: 'Sports', icon: ArrowRight },
  ];

  return (
    <div className="pb-16 md:pb-12">
      {/* Slim Campus Governance Strip */}
      <div className="bg-[#0F1E36] text-slate-200 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-4 text-xs">
          <p className="truncate">
            {featured?.settings?.campusBannerNotice ||
              'University Institute of Technology, RGPV Bhopal · Verified Student Community Marketplace'}
          </p>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex items-center gap-1.5 text-slate-200 hover:text-white whitespace-nowrap shrink-0"
            aria-label="Toggle light and dark appearance"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        </div>
      </div>

      {/* Hero Split Section */}
      <section className="bg-white dark:bg-[#0D1729] border-b border-slate-200 dark:border-[#1E2D45]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs font-medium tracking-wide text-emerald-700 dark:text-emerald-400 mb-3">
                University Institute of Technology · RGPV Bhopal, Madhya Pradesh
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#0F1E36] dark:text-white leading-[1.12] [text-wrap:balance] max-w-2xl mb-4">
                Buy and Sell Within Your UIT RGPV Community.
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                From textbooks and calculators to cycles, laptops and hostel essentials – find everything you need from fellow UIT students.
              </p>
            </div>

            {/* Integrated Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="flex flex-col sm:flex-row gap-2.5 p-2 bg-slate-50 dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl"
            >
              <div className="flex-1 flex items-center gap-2.5 px-3">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search calculators, CLRS, cycles, study lamps..."
                  className="w-full py-2 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter by category"
                className="px-3 py-2 bg-white dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#0F1E36] hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Search
              </button>
            </form>

            {/* Primary CTAs */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate({ name: 'browse' })}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
              >
                <span>Browse Marketplace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  user ? onNavigate({ name: 'sell' }) : onNavigate({ name: 'auth', mode: 'register' })
                }
                className="px-5 py-2.5 bg-white dark:bg-[#111C2F] border border-slate-300 dark:border-[#243652] hover:border-slate-400 text-[#0F1E36] dark:text-slate-100 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {user ? 'Sell Your Product' : 'Register with RGPV Enrollment'}
              </button>
            </div>
          </div>

          {/* Right Hero Photography */}
          <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 dark:border-[#1E2D45] min-h-[240px] bg-slate-100 dark:bg-[#111C2F]">
            <img
              src="/assets/aistudio/28332_main_building_c5983000.webp"
              alt="Rajiv Gandhi Proudyogiki Vishwavidyalaya (RGPV) Bhopal main campus building"
              referrerPolicy="no-referrer"
              className="w-full h-full lg:absolute lg:inset-0 object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/45 to-transparent text-white">
              <p className="text-xs font-medium text-emerald-300">Your Campus. Your Marketplace.</p>
              <p className="text-sm font-medium">
                Enrollment-verified peer exchanges inside UIT RGPV Bhopal.
              </p>
            </div>
          </div>
        </div>

        {/* Category Shortcut Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-6">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {quickCategories.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => onNavigate({ name: 'browse', category: cat.slug })}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#111C2F] hover:bg-emerald-50 hover:text-emerald-800 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300 border border-slate-200 dark:border-[#1E2D45] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {cat.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onNavigate({ name: 'browse', productType: 'Donate' })}
              className="px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Free Donations
            </button>
          </div>
        </div>
      </section>

      {/* Main Marketplace Shelf (Tabbed Collections) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0F1E36] dark:text-white">
              Campus Listings
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Verified items posted by active UIT RGPV students across branches and hostels.
            </p>
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg self-start">
            {(
              [
                { id: 'recent', label: 'Recently Added' },
                { id: 'trending', label: 'Trending' },
                { id: 'donations', label: 'Free Donations' },
                { id: 'sold', label: 'Recently Sold' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveShelf(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeShelf === tab.id
                    ? 'bg-white dark:bg-[#0A1220] text-[#0F1E36] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#0F1E36] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-72 rounded-xl bg-slate-200/70 dark:bg-[#111C2F] animate-pulse border border-slate-200 dark:border-[#1E2D45]"
              />
            ))}
          </div>
        ) : shelfProducts.length === 0 ? (
          <div className="p-10 text-center bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-3">
              No listings currently in this section.
            </p>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'browse' })}
              className="px-4 py-2 text-xs font-medium bg-[#0F1E36] text-white rounded-lg"
            >
              Browse All Products
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {shelfProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onOpen={(id) => onNavigate({ name: 'product', id })}
                onToggleWishlist={user ? handleWishlistClick : undefined}
              />
            ))}
          </div>
        )}

        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'browse' })}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#0F1E36] dark:text-white bg-white dark:bg-[#111C2F] border border-slate-300 dark:border-[#243652] hover:border-emerald-600 rounded-lg transition-colors"
          >
            <span>Explore Full Catalog & Filters</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* How CampusMart Works */}
      <section className="bg-white dark:bg-[#0D1729] border-y border-slate-200 dark:border-[#1E2D45] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-8">
            <h2 className="font-display text-2xl font-bold text-[#0F1E36] dark:text-white mb-2">
              How UIT CampusMart Works
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Built exclusively for verified UIT RGPV students to trade safely inside the Bhopal campus.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 bg-slate-50 dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
              <UserCheck className="w-6 h-6 text-emerald-700 dark:text-emerald-400 mb-3" />
              <h3 className="font-display text-base font-semibold text-[#0F1E36] dark:text-white mb-1.5">
                01. Verify with RGPV Enrollment
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Register using your official enrollment number (such as 0101IT241068). Records are verified against the administrator-approved student registry and Email OTP.
              </p>
            </div>
            <div className="p-6 bg-slate-50 dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
              <MessageSquare className="w-6 h-6 text-emerald-700 dark:text-emerald-400 mb-3" />
              <h3 className="font-display text-base font-semibold text-[#0F1E36] dark:text-white mb-1.5">
                02. Chat & Negotiate Directly
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Connect in real-time one-to-one product chats, submit price offers or counteroffers, and keep your enrollment number and personal contact details private.
              </p>
            </div>
            <div className="p-6 bg-slate-50 dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
              <ShieldCheck className="w-6 h-6 text-emerald-700 dark:text-emerald-400 mb-3" />
              <h3 className="font-display text-base font-semibold text-[#0F1E36] dark:text-white mb-1.5">
                03. Exchange Safely on Campus
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Inspect textbooks, electronics, or cycles in person at department blocks, central library, or hostel common areas before completing payment.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
