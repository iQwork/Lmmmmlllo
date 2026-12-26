import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import {
  fetchActiveCategories,
  fetchActiveProducts,
  fetchActiveSections,
  fetchStoreSettings,
} from '../../lib/firestoreService';
import {
  type Category,
  type Product,
  type Section,
  type StoreSettings,
  DEFAULT_STORE_SETTINGS,
  formatMoney,
  getEffectivePrice,
  STORY_IMAGE_URL,
} from '../../types/store';
import { SafeImage } from '../SafeImage';
import { CartDrawer } from './CartDrawer';
import { CheckoutModal } from './CheckoutModal';
import { Header } from './Header';
import { Hero } from './Hero';
import { ProductCard } from './ProductCard';
import { ProductDetailModal } from './ProductDetailModal';

interface StorefrontProps {
  onNavigateAdmin: () => void;
}

export function Storefront({ onNavigateAdmin }: StorefrontProps) {
  const { addToCart } = useCart();

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [sections, setSections] = useState<Section[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const refreshProducts = async () => {
    try {
      const loadedProducts = await fetchActiveProducts();
      setProducts(loadedProducts);
    } catch {
      // ignore transient refresh failure
    }
  };

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [loadedSettings, loadedSections, loadedCategories, loadedProducts] = await Promise.all([
          fetchStoreSettings(),
          fetchActiveSections(),
          fetchActiveCategories(),
          fetchActiveProducts(),
        ]);
        if (!active) return;
        setSettings(loadedSettings);
        setSections(loadedSections);
        setCategories(loadedCategories);
        setProducts(loadedProducts);
      } catch {
        if (!active) return;
        setError('تعذر تحميل بيانات المتجر من قاعدة البيانات حالياً.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const visibleCategories = useMemo(() => {
    if (selectedSection === 'all') return categories;
    return categories.filter((c) => c.sectionId === selectedSection);
  }, [categories, selectedSection]);

  const sectionCategoryIds = useMemo(() => {
    if (selectedSection === 'all') return null;
    return new Set(categories.filter((c) => c.sectionId === selectedSection).map((c) => c.id));
  }, [categories, selectedSection]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((prod) => {
      if (selectedCategory !== 'all') {
        if (prod.categoryId !== selectedCategory) return false;
      } else if (sectionCategoryIds !== null) {
        if (!sectionCategoryIds.has(prod.categoryId)) return false;
      }
      if (q) {
        const hay = `${prod.name} ${prod.categoryName} ${prod.description} ${prod.topNotes} ${prod.heartNotes} ${prod.baseNotes} ${prod.concentration}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
    }
    return list;
  }, [products, selectedCategory, sectionCategoryIds, searchQuery, sortBy]);

  const handleOpenSearch = () => {
    const el = document.getElementById('collection');
    el?.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => searchInputRef.current?.focus(), 350);
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#F8F7F4] text-[#1A1917] flex flex-col">
      {/* Optional Slim Announcement Banner (from real Firestore settings) */}
      {settings.announcementText && !bannerDismissed && (
        <div className="bg-[#121211] text-[#E5CFA0] text-xs h-9 px-4 flex items-center justify-center relative">
          <p className="truncate px-8">{settings.announcementText}</p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="إخفاء الإعلان"
            className="absolute left-3 text-white/70 hover:text-white p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <Header
        storeName={settings.storeName}
        onNavigateAdmin={onNavigateAdmin}
        onOpenSearch={handleOpenSearch}
      />

      <main className="flex-1">
        <Hero storeName={settings.storeName} />

        {/* Collection & Categories Section */}
        <section id="collection" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 pb-8 border-b border-[#E4E0D8]">
            <div>
              <p className="text-xs text-[#7D632F] mb-2">الإصدارات المختارة</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1A1917]">
                مجموعة العطور
              </h2>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
              <div className="relative flex-1 sm:w-72">
                <Search className="w-4 h-4 text-[#615D55] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم العطر أو النوتات..."
                  className="w-full h-11 pr-10 pl-3 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] placeholder:text-[#8E8A81]"
                />
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'featured' | 'price_asc' | 'price_desc')}
                aria-label="ترتيب المنتجات"
                className="h-11 px-3.5 bg-white border border-[#E4E0D8] text-sm text-[#1A1917] shrink-0"
              >
                <option value="featured">المختارة أولاً</option>
                <option value="price_asc">السعر: من الأقل إلى الأعلى</option>
                <option value="price_desc">السعر: من الأعلى إلى الأقل</option>
              </select>
            </div>
          </div>

          {/* Sections & Categories Two-Tier Filter Bar */}
          <div id="categories" className="mb-10 space-y-3">
            {sections.length > 0 && (
              <div className="flex items-center gap-5 overflow-x-auto border-b border-[#E4E0D8]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSection('all');
                    setSelectedCategory('all');
                  }}
                  className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
                    selectedSection === 'all'
                      ? 'border-[#121211] text-[#1A1917]'
                      : 'border-transparent text-[#615D55] hover:text-[#1A1917]'
                  }`}
                >
                  جميع الأقسام
                </button>
                {sections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setSelectedSection(sec.id);
                      setSelectedCategory('all');
                    }}
                    className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
                      selectedSection === sec.id
                        ? 'border-[#121211] text-[#1A1917]'
                        : 'border-transparent text-[#615D55] hover:text-[#1A1917]'
                    }`}
                  >
                    {sec.name}
                  </button>
                ))}
              </div>
            )}

            {visibleCategories.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`h-9 px-4 text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategory === 'all'
                      ? 'bg-[#121211] text-white border-[#121211]'
                      : 'bg-transparent text-[#423F39] border-[#E4E0D8] hover:border-[#121211]'
                  }`}
                >
                  {selectedSection === 'all' ? 'جميع العطور' : 'الكل في هذا القسم'}
                </button>

                {visibleCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`h-9 px-4 text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === cat.id
                        ? 'bg-[#121211] text-white border-[#121211]'
                        : 'bg-transparent text-[#423F39] border-[#E4E0D8] hover:border-[#121211]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* States: Loading / Error / Empty / Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-12">
              {[0, 1, 2].map((i) => (
                <div key={i} className="animate-pulse">
                  <div className="aspect-[3/4] bg-[#EBE7DF] mb-4" />
                  <div className="h-3 w-24 bg-[#EBE7DF] mb-2" />
                  <div className="h-6 w-48 bg-[#EBE7DF] mb-2" />
                  <div className="h-4 w-28 bg-[#EBE7DF]" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="py-16 text-center border border-[#E4E0D8] bg-white">
              <p className="text-sm text-[#991B1B] mb-4">{error}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-6 py-2.5 text-sm font-medium bg-[#121211] text-white hover:bg-[#2A2825]"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-20 px-6 text-center border border-[#E4E0D8] bg-white">
              <h3 className="font-display text-3xl text-[#1A1917] mb-3">
                {products.length === 0
                  ? 'المجموعة قيد الإعداد حالياً'
                  : 'لم نجد عطوراً مطابقة لبحثك'}
              </h3>
              <p className="text-sm text-[#615D55] max-w-md mx-auto leading-relaxed mb-7">
                {products.length === 0
                  ? 'يعرض هذا المتجر المنتجات المسجلة مباشرة في قاعدة البيانات. يمكنك البدء بإضافة أول تصنيف وعطر من لوحة التحكم الإدارية.'
                  : 'جرّب تغيير كلمات البحث أو اختيار تصنيف آخر لعرض الإصدارات المتاحة.'}
              </p>
              {products.length === 0 ? (
                <button
                  type="button"
                  onClick={onNavigateAdmin}
                  className="inline-flex items-center gap-2 h-11 px-6 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825] transition-colors"
                >
                  <span>الانتقال إلى لوحة التحكم</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSection('all');
                    setSelectedCategory('all');
                    setSearchQuery('');
                  }}
                  className="h-11 px-6 border border-[#121211] text-[#121211] text-sm font-medium hover:bg-[#121211] hover:text-white transition-colors"
                >
                  عرض جميع العطور
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-12">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  currency={settings.currency}
                  onSelect={(p) => setSelectedProduct(p)}
                  onQuickAdd={(p) => addToCart(p, 1)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Craftsmanship / Brand Story Section */}
        <section id="story" className="bg-[#121211] text-[#F8F7F4]">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 items-stretch">
            <div className="p-8 sm:p-14 lg:p-20 flex flex-col justify-center">
              <p className="text-xs text-[#E5CFA0] mb-4">فلسفة الدار</p>
              <h2
                className="font-display text-3xl sm:text-5xl font-bold leading-[1.25] mb-6"
                style={{ textWrap: 'balance' }}
              >
                حِرفة العطر الأصيل بين الشرق والغرب
              </h2>
              <p className="text-sm sm:text-base text-white/75 leading-8 mb-8 max-w-lg">
                نختار موادنا الخام بعناية فائقة من مصادرها الأصلية؛ رقائق العود الطبيعي المعتّق،
                الأخشاب الدافئة، وخلاصات الأزهار النادرة التي تُوازن في تركيزات ثابتة لترافقك طوال
                اليوم بهدوء وأناقة.
              </p>

              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-white/15">
                <div>
                  <p className="font-display text-2xl text-[#E5CFA0] tabular-nums mb-1">100%</p>
                  <p className="text-xs text-white/70">مكونات منتقاة بعناية</p>
                </div>
                <div>
                  <p className="font-display text-2xl text-[#E5CFA0] tabular-nums mb-1">
                    {settings.freeShippingThreshold > 0
                      ? formatMoney(settings.freeShippingThreshold, settings.currency)
                      : 'شحن سريع'}
                  </p>
                  <p className="text-xs text-white/70">
                    {settings.freeShippingThreshold > 0 ? 'حد الشحن المجاني' : 'توصيل آمن ومغلف'}
                  </p>
                </div>
                <div>
                  <p className="font-display text-2xl text-[#E5CFA0] mb-1">تغليف فاخر</p>
                  <p className="text-xs text-white/70">جاهز للإهداء</p>
                </div>
              </div>
            </div>

            <div className="min-h-[340px] lg:min-h-[520px] relative">
              <SafeImage
                src={STORY_IMAGE_URL}
                alt="مكونات العطور الطبيعية في دار أثير"
                className="w-full h-full object-cover object-center lg:absolute lg:inset-0"
              />
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="bg-[#F8F7F4] border-t border-[#E4E0D8]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="font-display text-2xl font-bold text-[#1A1917] mb-1">
              {settings.storeName}
            </p>
            <p className="text-xs text-[#615D55]">
              {settings.contactEmail || settings.contactPhone
                ? [settings.contactEmail, settings.contactPhone].filter(Boolean).join(' · ')
                : 'عطور فاخرة وتوليفات حصرية'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm text-[#615D55]">
            <a href="#collection" className="hover:text-[#1A1917] transition-colors">
              المجموعة
            </a>
            <a href="#categories" className="hover:text-[#1A1917] transition-colors">
              التصنيفات
            </a>
            <a href="#story" className="hover:text-[#1A1917] transition-colors">
              حكايتنا
            </a>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="hover:text-[#1A1917] transition-colors"
            >
              لوحة التحكم
            </button>
          </div>
        </div>
        <div className="border-t border-[#E4E0D8]/70 py-4 text-center text-xs text-[#615D55]">
          جميع الحقوق محفوظة © {new Date().getFullYear()} {settings.storeName}
        </div>
      </footer>

      <ProductDetailModal
        product={selectedProduct}
        currency={settings.currency}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={(p, q) => addToCart(p, q)}
      />

      <CartDrawer
        settings={settings}
        onProceedToCheckout={() => setCheckoutOpen(true)}
      />

      <CheckoutModal
        open={checkoutOpen}
        settings={settings}
        onClose={() => setCheckoutOpen(false)}
        onOrderSuccess={() => void refreshProducts()}
      />
    </div>
  );
}
