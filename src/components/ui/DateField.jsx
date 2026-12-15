import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, ChevronLeft, CalendarDays, X } from 'lucide-react';

// حقل تاريخ موحّد للنظام:
//  • كبسة بأي مكان بالحقل بتفتح التقويم
//  • أو بيكتب التاريخ بإيده: 15122026 أو 15/12/2026 أو 15-12-2026 (السلاشات بتنضاف لحالها)
//  • القيمة اللي بتطلع دايماً YYYY-MM-DD، و onChange بيوصل { target: { value } } متل input العادي

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS   = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

const pad = (n) => String(n).padStart(2, '0');
const toISO = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayISO = () => { const t = new Date(); return toISO(t.getFullYear(), t.getMonth(), t.getDate()); };
const isoParts = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null;
};
// التاريخ بينقرا من اليمين: اليوم يمين ← الشهر ← السنة يسار.
// علامة RLM (مخفية) بعد كل سلاش بتخلي المتصفح يرتّب الأجزاء من اليمين لليسار، وبتنشال قبل أي قراءة للنص.
const RLM = '‏';
const strip = (s) => (s || '').replace(/‏/g, '');
const fmt = (s) => s.replace(/\//g, '/' + RLM);
const display = (iso) => { const p = isoParts(iso); return p ? fmt(`${pad(p.d)}/${pad(p.m + 1)}/${p.y}`) : ''; };
const validDay = (y, m, d) => m >= 0 && m < 12 && d >= 1 && d <= new Date(y, m + 1, 0).getDate();

// نص مكتوب باليد ← YYYY-MM-DD (أو null إذا مش تاريخ كامل)
function parseTyped(text) {
  const t = strip(text).trim().replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);          // 2026-12-15
  if (m) return validDay(+m[1], +m[2] - 1, +m[3]) ? toISO(+m[1], +m[2] - 1, +m[3]) : null;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(t);          // 15/12/2026 أو 15/12/26
  if (!m) { const dg = t.replace(/\D/g, ''); if (/^\d{8}$/.test(t)) m = [t, dg.slice(0, 2), dg.slice(2, 4), dg.slice(4)]; }
  if (!m) return null;
  let y = +m[3]; if (m[3].length === 2) y += 2000;
  return validDay(y, +m[2] - 1, +m[1]) ? toISO(y, +m[2] - 1, +m[1]) : null;
}

// أثناء الكتابة: الأرقام بس ← 15/12/2026
function maskTyped(nextRaw, prevRaw) {
  let next = strip(nextRaw); const prev = strip(prevRaw);
  // الحذف مسح العلامة المخفية بس ← احذف الحرف اللي قبلها
  if (nextRaw.length < prevRaw.length && next === prev) next = next.slice(0, -1);
  return fmt(maskPlain(next, prev));
}
function maskPlain(next, prev) {
  const t = next.replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
  if (/[^\d/\-.]/.test(t)) return prev;
  if (/^\d{4}-/.test(t)) return t.slice(0, 10);                       // بيكتب بصيغة 2026-12-15
  if (/[\-.]/.test(t) || next.length < prev.length) return t.slice(0, 10);
  const dg = t.replace(/\D/g, '').slice(0, 8);
  if (t.includes('/') && !/^\d{2}\/\d{0,2}(\/\d{0,4})?$/.test(t)) return t.slice(0, 10);   // سلاش بإيده (مثلاً 5/3/2026)
  let out = dg.slice(0, 2);
  if (dg.length > 2) out += '/' + dg.slice(2, 4);
  if (dg.length > 4) out += '/' + dg.slice(4);
  if (dg.length === 2 || dg.length === 4) out += '/';
  return out;
}

