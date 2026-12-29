import { shortName } from '../../lib/shortName';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { teamDashboardApi } from '../../api/services';
import { Avatar, DateField, Loading, ErrorMsg, Table, Tr, Td } from '../../components/ui';
import {
  Users, CalendarClock, AlertTriangle, Inbox, Send, CheckCircle2, Handshake, MessageSquareText,
  Phone, MessageCircle, MapPin, StickyNote, LayoutGrid, List, Briefcase, UserCheck, CalendarOff,
} from 'lucide-react';

// ── التواريخ والفترات
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const PERIODS = [
  { key: 'today', label: 'اليوم',        range: () => { const t = new Date(); return [iso(t), iso(t)]; } },
  { key: 'week',  label: 'آخر 7 أيام',   range: () => { const t = new Date(); const f = new Date(); f.setDate(t.getDate() - 6); return [iso(f), iso(t)]; } },
  { key: 'month', label: 'هالشهر',       range: () => { const t = new Date(); return [iso(new Date(t.getFullYear(), t.getMonth(), 1)), iso(t)]; } },
  { key: 'last',  label: 'الشهر الماضي', range: () => { const t = new Date(); return [iso(new Date(t.getFullYear(), t.getMonth() - 1, 1)), iso(new Date(t.getFullYear(), t.getMonth(), 0))]; } },
  { key: 'custom', label: 'فترة محددة' },
];

export const fmt = (n) => Number(n || 0).toLocaleString('en-US');
export const money = (n) => {
  const v = Number(n || 0);
  if (v >= 1e6) return `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}K`;
  return fmt(v);
};

// آخر نشاط: نص نسبي + لون (أخضر خلال يوم، أصفر خلال 3 أيام، أحمر أكتر)
export function lastSeen(at) {
  if (!at) return { text: 'ما كتب أي تحديث', tone: 'red' };
  const mins = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60000));
  const text = mins < 60 ? `قبل ${mins || 1} د` : mins < 1440 ? `قبل ${Math.round(mins / 60)} س` : `قبل ${Math.round(mins / 1440)} يوم`;
  return { text, tone: mins < 1440 ? 'green' : mins < 4320 ? 'amber' : 'red' };
}
export const DOT = { green: 'bg-green-400', amber: 'bg-amber-400', red: 'bg-red-400' };

// الالتزام = نسبة الطلبات المفتوحة اللي متابعتها مش متأخرة ومش فاضية
export const commitment = (e) => (e.open ? Math.round(((e.open - e.overdue - e.no_followup) * 100) / e.open) : null);
export const commitTone = (p) => (p == null ? 'gray' : p >= 80 ? 'green' : p >= 50 ? 'amber' : 'red');
export const TONE_TEXT = { green: 'text-green-400', amber: 'text-amber-400', red: 'text-red-400', gray: 'text-gray-500', blue: 'text-blue-400', purple: 'text-purple-400', teal: 'text-teal-400' };
const TONE_RING = { green: '#4ade80', amber: '#fbbf24', red: '#f87171', gray: '#6b7280' };

export const CHANNEL_ICONS = { 'اتصال': Phone, 'واتساب': MessageCircle, 'زيارة': MapPin, 'ملاحظة داخلية': StickyNote };
export const STAGE_COLORS = ['#60a5fa', '#a78bfa', '#fbbf24', '#2dd4bf', '#4ade80', '#fb923c', '#f472b6'];

export function Ring({ value }) {
  const tone = commitTone(value);
  const p = value ?? 0;
  const r = 20, c = 2 * Math.PI * r;
  return (
    <div className="relative w-14 h-14 shrink-0" title="الالتزام بالمتابعة: نسبة الطلبات المفتوحة اللي إلها متابعة بموعدها">
      <svg viewBox="0 0 48 48" className="w-14 h-14 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" stroke="currentColor" strokeWidth="5" className="text-gray-700" />
        {value != null && (
          <circle cx="24" cy="24" r={r} fill="none" stroke={TONE_RING[tone]} strokeWidth="5" strokeLinecap="round"
            strokeDasharray={`${(p / 100) * c} ${c}`} />
        )}
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center text-xs font-black ${TONE_TEXT[tone]}`}>
        {value == null ? '—' : `${p}%`}
      </span>
    </div>
  );
}

export function Kpi({ icon, label, value, sub, tone = 'blue' }) {
  const bg = { blue: 'bg-blue-500/10', green: 'bg-green-500/10', amber: 'bg-amber-500/10', red: 'bg-red-500/10', purple: 'bg-purple-500/10', teal: 'bg-teal-500/10' };
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl p-3 sm:p-4 flex items-center gap-3 min-w-0">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${bg[tone]} ${TONE_TEXT[tone]}`}>{icon}</div>
      <div className="min-w-0">
        <p className="text-[11px] text-gray-400 leading-tight truncate">{label}</p>
        <p className={`text-xl font-black leading-tight ${TONE_TEXT[tone] || 'text-gray-100'}`}>{fmt(value)}</p>
        {sub && <p className="text-[10px] text-gray-500 truncate">{sub}</p>}
      </div>
    </div>
  );
}

