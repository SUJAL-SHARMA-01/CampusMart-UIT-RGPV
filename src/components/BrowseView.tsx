import { Filter, Search, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import type { AppRoute, Category, Product, User } from '../types.ts';
import { ProductCard } from './ProductCard.tsx';

interface BrowseViewProps {
  user: User | null;
  token: string | null;
  categories: Category[];
  initialQuery?: string;
  initialCategory?: string;
  initialProductType?: string;
  onNavigate: (route: AppRoute) => void;
  onToggleWishlist: (productId: string, currentlyWishlisted: boolean) => Promise<void>;
}

interface ProductsResponse {
  products: Product[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export function BrowseView({
  user,
  token,
  categories,
  initialQuery = '',
  initialCategory = 'all',
  initialProductType = 'all',
  onNavigate,
  onToggleWishlist,
}: BrowseViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [condition, setCondition] = useState('all');
  const [productType, setProductType] = useState(initialProductType);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');
  const [statusFilter, setStatusFilter] = useState<'active' | 'sold'>('active');
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
    setCategory(initialCategory);
    setProductType(initialProductType);
    setPage(1);
  }, [initialQuery, initialCategory, initialProductType]);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (category !== 'all') params.set('category', category);
      if (condition !== 'all') params.set('condition', condition);
      if (productType !== 'all') params.set('productType', productType);
      if (minPrice) params.set('minPrice', minPrice);
      if (maxPrice) params.set('maxPrice', maxPrice);
      params.set('sort', sort);
      params.set('status', statusFilter);
      params.set('page', String(page));
      params.set('limit', '12');

      const res = await apiRequest<ProductsResponse>(`/api/products?${params.toString()}`, { token });
      setProducts(res.products);
      setPagination(res.pagination);
    } catch (err) {
      console.error('Browse fetch failed:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [category, condition, productType, sort, statusFilter, page, token]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchProducts();
  };

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setCondition('all');
    setProductType('all');
    setMinPrice('');
    setMaxPrice('');
    setSort('newest');
    setStatusFilter('active');
    setPage(1);
  };

  const handleWishlist = async (productId: string, currentlyWishlisted: boolean) => {
    await onToggleWishlist(productId, currentlyWishlisted);
    await fetchProducts();
  };

  const FilterPanel = (
    <div className="space-y-6">
      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
          Category
        </label>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="w-full px-3 py-2 bg-white dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name} ({c.activeCount ?? 0})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
          Listing Type
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {(['all', 'Sell', 'Exchange', 'Donate'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setProductType(t);
                setPage(1);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                productType === t
                  ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-emerald-600 dark:border-emerald-600'
                  : 'bg-white dark:bg-[#0A1220] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#1E2D45]'
              }`}
            >
              {t === 'all' ? 'All Types' : t}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
          Condition
        </label>
        <select
          value={condition}
          onChange={(e) => {
            setCondition(e.target.value);
            setPage(1);
          }}
          className="w-full px-3 py-2 bg-white dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm text-slate-900 dark:text-slate-100"
        >
          <option value="all">Any Condition</option>
          <option value="Brand New">Brand New</option>
          <option value="Like New">Like New</option>
          <option value="Good">Good</option>
          <option value="Fair">Fair</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
          Price Range (INR)
        </label>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Min ₹"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="w-full px-3 py-2 bg-white dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono tabular-nums"
          />
          <input
            type="number"
            min="0"
            placeholder="Max ₹"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="w-full px-3 py-2 bg-white dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono tabular-nums"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setPage(1);
            fetchProducts();
          }}
          className="mt-2 w-full py-1.5 text-xs font-medium bg-slate-100 dark:bg-[#1A2842] hover:bg-slate-200 dark:hover:bg-[#233454] rounded-lg transition-colors"
        >
          Apply Price Filter
        </button>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
          Availability
        </label>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('active');
              setPage(1);
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-lg border ${
              statusFilter === 'active'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white dark:bg-[#0A1220] border-slate-200 dark:border-[#1E2D45]'
            }`}
          >
            Available
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('sold');
              setPage(1);
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-lg border ${
              statusFilter === 'sold'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white dark:bg-[#0A1220] border-slate-200 dark:border-[#1E2D45]'
            }`}
          >
            Sold Archive
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={resetFilters}
        className="w-full py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#1E2D45] rounded-lg hover:bg-slate-50 dark:hover:bg-[#16233A]"
      >
        Reset All Filters
      </button>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-20">
      {/* Top Search & Sort Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-[#1E2D45]">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1E36] dark:text-white">
            Browse UIT CampusMart
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            Showing {products.length} of {pagination.total} verified listings
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title or keyword..."
                className="pl-9 pr-3 py-2 w-56 sm:w-64 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-[#0F1E36] dark:bg-emerald-600 text-white text-sm font-medium rounded-lg whitespace-nowrap"
            >
              Search
            </button>
          </form>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            aria-label="Sort products"
            className="px-3 py-2 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
          >
            <option value="newest">Newest First</option>
            <option value="price_asc">Lowest Price</option>
            <option value="price_desc">Highest Price</option>
            <option value="popular">Most Viewed</option>
          </select>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-medium"
          >
            <Filter className="w-4 h-4" />
            <span>Filters</span>
          </button>
        </div>
      </div>

      {/* Main Content Layout: Desktop Sidebar + Product Grid */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="hidden lg:block lg:col-span-3 p-5 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl sticky top-20">
          {FilterPanel}
        </aside>

        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-72 rounded-xl bg-slate-200/70 dark:bg-[#111C2F] animate-pulse border border-slate-200 dark:border-[#1E2D45]"
                />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
              <h2 className="text-base font-semibold text-[#0F1E36] dark:text-white mb-2">
                No matching listings found
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-5">
                Try clearing your price range or keyword search to see all available UIT RGPV listings.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 bg-emerald-700 text-white text-sm font-medium rounded-lg"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onOpen={(id) => onNavigate({ name: 'product', id })}
                    onToggleWishlist={user ? handleWishlist : undefined}
                  />
                ))}
              </div>

              {pagination.totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="px-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    className="px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-lg disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end lg:hidden">
          <div className="w-80 max-w-full bg-white dark:bg-[#111C2F] h-full p-5 overflow-y-auto">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200 dark:border-[#1E2D45]">
              <h2 className="font-display font-semibold text-base">Filter Listings</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {FilterPanel}
          </div>
        </div>
      )}
    </div>
  );
}
