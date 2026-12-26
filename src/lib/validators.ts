import { z } from 'zod';
import { CONCENTRATIONS } from '../types/store';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const ORDER_NUMBER_REGEX = /^[A-Z0-9-]+$/;

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed === '') return true;
  if (trimmed.length > 500) return false;
  return trimmed.startsWith('https://') || trimmed.startsWith('/src/assets/images/');
}

export const imageUrlSchema = z
  .string()
  .trim()
  .max(500, 'رابط الصورة طويل جداً')
  .refine(isSafeImageUrl, 'يجب أن يبدأ رابط الصورة بـ https:// أو يكون من مكتبة الاستوديو');

export const sectionSchema = z.object({
  name: z.string().trim().min(1, 'اسم القسم مطلوب').max(60, 'الاسم يجب ألا يتجاوز 60 حرفاً'),
  slug: z
    .string()
    .trim()
    .min(1, 'المعرف المختصر مطلوب')
    .max(60, 'المعرف يجب ألا يتجاوز 60 حرفاً')
    .regex(ID_REGEX, 'استخدم أحرفاً إنجليزية وأرقاماً وشرطة فقط'),
  description: z.string().trim().max(300, 'الوصف يجب ألا يتجاوز 300 حرف'),
  imageUrl: imageUrlSchema,
  sortOrder: z.number().finite().min(0).max(9999),
  isActive: z.boolean(),
});

export const categorySchema = z.object({
  sectionId: z
    .string()
    .trim()
    .max(128)
    .refine((v) => v === '' || ID_REGEX.test(v), 'معرف القسم غير صالح')
    .optional(),
  sectionName: z.string().trim().max(60).optional(),
  name: z.string().trim().min(1, 'اسم التصنيف مطلوب').max(60, 'الاسم يجب ألا يتجاوز 60 حرفاً'),
  slug: z
    .string()
    .trim()
    .min(1, 'المعرف المختصر مطلوب')
    .max(60, 'المعرف يجب ألا يتجاوز 60 حرفاً')
    .regex(ID_REGEX, 'استخدم أحرفاً إنجليزية وأرقاماً وشرطة فقط'),
  description: z.string().trim().max(300, 'الوصف يجب ألا يتجاوز 300 حرف'),
  imageUrl: imageUrlSchema,
  sortOrder: z.number().finite().min(0).max(9999),
  isActive: z.boolean(),
});

export const productSchema = z
  .object({
    name: z.string().trim().min(1, 'اسم العطر مطلوب').max(100, 'الاسم يجب ألا يتجاوز 100 حرف'),
    sku: z.string().trim().max(40, 'رمز المنتج يجب ألا يتجاوز 40 حرفاً'),
    categoryId: z.string().trim().min(1, 'يرجى اختيار التصنيف').max(128).regex(ID_REGEX),
    categoryName: z.string().trim().min(1).max(60),
    description: z.string().trim().max(1500, 'الوصف يجب ألا يتجاوز 1500 حرف'),
    concentration: z.enum(CONCENTRATIONS as [string, ...string[]]),
    volumeMl: z.number().finite().min(1, 'الحجم يجب أن يكون 1 مل على الأقل').max(5000),
    price: z.number().finite().gt(0, 'السعر يجب أن يكون أكبر من صفر').max(100000000),
    salePrice: z.number().finite().gt(0).max(100000000).nullable(),
    stock: z.number().int('الكمية يجب أن تكون رقماً صحيحاً').min(0).max(100000),
    images: z.array(imageUrlSchema.refine((u) => u.length > 0, 'رابط الصورة لا يمكن أن يكون فارغاً')).max(6, 'الحد الأقصى 6 صور للمنتج'),
    topNotes: z.string().trim().max(200),
    heartNotes: z.string().trim().max(200),
    baseNotes: z.string().trim().max(200),
    isFeatured: z.boolean(),
    isActive: z.boolean(),
  })
  .refine(
    (data) => data.salePrice === null || data.salePrice < data.price,
    {
      message: 'سعر التخفيض يجب أن يكون أقل من السعر الأصلي',
      path: ['salePrice'],
    }
  );