// رقم كبير بخانة صغيرة جوّا الكرت
export function Cell({ label, value, tone, hint, onClick }) {
  return (
    <div onClick={onClick ? (ev) => { ev.stopPropagation(); onClick(); } : undefined}
      className={`rounded-lg bg-gray-900/60 px-2 py-1.5 text-center min-w-0 ${onClick && value ? 'cursor-pointer hover:ring-1 hover:ring-gray-500' : ''}`} title={hint}>
      <p className={`text-lg font-black leading-tight ${value ? (TONE_TEXT[tone] || 'text-gray-100') : 'text-gray-600'}`}>{fmt(value)}</p>
      <p className="text-[10px] text-gray-500 leading-tight truncate">{label}</p>
    </div>
  );
}

export function Channels({ byChannel = {}, total }) {
  const entries = Object.entries(byChannel).sort((a, b) => b[1] - a[1]);
  return (
    <div className="flex items-center gap-2 flex-wrap text-[11px] text-gray-400">
      <span className="flex items-center gap-1 font-semibold text-gray-300"><MessageSquareText size={12} /> {fmt(total)} تحديث</span>
      {entries.map(([ch, c]) => {
        const Icon = CHANNEL_ICONS[ch] || StickyNote;
        return <span key={ch} className="flex items-center gap-0.5" title={ch}><Icon size={11} /> {c}</span>;
      })}
    </div>
  );
}

function PersonHead({ e }) {
  const seen = lastSeen(e.last_activity);
  return (
    <div className="flex items-center gap-3 min-w-0">
      <Avatar name={shortName(e.full_name)} />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-gray-100 truncate">
          {shortName(e.full_name)}
          {!e.active && <span className="mr-1.5 text-[10px] font-semibold text-red-400 bg-red-500/10 rounded px-1.5 py-0.5">غير نشط</span>}
        </p>
        <p className="text-[11px] text-gray-500 flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full ${DOT[seen.tone]}`} /> آخر تحديث {seen.text}
        </p>
      </div>
      <Ring value={commitment(e)} />
    </div>
  );
}

function OperationCard({ e, go }) {
  return (
    <div onClick={() => go()} title="افتح صفحة الموظف" className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3 hover:border-blue-500/60 cursor-pointer transition-colors">
      <PersonHead e={e} />
      <div className="grid grid-cols-4 gap-1.5">
        <Cell label="عنده" value={e.open} hint="طلبات مفتوحة لسا عند الأوبريشن" />
        <Cell label="اليوم" value={e.today} tone="amber" onClick={() => go({ follow_up_status: 'اليوم' })} />
        <Cell label="متأخر" value={e.overdue} tone="red" onClick={() => go({ follow_up_status: 'متأخر' })} />
        <Cell label="بلا متابعة" value={e.no_followup} tone="amber" hint="طلبات مفتوحة بدون تاريخ متابعة" />
      </div>
      <div className="flex items-center justify-between gap-2 text-xs rounded-lg border border-dashed border-gray-700 px-3 py-2">
        <span className="text-gray-400">بالفترة:</span>
        <span className="text-gray-200"><b className="text-blue-400">{fmt(e.new)}</b> جديد</span>
        <span className="text-gray-600">←</span>
        <span className="text-gray-200"><b className="text-teal-400">{fmt(e.handed)}</b> سلّم</span>
        <span className="text-gray-200"><b className="text-gray-300">{fmt(e.closed)}</b> سكّر</span>
        {e.handover_rate != null && <span className="text-[11px] text-teal-400 font-semibold">{e.handover_rate}%</span>}
      </div>
      {e.open > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(e.statuses || {}).filter(([, c]) => c).map(([s, c]) => (
            <span key={s} className="text-[10px] rounded-full bg-blue-500/10 text-blue-300 px-2 py-0.5">{s} · {c}</span>
          ))}
        </div>
      )}
      <Channels byChannel={e.by_channel} total={e.updates} />
    </div>
  );
}

