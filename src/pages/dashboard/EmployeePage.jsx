import { shortName } from '../../lib/shortName';
import { useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { teamDashboardApi } from '../../api/services';
import useAuthStore from '../../store/authStore';
import { Avatar, DateField, Loading, ErrorMsg, Table, Tr, Td, Badge, PhoneText } from '../../components/ui';
import {
  PERIODS, fmt, money, lastSeen, DOT, commitment, CHANNEL_ICONS, Ring, Kpi, Cell, StageBar, Channels,
} from './TeamDashboard';
import {
  ArrowRight, Briefcase, UserCheck, Inbox, MapPin, Clock, Activity, ShieldCheck, Search, Handshake,
  CircleDot, History, CalendarCheck, AlertTriangle, LogIn, ExternalLink,
} from 'lucide-react';

const fmtDate = (s) => {
  if (!s) return '—';
  const d = new Date(s.length === 10 ? s + 'T00:00:00' : s);
  return isNaN(d) ? s : d.toLocaleDateString('ar-SA-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'short' });
};
const fmtTime = (s) => {
  const d = new Date(s);
  return isNaN(d) ? '' : d.toLocaleTimeString('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
};
const hhmm = (t) => (t ? String(t).slice(11, 16) || String(t).slice(0, 5) : '—');
const followTone = (d, today) => (!d ? null : d === today ? 'amber' : d < today ? 'red' : 'green');
const FOLLOW_LABEL = { amber: 'اليوم', red: 'متأخر', green: 'قادم' };
const ROLE_LABEL = { operation: 'عنده كأوبريشن', specialist: 'عنده كأخصائي', handed: 'سلّمه لأخصائي', moved: 'اشتغل عليه وانتقل لغيره' };
const AUDIT_ACTION = {
  created: ['أضاف', 'green'], updated: ['عدّل', 'blue'], deleted: ['حذف', 'red'], restored: ['استرجع', 'teal'],
  login: ['دخل النظام', 'gray'], logout: ['طلع من النظام', 'gray'],
};
const SUBJECT_LABEL = {
  Lead: 'مهتم', LeadRequest: 'طلب', Property: 'عقار', Owner: 'مالك', Employee: 'موظف', Visit: 'زيارة',
  Attendance: 'حضور', Leave: 'إجازة', LeaveRequest: 'طلب إجازة', Permission: 'إذن',
};

// أعمدة النشاط اليومي
function DailyBars({ days = [] }) {
  const max = Math.max(1, ...days.map(d => d.count));
  const many = days.length > 40;
  return (
    <div>
      <div className="flex items-end gap-[2px] h-24" dir="ltr">
        {days.map(d => (
          <div key={d.date} className="flex-1 min-w-[3px] h-full flex items-end group relative">
            <div className={`w-full rounded-t ${d.count ? 'bg-blue-500/70 group-hover:bg-blue-400' : 'bg-gray-700/60'}`}
              style={{ height: d.count ? `${Math.max(6, (d.count / max) * 100)}%` : '3px' }} />
            <span className="pointer-events-none absolute bottom-full mb-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 border border-gray-700 px-1.5 py-0.5 text-[10px] text-gray-200 opacity-0 group-hover:opacity-100 z-10">
              {fmtDate(d.date)}: {d.count}
            </span>
          </div>
        ))}
      </div>
      {!many && days.length > 1 && (
        <div className="flex justify-between text-[10px] text-gray-500 mt-1" dir="ltr">
          <span>{fmtDate(days[0].date)}</span><span>{fmtDate(days[days.length - 1].date)}</span>
        </div>
      )}
    </div>
  );
}

function RequestsTab({ items: allItems, today }) {
  // اللي انتقلت لأوبريشن تاني إلها فلتر لحالها وما بتنعد مع شغله الحالي
  const items = useMemo(() => allItems.filter(r => r.role !== 'moved'), [allItems]);
  const moved = useMemo(() => allItems.filter(r => r.role === 'moved'), [allItems]);
  const nav = useNavigate();
  const [f, setF] = useState('open');
  const [q, setQ] = useState('');
  const counts = useMemo(() => ({
    open:    items.filter(r => r.request_status !== 'مغلق').length,
    overdue: items.filter(r => r.request_status !== 'مغلق' && r.follow_up_date && r.follow_up_date < today).length,
    today:   items.filter(r => r.request_status !== 'مغلق' && r.follow_up_date === today).length,
    none:    items.filter(r => r.request_status !== 'مغلق' && !r.follow_up_date).length,
    closed:  items.filter(r => r.request_status === 'مغلق').length,
    all:     items.length,
    moved:   moved.length,
  }), [items, moved, today]);
  const FILTERS = [['open', 'مفتوحة'], ['overdue', 'متأخرة'], ['today', 'متابعة اليوم'], ['none', 'بلا متابعة'], ['closed', 'مغلقة'], ['all', 'الكل'], ...(moved.length ? [['moved', 'انتقلت لغيره']] : [])];
  const s = q.trim().toLowerCase();
  const rows = (f === 'moved' ? moved : items).filter(r => {
    const open = r.request_status !== 'مغلق';
    const ok = f === 'all' || f === 'moved' || (f === 'closed' ? !open : open && (
      f === 'open' || (f === 'overdue' && r.follow_up_date && r.follow_up_date < today) ||
      (f === 'today' && r.follow_up_date === today) || (f === 'none' && !r.follow_up_date)));
    if (!ok) return false;
    if (!s) return true;
    return [r.lead?.name, r.lead?.phone, r.lead?.lead_code, r.property?.property_code]
      .some(v => String(v || '').toLowerCase().includes(s));
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setF(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${f === k ? 'bg-blue-500/15 border-blue-500 text-blue-300' : 'border-gray-700 text-gray-400 hover:border-gray-600'}`}>
            {label} <span className="opacity-70">{counts[k]}</span>
          </button>
        ))}
        <div className="relative mr-auto w-full sm:w-60">
          <Search size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="اسم، جوال، أو كود عقار"
            className="w-full h-[34px] bg-gray-800 border border-gray-700 rounded-lg pr-8 pl-2 text-xs text-gray-200" />
        </div>
      </div>
      {rows.length === 0 ? <p className="text-sm text-gray-500 text-center py-8">ما في طلبات هون</p> : (
        <div className="space-y-2">
          {rows.map(r => {
            const tone = r.request_status === 'مغلق' ? null : followTone(r.follow_up_date, today);
            const NoteIcon = CHANNEL_ICONS[r.last_note?.channel] || History;
            return (
              <button key={r.id} type="button" onClick={() => nav(`/leads?open=${r.lead?.id}`)}
                className="w-full text-right bg-gray-800 border border-gray-700 hover:border-blue-500/60 rounded-xl p-3 transition-colors">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-bold text-gray-100">{r.lead?.name || 'بدون اسم'}</span>
                  <span className="text-xs text-gray-400" dir="ltr"><PhoneText value={r.lead?.phone} /></span>
                  {r.property && <span className="text-[11px] font-mono text-gray-300 bg-gray-900/60 rounded px-1.5 py-0.5" dir="ltr">{r.property.property_code}</span>}
                  <span className="text-[11px] text-gray-500">{ROLE_LABEL[r.role]}</span>
                  <span className="mr-auto flex items-center gap-1.5">
                    {r.request_status === 'مغلق' ? <Badge label="مغلق" color="gray" /> : (
                      <>
                        {r.role === 'operation' && r.operation_status && <Badge label={r.operation_status} color="blue" />}
                        {r.role !== 'operation' && r.specialist_stage && <Badge label={r.specialist_stage} color="purple" />}
                        {tone ? <Badge label={`${FOLLOW_LABEL[tone]} · ${fmtDate(r.follow_up_date)}`} color={tone} /> : <Badge label="بلا متابعة" color="amber" />}
                      </>
                    )}
                    {r.agreed_amount > 0 && <Badge label={`${money(r.agreed_amount)} ريال`} color="green" />}
                  </span>
                </div>
                {r.last_note && (
                  <p className="mt-1.5 text-xs text-gray-400 line-clamp-1 flex items-center gap-1.5">
                    <NoteIcon size={12} className="shrink-0" />
                    <span className="text-gray-500 shrink-0">{fmtDate(r.last_note.at)}:</span>
                    <span className="truncate">{r.last_note.body}</span>
                  </p>
                )}
                {r.role === 'moved' && r.operation && <p className="mt-1 text-[11px] text-teal-400">الأوبريشن هلق {r.operation}</p>}
                {r.role === 'handed' && r.specialist && <p className="mt-1 text-[11px] text-teal-400">صار عند {r.specialist}</p>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TimelineTab({ items }) {
  const nav = useNavigate();
  if (!items.length) return <p className="text-sm text-gray-500 text-center py-8">ما في نشاط بهالفترة</p>;
  const byDay = items.reduce((m, x) => { const d = new Date(x.at).toDateString(); (m[d] ||= []).push(x); return m; }, {});
  return (
    <div className="space-y-5">
      {Object.entries(byDay).map(([d, list]) => (
        <div key={d}>
          <p className="text-xs font-bold text-gray-300 mb-2 sticky top-0">{fmtDate(list[0].at)} <span className="text-gray-500 font-normal">· {list.length}</span></p>
          <div className="space-y-0">
            {list.map((x, i) => {
              const sys = x.type !== 'note';
              const Icon = sys ? CircleDot : (CHANNEL_ICONS[x.channel] || History);
              return (
                <div key={x.id} className="relative pr-7 pb-3">
                  {i < list.length - 1 && <span className="absolute right-[9px] top-5 bottom-0 w-px bg-gray-700" />}
                  <span className={`absolute right-0 top-0.5 w-[19px] h-[19px] rounded-full flex items-center justify-center border ${sys ? 'border-gray-600 text-gray-500' : 'border-blue-500/60 text-blue-300 bg-blue-500/10'}`}><Icon size={10} /></span>
                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-gray-500">
                    <span>{fmtTime(x.at)}</span>
                    {!sys && x.channel && <span>· {x.channel}</span>}
                    {x.lead && (
                      <button type="button" onClick={() => nav(`/leads?open=${x.lead.id}`)} className="text-gray-300 hover:text-blue-300 font-semibold">
                        · {x.lead.name || x.lead.lead_code}
                      </button>
                    )}
                    {x.property && <span dir="ltr" className="font-mono">{x.property.property_code}</span>}
                    {x.edited && <span className="text-amber-400">· معدّل</span>}
                  </div>
                  <p className={`text-sm mt-0.5 whitespace-pre-line ${sys ? 'text-gray-400' : 'text-gray-100'}`}>{x.body}</p>
                  {x.next_follow_up_date && <p className="text-[11px] text-gray-500 mt-0.5">المتابعة الجاية: {fmtDate(x.next_follow_up_date)}</p>}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function VisitsTab({ items }) {
  const nav = useNavigate();
  if (!items.length) return <p className="text-sm text-gray-500 text-center py-8">ما في زيارات بهالفترة</p>;
  const headers = ['التاريخ', 'الوقت', 'المهتم', 'العقار', 'الحالة', 'ملاحظات'];
  return (
    <Table headers={headers} card={{ title: 'المهتم', grid: ['التاريخ', 'الوقت', 'العقار'], wide: ['ملاحظات'], openLabel: 'فتح صفحة المهتم' }}>
      {items.map(v => (
        <Tr key={v.id} headers={headers} onClick={() => v.lead && nav(`/leads?open=${v.lead.id}`)}>
          <Td label="التاريخ">{fmtDate(String(v.visit_date).slice(0, 10))}</Td>
          <Td label="الوقت">{v.visit_time ? String(v.visit_time).slice(0, 5) : '—'}</Td>
          <Td label="المهتم"><span className="font-semibold text-gray-100">{v.lead?.name || '—'}</span></Td>
          <Td label="العقار"><span dir="ltr" className="font-mono text-xs">{v.property?.property_code || '—'}</span></Td>
          <Td label="الحالة"><Badge label={v.status || '—'} color={v.status === 'تمت' ? 'green' : ['ملغية', 'لم تتم'].includes(v.status) ? 'red' : 'amber'} /></Td>
          <Td label="ملاحظات"><span className="text-xs text-gray-400">{v.notes || '—'}</span></Td>
        </Tr>
      ))}
    </Table>
  );
}

function AttendanceTab({ a }) {
  const headers = ['اليوم', 'دخول', 'خروج', 'ساعات', 'الحالة', 'تأخير', 'تحديث اليوم'];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        <Cell label="أيام دوام" value={a.days} />
        <Cell label="ساعات" value={a.hours} />
        <Cell label="مرات تأخير" value={a.late} tone="amber" />
        <Cell label="دقائق تأخير" value={a.late_minutes} tone="amber" />
        <Cell label="غياب" value={a.absent} tone="red" />
        <Cell label="إجازة" value={a.leave} tone="blue" />
      </div>
      {!a.rows.length ? <p className="text-sm text-gray-500 text-center py-6">ما في سجل حضور بهالفترة</p> : (
        <Table headers={headers} card={{ grid: ['دخول', 'خروج', 'ساعات'], wide: ['تحديث اليوم'] }}>
          {a.rows.map(r => (
            <Tr key={r.date} headers={headers}>
              <Td label="اليوم">{fmtDate(r.date)}</Td>
              <Td label="دخول"><span dir="ltr">{hhmm(r.check_in)}</span></Td>
              <Td label="خروج"><span dir="ltr">{hhmm(r.check_out)}</span></Td>
              <Td label="ساعات">{r.worked_hours ?? '—'}</Td>
              <Td label="الحالة"><Badge label={r.status || '—'} color={r.status === 'متأخر' ? 'amber' : r.status === 'غياب' ? 'red' : r.status === 'إجازة' ? 'blue' : 'green'} /></Td>
              <Td label="تأخير">{r.late_minutes ? `${r.late_minutes} د` : '—'}</Td>
              <Td label="تحديث اليوم"><span className="text-xs text-gray-400 whitespace-pre-line">{r.daily_update || '—'}</span></Td>
            </Tr>
          ))}
        </Table>
      )}
    </div>
  );
}

function AuditTab({ items }) {
  if (!items.length) return <p className="text-sm text-gray-500 text-center py-8">ما في حركات مسجلة بهالفترة</p>;
  return (
    <div className="space-y-1.5">
      {items.map(x => {
        const [verb, tone] = AUDIT_ACTION[x.action] || [x.action, 'gray'];
        return (
          <div key={x.id} className="flex flex-wrap items-center gap-2 text-sm bg-gray-800 border border-gray-700 rounded-lg px-3 py-2">
            <Badge label={verb} color={tone} />
            <span className="text-gray-400 text-xs">{SUBJECT_LABEL[x.subject] || x.subject}</span>
            <span className="text-gray-100 font-semibold truncate max-w-[50%]">{x.label || `#${x.subject_id}`}</span>
            {x.fields.length > 0 && (
              <span className="text-[11px] text-gray-500 truncate max-w-full">
                {x.fields.map(c => (c.old != null || c.new != null)
                  ? `${c.label}: ${String(c.old ?? '—').slice(0, 30)} ← ${String(c.new ?? '—').slice(0, 30)}`
                  : c.label).join(' · ')}
              </span>
            )}
            <span className="mr-auto text-[11px] text-gray-500 whitespace-nowrap">{fmtDate(x.at)} · {fmtTime(x.at)}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function EmployeePage() {
  const limited = useAuthStore(s => s.limited);
  const params = useParams();
  const myId = useAuthStore(s => s.employee?.id);
  const mine = params.id === 'me' || String(params.id) === String(myId);
  const id = params.id === 'me' ? myId : params.id;
  const [period, setPeriod] = useState('month');
  const [custom, setCustom] = useState(() => PERIODS[2].range());
  const [tab, setTab] = useState('requests');
  const [from, to] = period === 'custom' ? custom : PERIODS.find(p => p.key === period).range();

  const { data, isLoading, isError, error, isFetching } = useQuery({
    queryKey: ['team-employee', id, from, to],
    queryFn: () => teamDashboardApi.employee(id, { from, to }).then(r => r.data.data),
    placeholderData: keepPreviousData,
  });

  if (isLoading) return <Loading />;
  if (isError || !data) return <div className="p-6"><ErrorMsg message={error?.response?.data?.message} /></div>;

  const e = data.employee;
  const op = data.operation, sp = data.specialist;
  const seen = lastSeen(e.last_activity);
  const showOp = !!(e.is_operation || op.open || op.new || op.active_owners);
  const showSp = !!(e.is_specialist || sp.open || sp.received);
  const tabs = [
    ['requests', 'الطلبات', Inbox, data.requests.length],
    ['timeline', 'سجل النشاط', Activity, data.timeline.length],
    ['visits', 'الزيارات', MapPin, data.visits.length],
    ['attendance', 'الحضور', Clock, data.attendance.days],
    ['audit', 'حركات النظام', ShieldCheck, data.audit.length],
  ];

  return (
    <div className={`p-4 sm:p-6 font-[Cairo] space-y-4 transition-opacity ${isFetching ? 'opacity-70' : ''}`} dir="rtl">
      {mine ? <p className="text-xs text-gray-400">صفحتي — كل شغلي بالنظام</p> : (
        <Link to="/" className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-gray-200"><ArrowRight size={14} /> رجوع لأداء الفريق</Link>
      )}

      {/* الهوية */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 flex flex-wrap items-center gap-4">
        <Avatar name={shortName(e.full_name)} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-black text-gray-100 flex flex-wrap items-center gap-2">
            {shortName(e.full_name)}
            {!e.active && <Badge label="غير نشط" color="red" />}
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">{[e.job_title, e.department].filter(Boolean).join(' · ')}</p>
          <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px]">
            {e.is_operation && <span className="flex items-center gap-1 rounded-full bg-blue-500/10 text-blue-300 px-2 py-0.5"><Briefcase size={11} /> أوبريشن{e.op_types.length ? `: ${e.op_types.join('، ')}` : ''}</span>}
            {e.is_specialist && <span className="flex items-center gap-1 rounded-full bg-purple-500/10 text-purple-300 px-2 py-0.5"><UserCheck size={11} /> أخصائي{e.sp_types.length ? `: ${e.sp_types.join('، ')}` : ''}</span>}
            <span className="flex items-center gap-1.5 text-gray-400"><span className={`w-1.5 h-1.5 rounded-full ${DOT[seen.tone]}`} /> آخر تحديث {seen.text}</span>
            {e.phone && <span className="text-gray-400" dir="ltr"><PhoneText value={e.phone} /></span>}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex bg-gray-900/50 border border-gray-700 rounded-lg p-1 overflow-x-auto">
            {PERIODS.map(p => (
              <button key={p.key} type="button" onClick={() => setPeriod(p.key)}
                className={`whitespace-nowrap px-2.5 py-1 rounded-md text-xs font-semibold ${period === p.key ? 'bg-gray-700 text-gray-100' : 'text-gray-400 hover:text-gray-200'}`}>{p.label}</button>
            ))}
          </div>
          {period === 'custom' && (
            <div className="flex items-center gap-1.5">
              <div className="w-36"><DateField compact value={custom[0]} max={custom[1]} onChange={ev => setCustom([ev.target.value, custom[1]])} required /></div>
              <span className="text-gray-500 text-xs">←</span>
              <div className="w-36"><DateField compact value={custom[1]} min={custom[0]} onChange={ev => setCustom([custom[0], ev.target.value])} required /></div>
            </div>
          )}
        </div>
      </div>

      {/* الأرقام */}
      <div className={`grid grid-cols-1 ${showOp && showSp ? 'lg:grid-cols-2' : ''} gap-3`}>
        {showOp && (
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-gray-200 flex items-center gap-1.5"><Briefcase size={14} className="text-blue-400" /> شغله كأوبريشن</p>
              <Ring value={commitment(op)} />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <Cell label="عنده" value={op.open} />
              <Cell label="اليوم" value={op.today} tone="amber" />
              <Cell label="متأخر" value={op.overdue} tone="red" />
              <Cell label="بلا متابعة" value={op.no_followup} tone="amber" />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <Cell label="جديد بالفترة" value={op.new} tone="blue" />
              <Cell label="سلّم لأخصائي" value={op.handed} tone="teal" />
              <Cell label="سكّر" value={op.closed} />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Cell label="مهتمون نشطون" value={op.active_leads} tone="blue" />
              <Cell label="ملاك نشطون" value={op.active_owners} tone="green" />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-400">
              مسؤول عن:
              {e.op_types.length ? e.op_types.map(t => <Badge key={t} label={t} color="gray" />) : <span className="text-gray-500">ما في أنواع عقارات مخصصة إله</span>}
            </div>
          </div>
        )}
        {showSp && (
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-gray-200 flex items-center gap-1.5"><UserCheck size={14} className="text-purple-400" /> شغله كأخصائي</p>
              <Ring value={commitment(sp)} />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <Cell label="عنده" value={sp.open} />
              <Cell label="اليوم" value={sp.today} tone="amber" />
              <Cell label="متأخر" value={sp.overdue} tone="red" />
              <Cell label="بلا متابعة" value={sp.no_followup} tone="amber" />
            </div>
            <StageBar stages={sp.stages} />
            <div className="grid grid-cols-3 gap-1.5">
              <Cell label="استلم بالفترة" value={sp.received} tone="blue" />
              <Cell label="زيارات" value={data.visits.length} tone="teal" />
              <Cell label="سكّر" value={sp.closed} />
            </div>
            {sp.booked > 0 && (
              <div className="flex items-center justify-between text-xs rounded-lg bg-green-500/10 text-green-300 px-3 py-1.5">
                <span className="flex items-center gap-1.5 font-semibold"><Handshake size={13} /> {sp.booked} بمرحلة الحجز</span>
                {sp.booked_amount > 0 && <span className="font-black">{money(sp.booked_amount)} ريال</span>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* النشاط اليومي + الحضور باختصار */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-gray-200 flex items-center gap-1.5"><Activity size={14} className="text-blue-400" /> نشاطه كل يوم</p>
            <Channels byChannel={data.activity.by_channel} total={data.activity.updates} />
          </div>
          <DailyBars days={data.activity.daily} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Kpi icon={<CalendarCheck size={16} />} label="أيام دوام" value={data.attendance.days} tone="green" />
          <Kpi icon={<AlertTriangle size={16} />} label="مرات تأخير" value={data.attendance.late} sub={data.attendance.late_minutes ? `${fmt(data.attendance.late_minutes)} دقيقة` : null} tone="amber" />
          <Kpi icon={<MapPin size={16} />} label="زيارات" value={data.visits.length} tone="teal" />
          <Kpi icon={<LogIn size={16} />} label="حركات بالنظام" value={data.audit.length} tone="purple" />
        </div>
      </div>

      {/* التفاصيل */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex bg-gray-800 border border-gray-700 rounded-lg p-1 overflow-x-auto max-w-full">
          {tabs.map(([k, label, Icon, n]) => (
            <button key={k} type="button" onClick={() => setTab(k)}
              className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-md text-sm font-semibold ${tab === k ? 'bg-gray-700 text-gray-100' : 'text-gray-400 hover:text-gray-200'}`}>
              <Icon size={14} /> {label} <span className="text-[11px] text-gray-500">{fmt(n)}</span>
            </button>
          ))}
        </div>
        <Link to={limited ? '/my-requests' : `/leads?${showSp && !showOp ? 'specialist_id' : 'employee_id'}=${e.id}&request_status=${encodeURIComponent('مفتوح')}`}
          className="mr-auto inline-flex items-center gap-1 text-xs text-gray-400 hover:text-blue-300"><ExternalLink size={13} /> {limited ? 'افتح لوحتي' : 'افتح طلباته بصفحة المهتمين'}</Link>
      </div>

      {tab === 'requests' && <RequestsTab items={data.requests} today={data.today} />}
      {tab === 'timeline' && <TimelineTab items={data.timeline} />}
      {tab === 'visits' && <VisitsTab items={data.visits} />}
      {tab === 'attendance' && <AttendanceTab a={data.attendance} />}
      {tab === 'audit' && <AuditTab items={data.audit} />}
    </div>
  );
}
