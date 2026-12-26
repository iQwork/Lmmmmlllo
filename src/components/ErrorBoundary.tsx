import React from 'react';
import { RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'حدث خطأ غير متوقع أثناء عرض الصفحة.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error && String(parsed.error).toLowerCase().includes('permission')) {
        readable = 'تعذر إتمام العملية بسبب قيود الصلاحيات في قاعدة البيانات.';
      } else if (parsed?.error && String(parsed.error).toLowerCase().includes('quota')) {
        readable = 'تم الوصول إلى الحد اليومي المجاني لقاعدة البيانات. سيتم إعادة تعيين الحد غداً.';
      }
    } catch {
      if (error.message && !error.message.includes('JSON')) {
        readable = 'تعذر تحميل هذا القسم حالياً. يرجى تحديث الصفحة.';
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#F8F7F4] text-[#1A1917] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white border border-[#E4E0D8] p-8 text-center">
            <h1 className="font-display text-3xl mb-3">دار أثير</h1>
            <p className="text-sm text-[#615D55] leading-relaxed mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#121211] text-white hover:bg-[#2A2825] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              تحديث الصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