export function StageBar({ stages = {} }) {
  const entries = Object.entries(stages);
  const total = entries.reduce((s, [, c]) => s + c, 0);
  if (!total) return <p className="text-[11px] text-gray-600">ما عنده طلبات مفتوحة</p>;
  return (
    <div className="space-y-1.5">
      <div className="flex h-2 rounded-full overflow-hidden bg-gray-700">
        {entries.map(([s, c], i) => c ? <div key={s} title={`${s}: ${c}`} style={{ width: `${(c / total) * 100}%`, background: STAGE_COLORS[i % STAGE_COLORS.length] }} /> : null)}
      </div>
      <div className="flex flex-wrap gap-x-2.5 gap-y-0.5">
        {entries.map(([s, c], i) => c ? (
          <span key={s} className="text-[10px] text-gray-400 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: STAGE_COLORS[i % STAGE_COLORS.length] }} />{s} {c}
          </span>
        ) : null)}
      </div>
    </div>
  );
}

function SpecialistCard({ e, go }) {
  return (
    <div onClick={() => go()} title="افتح صفحة الموظف" className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3 hover:border-blue-500/60 cursor-pointer transition-colors">
      <PersonHead e={e} />
      <div className="grid grid-cols-4 gap-1.5">
        <Cell label="عنده" value={e.open} />
        <Cell label="اليوم" value={e.today} tone="amber" onClick={() => go({ follow_up_status: 'اليوم' })} />
        <Cell label="متأخر" value={e.overdue} tone="red" onClick={() => go({ follow_up_status: 'متأخر' })} />
        <Cell label="بلا متابعة" value={e.no_followup} tone="amber" hint="طلبات مفتوحة بدون تاريخ متابعة" />
      </div>
      <StageBar stages={e.stages} />
      <div className="flex items-center justify-between gap-2 text-xs rounded-lg border border-dashed border-gray-700 px-3 py-2">
        <span className="text-gray-400">بالفترة:</span>
        <span className="text-gray-200"><b className="text-blue-400">{fmt(e.received)}</b> استلم</span>
        <span className="text-gray-200"><b className="text-teal-400">{fmt(e.visits)}</b> زيارة</span>
        <span className="text-gray-200"><b className="text-gray-300">{fmt(e.closed)}</b> سكّر</span>
      </div>
      {e.booked > 0 && (
        <div className="flex items-center justify-between text-xs rounded-lg bg-green-500/10 text-green-300 px-3 py-1.5">
          <span className="flex items-center gap-1.5 font-semibold"><Handshake size={13} /> {e.booked} بمرحلة الحجز</span>
          {e.booked_amount > 0 && <span className="font-black">{money(e.booked_amount)} ريال</span>}
        </div>
      )}
      <Channels byChannel={e.by_channel} total={e.updates} />
    </div>
  );
}

const SORTS = {
  open:     { label: 'الأكتر طلبات',  fn: (a, b) => b.open - a.open },
  overdue:  { label: 'الأكتر تأخير',  fn: (a, b) => b.overdue - a.overdue || b.open - a.open },
  activity: { label: 'الأكتر نشاط',   fn: (a, b) => b.updates - a.updates },
  commit:   { label: 'الأقل التزام',  fn: (a, b) => (commitment(a) ?? 101) - (commitment(b) ?? 101) },
};

