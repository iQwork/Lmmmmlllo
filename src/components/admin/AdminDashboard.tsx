import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  FolderTree,
  Images,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  fetchAllCategoriesAdmin,
  fetchAllOrdersAdmin,
  fetchAllProductCostsAdmin,
  fetchAllProductsAdmin,
  fetchAllSectionsAdmin,
  fetchStoreSettings,
} from '../../lib/firestoreService';
import { formatAdminError } from '../../lib/validators';
import {
  type Category,
  type Order,
  type Product,
  type ProductCost,
  type Section,
  type StoreSettings,
  DEFAULT_STORE_SETTINGS,
} from '../../types/store';
import { AdminAccounting } from './AdminAccounting';
import { AdminCategories } from './AdminCategories';
import { AdminGate } from './AdminGate';
import { AdminImages } from './AdminImages';
import { AdminOrders } from './AdminOrders';
import { AdminOverview } from './AdminOverview';
import { AdminProducts } from './AdminProducts';
import { AdminSections } from './AdminSections';
import { AdminSettings } from './AdminSettings';

type AdminTab =
  | 'overview'
  | 'accounting'
  | 'products'
  | 'images'
  | 'sections'
  | 'categories'
  | 'orders'
  | 'settings';

interface AdminDashboardProps {
  onBackToStore: () => void;
}

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
  { id: 'accounting', label: 'المحاسبة والمبيعات', icon: Calculator },
  { id: 'orders', label: 'الطلبات', icon: ShoppingBag },
  { id: 'products', label: 'المنتجات', icon: Package },
  { id: 'images', label: 'إدارة الصور', icon: Images },
  { id: 'sections', label: 'الأقسام', icon: Layers },
  { id: 'categories', label: 'التصنيفات', icon: FolderTree },
  { id: 'settings', label: 'الإعدادات والصلاحيات', icon: Settings },
];

