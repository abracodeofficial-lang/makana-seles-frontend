import { usePriceCategories } from '../../lib/usePriceCategories';
import { useDirections } from '../../lib/useDirections';
import { useOpenParam } from '../../lib/useOpenParam';
import { shortName } from '../../lib/shortName';
import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ownerBoardApi, propertiesApi } from '../../api/services';
import { PageHeader } from '../../components/layout/Layout';
import useAuthStore from '../../store/authStore';
import { PROPERTY_STATUSES, PROPERTY_STATUS_COLOR } from '../properties/PropertySections';
import { Loading, ErrorMsg, InlineSelect, Badge, Modal, Btn, Select, Input, BreakdownPanel, CountBars, FilterPanel, SectionTab, Table, Tr, Td, PhoneText, InfoRow, Avatar, formatMoney } from '../../components/ui';
import { CalendarClock, CheckCircle, ChevronDown, FileSignature, MessageCircle, PenLine, Phone, PhoneCall, Search, UserCheck, Users, X } from 'lucide-react';
import { AddUpdateForm, formatDate } from '../leads/LeadsPage';
import { STAGE_OPTIONS, STAGE_COLOR, REQUEST_STATUSES, REQUEST_COLOR, stageValue, stagePatch } from './ownerJourney';
import { KpiCard, FOLLOW_COLOR, waPhone, ago, fmtDay, norm, digits, uniq, opts } from '../leads/MyRequestsPage';

// "لوحتي (الملاك)": داش بورد ← متابعات ← جدول الملاك مع الفلاتر — لكل موظف الملاك المحددين إله
const TYPE_COLOR = { مالك: 'blue', وكيل: 'teal', وسيط: 'purple', مكتب: 'amber', مطور: 'green', مشروع: 'blue' };
const NO_AGREEMENT = 'غير محدد';
const AGREEMENTS   = ['عقد وساطة', 'اتفاق مرن', NO_AGREEMENT];
const AGREEMENT_COLOR = { 'عقد وساطة': 'green', 'اتفاق مرن': 'amber', [NO_AGREEMENT]: 'gray' };
const FOLLOW_STATES = ['اليوم', 'قادم', 'متأخر'];
const STEP = 15;

const agreementOf = (p) => p.marketing_agreement || NO_AGREEMENT;
const contactOf   = (o) => o.whatsapp || o.phone;

// فلاتر المالك نفسه، وفلاتر العقار (لازم عقار واحد من عقاراته يطابقهم كلهم مع بعض)
const OWNER_FILTERS = {
  type: (o, v) => o.type === v,
  phone: (o, v) => !digits(v) || [o.phone, o.whatsapp].some(n => digits(n || '').includes(digits(v))),
  contacted: (o, v) => (v === 'yes') === !!o.last_update,
  follow: (o, v) => o.follow_up_state === v,
};
const PROPERTY_FILTERS = {
  property_type: (p, v) => String(p.property_type_id) === v,
  direction: (p, v) => p.direction === v,
  price: (p, v) => p.price_label === v,
  agreement: (p, v) => agreementOf(p) === v,
  accepted: (p) => p.accepted,
};
const passes = (o, f) => {
  const on = Object.entries(f).filter(([, v]) => v);
  const props = on.filter(([k]) => PROPERTY_FILTERS[k]);
  return on.every(([k, v]) => !OWNER_FILTERS[k] || OWNER_FILTERS[k](o, v))
    && (!props.length || o.properties.some(p => props.every(([k, v]) => PROPERTY_FILTERS[k](p, v))));
};
const matches = (o, q) => {
  if (!q) return true;
  if (norm([o.name, o.owner_code, ...o.properties.flatMap(p => [p.name, p.code])].join(' ')).includes(norm(q))) return true;
  return digits(q).length >= 4 && [o.phone, o.whatsapp].some(n => digits(n || '').includes(digits(q)));
};

