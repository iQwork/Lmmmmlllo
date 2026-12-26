import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { deleteProductAdmin, saveProductAdmin } from '../../lib/firestoreService';
import { isSafeImageUrl } from '../../lib/validators';
import {
  type Category,
  type ConcentrationType,
  type Product,
  CONCENTRATIONS,
  formatMoney,
  getDiscountPercent,
  STUDIO_IMAGE_GALLERY,
} from '../../types/store';
import { ConfirmDialog } from '../ConfirmDialog';
import { SafeImage } from '../SafeImage';

interface AdminProductsProps {
  products: Product[];
  categories: Category[];
  currency: string;
  onRefresh: () => Promise<void>;
  onGoToCategories: () => void;
}

export function AdminProducts({
  products,
  categories,
  currency,
  onRefresh,
  onGoToCategories,
}: AdminProductsProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [concentration, setConcentration] = useState<ConcentrationType>('Extrait de Parfum');
  const [volumeMl, setVolumeMl] = useState(100);
  const [price, setPrice] = useState(0);
  const [salePrice, setSalePrice] = useState('');
  const [stock, setStock] = useState(10);
  const [images, setImages] = useState<string[]>([]);
  const [newImgUrl, setNewImgUrl] = useState('');
  const [topNotes, setTopNotes] = useState('');
  const [heartNotes, setHeartNotes] = useState('');
  const [baseNotes, setBaseNotes] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (filterCat !== 'all' && p.categoryId !== filterCat) return false;
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, searchQuery, filterCat]);

  const parsedSale = salePrice.trim() === '' ? null : Number(salePrice);
  const previewDiscount =
    parsedSale !== null && Number.isFinite(parsedSale)
      ? getDiscountPercent(Number(price), parsedSale)
      : 0;

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSku('');
    setCategoryId(categories[0]?.id ?? '');
    setDescription('');
    setConcentration('Extrait de Parfum');
    setVolumeMl(100);
    setPrice(0);
    setSalePrice('');
    setStock(10);
    setImages([]);
    setNewImgUrl('');
    setTopNotes('');
    setHeartNotes('');
    setBaseNotes('');
    setIsFeatured(false);
    setIsActive(true);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (prod: Product) => {
    setEditing(prod);
    setName(prod.name);
    setSku(prod.sku);
    setCategoryId(prod.categoryId);
    setDescription(prod.description);
    setConcentration(prod.concentration);
    setVolumeMl(prod.volumeMl);
    setPrice(prod.price);
    setSalePrice(prod.salePrice !== null ? String(prod.salePrice) : '');
    setStock(prod.stock);
    setImages(prod.images ?? []);
    setNewImgUrl('');
    setTopNotes(prod.topNotes);
    setHeartNotes(prod.heartNotes);
    setBaseNotes(prod.baseNotes);
    setIsFeatured(prod.isFeatured);
    setIsActive(prod.isActive);
    setError(null);
    setModalOpen(true);
  };

  const addImageUrl = (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    if (!isSafeImageUrl(trimmed)) {
      setError('يجب أن يبدأ رابط الصورة بـ https:// أو يكون من مكتبة الاستوديو.');
      return;
    }
    if (images.length >= 6) {
      setError('الحد الأقصى 6 صور للمنتج.');
      return;
    }
    if (!images.includes(trimmed)) {
      setImages((prev) => [...prev, trimmed]);
    }
    setNewImgUrl('');
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cat = categories.find((c) => c.id === categoryId);
    if (!cat) {
      setError('يرجى اختيار تصنيف صالح للمنتج.');
      return;
    }

    setSaving(true);
    try {
      await saveProductAdmin(
        {
          name,
          sku,
          categoryId: cat.id,
          categoryName: cat.name,
          description,
          concentration,
          volumeMl: Number(volumeMl),
          price: Number(price),
          salePrice: salePrice.trim() === '' ? null : Number(salePrice),
          stock: Math.floor(Number(stock)),
          images,
          topNotes,
          heartNotes,
          baseNotes,
          isFeatured,
          isActive,
        },
        editing?.id
      );
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('[')) {
        try {
          const parsed = JSON.parse(msg);
          setError(parsed[0]?.message || 'يرجى التحقق من جميع الحقول.');
        } catch {
          setError('يرجى التحقق من صحة البيانات.');
        }
      } else if (msg.includes('permission')) {
        setError('رفضت قواعد الأمان العملية. تأكد من صلاحيات المدير ووجود التصنيف.');
      } else {
        setError('تعذر حفظ المنتج. يرجى مراجعة البيانات المدخلة.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteProductAdmin(deleteTarget.id);
      await onRefresh();
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#1A1917]">إدارة المنتجات</h2>
          <p className="text-xs text-[#615D55] mt-1">
            أضف وعدّل العطور والأسعار والتخفيضات والمخزون والنوتات العطرية مباشرة في قاعدة البيانات.
          </p>
        </div>

        <button
          type="button"
          disabled={categories.length === 0}
          onClick={openCreate}
          className="h-10 px-5 bg-[#121211] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2A2825] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة عطر جديد</span>
        </button>
      </div>

      {categories.length === 0 ? (
        <div className="bg-white border border-[#E4E0D8] py-16 px-6 text-center">
          <h3 className="font-display text-2xl text-[#1A1917] mb-2">أنشئ تصنيفاً أولاً</h3>
          <p className="text-sm text-[#615D55] mb-6 max-w-md mx-auto">
            تفرض قواعد أمان قاعدة البيانات وجود تصنيف حقيقي قبل إضافة أي منتج لضمان سلامة البيانات.
          </p>
          <button
            type="button"
            onClick={onGoToCategories}
            className="h-10 px-6 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825]"
          >
            الانتقال إلى التصنيفات
          </button>
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="w-4 h-4 text-[#615D55] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالاسم أو رمز SKU..."
                className="w-full h-10 pr-9 pl-3 bg-white border border-[#E4E0D8] text-sm"
              />
            </div>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="h-10 px-3 bg-white border border-[#E4E0D8] text-sm sm:w-52"
            >
              <option value="all">جميع التصنيفات</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#E4E0D8] py-14 px-6 text-center">
              <p className="text-sm text-[#615D55] mb-4">
                {products.length === 0
                  ? 'لا توجد منتجات مسجلة في المتجر بعد.'
                  : 'لا توجد منتجات مطابقة لمعايير البحث.'}
              </p>
              {products.length === 0 && (
                <button
                  type="button"
                  onClick={openCreate}
                  className="h-10 px-6 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825]"
                >
                  إضافة أول عطر
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white border border-[#E4E0D8] overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-[#F8F7F4] text-xs text-[#615D55] border-b border-[#E4E0D8]">
                  <tr>
                    <th className="py-3 px-4 font-medium">العطر</th>
                    <th className="py-3 px-4 font-medium">التصنيف</th>
                    <th className="py-3 px-4 font-medium">السعر والتخفيض</th>
                    <th className="py-3 px-4 font-medium">المخزون</th>
                    <th className="py-3 px-4 font-medium">الحالة</th>
                    <th className="py-3 px-4 font-medium text-left">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E0D8]">
                  {filteredProducts.map((prod) => {
                    const discount = getDiscountPercent(prod.price, prod.salePrice);
                    return (
                      <tr key={prod.id} className="hover:bg-[#F8F7F4]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-12 bg-[#F1EFEA] border border-[#E4E0D8] shrink-0 overflow-hidden">
                              <SafeImage
                                src={prod.images?.[0]}
                                alt={prod.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-[#1A1917] truncate max-w-[200px]">
                                {prod.name}
                              </p>
                              <p className="text-xs text-[#615D55] tabular-nums">
                                {prod.concentration} · {prod.volumeMl} مل
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#423F39]">{prod.categoryName}</td>
                        <td className="py-3 px-4 tabular-nums">
                          {discount > 0 && prod.salePrice !== null ? (
                            <div className="flex flex-col">
                              <span className="font-semibold text-[#1A1917]">
                                {formatMoney(prod.salePrice, currency)}
                              </span>
                              <span className="text-[11px] text-[#615D55]">
                                <span className="line-through">
                                  {formatMoney(prod.price, currency)}
                                </span>{' '}
                                · <span className="text-[#7D632F]">-{discount}%</span>
                              </span>
                            </div>
                          ) : (
                            <span className="font-medium text-[#1A1917]">
                              {formatMoney(prod.price, currency)}
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-3 px-4 tabular-nums font-medium ${
                            prod.stock === 0
                              ? 'text-[#B91C1C]'
                              : prod.stock <= 5
                                ? 'text-[#7D632F]'
                                : 'text-[#1A1917]'
                          }`}
                        >
                          {prod.stock}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span className={prod.isActive ? 'text-[#15803D] font-medium' : 'text-[#615D55]'}>
                            {prod.isActive ? 'ظاهر' : 'مخفي'}
                          </span>
                          {prod.isFeatured && (
                            <span className="text-[#7D632F] mr-1.5">· مختار</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-left whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(prod)}
                            aria-label={`تعديل ${prod.name}`}
                            className="p-2 text-[#423F39] hover:text-[#1A1917]"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(prod)}
                            aria-label={`حذف ${prod.name}`}
                            className="p-2 text-[#615D55] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Product Editor Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E4E0D8] w-full max-w-3xl h-full sm:h-auto sm:max-h-[92vh] overflow-y-auto">
            <div className="h-14 px-6 border-b border-[#E4E0D8] flex items-center justify-between sticky top-0 bg-white z-10">
              <h3 className="text-base font-semibold text-[#1A1917]">
                {editing ? 'تعديل بيانات العطر' : 'إضافة عطر جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#615D55] hover:text-[#1A1917]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-6">
              {error && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    اسم العطر *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                    placeholder="مثال: عود ليل"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    التصنيف *
                  </label>
                  <select
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    التركيز العطري *
                  </label>
                  <select
                    value={concentration}
                    onChange={(e) => setConcentration(e.target.value as ConcentrationType)}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                  >
                    {CONCENTRATIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                      الحجم (مل) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={5000}
                      value={volumeMl}
                      onChange={(e) => setVolumeMl(Number(e.target.value))}
                      className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                      رمز SKU
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-xs font-mono"
                      dir="ltr"
                    />
                  </div>
                </div>

                {/* Pricing & Discount */}
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    السعر الأصلي ({currency}) *
                  </label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    max="1000000"
                    value={price || ''}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    سعر التخفيض ({currency}){' '}
                    {previewDiscount > 0 && (
                      <span className="text-[#7D632F] font-semibold tabular-nums">
                        (خصم {previewDiscount}%)
                      </span>
                    )}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="1000000"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    placeholder="اتركه فارغاً بدون خصم"
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    الكمية المتوفرة بالمخزون *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000}
                    step={1}
                    value={stock}
                    onChange={(e) => setStock(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm tabular-nums"
                  />
                </div>

                <div className="flex items-end gap-6 pb-2">
                  <label className="flex items-center gap-2 text-sm text-[#1A1917]">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-4 h-4 accent-[#121211]"
                    />
                    <span>معروض</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm text-[#1A1917]">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                      className="w-4 h-4 accent-[#121211]"
                    />
                    <span>مميز</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  وصف العطر
                </label>
                <textarea
                  rows={3}
                  maxLength={1500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-white border border-[#E4E0D8] text-sm resize-none"
                  placeholder="وصف تفصيلي لشخصية العطر وأجوائه..."
                />
              </div>

              {/* Fragrance Pyramid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E4E0D8]">
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    مقدمة العطر
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={topNotes}
                    onChange={(e) => setTopNotes(e.target.value)}
                    placeholder="برغموت، زعفران"
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    قلب العطر
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={heartNotes}
                    onChange={(e) => setHeartNotes(e.target.value)}
                    placeholder="ورد طائفي، عنبر"
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    قاعدة العطر
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={baseNotes}
                    onChange={(e) => setBaseNotes(e.target.value)}
                    placeholder="عود كمبودي، مسك"
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                  />
                </div>
              </div>

              {/* Quick Image Manager */}
              <div className="pt-2 border-t border-[#E4E0D8] space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#423F39]">
                    صور المنتج ({images.length}/6)
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newImgUrl}
                    onChange={(e) => setNewImgUrl(e.target.value)}
                    placeholder="https://example.com/bottle.jpg"
                    className="flex-1 h-9 px-3 bg-white border border-[#E4E0D8] text-xs font-mono"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => addImageUrl(newImgUrl)}
                    className="h-9 px-4 border border-[#121211] text-xs font-medium hover:bg-[#121211] hover:text-white transition-colors"
                  >
                    إضافة
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {STUDIO_IMAGE_GALLERY.slice(0, 3).map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => addImageUrl(asset.url)}
                      className="text-[11px] px-2.5 py-1 border border-[#E4E0D8] text-[#423F39] hover:border-[#121211]"
                    >
                      + {asset.label}
                    </button>
                  ))}
                </div>

                {images.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    {images.map((url, idx) => (
                      <div key={`${url}-${idx}`} className="relative border border-[#E4E0D8] aspect-[3/4]">
                        <SafeImage src={url} alt={`صورة ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="حذف الصورة"
                          className="absolute top-1 left-1 w-5 h-5 bg-black/75 text-white flex items-center justify-center text-xs"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        {idx === 0 && (
                          <span className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[9px] text-center py-0.5">
                            رئيسية
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E4E0D8]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 px-4 border border-[#E4E0D8] text-sm text-[#1A1917] hover:bg-[#F1EFEA]"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-6 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825] disabled:opacity-50"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ المنتج'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف المنتج"
        description={`هل أنت متأكد من حذف العطر "${deleteTarget?.name}" نهائياً من قاعدة البيانات؟`}
        confirmLabel="حذف"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
