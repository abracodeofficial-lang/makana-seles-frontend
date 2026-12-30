import { usePriceCategories } from '../../lib/usePriceCategories';
import { useDirections } from '../../lib/useDirections';
import { useOpenParam } from '../../lib/useOpenParam';
import { shortName } from '../../lib/shortName';
import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { leadRequestsApi, leadsApi, lookupApi } from '../../api/services';
import { PageHeader } from '../../components/layout/Layout';
import { Loading, Badge, Modal, Btn, Select, Input, BreakdownPanel, CountBars, FilterPanel, SectionTab, Table, Tr, Td, PhoneText, DateField } from '../../components/ui';
import { Plus, Pencil, ClipboardList, CalendarClock, Trophy, MessageCircle, PenLine, Send, GripVertical, ArrowLeftRight, Search, X, HelpCircle, Star, SearchCheck, KanbanSquare, Users, Check, MapPin, UserCheck } from 'lucide-react';
import { useInterestLevels, withCurrentLevel } from '../../lib/useInterestLevels';
import useAuthStore from '../../store/authStore';
import { LeadDetail, LeadForm, AddUpdateForm, AssignSpecialistModal, AgreedAmountModal, STATUS_COLOR, APPLICANT_COLOR, formatDate, SPECIALIST_STAGES, APPLICANT_TYPES } from './LeadsPage';
import { Tour, useTour } from '../../components/ui/Tour';

// الجولة التعريفية — بتطلع أول مرة، وبتنعاد من زر "جولة"
const TOUR_STEPS = [
  { title: 'أهلاً بشاشة لوحتي 👋', body: 'هون كل الطلبات اللي إنت مسؤول عنها، وكل شغلك اليومي بيصير من هالشاشة.\nخلينا نشوفها بدقيقة.' },
  { target: 'roles', title: 'أخصائي ولا أوبريشن؟', body: 'إذا إنت أوبريشن افتح تبويب "الأوبريشن"، وإذا أخصائي افتح "الأخصائي".\nإذا ما لقيت طلب، غالباً هو بالتبويب التاني.' },
  { target: 'stats', title: 'أرقامك', body: 'كم طلب عندك، وكم منهم مهتم، وكم تحوّل للمبيعات، وكم انباع — بالعدد والنسبة.\nاكبس على أي بطاقة وبيطلعولك عملاءها بجدول "عملائي" تحت.' },
  { target: 'search', title: 'دوّر على أي طلب', body: 'اكتب اسم المهتم، أو كود العقار، أو رقم الجوال، والقائمة بتتصفّى فوراً.' },
  { target: 'clients', title: 'عملائي', body: 'جدول بكل العملاء التابعين إلك، المفتوح والمغلق، وفوقه الفلاتر. اكبس على أي سطر لتفتح تفاصيله.' },
  { target: 'add-lead', title: 'إضافة مهتم جديد', body: 'أي عميل جديد بتضيفه من هون. وللتعديل اكبس القلم بجدول "عملائي"، وللحذف افتح تفاصيل المهتم.' },
  { target: 'followups', title: 'متابعة اليوم — ابدأ من هون كل يوم', body: '1. اكبس "واتساب" وكلّم العميل.\n2. اكبس "تحديث سريع" واكتب شو صار مع العميل.\n3. اكبس "حفظ التحديث".\nبس هيك — الطلب بيطلع من القائمة وبيرجع بموعد المتابعة الجاية.' },
  { target: 'visits', title: 'الزيارات المجدولة', body: 'زيارات اليوم والقادمة لعملائك. بعد الزيارة حدد إذا "تمت" أو "لم تتم"، وإلا بتصير متأخرة لما يعدّي موعدها.' },
  { target: 'board', title: 'رحلة العملاء', body: 'كل عمود مرحلة، وكل كرت طلب. اكبس على الكرت لتشوف تفاصيله وسجله كامل.' },
  { target: 'move', title: 'نقل الطلب لمرحلة تانية', body: 'من قائمة "نقل لـ…" تحت الكرت اختار المرحلة الجديدة (أو اسحب الكرت على الكمبيوتر).\nلما يوصل "حجز" بتكتب المبلغ وبيوصل إشعار للمالية.\nإذا إنت أوبريشن، زر "تسليم لأخصائي" على نفس الكرت.' },
  { target: 'transfer', title: 'للمدير: نقل جماعي', body: 'إذا موظف استقال أو بدك توزّع الشغل، انقل كل طلباته لموظف تاني بكبسة وحدة.' },
  { target: 'tour-btn', title: 'خلصنا ✅', body: 'إذا نسيت شي، اكبس "جولة" هون بأي وقت وبتعيدها.' },
];

// شاشة "لوحتي": داش بورد ← متابعة اليوم ← الزيارات المجدولة ← رحلة العملاء (كانبان) ← عملائي (جدول)
export const FOLLOW_COLOR = { اليوم: 'amber', متأخر: 'red', قادم: 'green' };

