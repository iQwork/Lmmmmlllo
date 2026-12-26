import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft } from 'lucide-react';
import {
  type Category,
  type Order,
  type OrderStatus,
  type Product,
  ORDER_STATUS_LABELS,
  formatMoney,
} from '../../types/store';

interface AdminOverviewProps {
  products: Product[];
  categories: Category[];
  orders: Order[];
  currency: string;
  onNavigateTab: (tab: 'products' | 'categories' | 'orders') => void;
}

const STATUS_CHART_COLORS: Record<OrderStatus, string> = {
  new: '#9A7B3E',
  processing: '#2563EB',
  shipped: '#7C3AED',
  completed: '#15803D',
  cancelled: '#B91C1C',
};

export function AdminOverview({
  products,
  categories,
  orders,
  currency,
  onNavigateTab,
}: AdminOverviewProps) {
  const stats = useMemo(() => {
    const activeProducts = products.filter((p) => p.isActive).length;
    const discountedProducts = products.filter(
      (p) => p.salePrice !== null && p.salePrice > 0 && p.salePrice < p.price
    ).length;
    const lowStockProducts = products.filter((p) => p.stock <= 5).length;

    const newOrders = orders.filter((o) => o.status === 'new').length;
    const activeRevenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.total, 0);
    const completedRevenue = orders
      .filter((o) => o.status === 'completed')
      .reduce((sum, o) => sum + o.total, 0);

    return {
      activeProducts,
      discountedProducts,
      lowStockProducts,
      newOrders,
      activeRevenue,
      completedRevenue,
    };
  }, [products, orders]);

  const statusData = useMemo(() => {
    const statuses: OrderStatus[] = ['new', 'processing', 'shipped', 'completed', 'cancelled'];
    return statuses.map((status) => ({
      status,
      label: ORDER_STATUS_LABELS[status],
      count: orders.filter((o) => o.status === status).length,
      color: STATUS_CHART_COLORS[status],
    }));
  }, [orders]);

  const categoryProductsData = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      map.set(p.categoryName || 'غير مصنف', (map.get(p.categoryName || 'غير مصنف') ?? 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .slice(0, 6);
  }, [products]);

  const lowStockList = useMemo(
    () => products.filter((p) => p.stock <= 5).slice(0, 5),
    [products]
  );

  const recentOrders = useMemo(() => orders.slice(0, 5), [orders]);

  return (
    <div className="space-y-8">
      {/* KPI Strip — real Firestore aggregates */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E4E0D8] bg-white divide-x divide-x-reverse divide-y lg:divide-y-0 divide-[#E4E0D8]">
        <div className="p-5 sm:p-6">
          <p className="text-xs text-[#615D55] mb-2">إجمالي المبيعات (غير الملغاة)</p>
          <p className="text-2xl font-semibold text-[#1A1917] tabular-nums">
            {formatMoney(stats.activeRevenue, currency)}
          </p>
          <p className="text-xs text-[#615D55] mt-2 tabular-nums">
            المكتملة: {formatMoney(stats.completedRevenue, currency)}
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs text-[#615D55] mb-2">إجمالي الطلبات</p>
          <p className="text-2xl font-semibold text-[#1A1917] tabular-nums">{orders.length}</p>
          <p className="text-xs text-[#7D632F] mt-2 tabular-nums">
            طلبات جديدة قيد المراجعة: {stats.newOrders}
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs text-[#615D55] mb-2">المنتجات المسجلة</p>
          <p className="text-2xl font-semibold text-[#1A1917] tabular-nums">{products.length}</p>
          <p className="text-xs text-[#615D55] mt-2 tabular-nums">
            {stats.activeProducts} معروض · {stats.discountedProducts} مخفض
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs text-[#615D55] mb-2">التصنيفات والمخزون</p>
          <p className="text-2xl font-semibold text-[#1A1917] tabular-nums">{categories.length}</p>
          <p
            className={`text-xs mt-2 tabular-nums ${
              stats.lowStockProducts > 0 ? 'text-[#B91C1C]' : 'text-[#615D55]'
            }`}
          >
            منتجات منخفضة المخزون (≤5): {stats.lowStockProducts}
          </p>
        </div>
      </div>

      {/* Real Data Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E4E0D8] p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-base font-semibold text-[#1A1917]">توزيع الطلبات حسب الحالة</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="text-xs text-[#7D632F] hover:text-[#1A1917] inline-flex items-center gap-1"
            >
              <span>إدارة الطلبات</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          {orders.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-[#615D55] bg-[#F8F7F4] border border-dashed border-[#E4E0D8]">
              لا توجد طلبات مسجلة حتى الآن.
            </div>
          ) : (
            <div className="h-56 w-full min-w-0" dir="ltr">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                <BarChart data={statusData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E0D8" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#615D55', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#615D55', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#F1EFEA' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E4E0D8',
                      borderRadius: 0,
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="عدد الطلبات" radius={[2, 2, 0, 0]} maxBarSize={42}>
                    {statusData.map((entry) => (
                      <Cell key={entry.status} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E4E0D8] p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-base font-semibold text-[#1A1917]">توزيع المنتجات حسب التصنيف</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('categories')}
              className="text-xs text-[#7D632F] hover:text-[#1A1917] inline-flex items-center gap-1"
            >
              <span>إدارة التصنيفات</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          {products.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-[#615D55] bg-[#F8F7F4] border border-dashed border-[#E4E0D8]">
              لا توجد منتجات مسجلة حتى الآن.
            </div>
          ) : (
            <div className="h-56 w-full min-w-0" dir="ltr">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                <BarChart data={categoryProductsData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E0D8" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#615D55', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#615D55', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#F1EFEA' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E4E0D8',
                      borderRadius: 0,
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="عدد العطور" fill="#121211" radius={[2, 2, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Tables Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E4E0D8]">
          <div className="px-6 py-4 border-b border-[#E4E0D8] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#1A1917]">أحدث الطلبات</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="text-xs text-[#615D55] hover:text-[#1A1917]"
            >
              عرض الكل
            </button>
          </div>
          {recentOrders.length === 0 ? (
            <p className="p-6 text-sm text-[#615D55]">ستظهر طلبات العملاء هنا فور وصولها.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-[#F8F7F4] text-xs text-[#615D55]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">رقم الطلب</th>
                    <th className="py-2.5 px-4 font-medium">العميل</th>
                    <th className="py-2.5 px-4 font-medium">الحالة</th>
                    <th className="py-2.5 px-4 font-medium text-left">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E0D8]">
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#F8F7F4]">
                      <td className="py-3 px-4 font-mono text-xs">{order.orderNumber}</td>
                      <td className="py-3 px-4 truncate max-w-[140px]">{order.customerName}</td>
                      <td className="py-3 px-4 text-xs">{ORDER_STATUS_LABELS[order.status]}</td>
                      <td className="py-3 px-4 text-left tabular-nums font-medium">
                        {formatMoney(order.total, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E4E0D8]">
          <div className="px-6 py-4 border-b border-[#E4E0D8] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#1A1917]">تنبيهات المخزون</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('products')}
              className="text-xs text-[#615D55] hover:text-[#1A1917]"
            >
              إدارة المنتجات
            </button>
          </div>
          {lowStockList.length === 0 ? (
            <p className="p-6 text-sm text-[#615D55]">
              {products.length === 0
                ? 'أضف أول منتج لمراقبة المخزون تلقائياً.'
                : 'جميع المنتجات متوفرة بمخزون جيد.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-[#F8F7F4] text-xs text-[#615D55]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">العطر</th>
                    <th className="py-2.5 px-4 font-medium">التصنيف</th>
                    <th className="py-2.5 px-4 font-medium text-left">المتبقي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E0D8]">
                  {lowStockList.map((prod) => (
                    <tr key={prod.id} className="hover:bg-[#F8F7F4]">
                      <td className="py-3 px-4 font-medium truncate max-w-[180px]">{prod.name}</td>
                      <td className="py-3 px-4 text-xs text-[#615D55]">{prod.categoryName}</td>
                      <td
                        className={`py-3 px-4 text-left tabular-nums font-semibold ${
                          prod.stock === 0 ? 'text-[#B91C1C]' : 'text-[#7D632F]'
                        }`}
                      >
                        {prod.stock === 0 ? 'نفد' : prod.stock}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