export const checkoutSchema = z.object({
  customerName: z.string().trim().min(2, 'يرجى إدخال الاسم الكامل').max(100),
  customerPhone: z.string().trim().min(6, 'يرجى إدخال رقم هاتف صحيح').max(30),
  customerEmail: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'صيغة البريد الإلكتروني غير صحيحة'),
  city: z.string().trim().min(2, 'يرجى إدخال المدينة').max(60),
  address: z.string().trim().min(4, 'يرجى إدخال العنوان التفصيلي').max(300),
  postalCode: z.string().trim().max(20),
  notes: z.string().trim().max(400),
  paymentMethod: z.enum(['cod', 'bank_transfer']),
});

export const storeSettingsSchema = z.object({
  storeName: z.string().trim().min(1, 'اسم المتجر مطلوب').max(80),
  currency: z.string().trim().min(1, 'رمز العملة مطلوب').max(12),
  shippingFee: z.number().finite().min(0).max(1000000),
  freeShippingThreshold: z.number().finite().min(0).max(100000000),
  contactPhone: z.string().trim().max(30),
  contactEmail: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'صيغة البريد غير صحيحة'),
  announcementText: z.string().trim().max(160),
  ordersOpen: z.boolean(),
});

export const adminUserSchema = z.object({
  uid: z.string().trim().min(1, 'معرف UID مطلوب').max(128).regex(ID_REGEX, 'صيغة UID غير صحيحة'),
  email: z.string().trim().min(3, 'البريد الإلكتروني مطلوب').max(120).email('صيغة البريد غير صحيحة'),
  displayName: z.string().trim().max(100),
});

export const productCostSchema = z.object({
  productId: z.string().trim().min(1).max(128).regex(ID_REGEX),
  costPrice: z.number().finite().min(0, 'سعر التكلفة لا يمكن أن يكون سالباً').max(100000000),
  supplier: z.string().trim().max(120, 'اسم المورد يجب ألا يتجاوز 120 حرفاً'),
});

export const expenseSchema = z.object({
  title: z.string().trim().min(1, 'عنوان المصروف مطلوب').max(120),
  category: z.enum([
    'inventory',
    'marketing',
    'shipping',
    'packaging',
    'rent',
    'operations',
    'other',
  ]),
  amount: z.number().finite().gt(0, 'المبلغ يجب أن يكون أكبر من صفر').max(1000000000),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'صيغة التاريخ يجب أن تكون YYYY-MM-DD'),
  notes: z.string().trim().max(400),
});

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function makeOrderNumber(): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `AT-${ts}-${rand}`;
}

export function generateSafeSlug(raw: string): string {
  const ascii = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (ascii.length >= 2) {
    return ascii;
  }
  const rand = Math.random().toString(36).slice(2, 7);
  const ts = Date.now().toString(36).slice(-4);
  return `cat-${ts}-${rand}`;
}

export function formatAdminError(err: unknown, fallback: string): string {
  if (!err) return fallback;
  const raw = err instanceof Error ? err.message : String(err);

  // Check Zod errors array
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed[0]?.message) {
        return String(parsed[0].message);
      }
    } catch {
      // fall through
    }
  }

  // Check structured FirestoreErrorInfo JSON
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; path?: string };
      const inner = String(parsed.error ?? '').toLowerCase();
      if (inner.includes('quota')) {
        return 'تم تجاوز الحد اليومي المجاني لقاعدة البيانات. سيتم إعادة تعيين الحد غداً.';
      }
      if (inner.includes('offline')) {
        return 'لا يوجد اتصال بقاعدة البيانات حالياً. تحقق من الإنترنت وحاول مجدداً.';
      }
      if (inner.includes('permission') || inner.includes('insufficient')) {
        return `رفضت قواعد أمان Firebase العملية (${parsed.path ?? ''}). تأكد من أنك مسجل الدخول بحساب المدير الموثّق وأن جميع الحقول صحيحة.`;
      }
      if (parsed.error) {
        return `${fallback} (${parsed.error})`;
      }
    } catch {
      // fall through
    }
  }

  const lower = raw.toLowerCase();
  if (lower.includes('quota')) {
    return 'تم تجاوز الحد اليومي المجاني لقاعدة البيانات.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'رفضت قواعد أمان Firebase العملية. تأكد من صلاحيات المدير وصحة الحقول.';
  }
  return raw.length > 0 && raw.length < 180 ? raw : fallback;
}
