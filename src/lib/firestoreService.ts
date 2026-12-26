import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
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
  type Expense,
  type ExpenseCategory,
  type InventoryLog,
  type InventoryMovementType,
  type Order,
  type OrderItem,
  type OrderStatus,
  type Product,
  type ProductCost,
  type Section,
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
  expenseSchema,
  makeOrderNumber,
  makeSafeDocId,
  productCostSchema,
  productSchema,
  sectionSchema,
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

export async function fetchActiveSections(): Promise<Section[]> {
  const path = 'sections';
  try {
    const q = query(
      collection(db, path),
      where('isActive', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Section, 'id'>) }));
    return items.sort(
      (a, b) =>
        (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
        String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ar')
    );
  } catch (error) {
    console.warn('Could not read active sections:', path, error);
    return [];
  }
}

export async function fetchActiveCategories(): Promise<Category[]> {
  const path = 'categories';
  try {
    const q = query(
      collection(db, path),
      where('isActive', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }));
    return items.sort(
      (a, b) =>
        (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
        String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ar')
    );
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
    const items = snap.docs.map((d) => {
      const data = d.data() as Partial<Product>;
      return {
        ...data,
        id: d.id,
        name: String(data.name ?? ''),
        sku: String(data.sku ?? ''),
        categoryId: String(data.categoryId ?? ''),
        categoryName: String(data.categoryName ?? ''),
        description: String(data.description ?? ''),
        concentration: data.concentration ?? 'Eau de Parfum',
        volumeMl: Number(data.volumeMl) || 0,
        price: Number(data.price) || 0,
        salePrice: typeof data.salePrice === 'number' ? data.salePrice : null,
        stock: Number.isFinite(Number(data.stock)) ? Number(data.stock) : 0,
        images: Array.isArray(data.images) ? data.images.filter((u): u is string => typeof u === 'string') : [],
        topNotes: String(data.topNotes ?? ''),
        heartNotes: String(data.heartNotes ?? ''),
        baseNotes: String(data.baseNotes ?? ''),
        isFeatured: Boolean(data.isFeatured),
        isActive: Boolean(data.isActive),
      } as Product;
    });
    return items.sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      const aTime = typeof a.createdAt?.toMillis === 'function' ? a.createdAt.toMillis() : 0;
      const bTime = typeof b.createdAt?.toMillis === 'function' ? b.createdAt.toMillis() : 0;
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

  const orderId = makeSafeDocId('ord');
  const orderNumber = makeOrderNumber();

  // Deduplicate cart entries by productId so each order item maps cleanly to /items/{productId}
  const groupedCartMap = new Map<string, CartItem>();
  for (const item of cartItems) {
    if (item.quantity < 1 || !Number.isInteger(item.quantity)) {
      throw new Error(`كمية غير صالحة للمنتج "${item.name}".`);
    }
    const existing = groupedCartMap.get(item.productId);
    if (existing) {
      groupedCartMap.set(item.productId, {
        ...existing,
        quantity: existing.quantity + item.quantity,
      });
    } else {
      groupedCartMap.set(item.productId, { ...item });
    }
  }
  const groupedItems = Array.from(groupedCartMap.values());

  try {
    const result = await runTransaction(db, async (transaction) => {
      // Phase 1: All reads first (required by Firestore transactions)
      const settingsSnap = await transaction.get(doc(db, 'settings', 'store'));
      const settings: StoreSettings = settingsSnap.exists()
        ? {
            storeName: (settingsSnap.data() as Partial<StoreSettings>).storeName ?? currentSettings.storeName,
            currency: (settingsSnap.data() as Partial<StoreSettings>).currency ?? currentSettings.currency,
            shippingFee:
              typeof (settingsSnap.data() as Partial<StoreSettings>).shippingFee === 'number'
                ? (settingsSnap.data() as Partial<StoreSettings>).shippingFee!
                : currentSettings.shippingFee,
            freeShippingThreshold:
              typeof (settingsSnap.data() as Partial<StoreSettings>).freeShippingThreshold === 'number'
                ? (settingsSnap.data() as Partial<StoreSettings>).freeShippingThreshold!
                : currentSettings.freeShippingThreshold,
            contactPhone: (settingsSnap.data() as Partial<StoreSettings>).contactPhone ?? '',
            contactEmail: (settingsSnap.data() as Partial<StoreSettings>).contactEmail ?? '',
            announcementText: (settingsSnap.data() as Partial<StoreSettings>).announcementText ?? '',
            ordersOpen:
              typeof (settingsSnap.data() as Partial<StoreSettings>).ordersOpen === 'boolean'
                ? (settingsSnap.data() as Partial<StoreSettings>).ordersOpen!
                : true,
          }
        : currentSettings;

      if (!settings.ordersOpen) {
        throw new Error('استقبال الطلبات متوقف مؤقتاً في المتجر.');
      }

      const productSnaps = await Promise.all(
        groupedItems.map((ci) => transaction.get(doc(db, 'products', ci.productId)))
      );

      // Phase 2: Authoritative validation against live server stock and prices
      const verifiedItems: Array<{
        productId: string;
        productName: string;
        imageUrl: string;
        volumeMl: number;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
        newStock: number;
      }> = [];

      for (let i = 0; i < groupedItems.length; i++) {
        const cartItem = groupedItems[i];
        const prodSnap = productSnaps[i];
        if (!prodSnap.exists()) {
          throw new Error(`المنتج "${cartItem.name}" لم يعد متوفراً.`);
        }
        const prod = prodSnap.data() as Omit<Product, 'id'>;
        if (!prod.isActive) {
          throw new Error(`المنتج "${prod.name}" غير متاح للطلب حالياً.`);
        }
        const currentStock = Math.max(0, Math.floor(prod.stock));
        if (currentStock <= 0) {
          throw new Error(`عذراً، "${prod.name}" نفد من المخزون حالياً.`);
        }
        if (cartItem.quantity > currentStock) {
          throw new Error(`الكمية المتوفرة من "${prod.name}" هي ${currentStock} فقط.`);
        }
        if (cartItem.quantity > 100) {
          throw new Error(`الحد الأقصى لطلب "${prod.name}" هو 100 قطعة في الطلب الواحد.`);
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
          newStock: currentStock - cartItem.quantity,
        });
      }

      const subtotal = roundMoney(verifiedItems.reduce((acc, item) => acc + item.lineTotal, 0));
      const shippingFee = computeShippingFee(subtotal, settings);
      const total = roundMoney(subtotal + shippingFee);
      const itemCount = verifiedItems.reduce((acc, item) => acc + item.quantity, 0);

      // Phase 3: Atomic writes (order + items keyed by productId + exact stock decrement)
      const orderRef = doc(db, 'orders', orderId);
      transaction.set(orderRef, {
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
        stockDeducted: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const item of verifiedItems) {
        const itemRef = doc(db, 'orders', orderId, 'items', item.productId);
        transaction.set(itemRef, {
          productId: item.productId,
          productName: item.productName,
          imageUrl: item.imageUrl,
          volumeMl: item.volumeMl,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
        });
        transaction.update(doc(db, 'products', item.productId), {
          stock: item.newStock,
          lastOrderId: orderId,
          updatedAt: serverTimestamp(),
        });
      }

      return { orderId, orderNumber, total, shippingFee, subtotal };
    });

    return result;
  } catch (error) {
    // Re-throw clear Arabic business validation errors without wrapping as Firestore JSON
    if (
      error instanceof Error &&
      (error.message.includes('المخزون') ||
        error.message.includes('الكمية') ||
        error.message.includes('متوقف') ||
        error.message.includes('متاح') ||
        error.message.includes('متوفراً') ||
        error.message.includes('الحد الأقصى'))
    ) {
      throw error;
    }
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
// Admin Sections CRUD
// ------------------------------------------------------------------

export async function fetchAllSectionsAdmin(): Promise<Section[]> {
  const path = 'sections';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Section, 'id'>) }));
    return items.sort(
      (a, b) =>
        (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
        String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ar')
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSectionAdmin(
  input: Omit<Section, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
  previousName?: string
): Promise<string> {
  const parsed = sectionSchema.parse(input);
  const sectionId = existingId || makeSafeDocId('sec');
  const path = `sections/${sectionId}`;
  try {
    if (existingId) {
      const batch = writeBatch(db);
      batch.update(doc(db, 'sections', sectionId), {
        name: parsed.name,
        slug: parsed.slug,
        description: parsed.description,
        imageUrl: parsed.imageUrl,
        sortOrder: parsed.sortOrder,
        isActive: parsed.isActive,
        updatedAt: serverTimestamp(),
      });

      // Keep denormalized sectionName in sync on linked categories when section is renamed
      if (previousName && previousName !== parsed.name) {
        const linkedSnap = await getDocs(
          query(collection(db, 'categories'), where('sectionId', '==', sectionId), limit(100))
        );
        linkedSnap.docs.forEach((catDoc) => {
          batch.update(catDoc.ref, {
            sectionName: parsed.name,
            updatedAt: serverTimestamp(),
          });
        });
      }

      await batch.commit();
    } else {
      await setDoc(doc(db, 'sections', sectionId), {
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
    return sectionId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSectionAdmin(sectionId: string): Promise<void> {
  const path = `sections/${sectionId}`;
  try {
    const linkedSnap = await getDocs(
      query(collection(db, 'categories'), where('sectionId', '==', sectionId), limit(100))
    );
    const batch = writeBatch(db);
    linkedSnap.docs.forEach((catDoc) => {
      batch.update(catDoc.ref, {
        sectionId: '',
        sectionName: '',
        updatedAt: serverTimestamp(),
      });
    });
    batch.delete(doc(db, 'sections', sectionId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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
    return items.sort(
      (a, b) =>
        (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
        String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ar')
    );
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
  const sectionId = parsed.sectionId ?? '';
  const sectionName = sectionId ? parsed.sectionName ?? '' : '';
  try {
    if (existingId) {
      await updateDoc(doc(db, 'categories', categoryId), {
        sectionId,
        sectionName,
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
        sectionId,
        sectionName,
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
    const items = snap.docs.map((d) => {
      const data = d.data() as Partial<Product>;
      return {
        ...data,
        id: d.id,
        name: String(data.name ?? ''),
        sku: String(data.sku ?? ''),
        categoryId: String(data.categoryId ?? ''),
        categoryName: String(data.categoryName ?? ''),
        description: String(data.description ?? ''),
        concentration: data.concentration ?? 'Eau de Parfum',
        volumeMl: Number(data.volumeMl) || 0,
        price: Number(data.price) || 0,
        salePrice: typeof data.salePrice === 'number' ? data.salePrice : null,
        stock: Number.isFinite(Number(data.stock)) ? Number(data.stock) : 0,
        images: Array.isArray(data.images) ? data.images.filter((u): u is string => typeof u === 'string') : [],
        topNotes: String(data.topNotes ?? ''),
        heartNotes: String(data.heartNotes ?? ''),
        baseNotes: String(data.baseNotes ?? ''),
        isFeatured: Boolean(data.isFeatured),
        isActive: Boolean(data.isActive),
      } as Product;
    });
    return items.sort((a, b) => {
      const aTime = typeof a.createdAt?.toMillis === 'function' ? a.createdAt.toMillis() : 0;
      const bTime = typeof b.createdAt?.toMillis === 'function' ? b.createdAt.toMillis() : 0;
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

// ------------------------------------------------------------------
// Admin Accounting: Product Costs, Expenses & Inventory Ledger
// ------------------------------------------------------------------

export async function fetchAllProductCostsAdmin(): Promise<ProductCost[]> {
  const path = 'productCosts';
  try {
    const q = query(collection(db, path), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProductCost);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProductCostAdmin(
  productId: string,
  costPrice: number,
  supplier: string
): Promise<void> {
  const parsed = productCostSchema.parse({
    productId,
    costPrice: roundMoney(costPrice),
    supplier: supplier.trim(),
  });
  const path = `productCosts/${parsed.productId}`;
  try {
    await setDoc(doc(db, 'productCosts', parsed.productId), {
      productId: parsed.productId,
      costPrice: parsed.costPrice,
      supplier: parsed.supplier,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllExpensesAdmin(): Promise<Expense[]> {
  const path = 'expenses';
  try {
    const q = query(collection(db, path), orderBy('expenseDate', 'desc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Expense, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveExpenseAdmin(
  input: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    expenseDate: string;
    notes: string;
  },
  adminUid: string,
  existingId?: string
): Promise<string> {
  const parsed = expenseSchema.parse({
    ...input,
    amount: roundMoney(input.amount),
  });
  const expenseId = existingId || makeSafeDocId('exp');
  const path = `expenses/${expenseId}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'expenses', expenseId), {
        title: parsed.title,
        category: parsed.category,
        amount: parsed.amount,
        expenseDate: parsed.expenseDate,
        notes: parsed.notes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'expenses', expenseId), {
        title: parsed.title,
        category: parsed.category,
        amount: parsed.amount,
        expenseDate: parsed.expenseDate,
        notes: parsed.notes,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return expenseId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteExpenseAdmin(expenseId: string): Promise<void> {
  const path = `expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchInventoryLogsAdmin(): Promise<InventoryLog[]> {
  const path = 'inventoryLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryLog, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function logInitialStockAdmin(
  productId: string,
  productName: string,
  stock: number,
  unitCost: number,
  adminUid: string
): Promise<void> {
  const cleanStock = Math.max(0, Math.floor(stock));
  if (cleanStock === 0) return;
  const logId = makeSafeDocId('inv');
  const path = `inventoryLogs/${logId}`;
  try {
    await setDoc(doc(db, 'inventoryLogs', logId), {
      productId,
      productName: productName.slice(0, 100),
      type: 'purchase',
      quantityDelta: cleanStock,
      previousStock: 0,
      newStock: cleanStock,
      unitCost: roundMoney(Math.max(0, unitCost)),
      referenceId: productId,
      note: 'رصيد افتتاحي عند إضافة المنتج',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adjustProductStockAtomic(params: {
  product: Product;
  newStock: number;
  type: InventoryMovementType;
  unitCost: number;
  note: string;
  adminUid: string;
  referenceId?: string;
}): Promise<void> {
  const { product, type, unitCost, note, adminUid, referenceId = '' } = params;
  const targetStock = Math.max(0, Math.min(100000, Math.floor(params.newStock)));
  const previousStock = Math.max(0, Math.floor(product.stock));
  const quantityDelta = targetStock - previousStock;
  if (quantityDelta === 0) return;

  const logId = makeSafeDocId('inv');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'products', product.id), {
      stock: targetStock,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'inventoryLogs', logId), {
      productId: product.id,
      productName: product.name.slice(0, 100),
      type,
      quantityDelta,
      previousStock,
      newStock: targetStock,
      unitCost: roundMoney(Math.max(0, unitCost)),
      referenceId: referenceId.slice(0, 128),
      note: note.trim().slice(0, 300),
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function updateOrderWithInventorySync(params: {
  order: Order;
  items: OrderItem[];
  nextStatus: OrderStatus;
  adminNote: string;
  syncInventory: boolean;
  adminUid: string;
  productCostsMap: Record<string, number>;
}): Promise<{ nextStockDeducted: boolean; stockChangedCount: number }> {
  const { order, items, nextStatus, adminNote, syncInventory, adminUid, productCostsMap } = params;
  const alreadyDeducted = Boolean(order.stockDeducted);
  const shouldBeDeducted =
    nextStatus === 'processing' || nextStatus === 'shipped' || nextStatus === 'completed';
  const shouldRestore = nextStatus === 'cancelled';

  let nextStockDeducted = alreadyDeducted;
  let stockChangedCount = 0;

  try {
    const batch = writeBatch(db);

    if (syncInventory && items.length > 0) {
      if (!alreadyDeducted && shouldBeDeducted) {
        // Deduct exact order item quantities from real product docs
        for (const item of items) {
          const prodRef = doc(db, 'products', item.productId);
          const prodSnap = await getDoc(prodRef);
          if (!prodSnap.exists()) continue;
          const prodData = prodSnap.data() as Omit<Product, 'id'>;
          const prevStock = Math.max(0, Math.floor(prodData.stock));
          const delta = -Math.min(prevStock, Math.max(1, Math.floor(item.quantity)));
          const newStock = prevStock + delta;
          const unitCost = roundMoney(Math.max(0, productCostsMap[item.productId] ?? 0));

          if (delta !== 0) {
            batch.update(prodRef, {
              stock: newStock,
              updatedAt: serverTimestamp(),
            });
            const logRef = doc(db, 'inventoryLogs', makeSafeDocId('inv'));
            batch.set(logRef, {
              productId: item.productId,
              productName: item.productName.slice(0, 100),
              type: 'sale',
              quantityDelta: delta,
              previousStock: prevStock,
              newStock,
              unitCost,
              referenceId: order.orderNumber,
              note: `خصم تلقائي للطلب ${order.orderNumber}`,
              createdBy: adminUid,
              createdAt: serverTimestamp(),
            });
            stockChangedCount += 1;
          }
        }
        nextStockDeducted = true;
      } else if (alreadyDeducted && shouldRestore) {
        // Restore quantities on order cancellation
        for (const item of items) {
          const prodRef = doc(db, 'products', item.productId);
          const prodSnap = await getDoc(prodRef);
          if (!prodSnap.exists()) continue;
          const prodData = prodSnap.data() as Omit<Product, 'id'>;
          const prevStock = Math.max(0, Math.floor(prodData.stock));
          const delta = Math.max(1, Math.floor(item.quantity));
          const newStock = Math.min(100000, prevStock + delta);
          const unitCost = roundMoney(Math.max(0, productCostsMap[item.productId] ?? 0));

          batch.update(prodRef, {
            stock: newStock,
            updatedAt: serverTimestamp(),
          });
          const logRef = doc(db, 'inventoryLogs', makeSafeDocId('inv'));
          batch.set(logRef, {
            productId: item.productId,
            productName: item.productName.slice(0, 100),
            type: 'return',
            quantityDelta: newStock - prevStock,
            previousStock: prevStock,
            newStock,
            unitCost,
            referenceId: order.orderNumber,
            note: `استعادة مخزون عند إلغاء الطلب ${order.orderNumber}`,
            createdBy: adminUid,
            createdAt: serverTimestamp(),
          });
          stockChangedCount += 1;
        }
        nextStockDeducted = false;
      }
    }

    batch.update(doc(db, 'orders', order.id), {
      status: nextStatus,
      adminNote: adminNote.trim().slice(0, 500),
      stockDeducted: nextStockDeducted,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { nextStockDeducted, stockChangedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function fetchOrderItemsMapAdmin(
  orderIds: string[]
): Promise<Record<string, OrderItem[]>> {
  const result: Record<string, OrderItem[]> = {};
  const chunkSize = 10;
  for (let i = 0; i < orderIds.length; i += chunkSize) {
    const chunk = orderIds.slice(i, i + chunkSize);
    const settled = await Promise.allSettled(
      chunk.map(async (id) => ({ id, items: await fetchOrderItemsAdmin(id) }))
    );
    settled.forEach((entry) => {
      if (entry.status === 'fulfilled') {
        result[entry.value.id] = entry.value.items;
      }
    });
  }
  return result;
}