export const waPhone = (p = '') => { const d = p.replace(/\D/g, ''); return d.startsWith('966') ? d : d.startsWith('0') ? '966' + d.slice(1) : '966' + d; };
export const ago = (str) => {
  if (!str) return '';
  const mins = Math.floor((Date.now() - new Date(str).getTime()) / 60000);
  if (mins < 60) return mins <= 1 ? 'هلق' : `قبل ${mins} دقيقة`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'مبارح' : `قبل ${d} يوم`;
};
export const fmtDay = (s) => s ? new Date(s).toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'short' }) : '';
// بحث وحدة بكل شي: اسم المهتم، كوده، جواله، كود العقار أو اسمه
export const norm = (s = '') => String(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
export const digits = (s = '') => String(s).replace(/\D/g, '').replace(/^(966|0)/, '');
const matches = (it, q) => {
  if (!q) return true;
  const t = norm(q);
  const hay = norm([it.lead?.name, it.lead?.lead_code, it.property?.property_code, it.property?.name].join(' '));
  if (hay.includes(t)) return true;
  const d = digits(q);
  return d.length >= 4 && digits(it.lead?.phone).includes(d);
};
// نفس مراحل الرحلة للأوبريشن والأخصائي
const stageOf = (it) => it.specialist_stage || SPECIALIST_STAGES[0];
// عند الأوبريشن: المراحل للي لسا عنده بس، والمسلّمين بعمود لحالهم
const HANDED = 'سُلّمت للأخصائي';
const columnOf = (it, role) => role === 'operation' && it.handed_over ? HANDED : stageOf(it);

// الكرت بيعرض نفس بيانات أعمدة "عملائي"
function RequestCard({ it, role, onOpen, onMove, onHandover }) {
  const { colors: levelColors } = useInterestLevels();
  const l = it.lead || {};
  const facts = [
    ['تاريخ الإضافة', l.created_at && formatDate(l.created_at)],
    ['رقم التواصل', l.phone && <PhoneText value={l.phone} />],
    ['الأوبريشن', shortName(it.operation_employee?.full_name)],
    ['الأخصائي', shortName(it.broker_employee?.full_name)],
    ['فئة العقار', l.property_type?.name],
    ['كود العقار', it.property && (it.property.property_code || it.property.name)],
  ];
  const late = it.follow_up_state === 'متأخر';
  const current = stageOf(it);
  // بدل السحب (صعب عالجوال): قائمة "نقل لـ…" بكل كرت
  const targets = SPECIALIST_STAGES.filter(c => c !== current);
  const locked = role === 'operation' && it.handed_over;
  return (
    <div draggable={!!onMove && !locked} onDragStart={e => { e.dataTransfer.setData('text/plain', String(it.id)); e.dataTransfer.effectAllowed = 'move'; }}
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
      <div className="mt-2 flex flex-wrap gap-1">
        {l.applicant_type && <Badge label={l.applicant_type} color={APPLICANT_COLOR[l.applicant_type]} />}
        {l.update_status && <Badge label={l.update_status} color={levelColors[l.update_status] || 'gray'} />}
        <Badge label={it.request_status} color={STATUS_COLOR[it.request_status]} />
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[10px] text-gray-500">{label}</dt>
            <dd className="text-xs text-gray-200 truncate">{value || <span className="text-gray-600">—</span>}</dd>
          </div>
        ))}
      </dl>
      {it.last_note && (
        <p className="mt-2 pt-2 border-t border-gray-800 text-[11px] text-gray-400 leading-relaxed line-clamp-2">{it.last_note.body}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[10px] text-gray-500">
        <span>{it.last_note ? `${it.last_note.by || ''} · ${ago(it.last_note.at)}` : 'بدون تحديثات'}</span>
        {it.follow_up_date && <Badge label={`${it.follow_up_state} · ${fmtDay(it.follow_up_date)}`} color={FOLLOW_COLOR[it.follow_up_state]} />}
      </div>
      {locked && (
        <p className="mt-1.5 text-[11px] font-semibold text-purple-300 flex items-center gap-1"><UserCheck size={12} className="shrink-0" /> عند الأخصائي {shortName(it.broker_employee?.full_name) || '—'} · {current}</p>
      )}
      {['حجز', 'بيع'].includes(it.specialist_stage) && it.agreed_amount && (
        <p className="mt-1.5 text-[11px] font-semibold text-green-300">{Number(it.agreed_amount).toLocaleString('en-US')} ريال</p>
      )}
      {onMove && !locked && (
        <div className="mt-2 relative" data-tour="move" onClick={e => e.stopPropagation()}>
          <select value="" onChange={e => { if (e.target.value) onMove(it.id, e.target.value); }}
            className="w-full appearance-none text-[11px] font-semibold px-2 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-blue-300 text-center cursor-pointer hover:border-blue-500">
            <option value="">نقل لـ… ⇠</option>
            {targets.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          {role === 'operation' && (
            <button type="button" onClick={() => onHandover(it)}
              className="mt-1.5 w-full flex items-center justify-center gap-1 text-[11px] font-semibold px-2 py-1.5 rounded-lg border border-purple-500/40 text-purple-300 hover:bg-purple-500/10">
              <UserCheck size={12} /> تسليم لأخصائي
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Column({ title, items, role, onDrop, onOpen, onHandover, accent, readonly }) {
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
          ? <p className="text-[11px] text-gray-600 text-center py-6">{readonly ? 'ما في طلبات' : 'اسحب طلب لهون'}</p>
          : items.map(it => <RequestCard key={it.id} it={it} role={role} onOpen={onOpen} onMove={readonly ? undefined : onDrop} onHandover={onHandover} />)}
      </div>
    </div>
  );
}

// أعمدة العميل: نفس ترتيب جدول المهتمين عند الإدارة + عمود الأخصائي. مشتركة بين "عملائي" و"متابعة اليوم"
const CLIENT_HEADERS = ['تاريخ الإضافة', 'الأوبريشن', 'الأخصائي', 'صفة المتقدم', 'اسم المهتم', 'رقم التواصل', 'فئة العقار', 'كود العقار', 'درجة الاهتمام', 'حالة الطلب'];
const clientCells = (r, levelColors) => {
  const l = r.lead || {};
  const dash = <span className="text-gray-600">—</span>;
  return (
    <>
              <Td className="text-xs whitespace-nowrap">{l.created_at ? formatDate(l.created_at) : dash}</Td>
              <Td className="text-xs">{shortName(r.operation_employee?.full_name) || dash}</Td>
              <Td className="text-xs">{shortName(r.broker_employee?.full_name) || dash}</Td>
              <Td className="text-xs">{l.applicant_type ? <Badge label={l.applicant_type} color={APPLICANT_COLOR[l.applicant_type]} /> : dash}</Td>
              <Td className="font-semibold text-gray-100">{l.name || 'بدون اسم'}</Td>
              <Td className="text-xs">{l.phone ? <PhoneText value={l.phone} /> : dash}</Td>
              <Td className="text-xs">{l.property_type?.name || dash}</Td>
              <Td className="text-xs">{r.property ? (r.property.property_code || r.property.name) : dash}</Td>
              <Td className="text-xs">{l.update_status ? <Badge label={l.update_status} color={levelColors[l.update_status] || 'gray'} /> : dash}</Td>
              <Td className="text-xs"><Badge label={r.request_status} color={STATUS_COLOR[r.request_status]} /></Td>
    </>
  );
};

// متابعة اليوم: المستحقة اليوم والمتأخرة، بنفس أعمدة عملائي + الموعد وآخر تحديث + واتساب وتحديث سريع بدون فتح الملف
function FollowUps({ items, onOpen, onSaved, readonly }) {
  const { colors: levelColors } = useInterestLevels();
  const [quick, setQuick] = useState(null);
  const [all, setAll]     = useState(false);
  const LIMIT = 5;
  if (!items.length) {
    return <p className="text-sm text-gray-500 py-4 text-center">ما في متابعات مستحقة اليوم 👌</p>;
  }
  return (
    <>
      <Table headers={['المتابعة وآخر تحديث', ...CLIENT_HEADERS, 'إجراءات']}
             card={{ title: 'اسم المهتم', line: 'رقم التواصل', badges: [], grid: ['المتابعة وآخر تحديث'], foot: ['إجراءات'], openLabel: 'فتح صفحة المهتم', flush: true }}>
        {(all ? items : items.slice(0, LIMIT)).map(it => (
          <Tr key={it.id} onClick={() => onOpen(it)}>
            <Td className="text-xs">
              <div className="sm:w-44">
                <Badge label={it.follow_up_state === 'متأخر' ? `متأخر · ${fmtDay(it.follow_up_date)}` : 'اليوم'} color={FOLLOW_COLOR[it.follow_up_state]} />
                {it.last_note ? (
                  <>
                    <p className="mt-1.5 line-clamp-2" title={it.last_note.body}>{it.last_note.body}</p>
                    <p className="mt-0.5 text-[11px] text-gray-500">{[it.last_note.by, ago(it.last_note.at)].filter(Boolean).join(' · ')}</p>
                  </>
                ) : <p className="mt-1.5 text-gray-500">بدون تحديثات</p>}
              </div>
            </Td>
            {clientCells(it, levelColors)}
            <Td>
              <div className="flex sm:flex-col items-stretch gap-1.5" onClick={e => e.stopPropagation()}>
                {it.lead?.phone && (
                  <a href={`https://wa.me/${waPhone(it.lead.phone)}`} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-500 text-white text-xs font-bold whitespace-nowrap">
                    <MessageCircle size={13} /> واتساب
                  </a>
                )}
                {!readonly && (
                  <button type="button" onClick={() => setQuick(it)}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-700 text-gray-300 hover:border-blue-500 text-xs font-semibold whitespace-nowrap">
                    <PenLine size={13} /> تحديث سريع
                  </button>
                )}
              </div>
            </Td>
          </Tr>
        ))}
      </Table>
      {items.length > LIMIT && (
        <button type="button" onClick={() => setAll(a => !a)} className="w-full py-3 text-xs font-semibold text-blue-400 hover:underline">
          {all ? 'عرض أقل' : `عرض الكل (${items.length})`}
        </button>
      )}
      <Modal open={!!quick} onClose={() => setQuick(null)} title={`تحديث سريع — ${quick?.lead?.name || 'بدون اسم'}`}>
        {quick && <AddUpdateForm requestId={quick.id} onSaved={() => { setQuick(null); onSaved(); }} />}
      </Modal>
    </>
  );
}

// بطاقات الداش بورد: كل وحدة عدد + نسبة من إجمالي الطلبات، والضغط عليها بيفلتر جدول "عملائي"
// بطاقتين منهم درجات اهتمام: الاسم من الإعدادات، والبطاقة بتختفي إذا انحذفت الدرجة
// هدف كل بطاقة من الإعدادات. الإجمالي بيتلوّن حسب نسبة المفتوح (حد أعلى)، والباقي حد أدنى
const kpisFor = (byKey, targets, role) => [
  { key: 'total',   label: 'إجمالي عدد الطلبات',              icon: ClipboardList, target: targets.open, max: true, targetLabel: 'حد المفتوح', test: () => true },
  byKey.initial && { key: 'initial', label: byKey.initial.name, target: targets.initial, icon: Star, test: r => r.lead?.update_status === byKey.initial.name },
  byKey.search && { key: 'search', label: byKey.search.name, target: targets.search, icon: SearchCheck, test: r => r.lead?.update_status === byKey.search.name },
  // تبويب الأخصائي كله طلبات محوّلة، فالبطاقة للأوبريشن بس
  role === 'operation' && { key: 'handed', label: 'الطلبات المحوّلة للمبيعات', icon: Send, target: targets.handed, test: r => r.handed_over },
  { key: 'sold',    label: 'البيع وإغلاق الصفقات',            icon: Trophy, target: targets.sold, test: r => r.sold },
].filter(Boolean);
const share = (n, total) => total ? Math.round((n / total) * 1000) / 10 : 0;
const pct = (n, total) => `${share(n, total)}%`;
// لون البطاقة حسب الهدف من الإعدادات: أخضر وصل، أحمر تحته، وبدون هدف اللون العادي
const TONES = {
  met:   { text: 'text-green-400', bar: 'bg-green-500', card: 'bg-green-500/10 border-green-500/50 text-gray-200 hover:border-green-500' },
  below: { text: 'text-red-400',   bar: 'bg-red-500',   card: 'bg-red-500/10 border-red-500/50 text-gray-200 hover:border-red-500' },
  none:  { text: 'text-blue-400',  bar: 'bg-blue-500',  card: 'bg-gray-800 border-gray-700 text-gray-200 hover:border-blue-500' },
};

export function KpiCard({ kpi, count, total, active, onPick, note, measure = count }) {
  const Icon = kpi.icon;
  // measure: العدد اللي بينقاس على الهدف (بالإجمالي هو المفتوح، مش عدد البطاقة)
  const rate = share(measure, total);
  const hasTarget = !!kpi.target && total > 0;
  const ok = kpi.max ? rate <= kpi.target : rate >= kpi.target;
  const tone = TONES[!hasTarget ? 'none' : ok ? 'met' : 'below'];
  return (
    <button type="button" onClick={onPick} aria-pressed={active} title={active ? 'اضغط لإلغاء الفلتر' : 'اضغط لعرض عملاءها بالجدول'}
      className={`min-w-0 rounded-xl border p-3 text-start transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400
        ${active ? 'bg-blue-600 border-blue-600 text-white' : tone.card}`}>
      <span className="flex items-center gap-1.5 text-xs font-bold">
        {active ? <Check size={14} strokeWidth={3} className="shrink-0" /> : <Icon size={14} className={`shrink-0 ${tone.text}`} />} {kpi.label}
      </span>
      <span className="mt-2 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold tabular-nums">{count}</span>
        <span className={`text-sm font-bold tabular-nums ${active ? 'text-white' : tone.text}`}>{pct(count, total)}</span>
      </span>
      <span className={`mt-1.5 block h-1.5 rounded-full overflow-hidden ${active ? 'bg-white/30' : 'bg-gray-700'}`}>
        <span className={`block h-full rounded-full ${active ? 'bg-white' : tone.bar}`} style={{ width: `${count ? Math.max(2, (count / total) * 100) : 0}%` }} />
      </span>
      <span className={`mt-1.5 block text-[11px] ${active ? 'text-white/80' : 'text-gray-500'}`}>{note}</span>
      {hasTarget && <span className={`mt-0.5 block text-[11px] font-bold ${active ? 'text-white' : tone.text}`}>{kpi.targetLabel || 'الهدف'} {kpi.target}% · {kpi.max ? (ok ? 'ضمن الحد' : 'فوق الحد') : (ok ? 'تحقق' : 'أقل من الهدف')}</span>}
    </button>
  );
}

const FOLLOW_STATES = ['اليوم', 'قادم', 'متأخر'];
// فلاتر جدول عملائي: كل مفتاح كيف بينقرا من الطلب
const FILTER_VALUE = {
  operation: r => r.operation_employee?.id, specialist: r => r.broker_employee?.id,
  applicant_type: r => r.lead?.applicant_type, update_status: r => r.lead?.update_status,
  property_type: r => r.lead?.property_type_id, direction: r => r.lead?.direction,
  price: r => r.lead?.price_category, request_status: r => r.request_status, follow: r => r.follow_up_state,
};
const passes = (r, f) => Object.entries(f).every(([k, v]) => !v || (k === 'phone'
  ? !digits(v) || digits(r.lead?.phone).includes(digits(v))
  : String(FILTER_VALUE[k](r) ?? '') === String(v)));
export const opts = (list) => list.map(v => ({ value: v, label: v }));
// خيارات من البيانات نفسها (موظفين / أنواع عقار) بدون تكرار
export const uniq = (rows, pick, label) => [...new Map(rows.map(pick).filter(Boolean).map(x => [String(x.id), { value: String(x.id), label: label === 'full_name' ? shortName(x[label]) : x[label] }])).values()]
  .sort((a, b) => String(a.label).localeCompare(String(b.label), 'ar'));

function ClientFilters({ rows, value, onChange, onClear, limited }) {
  const directions = useDirections();
  const prices = usePriceCategories();
  const { names: levelNames } = useInterestLevels();
  const field = (k) => ({ value: value[k] || '', onChange: e => onChange(k, e.target.value) });
  return (
    <FilterPanel activeCount={Object.values(value).filter(Boolean).length} onClear={onClear}>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Select label="الأوبريشن" {...field('operation')} options={uniq(rows, r => r.operation_employee, 'full_name')} />
        {!limited && <Select label="الأخصائي" {...field('specialist')} options={uniq(rows, r => r.broker_employee, 'full_name')} />}
        <Select label="الصفة" {...field('applicant_type')} options={opts(APPLICANT_TYPES)} />
        <Input label="بحث برقم الجوال" placeholder="05xxxxxxxx" dir="ltr" {...field('phone')} />
        <Select label="درجة الاهتمام" {...field('update_status')} options={opts(withCurrentLevel(levelNames, value.update_status))} />
        <Select label="نوع العقار" {...field('property_type')} options={uniq(rows, r => r.lead?.property_type, 'name')} />
        <Select label="الاتجاه" {...field('direction')} options={directions} />
        <Select label="السعر" {...field('price')} options={prices.map(p => ({ value: p.label, label: p.label }))} />
        <Select label="حالة الطلب" {...field('request_status')} options={[{ value: 'مفتوح', label: 'طلب مفتوح' }, { value: 'مغلق', label: 'طلب مغلق' }]} />
      </div>
    </FilterPanel>
  );
}

// الزيارات المجدولة: افتراضياً اليوم والقادمة، وبطاقة "متابعة الزيارات" بتعرض باقي الحالات
const VISIT_STATES = ['اليوم', 'قادمة', 'متأخرة', 'تمت', 'لم تتم', 'ملغية'];
const VISIT_COLOR = { اليوم: 'amber', قادمة: 'green', متأخرة: 'red', تمت: 'teal', 'لم تتم': 'purple', ملغية: 'gray' };
const VISIT_STATUSES = ['مجدولة', 'مؤكدة', 'تمت', 'لم تتم', 'ملغية'];
function VisitsTable({ rows, empty, onOpen, onStatus, busy }) {
  const [limit, setLimit] = useState(CLIENTS_STEP);
  if (!rows.length) return <p className="text-sm text-gray-500 py-4 text-center">{empty}</p>;
  return (
    <>
      <Table headers={['الرقم', 'اسم العميل', 'رقم التواصل', 'العقار', 'التاريخ', 'الوقت', 'الموظف المسؤول', 'المتابعة', 'الحالة']}
              card={{ title: 'اسم العميل', line: 'رقم التواصل', badges: ['المتابعة'], grid: ['التاريخ', 'الوقت', 'العقار'], openLabel: 'فتح صفحة المهتم', flush: true }}>
        {rows.slice(0, limit).map(v => (
          <Tr key={v.id} onClick={() => onOpen(v)} contact={v.lead?.phone}>
            <Td><span className="font-mono text-xs text-blue-400">{v.visit_code}</span></Td>
            <Td className="font-semibold text-gray-100">{v.lead?.name || 'بدون اسم'}</Td>
            <Td>{v.lead?.phone ? <PhoneText value={v.lead.phone} /> : '—'}</Td>
            <Td className="text-xs">{[v.property?.name, v.property?.property_code].filter(Boolean).join(' · ') || v.location || '—'}</Td>
            <Td className="text-xs whitespace-nowrap">{formatDate(v.visit_date)}</Td>
            <Td className="text-xs">{v.visit_time || '—'}</Td>
            <Td className="text-xs">{shortName(v.assigned_employee?.full_name) || '—'}</Td>
            <Td><Badge label={v.state} color={VISIT_COLOR[v.state]} /></Td>
            <Td>
              <select value={v.status} disabled={busy} aria-label={`حالة زيارة ${v.lead?.name || ''}`} onClick={e => e.stopPropagation()} onChange={e => onStatus(v, e.target.value)}
                className="rounded-lg bg-gray-800 border border-gray-700 px-2 py-1.5 text-xs font-semibold text-gray-200 cursor-pointer hover:border-blue-500 disabled:opacity-60">
                {VISIT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </Td>
          </Tr>
        ))}
      </Table>
      {rows.length > limit && (
        <button type="button" onClick={() => setLimit(l => l + CLIENTS_STEP)} className="w-full py-3 text-xs font-semibold text-blue-400 hover:underline">
          عرض المزيد ({rows.length - limit} باقي)
        </button>
      )}
    </>
  );
}

// أي قسم مفتوح وأي قسم مسكّر — بينحفظ بالمتصفح
const SECTIONS_KEY = 'my-board-sections';
function useSections() {
  const [state, setState] = useState(() => {
    try { return { follow: true, visits: true, journey: true, clients: true, ...JSON.parse(localStorage.getItem(SECTIONS_KEY) || '{}') }; }
    catch { return { follow: true, visits: true, journey: true, clients: true }; }
  });
  const set = (k, v) => {
    const next = { ...state, [k]: v };
    try { localStorage.setItem(SECTIONS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setState(next);
  };
  return [state, set];
}

// جدول "عملائي": كل طلبات الموظف، المفتوح والمغلق
const CLIENTS_STEP = 15;
function ClientsTable({ rows, onOpen, onEdit, editingId }) {
  const { colors: levelColors } = useInterestLevels();
  const [limit, setLimit] = useState(CLIENTS_STEP);
  if (!rows.length) return <p className="text-sm text-gray-500 py-6 text-center">ما في عملاء هون</p>;
  return (
    <>
      <Table headers={onEdit ? [...CLIENT_HEADERS, 'إجراءات'] : CLIENT_HEADERS}
              card={{ title: 'اسم المهتم', line: 'رقم التواصل', badges: ['حالة الطلب', 'صفة المتقدم'], grid: ['الأوبريشن', 'كود العقار'], openLabel: 'فتح صفحة المهتم', flush: true }}>
        {rows.slice(0, limit).map(r => {
          return (
            <Tr key={r.id} onClick={() => onOpen(r)} contact={r.lead?.phone}>
              {clientCells(r, levelColors)}
              {onEdit && <Td>
                <Btn size="sm" variant="ghost" className="max-sm:border max-sm:border-gray-700" title="تعديل المهتم" aria-label={`تعديل ${r.lead?.name || 'المهتم'}`} loading={editingId === r.lead?.id}
                  onClick={e => { e.stopPropagation(); onEdit(r); }}><Pencil size={13} /> <span className="sm:hidden">تعديل</span></Btn>
              </Td>}
            </Tr>
          );
        })}
      </Table>
      {rows.length > limit && (
        <button type="button" onClick={() => setLimit(l => l + CLIENTS_STEP)} className="w-full py-3 text-xs font-semibold text-blue-400 hover:underline">
          عرض المزيد ({rows.length - limit} باقي)
        </button>
      )}
    </>
  );
}

// فترة الشاشة: من كذا لليوم. العملاء حسب تاريخ الإضافة والزيارات حسب موعدها
const isoDay = (d) => new Date(d).toLocaleDateString('en-CA');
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

function PeriodPicker({ period, onPeriod, custom, onCustom }) {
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
      {period !== 'all' && <span className="text-xs text-gray-500">حسب تاريخ إضافة العميل. متابعة اليوم بتضل كاملة.</span>}
    </div>
  );
}

export default function MyRequestsPage() {
  const qc = useQueryClient();
  const [pickedRole, setRole]     = useState(''); // فاضي = السيرفر بيحدد حسب شغل الموظف
  const [kpi, setKpi]             = useState('');
  const [filters, setFilters]     = useState({});
  const [period, setPeriod]       = useState('all');
  const [custom, setCustom]       = useState(() => [back(0, 1), back(0)]);
  const [sections, setSection]    = useSections();
  const [visitState, setVisitState] = useState(''); // فاضي = اليوم والقادمة
  const clientsRef = useRef(null);
  const visitsRef  = useRef(null);
  const [employeeId, setEmployee] = useState('');
  const [openLead, setOpenLead]   = useState(null);
  useOpenParam(setOpenLead); // رابط الإشعار: /my-requests?lead=12
  const [handover, setHandover]   = useState(null); // item
  const [booking, setBooking]     = useState(null); // item
  const [transfer, setTransfer]   = useState(false);
  const [search, setSearch]       = useState('');

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['lead-board', pickedRole, employeeId],
    queryFn:  () => leadRequestsApi.board({ role: pickedRole || undefined, employee_id: employeeId || undefined }).then(r => r.data),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const role = pickedRole || data?.role || 'specialist';
  const { data: clientsData, isError: clientsError } = useQuery({
    queryKey: ['lead-clients', role, employeeId],
    queryFn:  () => leadRequestsApi.clients({ role, employee_id: employeeId || undefined }).then(r => r.data.data),
    enabled:  !!data,
  });
  const { data: visitsData, isError: visitsError } = useQuery({
    queryKey: ['visits', role, employeeId],
    queryFn:  () => leadRequestsApi.visits({ role, employee_id: employeeId || undefined }).then(r => r.data.data),
    enabled:  !!data,
  });
  const [from, to] = period === 'custom' ? custom : [PERIODS.find(p => p.key === period).from?.(), null];
  const inPeriod = (day) => (!from || day >= from) && (!to || day <= to);
  const visits = (visitsData || []).filter(v => inPeriod(v.visit_date));
  const visitRows = visits.filter(v => (visitState ? v.state === visitState : ['اليوم', 'قادمة'].includes(v.state)) && matches(v, search));
  const lateVisits = visits.filter(v => v.state === 'متأخرة').length;
  const pickVisit = (label) => {
    const next = visitState === label ? '' : label;
    setVisitState(next);
    if (!next) return;
    setSection('visits', true);
    setTimeout(() => visitsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const allClients = clientsData || [];
  const clients = allClients.filter(r => period === 'all' || (r.lead?.created_at && inPeriod(isoDay(r.lead.created_at))));
  const { byKey: levelByKey } = useInterestLevels();
  const { data: targets = {} } = useQuery({ queryKey: ['board-targets'], queryFn: () => lookupApi.boardTargets().then(r => r.data.data), staleTime: 60_000 });
  const KPIS = kpisFor(levelByKey, targets, role);
  const activeKpi = KPIS.find(k => k.key === kpi);
  const clientRows = clients.filter(r => (!activeKpi || activeKpi.test(r)) && passes(r, filters) && matches(r, search));
  const closedCount = clients.filter(r => r.request_status === 'مغلق').length;
  const openCount = clients.length - closedCount;
  const setFilter = (k, v) => setFilters(f => ({ ...f, [k]: v }));
  const showClients = () => {
    setSection('clients', true);
    setTimeout(() => clientsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const pickFollow = (label) => {
    const next = filters.follow === label ? '' : label;
    setFilter('follow', next);
    if (next) showClients();
  };
  const pickKpi = (key) => {
    const next = kpi === key || key === 'total' ? '' : key;
    setKpi(next);
    if (next || key === 'total') showClients();
  };
  const allItems = data?.data || [];
  const items   = search ? allItems.filter(it => matches(it, search)) : allItems;
  // الرحلة بتتبع الفترة، ومتابعة اليوم لأ (شغل مستحق ما لازم يختفي)
  const shown = new Set(clients.map(r => r.id));
  const hidden = new Set(allClients.filter(r => !shown.has(r.id)).map(r => r.id));
  const journey = items.filter(it => !hidden.has(it.id));
  const manager = data?.manager;
  const limited = !!data?.limited; // أخصائي: طلباته هو بس
  const readonly = role === 'specialist' && !!data?.readonly; // أوبريشن بيتفرّج على عملائه اللي عند الأخصائي
  const tour    = useTour('my-requests-v1', !isLoading);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['lead-board'] }); qc.invalidateQueries({ queryKey: ['lead-clients'] }); qc.invalidateQueries({ queryKey: ['visits'] }); qc.invalidateQueries({ queryKey: ['leads'] }); };

  // إضافة وتعديل وحذف المهتم: بتبويب الأوبريشن بس، ومش للأخصائي
  const can = useAuthStore(s => s.can);
  const allowed = (action) => role === 'operation' && !limited && can('leads', action);
  const [leadForm, setLeadForm] = useState(null); // {} جديد، أو { lead } تعديل
  const editMut = useMutation({
    mutationFn: (id) => leadsApi.show(id).then(r => r.data.data),
    onSuccess: (lead) => setLeadForm({ lead }),
  });
  const deleteMut = useMutation({
    mutationFn: leadsApi.delete,
    onSuccess: () => { toast.success('تم حذف المهتم'); setOpenLead(null); refresh(); },
  });
  const leadSaved = () => {
    if (!leadForm?.lead) { setKpi(''); setFilters({}); } // حتى الجديد ما يختفي ورا فلتر
    refresh();
  };

  const move = useMutation({
    mutationFn: ({ fn, id, payload }) => fn(id, payload),
    onSuccess: (res) => { toast.success(res.data?.message || 'تم'); refresh(); },
    onError: (err) => {
      const errors = err.response?.data?.errors;
      if (errors) Object.values(errors).flat().forEach(e => toast.error(e));
    },
  });

  const onDrop = (id, column) => {
    if (readonly) return;
    const it = items.find(x => x.id === id);
    if (!it || columnOf(it, role) === column) return;
    if (role === 'operation' && it.handed_over) return toast.error('الطلب مسلّم للأخصائي — مرحلته بتتغيّر من شاشة الأخصائي');
    if (column === HANDED) return setHandover(it);
    if (column === 'حجز') return setBooking(it);
    move.mutate({ fn: leadRequestsApi.stage, id, payload: { specialist_stage: column } });
  };

  const mineForFollow = items.filter(it => (role === 'specialist' ? it.handed_over : !it.handed_over)
    && (it.follow_up_state === 'اليوم' || it.follow_up_state === 'متأخر'));
  // بيانات العميل الكاملة من "عملائي"، والموعد وآخر تحديث من اللوحة
  const clientById = new Map(allClients.map(r => [r.id, r]));
  const withClient = (it) => ({ request_status: 'مفتوح', ...clientById.get(it.id), ...it, lead: clientById.get(it.id)?.lead || it.lead });
  const followRows = mineForFollow.map(withClient);
  const lateCount = mineForFollow.filter(it => it.follow_up_state === 'متأخر').length;

  return (
    <div>
      <PageHeader title="لوحتي" subtitle={readonly ? 'عملاؤك اللي سلّمتهم للأخصائيين — للمتابعة' : role === 'specialist' ? 'أرقامك ومتابعاتك وكل العملاء المسلّمين إلك' : 'أرقامك ومتابعاتك وكل العملاء اللي معك'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {allowed('add') && <span data-tour="add-lead"><Btn onClick={() => setLeadForm({})}><Plus size={16} /> إضافة مهتم جديد</Btn></span>}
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
              <select value={employeeId} onChange={e => { setEmployee(e.target.value); setFilters({}); setVisitState(''); }}
                className="px-3 py-2 rounded-lg text-sm bg-gray-800 border border-gray-700 text-gray-200">
                <option value="">{role === 'specialist' ? 'كل الأخصائيين' : 'كل الأوبريشن'}</option>
                {(data?.employees || []).map(e => <option key={e.id} value={e.id}>{shortName(e.full_name)}</option>)}
              </select>
            )}
            {!limited && <div data-tour="roles" className="flex p-1 rounded-xl bg-gray-800 border border-gray-700">
              {[['specialist', 'الأخصائي'], ['operation', 'الأوبريشن']].map(([k, label]) => (
                <button key={k} type="button" onClick={() => { setRole(k); setEmployee(''); setKpi(''); setFilters({}); setVisitState(''); }}
                  className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${role === k ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200'}`}>
                  {label}
                </button>
              ))}
            </div>}
          </div>
        } />

      <div className="p-4 sm:p-6 space-y-5">
        {isLoading ? <Loading /> : (
          <>
            <PeriodPicker period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />

            <div data-tour="stats">
              <BreakdownPanel title="داش بورد" storageKey="my-dashboard-open" defaultOpen
                active={[
                  activeKpi && { key: kpi, group: 'عملائي', label: activeKpi.label, onClear: () => setKpi('') },
                  filters.follow && { key: 'follow', group: 'المتابعة', label: filters.follow, onClear: () => setFilter('follow', '') },
                  visitState && { key: 'visit', group: 'الزيارات', label: visitState, onClear: () => setVisitState('') },
                ].filter(Boolean)} onClearAll={() => { setKpi(''); setFilter('follow', ''); setVisitState(''); }}>
                {clientsError ? <p className="py-4 text-sm text-red-400">ما قدرنا نجيب الأرقام — حدّث الصفحة</p>
                  : !clientsData ? <Loading /> : (
                    <div className={`grid grid-cols-2 md:grid-cols-4 gap-3 py-3 ${role === 'operation' ? 'min-[1400px]:grid-cols-7' : 'min-[1400px]:grid-cols-6'}`}>
                      {KPIS.map(k => (
                        <KpiCard key={k.key} kpi={k} count={clients.filter(k.test).length} total={clients.length} active={kpi === k.key} onPick={() => pickKpi(k.key)}
                          measure={k.key === 'total' ? clients.length - closedCount : undefined}
                          note={k.key === 'total' ? `مفتوح ${clients.length - closedCount} (${pct(clients.length - closedCount, clients.length)}) · مغلق ${closedCount} (${pct(closedCount, clients.length)})` : `من ${clients.length} طلب`} />
                      ))}
                      <CountBars icon={<CalendarClock size={14} />} title="حسب المتابعة" total={openCount} emptyText="ما في متابعات"
                        items={FOLLOW_STATES.map(label => ({ label, count: clients.filter(r => r.follow_up_state === label).length }))}
                        isActive={i => filters.follow === i.label} onPick={i => pickFollow(i.label)} />
                      <CountBars icon={<MapPin size={14} />} title="متابعة الزيارات" total={visits.length} emptyText={visitsError ? 'ما قدرنا نجيب الزيارات' : visitsData ? 'ما في زيارات' : '…'}
                        items={VISIT_STATES.map(label => ({ label, count: visits.filter(v => v.state === label).length }))}
                        isActive={i => visitState === i.label} onPick={i => pickVisit(i.label)} />
                    </div>
                  )}
              </BreakdownPanel>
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
                  {items.length ? `${items.length} طلب` : limited ? 'ما في نتيجة' : `ما في نتيجة هون — جرّب تبويب ${role === 'specialist' ? 'الأوبريشن' : 'الأخصائي'}${manager && employeeId ? ' أو "الكل"' : ''}`}
                </span>
              )}
            </div>

            <div data-tour="clients" ref={clientsRef} className="scroll-mt-20">
              <SectionTab icon={<Users size={16} />} title={`عملائي (${clientRows.length})`} open={sections.clients} onToggle={() => setSection('clients', !sections.clients)}>
                {clientsError ? <p className="py-4 text-sm text-red-400">ما قدرنا نجيب العملاء — حدّث الصفحة</p>
                  : !clientsData ? <Loading /> : (
                    <div className="space-y-3">
                      <ClientFilters limited={limited} rows={allClients} value={filters} onChange={setFilter} onClear={() => setFilters({})} />
                      {(activeKpi || filters.follow) && (
                        <div className="flex flex-wrap gap-2">
                          {[activeKpi && [activeKpi.label, () => setKpi('')], filters.follow && [`المتابعة: ${filters.follow}`, () => setFilter('follow', '')]].filter(Boolean).map(([label, clear]) => (
                            <button key={label} type="button" onClick={clear} title="شيل هالفلتر"
                              className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 text-blue-400 px-3 py-1 text-xs font-semibold hover:bg-blue-500/25">{label} <X size={12} /></button>
                          ))}
                        </div>
                      )}
                      <ClientsTable key={JSON.stringify([role, employeeId, kpi, search, filters, from, to])} rows={clientRows} onOpen={r => setOpenLead(r.lead.id)}
                        onEdit={allowed('edit') ? r => editMut.mutate(r.lead.id) : undefined} editingId={editMut.isPending ? editMut.variables : null} />
                    </div>
                  )}
              </SectionTab>
            </div>

            <div data-tour="followups">
              <SectionTab icon={<CalendarClock size={16} />} title={`متابعة اليوم (${mineForFollow.length})`} badge={lateCount > 0 && <Badge label={`${lateCount} متأخر`} color="red" />}
                open={sections.follow} onToggle={() => setSection('follow', !sections.follow)}>
                <FollowUps items={followRows} readonly={readonly} onOpen={it => setOpenLead(it.lead.id)} onSaved={refresh} />
              </SectionTab>
            </div>

            <div data-tour="visits" ref={visitsRef} className="scroll-mt-20">
              <SectionTab icon={<MapPin size={16} />} title={`الزيارات المجدولة (${visitRows.length})`} badge={lateVisits > 0 && <Badge label={`${lateVisits} متأخرة`} color="red" />}
                open={sections.visits} onToggle={() => setSection('visits', !sections.visits)}>
                {visitsError ? <p className="py-4 text-sm text-red-400">ما قدرنا نجيب الزيارات — حدّث الصفحة</p>
                  : !visitsData ? <Loading /> : (
                    <div className="space-y-3">
                      {visitState
                        ? <button type="button" onClick={() => setVisitState('')} title="شيل هالفلتر"
                            className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 text-blue-400 px-3 py-1 text-xs font-semibold hover:bg-blue-500/25">{visitState} <X size={12} /></button>
                        : lateVisits > 0 && <button type="button" onClick={() => setVisitState('متأخرة')} className="text-xs font-semibold text-red-400 hover:underline">عرض الزيارات المتأخرة ({lateVisits})</button>}
                      <VisitsTable key={JSON.stringify([role, employeeId, visitState, search])} rows={visitRows} busy={move.isPending}
                        empty={search ? 'ما في زيارة مطابقة للبحث' : visitState ? 'ما في زيارات بهالحالة' : 'ما في زيارات اليوم ولا قادمة'}
                        onOpen={v => setOpenLead(v.lead.id)} onStatus={(v, status) => move.mutate({ fn: leadRequestsApi.visitStatus, id: v.id, payload: { status } })} />
                    </div>
                  )}
              </SectionTab>
            </div>

            <div data-tour="board">
              <SectionTab icon={<KanbanSquare size={16} />} title="رحلة العملاء" open={sections.journey} onToggle={() => setSection('journey', !sections.journey)}>
            <div className={`flex gap-3 overflow-x-auto snap-x snap-mandatory sm:snap-none pb-3 transition-opacity ${isFetching || move.isPending ? 'opacity-70' : ''}`}>
              {(role === 'operation' ? [...SPECIALIST_STAGES, HANDED] : SPECIALIST_STAGES).map(col => (
                <Column key={col} title={col} role={role} readonly={readonly} onDrop={onDrop} onHandover={setHandover}
                  accent={col === 'حجز' || col === 'بيع' ? 'text-green-300' : col === HANDED ? 'text-purple-300' : undefined}
                  items={journey.filter(it => columnOf(it, role) === col).map(withClient)}
                  onOpen={it => setOpenLead(it.lead.id)} />
              ))}
            </div>
              </SectionTab>
            </div>

          </>
        )}
      </div>

      {openLead && <LeadDetail id={openLead} nav={null} onClose={() => { setOpenLead(null); refresh(); }} deleting={deleteMut.isPending}
        onDelete={allowed('delete') ? () => confirm('حذف المهتم؟') && deleteMut.mutate(openLead) : undefined} />}
      <LeadForm open={!!leadForm} editing={leadForm?.lead || null} ownOnly={!manager} onClose={() => setLeadForm(null)} onSaved={leadSaved} />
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

  const toName = shortName(data?.targets?.find(t => String(t.id) === to)?.full_name);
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
              label: `${shortName(s.full_name)}${s.active ? '' : ' (غير نشط)'} — أوبريشن ${s.operation.total} · أخصائي ${s.specialist.total}`,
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
            options={(data?.targets || []).filter(t => String(t.id) !== from).map(t => ({ value: String(t.id), label: shortName(t.full_name) }))} />

          <Input label={`تاريخ متابعة جديد للمتأخرة (اختياري${overdue ? ` — ${overdue} طلب` : ''})`} type="date"
            value={followUp} onChange={e => setFollowUp(e.target.value)} />
          <p className="text-xs text-gray-500 -mt-2">إذا تركته فاضي، الطلبات المتأخرة بتضل متأخرة عند الموظف الجديد.</p>
        </div>
      )}
    </Modal>
  );
}
