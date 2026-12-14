import { useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';

// جولة تعريفية خفيفة: بتأشر على عناصر الصفحة (data-tour="...") خطوة خطوة
// بتطلع تلقائي أول مرة (محفوظ بالمتصفح)، وبتنعاد من زر "جولة"
// steps: [{ target: 'search', title, body }] — الخطوة اللي عنصرها مش موجود بتنتخطى
export function useTour(key, ready) {
  const storageKey = `tour:${key}`;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (ready && !localStorage.getItem(storageKey)) {
      const t = setTimeout(() => setOpen(true), 600);
      return () => clearTimeout(t);
    }
  }, [ready, storageKey]);
  const close = useCallback(() => { localStorage.setItem(storageKey, '1'); setOpen(false); }, [storageKey]);
  return { open, start: () => setOpen(true), close };
}

export function Tour({ steps, open, onClose }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const visible = steps.filter(s => !s.target || document.querySelector(`[data-tour="${s.target}"]`));
  const step = visible[i];

  useEffect(() => { if (open) setI(0); }, [open]);

  const measure = useCallback(() => {
    if (!step?.target) { setRect(null); return; }
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    if (!el) { setRect(null); return; }
    const r = el.getBoundingClientRect();
    setRect({ top: r.top - 6, left: r.left - 6, width: r.width + 12, height: r.height + 12 });
  }, [step]);

  useLayoutEffect(() => {
    if (!open || !step) return;
    const el = step.target && document.querySelector(`[data-tour="${step.target}"]`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    measure();
    const t = setTimeout(measure, 400); // بعد ما يخلص التمرير
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [open, step, measure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !step) return null;
  const last = i === visible.length - 1;
  // الكرت تحت العنصر إذا في مكان، وإلا فوقه؛ وعالموبايل دايماً تحت الشاشة
  const below = !rect || rect.top + rect.height < window.innerHeight * 0.55;

  return createPortal(
    <div className="fixed inset-0 z-[100]" dir="rtl">
      {rect ? (
        <div className="absolute rounded-xl border-2 border-blue-400 transition-all duration-300 pointer-events-none"
          style={{ ...rect, boxShadow: '0 0 0 9999px rgba(0,0,0,0.65)' }} />
      ) : <div className="absolute inset-0 bg-black/65" />}

      <div className={`absolute inset-x-3 sm:inset-x-auto sm:w-[380px] ${below ? 'bottom-4 sm:bottom-auto' : 'bottom-4 sm:bottom-auto'}`}
        style={window.innerWidth >= 640 && rect ? {
          top: below ? Math.min(rect.top + rect.height + 12, window.innerHeight - 220) : Math.max(rect.top - 212, 12),
          left: Math.min(Math.max(rect.left + rect.width / 2 - 190, 12), window.innerWidth - 392),
        } : window.innerWidth >= 640 ? { top: '35%', left: 'calc(50% - 190px)' } : undefined}>
        <div className="rounded-2xl bg-gray-900 border border-gray-700 p-4 shadow-2xl">
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-sm font-bold text-gray-100">{step.title}</p>
            <span className="text-[11px] text-gray-500">{i + 1} / {visible.length}</span>
          </div>
          <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-line">{step.body}</p>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={() => (last ? onClose() : setI(i + 1))}
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">
              {last ? 'يلا نبلّش' : 'التالي'}
            </button>
            {i > 0 && (
              <button type="button" onClick={() => setI(i - 1)} className="px-3 py-1.5 rounded-lg text-sm text-gray-300 hover:bg-gray-800">السابق</button>
            )}
            {!last && (
              <button type="button" onClick={onClose} className="mr-auto text-xs text-gray-500 hover:text-gray-300">تخطّي الجولة</button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
