import { Plus, X } from 'lucide-react';
import { Btn, Input, MoneyInput } from '../../components/ui';
import { FLOOR_OPTIONS } from '../../lib/propertyDescription';

const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));

// نماذج الوحدات: كل نموذج إله مساحة ودور ومكونات وسعر
export function UnitModels({ value, onChange, error }) {
  const saved = Array.isArray(value) ? value : [];
  const rows  = saved.length ? saved : [{ name: 'A' }];
  const edit  = (i, key, v) => onChange(rows.map((r, x) => (x === i ? { ...r, [key]: v } : r)));
  const add   = () => {
    const used = rows.map(r => r.name);
    let i = 0;
    while (used.includes(letter(i))) i++;
    onChange([...rows, { name: letter(i) }]);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm font-bold text-gray-200">نماذج الوحدات</p>
      <datalist id="unit-model-floors">{FLOOR_OPTIONS.map(f => <option key={f} value={f} />)}</datalist>
      {rows.map((m, i) => (
        <div key={i} className="p-3 rounded-lg border border-gray-700 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-blue-400">نموذج {m.name || i + 1}</p>
            {rows.length > 1 && (
              <button type="button" title="حذف النموذج" aria-label={`حذف نموذج ${m.name || i + 1}`} onClick={() => onChange(rows.filter((_, x) => x !== i))}
                className="p-1.5 text-gray-500 hover:text-red-400"><X size={15} /></button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="اسم النموذج" maxLength={50} value={m.name || ''} onChange={e => edit(i, 'name', e.target.value)} />
            <Input label="الدور" list="unit-model-floors" maxLength={60} placeholder="اختار أو اكتب" value={m.floor || ''} onChange={e => edit(i, 'floor', e.target.value)} />
            <Input label="المساحة (م²)" type="number" min="0" step="0.01" placeholder="مثلاً 235.61" value={m.area || ''} onChange={e => edit(i, 'area', e.target.value)} />
            <MoneyInput label="السعر (ريال)" value={m.price || ''} onChange={e => edit(i, 'price', e.target.value)} />
          </div>
          <Input label="المكونات" maxLength={500} placeholder="صالة - مجلس - مطبخ - غرفتين نوم - 4 دورات مياه" value={m.contents || ''} onChange={e => edit(i, 'contents', e.target.value)} />
        </div>
      ))}
      {error && <p className="text-xs text-red-400">{error}</p>}
      {rows.length < 30 && <Btn type="button" size="sm" variant="outline" onClick={add}><Plus size={14} /> إضافة نموذج</Btn>}
    </div>
  );
}
