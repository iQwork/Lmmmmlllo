import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownUp,
  Download,
  Pencil,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { downloadCsv } from '../../lib/csvExport';
import {
  adjustProductStockAtomic,
  deleteExpenseAdmin,
  fetchAllExpensesAdmin,
  fetchInventoryLogsAdmin,
  fetchOrderItemsMapAdmin,
  saveExpenseAdmin,
  saveProductCostAdmin,
} from '../../lib/firestoreService';
import { formatAdminError, todayIsoDate } from '../../lib/validators';
import {
  type Expense,
  type ExpenseCategory,
  type InventoryLog,
  type InventoryMovementType,
  type Order,
  type OrderItem,
  type Product,
  type ProductCost,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  INVENTORY_MOVEMENT_LABELS,
  INVENTORY_MOVEMENT_STYLES,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  formatArabicDate,
  formatMoney,
  getEffectivePrice,
  roundMoney,
} from '../../types/store';
import { ConfirmDialog } from '../ConfirmDialog';

interface AdminAccountingProps {
  products: Product[];
  orders: Order[];
  productCosts: ProductCost[];
  currency: string;
  storeName: string;
  onRefreshCore: () => Promise<void>;
}

type AccountingSubTab = 'report' | 'expenses' | 'inventory';
type DatePreset = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom';

