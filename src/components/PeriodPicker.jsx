import { useState } from 'react';
import { DateField } from './ui';

// اختيار الفترة (أسبوع، شهر...) — للوحتي ولوحتي (الملاك)
const isoDay = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : new Date(d).toLocaleDateString('en-CA')); // يوم جاهز بيضل زي ما هو
const back = (days, months = 0) => { const d = new Date(); if (months) { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() - months); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } d.setDate(d.getDate() - days); return isoDay(d); };
const PERIODS = [
  { key: 'all', label: 'الكل' },
  { key: 'week', label: 'أسبوع', from: () => back(6) },
  { key: 'month', label: 'شهر', from: () => back(0, 1) },
  { key: 'm3', label: '3 شهور', from: () => back(0, 3) },
  { key: 'm6', label: '6 شهور', from: () => back(0, 6) },
  { key: 'year', label: 'سنة', from: () => back(0, 12) },
  { key: 'custom', label: 'فترة محددة' },
];

// الفترة المختارة. inPeriod(تاريخ): بيرجّع إذا التاريخ ضمنها، و"الكل" بيقبل كل شي
export function usePeriod() {
  const [period, onPeriod] = useState('all');
  const [custom, onCustom] = useState(() => [back(0, 1), back(0)]);
  const [from, to] = period === 'custom' ? custom : [PERIODS.find(p => p.key === period).from?.(), null];
  const inPeriod = (date) => {
    if (period === 'all') return true;
    if (!date) return false;
    const day = isoDay(date);
    return (!from || day >= from) && (!to || day <= to);
  };
  return { period, onPeriod, custom, onCustom, inPeriod };
}

export function PeriodPicker({ period, onPeriod, custom, onCustom, note }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex max-w-full overflow-x-auto rounded-xl border border-gray-700 bg-gray-800 p-1" role="group" aria-label="الفترة">
        {PERIODS.map(p => (
          <button key={p.key} type="button" onClick={() => onPeriod(p.key)} aria-pressed={period === p.key}
            className={`whitespace-nowrap px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${period === p.key ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200'}`}>
            {p.label}
          </button>
        ))}
      </div>
      {period === 'custom' && (
        <div className="flex items-center gap-1.5">
          <div className="w-36"><DateField compact value={custom[0]} max={custom[1]} onChange={e => onCustom([e.target.value, custom[1]])} required /></div>
          <span className="text-gray-500 text-xs">←</span>
          <div className="w-36"><DateField compact value={custom[1]} min={custom[0]} onChange={e => onCustom([custom[0], e.target.value])} required /></div>
        </div>
      )}
      {period !== 'all' && <span className="text-xs text-gray-500">{note}</span>}
    </div>
  );
}
