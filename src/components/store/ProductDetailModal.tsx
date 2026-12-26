import React, { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingBag, X } from 'lucide-react';
import {
  type Product,
  formatMoney,
  getDiscountPercent,
  getEffectivePrice,
} from '../../types/store';
import { SafeImage } from '../SafeImage';

interface ProductDetailModalProps {
  product: Product | null;
  currency: string;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
}

export function ProductDetailModal({
  product,
  currency,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setSelectedImageIdx(0);
    setQuantity(1);
  }, [product?.id]);

  if (!product) return null;

  const images = product.images?.length ? product.images : [''];
  const activeImage = images[selectedImageIdx] ?? images[0] ?? '';
  const effectivePrice = getEffectivePrice(product);
  const discount = getDiscountPercent(product.price, product.salePrice);
  const outOfStock = product.stock === 0;
  const maxQty = product.stock > 0 ? Math.min(product.stock, 100) : 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      onClick={onClose}
    >
      <div
        className="relative bg-[#F8F7F4] w-full max-w-5xl h-full sm:h-auto sm:max-h-[92vh] overflow-y-auto border border-[#E4E0D8]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق التفاصيل"
          className="absolute top-4 left-4 z-10 w-10 h-10 bg-white/90 border border-[#E4E0D8] flex items-center justify-center text-[#1A1917] hover:bg-[#121211] hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Gallery Column */}
          <div className="bg-[#F1EFEA] p-6 sm:p-8 flex flex-col gap-4">
            <div className="aspect-[3/4] w-full overflow-hidden border border-[#E4E0D8] bg-white">
              <SafeImage
                src={activeImage}
                alt={product.name}
                fallbackLabel={product.name}
                className="w-full h-full object-cover object-center"
              />
            </div>

            {images.length > 1 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                {images.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`aspect-square overflow-hidden border transition-colors ${
                      selectedImageIdx === idx
                        ? 'border-[#121211]'
                        : 'border-[#E4E0D8] opacity-70 hover:opacity-100'
                    }`}
                  >
                    <SafeImage
                      src={url}
                      alt={`${product.name} ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contiguous Purchase Module */}
          <div className="p-6 sm:p-10 flex flex-col justify-between bg-[#F8F7F4]">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#615D55] mb-3">
                <span>{product.categoryName}</span>
                <span aria-hidden="true">·</span>
                <span>{product.concentration}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{product.volumeMl} مل</span>
                {product.sku && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{product.sku}</span>
                  </>
                )}
              </div>

              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1A1917] mb-4 leading-tight">
                {product.name}
              </h2>

              <div className="flex items-baseline gap-3 mb-6 pb-6 border-b border-[#E4E0D8] tabular-nums">
                <span className="text-2xl font-semibold text-[#1A1917]">
                  {formatMoney(effectivePrice, currency)}
                </span>
                {discount > 0 && (
                  <>
                    <span className="text-base text-[#615D55] line-through">
                      {formatMoney(product.price, currency)}
                    </span>
                    <span className="text-xs font-semibold text-[#7D632F]">
                      وفر {discount}%
                    </span>
                  </>
                )}
              </div>

              {product.description && (
                <p className="text-sm text-[#423F39] leading-7 mb-7 whitespace-pre-line">
                  {product.description}
                </p>
              )}

              {/* Fragrance Pyramid Notes */}
              {(product.topNotes || product.heartNotes || product.baseNotes) && (
                <div className="border-t border-[#E4E0D8] pt-6 mb-7 space-y-3">
                  <h3 className="text-xs font-semibold text-[#615D55] mb-3">الهرم العطري</h3>
                  {product.topNotes && (
                    <div className="flex items-baseline gap-4 text-sm">
                      <span className="w-20 shrink-0 text-[#615D55] text-xs">المقدمة</span>
                      <span className="text-[#1A1917]">{product.topNotes}</span>
                    </div>
                  )}
                  {product.heartNotes && (
                    <div className="flex items-baseline gap-4 text-sm">
                      <span className="w-20 shrink-0 text-[#615D55] text-xs">القلب</span>
                      <span className="text-[#1A1917]">{product.heartNotes}</span>
                    </div>
                  )}
                  {product.baseNotes && (
                    <div className="flex items-baseline gap-4 text-sm">
                      <span className="w-20 shrink-0 text-[#615D55] text-xs">القاعدة</span>
                      <span className="text-[#1A1917]">{product.baseNotes}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-[#E4E0D8] space-y-4">
              <div className="flex items-center justify-between text-xs text-[#615D55]">
                <span>حالة التوفر</span>
                <span className={outOfStock ? 'text-[#B91C1C] font-medium' : 'text-[#15803D] font-medium'}>
                  {outOfStock
                    ? 'نفدت الكمية حالياً'
                    : product.stock <= 5
                      ? `متبقي ${product.stock} قطع فقط`
                      : 'متوفر للشحن الفوري'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center border border-[#E4E0D8] bg-white h-12">
                  <button
                    type="button"
                    disabled={outOfStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="تقليل الكمية"
                    className="w-10 h-full flex items-center justify-center text-[#1A1917] hover:bg-[#F1EFEA] disabled:opacity-40"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-11 text-center text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={outOfStock || quantity >= maxQty}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    aria-label="زيادة الكمية"
                    className="w-10 h-full flex items-center justify-center text-[#1A1917] hover:bg-[#F1EFEA] disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    onAddToCart(product, quantity);
                    onClose();
                  }}
                  className="flex-1 h-12 bg-[#121211] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#2A2825] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{outOfStock ? 'غير متوفر' : 'أضف إلى السلة'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
