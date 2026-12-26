import React from 'react';
import { RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
  detail: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '', detail: '' };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'حدث خطأ غير متوقع أثناء عرض الصفحة.';
    const rawDetail = error?.message ? `${error.name || 'Error'}: ${error.message}`.slice(0, 220) : '';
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
    return { hasError: true, message: readable, detail: rawDetail };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  handleResetAndReload = () => {
    try {
      window.localStorage.removeItem('dar_atheer_cart_v1');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#F8F7F4] text-[#1A1917] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white border border-[#E4E0D8] p-8 text-center">
            <h1 className="font-display text-3xl mb-3">دار أثير</h1>
            <p className="text-sm text-[#615D55] leading-relaxed mb-4">{this.state.message}</p>
            {this.state.detail && (
              <p
                dir="ltr"
                className="text-[11px] font-mono text-[#615D55] bg-[#F8F7F4] border border-[#E4E0D8] p-2.5 mb-5 break-all text-left"
              >
                {this.state.detail}
              </p>
            )}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium bg-[#121211] text-white hover:bg-[#2A2825] transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                تحديث الصفحة
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="px-6 py-2.5 text-xs text-[#615D55] border border-[#E4E0D8] hover:text-[#1A1917] hover:bg-[#F8F7F4] transition-colors"
              >
                إعادة ضبط السلة وإعادة التحميل
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
