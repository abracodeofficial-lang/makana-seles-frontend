import { useState } from 'react';
import { shortName } from '../../lib/shortName';
import { OWNER_STAGES } from './ownerJourney';

const pill = (on) => `px-3 py-2 rounded-lg border text-sm font-semibold transition-colors disabled:cursor-default ${on
  ? 'border-blue-500 bg-blue-500/15 text-blue-300'
  : 'border-gray-700 text-gray-400 enabled:hover:border-blue-500 enabled:hover:text-gray-200'}`;

// فلتر رحلة البيع: المراحل الثلاث أزرار، والضغط على المختارة بيشيل الفلتر
export function OwnerStageFilter({ value, onChange }) {
  const current = String(value || '').split(':')[0];
  return (
    <div className="space-y-1 col-span-2 sm:col-span-1">
      <p className="text-xs font-semibold text-gray-400">رحلة البيع</p>
      <div role="group" aria-label="رحلة البيع" className="flex gap-2">
        {Object.keys(OWNER_STAGES).map(s => (
          <button key={s} type="button" aria-pressed={s === current} className={`${pill(s === current)} flex-1 h-[42px] !px-1`}
            onClick={() => onChange(s === current ? '' : s)}>{s}</button>
        ))}
      </div>
    </div>
  );
}

// رحلة البيع أزرار جنب بعض: المرحلة، وتحتها تفصيلها. onChange ممكن ترجّع Promise وبتتقفل الأزرار لحد ما يخلص الحفظ
export function OwnerStageSteps({ value, onChange, disabled, label = 'رحلة البيع', employee }) {
  const [saving, setSaving] = useState(false);
  const [stage, detail] = String(value || 'تواصل').split(':');
  const details = OWNER_STAGES[stage] || [];
  const pick = async (next) => {
    if (next === value || saving) return;
    setSaving(true);
    try { await onChange(next); } catch { /* الرسالة بتطلع من الـ interceptor */ } finally { setSaving(false); }
  };
  const off = disabled || saving;

  return (
    <div className="p-3 bg-gray-800 rounded-xl space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-gray-400">{label}</p>
        {employee && <p className="text-[11px] text-gray-500">الأوبريشن: {shortName(employee)}</p>}
      </div>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {Object.keys(OWNER_STAGES).map(s => (
          <button key={s} type="button" disabled={off} aria-pressed={s === stage} className={pill(s === stage)}
            onClick={() => s !== stage && pick(s === 'موافقة' ? 'موافقة:مراجعة' : s)}>{s}</button>
        ))}
      </div>
      {details.length > 0 && (
        <div role="group" aria-label={`تفصيل ${stage}`} className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-700">
          <span className="text-xs text-gray-500">{stage}:</span>
          {details.map(d => (
            <button key={d} type="button" disabled={off} aria-pressed={d === detail} className={pill(d === detail)}
              onClick={() => pick(`${stage}:${d}`)}>{d}</button>
          ))}
        </div>
      )}
    </div>
  );
}
