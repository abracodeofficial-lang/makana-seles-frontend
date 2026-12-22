import { shortName } from '../../lib/shortName';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { AlertTriangle, CalendarDays, Download, Users, TrendingDown, Info, Pencil, Check, X } from 'lucide-react';
import { employeesApi, leaveRequestsApi } from '../../api/services';
import { Avatar, Badge, Btn, Card, Loading, Modal, SearchBox, StatCard, DateField } from '../../components/ui';

const fmt = (n) => (n === '∞' || n == null) ? '∞' : (Number.isInteger(Number(n)) ? String(n) : Number(n).toFixed(1));
const dmy = (iso) => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—';

// لون الشريط حسب المتبقي
const barColor = (b) => b.over_by > 0 ? 'bg-red-500' : b.usage_pct >= 70 ? 'bg-amber-500' : 'bg-green-500';

/** رصيد الإجازات لكل الموظفين — للمدراء والموارد البشرية */
export default function LeaveBalances() {
  const thisYear = new Date().getFullYear();
  const [year, setYear]       = useState(thisYear);
  const [search, setSearch]   = useState('');
  const [typeId, setTypeId]   = useState(null);
  const [filter, setFilter]   = useState('all');   // all | low | over | missing
  const [open, setOpen]       = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['leave-balances', year],
    queryFn:  () => leaveRequestsApi.balances(year).then(r => r.data.data),
  });

  const types = data?.types || [];
  // النوع الرئيسي بالبطاقة: المختار، وإلا أول نوع بالتناسب (السنوية)، وإلا أول نوع
  const mainTypeId = typeId ?? (types.find(t => t.prorate)?.id ?? types[0]?.id);
  const mainOf = (emp) => emp.balances.find(b => b.leave_type_id === mainTypeId);

  const employees = useMemo(() => {
    const q = search.trim();
    return (data?.employees || []).filter(e => {
      if (q && !`${e.full_name} ${e.employee_number} ${e.department || ''}`.includes(q)) return false;
      const m = e.balances.find(b => b.leave_type_id === mainTypeId);
      if (filter === 'low'     && !(m?.is_low)) return false;
      if (filter === 'over'    && !e.balances.some(b => b.over_by > 0)) return false;
      if (filter === 'missing' && e.hire_date) return false;
      return true;
    });
  }, [data, search, filter, mainTypeId]);

  const all = data?.employees || [];
  const totalUsed   = all.reduce((s, e) => s + (e.balances.find(b => b.leave_type_id === mainTypeId)?.used_days || 0), 0);
  const lowCount    = all.filter(e => e.balances.find(b => b.leave_type_id === mainTypeId)?.is_low).length;
  const missingHire = all.filter(e => !e.hire_date).length;

  const exportExcel = () => {
    if (!all.length) return;
    const summary = all.map(e => {
      const row = { 'الموظف': e.full_name, 'الرقم الوظيفي': e.employee_number, 'القسم': e.department || '—', 'تاريخ الالتحاق': e.hire_date ? dmy(e.hire_date) : 'غير مسجل' };
      e.balances.forEach(b => {
        row[`${b.type} - الرصيد`]  = b.total_days;
        row[`${b.type} - المسجلة`] = b.used_days;
        row[`${b.type} - المتبقي`] = b.remaining_days;
      });
      return row;
    });
    const details = all.flatMap(e => e.balances.flatMap(b => b.days.map((d, i) => ({
      'الموظف': e.full_name, 'الرصيد': b.type, 'م': i + 1, 'التاريخ': dmy(d.date), 'اليوم': d.weekday, 'نوع الإجازة': d.type, 'رقم الطلب': d.request_number,
    }))));
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(summary); ws1['!views'] = [{ RTL: true }];
    const ws2 = XLSX.utils.json_to_sheet(details.length ? details : [{ 'ملاحظة': 'ما في إجازات معتمدة بهالسنة' }]); ws2['!views'] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, ws1, 'ملخص الأرصدة');
    XLSX.utils.book_append_sheet(wb, ws2, 'تفاصيل الأيام');
    XLSX.writeFile(wb, `leave-balances-${year}.xlsx`);
    toast.success('تم التصدير');
  };

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-4">
      {/* أدوات */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex bg-gray-800 rounded-lg p-1">
            {[thisYear - 1, thisYear].map(y => (
              <button key={y} onClick={() => setYear(y)}
                className={`px-3 py-1.5 rounded-md text-sm font-semibold ${year === y ? 'bg-gray-700 text-gray-100' : 'text-gray-400 hover:text-gray-200'}`}>{y}</button>
            ))}
          </div>
          <div className="flex bg-gray-800 rounded-lg p-1 overflow-x-auto">
            {types.map(t => (
              <button key={t.id} onClick={() => setTypeId(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap ${mainTypeId === t.id ? 'bg-gray-700 text-gray-100' : 'text-gray-400 hover:text-gray-200'}`}>
                {t.name}
              </button>
            ))}
          </div>
        </div>
        <div className="lg:ms-auto flex items-center gap-2">
          <div className="w-full sm:w-64"><SearchBox value={search} onChange={setSearch} placeholder="اسم الموظف أو القسم..." /></div>
          <Btn variant="outline" onClick={exportExcel}><Download size={14} /> Excel</Btn>
        </div>
      </div>

      {/* ملخص */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button onClick={() => setFilter('all')} className="text-start"><StatCard label="الموظفين" value={all.length} icon={<Users size={18} />} color="blue" /></button>
        <div><StatCard label={`أيام مسجلة (${types.find(t => t.id === mainTypeId)?.name || ''})`} value={totalUsed} icon={<CalendarDays size={18} />} color="green" /></div>
        <button onClick={() => setFilter(filter === 'low' ? 'all' : 'low')} className="text-start"><StatCard label="رصيدهم قرّب يخلص (70%+)" value={lowCount} icon={<TrendingDown size={18} />} color="amber" /></button>
        <button onClick={() => setFilter(filter === 'missing' ? 'all' : 'missing')} className="text-start"><StatCard label="تاريخ الالتحاق ناقص" value={missingHire} icon={<AlertTriangle size={18} />} color="red" /></button>
      </div>
      {filter !== 'all' && (
        <p className="text-xs text-blue-400">
          فلتر: {{ low: 'رصيدهم قرّب يخلص', over: 'تجاوزوا الرصيد', missing: 'تاريخ الالتحاق ناقص' }[filter]} — <button className="underline" onClick={() => setFilter('all')}>عرض الكل</button>
        </p>
      )}
      {missingHire > 0 && filter !== 'missing' && (
        <p className="text-xs text-amber-400 flex items-center gap-1">
          <Info size={12} /> {missingHire} موظف بدون تاريخ تعاقد — رصيدهم محسوب كامل. افتح بطاقة الموظف وضيف التاريخ حتى ينحسب بالتناسب.
        </p>
      )}

      {/* بطاقات الموظفين */}
      {employees.length === 0 ? (
        <Card><p className="text-center text-sm text-gray-500 py-10">ما في موظفين بهالفلتر</p></Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {employees.map(e => {
            const m = mainOf(e);
            const others = e.balances.filter(b => b.leave_type_id !== mainTypeId);
            return (
              <button key={e.id} onClick={() => setOpen(e.id)}
                className="text-start bg-gray-800 border border-gray-700 hover:border-blue-500/50 rounded-xl p-4 transition-colors">
                <div className="flex items-center gap-3">
                  <Avatar name={shortName(e.full_name)} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-gray-100 truncate">{shortName(e.full_name)}</p>
                    <p className="text-xs text-gray-500 truncate">{e.department || '—'}{e.job_title ? ` · ${e.job_title}` : ''}</p>
                  </div>
                  {m && !m.unlimited && (
                    <div className="text-center shrink-0">
                      <p className={`text-2xl font-black leading-none ${m.over_by > 0 ? 'text-red-400' : m.is_low ? 'text-amber-400' : 'text-green-400'}`}>{fmt(m.remaining_days)}</p>
                      <p className="text-[10px] text-gray-500 mt-1">متبقي</p>
                    </div>
                  )}
                </div>

                {m && (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs text-gray-400 mb-1">
                      <span>{m.type}: {m.used_days} مسجلة من {fmt(m.total_days)}</span>
                      {m.prorated && <span className="text-blue-400">بالتناسب</span>}
                    </div>
                    {!m.unlimited && (
                      <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                        <div className={`h-full ${barColor(m)}`} style={{ width: `${Math.min(100, m.usage_pct)}%` }} />
                      </div>
                    )}
                    {m.over_by > 0 && <p className="text-xs text-red-400 mt-1">تجاوز الرصيد بـ {fmt(m.over_by)} يوم</p>}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {others.map(b => (
                    <span key={b.leave_type_id} className={`text-[11px] px-2 py-0.5 rounded-full border ${b.over_by > 0 ? 'border-red-500/50 text-red-300' : 'border-gray-700 text-gray-400'}`}>
                      {b.type}: {b.used_days}{b.unlimited ? '' : `/${fmt(b.total_days)}`}
                    </span>
                  ))}
                  {!e.hire_date && <span className="text-[11px] px-2 py-0.5 rounded-full border border-amber-500/50 text-amber-300">تاريخ الالتحاق ناقص</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {open && all.find(x => x.id === open) && <EmployeeLeaveSheet emp={all.find(x => x.id === open)} canEditHire year={year} initialTypeId={mainTypeId} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** سجل إجازات موظف لسنة — نفس فكرة شيت الإكسل */
export function EmployeeLeaveSheet({ emp, year, initialTypeId, onClose, canEditHire = false }) {
  const [typeId, setTypeId] = useState(initialTypeId);
  const b = emp.balances.find(x => x.leave_type_id === typeId) || emp.balances[0];
  if (!b) return null;

  return (
    <Modal open onClose={onClose} title={`سجل إجازات ${shortName(emp.full_name)} لسنة ${year}`} width="max-w-2xl">
      <div className="space-y-4">
        <div className="flex bg-gray-800 rounded-lg p-1 overflow-x-auto">
          {emp.balances.map(x => (
            <button key={x.leave_type_id} onClick={() => setTypeId(x.leave_type_id)}
              className={`flex-1 px-3 py-1.5 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap ${b.leave_type_id === x.leave_type_id ? 'bg-gray-700 text-gray-100' : 'text-gray-400'}`}>
              {x.type}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ['الرصيد السنوي (يوم)', fmt(b.total_days), 'text-gray-100'],
            ['أيام الإجازة المسجلة', b.used_days, 'text-blue-300'],
            ['الرصيد المتبقي (يوم)', fmt(b.remaining_days), b.over_by > 0 ? 'text-red-400' : 'text-green-400'],
          ].map(([label, val, cls]) => (
            <div key={label} className="rounded-xl bg-gray-800 border border-gray-700 p-3">
              <p className="text-[11px] text-gray-500">{label}</p>
              <p className={`text-2xl font-black mt-1 ${cls}`}>{val}</p>
            </div>
          ))}
        </div>

        <HireDateRow emp={emp} canEdit={canEditHire} />

        {b.explain && <p className="text-xs text-blue-300 bg-blue-500/10 border border-blue-500/20 rounded-lg px-3 py-2">🧮 {b.explain}</p>}
        {!emp.hire_date && b.prorated === false && !b.unlimited && (
          <p className="text-xs text-amber-400">تاريخ الالتحاق مش مسجل، فالرصيد محسوب كامل.</p>
        )}
        {b.includes?.length > 0 && <p className="text-xs text-gray-500">بيشمل كمان: {b.includes.join('، ')}</p>}
        {b.over_by > 0 && <Badge label={`تجاوز الرصيد بـ ${fmt(b.over_by)} يوم`} color="red" />}

        {b.days.length === 0 ? (
          <p className="text-center text-sm text-gray-500 py-6">ما في أيام مسجلة على هالرصيد بسنة {year}</p>
        ) : (
          <div className="rounded-xl border border-gray-700 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-800 text-gray-400 text-xs">
                <tr><th className="p-2 w-10">م</th><th className="p-2">التاريخ</th><th className="p-2">اليوم</th><th className="p-2">النوع</th><th className="p-2">الطلب</th></tr>
              </thead>
              <tbody>
                {b.days.map((d, i) => (
                  <tr key={d.date + i} className="border-t border-gray-700/60 text-center">
                    <td className="p-2 text-gray-500">{i + 1}</td>
                    <td className="p-2 font-mono" dir="ltr">{dmy(d.date)}</td>
                    <td className="p-2">{d.weekday}</td>
                    <td className="p-2 text-xs text-gray-400">{d.type}</td>
                    <td className="p-2 text-xs font-mono text-blue-400">{d.request_number}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] text-gray-500">الأيام المحسوبة أيام عمل بس — العطلة الأسبوعية ما بتنخصم. المصدر: طلبات الإجازة المعتمدة بالنظام.</p>
      </div>
    </Modal>
  );
}

const todayISO = () => new Date().toISOString().slice(0, 10);

/** تاريخ الالتحاق — عليه بينبني حساب الرصيد بالتناسب */
function HireDateRow({ emp, canEdit }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(emp.hire_date || '');
  const save = useMutation({
    mutationFn: (v) => employeesApi.updateHireDate(emp.id, v || null),
    onSuccess: (r) => {
      toast.success(r.data?.message || 'تم الحفظ');
      setEditing(false);
      qc.invalidateQueries({ queryKey: ['leave-balances'] });
      qc.invalidateQueries({ queryKey: ['employee-leave-balances'] });
    },
    onError: (e) => toast.error(e.response?.data?.errors?.hire_date?.[0] || e.response?.data?.message || 'تعذّر الحفظ'),
  });

  return (
    <div className="flex items-center gap-2 flex-wrap rounded-lg bg-gray-800/60 border border-gray-700 px-3 py-2 text-sm">
      <CalendarDays size={14} className="text-gray-400" />
      <span className="text-gray-400">تاريخ الالتحاق:</span>
      {editing ? (
        <>
          <div className="w-40"><DateField value={val} min="1950-01-01" max={todayISO()} onChange={(e) => setVal(e.target.value)} compact /></div>
          <button disabled={save.isPending} onClick={() => save.mutate(val)} className="p-1.5 rounded-md bg-green-600 hover:bg-green-500 text-white disabled:opacity-50" title="حفظ"><Check size={14} /></button>
          <button onClick={() => { setEditing(false); setVal(emp.hire_date || ''); }} className="p-1.5 rounded-md bg-gray-700 hover:bg-gray-600 text-gray-200" title="إلغاء"><X size={14} /></button>
        </>
      ) : (
        <>
          <span className={emp.hire_date ? 'font-mono text-gray-100' : 'text-amber-400'} dir="ltr">{emp.hire_date ? dmy(emp.hire_date) : 'غير مسجل'}</span>
          {canEdit && (
            <button onClick={() => setEditing(true)} className="ms-auto flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300">
              <Pencil size={12} /> {emp.hire_date ? 'تعديل' : 'إضافة'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
