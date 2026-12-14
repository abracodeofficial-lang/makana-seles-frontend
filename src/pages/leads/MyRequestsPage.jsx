import { useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { leadRequestsApi } from '../../api/services';
import { PageHeader } from '../../components/layout/Layout';
import { StatCard, Loading, Badge, Modal, Btn, Select, Input } from '../../components/ui';
import { ClipboardList, CalendarClock, AlertTriangle, Trophy, MessageCircle, PenLine, Home, Send, GripVertical, ArrowLeftRight, Search, X, HelpCircle } from 'lucide-react';
import { LeadDetail, AddUpdateForm, AssignSpecialistModal, AgreedAmountModal } from './LeadsPage';
import { Tour, useTour } from '../../components/ui/Tour';

// الجولة التعريفية — بتطلع أول مرة، وبتنعاد من زر "جولة"
const TOUR_STEPS = [
  { title: 'أهلاً بشاشة طلباتي 👋', body: 'هون كل الطلبات اللي إنت مسؤول عنها، وكل شغلك اليومي بيصير من هالشاشة.\nخلينا نشوفها بدقيقة.' },
  { target: 'roles', title: 'أخصائي ولا أوبريشن؟', body: 'إذا إنت أوبريشن افتح تبويب "الأوبريشن"، وإذا أخصائي افتح "الأخصائي".\nإذا ما لقيت طلب، غالباً هو بالتبويب التاني.' },
  { target: 'stats', title: 'أرقامك', body: 'كم طلب مفتوح عندك، كم متابعة لازم تعملها اليوم، وكم متأخر.\nالهدف: "متأخرة" تضل صفر.' },
  { target: 'search', title: 'دوّر على أي طلب', body: 'اكتب اسم المهتم، أو كود العقار، أو رقم الجوال، والقائمة بتتصفّى فوراً.' },
  { target: 'followups', title: 'متابعاتي اليوم — ابدأ من هون كل يوم', body: '1. اكبس "واتساب" وكلّم العميل.\n2. اكبس "تحديث سريع" واختار الرد الجاهز (ما رد، بعتله التفاصيل، بدو يفكر...).\n3. اكبس "حفظ التحديث".\nبس هيك — الطلب بيطلع من القائمة وبيرجع بموعد المتابعة الجاية.' },
  { target: 'board', title: 'لوحة المراحل', body: 'كل عمود مرحلة، وكل كرت طلب. اكبس على الكرت لتشوف تفاصيله وسجله كامل.' },
  { target: 'move', title: 'نقل الطلب لمرحلة تانية', body: 'من قائمة "نقل لـ…" تحت الكرت اختار المرحلة الجديدة (أو اسحب الكرت على الكمبيوتر).\nلما يوصل "حجز" بتكتب المبلغ وبيوصل إشعار للمالية.' },
  { target: 'transfer', title: 'للمدير: نقل جماعي', body: 'إذا موظف استقال أو بدك توزّع الشغل، انقل كل طلباته لموظف تاني بكبسة وحدة.' },
  { target: 'tour-btn', title: 'خلصنا ✅', body: 'إذا نسيت شي، اكبس "جولة" هون بأي وقت وبتعيدها.' },
];

// شاشة "طلباتي" — لوحة مراحل (كانبان) للأخصائي وللأوبريشن + متابعاتي اليوم
const SPECIALIST_STAGES  = ['تواصل', 'معلومات واستفسارات', 'زيارة', 'إقناع', 'تفاوض', 'تفاهم', 'حجز'];
const OPERATION_COLUMNS  = ['بدون حالة', 'يبغى تواصل هاتفي', 'عنده استفسارات أكثر', 'اهتمام مبدئي', 'سُلّمت للأخصائي'];
const FOLLOW_COLOR = { اليوم: 'amber', متأخر: 'red', قادم: 'green' };

const waPhone = (p = '') => { const d = p.replace(/\D/g, ''); return d.startsWith('966') ? d : d.startsWith('0') ? '966' + d.slice(1) : '966' + d; };
const ago = (str) => {
  if (!str) return '';
  const mins = Math.floor((Date.now() - new Date(str).getTime()) / 60000);
  if (mins < 60) return mins <= 1 ? 'هلق' : `قبل ${mins} دقيقة`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'مبارح' : `قبل ${d} يوم`;
};
const fmtDay = (s) => s ? new Date(s).toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'short' }) : '';
const itemLabel = (it) => it.property ? (it.property.name || it.property.property_code) : 'طلب عام';
// بحث وحدة بكل شي: اسم المهتم، كوده، جواله، كود العقار أو اسمه
const norm = (s = '') => String(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
const digits = (s = '') => String(s).replace(/\D/g, '').replace(/^(966|0)/, '');
const matches = (it, q) => {
  if (!q) return true;
  const t = norm(q);
  const hay = norm([it.lead?.name, it.lead?.lead_code, it.property?.property_code, it.property?.name].join(' '));
  if (hay.includes(t)) return true;
  const d = digits(q);
  return d.length >= 4 && digits(it.lead?.phone).includes(d);
};
const columnOf = (it, role) => role === 'specialist'
  ? it.specialist_stage || 'تواصل'
  : it.handed_over ? 'سُلّمت للأخصائي' : (it.operation_status || 'بدون حالة');

function RequestCard({ it, role, onOpen, showOwner, columns, onMove }) {
  const late = it.follow_up_state === 'متأخر';
  const current = columnOf(it, role);
  // بدل السحب (صعب عالجوال): قائمة "نقل لـ…" بكل كرت
  const targets = (columns || []).filter(c => c !== current && c !== 'بدون حالة');
  const locked = role === 'operation' && it.handed_over;
  return (
    <div draggable onDragStart={e => { e.dataTransfer.setData('text/plain', String(it.id)); e.dataTransfer.effectAllowed = 'move'; }}
      onClick={() => onOpen(it)}
      className={`group p-3 rounded-xl bg-gray-900 border cursor-pointer select-none transition-all hover:-translate-y-0.5 hover:border-blue-500/60
        ${late ? 'border-red-500/50' : 'border-gray-700'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-gray-100 truncate">{it.lead?.name || 'بدون اسم'}</p>
          <p className="text-[11px] text-gray-500 font-mono" dir="ltr">{it.lead?.lead_code}</p>
        </div>
        <GripVertical size={14} className="text-gray-600 opacity-0 group-hover:opacity-100 shrink-0 mt-0.5" />
      </div>
      <p className="mt-1.5 text-xs text-gray-300 flex items-center gap-1 truncate"><Home size={11} className="text-blue-400 shrink-0" /> {itemLabel(it)}</p>
      {it.last_note && (
        <p className="mt-1.5 text-[11px] text-gray-400 leading-relaxed line-clamp-2">{it.last_note.body}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[10px] text-gray-500">
        <span>{it.last_note ? `${it.last_note.by || ''} · ${ago(it.last_note.at)}` : 'بدون تحديثات'}</span>
        {it.follow_up_date && <Badge label={`${it.follow_up_state} · ${fmtDay(it.follow_up_date)}`} color={FOLLOW_COLOR[it.follow_up_state]} />}
      </div>
      {showOwner && (
        <p className="mt-1.5 pt-1.5 border-t border-gray-800 text-[10px] text-gray-500">
          {role === 'specialist' ? `الأخصائي: ${it.broker_employee?.full_name || '—'}` : `الأوبريشن: ${it.operation_employee?.full_name || '—'}`}
          {role === 'operation' && it.handed_over && ` · سُلّم لـ ${it.broker_employee?.full_name || '—'}`}
        </p>
      )}
      {role === 'specialist' && it.specialist_stage === 'حجز' && it.agreed_amount && (
        <p className="mt-1.5 text-[11px] font-semibold text-green-300">{Number(it.agreed_amount).toLocaleString('en-US')} ريال</p>
      )}
      {onMove && !locked && targets.length > 0 && (
        <div className="mt-2 relative" data-tour="move" onClick={e => e.stopPropagation()}>
          <select value="" onChange={e => { if (e.target.value) onMove(it.id, e.target.value); }}
            className="w-full appearance-none text-[11px] font-semibold px-2 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-blue-300 text-center cursor-pointer hover:border-blue-500">
            <option value="">نقل لـ… ⇠</option>
            {targets.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

function Column({ title, items, role, onDrop, onOpen, showOwner, accent, columns }) {
  const [over, setOver] = useState(false);
  return (
    <div onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); const id = Number(e.dataTransfer.getData('text/plain')); if (id) onDrop(id, title); }}
      className={`w-[78vw] sm:w-64 snap-start shrink-0 flex flex-col rounded-2xl border transition-colors max-h-[70vh]
        ${over ? 'border-blue-500 bg-blue-500/5' : 'border-gray-800 bg-gray-800/40'}`}>
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-800">
        <p className={`text-xs font-bold ${accent || 'text-gray-200'}`}>{title}</p>
        <span className="text-[11px] min-w-[22px] text-center px-1.5 py-0.5 rounded-full bg-gray-900 text-gray-400">{items.length}</span>
      </div>
      <div className="p-2 space-y-2 overflow-y-auto flex-1">
        {items.length === 0
          ? <p className="text-[11px] text-gray-600 text-center py-6">اسحب طلب لهون</p>
          : items.map(it => <RequestCard key={it.id} it={it} role={role} onOpen={onOpen} showOwner={showOwner} columns={columns} onMove={onDrop} />)}
      </div>
    </div>
  );
}

// متابعاتي اليوم: المستحقة اليوم والمتأخرة — واتساب مباشر + تحديث سريع بدون فتح الملف
function FollowUps({ items, onOpen, onSaved }) {
  const [quick, setQuick] = useState(null);
  const [all, setAll]     = useState(false);
  const LIMIT = 5;
  if (!items.length) {
    return <p className="text-sm text-gray-500 py-4 text-center">ما في متابعات مستحقة اليوم 👌</p>;
  }
  return (
    <div className="divide-y divide-gray-800">
      {(all ? items : items.slice(0, LIMIT)).map(it => (
        <div key={it.id} className="py-3">
          <div className="flex flex-wrap items-center gap-3">
            <Badge label={it.follow_up_state === 'متأخر' ? `متأخر · ${fmtDay(it.follow_up_date)}` : 'اليوم'} color={FOLLOW_COLOR[it.follow_up_state]} />
            <button type="button" onClick={() => onOpen(it)} className="text-right min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-100 truncate">{it.lead?.name || 'بدون اسم'} <span className="text-xs font-normal text-gray-500">· {itemLabel(it)}</span></p>
              {it.last_note && <p className="text-xs text-gray-500 truncate">آخر شي: {it.last_note.body}</p>}
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              {it.lead?.phone && (
                <a href={`https://wa.me/${waPhone(it.lead.phone)}`} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-500 text-white text-xs font-bold">
                  <MessageCircle size={13} /> واتساب
                </a>
              )}
              <button type="button" onClick={() => setQuick(q => q === it.id ? null : it.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold
                  ${quick === it.id ? 'border-blue-500 text-blue-300 bg-blue-500/10' : 'border-gray-700 text-gray-300 hover:border-gray-600'}`}>
                <PenLine size={13} /> تحديث سريع
              </button>
            </div>
          </div>
          {quick === it.id && (
            <div className="mt-3">
              <AddUpdateForm requestId={it.id} onSaved={() => { setQuick(null); onSaved(); }} />
            </div>
          )}
        </div>
      ))}
      {items.length > LIMIT && (
        <button type="button" onClick={() => setAll(a => !a)} className="w-full pt-3 text-xs font-semibold text-blue-300 hover:text-blue-200">
          {all ? 'عرض أقل' : `عرض الكل (${items.length})`}
        </button>
      )}
    </div>
  );
}

export default function MyRequestsPage() {
  const qc = useQueryClient();
  const [role, setRole]           = useState('specialist');
  const [employeeId, setEmployee] = useState('');
  const [openLead, setOpenLead]   = useState(null);
  const [handover, setHandover]   = useState(null); // item
  const [booking, setBooking]     = useState(null); // item
  const [transfer, setTransfer]   = useState(false);
  const [search, setSearch]       = useState('');

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['lead-board', role, employeeId],
    queryFn:  () => leadRequestsApi.board({ role, employee_id: employeeId || undefined }).then(r => r.data),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const allItems = data?.data || [];
  const items   = search ? allItems.filter(it => matches(it, search)) : allItems;
  const stats   = data?.stats || {};
  const manager = data?.manager;
  const tour    = useTour('my-requests-v1', !isLoading);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['lead-board'] }); qc.invalidateQueries({ queryKey: ['leads'] }); };

  const move = useMutation({
    mutationFn: ({ fn, id, payload }) => fn(id, payload),
    onSuccess: (res) => { toast.success(res.data?.message || 'تم'); refresh(); },
    onError: (err) => {
      const errors = err.response?.data?.errors;
      if (errors) Object.values(errors).flat().forEach(e => toast.error(e));
    },
  });

  const onDrop = (id, column) => {
    const it = items.find(x => x.id === id);
    if (!it || columnOf(it, role) === column) return;
    if (role === 'specialist') {
      if (column === 'حجز') return setBooking(it);
      return move.mutate({ fn: leadRequestsApi.stage, id, payload: { specialist_stage: column } });
    }
    if (it.handed_over) return toast.error('الطلب مسلّم للأخصائي — مرحلته بتتغيّر من شاشة الأخصائي');
    if (column === 'سُلّمت للأخصائي') return setHandover(it);
    if (column === 'بدون حالة') return toast.error('اختار حالة من الأعمدة');
    move.mutate({ fn: leadRequestsApi.operationStatus, id, payload: { operation_status: column } });
  };

  const columns = role === 'specialist' ? SPECIALIST_STAGES : OPERATION_COLUMNS;
  const mineForFollow = items.filter(it => (role === 'specialist' ? it.handed_over : !it.handed_over)
    && (it.follow_up_state === 'اليوم' || it.follow_up_state === 'متأخر'));
  const showOwner = manager && !employeeId;

  return (
    <div>
      <PageHeader title="طلباتي" subtitle={role === 'specialist' ? 'الطلبات المسلّمة إلك حسب المرحلة — اسحب الكرت لتغيّر مرحلته' : 'طلباتك عند الأوبريشن — اسحب الكرت لتغيّر حالته أو لتسلّمه للأخصائي'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" data-tour="tour-btn" onClick={tour.start} title="جولة تعريفية بالشاشة"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm bg-gray-800 border border-gray-700 text-gray-300 hover:border-blue-500">
              <HelpCircle size={14} /> جولة
            </button>
            {manager && (
              <button type="button" data-tour="transfer" onClick={() => setTransfer(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm bg-gray-800 border border-gray-700 text-gray-200 hover:border-blue-500">
                <ArrowLeftRight size={14} /> نقل جماعي
              </button>
            )}
            {manager && (
              <select value={employeeId} onChange={e => setEmployee(e.target.value)}
                className="px-3 py-2 rounded-lg text-sm bg-gray-800 border border-gray-700 text-gray-200">
                <option value="">{role === 'specialist' ? 'كل الأخصائيين' : 'كل الأوبريشن'}</option>
                {(data?.employees || []).map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            )}
            <div data-tour="roles" className="flex p-1 rounded-xl bg-gray-800 border border-gray-700">
              {[['specialist', 'الأخصائي'], ['operation', 'الأوبريشن']].map(([k, label]) => (
                <button key={k} type="button" onClick={() => { setRole(k); setEmployee(''); }}
                  className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${role === k ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        } />

      <div className="p-4 sm:p-6 space-y-5">
        {isLoading ? <Loading /> : (
          <>
            <div data-tour="stats" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard label="طلبات مفتوحة" value={stats.open ?? 0} icon={<ClipboardList size={18} />} color="blue" />
              <StatCard label="متابعات اليوم" value={stats.today ?? 0} icon={<CalendarClock size={18} />} color="amber" />
              <StatCard label="متأخرة" value={stats.overdue ?? 0} icon={<AlertTriangle size={18} />} color="red" />
              <StatCard label={role === 'specialist' ? 'حجوزات هالشهر' : 'سلّمتها للأخصائي هالشهر'} value={stats.month ?? 0}
                icon={role === 'specialist' ? <Trophy size={18} /> : <Send size={18} />} color="green" />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div data-tour="search" className="relative flex-1 min-w-[240px] max-w-xl">
                <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="ابحث باسم المهتم أو كود العقار أو رقم الجوال..."
                  className="w-full pr-9 pl-9 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-sm text-gray-100 outline-none focus:border-blue-500 placeholder:text-gray-500" />
                {search && (
                  <button type="button" onClick={() => setSearch('')} title="مسح البحث"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-red-400"><X size={15} /></button>
                )}
              </div>
              {search && (
                <span className="text-xs text-gray-400">
                  {items.length ? `${items.length} طلب` : `ما في نتيجة هون — جرّب تبويب ${role === 'specialist' ? 'الأوبريشن' : 'الأخصائي'}${manager && employeeId ? ' أو "الكل"' : ''}`}
                </span>
              )}
            </div>

            <div data-tour="followups" className="rounded-2xl border border-gray-800 bg-gray-900 p-4">
              <p className="text-sm font-bold text-gray-100 mb-1 flex items-center gap-2"><CalendarClock size={16} className="text-amber-400" /> متابعاتي اليوم ({mineForFollow.length})</p>
              <FollowUps items={mineForFollow} onOpen={it => setOpenLead(it.lead.id)} onSaved={refresh} />
            </div>

            <div data-tour="board" className={`flex gap-3 overflow-x-auto snap-x snap-mandatory sm:snap-none pb-3 transition-opacity ${isFetching || move.isPending ? 'opacity-70' : ''}`}>
              {columns.map(col => (
                <Column key={col} title={col} role={role} onDrop={onDrop} showOwner={showOwner} columns={columns}
                  accent={col === 'حجز' ? 'text-green-300' : col === 'سُلّمت للأخصائي' ? 'text-purple-300' : undefined}
                  items={items.filter(it => columnOf(it, role) === col)}
                  onOpen={it => setOpenLead(it.lead.id)} />
              ))}
            </div>
          </>
        )}
      </div>

      {openLead && <LeadDetail id={openLead} nav={null} onClose={() => { setOpenLead(null); refresh(); }} />}
      {handover && (
        <AssignSpecialistModal requestId={handover.id} propertyTypeId={handover.property?.property_type_id}
          propertyTypeName={handover.property?.property_type?.name} currentId={null}
          onClose={() => setHandover(null)} onAssigned={() => { setHandover(null); refresh(); }} />
      )}
      <Tour steps={TOUR_STEPS} open={tour.open} onClose={tour.close} />
      {transfer && (
        <BulkTransferModal defaultFrom={employeeId} defaultRole={role}
          onClose={() => setTransfer(false)} onDone={() => { setTransfer(false); refresh(); }} />
      )}
      {booking && (
        <AgreedAmountModal defaultValue={booking.agreed_amount} loading={move.isPending} onClose={() => setBooking(null)}
          onConfirm={(amount) => move.mutate({ fn: leadRequestsApi.stage, id: booking.id, payload: { specialist_stage: 'حجز', agreed_amount: amount } },
            { onSuccess: () => setBooking(null) })} />
      )}
    </div>
  );
}

// نقل جماعي: كل الطلبات المفتوحة لموظف (كأوبريشن و/أو أخصائي) لموظف تاني — مثلاً لما حدا يستقيل
function BulkTransferModal({ defaultFrom, defaultRole, onClose, onDone }) {
  const { data, isLoading } = useQuery({
    queryKey: ['transfer-options'],
    queryFn:  () => leadRequestsApi.transferOptions().then(r => r.data.data),
  });
  const [from, setFrom]   = useState(defaultFrom ? String(defaultFrom) : '');
  const [to, setTo]       = useState('');
  const [roles, setRoles] = useState([defaultRole]);
  const [followUp, setFollowUp] = useState('');

  const src = (data?.sources || []).find(s => String(s.id) === from);
  const count = src ? roles.reduce((n, r) => n + (src[r]?.total || 0), 0) : 0;
  const overdue = src ? roles.reduce((n, r) => n + (src[r]?.overdue || 0), 0) : 0;
  const toggle = (r) => setRoles(rs => rs.includes(r) ? rs.filter(x => x !== r) : [...rs, r]);

  const run = useMutation({
    mutationFn: () => leadRequestsApi.bulkTransfer({
      from_employee_id: Number(from), to_employee_id: Number(to), roles, follow_up_date: followUp || null,
    }),
    onSuccess: (res) => { toast.success(res.data?.message || 'تم النقل'); onDone(); },
    onError: (err) => {
      const errors = err.response?.data?.errors;
      if (errors) Object.values(errors).flat().forEach(e => toast.error(e));
      else toast.error(err.response?.data?.message || 'فشل النقل');
    },
  });

  const toName = data?.targets?.find(t => String(t.id) === to)?.full_name;
  const canRun = from && to && from !== to && roles.length && count > 0;

  return (
    <Modal open onClose={onClose} title="نقل جماعي للطلبات"
      footer={<>
        <Btn onClick={() => run.mutate()} loading={run.isPending} disabled={!canRun}>
          <ArrowLeftRight size={13} /> نقل {count || ''} طلب{toName ? ` إلى ${toName}` : ''}
        </Btn>
        <Btn variant="ghost" onClick={onClose}>إلغاء</Btn>
      </>}>
      {isLoading ? <Loading /> : (
        <div className="space-y-4">
          <p className="text-xs text-gray-400 leading-relaxed">
            بينقل كل الطلبات <b>المفتوحة</b> من موظف لموظف تاني مع سجلاتها. كل طلب بينكتب بسجله إنه انتقل، والمستلم بيوصله إشعار واحد بالعدد.
          </p>

          <Select label="من الموظف" value={from} onChange={e => setFrom(e.target.value)} clearable={false}
            options={(data?.sources || []).map(s => ({
              value: String(s.id),
              label: `${s.full_name}${s.active ? '' : ' (غير نشط)'} — أوبريشن ${s.operation.total} · أخصائي ${s.specialist.total}`,
            }))} />

          <div className="space-y-1">
            <div className="text-xs font-semibold text-gray-400">الطلبات اللي هو فيها</div>
            <div className="grid grid-cols-2 gap-2">
              {[['operation', 'كأوبريشن'], ['specialist', 'كأخصائي']].map(([k, label]) => (
                <label key={k} className={`flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer text-sm ${roles.includes(k) ? 'border-blue-500 bg-blue-500/10 text-gray-100' : 'border-gray-700 text-gray-400'}`}>
                  <input type="checkbox" checked={roles.includes(k)} onChange={() => toggle(k)} />
                  <span>{label}</span>
                  {src && <span className="mr-auto text-xs">{src[k].total}{src[k].overdue ? <span className="text-red-400"> ({src[k].overdue} متأخر)</span> : ''}</span>}
                </label>
              ))}
            </div>
          </div>

          <Select label="إلى الموظف" value={to} onChange={e => setTo(e.target.value)} clearable={false}
            options={(data?.targets || []).filter(t => String(t.id) !== from).map(t => ({ value: String(t.id), label: t.full_name }))} />

          <Input label={`تاريخ متابعة جديد للمتأخرة (اختياري${overdue ? ` — ${overdue} طلب` : ''})`} type="date"
            value={followUp} onChange={e => setFollowUp(e.target.value)} />
          <p className="text-xs text-gray-500 -mt-2">إذا تركته فاضي، الطلبات المتأخرة بتضل متأخرة عند الموظف الجديد.</p>
        </div>
      )}
    </Modal>
  );
}
