import { PropertyBasicSection, PropertyDetailsSection, isUrl, publishDate } from '../properties/PropertySections';
import { shortName } from '../../lib/shortName';
import { useInterestLevels, withCurrentLevel } from '../../lib/useInterestLevels';
import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useOpenParam } from '../../lib/useOpenParam';
import { useDetailNav, useNavKeys, navSlideClass } from '../../lib/useDetailNav';
import { DetailNav, NavLoadingBar } from '../../components/ui/DetailNav';
import * as XLSX from 'xlsx';
import { leadsApi, leadRequestsApi, visitsApi, employeesApi, operationAssignmentsApi, specialistAssignmentsApi, lookupApi } from '../../api/services';
import { PageHeader, useIsAdmin } from '../../components/layout/Layout';
import useAuthStore from '../../store/authStore';
import {
  PhoneText, MoneyInput, formatMoney, Btn, Badge, Table, Tr, Td, Modal, Input, Select,
  Textarea, SearchBox, Avatar, Card, Loading, InfoRow, FilterPanel, BreakdownPanel, CountBars, DateField, InlineSelect,
} from '../../components/ui';
import { Plus, Pencil, Trash2, Calendar, Users, X, UserCheck, Home, Download, Compass, Banknote, CircleDot, ChevronDown, Phone, MessageCircle, MapPin, Check, StickyNote, History, Send } from 'lucide-react';

export const formatDate = (str) => {
  if (!str) return '—';
  const d = new Date(str);
  return isNaN(d) ? str : d.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
};

const isoLocal = (d) => (d ? new Date(d) : new Date()).toLocaleDateString('en-CA');
const toDateInput = (d) => d ? String(d).slice(0, 10) : '';

export const STATUS_COLOR = { مفتوح: 'green', مغلق: 'gray' };
const FOLLOW_COLOR = { اليوم: 'amber', قادم: 'green', متأخر: 'red' };

// حالة المتابعة من تاريخها مقارنة باليوم (بتوقيت الجهاز)
const followUpStatus = (date) => {
  if (!date) return null;
  const d = String(date).slice(0, 10);
  const t = new Date(); const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  return d === today ? 'اليوم' : d > today ? 'قادم' : 'متأخر';
};


// ليبل ملوّن فيه سهم — قائمة منسدلة لتغيير القيمة من الجدول مباشرة
function BadgeSelect(props) {
  return <InlineSelect {...props} />;
}

// درجة الاهتمام بتتبع رحلة العميل لحالها: التعديل للأدمن بس، والباقي عرض
function LevelSelect({ value, onChange }) {
  const { isAdmin } = useIsAdmin();
  const { names, colors } = useInterestLevels();
  return <BadgeSelect disabled={!isAdmin} value={value} options={withCurrentLevel(names, value)} colors={colors} onChange={onChange} />;
}

// "بين 4-10M" بالعربي بتنعرض "10M-4" — نعزل المقطع الرقمي كنص LTR
export const ltrNums = (s) => String(s).replace(/[\d.]+\s*[-–]\s*[\d.]+\s*M?/g, m => `⁦${m}⁩`);

function FollowUpBadge({ date }) {
  const s = followUpStatus(date);
  return s ? <Badge label={s} color={FOLLOW_COLOR[s]} /> : null;
}
const SOURCES = ['حراج','عقار','بيوت','ديل','موقع مكانة','مباشر','اتصال','تيك توك','سناب','تويتر','انستجرام','برودكاست','لوحة','يوتيوب','مجتمع','إعادة استهداف','سيتي سكيب','أخرى'];
const todayISO = () => new Date().toISOString().slice(0, 10);

export const SPECIALIST_STAGES = ['معلومات واستفسارات', 'زيارة', 'تفاهم وتفاوض', 'حجز', 'بيع'];
const OP_STATUS_COLOR    = { 'يبغى تواصل هاتفي': 'gray', 'عنده استفسارات أكثر': 'blue', 'اهتمام مبدئي': 'amber' };
const STAGE_COLOR        = { 'معلومات واستفسارات': 'blue', زيارة: 'purple', 'تفاهم وتفاوض': 'amber', حجز: 'teal', بيع: 'green' };

export const APPLICANT_TYPES = ['مهتم', 'مشتري', 'مستأجر', 'وسيط', 'وكيل', 'مطور'];
export const APPLICANT_COLOR = { مهتم: 'gray', مشتري: 'green', مستأجر: 'teal', وسيط: 'purple', وكيل: 'blue', مطور: 'amber' };

// رقم واتساب: الدولي (+) زي ما هو، والمحلي بياخد مفتاح السعودية
const waPhone = (p = '') => { const d = p.replace(/\D/g, ''); return p.trim().startsWith('+') || d.startsWith('966') ? d : '966' + d.replace(/^0/, ''); };

// كرت المهتم على الجوال: المهم ظاهر دايماً، والباقي لما ينفتح
function LeadMobileCard({ lead, onOpen, onEdit, onQuick }) {
  const [open, setOpen] = useState(false);
  const closed = lead.request_status === 'مغلق';
  const codes  = (lead.properties || []).map(p => p.property_code).filter(Boolean);
  const follow = !closed && lead.follow_up_date;
  const action = 'h-11 flex items-center justify-center gap-1.5 rounded-lg border border-gray-700 text-sm font-semibold text-gray-200 active:bg-gray-800';
  const row = (label, value) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-xs text-gray-500 shrink-0">{label}</dt>
      <dd className="text-sm text-gray-200 text-left min-w-0 break-words">{value || '—'}</dd>
    </div>
  );
  return (
    <div className="rounded-xl border border-gray-700 bg-gray-900 overflow-hidden">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="w-full p-3 text-start active:bg-gray-800/60">
        {/* الاسم والسهم، تحتهم الرقم وجنبه الليبلات مع بعض */}
        <span className="flex items-center gap-2">
          <span className="flex-1 min-w-0 truncate text-base font-bold text-gray-100">{lead.name || 'بدون اسم'}</span>
          <ChevronDown size={18} className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-gray-300">
          {lead.phone ? <PhoneText value={lead.phone} /> : <span className="text-gray-500">بدون رقم</span>}
          <span className="ms-auto flex items-center gap-1.5">
            {lead.request_status && <Badge label={lead.request_status} color={STATUS_COLOR[lead.request_status]} />}
            {lead.applicant_type && <Badge label={lead.applicant_type} color={APPLICANT_COLOR[lead.applicant_type]} />}
          </span>
        </span>
        <span className="mt-2 grid grid-cols-2 gap-3 text-xs">
          <span className="min-w-0">
            <span className="block text-gray-500">الأوبريشن</span>
            <span className="block truncate text-gray-200">{shortName(lead.operation_employee?.full_name) || '—'}</span>
          </span>
          <span className="min-w-0">
            <span className="block text-gray-500">كود العقار</span>
            <span className="block truncate font-semibold text-blue-400">
              {codes.length ? <bdi dir="ltr">{codes[0]}</bdi> : '—'}{codes.length > 1 && ` +${codes.length - 1}`}
            </span>
          </span>
        </span>
      </button>

      {open && (
        <div className="border-t border-gray-700 px-3 pb-3">
          <dl className="divide-y divide-gray-800">
            {codes.length > 1 && row('كل العقارات', <bdi dir="ltr">{codes.join(', ')}</bdi>)}
            {row('الأخصائي', shortName(lead.broker_employee?.full_name))}
            {row('فئة العقار', lead.property_type?.name)}
            {row('فئة السعر', lead.price_category && ltrNums(lead.price_category))}
            {row('المتابعة', follow && <span className="inline-flex items-center gap-2">{formatDate(lead.follow_up_date)} <FollowUpBadge date={lead.follow_up_date} /></span>)}
            {row('صفة المتقدم', <BadgeSelect label="صفة المتقدم" value={lead.applicant_type} options={APPLICANT_TYPES} colors={APPLICANT_COLOR}
              onChange={v => onQuick({ applicant_type: v })} />)}
            {row('حالة الطلب', <BadgeSelect value={lead.request_status} options={['مفتوح', 'مغلق']} colors={STATUS_COLOR}
              onChange={v => onQuick({ request_status: v })} />)}
            {row('درجة الاهتمام', <LevelSelect value={lead.update_status}
              onChange={v => onQuick({ update_status: v, update_date: todayISO() })} />)}
            {row('تاريخ التحديث', lead.update_date && formatDate(lead.update_date))}
          </dl>
          {lead.update_notes && (
            <div className="border-t border-gray-800 py-2">
              <p className="text-xs text-gray-500">آخر تحديث</p>
              <p className="mt-1 text-sm text-gray-200 whitespace-pre-wrap break-words">{lead.update_notes}</p>
            </div>
          )}
          <Btn onClick={onOpen} className="w-full h-11 justify-center mt-2">فتح صفحة المهتم</Btn>
          {lead.phone && (
            <div className="grid grid-cols-2 gap-2 mt-2">
              <a href={`tel:${lead.phone}`} className={action}><Phone size={15} /> اتصال</a>
              <a href={`https://wa.me/${waPhone(lead.phone)}`} target="_blank" rel="noopener noreferrer" className={action}><MessageCircle size={15} /> واتساب</a>
            </div>
          )}
          <div className="mt-2">
            <button type="button" onClick={onEdit} className={`w-full ${action}`}><Pencil size={14} /> تعديل</button>
          </div>
        </div>
      )}
    </div>
  );
}

const LEAD_COLUMNS = {
  created: 'تاريخ الإضافة', name: 'اسم المهتم', operation: 'الأوبريشن', applicant: 'صفة المتقدم', phone: 'رقم التواصل',
  ptype: 'فئة العقار', code: 'كود العقار', price: 'فئة السعر', status: 'حالة الطلب',
  follow_date: 'تاريخ المتابعة', follow_status: 'حالة المتابعة', update_status: 'درجة الاهتمام', update_date: 'تاريخ التحديث',
  notes: 'تحديث حالة الطلب', actions: '',
};
const REST_COLUMNS    = ['status', 'follow_date', 'follow_status', 'update_date', 'notes', 'actions'];
const SALES_COLUMNS   = ['name', 'operation', 'applicant', 'phone', 'ptype', 'price', 'update_status', ...REST_COLUMNS];
const MANAGER_COLUMNS = ['created', 'operation', 'applicant', 'name', 'phone', 'ptype', 'code', 'update_status', 'status', 'actions'];

