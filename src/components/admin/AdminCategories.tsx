import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { deleteCategoryAdmin, saveCategoryAdmin } from '../../lib/firestoreService';
import { type Category, STUDIO_IMAGE_GALLERY } from '../../types/store';
import { ConfirmDialog } from '../ConfirmDialog';
import { SafeImage } from '../SafeImage';

interface AdminCategoriesProps {
  categories: Category[];
  onRefresh: () => Promise<void>;
}

function makeSlugFallback(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `cat-${Date.now().toString(36).slice(-5)}`;
}

export function AdminCategories({ categories, onRefresh }: AdminCategoriesProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSlug('');
    setDescription('');
    setImageUrl('');
    setSortOrder(categories.length + 1);
    setIsActive(true);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description);
    setImageUrl(cat.imageUrl);
    setSortOrder(cat.sortOrder);
    setIsActive(cat.isActive);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveCategoryAdmin(
        {
          name,
          slug: slug.trim() || makeSlugFallback(name),
          description,
          imageUrl,
          sortOrder: Number(sortOrder) || 0,
          isActive,
        },
        editing?.id
      );
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Zod') || msg.startsWith('[')) {
        try {
          const parsed = JSON.parse(msg);
          setError(parsed[0]?.message || 'يرجى التحقق من البيانات المدخلة.');
        } catch {
          setError('يرجى التحقق من البيانات المدخلة.');
        }
      } else {
        setError('تعذر حفظ التصنيف. تحقق من صلاحيات المدير وصحة الحقول.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCategoryAdmin(deleteTarget.id);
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
          <h2 className="text-xl font-semibold text-[#1A1917]">التصنيفات</h2>
          <p className="text-xs text-[#615D55] mt-1">
            أضف تصنيفات العطور التي ستُربط بالمنتجات وتظهر في شريط التصفية بالمتجر.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="h-10 px-5 bg-[#121211] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2A2825] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة تصنيف</span>
        </button>
      </div>

      {categories.length === 0 ? (
        <div className="bg-white border border-[#E4E0D8] py-16 px-6 text-center">
          <h3 className="font-display text-2xl text-[#1A1917] mb-2">لا توجد تصنيفات بعد</h3>
          <p className="text-sm text-[#615D55] mb-6 max-w-sm mx-auto">
            ابدأ بإضافة تصنيف واحد على الأقل (مثل: عطور العود، العطور الزهرية، المسك) قبل إضافة المنتجات.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="h-10 px-6 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825]"
          >
            إنشاء أول تصنيف
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#E4E0D8] overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-[#F8F7F4] text-xs text-[#615D55] border-b border-[#E4E0D8]">
              <tr>
                <th className="py-3 px-4 font-medium">التصنيف</th>
                <th className="py-3 px-4 font-medium">المعرف المختصر</th>
                <th className="py-3 px-4 font-medium">الترتيب</th>
                <th className="py-3 px-4 font-medium">الحالة</th>
                <th className="py-3 px-4 font-medium text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E0D8]">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-[#F8F7F4]">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-[#F1EFEA] border border-[#E4E0D8] shrink-0 overflow-hidden">
                        <SafeImage
                          src={cat.imageUrl}
                          alt={cat.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-[#1A1917] truncate">{cat.name}</p>
                        {cat.description && (
                          <p className="text-xs text-[#615D55] truncate max-w-xs">
                            {cat.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#615D55]" dir="ltr">
                    {cat.slug}
                  </td>
                  <td className="py-3 px-4 tabular-nums">{cat.sortOrder}</td>
                  <td className="py-3 px-4 text-xs">
                    <span className={cat.isActive ? 'text-[#15803D] font-medium' : 'text-[#615D55]'}>
                      {cat.isActive ? 'ظاهر في المتجر' : 'مخفي'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-left whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      aria-label={`تعديل ${cat.name}`}
                      className="p-2 text-[#423F39] hover:text-[#1A1917]"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(cat)}
                      aria-label={`حذف ${cat.name}`}
                      className="p-2 text-[#615D55] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E4E0D8] w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="h-14 px-6 border-b border-[#E4E0D8] flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-base font-semibold text-[#1A1917]">
                {editing ? 'تعديل التصنيف' : 'إضافة تصنيف جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#615D55] hover:text-[#1A1917]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  اسم التصنيف (بالعربية) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                  placeholder="مثال: عطور العود والعنبر"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    المعرف المختصر (إنجليزي) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    pattern="[a-zA-Z0-9_-]+"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm font-mono"
                    placeholder="oud-amber"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    ترتيب العرض
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">وصف مختصر</label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-white border border-[#E4E0D8] text-sm resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  رابط صورة التصنيف (HTTPS أو من صور الاستوديو)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-xs font-mono mb-2"
                  placeholder="https://..."
                  dir="ltr"
                />
                <div className="flex flex-wrap gap-2">
                  {STUDIO_IMAGE_GALLERY.slice(0, 3).map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => setImageUrl(asset.url)}
                      className={`text-[11px] px-2.5 py-1 border transition-colors ${
                        imageUrl === asset.url
                          ? 'border-[#121211] bg-[#121211] text-white'
                          : 'border-[#E4E0D8] text-[#423F39] hover:bg-[#F1EFEA]'
                      }`}
                    >
                      {asset.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#1A1917] pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-[#121211]"
                />
                <span>إظهار التصنيف للزوار في المتجر</span>
              </label>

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
                  {saving ? 'جاري الحفظ...' : 'حفظ التصنيف'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف التصنيف"
        description={`هل أنت متأكد من حذف تصنيف "${deleteTarget?.name}"؟ لن تُحذف المنتجات المرتبطة تلقائياً لكن يُفضّل نقلها أولاً.`}
        confirmLabel="حذف"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
