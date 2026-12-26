import React from 'react';
import { ShoppingBag } from 'lucide-react';
import {
  type Product,
  formatMoney,
  getDiscountPercent,
  getEffectivePrice,
} from '../../types/store';
import { SafeImage } from '../SafeImage';

interface ProductCardProps {
  product: Product;
  currency: string;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export function ProductCard({
  product,
  currency,
  onSelect,
  onQuickAdd,
}: ProductCardProps) {
  const effectivePrice = getEffectivePrice(product);
  const discount = getDiscountPercent(product.price, product.salePrice);
  const outOfStock = product.stock === 0;

  return (
    <article className="group flex flex-col bg-transparent transition-transform duration-200 hover:-translate-y-0.5">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(product)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(product);
          }
        }}
        className="relative aspect-[3/4] w-full overflow-hidden bg-[#F1EFEA] border border-[#E4E0D8]/80 mb-4 cursor-pointer"
      >
        <SafeImage
          src={product.images?.[0]}
          alt={product.name}
          fallbackLabel={product.name}
          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
        />

        {(discount > 0 || outOfStock) && (
          <div className="absolute top-3 right-3 text-[11px] font-medium px-2.5 py-1 bg-[#121211]/85 text-white tabular-nums">
            {outOfStock ? 'نفدت الكمية' : `خصم ${discount}%`}
          </div>
        )}

        {!outOfStock && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickAdd(product);
            }}
            aria-label={`إضافة ${product.name} إلى السلة`}
            className="absolute bottom-3 inset-x-3 h-10 bg-white/95 text-[#121211] border border-[#E4E0D8] text-xs font-semibold flex items-center justify-center gap-2 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 focus-visible:translate-y-0 transition-all duration-200 hover:bg-[#121211] hover:text-white hover:border-[#121211]"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>إضافة سريعة للسلة</span>
          </button>
        )}
      </div>

      <div className="flex flex-col flex-1 text-right">
        <div className="flex items-center gap-1.5 text-xs text-[#615D55] mb-1.5">
          <span className="truncate">{product.categoryName}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums shrink-0">{product.volumeMl} مل</span>
        </div>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className="text-right font-display text-xl font-bold text-[#1A1917] group-hover:text-[#7D632F] transition-colors mb-2 line-clamp-1"
        >
          {product.name}
        </button>

        <div className="mt-auto flex items-baseline gap-2.5 tabular-nums">
          <span className="text-[15px] font-semibold text-[#1A1917]">
            {formatMoney(effectivePrice, currency)}
          </span>
          {discount > 0 && (
            <span className="text-xs text-[#615D55] line-through">
              {formatMoney(product.price, currency)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