export default function LeadsPage() {
  const { names: levelNames } = useInterestLevels();
  const qc = useQueryClient();
  const [search, setSearch]         = useState('');
  // فلاتر جاية من الرابط (مثلاً من الصفحة الرئيسية: ?employee_id=5&follow_up_status=متأخر)
  const [filters, setFilters]       = useState(() => {
    const q = new URLSearchParams(window.location.search);
    return Object.fromEntries(['employee_id', 'specialist_id', 'follow_up_status', 'request_status']
      .filter(k => q.get(k)).map(k => [k, q.get(k)]));
  });
  const [showForm, setShowForm]     = useState(false);
  const [showDetail, setShowDetail] = useState(null);
  useOpenParam(setShowDetail);
  const [editing, setEditing]       = useState(null);
  const [exporting, setExporting]   = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['leads', search, filters],
    queryFn: () => leadsApi.list({ search, ...filters }).then(r => r.data),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  // الإدارة إلها ترتيب أعمدة خاص (مع تاريخ الإضافة وكود العقار)، وفريق المبيعات على الترتيب الأساسي
  const { isAdmin, can } = useAuthStore();
  const columns = isAdmin() || can('leads', 'approve') ? MANAGER_COLUMNS : SALES_COLUMNS;
  const detail = useDetailNav({ pageInfo: data?.data, current: showDetail, setCurrent: setShowDetail, setFilters });

  // أي تغيير بالفلاتر بيرجّع لأول صفحة
  const setF = (k, v) => setFilters(f => ({ ...f, [k]: v || undefined, page: undefined }));
  const toggleF = (k, v) => setFilters(f => ({ ...f, [k]: String(f[k]) === String(v) ? undefined : v, page: undefined }));
  const hasDate    = !!(filters.date_from || filters.date_to);
  const FILTER_KEYS = ['employee_id', 'specialist_id', 'applicant_type', 'phone', 'update_status', 'property_type_id', 'direction', 'price_category', 'request_status', 'follow_up_status'];
  const activeFilters = FILTER_KEYS.filter(k => filters[k]).length;
  const hasFilters = activeFilters > 0;
  const clearFilters = () => setFilters(f => ({ date_from: f.date_from, date_to: f.date_to }));

  const deleteMut = useMutation({
    mutationFn: leadsApi.delete,
    onSuccess: () => { toast.success('تم حذف المهتم'); detail.close(); qc.invalidateQueries(['leads']); },
  });

  // تعديل سريع من الجدول (حالة الطلب / درجة الاهتمام)
  const quickMut = useMutation({
    mutationFn: ({ id, ...data }) => leadsApi.update(id, data),
    onSuccess: () => { toast.success('تم الحفظ'); return qc.invalidateQueries({ queryKey: ['leads'] }); },
  });

  const stats        = data?.stats         || {};
  const byBudget     = data?.by_budget     || [];
  const byDirection  = data?.by_direction  || [];
  const byStatus     = data?.by_status     || [];
  const byType       = data?.by_type       || [];
  const byOperation  = data?.by_operation  || [];
  const ownOnly      = !!data?.own_only; // الموظف بيشوف مهتمينه بس
  const bySpecialist = data?.by_specialist || [];
  const byApplicant  = data?.by_applicant  || APPLICANT_TYPES.map(label => ({ label, count: 0 }));
  const byFollowUp   = data?.by_follow_up  || ['اليوم', 'قادم', 'متأخر'].map(label => ({ label, count: 0 }));

  // الاختيارات الفعّالة من كروت التوزيع — بتبيّن لما السيكشن يكون مسكّر
  const BREAKDOWN = [
    ['price_category', 'الميزانية'], ['direction', 'الاتجاه'], ['property_type_id', 'النوع', byType], ['request_status', 'الحالة'],
    ['employee_id', 'الأوبريشن', byOperation], ['specialist_id', 'الأخصائي', bySpecialist],
    ['follow_up_status', 'المتابعة'], ['applicant_type', 'الصفة'],
  ];
  const breakdownActive = BREAKDOWN.filter(([k]) => filters[k]).map(([k, group, list]) => ({
    key: k, group, onClear: () => setF(k, ''),
    label: list?.find(x => String(x.id) === String(filters[k]))?.label || filters[k],
  }));
  const clearBreakdown = () => setFilters(f => ({ ...f, ...Object.fromEntries(BREAKDOWN.map(([k]) => [k, undefined])), page: undefined }));

  // التصدير بياخد نفس الفترة والفلاتر المطبّقة على الصفحة
  const handleExport = async () => {
    setExporting(true);
    try {
      const res     = await leadsApi.export({ search, ...filters });
      const records = res.data?.data || [];

      if (!records.length) {
        toast.error('لا توجد بيانات ضمن الفترة المحددة');
        return;
      }

      const rows = records.map(l => ({
        'الكود':            l.lead_code,
        'الاسم':            l.name,
        'الهاتف':           l.phone,
        'الصفة':            l.applicant_type,
        'نوع العقار':        l.property_type?.name || '—',
        'الاتجاه':          l.direction || '—',
        'الميزانية':        l.budget,
        'فئة السعر':        l.price_category || '—',
        'درجة الاهتمام':    l.update_status || '—',
        'التصنيف':          l.classification || '—',
        'حالة الطلب':       l.request_status,
        'الأوبريشن':        l.operation_employee?.full_name || '—',
        'الأخصائي':         l.broker_employee?.full_name || '—',
        'تاريخ الإضافة':    l.created_at?.slice(0, 10),
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'المهتمون');
      const period = hasDate ? `${filters.date_from || 'start'}-${filters.date_to || todayISO()}` : 'all';
      XLSX.writeFile(wb, `leads-${period}.xlsx`);
      toast.success(`تم تصدير ${records.length} مهتم`);
    } catch { toast.error('فشل التصدير'); }
    finally { setExporting(false); }
  };

  return (
    <div>
      <PageHeader
        title="إدارة المهتمين"
        subtitle="إدارة قاعدة بيانات العملاء المهتمين"
        actions={
          <>
            <SearchBox value={search} onChange={v => { setSearch(v); setFilters(f => ({ ...f, page: undefined })); }} placeholder="بحث بالاسم أو الكود..." />
            <Btn onClick={() => { setEditing(null); setShowForm(true); }}>
              <Plus size={16}/> إضافة مهتم جديد
            </Btn>
          </>
        }
      />

      <div className="p-4 sm:p-6 space-y-6">
        {/* ① الفترة + التصدير */}
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-[calc(50%-6px)] sm:w-44">
              <Input label="من تاريخ" type="date" value={filters.date_from || ''} onChange={e => setF('date_from', e.target.value)} />
            </div>
            <div className="w-[calc(50%-6px)] sm:w-44">
              <Input label="إلى تاريخ" type="date" value={filters.date_to || ''} onChange={e => setF('date_to', e.target.value)} />
            </div>
            <Btn variant="outline" loading={exporting} onClick={handleExport} className="h-[42px] w-full sm:w-auto justify-center">
              <Download size={14}/> تصدير إكسل
            </Btn>
            {hasDate && (
              <Btn variant="ghost" onClick={() => setFilters(f => ({ ...f, date_from: undefined, date_to: undefined, page: undefined }))} className="h-[42px]">
                <X size={13}/> كل الفترات
              </Btn>
            )}
            <p className="text-xs text-gray-500 sm:mr-auto pb-2.5">
              {hasDate ? 'الأرقام والقائمة والتصدير حسب المهتمين المضافين بالفترة المحددة' : 'بدون فترة = كل المهتمين'}
            </p>
          </div>
        </div>

        {/* ② العدادات — كل رقم بيفلتر القائمة */}
        <div className="space-y-3">
          <div className="flex items-center gap-3 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5">
            <Users size={18} className="text-blue-400 shrink-0" />
            <span className="text-sm font-bold text-gray-300">عدد العملاء</span>
            <span className="text-2xl font-black tabular-nums text-blue-400">{stats.total ?? '—'}</span>
          </div>
          <BreakdownPanel title="داش بورد المهتمين" storageKey="leads-breakdown-open"
            hint="الميزانية، الاتجاه، النوع، الحالة، الموظفين، المتابعة والصفة — اضغط لعرضها"
            active={breakdownActive} onClearAll={clearBreakdown}>
            <div className="grid grid-cols-2 md:grid-cols-4 min-[1700px]:grid-cols-8 gap-3 py-3">
              <CountBars icon={<Banknote size={14}/>} title="حسب الميزانية" items={byBudget}
                isActive={i => String(filters.price_category) === String(i.label)} onPick={i => toggleF('price_category', i.label)} />
              <CountBars icon={<Compass size={14}/>} title="حسب الاتجاه" items={byDirection}
                isActive={i => String(filters.direction) === String(i.label)} onPick={i => toggleF('direction', i.label)} />
              <CountBars icon={<Home size={14}/>} title="حسب النوع" items={byType}
                isActive={i => String(filters.property_type_id) === String(i.id)} onPick={i => toggleF('property_type_id', i.id)} />
              <CountBars icon={<CircleDot size={14}/>} title="حسب الحالة" items={byStatus}
                isActive={i => String(filters.request_status) === String(i.label)} onPick={i => toggleF('request_status', i.label)} />
              {!ownOnly && <CountBars icon={<UserCheck size={14}/>} title="حسب الأوبريشن" items={byOperation}
                isActive={i => String(filters.employee_id) === String(i.id)} onPick={i => toggleF('employee_id', i.id)} />}
              <CountBars icon={<Users size={14}/>} title="حسب الأخصائيين" items={bySpecialist} emptyText="ما في مهتمين عند أخصائي"
                isActive={i => String(filters.specialist_id) === String(i.id)} onPick={i => toggleF('specialist_id', i.id)} />
              <CountBars icon={<Calendar size={14}/>} title="حسب المتابعة" items={byFollowUp}
                isActive={i => String(filters.follow_up_status) === String(i.label)} onPick={i => toggleF('follow_up_status', i.label)} />
              <CountBars icon={<UserCheck size={14}/>} title="حسب صفة المتقدم" items={byApplicant}
                isActive={i => String(filters.applicant_type) === String(i.label)} onPick={i => toggleF('applicant_type', i.label)} />
            </div>
          </BreakdownPanel>
        </div>

        {/* ③ الفلاتر */}
        <FilterPanel activeCount={activeFilters} onClear={clearFilters}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {!ownOnly && <Select label="الأوبريشن" value={filters.employee_id || ''} onChange={e => setF('employee_id', e.target.value)}
              options={byOperation.map(e => ({ value: String(e.id), label: e.label }))} />}
            <Select label="الأخصائي" value={filters.specialist_id || ''} onChange={e => setF('specialist_id', e.target.value)}
              options={bySpecialist.map(e => ({ value: String(e.id), label: e.label }))} />
            <Select label="الصفة" value={filters.applicant_type || ''} onChange={e => setF('applicant_type', e.target.value)}
              options={APPLICANT_TYPES.map(v => ({ value: v, label: v }))} />
            <Input label="بحث برقم الجوال" placeholder="05xxxxxxxx" value={filters.phone || ''}
              onChange={e => setF('phone', e.target.value)} dir="ltr" />
            <Select label="درجة الاهتمام" value={filters.update_status || ''} onChange={e => setF('update_status', e.target.value)}
              options={withCurrentLevel(levelNames, filters.update_status).map(v => ({ value: v, label: v }))} />
            <Select label="نوع العقار" value={filters.property_type_id || ''} onChange={e => setF('property_type_id', e.target.value)}
              options={byType.map(t => ({ value: String(t.id), label: t.label }))} />
            <Select label="الاتجاه" value={filters.direction || ''} onChange={e => setF('direction', e.target.value)}
              options={byDirection.map(d => ({ value: d.label, label: d.label }))} />
            <Select label="السعر" value={filters.price_category || ''} onChange={e => setF('price_category', e.target.value)}
              options={byBudget.map(b => ({ value: b.label, label: ltrNums(b.label) }))} />
            <Select label="حالة الطلب" value={filters.request_status || ''} onChange={e => setF('request_status', e.target.value)}
              options={[{ value: 'مفتوح', label: 'طلب مفتوح' }, { value: 'مغلق', label: 'طلب مغلق' }]} />
          </div>
        </FilterPanel>

        {/* Leads Table */}
        <Card title="قائمة المهتمين">
            {isLoading ? <Loading /> : (<>
              {/* الجوال: كروت مختصرة بتفتح بالضغط — الشاشات الأكبر: الجدول */}
              <div className="sm:hidden p-2.5 space-y-2.5">
                {data?.data?.data?.map(lead => (
                  <LeadMobileCard key={lead.id} lead={lead}
                    onOpen={() => detail.open(lead.id)}
                    onEdit={() => { setEditing(lead); setShowForm(true); }}
                    onQuick={patch => quickMut.mutateAsync({ id: lead.id, ...patch })} />
                ))}
              </div>
              <div className="hidden sm:block">
              <Table headers={columns.map(k => LEAD_COLUMNS[k])}>
                {data?.data?.data?.map(lead => {
                  const closed = lead.request_status === 'مغلق';
                  const codes  = (lead.properties || []).map(p => p.property_code).filter(Boolean);
                  const dash = <span className="text-gray-600 text-xs">—</span>;
                  const cells = {
                    name: <Td key="name" className="text-sm font-semibold text-gray-100 whitespace-nowrap">{lead.name || dash}</Td>,
                    operation: <Td key="operation" className="text-xs">{shortName(lead.operation_employee?.full_name) || dash}</Td>,
                    applicant: <Td key="applicant">
                      <BadgeSelect label="صفة المتقدم" value={lead.applicant_type} options={APPLICANT_TYPES} colors={APPLICANT_COLOR}
                        onChange={v => quickMut.mutateAsync({ id: lead.id, applicant_type: v })} />
                    </Td>,
                    phone: <Td key="phone" className="text-gray-400"><PhoneText value={lead.phone} /></Td>,
                    ptype: <Td key="ptype" className="text-xs">{lead.property_type?.name || dash}</Td>,
                    price: <Td key="price" className="text-xs whitespace-nowrap">{lead.price_category ? ltrNums(lead.price_category) : dash}</Td>,
                    status: <Td key="status">
                      <BadgeSelect value={lead.request_status} options={['مفتوح', 'مغلق']} colors={STATUS_COLOR}
                        onChange={v => quickMut.mutateAsync({ id: lead.id, request_status: v })} />
                    </Td>,
                    follow_date: <Td key="follow_date" className="text-xs whitespace-nowrap">{!closed && lead.follow_up_date ? formatDate(lead.follow_up_date) : dash}</Td>,
                    follow_status: <Td key="follow_status">{!closed && lead.follow_up_date ? <FollowUpBadge date={lead.follow_up_date} /> : dash}</Td>,
                    update_status: <Td key="update_status">
                      <LevelSelect value={lead.update_status}
                        onChange={v => quickMut.mutateAsync({ id: lead.id, update_status: v, update_date: todayISO() })} />
                    </Td>,
                    update_date: <Td key="update_date" className="text-xs whitespace-nowrap">{lead.update_date ? formatDate(lead.update_date) : dash}</Td>,
                    notes: <Td key="notes" className="text-xs max-w-[220px]">
                      {lead.update_notes ? <p className="truncate" title={lead.update_notes}>{lead.update_notes}</p> : dash}
                    </Td>,
                    actions: <Td key="actions">
                      <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                        <Btn size="sm" variant="ghost" onClick={() => { setEditing(lead); setShowForm(true); }}>
                          <Pencil size={13}/>
                        </Btn>
                      </div>
                    </Td>,
                    created: <Td key="created" className="text-xs whitespace-nowrap">{lead.created_at ? formatDate(lead.created_at) : dash}</Td>,
                    code: <Td key="code" className="text-xs whitespace-nowrap">
                      {codes.length ? <span title={codes.join('، ')}><span dir="ltr" className="font-mono">{codes[0]}</span>{codes.length > 1 && <span className="text-gray-500"> +{codes.length - 1}</span>}</span> : dash}
                    </Td>,
                  };
                  return <Tr key={lead.id} onClick={() => detail.open(lead.id)}>{columns.map(k => cells[k])}</Tr>;
                })}
              </Table>
              </div>
            </>)}
            {!isLoading && data?.data?.data?.length === 0 && (
              <p className="text-center text-sm text-gray-500 py-10">لا يوجد مهتمين مطابقين</p>
            )}
            {(data?.data?.last_page || 1) > 1 && (
              <div className="flex items-center justify-center gap-3 text-sm p-3 border-t border-gray-700">
                <Btn size="sm" variant="outline" disabled={(data.data.current_page || 1) <= 1}
                  onClick={() => setFilters(f => ({ ...f, page: (data.data.current_page || 1) - 1 }))}>السابق</Btn>
                <span className="text-gray-400">صفحة {data.data.current_page} من {data.data.last_page} · {data.data.total} مهتم</span>
                <Btn size="sm" variant="outline" disabled={data.data.current_page >= data.data.last_page}
                  onClick={() => setFilters(f => ({ ...f, page: data.data.current_page + 1 }))}>التالي</Btn>
              </div>
            )}
        </Card>
      </div>

      <LeadForm open={showForm} onClose={() => setShowForm(false)} editing={editing} ownOnly={ownOnly} />
      {showDetail && <LeadDetail id={showDetail} onClose={detail.close} nav={detail.nav} deleting={deleteMut.isPending}
        onDelete={() => confirm('حذف المهتم؟') && deleteMut.mutate(showDetail)} />}

    </div>
  );
}

const LEAD_DEFAULTS = {
  name: '', phone: '', applicant_type: 'مهتم', source: 'مباشر',
  classification: 'استفسار', seriousness_level: '1',
  purchase_goal: 'سكن', request_status: 'مفتوح',
  property_type_id: '', operation_employee_id: '', direction: '',
  properties: [],
};

// بطاقة عقار مختصرة: الكود - الحي - المنطقة - السعر - النوع
function PropertyChip({ p, onRemove, bare }) {
  return (
    <div className={`flex items-start gap-3 p-3 ${bare ? '' : 'rounded-xl bg-gray-800 border border-gray-700'}`}>
      <Home size={16} className="text-blue-400 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-5 gap-x-3 gap-y-1 text-xs">
        <div>
          <p className="text-gray-500">الكود</p>
          <p className="font-bold text-gray-100 tabular-nums"><bdi dir="ltr">{p.property_code}</bdi></p>
        </div>
        <div><p className="text-gray-500">الحي</p><p className="text-gray-200">{p.neighborhood?.name || '—'}</p></div>
        <div><p className="text-gray-500">المنطقة</p><p className="text-gray-200">{p.city?.name || '—'}</p></div>
        <div><p className="text-gray-500">السعر</p><p className="text-blue-300 font-semibold">{Number(p.listed_price) > 0 ? `${formatMoney(p.listed_price)} ريال` : '—'}</p></div>
        <div><p className="text-gray-500">النوع</p><p className="text-gray-200">{p.property_type?.name || '—'}</p></div>
      </div>
      {onRemove && (
        <button type="button" onClick={onRemove} title="إزالة" className="text-gray-500 hover:text-red-400 shrink-0">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

// اقتراحات كود العقار أثناء الكتابة: بتلف أي حقل كود، وبتعرض العقارات المطابقة تحته (أسهم + Enter أو كبسة)
function PropertySuggest({ q, onPick, onNew, paused, excludeIds = [], children }) {
  const [focused, setFocused] = useState(false);
  const [debounced, setDebounced] = useState('');
  const [hi, setHi] = useState(0);
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 200); return () => clearTimeout(t); }, [q]);
  useEffect(() => setHi(0), [debounced]);

  const { data, isFetching } = useQuery({
    queryKey: ['property-suggest', debounced],
    queryFn:  () => leadsApi.propertySuggest(debounced).then(r => r.data.data || []),
    enabled:  focused && debounced.length > 0,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const items = (data || []).filter(p => !excludeIds.includes(p.id));
  const show = !paused && focused && debounced.length > 0 && (items.length > 0 || !isFetching);

  const pick = (p) => { onPick(p); setFocused(false); };
  // بيرجع true إذا الكبسة انمسكت هون (حتى الحقل ما يعمل Enter تبعه)
  const onKeyDown = (e) => {
    if (!show || !items.length) return false;
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => (h + 1) % items.length); return true; }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setHi(h => (h - 1 + items.length) % items.length); return true; }
    if (e.key === 'Enter')     { e.preventDefault(); pick(items[hi]); return true; }
    if (e.key === 'Escape')    { setFocused(false); return true; }
    return false;
  };

  return (
    <div className="relative" onFocus={() => setFocused(true)} onBlur={() => setTimeout(() => setFocused(false), 150)}>
      {children(onKeyDown)}
      {show && (
        <div className="absolute z-50 top-full mt-1 inset-x-0 min-w-[240px] max-h-64 overflow-y-auto rounded-xl border border-gray-700 bg-gray-900 shadow-xl text-xs">
          {items.length === 0 ? (
            <div className="px-3 py-2 space-y-1.5">
              <p className="text-gray-500">ما في عقار بيطابق "{debounced}"</p>
              {onNew && !isFetching && (
                <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => { setFocused(false); onNew(debounced); }}
                  className="font-semibold text-blue-300 hover:text-blue-200 inline-flex items-center gap-1"><Plus size={13} /> إضافة عقار جديد</button>
              )}
            </div>
          ) : items.map((p, i) => (
            <button key={p.id} type="button" onMouseDown={e => e.preventDefault()} onClick={() => pick(p)} onMouseEnter={() => setHi(i)}
              className={`w-full text-right px-3 py-2 flex items-center gap-2 border-b border-gray-800 last:border-0 ${i === hi ? 'bg-blue-500/15' : ''}`}>
              <span className="font-mono font-bold text-gray-100" dir="ltr">{p.property_code}</span>
              <span className="text-gray-400 truncate flex-1">{[p.property_type?.name, p.neighborhood?.name].filter(Boolean).join(' · ')}</span>
              {Number(p.listed_price) > 0 ? <span className="text-blue-300 shrink-0">{formatMoney(p.listed_price)}</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// عقار مش موجود بالنظام: الموظف بيختار النوع والكود بيعطيه النظام، وباقي بياناته بتتكمل من صفحة العقارات
function NewPropertyBox({ missing, onAdded, onCancel }) {
  const qc = useQueryClient();
  const [form, setForm]     = useState({ property_type_id: '', neighborhood_id: '', property_code: missing || '' });
  const [errors, setErrors] = useState({});
  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };
  const { data: types = [] } = useQuery({ queryKey: ['property-types-list'], queryFn: () => lookupApi.propertyTypes().then(r => r.data.data || []), staleTime: 300_000 });
  const { data: hoods = [] } = useQuery({ queryKey: ['lookup-all-neighborhoods'], queryFn: () => lookupApi.allNeighborhoods().then(r => r.data || []), staleTime: 300_000 });
  const mut = useMutation({
    mutationFn: () => leadsApi.propertyStore({ property_type_id: Number(form.property_type_id), neighborhood_id: Number(form.neighborhood_id), property_code: form.property_code.trim() }),
    onSuccess: (res) => {
      toast.success(res.data?.message || 'انضاف العقار', { duration: 6000 });
      ['properties', 'property-suggest'].forEach(k => qc.invalidateQueries({ queryKey: [k] }));
      onAdded(res.data.data);
    },
    onError: (err) => {
      if (!err.response) toast.error('ما انضاف العقار، جرّب مرة تانية');
      setErrors(Object.fromEntries(Object.entries(err.response?.data?.errors || {}).map(([k, v]) => [k, [].concat(v)[0]])));
    },
  });
  const ready = form.property_type_id && form.neighborhood_id && form.property_code.trim();
  return (
    <div className="p-3 rounded-xl border border-dashed border-gray-600 space-y-3" data-new-property>
      <p className="text-sm font-semibold text-gray-200">إضافة عقار جديد</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Select label="نوع العقار *" error={errors.property_type_id} value={form.property_type_id} onChange={e => set('property_type_id', e.target.value)}
          options={types.map(t => ({ value: String(t.id), label: t.name }))} />
        <Select label="الحي *" error={errors.neighborhood_id} value={form.neighborhood_id} onChange={e => set('neighborhood_id', e.target.value)}
          options={hoods.map(n => ({ value: String(n.id), label: n.city?.name ? `${n.name} (${n.city.name})` : n.name }))} />
        <Input label="الكود *" error={errors.property_code} value={form.property_code} maxLength={30} autoComplete="off" placeholder="اكتب كود العقار"
          dir={form.property_code ? 'ltr' : 'rtl'} onChange={e => set('property_code', e.target.value)}
          onKeyDown={e => { if (e.key !== 'Enter') return; e.preventDefault(); if (ready && !mut.isPending) mut.mutate(); }} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn size="sm" disabled={!ready} loading={mut.isPending} onClick={() => mut.mutate()}><Plus size={13} /> إضافة العقار</Btn>
        <Btn size="sm" variant="ghost" onClick={onCancel}>إلغاء</Btn>
        <span className="text-xs text-gray-500">أي كود مقبول إذا مش موجود بالنظام. بينحفظ بقسم العقارات، وباقي بياناته بتتكمل من هناك.</span>
      </div>
    </div>
  );
}

// العقارات اللي المهتم مهتم فيها — بيكتب الكود وبتنجاب بيانات العقار تلقائياً
function InterestedProperties({ value = [], onChange, onPending, required, error }) {
  const [code, setCode]       = useState('');
  const [looking, setLooking] = useState(false);
  // null = مسكّر، '' = عقار جديد، أو الكود اللي انكتب وما طلع موجود
  const [missing, setMissing] = useState(null);
  const isNew = missing !== null;
  useEffect(() => { onPending(isNew); return () => onPending(false); }, [isNew, onPending]);

  const add = async () => {
    const c = code.trim();
    if (!c) return;
    setLooking(true);
    try {
      const p = (await leadsApi.propertyLookup(c)).data.data;
      if (value.some(x => x.id === p.id)) toast.error('العقار مضاف من قبل');
      else { onChange([...value, p]); setCode(''); }
    } catch (err) {
      if (err.response?.status === 404) setMissing(c);
      else if (!err.response?.data?.message) toast.error('ما في عقار بهاد الكود');   // غير هيك الرسالة بتطلع من client.js
    } finally { setLooking(false); }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <PropertySuggest q={code} excludeIds={value.map(x => x.id)} onNew={setMissing} paused={isNew}
            onPick={p => { onChange([...value, p]); setCode(''); }}>
            {(suggestKey) => (
              <Input dir="ltr" label={`كود العقار المهتم فيه${required ? ' *' : ''}`} error={!isNew && !value.length && error} value={code} placeholder="اكتب أول الكود… مثلاً 7" autoComplete="off"
                onChange={e => { setCode(e.target.value); setMissing(null); }}
                onKeyDown={e => { if (suggestKey(e)) return; if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
            )}
          </PropertySuggest>
        </div>
        <Btn variant="outline" onClick={add} loading={looking}><Plus size={14} /> إضافة</Btn>
      </div>
      {isNew ? <NewPropertyBox missing={missing} onCancel={() => setMissing(null)}
        onAdded={p => { onChange([...value, p]); setCode(''); setMissing(null); }} />
        : <button type="button" onClick={() => setMissing('')} className="text-xs font-semibold text-blue-300 hover:text-blue-200 inline-flex items-center gap-1"><Plus size={13} /> العقار مش موجود؟ إضافة عقار جديد</button>}
      {value.map(p => (
        <PropertyChip key={p.id} p={p} onRemove={() => onChange(value.filter(x => x.id !== p.id))} />
      ))}
    </div>
  );
}

export function LeadForm({ open, onClose, editing, ownOnly, onSaved }) {
  const myId = useAuthStore(s => s.employee?.id);
  const { names: levelNames } = useInterestLevels();
  const qc = useQueryClient();
  const [form, setForm] = useState(LEAD_DEFAULTS);
  const [propertyError, setPropertyError] = useState('');
  // كود العقار إلزامي للجديد. القديم اللي بدون عقار من قبل بيضل يتعدل
  const needsProperty = !editing || !!editing.properties?.length;
  const [pendingCode, setPendingCode] = useState(false);   // بوكس العقار الجديد مفتوح ولسا ما انضاف
  const [loading, setLoading] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const { data: assignData } = useQuery({
    queryKey: ['operation-assignments'],
    queryFn:  () => operationAssignmentsApi.list().then(r => r.data),
    enabled:  open,
  });
  const assignments = assignData?.data || [];

  const { data: employeesData } = useQuery({
    queryKey: ['employees-all'],
    queryFn:  () => employeesApi.list({ per_page: 200, status: 'نشط' }).then(r => r.data),
    enabled:  open,
  });
  const allEmployees = employeesData?.data?.data || [];

  // موظفو الأوبريشن المسؤولون عن نوع العقار المختار (حسب تخصيص الإعدادات)
  const operationEmployeesForType = form.property_type_id
    ? [...new Map(
        assignments
          .filter(a => String(a.property_type_id) === String(form.property_type_id))
          .map(a => [a.employee_id, a.employee])
      ).values()]
    : [];
  // بدون تخصيص للنوع: موظفين المبيعات بس (حسب القسم أو المسمى الوظيفي) + الموظف المختار حالياً لو مش منهم
  const isSales = (e) => /مبيعات|sales/i.test(`${e.department?.name || ''} ${e.job_title || ''}`);
  const salesOnly = allEmployees.filter(e => isSales(e) || String(e.id) === String(form.operation_employee_id));
  const salesEmployees = salesOnly.some(isSales) ? salesOnly : allEmployees;   // لو ما في قسم مبيعات أصلاً ما نفضّي القائمة
  const operationEmployeeOptions = (operationEmployeesForType.length > 0 ? operationEmployeesForType : salesEmployees)
    .map(e => ({ value: String(e.id), label: shortName(e.full_name) }));

  const handlePropertyTypeChange = (value) => {
    const matches = assignments.filter(a => String(a.property_type_id) === value);
    const uniqueEmployeeIds = [...new Set(matches.map(a => String(a.employee_id)))];
    setForm(f => ({
      ...f,
      property_type_id: value,
      operation_employee_id: uniqueEmployeeIds.length === 1 ? uniqueEmployeeIds[0] : f.operation_employee_id,
    }));
  };

  useEffect(() => {
    if (open) {
      setPropertyError('');
      setForm(editing ? {
        ...LEAD_DEFAULTS,
        ...editing,
        property_type_id:      editing.property_type_id      != null ? String(editing.property_type_id)      : '',
        operation_employee_id: editing.operation_employee_id != null ? String(editing.operation_employee_id) : '',
        follow_up_date: toDateInput(editing.follow_up_date),
        update_date:    toDateInput(editing.update_date),
        properties: editing.properties || [],
        added_date: isoLocal(editing.created_at),
      } : { ...LEAD_DEFAULTS, first_channel: 'اتصال', follow_up_date: daysFromNow(2), added_date: isoLocal(),
        operation_employee_id: ownOnly && myId ? String(myId) : '' }); // اللي بيشوف مهتمينه بس: الجديد باسمه
    }
  }, [open, editing]); // eslint-disable-line react-hooks/exhaustive-deps

  // الرقم ممنوع يتكرر: تنبيه وقت الكتابة، والسيرفر بيرفض الحفظ بكل الأحوال
  const phoneDigits = (form.phone || '').replace(/\D/g, '');
  const phoneChanged = !editing || form.phone !== editing.phone;
  const [phoneToCheck, setPhoneToCheck] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setPhoneToCheck(open && phoneChanged && phoneDigits.length >= 8 ? form.phone : ''), 350);
    return () => clearTimeout(t);
  }, [open, form.phone, phoneChanged, phoneDigits.length]);
  const { data: phoneCheck } = useQuery({
    queryKey: ['lead-phone-check', phoneToCheck, editing?.id],
    queryFn:  () => leadsApi.phoneCheck(phoneToCheck, editing?.id).then(r => r.data.data),
    enabled:  !!phoneToCheck,
    staleTime: 0,
  });
  const phoneTaken = phoneToCheck && phoneToCheck === form.phone && phoneCheck?.taken ? phoneCheck.message : '';

  const { isAdmin } = useIsAdmin();
  const canLevel = !editing || isAdmin;
  const handleSave = async () => {
    if (!form.phone?.trim()) { toast.error('رقم التواصل مطلوب'); return; }
    if (phoneTaken) { toast.error(phoneTaken); return; }
    if (!form.applicant_type) { toast.error('اختار صفة المتقدم'); return; }
    if (!form.source) { toast.error('اختار مصدر الطلب'); return; }
    if (!form.added_date) { toast.error('تاريخ الإضافة مطلوب'); return; }
    if (!editing && !form.operation_employee_id) { toast.error('اختار موظف الأوبريشن'); return; }
    if (pendingCode) { toast.error('العقار الجديد لسا ما انضاف: اضغط «إضافة العقار» أو «إلغاء»'); return; }
    if (needsProperty && !form.properties?.length) {
      setPropertyError('اختار العقار أو أضف عقار جديد');
      toast.error('كود العقار إلزامي: اختار العقار أو أضف عقار جديد'); return;
    }
    if (canLevel && !form.update_status) { toast.error('اختار درجة الاهتمام'); return; }
    setLoading(true);
    const { properties, requests: _r, ...rest } = form; // eslint-disable-line no-unused-vars
    const payload = { ...rest, property_ids: properties.map(p => p.id) };
    if (!canLevel) delete payload.update_status;
    try {
      if (editing) await leadsApi.update(editing.id, payload);
      else         await leadsApi.create(payload);
      toast.success(editing ? 'تم التحديث' : 'تم إضافة المهتم');
      qc.invalidateQueries(['leads']);
      onSaved?.();
      onClose();
    } catch (err) {
      const errors = err.response?.data?.errors;
      if (errors) Object.values(errors).flat().forEach(e => toast.error(e));
    } finally { setLoading(false); }
  };

  return (
    <Modal open={open} onClose={onClose}
      title={editing ? 'تعديل المهتم' : 'إضافة مهتم جديد'}
      width="max-w-2xl"
      footer={
        <>
          <Btn onClick={handleSave} loading={loading}>💾 حفظ</Btn>
          <Btn variant="outline" onClick={onClose}>إلغاء</Btn>
        </>
      }>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input  label="الاسم الكامل"  value={form.name}  onChange={e => set('name', e.target.value)} />
        <Input dir="ltr"  label="رقم التواصل *" error={phoneTaken}  value={form.phone} onChange={e => set('phone', e.target.value.replace(/\s+/g, ''))} />
        <div className="sm:col-span-2">
          <InterestedProperties required={needsProperty} error={propertyError} onPending={setPendingCode} value={form.properties} onChange={v => {
            set('properties', v);
            const t = v[0]?.property_type_id;
            if (t != null && String(t) !== String(form.property_type_id)) handlePropertyTypeChange(String(t));
          }} />
        </div>
        <Select label="صفة المتقدم *" clearable={false} value={form.applicant_type}    onChange={e => set('applicant_type', e.target.value)}
          options={['مهتم','مشتري','مستأجر','وسيط','وكيل','مطور'].map(v => ({ value: v, label: v }))} />
        <Select label="مصدر الطلب *" clearable={false} value={form.source}            onChange={e => set('source', e.target.value)}
          options={SOURCES.map(v => ({ value: v, label: v }))} />
        {!editing && (
          <Select label="موظف الأوبريشن *" clearable={false} value={form.operation_employee_id} onChange={e => set('operation_employee_id', e.target.value)}
            options={operationEmployeeOptions} />
        )}
        <Input label="تاريخ الإضافة *" type="date" max={isoLocal()} value={form.added_date || ''} onChange={e => set('added_date', e.target.value)} />
        <Select label="هدف الشراء"       value={form.purchase_goal || ''} onChange={e => set('purchase_goal', e.target.value)}
          options={['استثمار','سكن','سكن واستثمار'].map(v => ({ value: v, label: v }))} />
        {canLevel && <Select label="درجة الاهتمام *"     value={form.update_status || ''} onChange={e => set('update_status', e.target.value)}
          options={withCurrentLevel(levelNames, form.update_status).map(v => ({ value: v, label: v }))} />}
        {editing ? (
          <p className="sm:col-span-2 text-xs text-gray-500 p-3 rounded-xl bg-gray-800 border border-gray-700">
            التحديثات والمتابعة وحالة الطلب وموظف الأوبريشن صاروا لكل طلب لحاله — من <b className="text-gray-300">تفاصيل المهتم ← سجل الطلب</b>، وكل تعديل باين مين عمله.
          </p>
        ) : (
          <div className="sm:col-span-2 space-y-2.5 p-3 rounded-xl border border-dashed border-gray-600">
            <p className="text-xs font-semibold text-gray-300">أول تحديث <span className="font-normal text-gray-500">— بينحفظ بسجل الطلب باسمك مع التاريخ والوقت</span></p>
            <ChannelPicker value={form.first_channel || 'اتصال'} onChange={v => set('first_channel', v)} />
            <Textarea placeholder="شو طلب العميل؟ شو العقار اللي بيسأل عنه؟" value={form.update_notes || ''} onChange={e => set('update_notes', e.target.value)} />
            <FollowUpPicker value={form.follow_up_date ?? ''} onChange={v => set('follow_up_date', v)} required={!!form.update_notes?.trim()} />
          </div>
        )}
      </div>
    </Modal>
  );
}

// ══════════════ طلبات المهتم (مهتم × عقار) + سجل التحديثات ══════════════
const CHANNELS = [
  { v: 'اتصال',         icon: Phone },
  { v: 'واتساب',        icon: MessageCircle },
  { v: 'زيارة',         icon: MapPin },
  { v: 'ملاحظة داخلية', icon: StickyNote },
];
const CHANNEL_ICON = Object.fromEntries(CHANNELS.map(c => [c.v, c.icon]));
const FOLLOW_PRESETS = [{ label: 'بكرا', d: 1 }, { label: 'بعد يومين', d: 2 }, { label: '3 أيام', d: 3 }, { label: 'أسبوع', d: 7 }];
const localISO = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const daysFromNow = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return localISO(d); };
const formatDateTime = (str) => {
  if (!str) return '—';
  const d = new Date(str);
  return isNaN(d) ? str : d.toLocaleString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};
const requestLabel = (r) => r.property ? [r.property.name, r.property.property_code].filter(Boolean).join(' · ') : 'طلب عام (بدون عقار)';
const showErrors = (err) => {
  const errors = err.response?.data?.errors;
  if (errors) Object.values(errors).flat().forEach(e => toast.error(e));
};

// اختيار موعد المتابعة الجاية — مرن: أزرار سريعة أو تاريخ يدوي (إجباري مع كل تحديث)
function FollowUpPicker({ value, onChange, required = true }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-gray-400">المتابعة الجاية {required && <span className="text-red-400">*</span>}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {FOLLOW_PRESETS.map(p => {
          const v = daysFromNow(p.d);
          return (
            <button key={p.d} type="button" onClick={() => onChange(v)}
              className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${value === v ? 'bg-blue-500/15 border-blue-500 text-blue-300' : 'border-gray-700 text-gray-400 hover:border-gray-600'}`}>
              {p.label}
            </button>
          );
        })}
        <div className="w-36"><DateField value={value || ''} min={localISO(new Date())} onChange={e => onChange(e.target.value)}
          compact placeholder="تاريخ تاني" /></div>
      </div>
    </div>
  );
}

// الاختيار اتصال أو واتساب بس. تحديث قديم بقناة تانية (زيارة…) بتضل قناته ظاهرة لما ينفتح للتعديل
const PICK_CHANNELS = ['اتصال', 'واتساب'];
function ChannelPicker({ value, onChange }) {
  const [initial] = useState(value);
  return (
    <div className="flex flex-wrap gap-1.5">
      {CHANNELS.filter(c => PICK_CHANNELS.includes(c.v) || c.v === initial).map(({ v, icon: Icon }) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border transition-colors ${value === v ? 'bg-blue-500/15 border-blue-500 text-blue-300' : 'border-gray-700 text-gray-400 hover:border-gray-600'}`}>
          <Icon size={12} /> {v}
        </button>
      ))}
    </div>
  );
}

// تحديث جديد — التاريخ والوقت والكاتب بينحفظوا تلقائي
// save: دالة حفظ بديلة (لوحة الملاك)، وfollowOptional: موعد المتابعة مش إجباري
export function AddUpdateForm({ requestId, onSaved, save, followOptional = false, placeholder = 'اكتب شو صار مع العميل' }) {
  const [body, setBody]       = useState('');
  const [channel, setChannel] = useState('واتساب');
  const [follow, setFollow]   = useState(daysFromNow(2));
  const mut = useMutation({
    mutationFn: () => {
      const data = { body, channel, next_follow_up_date: follow || null };
      return save ? save(data) : leadRequestsApi.addUpdate(requestId, data);
    },
    onSuccess: () => { toast.success('تم حفظ التحديث'); setBody(''); setFollow(daysFromNow(2)); onSaved(); },
    onError: showErrors,
  });
  return (
    <div className="p-3 rounded-xl border border-dashed border-gray-600 space-y-2.5">
      <p className="text-xs font-semibold text-gray-300">+ تحديث جديد <span className="font-normal text-gray-500">— التاريخ والوقت واسمك بينحفظوا تلقائي</span></p>
      <ChannelPicker value={channel} onChange={setChannel} />
      <Textarea rows={3} placeholder={placeholder} value={body} onChange={e => setBody(e.target.value)} />
      <FollowUpPicker value={follow} onChange={setFollow} required={!followOptional} />
      {followOptional && follow && (
        <button type="button" onClick={() => setFollow('')} className="text-xs text-gray-500 hover:text-blue-400 underline">بدون متابعة جاية</button>
      )}
      <div className="flex justify-end">
        <Btn size="sm" loading={mut.isPending} onClick={() => { if (!body.trim()) { toast.error('اكتب التحديث'); return; } if (!follow && !followOptional) { toast.error('حدد موعد المتابعة الجاية'); return; } mut.mutate(); }}>
          <Send size={13} /> حفظ التحديث
        </Btn>
      </div>
    </div>
  );
}

// سطر بالسجل: الكاتب الأصلي ثابت، والتعديل باين مين عمله ووقتيش، والنسخ القديمة محفوظة
function UpdateItem({ u, last, onSaved }) {
  const [editing, setEditing]   = useState(false);
  const [showRevs, setShowRevs] = useState(false);
  const { limited, employee: me } = useAuthStore();
  const [form, setForm]         = useState(null);
  const mut = useMutation({
    mutationFn: () => leadRequestsApi.editUpdate(u.id, { ...form, next_follow_up_date: form.next_follow_up_date || null }),
    onSuccess: () => { toast.success('تم تعديل التحديث'); setEditing(false); onSaved(); },
    onError: showErrors,
  });
  const isSystem = u.type === 'system';
  const Icon = isSystem ? CircleDot : (CHANNEL_ICON[u.channel] || History);
  const revs = u.revisions || [];

  return (
    <div className={`relative pr-6 ${last ? '' : 'pb-4'}`}>
      {!last && <span className="absolute right-[9px] top-5 bottom-0 w-px bg-gray-700" />}
      <span className={`absolute right-0 top-0.5 w-[19px] h-[19px] rounded-full flex items-center justify-center border
        ${isSystem ? 'bg-gray-800 border-gray-700 text-gray-500' : 'bg-blue-500/15 border-blue-500/60 text-blue-300'}`}>
        <Icon size={10} />
      </span>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-500">
        <span className="font-semibold text-gray-300">{formatDateTime(u.created_at)}</span>
        <span>· {shortName(u.employee?.full_name) || '—'}</span>
        {!isSystem && u.channel && <span>· {u.channel}</span>}
        {!isSystem && !editing && (!limited || String(u.employee_id) === String(me?.id)) && (
          <button type="button" title="تعديل" className="mr-auto text-gray-500 hover:text-blue-300"
            onClick={() => { setForm({ body: u.body, channel: u.channel === 'سابق' ? 'ملاحظة داخلية' : u.channel, next_follow_up_date: u.next_follow_up_date || '' }); setEditing(true); }}>
            <Pencil size={12} />
          </button>
        )}
      </div>

      {editing ? (
        <div className="mt-2 space-y-2">
          <ChannelPicker value={form.channel} onChange={v => setForm(f => ({ ...f, channel: v }))} />
          <Textarea rows={3} value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} />
          <FollowUpPicker required={!!u.next_follow_up_date} value={form.next_follow_up_date} onChange={v => setForm(f => ({ ...f, next_follow_up_date: v }))} />
          <p className="text-[11px] text-amber-400">التعديل بينحفظ باسمك، والنص الأصلي بيضل محفوظ بالنسخ السابقة.</p>
          <div className="flex gap-2">
            <Btn size="sm" loading={mut.isPending} onClick={() => { if (u.next_follow_up_date && !form.next_follow_up_date) { toast.error('حدد موعد المتابعة الجاية'); return; } mut.mutate(); }}>حفظ التعديل</Btn>
            <Btn size="sm" variant="outline" onClick={() => setEditing(false)}>إلغاء</Btn>
          </div>
        </div>
      ) : (
        <>
          <p className={`mt-1 text-sm whitespace-pre-wrap leading-relaxed ${isSystem ? 'text-gray-400' : 'text-gray-100'}`}>{u.body}</p>
          {!isSystem && u.next_follow_up_date && (
            <p className="mt-1 text-[11px] text-gray-500">المتابعة الجاية: {formatDate(u.next_follow_up_date)}</p>
          )}
          {u.edited_at && (
            <div className="mt-1 text-[11px] text-amber-400/90">
              ✎ عدّله {shortName(u.editor?.full_name) || '—'} · {formatDateTime(u.edited_at)}
              {revs.length > 0 && (
                <button type="button" className="mr-2 underline text-gray-400 hover:text-gray-200" onClick={() => setShowRevs(s => !s)}>
                  {showRevs ? 'إخفاء' : `النسخ السابقة (${revs.length})`}
                </button>
              )}
            </div>
          )}
          {showRevs && (
            <div className="mt-2 space-y-1.5">
              {revs.map((rv, i) => (
                <div key={rv.id} className="p-2 rounded-lg bg-gray-800/70 border border-gray-700/70 text-xs">
                  <p className="text-[11px] text-gray-500 mb-0.5">
                    {i === revs.length - 1 ? `النص الأصلي — كتبه ${shortName(u.employee?.full_name) || '—'}` : 'نسخة سابقة'} · تغيّر بتعديل {shortName(rv.editor?.full_name) || '—'} · {formatDateTime(rv.created_at)}
                  </p>
                  <p className="text-gray-300 whitespace-pre-wrap">{rv.body}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const PROPERTY_STATUS_COLOR = { متاح: 'green', محجوز: 'amber', مباع: 'red' };

// عقار الطلب + تفاصيله: معلومات العقار والتفاصيل بس، بدون المالك وباقي الأقسام
function RequestProperty({ r }) {
  const [open, setOpen] = useState(false);
  const allowed = useAuthStore(s => s.limited || s.can('properties'));
  const { data: p, isLoading, isError } = useQuery({
    queryKey: ['request-property', r.id, r.property.status],
    queryFn:  () => leadRequestsApi.propertyDetails(r.id).then(res => res.data.data),
    enabled:  open,
  });

  return (
    <div className="rounded-xl bg-gray-800 border border-gray-700">
      <PropertyChip p={r.property} bare />
      {allowed && (
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 border-t border-gray-700 text-xs font-semibold text-blue-300 hover:text-blue-200">
          {open ? 'إخفاء تفاصيل العقار' : 'عرض تفاصيل العقار'}
          <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
      {open && (
        <div className="px-3 pb-3 border-t border-gray-700">
          {isLoading ? <Loading /> : isError || !p ? <p className="text-sm text-gray-400 text-center py-4">ما انفتحت تفاصيل العقار، جرّب مرة تانية</p> : (
            <>
              <PropertyBasicSection p={p} />
              <PropertyDetailsSection p={p} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

// موعد الزيارة بالنسبة لليوم: اليوم، بكرا، بعد بكرا، قادمة، أو متأخرة إذا عدّى وما تحددت نتيجتها
const visitDayBadge = (day) => day < daysFromNow(0) ? ['متأخرة', 'red']
  : ({ [daysFromNow(0)]: ['اليوم', 'amber'], [daysFromNow(1)]: ['بكرا', 'blue'], [daysFromNow(2)]: ['بعد بكرا', 'blue'] })[day] || ['قادمة', 'gray'];

// بوكسات الزيارة بالطلب: الموعد (بيتعدل) وهل تمت الزيارة (نعم / لا) — بتبين بس لما يكون في زيارة محجوزة
function RequestVisit({ visit: v, onChanged }) {
  const day  = isoDay(v.visit_date);
  const time = v.visit_time ? String(v.visit_time).slice(0, 5) : '';
  const [editing, setEditing] = useState(false);
  const [date, setDate]       = useState(day);
  const [at, setAt]           = useState(time);
  const open = ['مجدولة', 'مؤكدة'].includes(v.status);
  const mut = useMutation({
    mutationFn: (data) => leadRequestsApi.visitStatus(v.id, data),
    onSuccess: (res) => { toast.success(res.data?.message || 'تم الحفظ'); setEditing(false); return onChanged(); },
    onError: (err) => { if (!err.response) toast.error('ما انحفظ، جرّب مرة تانية'); },
  });
  const setResult = (status) => {
    if (status === 'تمت' && day > daysFromNow(0) && !window.confirm('موعد الزيارة لسا ما إجا. متأكد إنها تمت؟')) return undefined;
    return mut.mutateAsync({ status });
  };
  const startEdit = () => { setDate(day < daysFromNow(0) ? '' : day); setAt(time); setEditing(true); };
  const [label, color] = visitDayBadge(day);

  return (
    <div className="grid grid-cols-2 gap-2 text-xs" data-visit-boxes>
      <div className="p-2.5 rounded-xl bg-gray-800">
        <p className="text-gray-500 mb-0.5">تاريخ الزيارة</p>
        <p className="text-gray-100 font-semibold flex flex-wrap items-center gap-1">
          {formatDate(v.visit_date)}{time && ` · ${timeText(time)}`}
          {open && <Badge label={label} color={color} />}
          {v.status !== 'تمت' && !editing && (
            <button type="button" title="تعديل موعد الزيارة" aria-label="تعديل موعد الزيارة" onClick={startEdit}
              className="p-1 rounded-md text-blue-300 bg-blue-500/10 hover:bg-blue-500/20"><Pencil size={12} /></button>
          )}
        </p>
      </div>
      <div className="p-2.5 rounded-xl bg-gray-800">
        <p className="text-gray-500 mb-0.5">هل تمت الزيارة؟</p>
        <InlineSelect label="هل تمت الزيارة" value={open ? '' : v.status} emptyLabel="حدد نعم أو لا" colors={{ تمت: 'green', 'لم تتم': 'red' }}
          onChange={setResult} options={[{ value: 'تمت', label: 'نعم' }, { value: 'لم تتم', label: 'لا' }]} />
      </div>
      {editing && (
        <div className="col-span-2 p-3 rounded-xl bg-gray-800 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-gray-300">الموعد الجديد</span>
            {['اليوم', 'بكرا', 'بعد بكرا'].map((name, i) => (
              <button key={name} type="button" onClick={() => setDate(daysFromNow(i))} aria-pressed={date === daysFromNow(i)}
                className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${date === daysFromNow(i) ? 'bg-blue-500/15 border-blue-500 text-blue-300' : 'border-gray-700 text-gray-300 hover:border-blue-500'}`}>{name}</button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="تاريخ الزيارة" type="date" min={daysFromNow(0)} value={date} onChange={e => setDate(e.target.value)} />
            <Input label="وقت الزيارة (اختياري)" type="time" value={at} onChange={e => setAt(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Btn size="sm" disabled={!date || date < daysFromNow(0)} loading={mut.isPending} onClick={() => mut.mutate({ visit_date: date, visit_time: at || null })}>حفظ الموعد</Btn>
            <Btn size="sm" variant="ghost" onClick={() => setEditing(false)}>إلغاء</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

function RequestPanel({ lead, r, onChanged }) {
  const [showHandover, setShowHandover] = useState(false);
  const [changingOp, setChangingOp]     = useState(false);
  const closed = r.request_status === 'مغلق';
  const limited = useAuthStore(s => s.limited);
  // الأوبريشن بيغيره المدير بس، بأي وقت
  const canMoveOp = useAuthStore(s => s.isAdmin() || s.can('leads', 'approve'));

  // نقل الطلب لأوبريشن تاني: بس موظفين الأوبريشن المحددين بالإعدادات ← تخصيص الأوبريشن
  // (المسؤول عن نوع عقار الطلب أول القائمة ⭐)
  const { data: opAssignData } = useQuery({
    queryKey: ['operation-assignments'],
    queryFn:  () => operationAssignmentsApi.list().then(res => res.data),
    enabled:  changingOp,
  });
  const opTypeId = r.property?.property_type_id ?? lead.property_type_id;
  const opEmployees = (() => {
    const byId = new Map();
    (opAssignData?.data || []).forEach(a => {
      if (!a.employee || a.employee.status && a.employee.status !== 'نشط') return;
      const cur = byId.get(a.employee_id) || { id: a.employee_id, full_name: a.employee.full_name, forType: false };
      if (String(a.property_type_id) === String(opTypeId)) cur.forType = true;
      byId.set(a.employee_id, cur);
    });
    return [...byId.values()]
      .filter(e => e.id !== r.operation_employee_id)
      .sort((a, b) => (b.forType - a.forType) || a.full_name.localeCompare(b.full_name, 'ar'));
  })();

  // الأخصائي: الأوبريشن والأدمن بس بيغيروه، والطلب مفتوح
  const canAssign = !!r.can_assign_specialist && !closed;
  const { options: specialistOptions } = useSpecialistOptions(r.property?.property_type_id ?? lead.property_type_id,
    r.property?.property_type?.name ?? lead.property_type?.name, canAssign && !!r.broker_employee_id);
  const changeSpecialist = async (id) => {
    const to = specialistOptions.find(o => o.value === String(id))?.label.replace(/^⭐ | — مسؤول عن.*$/g, '');
    if (!window.confirm(`نقل الطلب من ${shortName(r.broker_employee?.full_name)} إلى ${to}؟ رح يوصله إشعار بالطلب.`)) return;
    await run.mutateAsync({ fn: leadRequestsApi.handover, data: { broker_employee_id: id } });
  };

  const run = useMutation({
    mutationFn: ({ fn, data }) => fn(r.id, data),
    onSuccess: (res) => { toast.success(res.data?.message || 'تم'); onChanged(); },
    onError: showErrors,
  });

  const changeOperation = (id) => {
    setChangingOp(false);
    if (!id) return;
    const to = shortName(opEmployees.find(e => String(e.id) === String(id))?.full_name);
    const from = shortName(r.operation_employee?.full_name);
    if (from && !window.confirm(`نقل الطلب من ${from} إلى ${to}؟ سجل الطلب وشغل ${from} بيضلوا محفوظين باسمه.`)) return;
    run.mutate({ fn: leadRequestsApi.operationEmployee, data: { operation_employee_id: id } });
  };

  const toggleStatus = () => {
    if (closed) return run.mutate({ fn: leadRequestsApi.status, data: { request_status: 'مفتوح' } });
    const reason = window.prompt('سبب إغلاق الطلب (اختياري):', '');
    if (reason === null) return;
    run.mutate({ fn: leadRequestsApi.status, data: { request_status: 'مغلق', reason } });
  };

  const updates = r.updates || [];
  const typeId = r.property?.property_type_id ?? lead.property_type_id;
  // زيارة هالعقار: اللي لسا ما تحددت نتيجتها أول، وبعدها الأحدث
  const visit = r.property && (lead.visits || []).filter(v => v.property_id === r.property.id && v.status !== 'ملغية')
    .sort((a, b) => ['تمت', 'لم تتم'].includes(a.status) - ['تمت', 'لم تتم'].includes(b.status) || b.id - a.id)[0];
  const typeName = r.property?.property_type?.name ?? lead.property_type?.name;

  return (
    <div className="space-y-3">
      {r.property && <RequestProperty key={`property-${r.id}`} r={r} />}

      {/* المسؤولين والحالة */}
      <div className={`grid grid-cols-2 gap-2 text-xs ${!limited && r.property ? 'sm:grid-cols-5' : 'sm:grid-cols-4'}`}>
        <div className="p-2.5 rounded-xl bg-gray-800">
          <p className="text-gray-500 mb-0.5">الأوبريشن</p>
          {changingOp ? (
            <select autoFocus className="w-full bg-gray-900 border border-gray-700 rounded-md text-xs py-1" defaultValue=""
              onChange={e => changeOperation(e.target.value)}
              onBlur={() => setChangingOp(false)}>
              <option value="">{opAssignData && !opEmployees.length ? 'ما في أوبريشن تاني بالإعدادات' : 'اختار…'}</option>
              {opEmployees.map(e => <option key={e.id} value={e.id}>{e.forType ? '⭐ ' : ''}{shortName(e.full_name)}</option>)}
            </select>
          ) : (
            <p className="text-gray-100 font-semibold flex items-center gap-1">
              {shortName(r.operation_employee?.full_name) || '—'}
              {canMoveOp && (
                <button type="button" title="تغيير الأوبريشن" aria-label="تغيير الأوبريشن" disabled={run.isPending} className="p-1 rounded-md text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 disabled:opacity-50" onClick={() => setChangingOp(true)}><Pencil size={12} /></button>
              )}
            </p>
          )}
        </div>
        {/* عرض بس: الحالة بيغيرها فريق الملاك. الأخصائي بيشوفها جوا تفاصيل العقار */}
        {!limited && r.property && (
          <div className="p-2.5 rounded-xl bg-gray-800">
            <p className="text-gray-500 mb-0.5">حالة العقار</p>
            <Badge label={r.property.status || '—'} color={PROPERTY_STATUS_COLOR[r.property.status] || 'gray'} />
          </div>
        )}
        <div className="p-2.5 rounded-xl bg-gray-800">
          <p className="text-gray-500 mb-0.5">الأخصائي</p>
          {canAssign && r.broker_employee_id ? (
            <InlineSelect label="الأخصائي" value={String(r.broker_employee_id)} colors={{ [r.broker_employee_id]: 'blue' }} onChange={changeSpecialist}
              options={specialistOptions.some(o => o.value === String(r.broker_employee_id)) ? specialistOptions
                : [{ value: String(r.broker_employee_id), label: shortName(r.broker_employee?.full_name) || '—' }, ...specialistOptions]} />
          ) : r.broker_employee_id || !canAssign ? (
            <p className="text-gray-100 font-semibold">{shortName(r.broker_employee?.full_name) || '—'}</p>
          ) : (
            <button type="button" onClick={() => setShowHandover(true)}
              className="text-blue-300 hover:text-blue-200 font-semibold flex items-center gap-1">
              <UserCheck size={12} /> تسليم لأخصائي
            </button>
          )}
        </div>
        <div className="p-2.5 rounded-xl bg-gray-800">
          <p className="text-gray-500 mb-0.5">المتابعة</p>
          {closed ? <p className="text-gray-500">مغلق</p> : r.follow_up_date ? (
            <p className="text-gray-100 font-semibold flex flex-wrap items-center gap-1">{formatDate(r.follow_up_date)} <FollowUpBadge date={r.follow_up_date} /></p>
          ) : <p className="text-gray-500">بدون</p>}
        </div>
        <div className="p-2.5 rounded-xl bg-gray-800">
          <p className="text-gray-500 mb-0.5">حالة الطلب</p>
          <div className="flex items-center gap-1.5">
            <Badge label={r.request_status} color={STATUS_COLOR[r.request_status]} />
            <button type="button" onClick={toggleStatus} className="text-[11px] text-gray-400 hover:text-gray-100 underline">
              {closed ? 'إعادة فتح' : 'إغلاق'}
            </button>
          </div>
        </div>
      </div>

      {visit && <RequestVisit key={`visit-${visit.id}`} visit={visit} onChanged={onChanged} />}

      {/* المرحلة بتتغير من رحلة العملاء بلوحتي بس */}
      {['حجز', 'بيع'].includes(r.specialist_stage) && r.agreed_amount && (
        <div className="p-2.5 bg-green-500/10 border border-green-500/30 rounded-lg text-sm text-green-300 font-semibold">
          المبلغ المتفق عليه: {Number(r.agreed_amount).toLocaleString('en-US')} ريال
        </div>
      )}

      {/* سجل التحديثات */}
      {closed
        ? <p className="text-xs text-gray-500 text-center py-1">الطلب مغلق — افتحه من جديد لتضيف تحديث</p>
        : <AddUpdateForm key={`update-${r.id}`} requestId={r.id} onSaved={onChanged} />}
      <div>
        <p className="text-xs font-semibold text-gray-400 mb-3 flex items-center gap-1.5"><History size={13} /> سجل الطلب ({updates.length}) <span className="font-normal text-gray-500">— مشترك بين الأوبريشن والأخصائي</span></p>
        {updates.length === 0
          ? <p className="text-xs text-gray-500">لسا ما في تحديثات على هاد الطلب</p>
          : updates.map((u, i) => <UpdateItem key={u.id} u={u} last={i === updates.length - 1} onSaved={onChanged} />)}
      </div>

      {showHandover && (
        <AssignSpecialistModal requestId={r.id} propertyTypeId={typeId} propertyTypeName={typeName}
          currentId={r.broker_employee_id} onClose={() => setShowHandover(false)}
          onAssigned={() => { setShowHandover(false); onChanged(); }} />
      )}
    </div>
  );
}

// تبويب لكل طلب (عقار) + فتح طلب جديد لعقار تاني
function LeadRequests({ lead, onChanged, onActive }) {
  const limited = useAuthStore(s => s.limited);
  const requests = lead.requests || [];
  const firstOpen = requests.find(r => r.request_status !== 'مغلق') || requests[0];
  const [activeId, setActiveId] = useState(firstOpen?.id);
  const [adding, setAdding]     = useState(false);
  const [code, setCode]         = useState('');
  const [missing, setMissing]   = useState(null);   // الكود اللي انكتب وما طلع موجود: منعرض إضافة عقار جديد
  const active = requests.find(r => r.id === activeId) || firstOpen;
  useEffect(() => { onActive?.(active?.id); }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cancelling, setCancelling] = useState(null); // الطلب اللي رح ينلغى
  const [reason, setReason]         = useState('');

  const cancelMut = useMutation({
    mutationFn: () => leadRequestsApi.cancel(cancelling.id, { reason: reason.trim() || null }),
    onSuccess: (res) => {
      toast.success(res.data?.message || 'تم إلغاء الطلب');
      if (activeId === cancelling.id) setActiveId(requests.find(r => r.id !== cancelling.id)?.id);
      setCancelling(null); setReason(''); onChanged();
    },
    onError: (err) => { showErrors(err); if (!err.response?.data?.errors) toast.error(err.response?.data?.message || 'ما انلغى الطلب'); },
  });

  const createMut = useMutation({
    mutationFn: async (picked) => {
      const c = (typeof picked === 'string' ? picked : code).trim();
      const property_id = c ? (await leadsApi.propertyLookup(c)).data.data.id : null;
      return leadRequestsApi.create(lead.id, { property_id });
    },
    onSuccess: (res) => { toast.success('تم فتح طلب جديد'); setAdding(false); setCode(''); setActiveId(res.data.data.id); onChanged(); },
    onError: (err) => { if (err.response?.status === 404 && err.config?.url?.includes('property-lookup')) setMissing(code.trim()); else showErrors(err); },
  });

  return (
    <div className="mt-4">
      <p className="text-xs font-semibold text-gray-400 mb-2">طلبات المهتم ({requests.length})</p>
      <div className="flex flex-wrap gap-2 mb-3">
        {requests.map(r => {
          const on = active?.id === r.id;
          const stageText = r.broker_employee_id ? `عند الأخصائي · ${r.specialist_stage || SPECIALIST_STAGES[0]}` : ['عند الأوبريشن', r.specialist_stage].filter(Boolean).join(' · ');
          return (
            <div key={r.id} className="relative group">
              <button type="button" onClick={() => setActiveId(r.id)}
                className={`text-right px-3 py-2 rounded-xl border transition-colors min-w-[140px] ${requests.length > 1 ? 'pl-8' : ''}
                  ${on ? 'border-blue-500 bg-blue-500/10' : 'border-gray-700 hover:border-gray-600 bg-gray-800/50'}`}>
                <p className={`text-xs font-bold ${on ? 'text-gray-100' : 'text-gray-300'}`}>{requestLabel(r)}</p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {r.request_status === 'مغلق' ? 'مغلق' : stageText} · {(r.updates || []).length} تحديث
                </p>
              </button>
              {!limited && requests.length > 1 && (
                <button type="button" title="إلغاء هاد الطلب" onClick={() => setCancelling(r)}
                  className="absolute left-1.5 top-1.5 w-6 h-6 flex items-center justify-center rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10">
                  <X size={13} />
                </button>
              )}
            </div>
          );
        })}
        {limited ? null : !adding ? (
          <button type="button" onClick={() => setAdding(true)}
            className="px-3 py-2 rounded-xl border border-dashed border-gray-600 text-xs text-gray-400 hover:text-gray-200 hover:border-gray-500 inline-flex items-center gap-1">
            <Plus size={13} /> طلب لعقار تاني
          </button>
        ) : (
          <div className="flex items-center gap-2 p-1.5 rounded-xl border border-gray-600">
            <PropertySuggest q={code} excludeIds={requests.map(r => r.property_id).filter(Boolean)} onNew={setMissing} paused={missing !== null}
              onPick={p => { setCode(p.property_code); createMut.mutate(p.property_code); }}>
              {(suggestKey) => (
                <input autoFocus dir="ltr" value={code} onChange={e => { setCode(e.target.value); setMissing(null); }} placeholder="كود العقار" autoComplete="off"
                  onKeyDown={e => { if (suggestKey(e)) return; if (e.key === 'Enter') createMut.mutate(); if (e.key === 'Escape') { setAdding(false); setMissing(null); } }}
                  className="w-32 px-2 py-1 rounded-lg text-xs bg-gray-800 border border-gray-700 text-gray-100" />
              )}
            </PropertySuggest>
            <Btn size="sm" loading={createMut.isPending} onClick={() => createMut.mutate()}>فتح</Btn>
            {missing === null && <Btn size="sm" variant="ghost" onClick={() => setMissing('')}><Plus size={13} /> عقار جديد</Btn>}
            <button type="button" className="text-gray-500 hover:text-gray-200" onClick={() => { setAdding(false); setMissing(null); }}><X size={14} /></button>
          </div>
        )}
      </div>
      {adding && missing !== null && <div className="mb-3"><NewPropertyBox missing={missing} onCancel={() => setMissing(null)}
        onAdded={p => { setMissing(null); setCode(p.property_code); createMut.mutate(p.property_code); }} /></div>}
      {active ? <RequestPanel lead={lead} r={active} onChanged={onChanged} />
        : <p className="text-xs text-gray-500">ما في طلبات</p>}

      <Modal open={!!cancelling} onClose={() => { setCancelling(null); setReason(''); }} title="إلغاء الطلب"
        footer={<>
          <Btn variant="danger" loading={cancelMut.isPending} onClick={() => cancelMut.mutate()}>إلغاء الطلب</Btn>
          <Btn variant="ghost" onClick={() => { setCancelling(null); setReason(''); }}>رجوع</Btn>
        </>}>
        {cancelling && (
          <div className="space-y-3">
            <p className="text-sm text-gray-200">
              رح ينشال طلب <b>{requestLabel(cancelling)}</b> من ملف المهتم، والعقار بينفك عنه.
              الطلبات التانية ما بتتأثر.
            </p>
            <p className="text-xs text-gray-500">إذا العميل لسا مهتم بس خلص الموضوع، الأفضل "إغلاق" الطلب بدل إلغاؤه. الإلغاء للطلب اللي انضاف غلط أو ما عاد إله لزوم.</p>
            <Textarea rows={2} placeholder="السبب (اختياري) — مثلاً: انضاف عقار غلط" value={reason} onChange={e => setReason(e.target.value)} />
          </div>
        )}
      </Modal>
    </div>
  );
}

// اسم المهتم — قلم بيفتح خانة كتابة، Enter للحفظ و Escape للإلغاء
function EditableName({ value, onSave, saving }) {
  const [draft, setDraft] = useState(null); // null = عرض بس
  const save = () => {
    const v = draft.trim();
    if (v === (value || '')) { setDraft(null); return; }
    onSave(v, () => setDraft(null));
  };
  if (draft === null) return (
    <button type="button" onClick={() => setDraft(value || '')} title="تعديل الاسم" className="group flex items-center gap-2 text-right">
      <span className={value ? 'text-lg font-bold text-gray-100' : 'text-lg text-gray-500'}>{value || 'بدون اسم'}</span>
      <Pencil size={13} className="text-gray-500 group-hover:text-gray-200" />
    </button>
  );
  return (
    <div className="flex items-center gap-2">
      <input autoFocus value={draft} maxLength={255} placeholder="اسم المهتم" onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { e.stopPropagation(); setDraft(null); } }}
        className="w-full max-w-[220px] px-3 py-1.5 rounded-lg text-sm bg-gray-800 border border-gray-700 text-gray-100" />
      <Btn size="sm" loading={saving} onClick={save}>حفظ</Btn>
      <button type="button" title="إلغاء" className="text-gray-500 hover:text-gray-200" onClick={() => setDraft(null)}><X size={14} /></button>
    </div>
  );
}

// الملاحظات الثابتة بآخر رسالة اللوكيشن — الموظف بيقدر يعدّلها قبل الإرسال
const BOOKING_NOTES  = '- يرجى إبلاغنا قبل الوصول أو عند تغيير الموعد';
const LOCATION_NOTES = '- يرجى عدم مشاركة رابط الموقع مع أي طرف آخر\n- يرجى إبلاغنا قبل الوصول أو عند تغيير الموعد';

// رسالة العقار للعميل، بنفس الحقول والقالب لإرسال اللوكيشن ولحجز الزيارة (booking):
// بتنفتح جاهزة على واتساب الموظف وبتتسجل بسجل الطلب، والحجز بينحفظ كمان بالزيارات
// "16:30" ← "4:30 مساءً"
const timeText = (t) => {
  const [h, m] = String(t || '').split(':').map(Number);
  return Number.isNaN(h) || m === undefined ? '' : `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'صباحاً' : 'مساءً'}`;
};
const visitCode = (p) => p?.property_code || '';
const isoDay    = (d) => String(d || '').slice(0, 10);
const visitMessage = ({ name, code, date, time, link, notes }) => [
  `${name?.trim() || '(اسم العميل)'}، ${link ? 'تم تأكيد اهتمامكم في' : 'تم تأكيد حجز زيارتكم إلى'} العقار كود رقم ${code}`,
  [date && `التاريخ المتوقع للزيارة: ${publishDate(date)}`, time && `وقت الزيارة: ${timeText(time)}`].filter(Boolean).join('\n'),
  link && `رابط الوصول للعقار:\n${link}`,
  notes?.trim() && `ملاحظات:\n${notes.trim()}`,
].filter(Boolean).join('\n\n');

// خطوات الزيارة بعد الحجز: تأكيد ← إرسال الحجز ← إرسال اللوكيشن ← تمت أو لا (الأوبريشن أو الأخصائي أو الأدمن)
const VISIT_BADGE = { مجدولة: 'blue', مؤكدة: 'green', تمت: 'teal', 'لم تتم': 'red', ملغية: 'gray' };
function VisitSteps({ lead, visit: v, onLocation, onChanged }) {
  const mut = useMutation({
    mutationFn: (data) => leadRequestsApi.visitStatus(v.id, data),
    onSuccess: (res) => { toast.success(res.data?.message || 'تم الحفظ'); return onChanged(); },
    onError: (err) => { if (!err.response) toast.error('ما انحفظ، جرّب مرة تانية'); },
  });
  const day = isoDay(v.visit_date);
  const time = v.visit_time ? String(v.visit_time).slice(0, 5) : '';
  const open = ['مجدولة', 'مؤكدة'].includes(v.status), confirmed = v.status === 'مؤكدة';
  const request = (lead.requests || []).find(r => r.property && r.property.id === v.property_id);
  const step = (done) => `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border transition-colors disabled:opacity-50 disabled:cursor-not-allowed
    ${done ? 'border-green-500/40 bg-green-500/10 text-green-400' : 'border-gray-700 text-gray-200 hover:border-blue-500'}`;
  const setResult = (status) => {
    if (status === 'تمت' && day > new Date().toLocaleDateString('en-CA') && !confirm('موعد الزيارة لسا ما إجا. متأكد إنها تمت؟')) return;
    mut.mutate({ status });
  };
  return (
    <div className="p-3 bg-gray-800 rounded-xl mb-2 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-semibold text-gray-100">{formatDate(v.visit_date)}{time && ` · ${timeText(time)}`}</span>
        <Badge label={v.status} color={VISIT_BADGE[v.status]} />
      </div>
      {(v.property || v.location) && <p className="text-xs text-gray-400">{v.property ? [v.property.name, visitCode(v.property)].filter(Boolean).join(' · ') : v.location}</p>}
      {open && (<>
        <div className="flex flex-wrap gap-2">
          <span className={step(true)}><Check size={13} /> انحجزت</span>
          {confirmed ? <span className={step(true)}><Check size={13} /> تأكدت</span>
            : <button type="button" disabled={mut.isPending} onClick={() => mut.mutate({ status: 'مؤكدة' })} className={step(false)}>تأكيد الحجز</button>}
          {confirmed && lead.phone && lead.name?.trim() ? (
            <a href={`https://wa.me/${waPhone(lead.phone)}?text=${encodeURIComponent(visitMessage({ name: lead.name, code: visitCode(v.property) || v.location, date: day, time, notes: v.notes }))}`}
              target="_blank" rel="noopener noreferrer" onClick={() => mut.mutate({ sent: 'booking' })} className={step(!!v.booking_sent_at)}>
              {v.booking_sent_at ? <><Check size={13} /> انبعت الحجز (إعادة)</> : <><Send size={13} /> إرسال الحجز للمهتم</>}
            </a>
          ) : <button type="button" disabled className={step(false)}><Send size={13} /> إرسال الحجز للمهتم</button>}
          <button type="button" disabled={!request} onClick={() => onLocation(request.id, { date: day, time })} className={step(!!v.location_sent_at)}>
            {v.location_sent_at ? <><Check size={13} /> انبعت اللوكيشن (إعادة)</> : <><MapPin size={13} /> إرسال اللوكيشن</>}
          </button>
        </div>
        {(!confirmed || !lead.phone || !lead.name?.trim()) && (
          <p className="text-xs text-gray-500">{!confirmed ? 'أكّد الحجز حتى تقدر ترسله للمهتم.' : !lead.phone ? 'المهتم ما عليه رقم جوال.' : 'اكتب اسم المهتم فوق حتى تقدر ترسله الحجز.'}</p>
        )}
        {request && confirmed && !(v.booking_sent_at && v.location_sent_at) && (
          <p className="text-xs text-gray-500">لما ترسل الحجز واللوكيشن، العميل بينتقل لمرحلة الزيارة لحاله.</p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-gray-700">
          <span className="text-xs font-semibold text-gray-300">هل تمت الزيارة؟</span>
          <Btn size="sm" variant="success" disabled={mut.isPending} onClick={() => setResult('تمت')}>نعم، تمت</Btn>
          <Btn size="sm" variant="outline" disabled={mut.isPending} onClick={() => setResult('لم تتم')}>لا، ما تمت</Btn>
          <button type="button" disabled={mut.isPending} onClick={() => confirm('إلغاء الزيارة؟') && mut.mutate({ status: 'ملغية' })}
            className="ms-auto text-xs font-semibold text-red-400 hover:underline">إلغاء الزيارة</button>
        </div>
      </>)}
      {!open && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
          {v.result_by && <span>حددها {shortName(v.result_by.full_name)}{v.result_at && ` · ${formatDate(v.result_at)}`}</span>}
          <button type="button" disabled={mut.isPending} onClick={() => mut.mutate({ status: 'مؤكدة' })} className="font-semibold text-blue-400 hover:underline">تغيير</button>
        </div>
      )}
    </div>
  );
}

function LocationForm({ lead, requestId, visit, booking = false, onClose, onSent }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);
  const requests = (lead.requests || []).filter(r => r.property);
  const [picked, setPicked] = useState(requestId);
  const [name, setName]     = useState(lead.name || '');
  const [date, setDate]     = useState(visit?.date || '');
  const [time, setTime]     = useState(visit?.time || '');
  const [notes, setNotes]   = useState(booking ? BOOKING_NOTES : LOCATION_NOTES);

  const r    = requests.find(x => x.id === picked) || requests[0];
  const code = r?.property.property_code;
  const link = isUrl(r?.property.map_url) ? r.property.map_url : '';
  const problem = !r ? 'الطلب مش مربوط بعقار، اربطه بعقار أول'
    : !link && !booking ? `العقار ${code} ما عليه رابط موقع، لازم ينضاف من صفحة العقارات`
    : !lead.phone ? 'المهتم ما عليه رقم جوال' : '';
  const noName = !name.trim();
  const text = visitMessage({ name, code, date, time, link: !booking && link, notes });

  // التاريخ إجباري للحجز بس، واليوم بتوقيت الجهاز
  const dateError = !booking ? '' : !date ? 'حدد التاريخ المتوقع للزيارة' : date < new Date().toLocaleDateString('en-CA') ? 'التاريخ لازم يكون اليوم أو بعده' : '';
  const bookMut = useMutation({
    mutationFn: () => visitsApi.create({ lead_id: lead.id, property_id: r.property.id, name: name.trim(), visit_date: date, visit_time: time || null, notes: notes.trim() || null }),
    onSuccess: () => { toast.success('تم حجز الزيارة. كمّل خطواتها: التأكيد والإرسال'); onClose(); onSent(); },
    onError: (err) => { if (!err.response) toast.error('ما انحفظ الحجز، جرّب مرة تانية'); },
  });

  const label = 'إرسال على واتساب';
  const sent = () => {
    leadRequestsApi.location(r.id, { name: name.trim(), visit_date: date || null, visit_time: (date && time) || null }).then(onSent)
      .catch(() => toast.error('الرسالة انفتحت، بس ما انحفظت بسجل الطلب'));
    onClose();
  };

  return (
    <div ref={ref} className="mt-4 p-4 bg-gray-800 rounded-xl space-y-3">
      <p className="text-sm font-bold text-gray-200">{booking ? 'حجز زيارة جديدة' : 'إرسال لوكيشن العقار للعميل'}</p>
      {requests.length > 1 && (
        <Select label="العقار" value={String(r.id)} onChange={e => e.target.value && setPicked(Number(e.target.value))}
          options={requests.map(x => ({ value: String(x.id), label: requestLabel(x) }))} />
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input label="اسم العميل *" autoFocus={!lead.name} error={noName && (booking ? 'اكتب اسم العميل حتى تقدر تحجز الزيارة' : 'اكتب اسم العميل حتى تقدر ترسل اللوكيشن')} value={name} maxLength={255} onChange={e => setName(e.target.value)} />
        <Input label="رقم الجوال" value={lead.phone || ''} dir="ltr" disabled />
        <Input label={booking ? 'التاريخ المتوقع للزيارة *' : 'التاريخ المتوقع للزيارة (اختياري)'} error={dateError} type="date" value={date} onChange={e => setDate(e.target.value)} />
        <Input label="وقت الزيارة (اختياري)" type="time" value={time} onChange={e => setTime(e.target.value)} />
      </div>
      <Textarea label="ملاحظات" value={notes} onChange={e => setNotes(e.target.value)} rows={3} />
      {problem ? <p className="text-xs text-red-400">{problem}</p> : (
        <div>
          <p className="text-xs font-semibold text-gray-400 mb-1">{booking ? 'رسالة الحجز (بتنبعت بعد التأكيد)' : 'الرسالة'}</p>
          <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-gray-200 p-3 rounded-lg border border-gray-700">{text}</p>
        </div>
      )}
      <div className="flex gap-2">
        {booking ? <Btn size="sm" disabled={!!problem || noName || !!dateError || bookMut.isPending} onClick={() => bookMut.mutate()}><Calendar size={13} /> حجز الزيارة</Btn>
          : problem || noName || dateError ? <Btn size="sm" disabled><Send size={13} /> {label}</Btn> : (
          <a href={`https://wa.me/${waPhone(lead.phone)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={sent}
            className="inline-flex items-center gap-1.5 font-semibold rounded-lg px-3 py-1.5 text-xs bg-green-600 hover:bg-green-700 text-white">
            <Send size={13} /> {label}
          </a>
        )}
        <Btn size="sm" variant="outline" onClick={onClose}>إلغاء</Btn>
      </div>
    </div>
  );
}

export function LeadDetail({ id, onClose, nav, onDelete, deleting }) {
  const { colors: levelColors } = useInterestLevels();
  const qc = useQueryClient();
  const limited = useAuthStore(s => s.limited); // الأخصائي: بيانات المهتم للعرض بس
  const [showVisitForm, setShowVisitForm]   = useState(false);
  const [showLocation, setShowLocation]     = useState(false); // true، أو { requestId, date, time } من زيارة محجوزة
  const [activeRequest, setActiveRequest]   = useState(null);

  const { data, isLoading, isPlaceholderData, error } = useQuery({
    queryKey: ['lead', id],
    queryFn: () => leadsApi.show(id).then(r => r.data.data),
    placeholderData: keepPreviousData, // ما نفرّغ البوب أب وإحنا ننتقل للمهتم التالي
  });

  // مع كل انتقال: سكّر النوافذ الفرعية
  useEffect(() => { setShowVisitForm(false); setShowLocation(false); }, [id]);

  useNavKeys(nav, showVisitForm || showLocation);

  const invalidate = () => Promise.all([qc.invalidateQueries({ queryKey: ['lead', id] }), qc.invalidateQueries({ queryKey: ['leads'] })]);

  const visitsChanged = () => { qc.invalidateQueries({ queryKey: ['visits'] }); return invalidate(); };

  // تعديل مباشر من التفاصيل: الاسم، الصفة، درجة الاهتمام
  const editMut = useMutation({
    mutationFn: (data) => leadsApi.update(id, data),
    onSuccess: () => { toast.success('تم الحفظ'); return invalidate(); },
    onError: showErrors,
  });

  // انتقل لموظف تاني أو مش من مهتمينه
  if ([403, 404].includes(error?.response?.status)) return (
    <Modal open onClose={onClose} title="تفاصيل المهتم" headerExtra={<DetailNav nav={nav} noun="المهتم" />}>
      <p className="py-10 text-center text-sm text-gray-400">{error.response.status === 404 ? 'المهتم مش موجود' : 'هاد المهتم صار عند موظف تاني'}</p>
    </Modal>
  );
  if (isLoading) return <Modal open onClose={onClose} title="تفاصيل المهتم" headerExtra={<DetailNav nav={nav} noun="المهتم" />}><Loading /></Modal>;
  const l = data;

  return (
    <Modal open onClose={onClose} title="تفاصيل المهتم" width="max-w-2xl"
      headerExtra={<DetailNav nav={nav} noun="المهتم" />}
      topBar={<NavLoadingBar show={isPlaceholderData || nav?.busy} />}
      footer={
        <>
          {onDelete && !limited && <Btn variant="ghost" className="text-red-400" title="حذف المهتم" aria-label="حذف المهتم" disabled={isPlaceholderData || deleting} onClick={onDelete}><Trash2 size={16}/></Btn>}
          {!limited && <Btn onClick={() => { setShowLocation(false); setShowVisitForm(true); }}><Calendar size={14}/> حجز زيارة</Btn>}
          <Btn variant="success" onClick={() => { setShowVisitForm(false); setShowLocation(true); }}><MapPin size={14}/> إرسال اللوكيشن</Btn>
          <Btn variant="outline" onClick={onClose}>إغلاق</Btn>
        </>
      }>
      <div key={l.id} className={navSlideClass(nav, isPlaceholderData)}>
      <div className="flex items-center gap-4 mb-5 pb-4 border-b border-gray-800">
        <Avatar name={l.name} size="lg" />
        <div>
          {limited ? <p className={l.name ? 'text-lg font-bold text-gray-100' : 'text-lg text-gray-500'}>{l.name || 'بدون اسم'}</p> : <EditableName value={l.name} saving={editMut.isPending} onSave={(name, done) => editMut.mutate({ name }, { onSuccess: done })} />}
          <p className="text-xs text-gray-500 font-mono">{l.lead_code} · <PhoneText value={l.phone} /></p>
          <div className="flex gap-2 mt-1">
            {l.update_status && <Badge label={l.update_status} color={levelColors[l.update_status] || 'gray'}/>}
            <Badge label={l.request_status} color={STATUS_COLOR[l.request_status]}/>
          </div>
        </div>
      </div>
      <InfoRow label="صفة المتقدم"     value={
        <BadgeSelect disabled={limited} value={l.applicant_type} options={APPLICANT_TYPES} colors={APPLICANT_COLOR}
          onChange={applicant_type => editMut.mutateAsync({ applicant_type })} />} />
      <InfoRow label="المصدر"          value={l.source} />
      <InfoRow label="الميزانية"       value={l.budget ? `${Number(l.budget).toLocaleString('en-US')} ريال` : '—'} valueClass="text-blue-400" />
      <InfoRow label="هدف الشراء"     value={l.purchase_goal} />
      <InfoRow label="درجة الاهتمام"   value={
        <span className="inline-flex items-center gap-2">
          {l.update_date && <span className="text-xs text-gray-500 font-normal">آخر تحديث {formatDate(l.update_date)}</span>}
          <LevelSelect value={l.update_status}
            onChange={update_status => editMut.mutateAsync({ update_status })} />
        </span>} />
      {l.visits?.length > 0 && (
        <div className="mt-4" id="lead-visits">
          <p className="text-xs font-semibold text-gray-400 mb-2">الزيارات</p>
          {[...l.visits].sort((a, b) => b.id - a.id).map(v => (
            <VisitSteps key={v.id} lead={l} visit={v} onChanged={visitsChanged}
              onLocation={(requestId, when) => { setShowVisitForm(false); setShowLocation({ requestId, ...when }); }} />
          ))}
        </div>
      )}
      <LeadRequests key={l.id} lead={l} onChanged={visitsChanged} onActive={setActiveRequest} />

      </div>

      {showLocation && <LocationForm key={`${l.id}-${showLocation.requestId || activeRequest}-${showLocation.date || ''}`} lead={l} requestId={showLocation.requestId || activeRequest} visit={showLocation}
        onClose={() => setShowLocation(false)} onSent={visitsChanged} />}

      {showVisitForm && <LocationForm key={`visit-${l.id}-${activeRequest}`} booking lead={l} requestId={activeRequest} onClose={() => setShowVisitForm(false)}
        onSent={() => visitsChanged().then(() => setTimeout(() => document.getElementById('lead-visits')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 100))} />}

    </Modal>
  );
}

// الأخصائيين للاختيار: المسؤول عن نوع العقار أول (⭐) وبعده الباقي
function useSpecialistOptions(propertyTypeId, propertyTypeName, enabled = true) {
  const { data: employeesData, isLoading } = useQuery({
    queryKey: ['employees-all'],
    queryFn:  () => employeesApi.list({ per_page: 200, status: 'نشط' }).then(r => r.data),
    enabled,
  });
  const employees = employeesData?.data?.data || [];

  // الأخصائيين المسؤولين عن نوع عقار المهتم (من الإعدادات ← تخصيص الأخصائيين)
  const { data: specAssign } = useQuery({
    queryKey: ['specialist-assignments'],
    queryFn:  () => specialistAssignmentsApi.list().then(r => r.data?.data || []),
    enabled,
  });
  const responsible = (specAssign || []).filter(a => propertyTypeId && String(a.property_type_id) === String(propertyTypeId));
  const responsibleIds = [...new Set(responsible.map(a => String(a.employee_id)))];
  const specialistIds = new Set((specAssign || []).map(a => String(a.employee_id)));
  const options = [
    ...employees.filter(e => responsibleIds.includes(String(e.id))).map(e => ({ value: String(e.id), label: `⭐ ${shortName(e.full_name)} — مسؤول عن ${propertyTypeName || 'النوع'}` })),
    // بعدهم باقي الأخصائيين بس: المسجّلين كأخصائيين أو المخصص إلهم نوع عقار بالإعدادات
    ...employees.filter(e => !responsibleIds.includes(String(e.id)) && (e.is_specialist || specialistIds.has(String(e.id))))
      .map(e => ({ value: String(e.id), label: shortName(e.full_name) })),
  ];
  return { options, responsibleIds, isLoading };
}

export function AssignSpecialistModal({ requestId, propertyTypeId, propertyTypeName, currentId, onClose, onAssigned }) {
  const [picked, setPicked] = useState(null);

  const { options, responsibleIds, isLoading } = useSpecialistOptions(propertyTypeId, propertyTypeName);
  // اقتراح تلقائي: إذا في أخصائي واحد مسؤول عن النوع
  const specialistId = picked ?? (responsibleIds.length === 1 && String(currentId) !== responsibleIds[0] ? responsibleIds[0] : '');
  const setSpecialistId = setPicked;

  const mut = useMutation({
    mutationFn: () => leadRequestsApi.handover(requestId, { broker_employee_id: specialistId }),
    onSuccess: () => { toast.success('تم تسليم الطلب للأخصائي'); onAssigned(); },
    onError:   (err) => {
      const errors = err.response?.data?.errors;
      if (errors) Object.values(errors).flat().forEach(e => toast.error(e));
    },
  });

  return (
    <Modal open onClose={onClose} title="تسليم الطلب للأخصائي"
      footer={
        <>
          <Btn onClick={() => { if (!specialistId) { toast.error('اختر الأخصائي'); return; } mut.mutate(); }} loading={mut.isPending}>
            <UserCheck size={14}/> تسليم
          </Btn>
          <Btn variant="outline" onClick={onClose}>إلغاء</Btn>
        </>
      }>
      {isLoading ? <Loading /> : (
        <div className="space-y-3">
          <p className="text-xs text-gray-400">بيستلم الأخصائي الطلب كامل: بيانات المهتم، تفاصيل العقار، وكل التحديثات من أول يوم — وبيوصله إشعار.</p>
          <Select label="اختر الأخصائي *" value={specialistId} onChange={e => setSpecialistId(e.target.value)} options={options} />
          {responsibleIds.length > 0 ? (
            <p className="text-xs text-blue-400">
              ⭐ {responsibleIds.length === 1 ? 'الأخصائي المسؤول' : 'الأخصائيين المسؤولين'} عن {propertyTypeName || 'هالنوع'} حسب الإعدادات
              {responsibleIds.length === 1 ? ' — انختار تلقائياً، وفيك تغيّره.' : ' — اختار واحد منهم.'}
            </p>
          ) : (
            <p className="text-xs text-amber-400">
              {propertyTypeId ? `ما في أخصائي مخصص لـ ${propertyTypeName || 'هالنوع'}` : 'المهتم ما إله نوع عقار'} — اختار يدوياً، أو خصّص من الإعدادات ← تخصيص الأخصائيين.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}

export function AgreedAmountModal({ defaultValue, onClose, onConfirm, loading }) {
  const [amount, setAmount] = useState(defaultValue || '');

  return (
    <Modal open onClose={onClose} title="المبلغ المتفق عليه"
      footer={
        <>
          <Btn onClick={() => {
            if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) { toast.error('أدخل مبلغاً صحيحاً'); return; }
            onConfirm(Number(amount));
          }} loading={loading}>💾 تأكيد الحجز</Btn>
          <Btn variant="outline" onClick={onClose}>إلغاء</Btn>
        </>
      }>
      <p className="text-xs text-gray-500 mb-3">سيتم إرسال إشعار للمالية بمجرد التأكيد.</p>
      <MoneyInput label="المبلغ (ريال) *" value={amount} onChange={e => setAmount(e.target.value)} autoFocus />
    </Modal>
  );
}

