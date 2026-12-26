import React, { useMemo, useState } from 'react';
import { FolderPlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { deleteSectionAdmin, saveSectionAdmin } from '../../lib/firestoreService';
import { formatAdminError, generateSafeSlug, isSafeImageUrl } from '../../lib/validators';
import { type Category, type Section, STUDIO_IMAGE_GALLERY } from '../../types/store';
import { ConfirmDialog } from '../ConfirmDialog';
import { SafeImage } from '../SafeImage';

interface AdminSectionsProps {
  sections: Section[];
  categories: Category[];
  onRefresh: () => Promise<void>;
  onOpenCategoriesForSection: (sectionId: string) => void;
}

export function AdminSections({
  sections,
  categories,
  onRefresh,
  onOpenCategoriesForSection,
}: AdminSectionsProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Section | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Section | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [sortOrderInput, setSortOrderInput] = useState('1');
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoriesBySection = useMemo(() => {
    const map: Record<string, Category[]> = {};
    categories.forEach((cat) => {
      if (cat.sectionId) {
        if (!map[cat.sectionId]) map[cat.sectionId] = [];
        map[cat.sectionId].push(cat);
      }
    });
    return map;
  }, [categories]);

  const unassignedCount = useMemo(
    () => categories.filter((c) => !c.sectionId).length,
    [categories]
  );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSlug('');
    setDescription('');
    setImageUrl('');
    setSortOrderInput(String(sections.length + 1));
    setIsActive(true);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (sec: Section) => {
    setEditing(sec);
    setName(sec.name);
    setSlug(sec.slug);
    setDescription(sec.description);
    setImageUrl(sec.imageUrl);
    setSortOrderInput(String(sec.sortOrder));
    setIsActive(sec.isActive);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('يرجى إدخال اسم القسم.');
      return;
    }

    if (imageUrl.trim() && !isSafeImageUrl(imageUrl.trim())) {
      setError('رابط الصورة يجب أن يبدأ بـ https:// أو يكون من مكتبة الاستوديو.');
      return;
    }

    const safeSlug = generateSafeSlug(slug.trim() || trimmedName);
    const sortNum = Math.max(0, Math.min(9999, Number(sortOrderInput) || 0));

    setSaving(true);
    try {
      await saveSectionAdmin(
        {
          name: trimmedName,
          slug: safeSlug,
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          sortOrder: sortNum,
          isActive,
        },
        editing?.id,
        editing?.name
      );
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setError(formatAdminError(err, 'تعذر حفظ القسم. تحقق من صلاحيات المدير وصحة الحقول.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSectionAdmin(deleteTarget.id);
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
          <h2 className="text-xl font-semibold text-[#1A1917]">الأقسام الرئيسية</h2>
          <p className="text-xs text-[#615D55] mt-1">
            نظّم المتجر في أقسام رئيسية (مثل: العطور الرجالية، النسائية، العود والبخور)، ثم اربط كل تصنيف بقسمه.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="h-10 px-5 bg-[#121211] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2A2825] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة قسم</span>
        </button>
      </div>

      {unassignedCount > 0 && sections.length > 0 && (
        <div className="p-3.5 bg-[#F8F7F4] border border-[#E4E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <span className="text-[#423F39]">
            يوجد <strong className="tabular-nums font-semibold">{unassignedCount}</strong> تصنيف غير مرتبط بأي قسم حالياً.
          </span>
          <button
            type="button"
            onClick={() => onOpenCategoriesForSection('unassigned')}
            className="text-[#7D632F] hover:text-[#1A1917] font-medium whitespace-nowrap"
          >
            عرض وتصنيف غير المرتبطة
          </button>
        </div>
      )}

      {sections.length === 0 ? (
        <div className="bg-white border border-[#E4E0D8] py-16 px-6 text-center">
          <h3 className="font-display text-2xl text-[#1A1917] mb-2">لا توجد أقسام بعد</h3>
          <p className="text-sm text-[#615D55] mb-6 max-w-md mx-auto">
            أنشئ أقسام المتجر الرئيسية (مثال: العطور الرجالية، العطور النسائية، العود والبخور، أطقم الهدايا) ليتم تجميع التصنيفات بداخلها بشكل منظم.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="h-10 px-6 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825]"
          >
            إنشاء أول قسم
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sections.map((sec) => {
            const linked = categoriesBySection[sec.id] ?? [];
            return (
              <div
                key={sec.id}
                className="bg-white border border-[#E4E0D8] p-5 flex flex-col gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 bg-[#F1EFEA] border border-[#E4E0D8] shrink-0 overflow-hidden">
                    <SafeImage
                      src={sec.imageUrl}
                      alt={sec.name}
                      fallbackLabel={sec.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display text-xl font-bold text-[#1A1917] truncate">
                          {sec.name}
                        </h3>
                        <p className="text-[11px] text-[#615D55] mt-0.5 tabular-nums">
                          الترتيب: {sec.sortOrder} ·{' '}
                          <span className={sec.isActive ? 'text-[#15803D] font-medium' : 'text-[#615D55]'}>
                            {sec.isActive ? 'ظاهر في المتجر' : 'مخفي'}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(sec)}
                          aria-label={`تعديل ${sec.name}`}
                          className="p-2 text-[#423F39] hover:text-[#1A1917]"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(sec)}
                          aria-label={`حذف ${sec.name}`}
                          className="p-2 text-[#615D55] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {sec.description && (
                      <p className="text-xs text-[#615D55] mt-2 line-clamp-2">
                        {sec.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Linked categories inside this section */}
                <div className="pt-3 border-t border-[#E4E0D8] flex flex-col gap-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#423F39]">
                      التصنيفات داخل القسم ({linked.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenCategoriesForSection(sec.id)}
                      className="text-[#7D632F] hover:text-[#1A1917] font-medium inline-flex items-center gap-1"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      <span>إدارة التصنيفات</span>
                    </button>
                  </div>

                  {linked.length === 0 ? (
                    <p className="text-xs text-[#615D55]">
                      لا توجد تصنيفات مرتبطة بهذا القسم بعد.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 text-xs text-[#1A1917]">
                      {linked.map((cat) => (
                        <span
                          key={cat.id}
                          className="px-2.5 py-1 bg-[#F8F7F4] border border-[#E4E0D8]"
                        >
                          {cat.name}
                          {!cat.isActive && (
                            <span className="text-[#615D55] mr-1">(مخفي)</span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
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
                {editing ? 'تعديل القسم' : 'إضافة قسم جديد'}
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

            <form noValidate onSubmit={handleSave} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  اسم القسم (بالعربية) *
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                  placeholder="مثال: العطور الرجالية"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                    المعرف المختصر (اختياري)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm font-mono"
                    placeholder="men-perfumes"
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
                    value={sortOrderInput}
                    onChange={(e) => setSortOrderInput(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                  وصف مختصر (اختياري)
                </label>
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
                  صورة القسم (اختياري)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-xs font-mono mb-3"
                  placeholder="https://..."
                  dir="ltr"
                />
                <div className="grid grid-cols-4 gap-2">
                  {STUDIO_IMAGE_GALLERY.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => setImageUrl(asset.url)}
                      className={`border overflow-hidden transition-colors ${
                        imageUrl === asset.url
                          ? 'border-[#121211]'
                          : 'border-[#E4E0D8] hover:border-[#121211]/60'
                      }`}
                    >
                      <div className="aspect-square overflow-hidden">
                        <SafeImage
                          src={asset.url}
                          alt={asset.label}
                          className="w-full h-full object-cover"
                        />
                      </div>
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
                <span>إظهار القسم للزوار في المتجر</span>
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
                  {saving ? 'جاري الحفظ...' : 'حفظ القسم'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف القسم"
        description={`هل أنت متأكد من حذف قسم "${deleteTarget?.name}"؟ لن تُحذف التصنيفات أو المنتجات، وسيُفك ارتباط التصنيفات بهذا القسم تلقائياً لتبقى آمنة.`}
        confirmLabel="حذف"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
