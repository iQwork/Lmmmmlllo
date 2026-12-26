import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  deleteProductAdmin,
  logInitialStockAdmin,
  saveCategoryAdmin,
  saveProductAdmin,
  saveProductCostAdmin,
} from '../../lib/firestoreService';
import {
  formatAdminError,
  generateSafeSlug,
  isSafeImageUrl,
} from '../../lib/validators';
import {
  type Category,
  type ConcentrationType,
  type Product,
  type ProductCost,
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
  productCosts: ProductCost[];
  currency: string;
  onRefresh: () => Promise<void>;
  onGoToCategories: () => void;
}

export function AdminProducts({
  products,
  categories,
  productCosts,
  currency,
  onRefresh,
  onGoToCategories,
}: AdminProductsProps) {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  // Form state (string inputs for smooth typing/clearing/decimals)
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [createNewCategoryMode, setCreateNewCategoryMode] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [description, setDescription] = useState('');
  const [concentration, setConcentration] = useState<ConcentrationType>('Extrait de Parfum');
  const [volumeInput, setVolumeInput] = useState('100');
  const [priceInput, setPriceInput] = useState('');
  const [salePriceInput, setSalePriceInput] = useState('');
  const [stockInput, setStockInput] = useState('10');
  const [costPriceInput, setCostPriceInput] = useState('');
  const [supplierInput, setSupplierInput] = useState('');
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

  const costsMap = useMemo(() => {
    const map: Record<string, ProductCost> = {};
    productCosts.forEach((c) => {
      map[c.productId] = c;
    });
    return map;
  }, [productCosts]);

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

  const numericPrice = Number(priceInput);
  const parsedSale = salePriceInput.trim() === '' ? null : Number(salePriceInput);
  const previewDiscount =
    parsedSale !== null && Number.isFinite(parsedSale) && Number.isFinite(numericPrice)
      ? getDiscountPercent(numericPrice, parsedSale)
      : 0;
  const effectivePreviewPrice =
    parsedSale !== null && Number.isFinite(parsedSale) && parsedSale > 0 && parsedSale < numericPrice
      ? parsedSale
      : Number.isFinite(numericPrice) && numericPrice > 0
        ? numericPrice
        : 0;
  const parsedCostPreview = costPriceInput.trim() === '' ? NaN : Number(costPriceInput);
  const hasCostPreview =
    effectivePreviewPrice > 0 &&
    costPriceInput.trim() !== '' &&
    Number.isFinite(parsedCostPreview) &&
    parsedCostPreview >= 0;
  const previewUnitProfit = hasCostPreview ? effectivePreviewPrice - parsedCostPreview : 0;
  const previewMarginPct =
    hasCostPreview && effectivePreviewPrice > 0
      ? (previewUnitProfit / effectivePreviewPrice) * 100
      : 0;

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSku('');
    const hasCats = categories.length > 0;
    setCategoryId(hasCats ? categories[0].id : '');
    setCreateNewCategoryMode(!hasCats);
    setNewCategoryName('');
    setDescription('');
    setConcentration('Extrait de Parfum');
    setVolumeInput('100');
    setPriceInput('');
    setSalePriceInput('');
    setStockInput('10');
    setCostPriceInput('');
    setSupplierInput('');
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
    const existingCost = costsMap[prod.id];
    setEditing(prod);
    setName(prod.name);
    setSku(prod.sku);
    setCategoryId(prod.categoryId);
    setCreateNewCategoryMode(false);
    setNewCategoryName('');
    setDescription(prod.description);
    setConcentration(prod.concentration);
    setVolumeInput(String(prod.volumeMl));
    setPriceInput(String(prod.price ?? 0));
    setSalePriceInput(prod.salePrice != null ? String(prod.salePrice) : '');
    setStockInput(String(prod.stock ?? 0));
    setCostPriceInput(existingCost ? String(existingCost.costPrice) : '');
    setSupplierInput(existingCost?.supplier ?? '');
    setImages(Array.isArray(prod.images) ? prod.images : []);
    setNewImgUrl('');
    setTopNotes(prod.topNotes);
    setHeartNotes(prod.heartNotes);
    setBaseNotes(prod.baseNotes);
    setIsFeatured(prod.isFeatured);
    setIsActive(prod.isActive);
    setError(null);
    setModalOpen(true);
  };

  const toggleStudioImage = (url: string) => {
    if (images.includes(url)) {
      setImages((prev) => prev.filter((item) => item !== url));
      return;
    }
    if (images.length >= 6) {
      setError('الحد الأقصى 6 صور للمنتج.');
      return;
    }
    setImages((prev) => [...prev, url]);
    setError(null);
  };

  const addImageUrl = (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    if (!isSafeImageUrl(trimmed)) {
      setError('يجب أن يبدأ رابط الصورة بـ https:// (مثال: https://.../image.jpg).');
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

  const makePrimaryImage = (idx: number) => {
    if (idx === 0) return;
    setImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      next.unshift(picked);
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('يرجى إدخال اسم العطر.');
      return;
    }

    const volNum = Number(volumeInput);
    if (!Number.isFinite(volNum) || volNum < 1 || volNum > 5000) {
      setError('يرجى إدخال حجم صحيح بالمليلتر (من 1 إلى 5000).');
      return;
    }

    const priceNum = Number(priceInput);
    if (priceInput.trim() === '' || !Number.isFinite(priceNum) || priceNum <= 0) {
      setError('يرجى إدخال سعر أصلي أكبر من صفر.');
      return;
    }

    let saleNum: number | null = null;
    if (salePriceInput.trim() !== '') {
      const parsed = Number(salePriceInput);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setError('سعر التخفيض يجب أن يكون رقماً أكبر من صفر أو يُترك فارغاً.');
        return;
      }
      if (parsed >= priceNum) {
        setError('سعر التخفيض يجب أن يكون أقل من السعر الأصلي.');
        return;
      }
      saleNum = parsed;
    }

    const stockNum = Number(stockInput);
    if (stockInput.trim() === '' || !Number.isFinite(stockNum) || stockNum < 0) {
      setError('يرجى إدخال كمية مخزون صحيحة (0 أو أكثر).');
      return;
    }

    let costNum = 0;
    const hasCostInput = costPriceInput.trim() !== '';
    if (hasCostInput) {
      const parsedCost = Number(costPriceInput);
      if (!Number.isFinite(parsedCost) || parsedCost < 0 || parsedCost > 100000000) {
        setError('سعر التكلفة يجب أن يكون رقماً موجباً أو صفراً.');
        return;
      }
      costNum = parsedCost;
    }

    // If user typed a URL in the box and forgot to click "إضافة", include it automatically
    let finalImages = [...images];
    const pendingUrl = newImgUrl.trim();
    if (pendingUrl) {
      if (!isSafeImageUrl(pendingUrl)) {
        setError('رابط الصورة يجب أن يبدأ بـ https:// أو يكون من صور الاستوديو الجاهزة.');
        return;
      }
      if (!finalImages.includes(pendingUrl) && finalImages.length < 6) {
        finalImages = [...finalImages, pendingUrl];
      }
    }

    setSaving(true);
    try {
      let targetCategoryId = categoryId;
      let targetCategoryName = '';

      if (createNewCategoryMode || categories.length === 0) {
        const catName = newCategoryName.trim();
        if (!catName) {
          setError('يرجى كتابة اسم التصنيف الجديد أو اختيار تصنيف موجود.');
          setSaving(false);
          return;
        }
        const existingMatch = categories.find(
          (c) => c.name.trim().toLowerCase() === catName.toLowerCase()
        );
        if (existingMatch) {
          targetCategoryId = existingMatch.id;
          targetCategoryName = existingMatch.name;
        } else {
          targetCategoryId = await saveCategoryAdmin({
            name: catName,
            slug: generateSafeSlug(catName),
            description: '',
            imageUrl: finalImages[0] ?? '',
            sortOrder: categories.length + 1,
            isActive: true,
          });
          targetCategoryName = catName;
        }
      } else {
        const selectedCat = categories.find((c) => c.id === categoryId);
        if (!selectedCat) {
          setError('يرجى اختيار تصنيف صالح للمنتج.');
          setSaving(false);
          return;
        }
        targetCategoryId = selectedCat.id;
        targetCategoryName = selectedCat.name;
      }

      const savedProductId = await saveProductAdmin(
        {
          name: trimmedName,
          sku: sku.trim(),
          categoryId: targetCategoryId,
          categoryName: targetCategoryName,
          description: description.trim(),
          concentration,
          volumeMl: volNum,
          price: priceNum,
          salePrice: saleNum,
          stock: Math.floor(stockNum),
          images: finalImages,
          topNotes: topNotes.trim(),
          heartNotes: heartNotes.trim(),
          baseNotes: baseNotes.trim(),
          isFeatured,
          isActive,
        },
        editing?.id
      );

      const trimmedSupplier = supplierInput.trim();
      const shouldSaveCost =
        hasCostInput ||
        Boolean(trimmedSupplier) ||
        Boolean(editing && costsMap[editing.id]);

      if (shouldSaveCost) {
        await saveProductCostAdmin(savedProductId, costNum, trimmedSupplier);
      }

      if (!editing && Math.floor(stockNum) > 0 && user) {
        await logInitialStockAdmin(
          savedProductId,
          trimmedName,
          Math.floor(stockNum),
          costNum,
          user.uid
        );
      }

      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setError(formatAdminError(err, 'تعذر حفظ المنتج. يرجى مراجعة البيانات المدخلة.'));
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
          onClick={openCreate}
          className="h-10 px-5 bg-[#121211] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2A2825] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة عطر جديد</span>
        </button>
      </div>

      {/* Filters */}
      {products.length > 0 && (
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
      )}

      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-[#E4E0D8] py-16 px-6 text-center">
          <h3 className="font-display text-2xl text-[#1A1917] mb-2">
            {products.length === 0
              ? 'لا توجد منتجات مسجلة بعد'
              : 'لا توجد منتجات مطابقة لبحثك'}
          </h3>
          <p className="text-sm text-[#615D55] mb-6 max-w-md mx-auto">
            {products.length === 0
              ? 'اضغط على الزر أدناه لإضافة أول عطر مع اسمه وسعره والمخزون وصوره — ويمكنك إنشاء التصنيف مباشرة داخل نفس النافذة.'
              : 'غيّر كلمة البحث أو التصنيف المختار.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openCreate}
              className="h-10 px-6 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825] inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة أول عطر</span>
            </button>
            {categories.length === 0 && (
              <button
                type="button"
                onClick={onGoToCategories}
                className="h-10 px-5 border border-[#E4E0D8] text-[#1A1917] text-sm hover:bg-[#F1EFEA]"
              >
                إدارة التصنيفات
              </button>
            )}
          </div>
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
                      <span
                        className={
                          prod.isActive ? 'text-[#15803D] font-medium' : 'text-[#615D55]'
                        }
                      >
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
                aria-label="إغلاق"
                className="p-1.5 text-[#615D55] hover:text-[#1A1917]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form noValidate onSubmit={handleSave} className="p-6 space-y-6">
              {error && (
                <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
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
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
                    placeholder="مثال: عود ليل"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[#423F39]">التصنيف *</label>
                    {categories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCreateNewCategoryMode((v) => !v);
                          setError(null);
                        }}
                        className="text-[11px] text-[#7D632F] hover:text-[#1A1917] font-medium"
                      >
                        {createNewCategoryMode ? 'اختيار تصنيف موجود' : '+ تصنيف جديد'}
                      </button>
                    )}
                  </div>

                  {createNewCategoryMode || categories.length === 0 ? (
                    <input
                      type="text"
                      maxLength={60}
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
                      placeholder="اكتب اسم التصنيف (مثال: عطور العود)"
                    />
                  ) : (
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    التركيز العطري *
                  </label>
                  <select
                    value={concentration}
                    onChange={(e) => setConcentration(e.target.value as ConcentrationType)}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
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
                      inputMode="numeric"
                      min={1}
                      max={5000}
                      value={volumeInput}
                      onChange={(e) => setVolumeInput(e.target.value)}
                      className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                      رمز SKU (اختياري)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-xs font-mono text-[#1A1917]"
                      dir="ltr"
                      placeholder="AT-001"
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
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    max="100000000"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder="مثال: 75000"
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] tabular-nums"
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
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    max="100000000"
                    value={salePriceInput}
                    onChange={(e) => setSalePriceInput(e.target.value)}
                    placeholder="اتركه فارغاً بدون خصم"
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    الكمية المتوفرة بالمخزون *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100000}
                    step={1}
                    value={stockInput}
                    onChange={(e) => setStockInput(e.target.value)}
                    placeholder="مثال: 15"
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] tabular-nums"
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

              {/* Admin-only Private Wholesale Costing */}
              <div className="p-4 bg-[#F8F7F4] border border-[#E4E0D8] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <h4 className="text-xs font-semibold text-[#1A1917]">
                    التكلفة والمورد (خاص بالإدارة — لا يظهر للعملاء)
                  </h4>
                  {hasCostPreview && (
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        previewUnitProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      ربح القطعة: {formatMoney(previewUnitProfit, currency)} (هامش{' '}
                      {previewMarginPct.toFixed(1)}%)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                      سعر التكلفة ({currency})
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      max="100000000"
                      value={costPriceInput}
                      onChange={(e) => setCostPriceInput(e.target.value)}
                      placeholder="سعر الشراء بالجملة للقطعة"
                      className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                      المورد (اختياري)
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={supplierInput}
                      onChange={(e) => setSupplierInput(e.target.value)}
                      placeholder="اسم المورد أو المصنع"
                      className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
                    />
                  </div>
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
                  className="w-full p-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] resize-none"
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
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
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
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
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
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917]"
                  />
                </div>
              </div>

              {/* Visual Image Selector & HTTPS URL Manager */}
              <div className="pt-4 border-t border-[#E4E0D8] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <label className="text-xs font-semibold text-[#1A1917]">
                    صور العطر ({images.length}/6)
                  </label>
                  <span className="text-[11px] text-[#615D55]">
                    اختر من صور الاستوديو أو الصق رابط صورة مباشر (HTTPS) — دون حاجة لتفعيل التخزين المدفوع
                  </span>
                </div>

                {/* Visual Studio Gallery Picker */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {STUDIO_IMAGE_GALLERY.map((asset) => {
                    const selected = images.includes(asset.url);
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => toggleStudioImage(asset.url)}
                        className={`relative border text-right transition-colors overflow-hidden ${
                          selected
                            ? 'border-[#121211] bg-[#F1EFEA]'
                            : 'border-[#E4E0D8] bg-white hover:border-[#121211]/60'
                        }`}
                      >
                        <div className="aspect-[3/4] overflow-hidden">
                          <SafeImage
                            src={asset.url}
                            alt={asset.label}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2 flex items-center justify-between gap-1">
                          <span className="text-[11px] text-[#1A1917] truncate">
                            {asset.label}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* External HTTPS URL Input */}
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newImgUrl}
                    onChange={(e) => setNewImgUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addImageUrl(newImgUrl);
                      }
                    }}
                    placeholder="أو الصق رابط صورة خارجي: https://example.com/bottle.jpg"
                    className="flex-1 h-10 px-3 bg-white border border-[#E4E0D8] text-xs font-mono text-[#1A1917]"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => addImageUrl(newImgUrl)}
                    className="h-10 px-4 border border-[#121211] text-xs font-medium hover:bg-[#121211] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    إضافة الرابط
                  </button>
                </div>

                {/* Selected Images Preview */}
                {images.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-1">
                    {images.map((url, idx) => (
                      <div key={`${url}-${idx}`} className="relative border border-[#E4E0D8] bg-[#F8F7F4]">
                        <div className="aspect-[3/4] overflow-hidden">
                          <SafeImage
                            src={url}
                            alt={`صورة ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="حذف الصورة"
                          className="absolute top-1 left-1 w-5 h-5 bg-black/75 text-white flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        {idx === 0 ? (
                          <span className="block bg-[#121211] text-white text-[10px] text-center py-0.5">
                            رئيسية
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => makePrimaryImage(idx)}
                            className="w-full bg-white text-[#423F39] hover:text-[#1A1917] text-[10px] py-0.5 flex items-center justify-center gap-0.5 border-t border-[#E4E0D8]"
                          >
                            <Star className="w-2.5 h-2.5" />
                            <span>رئيسية</span>
                          </button>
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