const WhatsApp = ({ number }) => (
  <a href={`https://wa.me/${waPhone(number)}`} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-500 text-white text-xs font-bold">
    <MessageCircle size={13} /> واتساب
  </a>
);

function UpdateForm({ ownerId, onSaved }) {
  return <AddUpdateForm save={data => ownerBoardApi.addUpdate(ownerId, data)} followOptional placeholder="اكتب شو صار مع المالك" onSaved={onSaved} />;
}

// متابعات اليوم والمتأخرة — واتساب مباشر وتحديث سريع
function FollowUps({ items, onOpen, onSaved }) {
  const [quick, setQuick] = useState(null);
  const [all, setAll]     = useState(false);
  const LIMIT = 5;
  if (!items.length) return <p className="text-sm text-gray-500 py-4 text-center">ما في متابعات مستحقة اليوم 👌</p>;
  return (
    <div className="divide-y divide-gray-800">
      {(all ? items : items.slice(0, LIMIT)).map(o => (
        <div key={o.id} className="py-3">
          <div className="flex flex-wrap items-center gap-3">
            <Badge label={o.follow_up_state === 'متأخر' ? `متأخر · ${fmtDay(o.follow_up_date)}` : 'اليوم'} color={FOLLOW_COLOR[o.follow_up_state]} />
            <button type="button" onClick={() => onOpen(o.id)} className="text-right min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-100 truncate">{o.name || 'بدون اسم'} <span className="text-xs font-normal text-gray-500">· {o.properties.length} عقار</span></p>
              {o.last_update && <p className="text-xs text-gray-500 truncate">آخر شي: {o.last_update.body}</p>}
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              {contactOf(o) && <WhatsApp number={contactOf(o)} />}
              <button type="button" onClick={() => setQuick(q => q === o.id ? null : o.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold
                  ${quick === o.id ? 'border-blue-500 text-blue-300 bg-blue-500/10' : 'border-gray-700 text-gray-300 hover:border-gray-600'}`}>
                <PenLine size={13} /> تحديث سريع
              </button>
            </div>
          </div>
          {quick === o.id && <div className="mt-3"><UpdateForm ownerId={o.id} onSaved={() => { setQuick(null); onSaved(); }} /></div>}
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

function AgreementBadges({ properties }) {
  const counts = AGREEMENTS.map(a => [a, properties.filter(p => agreementOf(p) === a).length]).filter(([, n]) => n);
  if (!counts.length) return <span className="text-gray-600">—</span>;
  return <span className="inline-flex flex-wrap gap-1">{counts.map(([a, n]) => <Badge key={a} label={n > 1 ? `${a} × ${n}` : a} color={AGREEMENT_COLOR[a]} />)}</span>;
}

const FollowBadge = ({ o }) => <Badge label={`${o.follow_up_state} · ${fmtDay(o.follow_up_date)}`} color={FOLLOW_COLOR[o.follow_up_state]} />;
const StageBadge  = ({ o }) => <Badge label={stageValue(o).replace(':', ' · ')} color={STAGE_COLOR[stageValue(o)] || 'gray'} />;
const lastTouch   = (o) => (o.last_update ? `${o.last_update.channel} · ${ago(o.last_update.at)}` : null);

// كرت المالك على الجوال — نفس كرت صفحة الملاك والعقارات: المهم ظاهر دايماً، والباقي لما ينفتح
function OwnerCard({ o, showEmployee, onOpen }) {
  const [open, setOpen] = useState(false);
  const action = 'h-11 flex items-center justify-center gap-1.5 rounded-lg border border-gray-700 text-sm font-semibold text-gray-200 active:bg-gray-800';
  const row = (label, value) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-xs text-gray-500 shrink-0">{label}</dt>
      <dd className="text-sm text-gray-200 text-left min-w-0 break-words">{value || '—'}</dd>
    </div>
  );
  return (
    <div className="rounded-xl border border-gray-700 bg-gray-900 overflow-hidden">
      <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} className="w-full p-3 text-start active:bg-gray-800/60">
        <span className="flex items-center gap-2">
          <span className="flex-1 min-w-0 truncate text-base font-bold text-gray-100">{o.name || 'بدون اسم'}</span>
          <ChevronDown size={18} className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-gray-300">
          {contactOf(o) ? <PhoneText value={o.phone || o.whatsapp} /> : <span className="text-gray-500">بدون رقم</span>}
          <span className="ms-auto flex flex-wrap items-center gap-1.5">
            {o.follow_up_date && <FollowBadge o={o} />}
            {o.type && <Badge label={o.type} color={TYPE_COLOR[o.type] || 'gray'} />}
          </span>
        </span>
        <span className="mt-2 grid grid-cols-3 gap-3 text-xs">
          <span className="min-w-0">
            <span className="block text-gray-500">الكود</span>
            <span className="block truncate font-semibold text-blue-400"><bdi dir="ltr">{o.owner_code}</bdi></span>
          </span>
          <span className="min-w-0">
            <span className="block text-gray-500">العقارات</span>
            <span className="block font-semibold text-gray-200 tabular-nums">{o.properties.length}</span>
          </span>
          <span className="min-w-0">
            <span className="block text-gray-500">آخر تواصل</span>
            <span className="block truncate text-gray-200">{lastTouch(o) || 'ما تم'}</span>
          </span>
        </span>
      </button>

      {open && (
        <div className="border-t border-gray-700 px-3 pb-3">
          <dl className="divide-y divide-gray-800">
            {showEmployee && row('الأوبريشن', shortName(o.employee?.full_name) || 'غير محدد')}
            {row('نوع التسويق', o.properties.length > 0 && <AgreementBadges properties={o.properties} />)}
            {row('رحلة البيع', <StageBadge o={o} />)}
            {row('حالة الطلب', <Badge label={o.request_status} color={REQUEST_COLOR[o.request_status]} />)}
            {row('آخر تواصل', lastTouch(o) || 'ما تم التواصل')}
            {row('المتابعة', o.follow_up_date && <FollowBadge o={o} />)}
          </dl>
          <Btn onClick={onOpen} className="w-full h-11 justify-center mt-2">فتح ملف المالك</Btn>
          {contactOf(o) && (
            <div className="grid grid-cols-2 gap-2 mt-2">
              <a href={`tel:${o.phone || o.whatsapp}`} className={action}><Phone size={15} /> اتصال</a>
              <a href={`https://wa.me/${waPhone(contactOf(o))}`} target="_blank" rel="noopener noreferrer" className={action}><MessageCircle size={15} /> واتساب</a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OwnersTable({ rows, showEmployee, onOpen, empty }) {
  const [limit, setLimit] = useState(STEP);
  if (!rows.length) return <p className="text-sm text-gray-500 py-6 text-center">{empty}</p>;
  const dash = <span className="text-gray-600">—</span>;
  const headers = ['الكود', 'اسم المالك', 'الأوبريشن', 'نوع المالك', 'رقم التواصل', 'العقارات', 'نوع التسويق', 'رحلة البيع', 'آخر تواصل', 'المتابعة'].filter(h => showEmployee || h !== 'الأوبريشن');
  return (
    <>
      {/* الجوال: كروت مختصرة بتفتح بالضغط — الشاشات الأكبر: الجدول */}
      <div className="sm:hidden space-y-2.5">
        {rows.slice(0, limit).map(o => <OwnerCard key={o.id} o={o} showEmployee={showEmployee} onOpen={() => onOpen(o.id)} />)}
      </div>
      <div className="hidden sm:block">
      <Table headers={headers}>
        {rows.slice(0, limit).map(o => (
          <Tr key={o.id} onClick={() => onOpen(o.id)}>
            <Td className="text-xs font-semibold whitespace-nowrap"><bdi dir="ltr">{o.owner_code}</bdi></Td>
            <Td>
              <span className="flex items-center gap-2">
                <Avatar name={o.name} size="sm" />
                <span className="block max-w-[220px] truncate font-semibold text-gray-100" title={o.name || undefined}>{o.name || <span className="text-gray-500 font-normal">بدون اسم</span>}</span>
              </span>
            </Td>
            {showEmployee && <Td className="text-xs">{shortName(o.employee?.full_name) || <span className="text-gray-500">غير محدد</span>}</Td>}
            <Td><Badge label={o.type} color={TYPE_COLOR[o.type] || 'gray'} /></Td>
            <Td className="text-xs">
              {contactOf(o) ? (
                <span className="flex items-center gap-2">
                  <span className="flex-1"><PhoneText value={o.phone || o.whatsapp} /></span>
                  <a href={`https://wa.me/${waPhone(contactOf(o))}`} target="_blank" rel="noopener noreferrer" title="واتساب المالك" aria-label="واتساب المالك"
                    onClick={e => e.stopPropagation()} className="shrink-0 rounded-lg bg-green-600 hover:bg-green-500 text-white p-1.5 transition-colors"><MessageCircle size={13} /></a>
                </span>
              ) : dash}
            </Td>
            <Td className="text-xs tabular-nums">{o.properties.length}</Td>
            <Td><AgreementBadges properties={o.properties} /></Td>
            <Td><StageBadge o={o} />{o.request_status === 'مغلق' && <span className="block mt-1"><Badge label="مغلق" color="gray" /></span>}</Td>
            <Td className="text-xs">{lastTouch(o) || <span className="text-gray-500">ما تم التواصل</span>}</Td>
            <Td>{o.follow_up_date ? <FollowBadge o={o} /> : dash}</Td>
          </Tr>
        ))}
      </Table>
      </div>
      {rows.length > limit && (
        <button type="button" onClick={() => setLimit(l => l + STEP)} className="w-full py-3 text-xs font-semibold text-blue-400 hover:underline">
          عرض المزيد ({rows.length - limit} باقي)
        </button>
      )}
    </>
  );
}

// للمدير: تحديد الأوبريشن لكل الملاك المعروضين بالجدول (بعد الفلترة)
function AssignBar({ rows, employees, onDone }) {
  const [to, setTo] = useState('');
  const name = shortName(employees.find(e => String(e.id) === to)?.full_name);
  const run = useMutation({
    mutationFn: () => ownerBoardApi.assign({ owner_ids: rows.map(o => o.id), employee_id: Number(to) }),
    onSuccess: (res) => { toast.success(res.data?.message || 'تم'); setTo(''); onDone(); },
  });
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-gray-600 p-3">
      <div className="w-full sm:w-56">
        <Select label={`حدد الأوبريشن للملاك المعروضين (${rows.length})`} value={to} onChange={e => setTo(e.target.value)}
          options={employees.map(e => ({ value: String(e.id), label: shortName(e.full_name) }))} />
      </div>
      <Btn className="h-[42px]" disabled={!to || !rows.length} loading={run.isPending}
        onClick={() => confirm(`تحديد ${rows.length} مالك لـ ${name}؟ اللي عندهم موظف تاني رح ينتقلوا إله.`) && run.mutate()}>
        <UserCheck size={14} /> تحديد
      </Btn>
      <p className="text-xs text-gray-500 pb-2.5">فلتر الجدول أول، وبعدها حدد الموظف لكل اللي طلعوا مع بعض.</p>
    </div>
  );
}

// للمدير: مين فريق أوبريشن الملاك — غير أوبريشن المهتمين
function TeamModal({ onClose, onChanged }) {
  const qc = useQueryClient();
  const [pick, setPick] = useState('');
  const { data, isError } = useQuery({ queryKey: ['owners-team'], queryFn: () => ownerBoardApi.team().then(r => r.data.data) });
  const run = useMutation({
    mutationFn: ({ fn, id }) => fn(id),
    onSuccess: (res) => { toast.success(res.data?.message || 'تم'); setPick(''); qc.invalidateQueries({ queryKey: ['owners-team'] }); onChanged(); },
  });
  return (
    <Modal open onClose={onClose} title="فريق أوبريشن الملاك" footer={<Btn variant="outline" onClick={onClose}>إغلاق</Btn>}>
      {isError ? <ErrorMsg /> : !data ? <Loading /> : (
        <div className="space-y-4">
          <p className="text-xs text-gray-400">هدول بس اللي بيظهروا كأوبريشن بصفحات الملاك، وبتفتحلهم لوحتي (الملاك). ما إلهم علاقة بأوبريشن المهتمين.</p>
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-0">
              <Select label="إضافة موظف" value={pick} onChange={e => setPick(e.target.value)}
                options={(data.candidates || []).map(e => ({ value: String(e.id), label: [shortName(e.full_name), e.job_title].filter(Boolean).join(' · ') }))} />
            </div>
            <Btn className="h-[42px]" disabled={!pick} loading={run.isPending} onClick={() => run.mutate({ fn: ownerBoardApi.addMember, id: Number(pick) })}><UserCheck size={14} /> إضافة</Btn>
          </div>
          {!data.members.length && <p className="text-sm text-gray-500 text-center py-4">لسا ما في حدا بالفريق</p>}
          <div className="divide-y divide-gray-800">
            {data.members.map(e => (
              <div key={e.id} className="flex items-center gap-3 py-2.5">
                <Avatar name={e.full_name} size="sm" />
                <span className="flex-1 min-w-0 truncate text-sm font-semibold text-gray-100">{shortName(e.full_name)}</span>
                <Btn size="sm" variant="ghost" disabled={run.isPending} aria-label={`شيل ${e.full_name}`}
                  onClick={() => confirm(`شيل ${shortName(e.full_name)} من أوبريشن الملاك؟`) && run.mutate({ fn: ownerBoardApi.removeMember, id: e.id })}><X size={14} /></Btn>
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

function OwnerFile({ id, onClose, onSaved }) {
  const canStatus = useAuthStore(s => s.can('property_status', 'edit'));
  const qc = useQueryClient();
  const { data: o, isError } = useQuery({
    queryKey: ['owner-board-file', id],
    queryFn: () => ownerBoardApi.show(id).then(r => r.data.data),
  });
  const saved = () => { qc.invalidateQueries({ queryKey: ['owner-board-file', id] }); onSaved(); };
  const saveJourney = async (patch) => { await ownerBoardApi.journey(id, patch); toast.success('تم الحفظ'); saved(); };
  const changeStatus = async (propertyId, status) => {
    await propertiesApi.changeStatus(propertyId, status);
    toast.success('تم تحديث حالة العقار');
    qc.invalidateQueries({ queryKey: ['properties'] });
    saved();
  };
  return (
    <Modal open onClose={onClose} title="ملف المالك" width="max-w-2xl" footer={<Btn variant="outline" onClick={onClose}>إغلاق</Btn>}>
      {isError ? <ErrorMsg /> : !o ? <Loading /> : (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <Avatar name={o.name} size="lg" />
            <div className="min-w-0">
              <p className="text-lg font-bold text-gray-100 truncate">{o.name || 'بدون اسم'}</p>
              <p className="text-xs text-gray-500 font-mono">{o.owner_code}</p>
            </div>
            <span className="ms-auto"><Badge label={o.type} color={TYPE_COLOR[o.type] || 'gray'} /></span>
          </div>
          <div className="flex flex-wrap gap-2">
            {o.phone && <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-700 text-gray-200 text-xs font-bold hover:border-blue-500"><Phone size={13} /> اتصال</a>}
            {contactOf(o) && <WhatsApp number={contactOf(o)} />}
          </div>
          <div>
            <InfoRow label="الهاتف" value={o.phone ? <PhoneText value={o.phone} /> : null} />
            <InfoRow label="الأوبريشن" value={shortName(o.employee?.full_name) || null} />
            <InfoRow label="رحلة البيع" value={<InlineSelect label="رحلة البيع" value={stageValue(o)} options={STAGE_OPTIONS} colors={STAGE_COLOR} onChange={v => saveJourney(stagePatch(v))} />} />
            <InfoRow label="حالة الطلب" value={<InlineSelect label="حالة الطلب" value={o.request_status} options={REQUEST_STATUSES} colors={REQUEST_COLOR} onChange={v => saveJourney({ request_status: v })} />} />
            <InfoRow label="المدينة" value={o.city} />
            <InfoRow label="المتابعة الجاية" value={o.follow_up_date ? <Badge label={`${o.follow_up_state} · ${fmtDay(o.follow_up_date)}`} color={FOLLOW_COLOR[o.follow_up_state]} /> : null} />
            {o.notes && <InfoRow label="ملاحظات" value={o.notes} />}
          </div>

          <UpdateForm ownerId={o.id} onSaved={saved} />

          <section>
            <h4 className="text-sm font-bold text-gray-100 mb-2">العقارات ({o.properties.length})</h4>
            {!o.properties.length && <p className="text-xs text-gray-500">ما في عقارات مضافة لهاد المالك</p>}
            <div className="space-y-2">
              {o.properties.map(p => (
                <div key={p.id} className="p-3 bg-gray-800 rounded-lg">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-100 min-w-0">{p.name} <span className="text-xs font-normal text-gray-500 font-mono" dir="ltr">{p.code}</span></p>
                    <InlineSelect label="حالة العقار" value={p.status} options={PROPERTY_STATUSES} colors={PROPERTY_STATUS_COLOR} disabled={!canStatus}
                      onChange={v => changeStatus(p.id, v)} />
                  </div>
                  <p className="mt-1 text-xs text-gray-400">{[p.property_type, p.direction, p.price > 0 && `${formatMoney(p.price)} ريال`].filter(Boolean).join(' · ')}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge label={p.marketing_agreement || 'نوع التسويق غير محدد'} color={AGREEMENT_COLOR[agreementOf(p)]} />
                    {p.accepted && <Badge label="مقبول" color="green" />}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h4 className="text-sm font-bold text-gray-100 mb-2">سجل التواصل ({o.updates.length})</h4>
            {!o.updates.length && <p className="text-xs text-gray-500">لسا ما انكتب أي تواصل مع هاد المالك</p>}
            <div className="divide-y divide-gray-800">
              {o.updates.map(u => (
                <div key={u.id} className="py-2.5">
                  <p className="text-xs text-gray-500">{formatDate(u.created_at)} · {u.by || '—'} · {u.channel}</p>
                  <p className="mt-1 text-sm text-gray-100 whitespace-pre-wrap break-words">{u.body}</p>
                  {u.next_follow_up_date && <p className="mt-1 text-xs text-gray-500">المتابعة الجاية: {formatDate(u.next_follow_up_date)}</p>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </Modal>
  );
}

const SECTIONS_KEY = 'my-owners-sections';
function useSections() {
  const [state, setState] = useState(() => {
    try { return { follow: true, owners: true, ...JSON.parse(localStorage.getItem(SECTIONS_KEY) || '{}') }; } catch { return { follow: true, owners: true }; }
  });
  const set = (k, v) => {
    const next = { ...state, [k]: v };
    try { localStorage.setItem(SECTIONS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setState(next);
  };
  return [state, set];
}

export default function MyOwnersPage() {
  const qc = useQueryClient();
  const directions = useDirections();
  const prices     = usePriceCategories();
  const [employeeId, setEmployee] = useState('');
  const [filters, setFilters]     = useState({});
  const [search, setSearch]       = useState('');
  const [openId, setOpenId]       = useState(null);
  const [showTeam, setShowTeam]   = useState(false);
  useOpenParam(setOpenId);
  const [sections, setSection]    = useSections();
  const tableRef = useRef(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['owner-board', employeeId],
    queryFn: () => ownerBoardApi.list({ employee_id: employeeId || undefined }).then(r => r.data),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['owner-board'] }); qc.invalidateQueries({ queryKey: ['owners'] }); };

  const owners     = data?.data || [];
  const manager    = !!data?.manager;
  const properties = owners.flatMap(o => o.properties);
  const contacted  = owners.filter(o => o.last_update);
  const contactedProps = contacted.reduce((n, o) => n + o.properties.length, 0);
  const accepted   = properties.filter(p => p.accepted).length;
  const rows       = owners.filter(o => passes(o, filters) && matches(o, search));
  const due        = owners.filter(o => ['اليوم', 'متأخر'].includes(o.follow_up_state) && matches(o, search))
    .sort((a, b) => a.follow_up_date.localeCompare(b.follow_up_date));
  const late       = due.filter(o => o.follow_up_state === 'متأخر').length;

  const setF = (k, v) => setFilters(f => ({ ...f, [k]: v || undefined }));
  // الضغط على رقم بالداش بورد بيفلتر الجدول وبينزل عليه
  const pick = (k, v) => {
    const next = filters[k] === v ? '' : v;
    setF(k, next);
    if (!next) return;
    setSection('owners', true);
    setTimeout(() => tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const field = (k) => ({ value: filters[k] || '', onChange: e => setF(k, e.target.value) });
  const chips = [
    filters.contacted && { key: 'contacted', group: 'التواصل', label: filters.contacted === 'yes' ? 'تم التواصل' : 'ما تم التواصل' },
    filters.accepted  && { key: 'accepted', group: 'العقارات', label: 'المقبولة' },
    filters.agreement && { key: 'agreement', group: 'نوع التسويق', label: filters.agreement },
    filters.follow    && { key: 'follow', group: 'المتابعة', label: filters.follow },
  ].filter(Boolean).map(c => ({ ...c, onClear: () => setF(c.key, '') }));

  return (
    <div>
      <PageHeader title="لوحتي (الملاك)" subtitle={manager ? 'الملاك ومتابعاتهم حسب موظف الأوبريشن' : 'الملاك المحددين إلك وعقاراتهم ومتابعاتهم'}
        actions={manager && (<>
          <Btn variant="outline" onClick={() => setShowTeam(true)}><Users size={14} /> فريق أوبريشن الملاك</Btn>
          <select value={employeeId} aria-label="الموظف" onChange={e => { setEmployee(e.target.value); setFilters({}); }}
            className="px-3 py-2 rounded-lg text-sm bg-gray-800 border border-gray-700 text-gray-200">
            <option value="">كل الملاك</option>
            <option value="none">بدون موظف</option>
            {(data?.employees || []).map(e => <option key={e.id} value={e.id}>{shortName(e.full_name)}</option>)}
          </select>
        </>)} />

      <div className="p-4 sm:p-6 space-y-5">
        {isError ? <ErrorMsg /> : isLoading ? <Loading /> : (
          <>
            <BreakdownPanel title="داش بورد" storageKey="my-owners-dashboard-open" defaultOpen active={chips}
              onClearAll={() => setFilters(f => ({ ...f, contacted: undefined, accepted: undefined, agreement: undefined, follow: undefined }))}>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 py-3">
                <KpiCard kpi={{ label: 'عقارات تم التواصل معهم', icon: PhoneCall }} count={contactedProps} total={properties.length}
                  active={filters.contacted === 'yes'} onPick={() => pick('contacted', 'yes')} note={`${contacted.length} من ${owners.length} مالك`} />
                <KpiCard kpi={{ label: 'العقارات المقبولة', icon: CheckCircle }} count={accepted} total={properties.length}
                  active={!!filters.accepted} onPick={() => pick('accepted', 'yes')} note="وافق عليها المدير بالنشر" />
                <CountBars icon={<FileSignature size={14} />} title={`العقارات المضافة (${properties.length})`} total={properties.length} emptyText="ما في عقارات"
                  items={AGREEMENTS.map(label => ({ label, count: properties.filter(p => agreementOf(p) === label).length }))}
                  isActive={i => filters.agreement === i.label} onPick={i => pick('agreement', i.label)} />
                <CountBars icon={<CalendarClock size={14} />} title="المتابعات" emptyText="ما في متابعات"
                  items={FOLLOW_STATES.map(label => ({ label, count: owners.filter(o => o.follow_up_state === label).length }))}
                  isActive={i => filters.follow === i.label} onPick={i => pick('follow', i.label)} />
              </div>
            </BreakdownPanel>

            <div className="relative max-w-xl">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="ابحث باسم المالك أو كوده أو العقار أو الجوال..."
                className="w-full pr-9 pl-9 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-sm text-gray-100 outline-none focus:border-blue-500 placeholder:text-gray-500" />
              {search && (
                <button type="button" onClick={() => setSearch('')} title="مسح البحث"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-red-400"><X size={15} /></button>
              )}
            </div>

            <SectionTab icon={<CalendarClock size={16} />} title={`متابعة اليوم (${due.length})`} badge={late > 0 && <Badge label={`${late} متأخر`} color="red" />}
              open={sections.follow} onToggle={() => setSection('follow', !sections.follow)}>
              <FollowUps items={due} onOpen={setOpenId} onSaved={refresh} />
            </SectionTab>

            <div ref={tableRef} className="scroll-mt-20">
              <SectionTab icon={<Users size={16} />} title={`${manager ? 'الملاك' : 'ملاكي'} (${rows.length})`} open={sections.owners} onToggle={() => setSection('owners', !sections.owners)}>
                <div className="space-y-3">
                  <FilterPanel activeCount={Object.values(filters).filter(Boolean).length} onClear={() => setFilters({})}>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      <Select label="نوع المالك" {...field('type')} options={opts(Object.keys(TYPE_COLOR))} />
                      <Input label="بحث برقم الجوال" placeholder="05xxxxxxxx" dir="ltr" {...field('phone')} />
                      <Select label="نوع العقار" {...field('property_type')} options={uniq(properties, p => p.property_type_id && { id: p.property_type_id, name: p.property_type }, 'name')} />
                      <Select label="الاتجاه" {...field('direction')} options={directions} />
                      <Select label="سعر العقار" {...field('price')} options={opts(prices.map(p => p.label))} />
                      <Select label="نوع التسويق" {...field('agreement')} options={opts(AGREEMENTS)} />
                      <Select label="التواصل" {...field('contacted')} options={[{ value: 'yes', label: 'تم التواصل' }, { value: 'no', label: 'ما تم التواصل' }]} />
                      <Select label="المتابعة" {...field('follow')} options={opts(FOLLOW_STATES)} />
                    </div>
                  </FilterPanel>
                  {manager && !data.employees.length && (
                    <p className="rounded-xl bg-amber-500/10 text-amber-400 text-sm p-3">
                      لسا ما حددت فريق أوبريشن الملاك. <button type="button" className="underline font-bold" onClick={() => setShowTeam(true)}>حددهم هون</button>، وبعدها وزّع الملاك عليهم.
                    </p>
                  )}
                  {data?.can_assign && data.employees.length > 0 && <AssignBar rows={rows} employees={data.employees} onDone={refresh} />}
                  <OwnersTable key={JSON.stringify([employeeId, search, filters])} rows={rows} showEmployee={manager} onOpen={setOpenId}
                    empty={owners.length ? 'ما في ملاك مطابقين' : manager ? 'ما في ملاك هون' : 'لسا ما تحددلك ملاك — المدير بيحددهم من هاي الصفحة أو من صفحة الملاك'} />
                </div>
              </SectionTab>
            </div>
          </>
        )}
      </div>

      {showTeam && <TeamModal onClose={() => setShowTeam(false)} onChanged={refresh} />}
      {openId && <OwnerFile key={openId} id={openId} onClose={() => setOpenId(null)} onSaved={refresh} />}
    </div>
  );
}
