import React from 'react';
import { ArrowRight, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface AdminGateProps {
  onBackToStore: () => void;
}

export function AdminGate({ onBackToStore }: AdminGateProps) {
  const { user, authReady, checkingAdmin, authError, isAdmin, signInWithGoogle, logout } = useAuth();

  if (!authReady || checkingAdmin) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#121211] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-[#615D55]">جاري التحقق من صلاحيات الإدارة...</p>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-[#E4E0D8] p-8 sm:p-10">
        <div className="mb-8 text-center">
          <p className="font-display text-3xl font-bold text-[#1A1917] mb-2">دار أثير</p>
          <p className="text-xs text-[#615D55]">لوحة التحكم الإدارية المحمية</p>
        </div>

        {user && !isAdmin ? (
          <div className="text-center space-y-5">
            <ShieldAlert className="w-10 h-10 text-[#B91C1C] mx-auto stroke-[1.5]" />
            <div>
              <h1 className="text-lg font-semibold text-[#1A1917] mb-2">
                غير مصرح بالوصول إلى لوحة التحكم
              </h1>
              <p className="text-sm text-[#615D55] leading-relaxed">
                الحساب المسجّل (<span dir="ltr" className="font-mono text-xs">{user.email}</span>)
                ليس ضمن قائمة مديري المتجر المصرّح لهم في قواعد أمان Firebase.
              </p>
            </div>

            <div className="p-3 bg-[#F8F7F4] border border-[#E4E0D8] text-xs text-[#615D55] text-right space-y-1">
              <p className="font-medium text-[#1A1917]">معرف حسابك (UID):</p>
              <p className="font-mono break-all select-all" dir="ltr">
                {user.uid}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={logout}
                className="w-full h-11 bg-[#121211] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2A2825] transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج والتبديل إلى حساب آخر</span>
              </button>
              <button
                type="button"
                onClick={onBackToStore}
                className="w-full h-11 border border-[#E4E0D8] text-[#1A1917] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#F1EFEA] transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
                <span>العودة إلى المتجر</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-start gap-3 p-4 bg-[#F8F7F4] border border-[#E4E0D8]">
              <ShieldCheck className="w-5 h-5 text-[#7D632F] shrink-0 mt-0.5" />
              <p className="text-xs text-[#423F39] leading-relaxed">
                الدخول مقتصر على المدير المعتمد عبر حساب Google الموثّق. جميع عمليات الإضافة
                والتعديل والطلبات محمية فعلياً من خلال Firebase Security Rules.
              </p>
            </div>

            {authError && (
              <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full h-12 bg-[#121211] text-white text-sm font-semibold hover:bg-[#2A2825] transition-colors flex items-center justify-center gap-3"
            >
              <span>تسجيل الدخول بحساب Google</span>
            </button>

            <button
              type="button"
              onClick={onBackToStore}
              className="w-full h-10 text-xs text-[#615D55] hover:text-[#1A1917] inline-flex items-center justify-center gap-1.5"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>العودة إلى واجهة المتجر</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
