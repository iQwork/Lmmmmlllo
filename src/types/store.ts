import type { Timestamp } from 'firebase/firestore';
import heroPerfumeImg from '../assets/images/hero_perfume_showcase_1798262738781.jpg';
import storyOudImg from '../assets/images/story_oud_atelier_1798262740177.jpg';
import studioMuskImg from '../assets/images/studio_perfume_musk_1798262742113.jpg';
import studioOudImg from '../assets/images/studio_perfume_oud_1798262742010.jpg';

export type ConcentrationType =
  | 'Eau de Parfum'
  | 'Extrait de Parfum'
  | 'Eau de Toilette'
  | 'دهن عود نقي'
  | 'زيت عطري'
  | 'معطر منزلي';

export const CONCENTRATIONS: ConcentrationType[] = [
  'Extrait de Parfum',
  'Eau de Parfum',
  'Eau de Toilette',
  'دهن عود نقي',
  'زيت عطري',
  'معطر منزلي',
];

export type PaymentMethod = 'cod' | 'bank_transfer';

export type OrderStatus =
  | 'new'
  | 'processing'
  | 'shipped'
  | 'completed'
  | 'cancelled';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'جديد',
  processing: 'قيد التجهيز',
  shipped: 'تم الشحن',
  completed: 'مكتمل',
  cancelled: 'ملغي',
};

export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  new: 'text-[#7D632F] bg-[#9A7B3E]/12',
  processing: 'text-[#1D4ED8] bg-[#1D4ED8]/10',
  shipped: 'text-[#6D28D9] bg-[#6D28D9]/10',
  completed: 'text-[#15803D] bg-[#15803D]/10',
  cancelled: 'text-[#B91C1C] bg-[#B91C1C]/10',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cod: 'الدفع عند الاستلام',
  bank_transfer: 'تحويل بنكي',
};

export interface StudioImageAsset {
  id: string;
  label: string;
  url: string;
}

export const HERO_IMAGE_URL = '/src/assets/images/hero_perfume_showcase_1798262738781.jpg';
export const STORY_IMAGE_URL = '/src/assets/images/story_oud_atelier_1798262740177.jpg';

const BUNDLED_IMAGE_MAP: Record<string, string> = {
  '/src/assets/images/hero_perfume_showcase_1798262738781.jpg': heroPerfumeImg,
  '/src/assets/images/story_oud_atelier_1798262740177.jpg': storyOudImg,
  '/src/assets/images/studio_perfume_oud_1798262742010.jpg': studioOudImg,
  '/src/assets/images/studio_perfume_musk_1798262742113.jpg': studioMuskImg,
};

/**
 * Resolves canonical Firestore image paths (/src/assets/images/...) to Vite-bundled
 * relative URLs so images load reliably on root domains and any GitHub Pages subpath.
 */
export function resolveImageUrl(url?: string): string {
  if (!url) return '';
  return BUNDLED_IMAGE_MAP[url] ?? url;
}

export const STUDIO_IMAGE_GALLERY: StudioImageAsset[] = [
  {
    id: 'oud-amber',
    label: 'زجاجة عود وعنبر',
    url: '/src/assets/images/studio_perfume_oud_1798262742010.jpg',
  },
  {
    id: 'musk-ivory',
    label: 'زجاجة مسك عاجي',
    url: '/src/assets/images/studio_perfume_musk_1798262742113.jpg',
  },
  {
    id: 'hero-crystal',
    label: 'إصدار الدار الرئيسي',
    url: HERO_IMAGE_URL,
  },
  {
    id: 'atelier-notes',
    label: 'مكونات العطار',
    url: STORY_IMAGE_URL,
  },
];

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  addedBy: string;
  createdAt?: Timestamp | null;
}

export interface StoreSettings {
  storeName: string;
  currency: string;
  shippingFee: number;
  freeShippingThreshold: number;
  contactPhone: string;
  contactEmail: string;
  announcementText: string;
  ordersOpen: boolean;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'دار أثير',
  currency: 'ر.س',
  shippingFee: 25,
  freeShippingThreshold: 450,
  contactPhone: '',
  contactEmail: '',
  announcementText: '',
  ordersOpen: true,
};

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  categoryId: string;
  categoryName: string;
  description: string;
  concentration: ConcentrationType;
  volumeMl: number;
  price: number;
  salePrice: number | null;
  stock: number;
  images: string[];
  topNotes: string;
  heartNotes: string;
  baseNotes: string;
  isFeatured: boolean;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  city: string;
  address: string;
  postalCode: string;
  notes: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  subtotal: number;
  shippingFee: number;
  total: number;
  itemCount: number;
  adminNote: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  imageUrl: string;
  volumeMl: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface CartItem {
  productId: string;
  name: string;
  imageUrl: string;
  volumeMl: number;
  unitPrice: number;
  originalPrice: number;
  quantity: number;
  stock: number;
}

export function getEffectivePrice(product: Pick<Product, 'price' | 'salePrice'>): number {
  return product.salePrice !== null && product.salePrice > 0 && product.salePrice < product.price
    ? product.salePrice
    : product.price;
}

export function getDiscountPercent(price: number, salePrice: number | null): number {
  if (salePrice === null || salePrice <= 0 || salePrice >= price || price <= 0) {
    return 0;
  }
  return Math.round(((price - salePrice) / price) * 100);
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function formatMoney(val: number, currency: string): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: Number.isInteger(val) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(val);
  return `${formatted} ${currency}`;
}

export function formatArabicDate(ts?: Timestamp | null): string {
  if (!ts) return '—';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
  return new Intl.DateTimeFormat('ar-SA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function computeShippingFee(subtotal: number, settings: StoreSettings): number {
  if (settings.freeShippingThreshold > 0 && subtotal >= settings.freeShippingThreshold) {
    return 0;
  }
  return roundMoney(settings.shippingFee);
}
