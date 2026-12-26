import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  type AdminUser,
  type CartItem,
  type Category,
  type Order,
  type OrderItem,
  type OrderStatus,
  type Product,
  type StoreSettings,
  computeShippingFee,
  DEFAULT_STORE_SETTINGS,
  getEffectivePrice,
  roundMoney,
} from '../types/store';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  adminUserSchema,
  categorySchema,
  checkoutSchema,
  makeOrderNumber,
  makeSafeDocId,
  productSchema,
  storeSettingsSchema,
} from './validators';

// ------------------------------------------------------------------
// Public Storefront Queries (Rules strictly enforce isActive == true)
// ------------------------------------------------------------------

export async function fetchStoreSettings(): Promise<StoreSettings> {
  const path = 'settings/store';
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) {
      return DEFAULT_STORE_SETTINGS;
    }
    const data = snap.data() as Partial<StoreSettings>;
    return {
      storeName: data.storeName ?? DEFAULT_STORE_SETTINGS.storeName,
      currency: data.currency ?? DEFAULT_STORE_SETTINGS.currency,
      shippingFee: typeof data.shippingFee === 'number' ? data.shippingFee : DEFAULT_STORE_SETTINGS.shippingFee,
      freeShippingThreshold:
        typeof data.freeShippingThreshold === 'number'
          ? data.freeShippingThreshold
          : DEFAULT_STORE_SETTINGS.freeShippingThreshold,
      contactPhone: data.contactPhone ?? '',
      contactEmail: data.contactEmail ?? '',
      announcementText: data.announcementText ?? '',
      ordersOpen: typeof data.ordersOpen === 'boolean' ? data.ordersOpen : true,
      updatedAt: data.updatedAt ?? null,
    };
  } catch (error) {
    console.warn('Could not read store settings:', path, error);
    return DEFAULT_STORE_SETTINGS;
  }
}