function TeamTable({ rows, role, open }) {
  const op = role === 'operation';
  const headers = op
    ? ['الموظف', 'الالتزام', 'عنده', 'اليوم', 'متأخر', 'بلا متابعة', 'جديد', 'سلّم', 'سكّر', 'تحديثات', 'آخر تحديث']
    : ['الموظف', 'الالتزام', 'عنده', 'اليوم', 'متأخر', 'بلا متابعة', 'استلم', 'زيارات', 'حجز', 'سكّر', 'تحديثات', 'آخر تحديث'];
  return (
    <Table headers={headers} card={{ badges: ['الالتزام'], grid: ['عنده', 'اليوم', 'متأخر'], openLabel: 'فتح صفحة الموظف' }}>
      {rows.map(e => {
        const p = commitment(e); const seen = lastSeen(e.last_activity);
        return (
          <Tr key={e.id} headers={headers} onClick={() => open(e)}>
            <Td label="الموظف"><span className="flex items-center gap-2 font-semibold text-gray-100"><Avatar name={shortName(e.full_name)} size="sm" />{shortName(e.full_name)}</span></Td>
            <Td label="الالتزام"><span className={`font-black ${TONE_TEXT[commitTone(p)]}`}>{p == null ? '—' : `${p}%`}</span></Td>
            <Td label="عنده"><b>{fmt(e.open)}</b></Td>
            <Td label="اليوم"><span className={e.today ? 'text-amber-400 font-bold' : 'text-gray-600'}>{fmt(e.today)}</span></Td>
            <Td label="متأخر"><span className={e.overdue ? 'text-red-400 font-bold' : 'text-gray-600'}>{fmt(e.overdue)}</span></Td>
            <Td label="بلا متابعة"><span className={e.no_followup ? 'text-amber-400' : 'text-gray-600'}>{fmt(e.no_followup)}</span></Td>
            {op ? <>
              <Td label="جديد">{fmt(e.new)}</Td>
              <Td label="سلّم">{fmt(e.handed)}{e.handover_rate != null && <span className="text-[10px] text-teal-400 mr-1">{e.handover_rate}%</span>}</Td>
              <Td label="سكّر">{fmt(e.closed)}</Td>
            </> : <>
              <Td label="استلم">{fmt(e.received)}</Td>
              <Td label="زيارات">{fmt(e.visits)}</Td>
              <Td label="حجز"><span className={e.booked ? 'text-green-400 font-bold' : 'text-gray-600'}>{fmt(e.booked)}</span></Td>
              <Td label="سكّر">{fmt(e.closed)}</Td>
            </>}
            <Td label="تحديثات">{fmt(e.updates)}</Td>
            <Td label="آخر تحديث"><span className="flex items-center gap-1.5 text-xs text-gray-400 whitespace-nowrap"><span className={`w-1.5 h-1.5 rounded-full ${DOT[seen.tone]}`} />{seen.text}</span></Td>
          </Tr>
        );
      })}
    </Table>
  );
}

