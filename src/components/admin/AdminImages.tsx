import React, { useEffect, useState } from 'react';
import { ArrowRight, Plus, Star, Trash2 } from 'lucide-react';
import { updateProductImagesAdmin } from '../../lib/firestoreService';
import { formatAdminError, isSafeImageUrl } from '../../lib/validators';
import { type Product, STUDIO_IMAGE_GALLERY } from '../../types/store';
import { SafeImage } from '../SafeImage';

interface AdminImagesProps {
  products: Product[];
  onRefresh: () => Promise<void>;
}

export function AdminImages({ products, onRefresh }: AdminImagesProps) {
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id ?? '');
  const [newUrl, setNewUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProductId && products[0]) {
      setSelectedProductId(products[0].id);
    } else if (selectedProductId && products.length > 0 && !products.some((p) => p.id === selectedProductId)) {
      setSelectedProductId(products[0].id);
    }
  }, [products, selectedProductId]);

  const selectedProduct =
    products.find((p) => p.id === selectedProductId) ?? products[0] ?? null;

  const updateImages = async (nextImages: string[], message: string) => {
    if (!selectedProduct) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await updateProductImagesAdmin(selectedProduct.id, nextImages);
      await onRefresh();
      setSuccess(message);
    } catch (err) {
      setError(formatAdminError(err, 'تعذر تحديث صور المنتج. يرجى التحقق من الروابط وإعادة المحاولة.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddUrl = async (urlToAdd: string) => {
    if (!selectedProduct) return;
    const trimmed = urlToAdd.trim();
    if (!trimmed) return;
    if (!isSafeImageUrl(trimmed)) {
      setError('يجب أن يبدأ رابط الصورة بـ https:// أو يكون من صور الاستوديو الجاهزة.');
      return;
    }
    const currentImages = Array.isArray(selectedProduct.images) ? selectedProduct.images : [];
    if (currentImages.length >= 6) {
      setError('الحد الأقصى 6 صور لكل منتج.');
      return;
    }
    if (currentImages.includes(trimmed)) {
      setError('هذه الصورة مضافة مسبقاً لهذا المنتج.');
      return;
    }
    setNewUrl('');
    await updateImages([...currentImages, trimmed], 'تمت إضافة الصورة بنجاح.');
  };

  const handleMakePrimary = async (idx: number) => {
    if (!selectedProduct || idx === 0) return;
    const list = [...(Array.isArray(selectedProduct.images) ? selectedProduct.images : [])];
    const [picked] = list.splice(idx, 1);
    list.unshift(picked);
    await updateImages(list, 'تم تعيين الصورة الرئيسية للمنتج.');
  };

  const handleRemoveImage = async (idx: number) => {
    if (!selectedProduct) return;
    const list = (Array.isArray(selectedProduct.images) ? selectedProduct.images : []).filter((_, i) => i !== idx);
    await updateImages(list, 'تم حذف الصورة من المنتج.');
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-[#1A1917]">إدارة الصور</h2>
        <p className="text-xs text-[#615D55] mt-1">
          أضف روابط صور HTTPS عالية الدقة أو اختر من مكتبة الاستوديو المجانية المرفقة دون الحاجة لتفعيل التخزين المدفوع.
        </p>
      </div>

      {/* Built-in Free Studio Gallery */}
      <div className="bg-white border border-[#E4E0D8] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <h3 className="text-sm font-semibold text-[#1A1917]">مكتبة صور الاستوديو الجاهزة</h3>
          <span className="text-xs text-[#615D55]">انقر على أي صورة لإضافتها مباشرة إلى المنتج المختار</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {STUDIO_IMAGE_GALLERY.map((asset) => (
            <button
              key={asset.id}
              type="button"
              disabled={!selectedProduct || saving}
              onClick={() => handleAddUrl(asset.url)}
              className="group text-right border border-[#E4E0D8] bg-[#F8F7F4] hover:border-[#121211] transition-colors disabled:opacity-50"
            >
              <div className="aspect-[3/4] overflow-hidden">
                <SafeImage
                  src={asset.url}
                  alt={asset.label}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                />
              </div>
              <div className="p-2.5 flex items-center justify-between gap-1">
                <span className="text-xs text-[#1A1917] truncate">{asset.label}</span>
                <Plus className="w-3.5 h-3.5 text-[#7D632F] shrink-0" />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Per-Product Gallery Editor */}
      {products.length === 0 ? (
        <div className="bg-white border border-[#E4E0D8] p-12 text-center text-sm text-[#615D55]">
          أضف منتجاً أولاً لتتمكن من إدارة صوره وربطها به.
        </div>
      ) : (
        <div className="bg-white border border-[#E4E0D8] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E4E0D8]">
            <div className="w-full sm:w-80">
              <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                اختر المنتج لإدارة صوره
              </label>
              <select
                value={selectedProduct?.id ?? ''}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setError(null);
                  setSuccess(null);
                }}
                className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
              >
                {products.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.name} ({(Array.isArray(prod.images) ? prod.images : []).length}/6 صور)
                  </option>
                ))}
              </select>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAddUrl(newUrl);
              }}
              className="flex flex-1 gap-2"
            >
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://example.com/perfume.jpg"
                className="flex-1 h-10 px-3 bg-white border border-[#E4E0D8] text-xs font-mono"
                dir="ltr"
              />
              <button
                type="submit"
                disabled={saving || !newUrl.trim()}
                className="h-10 px-5 bg-[#121211] text-white text-xs font-medium hover:bg-[#2A2825] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                إضافة رابط
              </button>
            </form>
          </div>

          {error && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">
              {success}
            </div>
          )}

          {selectedProduct && (Array.isArray(selectedProduct.images) ? selectedProduct.images : []).length === 0 ? (
            <div className="py-12 text-center bg-[#F8F7F4] border border-dashed border-[#E4E0D8] text-sm text-[#615D55]">
              لا توجد صور لهذا المنتج بعد. اختر من المكتبة أعلاه أو أضف رابط صورة.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {(Array.isArray(selectedProduct?.images) ? selectedProduct.images : []).map((url, idx) => (
                <div key={`${url}-${idx}`} className="border border-[#E4E0D8] bg-[#F8F7F4]">
                  <div className="aspect-[3/4] relative overflow-hidden bg-white">
                    <SafeImage
                      src={url}
                      alt={`${selectedProduct.name} ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {idx === 0 && (
                      <div className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-[#121211] text-white text-[11px] font-medium">
                        الصورة الرئيسية
                      </div>
                    )}
                  </div>
                  <div className="p-3 space-y-2">
                    <p className="font-mono text-[11px] text-[#615D55] truncate" dir="ltr">
                      {url}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      {idx > 0 ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleMakePrimary(idx)}
                          className="text-xs text-[#7D632F] hover:text-[#1A1917] inline-flex items-center gap-1"
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>تعيين كرئيسية</span>
                        </button>
                      ) : (
                        <span className="text-xs text-[#615D55] inline-flex items-center gap-1">
                          <ArrowRight className="w-3 h-3" />
                          <span>الظاهرة في المتجر</span>
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleRemoveImage(idx)}
                        className="text-xs text-[#B91C1C] hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