export async function fetchActiveCategories(): Promise<Category[]> {
  const path = 'categories';
  try {
    const q = query(
      collection(db, path),
      where('isActive', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }));
    return items.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchActiveProducts(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(
      collection(db, path),
      where('isActive', '==', true),
      limit(120)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
    return items.sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      const aTime = a.createdAt?.toMillis?.() ?? 0;
      const bTime = b.createdAt?.toMillis?.() ?? 0;
      return bTime - aTime;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------------
// Public Checkout (Atomic Batch validated by firestore.rules)
// ------------------------------------------------------------------

export interface CheckoutFormInput {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  city: string;
  address: string;
  postalCode: string;
  notes: string;
  paymentMethod: 'cod' | 'bank_transfer';
}

export async function submitCustomerOrder(
  formInput: CheckoutFormInput,
  cartItems: CartItem[],
  currentSettings: StoreSettings
): Promise<{ orderId: string; orderNumber: string; total: number; shippingFee: number; subtotal: number }> {
  const parsed = checkoutSchema.parse(formInput);
  if (cartItems.length === 0) {
    throw new Error('سلة المشتريات فارغة.');
  }

  // Re-fetch authoritative product records and store settings before writing
  const settings = await fetchStoreSettings().catch(() => currentSettings);
  if (!settings.ordersOpen) {
    throw new Error('استقبال الطلبات متوقف مؤقتاً في المتجر.');
  }

  const verifiedItems: Array<{
    productId: string;
    productName: string;
    imageUrl: string;
    volumeMl: number;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }> = [];

  for (const cartItem of cartItems) {
    const prodSnap = await getDoc(doc(db, 'products', cartItem.productId));
    if (!prodSnap.exists()) {
      throw new Error(`المنتج "${cartItem.name}" لم يعد متوفراً.`);
    }
    const prod = prodSnap.data() as Omit<Product, 'id'>;
    if (!prod.isActive) {
      throw new Error(`المنتج "${prod.name}" غير متاح للطلب حالياً.`);
    }
    if (cartItem.quantity < 1 || !Number.isInteger(cartItem.quantity)) {
      throw new Error(`كمية غير صالحة للمنتج "${prod.name}".`);
    }
    if (prod.stock > 0 && cartItem.quantity > prod.stock) {
      throw new Error(`الكمية المتوفرة من "${prod.name}" هي ${prod.stock} فقط.`);
    }
    const unitPrice = roundMoney(getEffectivePrice(prod));
    const lineTotal = roundMoney(unitPrice * cartItem.quantity);
    verifiedItems.push({
      productId: cartItem.productId,
      productName: prod.name.slice(0, 100),
      imageUrl: prod.images?.[0] ?? '',
      volumeMl: prod.volumeMl,
      unitPrice,
      quantity: cartItem.quantity,
      lineTotal,
    });
  }

  const subtotal = roundMoney(verifiedItems.reduce((acc, item) => acc + item.lineTotal, 0));
  const shippingFee = computeShippingFee(subtotal, settings);
  const total = roundMoney(subtotal + shippingFee);
  const itemCount = verifiedItems.reduce((acc, item) => acc + item.quantity, 0);

  const orderId = makeSafeDocId('ord');
  const orderNumber = makeOrderNumber();

  try {
    const batch = writeBatch(db);
    const orderRef = doc(db, 'orders', orderId);

    batch.set(orderRef, {
      orderNumber,
      customerName: parsed.customerName,
      customerPhone: parsed.customerPhone,
      customerEmail: parsed.customerEmail,
      city: parsed.city,
      address: parsed.address,
      postalCode: parsed.postalCode,
      notes: parsed.notes,
      paymentMethod: parsed.paymentMethod,
      status: 'new',
      subtotal,
      shippingFee,
      total,
      itemCount,
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    verifiedItems.forEach((item, idx) => {
      const itemId = `item_${idx + 1}_${makeSafeDocId('l').slice(-6)}`;
      const itemRef = doc(db, 'orders', orderId, 'items', itemId);
      batch.set(itemRef, item);
    });

    await batch.commit();
    return { orderId, orderNumber, total, shippingFee, subtotal };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }
}

// ------------------------------------------------------------------
// Admin Authentication Check
// ------------------------------------------------------------------

export async function checkAdminDocExists(uid: string): Promise<boolean> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------
// Admin Categories CRUD
// ------------------------------------------------------------------

export async function fetchAllCategoriesAdmin(): Promise<Category[]> {
  const path = 'categories';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }));
    return items.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCategoryAdmin(
  input: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const parsed = categorySchema.parse(input);
  const categoryId = existingId || makeSafeDocId('cat');
  const path = `categories/${categoryId}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'categories', categoryId), {
        name: parsed.name,
        slug: parsed.slug,
        description: parsed.description,
        imageUrl: parsed.imageUrl,
        sortOrder: parsed.sortOrder,
        isActive: parsed.isActive,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'categories', categoryId), {
        name: parsed.name,
        slug: parsed.slug,
        description: parsed.description,
        imageUrl: parsed.imageUrl,
        sortOrder: parsed.sortOrder,
        isActive: parsed.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return categoryId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCategoryAdmin(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Admin Products CRUD
// ------------------------------------------------------------------

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
    return items.sort((a, b) => {
      const aTime = a.createdAt?.toMillis?.() ?? 0;
      const bTime = b.createdAt?.toMillis?.() ?? 0;
      return bTime - aTime;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProductAdmin(
  input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const normalizedSalePrice =
    input.salePrice !== null && Number.isFinite(input.salePrice) && input.salePrice > 0
      ? roundMoney(input.salePrice)
      : null;

  const parsed = productSchema.parse({
    ...input,
    price: roundMoney(input.price),
    salePrice: normalizedSalePrice,
    stock: Math.floor(input.stock),
    volumeMl: Number(input.volumeMl),
    images: input.images.map((u) => u.trim()).filter(Boolean).slice(0, 6),
  });

  const productId = existingId || makeSafeDocId('prod');
  const path = `products/${productId}`;
  try {
    const payload = {
      name: parsed.name,
      sku: parsed.sku,
      categoryId: parsed.categoryId,
      categoryName: parsed.categoryName,
      description: parsed.description,
      concentration: parsed.concentration,
      volumeMl: parsed.volumeMl,
      price: parsed.price,
      salePrice: parsed.salePrice,
      stock: parsed.stock,
      images: parsed.images,
      topNotes: parsed.topNotes,
      heartNotes: parsed.heartNotes,
      baseNotes: parsed.baseNotes,
      isFeatured: parsed.isFeatured,
      isActive: parsed.isActive,
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'products', productId), payload);
    } else {
      await setDoc(doc(db, 'products', productId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return productId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateProductImagesAdmin(productId: string, images: string[]): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      images: images.map((u) => u.trim()).filter(Boolean).slice(0, 6),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Admin Orders Management
// ------------------------------------------------------------------

export async function fetchAllOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOrderItemsAdmin(orderId: string): Promise<OrderItem[]> {
  const path = `orders/${orderId}/items`;
  try {
    const q = query(collection(db, 'orders', orderId, 'items'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderAdmin(
  orderId: string,
  status: OrderStatus,
  adminNote: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      adminNote: adminNote.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrderAdmin(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const items = await fetchOrderItemsAdmin(orderId);
    const batch = writeBatch(db);
    items.forEach((item) => {
      batch.delete(doc(db, 'orders', orderId, 'items', item.id));
    });
    batch.delete(doc(db, 'orders', orderId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Admin Settings & RBAC Registry
// ------------------------------------------------------------------

export async function saveStoreSettingsAdmin(
  input: Omit<StoreSettings, 'updatedAt'>
): Promise<void> {
  const parsed = storeSettingsSchema.parse({
    ...input,
    shippingFee: roundMoney(input.shippingFee),
    freeShippingThreshold: roundMoney(input.freeShippingThreshold),
  });
  const path = 'settings/store';
  try {
    await setDoc(doc(db, 'settings', 'store'), {
      ...parsed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAdminsList(): Promise<AdminUser[]> {
  const path = 'admins';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminRecord(
  input: { uid: string; email: string; displayName: string },
  addedByUid: string
): Promise<void> {
  const parsed = adminUserSchema.parse(input);
  const path = `admins/${parsed.uid}`;
  try {
    await setDoc(doc(db, 'admins', parsed.uid), {
      uid: parsed.uid,
      email: parsed.email,
      displayName: parsed.displayName,
      addedBy: addedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminRecord(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
