import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { HERO_IMAGE_URL, resolveImageUrl } from '../../types/store';

interface HeroProps {
  storeName: string;
}

export function Hero({ storeName }: HeroProps) {
  return (
    <section
      id="hero"
      className="relative w-full h-[76vh] min-h-[500px] max-h-[760px] bg-[#121211] overflow-hidden"
    >
      <img
        src={resolveImageUrl(HERO_IMAGE_URL)}
        alt={`زجاجة عطر فاخرة من ${storeName}`}
        className="absolute inset-0 w-full h-full object-cover object-center"
        referrerPolicy="no-referrer"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/20"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-l from-black/75 via-black/25 to-transparent"
        aria-hidden="true"
      />

      <div className="relative h-full max-w-7xl mx-auto px-5 sm:px-8 flex flex-col justify-end pb-14 sm:pb-20">
        <div className="max-w-xl text-white">
          <p className="text-xs sm:text-sm tracking-wide text-[#E5CFA0] mb-4">
            عطور نيش فاخرة · دهن عود نادر · توليفات حصرية
          </p>
          <h1
            className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.22] mb-5"
            style={{ textWrap: 'balance' }}
          >
            نفحات خالدة تُصاغ بدقة السكون والفخامة
          </h1>
          <p className="text-sm sm:text-base text-white/80 leading-relaxed mb-8 max-w-lg">
            توليفات عطرية مختارة من أجود أنواع العود والعنبر والأزهار النادرة، مصممة لتمنح حضورك
            بصمة لا تُنسى في كل مناسبة.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="#collection"
              className="inline-flex items-center gap-2.5 h-12 px-7 bg-[#F8F7F4] text-[#121211] text-sm font-semibold hover:bg-[#E5CFA0] transition-colors whitespace-nowrap shrink-0"
            >
              <span>تصفح المجموعة</span>
              <ArrowLeft className="w-4 h-4" />
            </a>
            <a
              href="#story"
              className="inline-flex items-center h-12 px-6 border border-white/40 text-white text-sm font-medium hover:border-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              اكتشف حكايتنا
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
