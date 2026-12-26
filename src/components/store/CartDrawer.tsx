import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { type StoreSettings, computeShippingFee, formatMoney } from '../../types/store';
import { SafeImage } from '../SafeImage';

interface CartDrawerProps {
  settings: StoreSettings;
  onProceedToCheckout: () => void;
}

export function CartDrawer({ settings, onProceedToCheckout }: CartDrawerProps) {
  const { items, isOpen, closeCart, updateQuantity, removeItem, subtotal, itemCount } = useCart();

  if (!isOpen) return null;

  const shippingFee = items.length > 0 ? computeShippingFee(subtotal, settings) : 0;
  const total = subtotal + shippingFee;
  const remainingForFree =
    settings.freeShippingThreshold > 0 && subtotal < settings.freeShippingThreshold
      ? settings.freeShippingThreshold - subtotal
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="سلة المشتريات"
      onClick={closeCart}
    >
      <div
        className="w-full max-w-md bg-[#F8F7F4] h-full border-r border-[#E4E0D8] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-16 px-6 flex items-center justify-between border-b border-[#E4E0D8]">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-[#1A1917]">سلة المشتريات</h2>
            {itemCount > 0 && (
              <span className="text-xs text-[#615D55] tabular-nums">({itemCount})</span>
            )}
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="إغلاق السلة"
            className="w-9 h-9 flex items-center justify-center text-[#1A1917] hover:bg-[#F1EFEA] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {items.length > 0 && settings.freeShippingThreshold > 0 && (
          <div className="px-6 py-3 bg-[#F1EFEA] border-b border-[#E4E0D8] text-xs text-[#423F39]">
            {remainingForFree > 0 ? (
              <span>
                أضف{' '}
                <strong className="tabular-nums font-semibold">
                  {formatMoney(remainingForFree, settings.currency)}
                </strong>{' '}
                للحصول على شحن مجاني.
              </span>
            ) : (
              <span className="text-[#15803D] font-medium">تهانينا، طلبك مؤهل للشحن المجاني.</span>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 stroke-[1.2] text-[#9A7B3E]/70 mb-4" />
              <p className="font-display text-2xl text-[#1A1917] mb-2">سلتك فارغة حالياً</p>
              <p className="text-sm text-[#615D55] mb-6 max-w-xs">
                استكشف مجموعتنا من العطور الفاخرة وأضف اختياراتك المفضلة لإتمام الطلب.
              </p>
              <button
                type="button"
                onClick={closeCart}
                className="px-6 py-2.5 text-sm font-medium bg-[#121211] text-white hover:bg-[#2A2825] transition-colors"
              >
                متابعة التسوق
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.productId}
                className="flex gap-4 pb-5 border-b border-[#E4E0D8] last:border-0"
              >
                <div className="w-20 h-24 shrink-0 bg-[#F1EFEA] border border-[#E4E0D8] overflow-hidden">
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[#1A1917] truncate">
                        {item.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        aria-label={`حذف ${item.name}`}
                        className="text-[#615D55] hover:text-[#B91C1C] transition-colors p-1 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[#615D55] tabular-nums">
                      {item.volumeMl} مل · {formatMoney(item.unitPrice, settings.currency)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center border border-[#E4E0D8] bg-white h-8">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                        aria-label="تقليل"
                        className="w-8 h-full flex items-center justify-center hover:bg-[#F1EFEA]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.stock > 0 && item.quantity >= item.stock}
                        onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                        aria-label="زيادة"
                        className="w-8 h-full flex items-center justify-center hover:bg-[#F1EFEA] disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-semibold text-[#1A1917] tabular-nums">
                      {formatMoney(item.unitPrice * item.quantity, settings.currency)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-6 border-t border-[#E4E0D8] bg-white space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between text-[#615D55]">
                <span>المجموع الفرعي</span>
                <span className="tabular-nums text-[#1A1917]">
                  {formatMoney(subtotal, settings.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#615D55]">
                <span>الشحن</span>
                <span className="tabular-nums text-[#1A1917]">
                  {shippingFee === 0 ? 'مجاني' : formatMoney(shippingFee, settings.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#E4E0D8] text-base font-semibold text-[#1A1917]">
                <span>الإجمالي</span>
                <span className="tabular-nums">{formatMoney(total, settings.currency)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={!settings.ordersOpen}
              onClick={() => {
                closeCart();
                onProceedToCheckout();
              }}
              className="w-full h-12 bg-[#121211] text-white text-sm font-semibold hover:bg-[#2A2825] transition-colors disabled:opacity-50"
            >
              {settings.ordersOpen ? 'إتمام الطلب' : 'استقبال الطلبات متوقف مؤقتاً'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