export default function TeamDashboard() {
  const [period, setPeriod] = useState('month');
  const [custom, setCustom] = useState(() => PERIODS[2].range());
  const [role, setRole] = useState('operation');
  const [view, setView] = useState('cards');
  const [sort, setSort] = useState('open');
  const navigate = useNavigate();
  // الضغط على الموظف بيفتح طلباته المفتوحة بصفحة المهتمين (ومع اليوم/متأخر بس هدول)
  const go = (e, extra = {}) => navigate('/leads?' + new URLSearchParams({
    [role === 'operation' ? 'employee_id' : 'specialist_id']: e.id, request_status: 'مفتوح', ...extra,
  }));

  const [from, to] = period === 'custom' ? custom : PERIODS.find(p => p.key === period).range();
  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ['team-dashboard', from, to],
    queryFn: () => teamDashboardApi.get({ from, to }).then(r => r.data.data),
    placeholderData: keepPreviousData,
    refetchInterval: 120000,
  });

  if (isLoading) return <Loading />;
  if (isError || !data) return <ErrorMsg />;

  const t = data.totals;
  const rows = [...(data[role] || [])].sort(SORTS[sort].fn);
  const Card = role === 'operation' ? OperationCard : SpecialistCard;

  return (
    <section className={`space-y-4 transition-opacity ${isFetching ? 'opacity-70' : ''}`}>
      {/* ① الفترة */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black text-gray-100 flex items-center gap-2"><Users size={18} className="text-blue-400" /> أداء فريق المبيعات</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-gray-800 border border-gray-700 rounded-lg p-1 overflow-x-auto">
            {PERIODS.map(p => (
              <button key={p.key} type="button" onClick={() => setPeriod(p.key)}
                className={`whitespace-nowrap px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${period === p.key ? 'bg-gray-700 text-gray-100' : 'text-gray-400 hover:text-gray-200'}`}>
                {p.label}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <div className="flex items-center gap-1.5">
              <div className="w-36"><DateField compact value={custom[0]} max={custom[1]} onChange={e => setCustom([e.target.value, custom[1]])} required /></div>
              <span className="text-gray-500 text-xs">←</span>
              <div className="w-36"><DateField compact value={custom[1]} min={custom[0]} onChange={e => setCustom([custom[0], e.target.value])} required /></div>
            </div>
          )}
        </div>
      </div>

      {/* ② ملخص الفريق */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        <Kpi icon={<Inbox size={17} />} label="طلبات مفتوحة" value={t.open} sub={`أوبريشن ${fmt(t.with_op)} · أخصائي ${fmt(t.with_sp)}`} tone="blue" />
        <Kpi icon={<CalendarClock size={17} />} label="متابعات اليوم" value={t.today} tone="amber" />
        <Kpi icon={<AlertTriangle size={17} />} label="متابعات متأخرة" value={t.overdue} tone="red" />
        <Kpi icon={<Briefcase size={17} />} label="طلبات جديدة" value={t.new} sub="بالفترة" tone="purple" />
        <Kpi icon={<Send size={17} />} label="انسلمت لأخصائي" value={t.handed} sub="بالفترة" tone="teal" />
        <Kpi icon={<CheckCircle2 size={17} />} label="طلبات انسكّرت" value={t.closed} sub="بالفترة" tone="blue" />
        <Kpi icon={<Handshake size={17} />} label="بمرحلة الحجز" value={t.booked} tone="green" />
        <Kpi icon={<MessageSquareText size={17} />} label="تحديثات مكتوبة" value={t.updates} sub="بالفترة" tone="purple" />
      </div>

      {/* ③ الاختيار والترتيب */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex bg-gray-800 border border-gray-700 rounded-lg p-1">
          {[['operation', 'الأوبريشن', Briefcase], ['specialist', 'الأخصائيين', UserCheck]].map(([k, label, Icon]) => (
            <button key={k} type="button" onClick={() => setRole(k)}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-semibold transition-colors ${role === k ? 'bg-gray-700 text-gray-100' : 'text-gray-400 hover:text-gray-200'}`}>
              <Icon size={14} /> {label} <span className="text-[11px] text-gray-500">{(data[k] || []).length}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <select value={sort} onChange={e => setSort(e.target.value)}
            className="h-[34px] bg-gray-800 border border-gray-700 rounded-lg text-xs text-gray-200 px-2">
            {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
          <div className="flex bg-gray-800 border border-gray-700 rounded-lg p-1">
            {[['cards', LayoutGrid, 'كروت'], ['table', List, 'جدول']].map(([k, Icon, title]) => (
              <button key={k} type="button" title={title} onClick={() => setView(k)}
                className={`p-1.5 rounded-md ${view === k ? 'bg-gray-700 text-gray-100' : 'text-gray-500 hover:text-gray-200'}`}><Icon size={15} /></button>
            ))}
          </div>
        </div>
      </div>

      {/* ④ الموظفين */}
      {rows.length === 0 ? (
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-8 text-center text-gray-500 text-sm flex flex-col items-center gap-2">
          <CalendarOff size={22} /> ما في موظفين بهالقسم لهلق — خصّصهم من الإعدادات
        </div>
      ) : view === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3">
          {rows.map(e => <Card key={e.id} e={e} go={(extra) => extra ? go(e, extra) : navigate(`/team/${e.id}`)} />)}
        </div>
      ) : (
        <TeamTable rows={rows} role={role} open={(e) => navigate(`/team/${e.id}`)} />
      )}

      <p className="text-[11px] text-gray-500 leading-relaxed">
        <b className="text-gray-400">الالتزام</b> = نسبة الطلبات المفتوحة اللي إلها متابعة بموعدها (مش متأخرة ومش فاضية).
        النقطة جنب الاسم: <span className="text-green-400">أخضر</span> كتب تحديث آخر 24 ساعة، <span className="text-amber-400">أصفر</span> آخر 3 أيام، <span className="text-red-400">أحمر</span> أكتر.
        الأرقام "بالفترة" حسب الفترة المختارة، والباقي هو الوضع الحالي.
      </p>
    </section>
  );
}
