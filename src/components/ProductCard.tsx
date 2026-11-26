import { Heart, Package } from 'lucide-react';
import React, { useState } from 'react';
import { formatINR, formatTimeAgo } from '../lib/api.ts';
import type { Product } from '../types.ts';

interface ProductCardProps {
  product: Product;
  onOpen: (id: string) => void;
  onToggleWishlist?: (productId: string, currentlyWishlisted: boolean) => void;
}

export function ProductCard({ product, onOpen, onToggleWishlist }: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const coverImage = product.images?.[0];

  const discountPct =
    product.originalPrice && product.originalPrice > product.sellingPrice && product.sellingPrice > 0
      ? Math.round(((product.originalPrice - product.sellingPrice) / product.originalPrice) * 100)
      : null;

  return (
    <article className="group flex flex-col bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-[#0E1728] overflow-hidden">
        <button
          type="button"
          onClick={() => onOpen(product.id)}
          className="block w-full h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          aria-label={`View ${product.title}`}
        >
          {coverImage && !imgError ? (
            <img
              src={coverImage}
              alt={product.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-slate-400 dark:text-slate-500 bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-[#0E1728] dark:to-[#16233A]">
              <Package className="w-9 h-9 mb-2 stroke-[1.5]" />
              <span className="text-xs font-medium text-center line-clamp-1">{product.categoryName}</span>
            </div>
          )}
        </button>

        {onToggleWishlist && product.status === 'active' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product.id, Boolean(product.isWishlisted));
            }}
            aria-label={product.isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
              product.isWishlisted
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white/95 dark:bg-[#0F1E36]/90 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:text-emerald-700'
            }`}
          >
            <Heart className={`w-4 h-4 ${product.isWishlisted ? 'fill-current' : ''}`} />
          </button>
        )}

        {product.status === 'sold' && (
          <div className="absolute inset-0 bg-[#0A1220]/55 flex items-center justify-center pointer-events-none">
            <span className="text-xs font-semibold tracking-wider uppercase text-white bg-[#0F1E36] px-3 py-1 rounded">
              Sold
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onOpen(product.id)}
        className="flex-1 flex flex-col justify-between p-4 text-left focus:outline-none"
      >
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1.5 truncate">
            <span className="truncate">{product.categoryName}</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">{product.condition}</span>
          </div>
          <h3 className="text-[15px] font-semibold text-[#0F1E36] dark:text-slate-100 leading-snug line-clamp-2 mb-2">
            {product.title}
          </h3>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-[#1E2D45]">
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <span className="font-mono text-[16px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatINR(product.sellingPrice, product.productType)}
            </span>
            {discountPct !== null && (
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {discountPct}% off MRP
              </span>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{product.sellerBranch} · {product.sellerAdmissionYear}</span>
            <span className="shrink-0 tabular-nums">{formatTimeAgo(product.createdAt)}</span>
          </div>
        </div>
      </button>
    </article>
  );
}
