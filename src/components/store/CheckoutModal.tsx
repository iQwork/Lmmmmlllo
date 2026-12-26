import React, { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { submitCustomerOrder } from '../../lib/firestoreService';
import {
  type PaymentMethod,
  type StoreSettings,
  computeShippingFee,
  formatMoney,
} from '../../types/store';

interface CheckoutModalProps {
  open: boolean;
  settings: StoreSettings;
  onClose: () => void;
  onOrderSuccess?: () => void;
}

interface OrderReceipt {
  orderNumber: string;
  subtotal: number;
  shippingFee: number;
  total: number;
  customerName: string;
  paymentMethod: PaymentMethod;
}

export function CheckoutModal({ open, settings, onClose, onOrderSuccess }: CheckoutModalProps) {
  const { items, subtotal, clearCart } = useCart();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);

  if (!open) return null;

  const shippingFee = computeShippingFee(subtotal, settings);
  const total = subtotal + shippingFee;

  const handleClose = () => {
    setError(null);
    if (receipt) {
      setReceipt(null);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setCity('');
      setAddress('');
      setPostalCode('');
      setNotes('');
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await submitCustomerOrder(
        {
          customerName,
          customerPhone,
          customerEmail,
          city,
          address,
          postalCode,
          notes,
          paymentMethod,
        },
        items,
        settings
      );
      clearCart();
      onOrderSuccess?.();
      setReceipt({
        orderNumber: result.orderNumber,
        subtotal: result.subtotal,
        shippingFee: result.shippingFee,
        total: result.total,
        customerName: customerName.trim(),
        paymentMethod,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('issues') || raw.includes('Zod')) {
        try {
          const parsed = JSON.parse(raw);
          setError(parsed[0]?.message || 'يرجى التحقق من صحة البيانات المدخلة.');
        } catch {
          setError('يرجى التحقق من صحة جميع الحقول المطلوبة.');
        }
      } else if (raw.includes('permission') || raw.includes('insufficient')) {
        setError('تعذر تسجيل الطلب حالياً. يرجى التأكد من توفر المنتجات وإعادة المحاولة.');
      } else {
        setError(raw || 'حدث خطأ أثناء إرسال الطلب. يرجى المحاولة مرة أخرى.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="إتمام الطلب"
    >
      <div className="relative bg-[#F8F7F4] w-full max-w-2xl h-full sm:h-auto sm:max-h-[92vh] overflow-y-auto border border-[#E4E0D8]">
        <div className="h-16 px-6 flex items-center justify-between border-b border-[#E4E0D8] bg-white sticky top-0 z-10">
          <h2 className="font-display text-2xl font-bold text-[#1A1917]">
            {receipt ? 'تأكيد استلام الطلب' : 'إتمام الطلب'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق"
            className="w-9 h-9 flex items-center justify-center text-[#1A1917] hover:bg-[#F1EFEA]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {receipt ? (
          <div className="p-8 sm:p-10 text-center">
            <CheckCircle2 className="w-12 h-12 text-[#15803D] mx-auto mb-4 stroke-[1.5]" />
            <h3 className="font-display text-3xl font-bold text-[#1A1917] mb-2">
              شكراً لك، {receipt.customerName}
            </h3>
            <p className="text-sm text-[#615D55] mb-6 leading-relaxed">
              تم تسجيل طلبك بنجاح في قاعدة البيانات وجارٍ مراجعته لتجهيزه للشحن.
            </p>

            <div className="bg-white border border-[#E4E0D8] p-6 max-w-md mx-auto text-right space-y-3 mb-8 text-sm">
              <div className="flex justify-between items-center pb-3 border-b border-[#E4E0D8]">
                <span className="text-[#615D55]">رقم الطلب</span>
                <span className="font-mono font-semibold text-[#1A1917]">
                  {receipt.orderNumber}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#615D55]">طريقة الدفع</span>
                <span>
                  {receipt.paymentMethod === 'cod' ? 'الدفع عند الاستلام' : 'تحويل بنكي'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#615D55]">المجموع الفرعي</span>
                <span className="tabular-nums">
                  {formatMoney(receipt.subtotal, settings.currency)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#615D55]">الشحن</span>
                <span className="tabular-nums">
                  {receipt.shippingFee === 0
                    ? 'مجاني'
                    : formatMoney(receipt.shippingFee, settings.currency)}
                </span>
              </div>
              <div className="flex justify-between items-center pt-3 border-t border-[#E4E0D8] font-semibold text-base">
                <span>الإجمالي</span>
                <span className="tabular-nums">
                  {formatMoney(receipt.total, settings.currency)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="px-8 h-11 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825] transition-colors"
            >
              العودة إلى المتجر
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
            {error && (
              <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B]">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  الاسم الكامل *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
                  placeholder="مثال: عبدالله العتيبي"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  رقم الجوال *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={30}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] tabular-nums"
                  placeholder="05XXXXXXXX"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  البريد الإلكتروني (اختياري)
                </label>
                <input
                  type="email"
                  maxLength={120}
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
                  placeholder="name@example.com"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  المدينة *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
                  placeholder="الرياض"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  العنوان التفصيلي *
                </label>
                <input
                  type="text"
                  required
                  maxLength={300}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
                  placeholder="الحي، الشارع، رقم المبنى أو الشقة"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  الرمز البريدي (اختياري)
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] tabular-nums"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  طريقة الدفع *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cod')}
                    className={`h-11 text-xs font-medium border transition-colors ${
                      paymentMethod === 'cod'
                        ? 'bg-[#121211] text-white border-[#121211]'
                        : 'bg-white text-[#1A1917] border-[#E4E0D8] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    الدفع عند الاستلام
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bank_transfer')}
                    className={`h-11 text-xs font-medium border transition-colors ${
                      paymentMethod === 'bank_transfer'
                        ? 'bg-[#121211] text-white border-[#121211]'
                        : 'bg-white text-[#1A1917] border-[#E4E0D8] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    تحويل بنكي
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  ملاحظات إضافية (اختياري)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] resize-none"
                  placeholder="مثال: تغليف هدية أو وقت التوصيل المفضل"
                />
              </div>
            </div>

            <div className="bg-white border border-[#E4E0D8] p-4 space-y-2 text-sm">
              <div className="flex justify-between text-[#615D55]">
                <span>المجموع الفرعي ({items.reduce((s, i) => s + i.quantity, 0)} منتجات)</span>
                <span className="tabular-nums text-[#1A1917]">
                  {formatMoney(subtotal, settings.currency)}
                </span>
              </div>
              <div className="flex justify-between text-[#615D55]">
                <span>رسوم الشحن</span>
                <span className="tabular-nums text-[#1A1917]">
                  {shippingFee === 0 ? 'مجاني' : formatMoney(shippingFee, settings.currency)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E4E0D8] font-semibold text-base text-[#1A1917]">
                <span>الإجمالي المستحق</span>
                <span className="tabular-nums">{formatMoney(total, settings.currency)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || items.length === 0}
              className="w-full h-12 bg-[#121211] text-white text-sm font-semibold hover:bg-[#2A2825] transition-colors disabled:opacity-50"
            >
              {submitting ? 'جاري تسجيل الطلب...' : 'تأكيد وإرسال الطلب'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
