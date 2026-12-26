import React, { useMemo, useState } from 'react';
import { Eye, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  deleteOrderAdmin,
  fetchOrderItemsAdmin,
  updateOrderWithInventorySync,
} from '../../lib/firestoreService';
import { formatAdminError } from '../../lib/validators';
import {
  type Order,
  type OrderItem,
  type OrderStatus,
  type ProductCost,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
  PAYMENT_METHOD_LABELS,
  formatArabicDate,
  formatMoney,
} from '../../types/store';
import { ConfirmDialog } from '../ConfirmDialog';
import { SafeImage } from '../SafeImage';

interface AdminOrdersProps {
  orders: Order[];
  productCosts: ProductCost[];
  currency: string;
  onRefresh: () => Promise<void>;
}

const ALL_STATUSES: OrderStatus[] = ['new', 'processing', 'shipped', 'completed', 'cancelled'];

export function AdminOrders({ orders, productCosts, currency, onRefresh }: AdminOrdersProps) {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  const [editStatus, setEditStatus] = useState<OrderStatus>('new');
  const [editNote, setEditNote] = useState('');
  const [syncInventory, setSyncInventory] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);

  const productCostsMap = useMemo(() => {
    const map: Record<string, number> = {};
    productCosts.forEach((c) => {
      map[c.productId] = c.costPrice;
    });
    return map;
  }, [productCosts]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.customerPhone} ${o.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, searchQuery]);

  const openOrderDetail = async (order: Order) => {
    setActiveOrder(order);
    setEditStatus(order.status);
    setEditNote(order.adminNote ?? '');
    setSyncInventory(true);
    setError(null);
    setSuccess(null);
    setLoadingItems(true);
    try {
      const items = await fetchOrderItemsAdmin(order.id);
      setOrderItems(items);
    } catch (err) {
      setOrderItems([]);
      setError(formatAdminError(err, 'تعذر جلب تفاصيل المنتجات لهذا الطلب.'));
    } finally {
      setLoadingItems(false);
    }
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !user) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await updateOrderWithInventorySync({
        order: activeOrder,
        items: orderItems,
        nextStatus: editStatus,
        adminNote: editNote,
        syncInventory,
        adminUid: user.uid,
        productCostsMap,
      });
      await onRefresh();
      setActiveOrder({
        ...activeOrder,
        status: editStatus,
        adminNote: editNote.trim(),
        stockDeducted: result.nextStockDeducted,
      });

      if (result.stockChangedCount > 0) {
        const actionWord = result.nextStockDeducted ? 'خصم' : 'استعادة';
        setSuccess(
          `تم تحديث حالة الطلب بنجاح وتم ${actionWord} المخزون لـ ${result.stockChangedCount} صنف في دفتر الجرد.`
        );
      } else {
        setSuccess('تم تحديث حالة الطلب بنجاح.');
      }
    } catch (err) {
      setError(formatAdminError(err, 'تعذر تحديث الطلب. يرجى التحقق من صلاحيات المدير وقواعد الأمان.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOrder = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteOrderAdmin(deleteTarget.id);
      if (activeOrder?.id === deleteTarget.id) {
        setActiveOrder(null);
      }
      await onRefresh();
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const itemsComputedTotal = orderItems.reduce((sum, i) => sum + i.lineTotal, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#1A1917]">إدارة الطلبات</h2>
        <p className="text-xs text-[#615D55] mt-1">
          استقبل طلبات العملاء الحقيقية المحمية في Firestore وحدّث حالات التجهيز والشحن.
        </p>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`h-9 px-3.5 text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
              statusFilter === 'all'
                ? 'bg-[#121211] text-white border-[#121211]'
                : 'bg-white text-[#423F39] border-[#E4E0D8] hover:border-[#121211]'
            }`}
          >
            الكل ({orders.length})
          </button>
          {ALL_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`h-9 px-3.5 text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === st
                  ? 'bg-[#121211] text-white border-[#121211]'
                  : 'bg-white text-[#423F39] border-[#E4E0D8] hover:border-[#121211]'
              }`}
            >
              {ORDER_STATUS_LABELS[st]}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[#615D55] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="رقم الطلب، العميل، أو الجوال..."
            className="w-full h-9 pr-9 pl-3 bg-white border border-[#E4E0D8] text-sm"
          />
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-[#E4E0D8] py-16 px-6 text-center text-sm text-[#615D55]">
          {orders.length === 0
            ? 'لا توجد طلبات عملاء مسجلة حتى الآن.'
            : 'لا توجد طلبات مطابقة للتصفية الحالية.'}
        </div>
      ) : (
        <div className="bg-white border border-[#E4E0D8] overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-[#F8F7F4] text-xs text-[#615D55] border-b border-[#E4E0D8]">
              <tr>
                <th className="py-3 px-4 font-medium">رقم الطلب</th>
                <th className="py-3 px-4 font-medium">العميل</th>
                <th className="py-3 px-4 font-medium">المدينة</th>
                <th className="py-3 px-4 font-medium">التاريخ</th>
                <th className="py-3 px-4 font-medium">الحالة</th>
                <th className="py-3 px-4 font-medium">المخزون</th>
                <th className="py-3 px-4 font-medium">الإجمالي</th>
                <th className="py-3 px-4 font-medium text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E0D8]">
              {filteredOrders.map((order) => (
                <tr key={order.id} className="hover:bg-[#F8F7F4]">
                  <td className="py-3 px-4 font-mono text-xs font-medium">{order.orderNumber}</td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#1A1917]">{order.customerName}</p>
                    <p className="text-xs text-[#615D55] tabular-nums" dir="ltr">
                      {order.customerPhone}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#423F39]">{order.city}</td>
                  <td className="py-3 px-4 text-xs text-[#615D55] whitespace-nowrap tabular-nums">
                    {formatArabicDate(order.createdAt)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`inline-block text-xs font-medium px-2.5 py-0.5 ${
                        ORDER_STATUS_STYLES[order.status]
                      }`}
                    >
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    {order.stockDeducted ? (
                      <span className="text-[#15803D] font-medium">مخصوم</span>
                    ) : (
                      <span className="text-[#615D55]">غير مخصوم</span>
                    )}
                  </td>
                  <td className="py-3 px-4 tabular-nums font-semibold">
                    {formatMoney(order.total, currency)}
                  </td>
                  <td className="py-3 px-4 text-left whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openOrderDetail(order)}
                      aria-label={`عرض الطلب ${order.orderNumber}`}
                      className="p-2 text-[#423F39] hover:text-[#1A1917]"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(order)}
                      aria-label={`حذف الطلب ${order.orderNumber}`}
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

      {/* Order Detail Slide-Over */}
      {activeOrder && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveOrder(null)}
        >
          <div
            className="w-full max-w-xl bg-white h-full border-r border-[#E4E0D8] flex flex-col overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-6 border-b border-[#E4E0D8] flex items-center justify-between sticky top-0 bg-white z-10">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-semibold text-[#1A1917] font-mono">
                  {activeOrder.orderNumber}
                </h3>
                <span
                  className={`text-[11px] font-medium ${
                    activeOrder.stockDeducted ? 'text-[#15803D]' : 'text-[#615D55]'
                  }`}
                >
                  {activeOrder.stockDeducted ? 'تم خصم المخزون' : 'لم يُخصم المخزون'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="p-1.5 text-[#615D55] hover:text-[#1A1917]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 flex-1">
              {/* Customer info */}
              <div className="border-b border-[#E4E0D8] pb-5 space-y-2 text-sm">
                <h4 className="text-xs font-semibold text-[#615D55] mb-3">بيانات العميل والشحن</h4>
                <div className="flex justify-between">
                  <span className="text-[#615D55]">الاسم</span>
                  <span className="font-medium">{activeOrder.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#615D55]">الجوال</span>
                  <span className="tabular-nums font-mono" dir="ltr">
                    {activeOrder.customerPhone}
                  </span>
                </div>
                {activeOrder.customerEmail && (
                  <div className="flex justify-between">
                    <span className="text-[#615D55]">البريد الإلكتروني</span>
                    <span className="font-mono text-xs" dir="ltr">
                      {activeOrder.customerEmail}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#615D55]">العنوان</span>
                  <span className="text-left max-w-xs">
                    {activeOrder.city} — {activeOrder.address}
                    {activeOrder.postalCode ? ` (${activeOrder.postalCode})` : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#615D55]">طريقة الدفع</span>
                  <span>{PAYMENT_METHOD_LABELS[activeOrder.paymentMethod]}</span>
                </div>
                {activeOrder.notes && (
                  <div className="pt-2">
                    <span className="text-xs text-[#615D55] block mb-1">ملاحظات العميل:</span>
                    <p className="text-xs bg-[#F8F7F4] p-3 border border-[#E4E0D8]">
                      {activeOrder.notes}
                    </p>
                  </div>
                )}
              </div>

              {/* Line Items */}
              <div className="border-b border-[#E4E0D8] pb-5">
                <h4 className="text-xs font-semibold text-[#615D55] mb-3">
                  المنتجات المطلوبة ({activeOrder.itemCount})
                </h4>
                {loadingItems ? (
                  <p className="text-xs text-[#615D55]">جاري تحميل المنتجات...</p>
                ) : (
                  <div className="space-y-3">
                    {orderItems.map((item) => (
                      <div key={item.id} className="flex items-center gap-3 text-sm">
                        <div className="w-12 h-14 bg-[#F1EFEA] border border-[#E4E0D8] shrink-0 overflow-hidden">
                          <SafeImage
                            src={item.imageUrl}
                            alt={item.productName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{item.productName}</p>
                          <p className="text-xs text-[#615D55] tabular-nums">
                            {item.volumeMl} مل · {item.quantity} ×{' '}
                            {formatMoney(item.unitPrice, currency)}
                          </p>
                        </div>
                        <span className="font-semibold tabular-nums">
                          {formatMoney(item.lineTotal, currency)}
                        </span>
                      </div>
                    ))}
                    {orderItems.length > 0 &&
                      Math.abs(itemsComputedTotal - activeOrder.subtotal) > 0.01 && (
                        <div className="p-2.5 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                          تنبيه: مجموع المنتجات المعتمد ({formatMoney(itemsComputedTotal, currency)})
                          لا يطابق المجموع الفرعي المسجّل ({formatMoney(activeOrder.subtotal, currency)}).
                        </div>
                      )}
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-[#E4E0D8] space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#615D55]">
                    <span>المجموع الفرعي</span>
                    <span className="tabular-nums">
                      {formatMoney(activeOrder.subtotal, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#615D55]">
                    <span>الشحن</span>
                    <span className="tabular-nums">
                      {activeOrder.shippingFee === 0
                        ? 'مجاني'
                        : formatMoney(activeOrder.shippingFee, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-base pt-1.5">
                    <span>الإجمالي</span>
                    <span className="tabular-nums">
                      {formatMoney(activeOrder.total, currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status & Admin Note Form */}
              <form onSubmit={handleSaveOrder} className="space-y-4">
                <h4 className="text-xs font-semibold text-[#615D55]">تحديث حالة الطلب</h4>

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

                <div>
                  <label className="block text-xs text-[#423F39] mb-1.5">الحالة</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                    className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                  >
                    {ALL_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                {!activeOrder.stockDeducted &&
                  (editStatus === 'processing' ||
                    editStatus === 'shipped' ||
                    editStatus === 'completed') && (
                    <label className="flex items-start gap-2.5 p-3 bg-[#F8F7F4] border border-[#E4E0D8] text-xs text-[#1A1917] leading-relaxed cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncInventory}
                        onChange={(e) => setSyncInventory(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-[#121211] shrink-0"
                      />
                      <span>
                        خصم الكميات تلقائياً من المخزون وتسجيل الحركة في الدفتر
                        {loadingItems
                          ? ' (جاري تحميل الأصناف...)'
                          : orderItems.length === 0
                            ? ' (تنبيه: لم يتم العثور على أصناف لهذا الطلب)'
                            : ''}
                      </span>
                    </label>
                  )}

                {Boolean(activeOrder.stockDeducted) && editStatus === 'cancelled' && (
                  <label className="flex items-start gap-2.5 p-3 bg-[#F8F7F4] border border-[#E4E0D8] text-xs text-[#1A1917] leading-relaxed cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncInventory}
                      onChange={(e) => setSyncInventory(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-[#121211] shrink-0"
                    />
                    <span>
                      استعادة الكميات تلقائياً إلى المخزون وتسجيل مرتجع
                    </span>
                  </label>
                )}

                <div>
                  <label className="block text-xs text-[#423F39] mb-1.5">
                    ملاحظة إدارية داخلية (لا تظهر للعميل)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    className="w-full p-3 bg-white border border-[#E4E0D8] text-sm resize-none"
                    placeholder="رقم التتبع أو ملاحظات التوصيل..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving || loadingItems}
                  className="w-full h-10 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825] disabled:opacity-50"
                >
                  {saving ? 'جاري التحديث...' : 'حفظ التغييرات'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف الطلب"
        description={`هل أنت متأكد من حذف الطلب "${deleteTarget?.orderNumber}" وجميع تفاصيله نهائياً؟`}
        confirmLabel="حذف"
        destructive
        loading={deleting}
        onConfirm={handleDeleteOrder}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