function getOrderIsoDate(order: Order): string {
  const d =
    order.createdAt && typeof order.createdAt.toDate === 'function'
      ? order.createdAt.toDate()
      : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getPresetRange(preset: DatePreset): { from: string; to: string } {
  const today = new Date();
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  const to = fmt(today);

  if (preset === 'today') return { from: to, to };
  if (preset === 'week') {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    return { from: fmt(start), to };
  }
  if (preset === 'month') {
    return { from: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`, to };
  }
  if (preset === 'year') {
    return { from: `${today.getFullYear()}-01-01`, to };
  }
  return { from: '', to: '' };
}

export function AdminAccounting({
  products,
  orders,
  productCosts,
  currency,
  storeName,
  onRefreshCore,
}: AdminAccountingProps) {
  const { user } = useAuth();
  const [subTab, setSubTab] = useState<AccountingSubTab>('report');

  // Period filter
  const [datePreset, setDatePreset] = useState<DatePreset>('month');
  const [dateFrom, setDateFrom] = useState<string>(() => getPresetRange('month').from);
  const [dateTo, setDateTo] = useState<string>(() => getPresetRange('month').to);

  // Loaded accounting collections
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderItem[]>>({});
  const [loadingAcc, setLoadingAcc] = useState(false);
  const [accError, setAccError] = useState<string | null>(null);

  // Expense modal state
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExp, setEditingExp] = useState<Expense | null>(null);
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState<ExpenseCategory>('marketing');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(todayIsoDate());
  const [expNotes, setExpNotes] = useState('');
  const [savingExp, setSavingExp] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);
  const [deleteExpTarget, setDeleteExpTarget] = useState<Expense | null>(null);
  const [deletingExp, setDeletingExp] = useState(false);

  // Cost / Stock adjustment modal state
  const [costModalProduct, setCostModalProduct] = useState<Product | null>(null);
  const [costInput, setCostInput] = useState('');
  const [supplierInput, setSupplierInput] = useState('');
  const [savingCost, setSavingCost] = useState(false);

  const [stockModalProduct, setStockModalProduct] = useState<Product | null>(null);
  const [stockMode, setStockMode] = useState<InventoryMovementType>('purchase');
  const [stockQtyInput, setStockQtyInput] = useState('');
  const [stockUnitCostInput, setStockUnitCostInput] = useState('');
  const [stockNote, setStockNote] = useState('');
  const [savingStock, setSavingStock] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);

  const loadAccountingData = useCallback(async () => {
    setLoadingAcc(true);
    setAccError(null);
    try {
      const [expRes, logRes, itemsRes] = await Promise.allSettled([
        fetchAllExpensesAdmin(),
        fetchInventoryLogsAdmin(),
        fetchOrderItemsMapAdmin(orders.map((o) => o.id)),
      ]);
      if (expRes.status === 'fulfilled') setExpenses(expRes.value);
      if (logRes.status === 'fulfilled') setInventoryLogs(logRes.value);
      if (itemsRes.status === 'fulfilled') setOrderItemsMap(itemsRes.value);

      const firstErr = [expRes, logRes].find((r) => r.status === 'rejected');
      if (firstErr && firstErr.status === 'rejected') {
        setAccError(
          formatAdminError(firstErr.reason, 'تعذر تحميل بعض السجلات المحاسبية.')
        );
      }
    } finally {
      setLoadingAcc(false);
    }
  }, [orders]);

  useEffect(() => {
    void loadAccountingData();
  }, [loadAccountingData]);

  const costMap = useMemo(() => {
    const map: Record<string, ProductCost> = {};
    productCosts.forEach((c) => {
      map[c.productId] = c;
    });
    return map;
  }, [productCosts]);

  const handlePresetChange = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset !== 'custom') {
      const range = getPresetRange(preset);
      setDateFrom(range.from);
      setDateTo(range.to);
    }
  };

  // Filtered Orders & Expenses inside selected period
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const iso = getOrderIsoDate(order);
      if (!iso) return datePreset === 'all';
      if (dateFrom && iso < dateFrom) return false;
      if (dateTo && iso > dateTo) return false;
      return true;
    });
  }, [orders, dateFrom, dateTo, datePreset]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const expIso = typeof exp.expenseDate === 'string' ? exp.expenseDate : '';
      if (dateFrom && expIso < dateFrom) return false;
      if (dateTo && expIso > dateTo) return false;
      return true;
    });
  }, [expenses, dateFrom, dateTo]);

  // Master Financial Calculations (100% real Firestore math)
  const finance = useMemo(() => {
    const activeOrders = filteredOrders.filter((o) => o.status !== 'cancelled');
    const cancelledOrders = filteredOrders.filter((o) => o.status === 'cancelled');
    const completedOrders = filteredOrders.filter((o) => o.status === 'completed');

    const grossSalesWithShipping = roundMoney(
      activeOrders.reduce((sum, o) => sum + o.total, 0)
    );
    const productSales = roundMoney(
      activeOrders.reduce((sum, o) => sum + o.subtotal, 0)
    );
    const shippingRevenue = roundMoney(
      activeOrders.reduce((sum, o) => sum + o.shippingFee, 0)
    );
    const completedRevenue = roundMoney(
      completedOrders.reduce((sum, o) => sum + o.total, 0)
    );
    const cancelledValue = roundMoney(
      cancelledOrders.reduce((sum, o) => sum + o.total, 0)
    );
    const totalUnitsSold = activeOrders.reduce((sum, o) => sum + o.itemCount, 0);
    const averageOrderValue =
      activeOrders.length > 0 ? roundMoney(grossSalesWithShipping / activeOrders.length) : 0;

    // Real COGS & per-product sales/profit breakdown
    let cogs = 0;
    let missingCostItems = 0;
    const productPerfMap: Record<
      string,
      { productId: string; name: string; qty: number; revenue: number; cost: number }
    > = {};

    const orderCogsMap: Record<string, number> = {};

    activeOrders.forEach((order) => {
      const items = orderItemsMap[order.id] ?? [];
      let orderCost = 0;
      items.forEach((item) => {
        const unitCost = costMap[item.productId]?.costPrice ?? 0;
        if (unitCost === 0) missingCostItems += 1;
        const itemCost = roundMoney(unitCost * item.quantity);
        orderCost += itemCost;
        cogs += itemCost;

        if (!productPerfMap[item.productId]) {
          productPerfMap[item.productId] = {
            productId: item.productId,
            name: item.productName,
            qty: 0,
            revenue: 0,
            cost: 0,
          };
        }
        productPerfMap[item.productId].qty += item.quantity;
        productPerfMap[item.productId].revenue = roundMoney(
          productPerfMap[item.productId].revenue + item.lineTotal
        );
        productPerfMap[item.productId].cost = roundMoney(
          productPerfMap[item.productId].cost + itemCost
        );
      });
      orderCogsMap[order.id] = roundMoney(orderCost);
    });

    cogs = roundMoney(cogs);
    const grossProfit = roundMoney(productSales - cogs);
    const grossMarginPct =
      productSales > 0 ? roundMoney((grossProfit / productSales) * 100) : 0;

    const totalExpenses = roundMoney(
      filteredExpenses.reduce((sum, e) => sum + e.amount, 0)
    );
    const netProfit = roundMoney(grossProfit - totalExpenses);
    const netMarginPct =
      productSales > 0 ? roundMoney((netProfit / productSales) * 100) : 0;

    // Payment method breakdown
    const codOrders = activeOrders.filter((o) => o.paymentMethod === 'cod');
    const bankOrders = activeOrders.filter((o) => o.paymentMethod === 'bank_transfer');
    const codTotal = roundMoney(codOrders.reduce((s, o) => s + o.total, 0));
    const bankTotal = roundMoney(bankOrders.reduce((s, o) => s + o.total, 0));

    // Current Inventory Valuation
    const totalStockUnits = products.reduce((s, p) => s + p.stock, 0);
    const inventoryCostValue = roundMoney(
      products.reduce((s, p) => s + p.stock * (costMap[p.id]?.costPrice ?? 0), 0)
    );
    const inventoryRetailValue = roundMoney(
      products.reduce((s, p) => s + p.stock * getEffectivePrice(p), 0)
    );
    const inventoryPotentialProfit = roundMoney(inventoryRetailValue - inventoryCostValue);

    const topProducts = Object.values(productPerfMap)
      .map((entry) => {
        const profit = roundMoney(entry.revenue - entry.cost);
        const margin = entry.revenue > 0 ? roundMoney((profit / entry.revenue) * 100) : 0;
        return { ...entry, profit, margin };
      })
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    // Daily trend chart (sales vs expenses vs profit)
    const dailyMap = new Map<string, { date: string; sales: number; expenses: number; cost: number }>();
    activeOrders.forEach((order) => {
      const iso = getOrderIsoDate(order);
      if (!iso) return;
      const cur = dailyMap.get(iso) ?? { date: iso, sales: 0, expenses: 0, cost: 0 };
      cur.sales = roundMoney(cur.sales + order.subtotal);
      cur.cost = roundMoney(cur.cost + (orderCogsMap[order.id] ?? 0));
      dailyMap.set(iso, cur);
    });
    filteredExpenses.forEach((exp) => {
      const expIso = typeof exp.expenseDate === 'string' ? exp.expenseDate : '';
      if (!expIso) return;
      const cur = dailyMap.get(expIso) ?? {
        date: expIso,
        sales: 0,
        expenses: 0,
        cost: 0,
      };
      cur.expenses = roundMoney(cur.expenses + (Number(exp.amount) || 0));
      dailyMap.set(expIso, cur);
    });
    const dailySeries = Array.from(dailyMap.values())
      .sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')))
      .slice(-14)
      .map((d) => ({
        date: typeof d.date === 'string' && d.date.length >= 10 ? d.date.slice(5) : String(d.date ?? ''),
        المبيعات: roundMoney(d.sales),
        المصاريف: roundMoney(d.expenses),
        'صافي الربح': roundMoney(d.sales - d.cost - d.expenses),
      }));

    return {
      activeOrders,
      cancelledOrders,
      completedOrders,
      grossSalesWithShipping,
      productSales,
      shippingRevenue,
      completedRevenue,
      cancelledValue,
      totalUnitsSold,
      averageOrderValue,
      cogs,
      missingCostItems,
      grossProfit,
      grossMarginPct,
      totalExpenses,
      netProfit,
      netMarginPct,
      codCount: codOrders.length,
      codTotal,
      bankCount: bankOrders.length,
      bankTotal,
      totalStockUnits,
      inventoryCostValue,
      inventoryRetailValue,
      inventoryPotentialProfit,
      topProducts,
      orderCogsMap,
      dailySeries,
    };
  }, [filteredOrders, filteredExpenses, orderItemsMap, costMap, products]);

  // Expense Handlers
  const openCreateExpense = () => {
    setEditingExp(null);
    setExpTitle('');
    setExpCat('marketing');
    setExpAmount('');
    setExpDate(todayIsoDate());
    setExpNotes('');
    setExpError(null);
    setExpModalOpen(true);
  };

  const openEditExpense = (exp: Expense) => {
    setEditingExp(exp);
    setExpTitle(exp.title);
    setExpCat(exp.category);
    setExpAmount(String(exp.amount));
    setExpDate(exp.expenseDate);
    setExpNotes(exp.notes);
    setExpError(null);
    setExpModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setExpError(null);
    const amountNum = Number(expAmount);
    if (!expTitle.trim()) {
      setExpError('يرجى كتابة عنوان المصروف.');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setExpError('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    setSavingExp(true);
    try {
      await saveExpenseAdmin(
        {
          title: expTitle.trim(),
          category: expCat,
          amount: amountNum,
          expenseDate: expDate,
          notes: expNotes.trim(),
        },
        user.uid,
        editingExp?.id
      );
      await loadAccountingData();
      setExpModalOpen(false);
    } catch (err) {
      setExpError(formatAdminError(err, 'تعذر حفظ المصروف.'));
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async () => {
    if (!deleteExpTarget) return;
    setDeletingExp(true);
    try {
      await deleteExpenseAdmin(deleteExpTarget.id);
      await loadAccountingData();
      setDeleteExpTarget(null);
    } finally {
      setDeletingExp(false);
    }
  };

  // Cost Modal Handlers
  const openCostModal = (prod: Product) => {
    setCostModalProduct(prod);
    const existing = costMap[prod.id];
    setCostInput(existing ? String(existing.costPrice) : '0');
    setSupplierInput(existing?.supplier ?? '');
  };

  const handleSaveCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!costModalProduct) return;
    setSavingCost(true);
    try {
      await saveProductCostAdmin(
        costModalProduct.id,
        Math.max(0, Number(costInput) || 0),
        supplierInput
      );
      await onRefreshCore();
      setCostModalProduct(null);
    } catch (err) {
      setAccError(formatAdminError(err, 'تعذر حفظ سعر التكلفة.'));
    } finally {
      setSavingCost(false);
    }
  };

  // Stock Adjustment Modal Handlers
  const openStockModal = (prod: Product) => {
    setStockModalProduct(prod);
    setStockMode('purchase');
    setStockQtyInput('');
    setStockUnitCostInput(String(costMap[prod.id]?.costPrice ?? 0));
    setStockNote('');
    setStockError(null);
  };

  const handleSaveStockAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModalProduct || !user) return;
    setStockError(null);
    const qty = Math.floor(Number(stockQtyInput));
    if (stockQtyInput.trim() === '' || !Number.isFinite(qty) || qty < 0) {
      setStockError('يرجى إدخال كمية صحيحة.');
      return;
    }

    let nextStock = stockModalProduct.stock;
    if (stockMode === 'purchase') {
      if (qty === 0) {
        setStockError('أدخل كمية التوريد (أكبر من صفر).');
        return;
      }
      nextStock = stockModalProduct.stock + qty;
    } else if (stockMode === 'return') {
      if (qty === 0) {
        setStockError('أدخل كمية المرتجع (أكبر من صفر).');
        return;
      }
      nextStock = stockModalProduct.stock + qty;
    } else {
      // adjustment: sets the exact counted physical stock
      nextStock = qty;
    }

    if (nextStock === stockModalProduct.stock) {
      setStockError('لم يتغير رصيد المخزون عن الكمية الحالية.');
      return;
    }

    setSavingStock(true);
    try {
      await adjustProductStockAtomic({
        product: stockModalProduct,
        newStock: nextStock,
        type: stockMode,
        unitCost: Math.max(0, Number(stockUnitCostInput) || 0),
        note: stockNote || INVENTORY_MOVEMENT_LABELS[stockMode],
        adminUid: user.uid,
      });
      await Promise.all([onRefreshCore(), loadAccountingData()]);
      setStockModalProduct(null);
    } catch (err) {
      setStockError(formatAdminError(err, 'تعذر تحديث المخزون.'));
    } finally {
      setSavingStock(false);
    }
  };

  // CSV Exports (UTF-8 BOM for Arabic Excel support)
  const exportFinancialReportCsv = () => {
    downloadCsv(
      `تقرير-المبيعات-${dateFrom || 'الكل'}-${dateTo || 'اليوم'}.csv`,
      [
        'رقم الطلب',
        'التاريخ',
        'العميل',
        'الحالة',
        'طريقة الدفع',
        'مخصوم من المخزون',
        'المجموع الفرعي',
        'الشحن',
        'الإجمالي',
        'تكلفة البضاعة',
        'الربح الإجمالي',
      ],
      filteredOrders.map((order) => {
        const orderCost = finance.orderCogsMap[order.id] ?? 0;
        const profit = order.status === 'cancelled' ? 0 : roundMoney(order.subtotal - orderCost);
        return [
          order.orderNumber,
          getOrderIsoDate(order),
          order.customerName,
          ORDER_STATUS_LABELS[order.status],
          PAYMENT_METHOD_LABELS[order.paymentMethod],
          order.stockDeducted ? 'نعم' : 'لا',
          order.subtotal,
          order.shippingFee,
          order.total,
          order.status === 'cancelled' ? 0 : orderCost,
          profit,
        ];
      })
    );
  };

  const exportExpensesCsv = () => {
    downloadCsv(
      `سجل-المصاريف-${dateFrom || 'الكل'}-${dateTo || 'اليوم'}.csv`,
      ['التاريخ', 'العنوان', 'الفئة', 'المبلغ', 'ملاحظات'],
      filteredExpenses.map((e) => [
        e.expenseDate,
        e.title,
        EXPENSE_CATEGORY_LABELS[e.category],
        e.amount,
        e.notes,
      ])
    );
  };

  const exportInventoryCsv = () => {
    downloadCsv(
      `جرد-المخزون-${todayIsoDate()}.csv`,
      [
        'اسم العطر',
        'التصنيف',
        'SKU',
        'الكمية المتوفرة',
        'سعر التكلفة',
        'سعر البيع',
        'ربح القطعة',
        'قيمة المخزون بالتكلفة',
        'قيمة المخزون بالبيع',
        'المورد',
      ],
      products.map((p) => {
        const cost = costMap[p.id]?.costPrice ?? 0;
        const sell = getEffectivePrice(p);
        return [
          p.name,
          p.categoryName,
          p.sku,
          p.stock,
          cost,
          sell,
          roundMoney(sell - cost),
          roundMoney(p.stock * cost),
          roundMoney(p.stock * sell),
          costMap[p.id]?.supplier ?? '',
        ];
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Print Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:mb-4">
        <div>
          <h2 className="text-xl font-semibold text-[#1A1917]">
            المحاسبة والمبيعات والمخزون
            <span className="hidden print:inline"> — {storeName}</span>
          </h2>
          <p className="text-xs text-[#615D55] mt-1">
            حساب دقيق للإيرادات، تكلفة البضاعة المباعة، المصاريف، صافي الأرباح، وقيمة المخزون الفعلي.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {subTab === 'report' && (
            <>
              <button
                type="button"
                onClick={exportFinancialReportCsv}
                className="h-9 px-3.5 bg-white border border-[#E4E0D8] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#F1EFEA]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير Excel</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3.5 bg-[#121211] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#2A2825]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة التقرير</span>
              </button>
            </>
          )}
          {subTab === 'expenses' && (
            <>
              <button
                type="button"
                onClick={exportExpensesCsv}
                className="h-9 px-3.5 bg-white border border-[#E4E0D8] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#F1EFEA]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير CSV</span>
              </button>
              <button
                type="button"
                onClick={openCreateExpense}
                className="h-9 px-4 bg-[#121211] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#2A2825]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة مصروف</span>
              </button>
            </>
          )}
          {subTab === 'inventory' && (
            <button
              type="button"
              onClick={exportInventoryCsv}
              className="h-9 px-3.5 bg-white border border-[#E4E0D8] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#F1EFEA]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير الجرد Excel</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E0D8] pb-3 print:hidden">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'report' as const, label: 'التقرير المالي والمبيعات' },
            { id: 'expenses' as const, label: 'المصاريف التشغيلية' },
            { id: 'inventory' as const, label: 'الجرد وحركة المخزون' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`h-9 px-4 text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap shrink-0 ${
                subTab === item.id
                  ? 'bg-[#121211] text-white border-[#121211]'
                  : 'bg-white text-[#423F39] border-[#E4E0D8] hover:border-[#121211]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Date range filter */}
        {subTab !== 'inventory' && (
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['today', 'اليوم'],
                ['week', '7 أيام'],
                ['month', 'هذا الشهر'],
                ['year', 'السنة'],
                ['all', 'الكل'],
              ] as Array<[DatePreset, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => handlePresetChange(id)}
                className={`h-8 px-2.5 text-xs border transition-colors ${
                  datePreset === id
                    ? 'border-[#121211] bg-[#F1EFEA] font-semibold text-[#1A1917]'
                    : 'border-[#E4E0D8] bg-white text-[#615D55] hover:text-[#1A1917]'
                }`}
              >
                {label}
              </button>
            ))}
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDatePreset('custom');
                setDateFrom(e.target.value);
              }}
              className="h-8 px-2 bg-white border border-[#E4E0D8] text-xs font-mono"
              aria-label="من تاريخ"
            />
            <span className="text-xs text-[#615D55]">إلى</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDatePreset('custom');
                setDateTo(e.target.value);
              }}
              className="h-8 px-2 bg-white border border-[#E4E0D8] text-xs font-mono"
              aria-label="إلى تاريخ"
            />
          </div>
        )}
      </div>

      {accError && (
        <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {accError}
        </div>
      )}

      {loadingAcc && (
        <p className="text-xs text-[#615D55]">جاري تحديث الحسابات وتكاليف الطلبات...</p>
      )}

      {/* ---------------- SUB-TAB 1: FINANCIAL REPORT ---------------- */}
      {subTab === 'report' && (
        <div className="space-y-6">
          {/* Primary P&L Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E0D8] divide-x divide-x-reverse divide-y divide-[#E4E0D8]">
            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1.5">إجمالي المبيعات (شامل الشحن)</p>
              <p className="text-xl sm:text-2xl font-semibold text-[#1A1917] tabular-nums">
                {formatMoney(finance.grossSalesWithShipping, currency)}
              </p>
              <p className="text-[11px] text-[#615D55] mt-1.5 tabular-nums">
                {finance.activeOrders.length} طلب · {finance.totalUnitsSold} قطعة مباعة
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1.5">صافي مبيعات العطور (بدون الشحن)</p>
              <p className="text-xl sm:text-2xl font-semibold text-[#1A1917] tabular-nums">
                {formatMoney(finance.productSales, currency)}
              </p>
              <p className="text-[11px] text-[#615D55] mt-1.5 tabular-nums">
                رسوم الشحن المحصّلة: {formatMoney(finance.shippingRevenue, currency)}
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1.5">تكلفة البضاعة المباعة (COGS)</p>
              <p className="text-xl sm:text-2xl font-semibold text-[#1A1917] tabular-nums">
                {formatMoney(finance.cogs, currency)}
              </p>
              <p className="text-[11px] text-[#615D55] mt-1.5 tabular-nums">
                الربح الإجمالي: {formatMoney(finance.grossProfit, currency)} ({finance.grossMarginPct}%)
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1.5">صافي الربح النهائي</p>
              <p
                className={`text-xl sm:text-2xl font-semibold tabular-nums ${
                  finance.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {formatMoney(finance.netProfit, currency)}
              </p>
              <p className="text-[11px] text-[#615D55] mt-1.5 tabular-nums">
                المصاريف: {formatMoney(finance.totalExpenses, currency)} · الهامش: {finance.netMarginPct}%
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1.5">قيمة المخزون بسعر التكلفة</p>
              <p className="text-lg font-semibold text-[#1A1917] tabular-nums">
                {formatMoney(finance.inventoryCostValue, currency)}
              </p>
              <p className="text-[11px] text-[#615D55] mt-1.5 tabular-nums">
                إجمالي القطع المتوفرة: {finance.totalStockUnits}
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1.5">قيمة المخزون بسعر البيع</p>
              <p className="text-lg font-semibold text-[#1A1917] tabular-nums">
                {formatMoney(finance.inventoryRetailValue, currency)}
              </p>
              <p className="text-[11px] text-[#7D632F] mt-1.5 tabular-nums">
                ربح متوقع: {formatMoney(finance.inventoryPotentialProfit, currency)}
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1.5">متوسط قيمة الطلب (AOV)</p>
              <p className="text-lg font-semibold text-[#1A1917] tabular-nums">
                {formatMoney(finance.averageOrderValue, currency)}
              </p>
              <p className="text-[11px] text-[#615D55] mt-1.5 tabular-nums">
                الطلبات المكتملة: {finance.completedOrders.length} ({formatMoney(finance.completedRevenue, currency)})
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1.5">طرق الدفع والإلغاءات</p>
              <p className="text-xs text-[#1A1917] tabular-nums leading-6">
                عند الاستلام: <strong>{formatMoney(finance.codTotal, currency)}</strong> ({finance.codCount})
                <br />
                تحويل بنكي: <strong>{formatMoney(finance.bankTotal, currency)}</strong> ({finance.bankCount})
              </p>
              <p className="text-[11px] text-[#B91C1C] mt-1 tabular-nums">
                ملغاة: {finance.cancelledOrders.length} ({formatMoney(finance.cancelledValue, currency)})
              </p>
            </div>
          </div>

          {finance.missingCostItems > 0 && (
            <div className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
              ملاحظة محاسبية: هناك {finance.missingCostItems} بند في الطلبات لا يزال بدون سعر تكلفة مسجل.
              للحصول على صافي ربح دقيق 100%، أدخل سعر التكلفة لكل عطر من تبويب{' '}
              <button
                type="button"
                onClick={() => setSubTab('inventory')}
                className="underline font-semibold"
              >
                الجرد وحركة المخزون
              </button>
              .
            </div>
          )}

          {/* Chart */}
          <div className="bg-white border border-[#E4E0D8] p-6">
            <h3 className="text-sm font-semibold text-[#1A1917] mb-5">
              حركة المبيعات والمصاريف وصافي الربح اليومية (آخر 14 يوماً نشطة)
            </h3>
            {finance.dailySeries.length === 0 ? (
              <div className="h-56 flex items-center justify-center bg-[#F8F7F4] border border-dashed border-[#E4E0D8] text-sm text-[#615D55]">
                لا توجد مبيعات أو مصاريف ضمن الفترة المحددة.
              </div>
            ) : (
              <div className="h-64 w-full min-w-0" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
                  <BarChart data={finance.dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E0D8" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: '#615D55', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#615D55', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E4E0D8',
                        borderRadius: 0,
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="المبيعات" fill="#121211" maxBarSize={28} />
                    <Bar dataKey="المصاريف" fill="#B91C1C" maxBarSize={28} />
                    <Bar dataKey="صافي الربح" fill="#15803D" maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Top Products Profitability */}
          <div className="bg-white border border-[#E4E0D8]">
            <div className="px-6 py-4 border-b border-[#E4E0D8]">
              <h3 className="text-sm font-semibold text-[#1A1917]">أعلى العطور مبيعاً وربحية</h3>
            </div>
            {finance.topProducts.length === 0 ? (
              <p className="p-6 text-sm text-[#615D55]">لا توجد مبيعات مسجلة في هذه الفترة.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-[#F8F7F4] text-xs text-[#615D55] border-b border-[#E4E0D8]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">العطر</th>
                      <th className="py-2.5 px-4 font-medium">الكمية المباعة</th>
                      <th className="py-2.5 px-4 font-medium">المبيعات</th>
                      <th className="py-2.5 px-4 font-medium">التكلفة</th>
                      <th className="py-2.5 px-4 font-medium">الربح</th>
                      <th className="py-2.5 px-4 font-medium text-left">هامش الربح</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E0D8]">
                    {finance.topProducts.map((row) => (
                      <tr key={row.productId} className="hover:bg-[#F8F7F4]">
                        <td className="py-3 px-4 font-medium">{row.name}</td>
                        <td className="py-3 px-4 tabular-nums">{row.qty}</td>
                        <td className="py-3 px-4 tabular-nums">
                          {formatMoney(row.revenue, currency)}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-[#615D55]">
                          {formatMoney(row.cost, currency)}
                        </td>
                        <td className="py-3 px-4 tabular-nums font-semibold text-[#15803D]">
                          {formatMoney(row.profit, currency)}
                        </td>
                        <td className="py-3 px-4 text-left tabular-nums text-xs">
                          {row.margin}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Order Financial Ledger */}
          <div className="bg-white border border-[#E4E0D8]">
            <div className="px-6 py-4 border-b border-[#E4E0D8]">
              <h3 className="text-sm font-semibold text-[#1A1917]">
                دفتر الطلبات المحاسبي ({filteredOrders.length})
              </h3>
            </div>
            {filteredOrders.length === 0 ? (
              <p className="p-6 text-sm text-[#615D55]">لا توجد طلبات ضمن هذه الفترة.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-right">
                  <thead className="bg-[#F8F7F4] text-xs text-[#615D55] border-b border-[#E4E0D8]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">رقم الطلب</th>
                      <th className="py-2.5 px-4 font-medium">التاريخ</th>
                      <th className="py-2.5 px-4 font-medium">العميل</th>
                      <th className="py-2.5 px-4 font-medium">الحالة</th>
                      <th className="py-2.5 px-4 font-medium">المخزون</th>
                      <th className="py-2.5 px-4 font-medium">الإجمالي</th>
                      <th className="py-2.5 px-4 font-medium text-left">الربح الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E0D8]">
                    {filteredOrders.map((order) => {
                      const cost = finance.orderCogsMap[order.id] ?? 0;
                      const isCancelled = order.status === 'cancelled';
                      const profit = isCancelled ? 0 : roundMoney(order.subtotal - cost);
                      return (
                        <tr key={order.id} className="hover:bg-[#F8F7F4]">
                          <td className="py-2.5 px-4 font-mono text-xs">{order.orderNumber}</td>
                          <td className="py-2.5 px-4 text-xs text-[#615D55] tabular-nums whitespace-nowrap">
                            {getOrderIsoDate(order) || '—'}
                          </td>
                          <td className="py-2.5 px-4 truncate max-w-[140px]">
                            {order.customerName}
                          </td>
                          <td className="py-2.5 px-4 text-xs">
                            {ORDER_STATUS_LABELS[order.status]}
                          </td>
                          <td className="py-2.5 px-4 text-xs">
                            <span
                              className={
                                order.stockDeducted ? 'text-[#15803D]' : 'text-[#615D55]'
                              }
                            >
                              {order.stockDeducted ? 'مخصوم' : 'غير مخصوم'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 tabular-nums font-medium">
                            {formatMoney(order.total, currency)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-left tabular-nums font-semibold ${
                              isCancelled
                                ? 'text-[#615D55]'
                                : profit >= 0
                                  ? 'text-[#15803D]'
                                  : 'text-[#B91C1C]'
                            }`}
                          >
                            {isCancelled ? 'ملغي' : formatMoney(profit, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- SUB-TAB 2: EXPENSES ---------------- */}
      {subTab === 'expenses' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E4E0D8] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#615D55]">إجمالي المصاريف في الفترة المحددة</p>
              <p className="text-2xl font-semibold text-[#B91C1C] tabular-nums mt-1">
                {formatMoney(finance.totalExpenses, currency)}
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateExpense}
              className="h-10 px-5 bg-[#121211] text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-[#2A2825]"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل مصروف جديد</span>
            </button>
          </div>

          {filteredExpenses.length === 0 ? (
            <div className="bg-white border border-[#E4E0D8] py-14 px-6 text-center text-sm text-[#615D55]">
              لا توجد مصاريف مسجلة في هذه الفترة. سجّل إعلاناتك ومصاريف التغليف والتوريد لحساب صافي الربح بدقة.
            </div>
          ) : (
            <div className="bg-white border border-[#E4E0D8] overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-[#F8F7F4] text-xs text-[#615D55] border-b border-[#E4E0D8]">
                  <tr>
                    <th className="py-3 px-4 font-medium">التاريخ</th>
                    <th className="py-3 px-4 font-medium">المصروف</th>
                    <th className="py-3 px-4 font-medium">الفئة</th>
                    <th className="py-3 px-4 font-medium">المبلغ</th>
                    <th className="py-3 px-4 font-medium text-left">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E0D8]">
                  {filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-[#F8F7F4]">
                      <td className="py-3 px-4 font-mono text-xs text-[#615D55] tabular-nums">
                        {exp.expenseDate}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#1A1917]">{exp.title}</p>
                        {exp.notes && (
                          <p className="text-xs text-[#615D55] truncate max-w-xs">{exp.notes}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#423F39]">
                        {EXPENSE_CATEGORY_LABELS[exp.category]}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-[#B91C1C]">
                        {formatMoney(exp.amount, currency)}
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditExpense(exp)}
                          className="p-2 text-[#423F39] hover:text-[#1A1917]"
                          aria-label="تعديل"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteExpTarget(exp)}
                          className="p-2 text-[#615D55] hover:text-[#B91C1C]"
                          aria-label="حذف"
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
        </div>
      )}

      {/* ---------------- SUB-TAB 3: INVENTORY & VALUATION ---------------- */}
      {subTab === 'inventory' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E4E0D8] divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-[#E4E0D8]">
            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1">إجمالي القطع في المخزن</p>
              <p className="text-2xl font-semibold text-[#1A1917] tabular-nums">
                {finance.totalStockUnits}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1">رأس المال في المخزون (بالتكلفة)</p>
              <p className="text-2xl font-semibold text-[#1A1917] tabular-nums">
                {formatMoney(finance.inventoryCostValue, currency)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#615D55] mb-1">القيمة البيعية والربح المتوقع</p>
              <p className="text-2xl font-semibold text-[#15803D] tabular-nums">
                {formatMoney(finance.inventoryRetailValue, currency)}
              </p>
              <p className="text-[11px] text-[#615D55] mt-1 tabular-nums">
                الربح الكامن: {formatMoney(finance.inventoryPotentialProfit, currency)}
              </p>
            </div>
          </div>

          {/* Product Valuation & Costing Table */}
          <div className="bg-white border border-[#E4E0D8]">
            <div className="px-6 py-4 border-b border-[#E4E0D8]">
              <h3 className="text-sm font-semibold text-[#1A1917]">
                تقييم المخزون وتكاليف العطور (سري — خاص بالإدارة فقط)
              </h3>
            </div>
            {products.length === 0 ? (
              <p className="p-6 text-sm text-[#615D55]">أضف منتجات أولاً لعرض تقييم المخزون.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-right">
                  <thead className="bg-[#F8F7F4] text-xs text-[#615D55] border-b border-[#E4E0D8]">
                    <tr>
                      <th className="py-3 px-4 font-medium">العطر</th>
                      <th className="py-3 px-4 font-medium">المتوفر</th>
                      <th className="py-3 px-4 font-medium">سعر التكلفة</th>
                      <th className="py-3 px-4 font-medium">سعر البيع</th>
                      <th className="py-3 px-4 font-medium">ربح القطعة</th>
                      <th className="py-3 px-4 font-medium">القيمة بالتكلفة</th>
                      <th className="py-3 px-4 font-medium text-left">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E0D8]">
                    {products.map((prod) => {
                      const cost = costMap[prod.id]?.costPrice ?? 0;
                      const sell = getEffectivePrice(prod);
                      const unitProfit = roundMoney(sell - cost);
                      return (
                        <tr key={prod.id} className="hover:bg-[#F8F7F4]">
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#1A1917]">{prod.name}</p>
                            {costMap[prod.id]?.supplier && (
                              <p className="text-[11px] text-[#615D55]">
                                المورد: {costMap[prod.id].supplier}
                              </p>
                            )}
                          </td>
                          <td
                            className={`py-3 px-4 tabular-nums font-semibold ${
                              prod.stock === 0
                                ? 'text-[#B91C1C]'
                                : prod.stock <= 5
                                  ? 'text-[#7D632F]'
                                  : 'text-[#1A1917]'
                            }`}
                          >
                            {prod.stock}
                          </td>
                          <td className="py-3 px-4 tabular-nums">
                            {cost > 0 ? (
                              formatMoney(cost, currency)
                            ) : (
                              <span className="text-[#92400E] text-xs">غير محدد</span>
                            )}
                          </td>
                          <td className="py-3 px-4 tabular-nums">{formatMoney(sell, currency)}</td>
                          <td className="py-3 px-4 tabular-nums text-[#15803D] font-medium">
                            {formatMoney(unitProfit, currency)}
                          </td>
                          <td className="py-3 px-4 tabular-nums font-medium">
                            {formatMoney(prod.stock * cost, currency)}
                          </td>
                          <td className="py-3 px-4 text-left whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openCostModal(prod)}
                              className="px-2.5 py-1 text-xs border border-[#E4E0D8] hover:border-[#121211] ml-1.5"
                            >
                              التكلفة
                            </button>
                            <button
                              type="button"
                              onClick={() => openStockModal(prod)}
                              className="px-2.5 py-1 text-xs bg-[#121211] text-white hover:bg-[#2A2825] inline-flex items-center gap-1"
                            >
                              <ArrowDownUp className="w-3 h-3" />
                              <span>جرد/توريد</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Immutable Inventory Audit Log */}
          <div className="bg-white border border-[#E4E0D8]">
            <div className="px-6 py-4 border-b border-[#E4E0D8]">
              <h3 className="text-sm font-semibold text-[#1A1917]">
                سجل حركة المخزون (دائم وغير قابل للتلاعب)
              </h3>
            </div>
            {inventoryLogs.length === 0 ? (
              <p className="p-6 text-sm text-[#615D55]">
                ستظهر هنا كل حركة توريد أو بيع أو مرتجع أو تسوية جرد تلقائياً.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-right">
                  <thead className="bg-[#F8F7F4] text-xs text-[#615D55] border-b border-[#E4E0D8]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">التاريخ</th>
                      <th className="py-2.5 px-4 font-medium">العطر</th>
                      <th className="py-2.5 px-4 font-medium">النوع</th>
                      <th className="py-2.5 px-4 font-medium">التغير</th>
                      <th className="py-2.5 px-4 font-medium">الرصيد</th>
                      <th className="py-2.5 px-4 font-medium">المرجع / ملاحظة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E0D8]">
                    {inventoryLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#F8F7F4]">
                        <td className="py-2.5 px-4 text-xs text-[#615D55] whitespace-nowrap tabular-nums">
                          {formatArabicDate(log.createdAt)}
                        </td>
                        <td className="py-2.5 px-4 font-medium">{log.productName}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs px-2 py-0.5 font-medium ${
                              INVENTORY_MOVEMENT_STYLES[log.type]
                            }`}
                          >
                            {INVENTORY_MOVEMENT_LABELS[log.type]}
                          </span>
                        </td>
                        <td
                          className={`py-2.5 px-4 tabular-nums font-semibold ${
                            log.quantityDelta > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                          }`}
                          dir="ltr"
                        >
                          {log.quantityDelta > 0 ? `+${log.quantityDelta}` : log.quantityDelta}
                        </td>
                        <td className="py-2.5 px-4 tabular-nums text-xs text-[#423F39]">
                          {log.previousStock} ← <strong>{log.newStock}</strong>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#615D55]">
                          {log.referenceId && (
                            <span className="font-mono ml-1.5 text-[#1A1917]">
                              {log.referenceId}
                            </span>
                          )}
                          {log.note}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expense Modal */}
      {expModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E4E0D8] w-full max-w-md">
            <div className="h-14 px-5 border-b border-[#E4E0D8] flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingExp ? 'تعديل مصروف' : 'إضافة مصروف جديد'}
              </h3>
              <button type="button" onClick={() => setExpModalOpen(false)} className="p-1">
                <X className="w-5 h-5 text-[#615D55]" />
              </button>
            </div>
            <form noValidate onSubmit={handleSaveExpense} className="p-5 space-y-4">
              {expError && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                  {expError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1">العنوان *</label>
                <input
                  type="text"
                  maxLength={120}
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  className="w-full h-10 px-3 border border-[#E4E0D8] text-sm"
                  placeholder="مثال: إعلانات انستغرام لشهر يناير"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1">الفئة</label>
                  <select
                    value={expCat}
                    onChange={(e) => setExpCat(e.target.value as ExpenseCategory)}
                    className="w-full h-10 px-2.5 border border-[#E4E0D8] text-sm"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {EXPENSE_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1">
                    المبلغ ({currency}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full h-10 px-3 border border-[#E4E0D8] text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1">التاريخ *</label>
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full h-10 px-3 border border-[#E4E0D8] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1">ملاحظات</label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  className="w-full p-2.5 border border-[#E4E0D8] text-sm resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E0D8]">
                <button
                  type="button"
                  onClick={() => setExpModalOpen(false)}
                  className="h-9 px-4 border border-[#E4E0D8] text-xs"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingExp}
                  className="h-9 px-5 bg-[#121211] text-white text-xs font-medium disabled:opacity-50"
                >
                  {savingExp ? 'جاري الحفظ...' : 'حفظ المصروف'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Cost Modal */}
      {costModalProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E4E0D8] w-full max-w-md">
            <div className="h-14 px-5 border-b border-[#E4E0D8] flex items-center justify-between">
              <h3 className="text-base font-semibold">
                تكلفة «{costModalProduct.name}»
              </h3>
              <button type="button" onClick={() => setCostModalProduct(null)} className="p-1">
                <X className="w-5 h-5 text-[#615D55]" />
              </button>
            </div>
            <form onSubmit={handleSaveCost} className="p-5 space-y-4">
              <p className="text-xs text-[#615D55] leading-relaxed">
                تُحفظ بيانات التكلفة والمورد في مجموعة سرية محمية للمدير فقط ولا يراها زوار المتجر.
              </p>
              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1">
                  سعر التكلفة للقطعة ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={costInput}
                  onChange={(e) => setCostInput(e.target.value)}
                  className="w-full h-10 px-3 border border-[#E4E0D8] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1">
                  اسم المورد (اختياري)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={supplierInput}
                  onChange={(e) => setSupplierInput(e.target.value)}
                  className="w-full h-10 px-3 border border-[#E4E0D8] text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E0D8]">
                <button
                  type="button"
                  onClick={() => setCostModalProduct(null)}
                  className="h-9 px-4 border border-[#E4E0D8] text-xs"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingCost}
                  className="h-9 px-5 bg-[#121211] text-white text-xs font-medium disabled:opacity-50"
                >
                  {savingCost ? 'جاري الحفظ...' : 'حفظ التكلفة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {stockModalProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E4E0D8] w-full max-w-md">
            <div className="h-14 px-5 border-b border-[#E4E0D8] flex items-center justify-between">
              <h3 className="text-base font-semibold">
                جرد وتوريد «{stockModalProduct.name}»
              </h3>
              <button type="button" onClick={() => setStockModalProduct(null)} className="p-1">
                <X className="w-5 h-5 text-[#615D55]" />
              </button>
            </div>
            <form noValidate onSubmit={handleSaveStockAdjust} className="p-5 space-y-4">
              {stockError && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                  {stockError}
                </div>
              )}
              <p className="text-xs text-[#615D55]">
                الرصيد الحالي بالمخزن:{' '}
                <strong className="text-[#1A1917] tabular-nums">{stockModalProduct.stock}</strong>
              </p>
              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1">نوع الحركة</label>
                <select
                  value={stockMode}
                  onChange={(e) => setStockMode(e.target.value as InventoryMovementType)}
                  className="w-full h-10 px-3 border border-[#E4E0D8] text-sm"
                >
                  <option value="purchase">توريد بضاعة جديدة (+ تُضاف للرصيد)</option>
                  <option value="return">مرتجع عميل (+ يُضاف للرصيد)</option>
                  <option value="adjustment">جرد يدوي (تعيين الرصيد الفعلي الجديد)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1">
                    {stockMode === 'adjustment' ? 'الرصيد الجديد *' : 'الكمية المضافة *'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={stockQtyInput}
                    onChange={(e) => setStockQtyInput(e.target.value)}
                    className="w-full h-10 px-3 border border-[#E4E0D8] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#423F39] mb-1">
                    تكلفة القطعة ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={stockUnitCostInput}
                    onChange={(e) => setStockUnitCostInput(e.target.value)}
                    className="w-full h-10 px-3 border border-[#E4E0D8] text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#423F39] mb-1">
                  سبب أو ملاحظة (فاتورة توريد، تلف، جرد...)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  className="w-full h-10 px-3 border border-[#E4E0D8] text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E0D8]">
                <button
                  type="button"
                  onClick={() => setStockModalProduct(null)}
                  className="h-9 px-4 border border-[#E4E0D8] text-xs"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingStock}
                  className="h-9 px-5 bg-[#121211] text-white text-xs font-medium disabled:opacity-50"
                >
                  {savingStock ? 'جاري التنفيذ...' : 'اعتماد الحركة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteExpTarget)}
        title="حذف المصروف"
        description={`هل أنت متأكد من حذف المصروف "${deleteExpTarget?.title}"؟`}
        confirmLabel="حذف"
        destructive
        loading={deletingExp}
        onConfirm={handleDeleteExpense}
        onCancel={() => setDeleteExpTarget(null)}
      />
    </div>
  );
}
