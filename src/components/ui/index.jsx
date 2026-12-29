import { Children, cloneElement, Fragment, isValidElement, useState, useRef, useLayoutEffect, useSyncExternalStore } from 'react';
import { Loader2, AlertCircle, X, ChevronDown, Eye, EyeOff, BarChart3, SlidersHorizontal, Check, Phone, MessageCircle } from 'lucide-react';
import { DateField } from './DateField';
export { DateField };

export function Btn({ children, variant = 'primary', size = 'md', loading, className = '', ...props }) {
  const base  = 'inline-flex items-center gap-1.5 font-semibold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed font-[Cairo] whitespace-nowrap';
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm', lg: 'px-5 py-2.5 text-base' };
  const vars  = {
    primary: 'bg-blue-600 hover:bg-blue-700 text-white',
    outline: 'border border-gray-700 hover:bg-gray-800 text-gray-300',
    danger:  'bg-red-600 hover:bg-red-700 text-white',
    success: 'bg-green-600 hover:bg-green-700 text-white',
    ghost:   'hover:bg-gray-800 text-gray-400',
  };
  return (
    <button className={`${base} ${sizes[size]} ${vars[variant]} ${className}`} disabled={loading} {...props}>
      {loading && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  );
}

// قائمة منسدلة بشكل ليبل ملوّن — للتعديل المباشر من الجداول والكروت.
// onChange لازم يرجّع promise: القيمة الجديدة بتظهر فوراً مع دوّارة، وإذا فشل الحفظ بترجع القديمة.
// options: نصوص أو { value, label }. بدون صلاحية (disabled) بيظهر ليبل عادي
const SELECT_COLORS = {
  green: 'bg-green-500/15 text-green-400', red: 'bg-red-500/15 text-red-400', amber: 'bg-amber-500/15 text-amber-400',
  blue: 'bg-blue-500/15 text-blue-400', purple: 'bg-purple-500/15 text-purple-400', teal: 'bg-teal-500/15 text-teal-400',
  gray: 'bg-gray-500/15 text-gray-400',
};
export function InlineSelect({ value, options, colors = {}, onChange, disabled, label, emptyLabel = '—', allowEmpty }) {
  const [pending, setPending] = useState(null);
  const opts  = options.map(o => (typeof o === 'object' ? o : { value: o, label: o }));
  const shown = pending ?? value ?? '';
  const text  = opts.find(o => String(o.value) === String(shown))?.label ?? (shown || emptyLabel);
  const cls   = SELECT_COLORS[colors[shown]] || SELECT_COLORS.gray;
  if (disabled) return shown ? <Badge label={text} color={colors[shown] || 'gray'} /> : <span className="text-gray-600 text-xs">{emptyLabel}</span>;

  const change = async (e) => {
    const v = e.target.value;
    if (String(v) === String(value ?? '')) return;
    setPending(v);
    try { await onChange(v === '' ? null : v); } catch { /* الرسالة بتطلع من client */ } finally { setPending(null); }
  };
  return (
    <span className="relative inline-flex max-w-full" onClick={e => e.stopPropagation()}>
      <select value={shown} onChange={change} disabled={pending !== null} aria-label={label} title={label ? `تغيير ${label}` : undefined}
        className={`appearance-none cursor-pointer max-w-full truncate rounded-full ps-3 pe-7 py-1 text-xs font-semibold border-0 outline-none focus:ring-2 focus:ring-blue-500/50 disabled:cursor-wait ${cls}`}>
        {(allowEmpty || !shown) && <option value="">{emptyLabel}</option>}
        {/* قيمة محفوظة مش من الخيارات: بدون هالسطر المتصفح بيعرض أول خيار بدالها */}
        {shown && !opts.some(o => String(o.value) === String(shown)) && <option value={shown} className="bg-gray-900 text-gray-200">{shown}</option>}
        {opts.map(o => <option key={o.value} value={o.value} className="bg-gray-900 text-gray-200">{o.label}</option>)}
      </select>
      {pending !== null
        ? <Loader2 size={12} className={`pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 animate-spin ${cls.split(' ')[1]}`} />
        : <ChevronDown size={12} className={`pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 ${cls.split(' ')[1]}`} />}
    </span>
  );
}

export function Badge({ label, color = 'blue' }) {
  const colors = {
    green:  'bg-green-500/15 text-green-400',
    red:    'bg-red-500/15 text-red-400',
    amber:  'bg-amber-500/15 text-amber-400',
    blue:   'bg-blue-500/15 text-blue-400',
    purple: 'bg-purple-500/15 text-purple-400',
    teal:   'bg-teal-500/15 text-teal-400',
    gray:   'bg-gray-500/15 text-gray-400',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${colors[color] || colors.gray}`}>
      {label}
    </span>
  );
}

export function StatCard({ label, value, icon, color = 'blue' }) {
  const colors = {
    blue:   'text-blue-400 bg-blue-500/10',
    green:  'text-green-400 bg-green-500/10',
    amber:  'text-amber-400 bg-amber-500/10',
    red:    'text-red-400 bg-red-500/10',
    purple: 'text-purple-400 bg-purple-500/10',
  };
  const colorClass = colors[color] || colors.blue;
  const textColor  = colorClass.split(' ')[0];
  const bgColor    = colorClass.split(' ')[1];

  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl p-3 sm:p-5 hover:border-gray-600 transition-all min-w-0">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[11px] sm:text-xs text-gray-400 font-medium mb-1 sm:mb-1.5 leading-tight">{label}</p>
          <p className={`text-lg sm:text-2xl font-black ${textColor}`}>{value ?? 0}</p>
        </div>
        <div className={`hidden sm:flex w-10 h-10 rounded-lg items-center justify-center flex-shrink-0 ${bgColor}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

export function Input({ label, error, className = '', type, ...props }) {
  // خانات كلمة المرور فيها زر عين لإظهار/إخفاء اللي انكتب
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  // كل حقول التاريخ بالنظام: تقويم النظام + كتابة باليد بدل تقويم المتصفح
  if (type === 'date') return <DateField label={label} error={error} className={className} {...props} />;

  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wide">{label}</label>}
      <div className="relative">
        <input
          type={isPassword && shown ? 'text' : type}
          className={`w-full bg-gray-800 border ${error ? 'border-red-500' : 'border-gray-700'} rounded-lg px-3 py-2.5 h-[42px] text-sm text-gray-100 outline-none focus:border-blue-500 transition-colors placeholder:text-gray-600 ${isPassword ? 'pl-10' : ''} ${type === 'time' ? 'block appearance-none min-w-full' : ''} ${className}`}
          {...props}
        />
        {isPassword && (
          <button type="button" onClick={() => setShown(s => !s)}
            title={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
            className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-gray-500 hover:text-gray-200">
            {shown ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

// ── المبالغ (سعر/ميزانية/راتب...) ───────────────────────────────
// 2500000 → "2,500,000" (فاصلة كل 3 خانات). القيمة اللي بتنحفظ بتضل رقم خام.
export const formatMoney = (n) => {
  if (n === '' || n === null || n === undefined || isNaN(Number(n))) return '';
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
};

// المساحة رقم. القديم ممكن يكون نص (مثل "205 - 285") فبينعرض زي ما انكتب
const isNumeric = (v) => v !== '' && !isNaN(Number(v));
export const formatArea = (p) => (isNumeric(p?.total_area_text ?? '') ? formatMoney(p.total_area_text) : p?.total_area_text) || (Number(p?.total_area) ? formatMoney(p.total_area) : '');

const toLatinDigits = (s) => String(s)
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٫]/g, '.');

// "1234567.5" → "1,234,567.5" (وهو عم ينكتب — بيحافظ على النقطة والكسور اللي انكتبت)
const groupDigits = (raw, typing = false) => {
  if (raw === '' || raw === null || raw === undefined) return '';
  let [int, dec] = String(raw).split('.');
  if (!typing && dec !== undefined && /^0+$/.test(dec) && String(raw).endsWith('.00')) dec = undefined;  // "2500000.00" من السيرفر
  const grouped = (int || '').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dec !== undefined ? `${grouped || '0'}.${dec}` : grouped;
};

// حقل مبلغ: بيعرض الفواصل وهو عم ينكتب، وبيرجّع onChange بنفس شكل حدث الـinput
// ({ target: { value: '2500000' } }) — يعني بيركب مكان <Input type="number"> بدون تغيير باقي الكود.
export function MoneyInput({ value, onChange, className = '', ...props }) {
  const ref = useRef(null);
  const caret = useRef(null);   // عدد الخانات قبل المؤشر — لنرجّعه لمكانه بعد التنسيق
  const typing = useRef(false);         // وهو عم يكتب ما منشيل ".00" (بيكون نص كتابة 1.005)
  const commaDecimal = useRef(false);   // الكسر بدأ بفاصلة كتبها المستخدم (603,45)

  const handleChange = (e) => {
    const el = e.target;
    typing.current = true;
    const pos = el.selectionStart ?? el.value.length;
    let text = el.value;
    const withoutTyped = text.slice(0, pos - 1) + text.slice(pos);

    // الفاصلة اللي بيكتبها المستخدم = كسر (الفواصل كل 3 خانات بتنضاف لحالها).
    // بنعرفها بالمقارنة مع المعروض، لأن المتصفحات ما بتبلّغ دايماً عن الحرف المكتوب.
    if (pos > 0 && /[,،]/.test(text[pos - 1]) && withoutTyped === display) {
      commaDecimal.current = !withoutTyped.includes('.');
      text = text.slice(0, pos - 1) + '.' + text.slice(pos);
    } else if ((e.nativeEvent?.inputType === 'insertFromPaste' || e.nativeEvent?.data?.length > 1) && !text.includes('.')) {
      text = text.replace(/[,،](\d{1,2})\s*$/, '.$1');
    }

    caret.current = toLatinDigits(text.slice(0, pos)).replace(/[^\d.]/g, '').length;

    let raw = toLatinDigits(text).replace(/[^\d.]/g, '');
    let dot = raw.indexOf('.');
    if (dot === -1) commaDecimal.current = false;
    // كتب الفواصل بنفسه (1,000): 3 خانات بعد الفاصلة يعني آلاف مش كسر
    if (dot !== -1 && commaDecimal.current && raw.length - dot - 1 > 2) {
      raw = raw.replace('.', '');
      caret.current -= 1;
      commaDecimal.current = false;
      dot = -1;
    }
    if (dot !== -1) raw = raw.slice(0, dot + 1) + raw.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    onChange?.({ target: { value: raw } });
  };

  const display = groupDigits(value, typing.current);

  useLayoutEffect(() => {
    const el = ref.current;
    if (caret.current === null || !el || document.activeElement !== el) return;
    let count = 0, pos = 0;
    while (pos < display.length && count < caret.current) {
      if (/[\d.]/.test(display[pos])) count++;
      pos++;
    }
    el.setSelectionRange(pos, pos);
    caret.current = null;
  }, [display]);

  return (
    <Input ref={ref} {...props} type="text" inputMode="decimal" dir="ltr" autoComplete="off"
      className={`text-right ${className}`} value={display} onChange={handleChange}
      onBlur={(e) => { typing.current = false; props.onBlur?.(e); }} />
  );
}

// رقم جوال: لازم يتعرض LTR — بصفحة RTL الأرقام المفصولة بمسافات (050 752 2442) بتنقلب لـ 2442 752 050
export function PhoneText({ value, className = '' }) {
  if (!value) return null;
  // بدون مسافات أو علامات مخفية
  const clean = String(value).replace(/[\s  -‏‪-  ⁦-⁩　﻿]+/g, '');
  return <bdi dir="ltr" className={`inline-block whitespace-nowrap ${className}`}>{clean}</bdi>;
}

export function ClearableSelect({ wrapperClassName = '', value, onChange, className = '', children, ...props }) {
  return (
    <div className={`relative ${wrapperClassName}`}>
      <select value={value} onChange={onChange} className={`${className} ${value ? 'pl-12' : ''}`} {...props}>
        {children}
      </select>
      {value && !props.disabled && (
        <button type="button" title="إلغاء الاختيار"
          onClick={() => onChange({ target: { value: '' } })}
          className="absolute left-7 top-1/2 -translate-y-1/2 text-gray-500 hover:text-red-400 transition-colors">
          <X size={13} />
        </button>
      )}
    </div>
  );
}

export function Select({ label, error, options = [], className = '', clearable = true, ...props }) {
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wide">{label}</label>}
      <div className="relative">
        <select
          className={`w-full bg-gray-800 border ${error ? 'border-red-500' : 'border-gray-700'} rounded-lg px-3 py-0 leading-normal h-[42px] text-sm text-gray-100 outline-none focus:border-blue-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${clearable && props.value && !props.disabled ? 'pl-14' : ''} ${className}`}
          {...props}
        >
          <option value="">اختر...</option>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {clearable && props.value && !props.disabled && (
          <button type="button" title="إلغاء هذا الفلتر"
            onClick={() => props.onChange?.({ target: { value: '' } })}
            className="absolute left-8 top-1/2 -translate-y-1/2 text-gray-500 hover:text-red-400 transition-colors">
            <X size={13} />
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

export function Textarea({ label, error, className = '', ...props }) {
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wide">{label}</label>}
      <textarea
        rows={3}
        className={`w-full bg-gray-800 border ${error ? 'border-red-500' : 'border-gray-700'} rounded-lg px-3 py-2.5 text-sm text-gray-100 outline-none focus:border-blue-500 transition-colors placeholder:text-gray-600 resize-none ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

// Modal — centered on desktop, bottom-sheet on mobile
export function Modal({ open, onClose, title, children, footer, width = 'max-w-lg', headerExtra, topBar }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className={`
        bg-gray-900 border border-gray-700 w-full ${width}
        rounded-t-2xl sm:rounded-2xl
        sm:mx-4
        max-h-[92vh] sm:max-h-[85vh]
        flex flex-col shadow-2xl
        animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200
      `}>
        <div className="relative flex items-center justify-between gap-3 p-4 sm:p-5 border-b border-gray-800">
          {/* drag handle on mobile */}
          <div className="absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 bg-gray-700 rounded-full sm:hidden" />
          <h3 className="text-base font-bold text-gray-100">{title}</h3>
          <div className="flex items-center gap-2">
            {headerExtra}
            <button
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 transition-colors"
            >✕</button>
          </div>
          {topBar}
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="p-3 sm:p-4 border-t border-gray-800 flex flex-wrap gap-2 pb-safe">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// اللابتوب جدول، والجوال بطاقات زي بطاقة المهتم: المهم ظاهر دايماً، والباقي بينفتح بالضغط.
// ترتيب البطاقة بينحسب لحاله من العناوين، و`card` بيحدده لما بدنا إشي معيّن:
// { title, line, media, badges, grid, wide, foot, actions, openLabel, flush } — كل قيمة عنوان عمود أو رقمه.
const phoneQuery = '(max-width: 639px)';
const subscribePhone = (cb) => {
  const m = window.matchMedia(phoneQuery);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
const useIsPhone = () => useSyncExternalStore(subscribePhone, () => window.matchMedia(phoneQuery).matches);

const flatCells = (children) => Children.toArray(children).flatMap(c => (isValidElement(c) && c.type === Fragment ? flatCells(c.props.children) : [c]));

export function Table({ headers, children, card = {} }) {
  const phone = useIsPhone();
  const rows = Children.map(children, row => isValidElement(row) ? cloneElement(row, { headers, card: phone ? card : null }) : row);
  if (phone) return <div className={`space-y-2.5 ${card.flush ? '' : 'p-2.5'}`}>{rows}</div>;
  return (
    <div className="overflow-x-auto -mx-0">
      <table className="w-full border-collapse min-w-max">
        <thead>
          <tr className="bg-gray-800/80">
            {headers.map((h, i) => (
              <th key={i} className="px-3 sm:px-4 py-3 text-right text-xs font-semibold text-gray-400 uppercase tracking-wide border-b border-gray-700 whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

// contact: رقم التواصل — بيضيف زر اتصال وواتساب على بطاقة الجوال
export function Tr({ children, onClick, headers, card, contact }) {
  if (card) return <RowCard cells={flatCells(children)} headers={headers} card={card} onClick={onClick} contact={contact} />;
  return (
    <tr
      onClick={onClick}
      className={`border-b border-gray-800 hover:bg-gray-800/50 transition-colors ${onClick ? 'cursor-pointer' : ''}`}
    >
      {children}
    </tr>
  );
}

const ACTION_HEADERS = ['إجراءات', 'تعديل', ''];
const ORDER_HEADERS  = ['#', 'م', ''];
const INTERACTIVE    = 'button,a,input,select,textarea,label';
// مقاسات خلية الجدول ما بتلزم بالبطاقة — بنخلي الألوان والخط بس
const cellTone = (c) => (c?.props?.className || '').split(/\s+/)
  .filter(x => !/^(max-w-|min-w-|w-|truncate$|text-(center|xs|sm)$|whitespace-|space-y-)/.test(x)).join(' ');
const waLink = (n) => {
  const d = String(n).replace(/\D/g, '');
  return `https://wa.me/${d.startsWith('966') ? d : d.startsWith('0') ? `966${d.slice(1)}` : `966${d}`}`;
};

function layoutOf(headers, card) {
  const at   = (k) => (typeof k === 'number' ? k : headers.indexOf(k));
  const list = (v) => [v ?? []].flat().map(at).filter(i => i >= 0);
  const all  = headers.map((_, i) => i);
  const title = card.title != null ? at(card.title) : all.find(i => !ORDER_HEADERS.includes(headers[i]));
  const media = card.media != null ? at(card.media) : headers.indexOf('#');
  const line  = card.line != null ? at(card.line) : -1;
  const badges = card.badges ? list(card.badges) : list('الحالة').filter(i => i !== title);
  const wide = list(card.wide);
  const foot = list(card.foot);
  const taken = new Set([title, media, line, ...badges, ...wide, ...foot, headers.indexOf('م'), ...list(card.grid)]);
  const actions = card.actions ? list(card.actions) : all.filter(i => ACTION_HEADERS.includes(headers[i]) && !taken.has(i));
  actions.forEach(i => taken.add(i));
  const left = all.filter(i => !taken.has(i));
  // جدول بأعمدة قليلة: كل إشي بيبين مرة وحدة، بلا فتح وإغلاق
  const small = !card.grid && !wide.length && left.length <= 3;
  const grid  = card.grid ? list(card.grid) : small ? left : left.slice(0, 2);
  return { title, media, line, badges, wide, foot, actions, grid, rest: left.filter(i => !grid.includes(i)) };
}

function RowCard({ cells, headers, card, onClick, contact }) {
  const [open, setOpen] = useState(false);
  const { title, media, line, badges, wide, foot, actions, grid, rest } = layoutOf(headers, card);
  const show = (i) => cells[i]?.props?.children;
  const collapsible = rest.length > 0 || wide.length > 0 || !!contact;
  const press = collapsible ? () => setOpen(o => !o) : onClick;
  const action = 'h-11 flex items-center justify-center gap-1.5 rounded-lg border border-gray-700 text-sm font-semibold text-gray-200 active:bg-gray-800';
  const buttons = actions.length > 0 && (
    <div className="flex items-center gap-1 shrink-0">{actions.map(i => <Fragment key={i}>{show(i)}</Fragment>)}</div>
  );
  const footer = foot.filter(i => !cells[i]?.props?.blank);
  return (
    <div className="rounded-xl border border-gray-700 bg-gray-900 overflow-hidden">
      <div className={`p-3 ${press ? 'cursor-pointer active:bg-gray-800/60' : ''}`}
        onClick={press && (e => { if (!e.target.closest(INTERACTIVE)) press(); })}>
        <div className="flex items-center gap-2">
          {media >= 0 && <div className="shrink-0">{show(media)}</div>}
          <div className="flex-1 min-w-0 break-words text-base font-bold text-gray-100 [&_p:first-child]:text-base [&_p:first-child]:font-bold [&_span]:text-inherit">{show(title)}</div>
          {!collapsible && buttons}
          {collapsible && (
            <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={open ? 'إغلاق التفاصيل' : 'فتح التفاصيل'} className="shrink-0 p-3 -m-3 text-gray-500">
              <ChevronDown size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
        {(line >= 0 || badges.length > 0) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-gray-300">
            {line >= 0 && <div className="min-w-0">{show(line)}</div>}
            <div className={`flex flex-wrap items-center gap-1.5 ${line >= 0 ? 'ms-auto' : ''}`}>{badges.map(i => <Fragment key={i}>{show(i)}</Fragment>)}</div>
          </div>
        )}
        {grid.length > 0 && (
          <dl className={`mt-2 grid gap-3 text-xs ${grid.length === 1 ? 'grid-cols-1' : grid.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {grid.map(i => (
              <div key={i} className="min-w-0">
                {headers[i] && <dt className="text-gray-500">{headers[i]}</dt>}
                <dd className={`mt-0.5 break-words text-gray-200 ${cellTone(cells[i])}`}>{show(i)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {footer.length > 0 && <div className="flex flex-wrap gap-2 border-t border-gray-700 p-3">{footer.map(i => <Fragment key={i}>{show(i)}</Fragment>)}</div>}
      {collapsible && open && (
        <div className="border-t border-gray-700 px-3 pb-3">
          <dl className="divide-y divide-gray-800">
            {rest.map(i => (
              <div key={i} className="flex items-center justify-between gap-3 py-2">
                <dt className="text-xs text-gray-500 shrink-0">{headers[i]}</dt>
                <dd className={`text-sm text-gray-200 text-left min-w-0 break-words ${cellTone(cells[i])}`}>{show(i)}</dd>
              </div>
            ))}
            {wide.map(i => (
              <div key={i} className="py-2">
                <dt className="text-xs text-gray-500">{headers[i]}</dt>
                <dd className={`mt-1 text-sm text-gray-200 min-w-0 break-words ${cellTone(cells[i])}`}>{show(i)}</dd>
              </div>
            ))}
          </dl>
          {onClick && <Btn onClick={onClick} className="w-full h-11 justify-center mt-2">{card.openLabel || 'فتح التفاصيل'}</Btn>}
          {contact && (
            <div className="grid grid-cols-2 gap-2 mt-2">
              <a href={`tel:${contact}`} className={action}><Phone size={15} /> اتصال</a>
              <a href={waLink(contact)} target="_blank" rel="noopener noreferrer" className={action}><MessageCircle size={15} /> واتساب</a>
            </div>
          )}
          {buttons && <div className="mt-2 flex justify-end">{buttons}</div>}
        </div>
      )}
    </div>
  );
}

export function Td({ children, className = '' }) {
  return <td className={`px-3 sm:px-4 py-3 text-sm text-gray-300 ${className}`}>{children}</td>;
}

export function Loading() {
  return (
    <div className="flex items-center justify-center h-40 sm:h-64">
      <Loader2 size={28} className="animate-spin text-blue-500" />
    </div>
  );
}

export function ErrorMsg({ message = 'حدث خطأ في تحميل البيانات' }) {
  return (
    <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
      <AlertCircle size={18} />{message}
    </div>
  );
}

export function Avatar({ name = '', size = 'md' }) {
  const safeName = name || '';
  const colors   = ['bg-blue-600', 'bg-brand-primary', 'bg-red-600', 'bg-purple-600', 'bg-teal-600', 'bg-blue-800'];
  const color    = safeName.length > 0 ? colors[safeName.charCodeAt(0) % colors.length] : colors[0];
  const sizes    = { sm: 'w-8 h-8 text-xs', md: 'w-10 h-10 text-sm', lg: 'w-14 h-14 text-base' };
  const initials = safeName.split(' ').slice(0, 2).map(w => w[0]).join('');
  return (
    <div className={`${sizes[size]} ${color} rounded-xl flex items-center justify-center font-bold text-white flex-shrink-0`}>
      {initials}
    </div>
  );
}

export function ProgressBar({ value = 0, max = 100 }) {
  const pct      = Math.min(100, Math.round((value / max) * 100));
  const barColor = pct >= 80 ? 'bg-red-500' : pct >= 50 ? 'bg-amber-500' : 'bg-blue-500';
  return (
    <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

// Card — accepts both `action` and `extra` as header slot
export function Card({ title, action, extra, children, className = '' }) {
  const headerSlot = action || extra;
  return (
    <div className={`bg-gray-800 border border-gray-700 rounded-xl overflow-hidden ${className}`}>
      {title && (
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-700">
          <h3 className="text-sm font-bold text-gray-100">{title}</h3>
          {headerSlot}
        </div>
      )}
      {children}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = 'بحث...' }) {
  return (
    <div className="flex items-center gap-2 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 flex-1 min-w-0 max-w-xs sm:max-w-xs">
      <span className="text-gray-500 text-sm flex-shrink-0">🔍</span>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="bg-transparent text-sm text-gray-200 outline-none w-full placeholder:text-gray-600"
      />
    </div>
  );
}

export function InfoRow({ label, value, valueClass = '' }) {
  return (
    <div className="flex justify-between items-start py-2.5 border-b border-gray-800 last:border-0 text-sm gap-3">
      <span className="text-gray-400 flex-shrink-0">{label}</span>
      <span className={`font-semibold text-gray-200 text-right ${valueClass}`}>{value ?? '—'}</span>
    </div>
  );
}

// شريحة عدّاد قابلة للضغط (فلتر): الاسم + العدد. الأصفار باهتة وبتنزل لآخر السطر
// ألوان شرائح العدّ — كلاسات كاملة حتى Tailwind يلقطها. الألوان بتنقلب لحالها بالوضع الفاتح
const COUNT_TONES = {
  blue:   { on: 'bg-blue-500/10 border-blue-500/40 hover:bg-blue-500/20',     num: 'bg-blue-500/25 text-blue-300',     act: 'bg-blue-600 border-blue-600 ring-blue-500/40' },
  green:  { on: 'bg-green-500/10 border-green-500/40 hover:bg-green-500/20',   num: 'bg-green-500/25 text-green-300',   act: 'bg-green-600 border-green-600 ring-green-500/40' },
  amber:  { on: 'bg-amber-500/10 border-amber-500/40 hover:bg-amber-500/20',   num: 'bg-amber-500/25 text-amber-300',   act: 'bg-amber-600 border-amber-600 ring-amber-500/40' },
  red:    { on: 'bg-red-500/10 border-red-500/40 hover:bg-red-500/20',         num: 'bg-red-500/25 text-red-300',       act: 'bg-red-600 border-red-600 ring-red-500/40' },
  purple: { on: 'bg-purple-500/10 border-purple-500/40 hover:bg-purple-500/20', num: 'bg-purple-500/25 text-purple-300', act: 'bg-purple-600 border-purple-600 ring-purple-500/40' },
  teal:   { on: 'bg-teal-500/10 border-teal-500/40 hover:bg-teal-500/20',      num: 'bg-teal-500/25 text-teal-300',     act: 'bg-teal-600 border-teal-600 ring-teal-500/40' },
  gray:   { on: 'bg-gray-500/10 border-gray-500/40 hover:bg-gray-500/20',      num: 'bg-gray-500/25 text-gray-200',     act: 'bg-gray-600 border-gray-600 ring-gray-500/40' },
};

// شريحة عدّ: اللي إلها عدد ملوّنة وواضحة، الصفر باهتة وآخر السطر، والمختارة لون كامل مع علامة صح
export function CountBox({ label, count, active, onClick, color = 'blue' }) {
  const empty = count === 0 && !active;
  const t = COUNT_TONES[color] || COUNT_TONES.blue;
  return (
    <button type="button" onClick={onClick} aria-pressed={!!active} style={{ order: empty ? 1 : 0 }}
      title={active ? 'اضغط لإلغاء الفلتر' : 'اضغط للفلترة على هالقيمة'}
      className={`inline-flex items-center gap-2 rounded-full border ps-3 pe-1.5 py-1 text-sm transition-all max-w-full
        focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400
        ${active
          ? `${t.act} text-white font-bold shadow-md ring-4`
          : empty
            ? 'border-dashed border-gray-700 text-gray-500 hover:text-gray-300'
            : `${t.on} text-gray-100 font-semibold`}`}>
      {active && <Check size={14} strokeWidth={3} className="shrink-0 -ms-0.5" />}
      <span className="truncate">{label}</span>
      <span className={`min-w-[1.75rem] text-center rounded-full px-1.5 py-0.5 text-xs font-black tabular-nums
        ${active ? 'bg-white/25 text-white' : empty ? 'text-gray-500' : t.num}`}>
        {count}
      </span>
    </button>
  );
}

// كرت عدّ مختصر: كل قيمة سطر برقمها وشريط تحتها (طول الشريط بالنسبة لأكبر قيمة بالكرت)
// الصفر ما بيظهر، والقوائم الطويلة بتنعرض أول 6 والباقي بضغطة
// total: لو انبعت بتنعرض النسبة منه جنب العدد
export function CountBars({ icon, title, items, isActive, onPick, total, emptyText = 'ما في أعداد' }) {
  const [all, setAll] = useState(false);
  const shown = items.filter(i => i.count > 0 || isActive(i));
  const max   = Math.max(1, total ?? 0, ...shown.map(i => i.count));
  const list  = all ? shown : shown.filter((i, n) => n < 6 || isActive(i));
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl p-2.5 min-w-0">
      <p className="flex items-center gap-1.5 px-1.5 pb-1.5 text-xs font-bold text-gray-300"><span className="text-blue-400">{icon}</span> {title}</p>
      {shown.length === 0 && <p className="px-1.5 py-1 text-xs text-gray-500">{emptyText}</p>}
      {list.map(i => {
        const on = isActive(i);
        return (
          <button key={i.id ?? i.label} type="button" onClick={() => onPick(i)} aria-pressed={on} title={on ? 'اضغط لإلغاء الفلتر' : `${i.label} — اضغط للفلترة`}
            className={`block w-full rounded-lg px-1.5 py-1 text-start transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400
              ${on ? 'bg-blue-600 text-white' : 'text-gray-200 hover:bg-gray-700/60'}`}>
            <span className="flex items-center justify-between gap-2 text-xs leading-5">
              <span className="flex items-center gap-1 min-w-0">{on && <Check size={12} strokeWidth={3} className="shrink-0" />}<span className="truncate">{i.label}</span></span>
              <span className="flex items-center gap-2 font-bold tabular-nums whitespace-nowrap"><bdi>{i.count}</bdi>{total > 0 && <bdi className={`font-semibold ${on ? '' : 'text-blue-400'}`}>{Math.round((i.count / total) * 1000) / 10}%</bdi>}</span>
            </span>
            <span className={`block h-1 rounded-full overflow-hidden ${on ? 'bg-white/30' : 'bg-gray-700'}`}>
              <span className={`block h-full rounded-full ${on ? 'bg-white' : 'bg-blue-500'}`} style={{ width: `${i.count ? Math.max(3, (i.count / max) * 100) : 0}%` }} />
            </span>
          </button>
        );
      })}
      {shown.length > 6 && (
        <button type="button" onClick={() => setAll(a => !a)} className="px-1.5 pt-1 text-xs text-blue-400 hover:underline">
          {all ? 'عرض أقل' : `عرض الكل (${shown.length})`}
        </button>
      )}
    </div>
  );
}

// سطر شرائح: العنوان على اليمين والشرائح جنبه (على الموبايل العنوان فوق)
// plain: بدون إطار — للاستخدام جوا BreakdownPanel
export function BoxSection({ icon, title, children, plain }) {
  return (
    <div className={`${plain ? 'py-3' : 'bg-gray-900/40 border border-gray-800 rounded-xl px-3 py-2.5'} flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3`}>
      <p className="text-xs font-bold text-gray-300 flex items-center gap-1.5 sm:w-28 shrink-0">{icon} {title}</p>
      <div className="flex flex-wrap gap-2 min-w-0">{children}</div>
    </div>
  );
}

// لوحة التوزيعات (البوكسات) — بتنفتح وبتتسكّر، والحالة بتنحفظ بالمتصفح.
// وهي مسكّرة بتبيّن الاختيارات الفعّالة منها كشرائح بتنشال بضغطة
export function BreakdownPanel({ title, hint, storageKey, active = [], onClearAll, defaultOpen = false, children }) {
  const [open, setOpen] = useState(() => { try { return (localStorage.getItem(storageKey) ?? (defaultOpen ? '1' : '0')) === '1'; } catch { return defaultOpen; } });
  const toggle = () => setOpen(o => { try { localStorage.setItem(storageKey, o ? '0' : '1'); } catch { /* ignore */ } return !o; });
  const bodyId = `${storageKey}-body`;
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl">
      <div className="flex items-center gap-2 p-2">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={bodyId}
          className="flex-1 min-w-0 flex items-center gap-3 rounded-lg px-2 py-2 text-start hover:bg-gray-700/40">
          <BarChart3 size={18} className="shrink-0 text-blue-400" />
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2 text-sm font-bold text-gray-100">
              {title}
              {active.length > 0 && <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] leading-none">{active.length}</span>}
            </span>
            {hint && <span className="block text-xs text-gray-500 mt-0.5">{open ? 'اضغط على أي رقم بيفلتر القائمة فيه' : hint}</span>}
          </span>
          <span className="hidden sm:inline text-xs font-semibold text-gray-400">{open ? 'إخفاء' : 'عرض'}</span>
          <ChevronDown size={18} className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {active.length > 0 && onClearAll && (
          <Btn size="sm" variant="outline" onClick={onClearAll} className="shrink-0"><X size={13}/> <span className="hidden sm:inline">مسح الاختيار</span></Btn>
        )}
      </div>
      {!open && active.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          {active.map(a => (
            <button key={a.key} type="button" onClick={a.onClear} title="شيل هالفلتر"
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 text-blue-400 ps-3 pe-2 py-1 text-xs font-semibold hover:bg-blue-500/25">
              <span className="text-gray-400 font-normal">{a.group}:</span> {a.label} <X size={12} />
            </button>
          ))}
        </div>
      )}
      <div id={bodyId} hidden={!open} className="border-t border-gray-700 px-4 divide-y divide-gray-700/60">{children}</div>
    </div>
  );
}

// صندوق الفلاتر — بينفتح وبيتسكّر بكل الشاشات، والحالة بتنحفظ لكل صفحة. وهو مسكّر بيبيّن عدد الفلاتر الفعّالة
// قسم كامل بينفتح وبيتسكّر — الحالة من برا حتى الصفحة تقدر تفتحه
export function SectionTab({ icon, title, badge, open, onToggle, children }) {
  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="w-full flex items-center gap-2 rounded-2xl px-4 py-3.5 text-start hover:bg-gray-800/60">
        <span className="shrink-0 text-blue-400">{icon}</span>
        <span className="flex-1 min-w-0 flex flex-wrap items-center gap-2 text-sm font-bold text-gray-100">{title}{badge}</span>
        <span className="hidden sm:inline text-xs font-semibold text-gray-400">{open ? 'إخفاء' : 'عرض'}</span>
        <ChevronDown size={18} className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-gray-800 p-4">{children}</div>}
    </div>
  );
}

export function FilterPanel({ activeCount = 0, onClear, children }) {
  const storageKey = `filters-open:${window.location.pathname}`;
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(storageKey) === '1'; } catch { return false; } });
  const toggle = () => { try { localStorage.setItem(storageKey, open ? '0' : '1'); } catch { /* ignore */ } setOpen(!open); };
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl">
      <div className="flex items-center gap-2 p-2">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls="filters-body"
          className="flex-1 min-w-0 flex items-center gap-3 rounded-lg px-2 py-2 text-start hover:bg-gray-700/40">
          <SlidersHorizontal size={18} className="shrink-0 text-blue-400" />
          <span className="flex-1 min-w-0 flex items-center gap-2 text-sm font-bold text-gray-100">
            الفلاتر
            {activeCount > 0 && <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] leading-none">{activeCount}</span>}
          </span>
          <span className="hidden sm:inline text-xs font-semibold text-gray-400">{open ? 'إخفاء' : 'عرض'}</span>
          <ChevronDown size={18} className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {activeCount > 0 && onClear && (
          <Btn size="sm" variant="outline" onClick={onClear} className="shrink-0"><X size={13}/> إلغاء الفلترة</Btn>
        )}
      </div>
      <div id="filters-body" hidden={!open} className="border-t border-gray-700 p-4">{children}</div>
    </div>
  );
}