export function AdminDashboard({ onBackToStore }: AdminDashboardProps) {
  const { user, authReady, isAdmin, checkingAdmin, logout } = useAuth();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [sections, setSections] = useState<Section[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categorySectionFilter, setCategorySectionFilter] = useState<string>('all');
  const [products, setProducts] = useState<Product[]>([]);
  const [productCosts, setProductCosts] = useState<ProductCost[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    setLoadError(null);
    try {
      const [sRes, secRes, cRes, pRes, oRes, pcRes] = await Promise.allSettled([
        fetchStoreSettings(),
        fetchAllSectionsAdmin(),
        fetchAllCategoriesAdmin(),
        fetchAllProductsAdmin(),
        fetchAllOrdersAdmin(),
        fetchAllProductCostsAdmin(),
      ]);

      if (sRes.status === 'fulfilled') setSettings(sRes.value);
      if (secRes.status === 'fulfilled') setSections(secRes.value);
      if (cRes.status === 'fulfilled') setCategories(cRes.value);
      if (pRes.status === 'fulfilled') setProducts(pRes.value);
      if (oRes.status === 'fulfilled') setOrders(oRes.value);
      if (pcRes.status === 'fulfilled') setProductCosts(pcRes.value);

      const firstErr = [secRes, cRes, pRes, oRes, pcRes, sRes].find((r) => r.status === 'rejected');
      if (firstErr && firstErr.status === 'rejected') {
        setLoadError(
          formatAdminError(
            firstErr.reason,
            'تعذر جلب بعض البيانات من Firestore. تحقق من صلاحيات الحساب وقواعد الأمان.'
          )
        );
      }
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAll();
    }
  }, [authReady, isAdmin, loadAll]);

  if (!authReady || checkingAdmin || !user || !isAdmin) {
    return <AdminGate onBackToStore={onBackToStore} />;
  }

  const activeNavLabel = NAV_ITEMS.find((i) => i.id === tab)?.label ?? '';

  return (
    <div dir="rtl" className="min-h-screen bg-[#F8F7F4] print:bg-white text-[#1A1917] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex print:hidden w-64 shrink-0 bg-[#121211] text-[#F8F7F4] flex-col border-l border-[#242320]">
        <div className="h-16 px-6 flex items-center justify-between border-b border-white/10">
          <span className="font-display text-2xl font-bold text-white">{settings.storeName}</span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            const newOrderBadge =
              item.id === 'orders' ? orders.filter((o) => o.status === 'new').length : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full h-10 px-3 flex items-center justify-between text-sm transition-colors ${
                  active
                    ? 'bg-white/12 text-white font-medium'
                    : 'text-white/70 hover:text-white hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {newOrderBadge > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-[#E5CFA0]">
                    {newOrderBadge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <div className="px-3 py-2 text-xs text-white/60 truncate" dir="ltr">
            {user.email}
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            className="w-full h-9 px-3 flex items-center gap-2 text-xs text-white/80 hover:text-white hover:bg-white/5"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>معاينة المتجر</span>
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full h-9 px-3 flex items-center gap-2 text-xs text-white/60 hover:text-[#FCA5A5] hover:bg-white/5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden print:hidden flex bg-black/50"
          onClick={() => setSidebarOpen(false)}
        >
          <aside
            className="w-64 bg-[#121211] text-white h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
              <span className="font-display text-2xl font-bold">{settings.storeName}</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1 text-white/70 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full h-10 px-3 flex items-center gap-3 text-sm ${
                      tab === item.id ? 'bg-white/12 text-white font-medium' : 'text-white/70'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={onBackToStore}
                className="w-full h-9 px-3 flex items-center gap-2 text-xs text-white/80"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>معاينة المتجر</span>
              </button>
              <button
                type="button"
                onClick={logout}
                className="w-full h-9 px-3 flex items-center gap-2 text-xs text-white/60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-[#E4E0D8] px-5 sm:px-8 flex items-center justify-between sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="فتح القائمة"
              className="lg:hidden p-2 -mr-2 text-[#1A1917]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-[#615D55] hidden sm:inline">لوحة التحكم</span>
              <span className="text-[#615D55] hidden sm:inline">/</span>
              <h1 className="font-semibold text-[#1A1917]">{activeNavLabel}</h1>
            </div>
          </div>

          <button
            type="button"
            disabled={loadingData}
            onClick={() => void loadAll()}
            className="h-9 px-3.5 border border-[#E4E0D8] text-xs font-medium text-[#1A1917] inline-flex items-center gap-2 hover:bg-[#F1EFEA] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>تحديث البيانات</span>
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto print:p-0 print:max-w-none">
          {loadError && (
            <div className="mb-6 p-4 bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B] print:hidden">
              {loadError}
            </div>
          )}

          {loadingData && products.length === 0 && orders.length === 0 && categories.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-[#121211] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm text-[#615D55]">جاري تحميل بيانات المتجر من Firestore...</p>
            </div>
          ) : tab === 'overview' ? (
            <AdminOverview
              products={products}
              categories={categories}
              orders={orders}
              currency={settings.currency}
              onNavigateTab={(t) => setTab(t)}
            />
          ) : tab === 'accounting' ? (
            <AdminAccounting
              products={products}
              orders={orders}
              productCosts={productCosts}
              currency={settings.currency}
              storeName={settings.storeName}
              onRefreshCore={loadAll}
            />
          ) : tab === 'products' ? (
            <AdminProducts
              products={products}
              categories={categories}
              productCosts={productCosts}
              currency={settings.currency}
              onRefresh={loadAll}
              onGoToCategories={() => setTab('categories')}
            />
          ) : tab === 'images' ? (
            <AdminImages products={products} onRefresh={loadAll} />
          ) : tab === 'sections' ? (
            <AdminSections
              sections={sections}
              categories={categories}
              onRefresh={loadAll}
              onOpenCategoriesForSection={(secId) => {
                setCategorySectionFilter(secId);
                setTab('categories');
              }}
            />
          ) : tab === 'categories' ? (
            <AdminCategories
              sections={sections}
              categories={categories}
              initialSectionFilter={categorySectionFilter}
              onRefresh={loadAll}
            />
          ) : tab === 'orders' ? (
            <AdminOrders
              orders={orders}
              productCosts={productCosts}
              currency={settings.currency}
              onRefresh={loadAll}
            />
          ) : (
            <AdminSettings settings={settings} onRefreshSettings={loadAll} />
          )}
        </main>
      </div>
    </div>
  );
}
