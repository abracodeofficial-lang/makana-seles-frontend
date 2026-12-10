import { ChevronLeft, ChevronRight } from 'lucide-react';

// أزرار التنقل بهيدر بوب أب التفاصيل — يمين = السابق، يسار = التالي (اتجاه عربي)
export function DetailNav({ nav, noun = 'السجل' }) {
  if (!nav) return null;
  const btn = 'w-8 h-8 flex items-center justify-center rounded-lg transition-all duration-150 '
    + 'enabled:hover:bg-blue-600 enabled:hover:text-white enabled:active:scale-90 '
    + 'disabled:opacity-30 disabled:cursor-not-allowed text-gray-300';
  return (
    <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-gray-800 border border-gray-700 shadow-inner select-none">
      <button type="button" className={btn} disabled={!nav.hasPrev} onClick={nav.onPrev}
        title={`${noun} السابق (→)`} aria-label={`${noun} السابق`}>
        <ChevronRight size={17} strokeWidth={2.5} />
      </button>
      <span className="min-w-[64px] text-center text-[11px] font-mono text-gray-400 tabular-nums" dir="ltr">
        {nav.busy ? '…' : nav.pos ? <><b className="text-gray-100">{nav.pos}</b> / {nav.total}</> : '—'}
      </span>
      <button type="button" className={btn} disabled={!nav.hasNext} onClick={nav.onNext}
        title={`${noun} التالي (←)`} aria-label={`${noun} التالي`}>
        <ChevronLeft size={17} strokeWidth={2.5} />
      </button>
    </div>
  );
}

// خط تحميل رفيع أسفل الهيدر وقت الانتقال
export function NavLoadingBar({ show }) {
  if (!show) return null;
  return (
    <div className="absolute bottom-0 inset-x-0 h-0.5 overflow-hidden">
      <div className="h-full w-1/3 bg-blue-500 nav-loading-bar" />
    </div>
  );
}