export function DateField({ label, error, className = '', value, onChange, min, max, disabled, placeholder, required, name, id, autoFocus, compact }) {
  const [open, setOpen]   = useState(false);
  const [text, setText]   = useState(display(value));
  const [view, setView]   = useState(() => { const p = isoParts(value) || isoParts(todayISO()); return { y: p.y, m: p.m }; });
  const [mode, setMode]   = useState('days');           // days | months | years
  const [pos, setPos]     = useState(null);
  const wrapRef = useRef(null);
  const popRef  = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => { if (document.activeElement !== inputRef.current) setText(display(value)); }, [value]);

  const emit = (iso) => onChange?.({ target: { value: iso, name } });
  const allowed = (iso) => (!min || iso >= String(min).slice(0, 10)) && (!max || iso <= String(max).slice(0, 10));

  const openCal = () => {
    if (disabled || open) return;
    const p = isoParts(value) || isoParts(todayISO());
    setView({ y: p.y, m: p.m }); setMode('days'); setOpen(true);
  };
  const close = () => { setOpen(false); setText(display(value)); };

  // مكان التقويم: تحت الحقل، أو فوقه إذا ما في مكان (ومربوط بالشاشة حتى ما ينقص جوا النوافذ)
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = wrapRef.current?.getBoundingClientRect(); if (!r) return;
      const W = 288, H = popRef.current?.offsetHeight || 340;
      const below = window.innerHeight - r.bottom;
      const top = below < H + 8 && r.top > H + 8 ? r.top - H - 6 : r.bottom + 6;
      let left = r.right - W; if (left < 8) left = Math.min(r.left, window.innerWidth - W - 8);
      setPos({ top, left: Math.max(8, left), width: W });
    };
    place();
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target) && !popRef.current?.contains(e.target)) close(); };
    document.addEventListener('mousedown', onDown); document.addEventListener('touchstart', onDown);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); };
  });

  const pickDay = (iso) => { if (!allowed(iso)) return; emit(iso); setText(display(iso)); setOpen(false); };

  const onType = (e) => {
    const t = maskTyped(e.target.value, text);
    setText(t);
    if (!t) { emit(''); return; }
    const iso = parseTyped(t);
    if (iso) { const p = isoParts(iso); setView({ y: p.y, m: p.m }); if (allowed(iso)) emit(iso); }
  };
  // الكبس على التقويم ما بيشيل التركيز (preventDefault)، فأي blur معناه طلع من الحقل
  const onBlurInput = () => {
    const iso = parseTyped(text);
    setText(iso && allowed(iso) ? display(iso) : display(value));
    setOpen(false);
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && open) { e.stopPropagation(); close(); }
    if (e.key === 'Enter') { const iso = parseTyped(text); if (iso && allowed(iso)) { e.preventDefault(); pickDay(iso); } }
    if (e.key === 'ArrowDown' && !open) { e.preventDefault(); openCal(); }
  };

  const shift = (n) => setView(v => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const today = todayISO();
  const sel = String(value || '').slice(0, 10);

  // أيام الشهر (بيبلّش من الأحد)
  const first = new Date(view.y, view.m, 1).getDay();
  const count = new Date(view.y, view.m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const yearStart = Math.floor(view.y / 12) * 12;

  const pop = open && pos && createPortal(
    <div ref={popRef} dir="rtl" style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, zIndex: 1000 }}
      className="rounded-2xl border border-gray-700 bg-gray-900 shadow-2xl p-3 select-none text-gray-100 font-[Cairo]"
      onMouseDown={e => e.preventDefault()}>
      {/* الرأس: الشهر والسنة بينكبسوا للتنقل السريع */}
      <div className="flex items-center justify-between mb-2">
        <button type="button" onClick={() => mode === 'years' ? setView(v => ({ ...v, y: v.y - 12 })) : mode === 'months' ? setView(v => ({ ...v, y: v.y - 1 })) : shift(-1)}
          className="w-8 h-8 rounded-lg hover:bg-gray-800 flex items-center justify-center text-gray-400" aria-label="السابق"><ChevronRight size={18} /></button>
        <div className="flex items-center gap-1 text-sm font-bold">
          {mode === 'days' && <button type="button" onClick={() => setMode('months')} className="px-2 py-1 rounded-lg hover:bg-gray-800">{MONTHS[view.m]}</button>}
          {mode !== 'years'
            ? <button type="button" onClick={() => setMode('years')} className="px-2 py-1 rounded-lg hover:bg-gray-800">{view.y}</button>
            : <span className="px-2 py-1">{yearStart} – {yearStart + 11}</span>}
        </div>
        <button type="button" onClick={() => mode === 'years' ? setView(v => ({ ...v, y: v.y + 12 })) : mode === 'months' ? setView(v => ({ ...v, y: v.y + 1 })) : shift(1)}
          className="w-8 h-8 rounded-lg hover:bg-gray-800 flex items-center justify-center text-gray-400" aria-label="التالي"><ChevronLeft size={18} /></button>
      </div>

      {mode === 'days' && (
        <>
          <div className="grid grid-cols-7 mb-1">
            {DAYS.map(d => <div key={d} className="text-center text-[10px] font-semibold text-gray-500 py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const iso = toISO(view.y, view.m, d);
              const ok = allowed(iso), isSel = iso === sel, isToday = iso === today;
              return (
                <button key={i} type="button" disabled={!ok} onClick={() => pickDay(iso)}
                  className={`h-9 rounded-lg text-sm transition-colors
                    ${isSel ? 'bg-blue-600 text-white font-bold' : isToday ? 'ring-1 ring-blue-500 text-blue-400 font-bold' : 'hover:bg-gray-800'}
                    ${!ok ? 'opacity-25 cursor-not-allowed hover:bg-transparent' : ''}`}>{d}</button>
              );
            })}
          </div>
        </>
      )}

      {mode === 'months' && (
        <div className="grid grid-cols-3 gap-1.5 py-1">
          {MONTHS.map((n, i) => (
            <button key={n} type="button" onClick={() => { setView(v => ({ ...v, m: i })); setMode('days'); }}
              className={`py-2.5 rounded-lg text-sm ${i === view.m ? 'bg-blue-600 text-white font-bold' : 'hover:bg-gray-800'}`}>{n}</button>
          ))}
        </div>
      )}

      {mode === 'years' && (
        <div className="grid grid-cols-3 gap-1.5 py-1">
          {Array.from({ length: 12 }, (_, i) => yearStart + i).map(y => (
            <button key={y} type="button" onClick={() => { setView(v => ({ ...v, y })); setMode('months'); }}
              className={`py-2.5 rounded-lg text-sm ${y === view.y ? 'bg-blue-600 text-white font-bold' : 'hover:bg-gray-800'}`}>{y}</button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-800 text-xs">
        <button type="button" disabled={!allowed(today)} onClick={() => pickDay(today)}
          className="px-3 py-1.5 rounded-lg bg-blue-600/15 text-blue-400 font-semibold hover:bg-blue-600/25 disabled:opacity-40">اليوم</button>
        {!required && (
          <button type="button" onClick={() => { emit(''); setText(''); setOpen(false); }}
            className="px-3 py-1.5 rounded-lg text-gray-500 hover:text-red-400">مسح</button>
        )}
      </div>
    </div>,
    document.body
  );

  const field = (
    <div ref={wrapRef} className="relative" onClick={() => { inputRef.current?.focus(); openCal(); }}>
      <input ref={inputRef} id={id} name={name} type="text" dir="rtl" inputMode="numeric" autoComplete="off" autoFocus={autoFocus}
        value={text} onChange={onType} onFocus={openCal} onBlur={onBlurInput} onKeyDown={onKey} disabled={disabled}
        placeholder={placeholder || 'يوم/شهر/سنة'}
        className={`w-full bg-gray-800 border ${error ? 'border-red-500' : open ? 'border-blue-500' : 'border-gray-700'} rounded-lg pr-3 pl-9 py-0 ${compact ? 'h-[30px] text-xs' : 'h-[42px] text-sm'} text-gray-100 text-right outline-none focus:border-blue-500 transition-colors placeholder:text-gray-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${className}`} />
      {value && !required && !disabled ? (
        <button type="button" title="مسح التاريخ" tabIndex={-1}
          onClick={e => { e.stopPropagation(); emit(''); setText(''); setOpen(false); }}
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-red-400"><X size={15} /></button>
      ) : (
        <CalendarDays size={16} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
      )}
    </div>
  );

  if (label === undefined && error === undefined) return <>{field}{pop}</>;
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wide">{label}</label>}
      {field}{pop}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
