import React, { useState } from 'react';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useCart } from '../../context/CartContext';

interface HeaderProps {
  storeName: string;
  onNavigateAdmin: () => void;
  onOpenSearch: () => void;
}

export function Header({ storeName, onNavigateAdmin, onOpenSearch }: HeaderProps) {
  const { itemCount, openCart } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { href: '#hero', label: 'الرئيسية' },
    { href: '#collection', label: 'المجموعة' },
    { href: '#categories', label: 'التصنيفات' },
    { href: '#story', label: 'حكايتنا' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F8F7F4]/95 backdrop-blur-sm border-b border-[#E4E0D8]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Wordmark */}
        <a
          href="#hero"
          className="font-display text-2xl font-bold tracking-normal text-[#1A1917] whitespace-nowrap shrink-0"
        >
          {storeName}
        </a>

        {/* Zone 2: Clean Typography Nav Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#615D55]">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="hover:text-[#1A1917] transition-colors whitespace-nowrap shrink-0"
            >
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={onNavigateAdmin}
            className="hover:text-[#1A1917] transition-colors whitespace-nowrap shrink-0"
          >
            الإدارة
          </button>
        </nav>

        {/* Zone 3: Search Trigger + Shopping Bag Action */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="البحث في العطور"
            className="w-10 h-10 flex items-center justify-center text-[#1A1917] hover:bg-[#F1EFEA] transition-colors"
          >
            <Search className="w-[18px] h-[18px] stroke-[1.6]" />
          </button>

          <button
            type="button"
            onClick={openCart}
            className="h-10 px-4 inline-flex items-center gap-2 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825] transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4 stroke-[1.7]" />
            <span>السلة</span>
            {itemCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-[#E5CFA0]">
                ({itemCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="القائمة"
            className="md:hidden w-10 h-10 flex items-center justify-center text-[#1A1917] hover:bg-[#F1EFEA] transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E4E0D8] bg-[#F8F7F4] px-5 py-4 space-y-1">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 text-sm font-medium text-[#1A1917] border-b border-[#E4E0D8]/60"
            >
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigateAdmin();
            }}
            className="w-full text-right py-2.5 text-sm font-medium text-[#7D632F]"
          >
            لوحة التحكم الإدارية
          </button>
        </div>
      )}
    </header>
  );
}
