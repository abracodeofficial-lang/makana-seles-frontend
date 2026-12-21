import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useOpenParam } from '../../lib/useOpenParam';
import { useDetailNav, useNavKeys, navSlideClass } from '../../lib/useDetailNav';
import { DetailNav, NavLoadingBar } from '../../components/ui/DetailNav';
import * as XLSX from 'xlsx';
import { leadsApi, leadRequestsApi, visitsApi, employeesApi, operationAssignmentsApi, specialistAssignmentsApi } from '../../api/services';
import { PageHeader } from '../../components/layout/Layout';
import useAuthStore from '../../store/authStore';
import {
  PhoneText, MoneyInput, formatMoney, Btn, Badge, StatCard, Table, Tr, Td, Modal, Input, Select,
  Textarea, SearchBox, Avatar, Card, Loading, InfoRow, CountBox, FilterPanel, BoxSection, BreakdownPanel, DateField,
} from '../../components/ui';
import { Plus, Pencil, Trash2, Calendar, Users, MessageSquare, TrendingUp, X, UserCheck, Home, Download, Compass, Banknote, CircleDot, ChevronDown, Phone, MessageCircle, MapPin, StickyNote, History, Send } from 'lucide-react';

const formatDate = (str) => {
  if (!str) return '—';
  const d = new Date(str);
  return isNaN(d) ? str : d.toLocaleDateString('ar-SA-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
};

const toDateInput = (d) => d ? String(d).slice(0, 10) : '';

const CLASS_COLOR  = { جاد: 'green', استفسار: 'blue', بحث: 'gray' };
const STATUS_COLOR = { مفتوح: 'green', مغلق: 'gray' };
const FOLLOW_COLOR = { اليوم: 'amber', قادم: 'green', متأخر: 'red' };
const UPDATE_STATUSES = ['تم البيع', 'استفسار', 'طلبات بحث', 'اهتمام أولي', 'اهتمام عالي', 'اقتراحات أخرى'];

// حالة المتابعة من تاريخها مقارنة باليوم (بتوقيت الجهاز)
const followUpStatus = (date) => {
  if (!date) return null;
  const d = String(date).slice(0, 10);
  const t = new Date(); const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  return d === today ? 'اليوم' : d > today ? 'قادم' : 'متأخر';
};

const UPDATE_COLOR = { 'تم البيع': 'green', استفسار: 'blue', 'طلبات بحث': 'purple', 'اهتمام أولي': 'amber', 'اهتمام عالي': 'teal', 'اقتراحات أخرى': 'gray' };
const BADGE_SELECT_COLORS = {
  green: 'bg-green-500/15 text-green-400', red: 'bg-red-500/15 text-red-400', amber: 'bg-amber-500/15 text-amber-400',
  blue: 'bg-blue-500/15 text-blue-400', purple: 'bg-purple-500/15 text-purple-400', teal: 'bg-teal-500/15 text-teal-400',
  gray: 'bg-gray-500/15 text-gray-400',
};

// ليبل ملوّن فيه سهم — قائمة منسدلة لتغيير القيمة من الجدول مباشرة
function BadgeSelect({ value, options, colors, onChange }) {
  const cls = BADGE_SELECT_COLORS[colors[value]] || BADGE_SELECT_COLORS.gray;
  return (
    <div className="relative inline-flex" onClick={e => e.stopPropagation()}>
      <select value={value || ''} onChange={e => e.target.value && e.target.value !== value && onChange(e.target.value)}
        className={`appearance-none cursor-pointer rounded-full ps-2.5 pe-6 py-0.5 text-xs font-semibold border-0 outline-none focus:ring-1 focus:ring-blue-500/50 ${cls}`}>
        {!value && <option value="">—</option>}
        {options.map(o => <option key={o} value={o} className="bg-gray-900 text-gray-200">{o}</option>)}
      </select>
      <ChevronDown size={12} className={`pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 ${cls.split(' ')[1]}`} />
    </div>
  );
}

// "بين 4-10M" بالعربي بتنعرض "10M-4" — نعزل المقطع الرقمي كنص LTR
const ltrNums = (s) => String(s).replace(/[\d.]+\s*[-–]\s*[\d.]+\s*M?/g, m => `⁦${m}⁩`);

function FollowUpBadge({ date }) {
  const s = followUpStatus(date);
  return s ? <Badge label={s} color={FOLLOW_COLOR[s]} /> : null;
}
const SOURCES = ['حراج','عقار','بيوت','ديل','موقع مكانة','مباشر','اتصال','تيك توك','سناب','تويتر','انستجرام','برودكاست','لوحة','يوتيوب','مجتمع','إعادة استهداف','سيتي سكيب','أخرى'];
const todayISO = () => new Date().toISOString().slice(0, 10);

const OPERATION_STATUSES = ['يبغى تواصل هاتفي', 'عنده استفسارات أكثر', 'اهتمام مبدئي'];
const SPECIALIST_STAGES  = ['تواصل', 'معلومات واستفسارات', 'زيارة', 'إقناع', 'تفاوض', 'تفاهم', 'حجز'];
const OP_STATUS_COLOR    = { 'يبغى تواصل هاتفي': 'gray', 'عنده استفسارات أكثر': 'blue', 'اهتمام مبدئي': 'amber' };
const STAGE_COLOR        = { تواصل: 'gray', 'معلومات واستفسارات': 'blue', زيارة: 'purple', إقناع: 'amber', تفاوض: 'amber', تفاهم: 'teal', حجز: 'green' };

const APPLICANT_TYPES = ['مهتم', 'مشتري', 'مستأجر', 'وسيط', 'وكيل', 'مطور'];
const APPLICANT_COLOR = { مهتم: 'gray', مشتري: 'green', مستأجر: 'teal', وسيط: 'purple', وكيل: 'blue', مطور: 'amber' };

// رقم واتساب: الدولي (+) زي ما هو، والمحلي بياخد مفتاح السعودية
const waPhone = (p = '') => { const d = p.replace(/\D/g, ''); return p.trim().startsWith('+') || d.startsWith('966') ? d : '966' + d.replace(/^0/, ''); };

// كرت المهتم على الجوال: المهم ظاهر دايماً، والباقي لما ينفتح
function LeadMobileCard({ lead, onOpen, onEdit, onDelete, onQuick }) {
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
        <span className="flex items-center gap-2">
          <span className="flex-1 min-w-0 truncate text-base font-bold text-gray-100">{lead.name || 'بدون اسم'}</span>
          {lead.request_status && <Badge label={lead.request_status} color={STATUS_COLOR[lead.request_status]} />}
          <ChevronDown size={18} className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
        <span className="mt-1.5 flex items-center justify-between gap-2 text-sm text-gray-300">
          {lead.phone ? <PhoneText value={lead.phone} /> : <span className="text-gray-500">بدون رقم</span>}
          {lead.applicant_type && <Badge label={lead.applicant_type} color={APPLICANT_COLOR[lead.applicant_type]} />}
        </span>
        <span className="mt-2 grid grid-cols-2 gap-3 text-xs">
          <span className="min-w-0">
            <span className="block text-gray-500">الأوبريشن</span>
            <span className="block truncate text-gray-200">{lead.operation_employee?.full_name || '—'}</span>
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
            {row('الأخصائي', lead.broker_employee?.full_name)}
            {row('فئة العقار', lead.property_type?.name)}
            {row('فئة السعر', lead.price_category && ltrNums(lead.price_category))}
            {row('التصنيف', lead.classification && <Badge label={lead.classification} color={CLASS_COLOR[lead.classification]} />)}
            {row('المتابعة', follow && <span className="inline-flex items-center gap-2">{formatDate(lead.follow_up_date)} <FollowUpBadge date={lead.follow_up_date} /></span>)}
            {row('حالة الطلب', <BadgeSelect value={lead.request_status} options={['مفتوح', 'مغلق']} colors={STATUS_COLOR}
              onChange={v => onQuick({ request_status: v })} />)}
            {row('حالة التحديث', <BadgeSelect value={lead.update_status} options={UPDATE_STATUSES} colors={UPDATE_COLOR}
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
          <div className="grid grid-cols-2 gap-2 mt-2">
            <button type="button" onClick={onEdit} className={action}><Pencil size={14} /> تعديل</button>
            <button type="button" onClick={onDelete} className={`${action} text-red-400`}><Trash2 size={14} /> حذف</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LeadsPage() {
  const qc = useQueryClient();
  const [tab, setTab]               = useState('leads');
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

  const detail = useDetailNav({ pageInfo: data?.data, current: showDetail, setCurrent: setShowDetail, setFilters });

  // أي تغيير بالفلاتر بيرجّع لأول صفحة
  const setF = (k, v) => setFilters(f => ({ ...f, [k]: v || undefined, page: undefined }));
  const toggleF = (k, v) => setFilters(f => ({ ...f, [k]: String(f[k]) === String(v) ? undefined : v, page: undefined }));
  const hasDate    = !!(filters.date_from || filters.date_to);
  const FILTER_KEYS = ['employee_id', 'specialist_id', 'applicant_type', 'name', 'phone', 'property_type_id', 'direction', 'price_category', 'request_status', 'follow_up_status'];
  const activeFilters = FILTER_KEYS.filter(k => filters[k]).length;
  const hasFilters = activeFilters > 0;
  const clearFilters = () => setFilters(f => ({ date_from: f.date_from, date_to: f.date_to }));

  const { data: visitsData } = useQuery({
    queryKey: ['visits'],
    queryFn: () => visitsApi.list({ upcoming: 1 }).then(r => r.data),
    enabled: tab === 'visits',
  });

  const deleteMut = useMutation({
    mutationFn: leadsApi.delete,
    onSuccess: () => { toast.success('تم حذف المهتم'); qc.invalidateQueries(['leads']); },
  });

  // تعديل سريع من الجدول (حالة الطلب / حالة التحديث)
  const quickMut = useMutation({
    mutationFn: ({ id, ...data }) => leadsApi.update(id, data),
    onSuccess: () => { toast.success('تم التحديث'); qc.invalidateQueries(['leads']); },
  });

  const stats        = data?.stats         || {};
  const byBudget     = data?.by_budget     || [];
  const byDirection  = data?.by_direction  || [];
  const byStatus     = data?.by_status     || [];
  const byType       = data?.by_type       || [];
  const byOperation  = data?.by_operation  || [];
  const bySpecialist = data?.by_specialist || [];
  const byApplicant  = data?.by_applicant  || APPLICANT_TYPES.map(label => ({ label, count: 0 }));
  const byFollowUp   = data?.by_follow_up  || ['اليوم', 'قادم', 'متأخر'].map(label => ({ label, count: 0 }));

  // الاختيارات الفعّالة من لوحة التوزيع — بتبيّن وهي مسكّرة
  const BREAKDOWN = [
    ['request_status', 'الحالة'], ['follow_up_status', 'المتابعة'], ['employee_id', 'الأوبريشن', () => byOperation],
    ['specialist_id', 'الأخصائي', () => bySpecialist], ['applicant_type', 'الصفة'], ['price_category', 'الميزانية'],
    ['property_type_id', 'النوع', () => byType], ['direction', 'الاتجاه'],
  ];
  const breakdownActive = BREAKDOWN.filter(([k]) => filters[k]).map(([k, group, list]) => ({
    key: k, group, onClear: () => setF(k, ''),
    label: list ? (list().find(x => String(x.id) === String(filters[k]))?.label || filters[k]) : filters[k],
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
        'تاريخ الإضافة التجريبي': l.trial_added_date ? String(l.trial_added_date).slice(0, 10) : '—',
        'الميزانية':        l.budget,
        'فئة السعر':        l.price_category || '—',
        'درجة الاهتمام':    l.seriousness_level ? `${l.seriousness_level}/4` : '—',
        'التصنيف':          l.classification,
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

        {/* ② الداشبورد */}
        <div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="عدد العملاء"   value={stats.total}        icon={<Users size={18}/>}         color="blue" />
            <StatCard label="عملاء جادون"  value={stats.serious}      icon={<TrendingUp size={18}/>}    color="green" />
            <StatCard label="زيارات اليوم" value={stats.today_visits} icon={<Calendar size={18}/>}      color="amber" />
            <StatCard label="استفسارات"    value={stats.inquiries}    icon={<MessageSquare size={18}/>} color="purple" />
          </div>
        </div>

        {/* ②ب توزيع المهتمين — لوحة بتنفتح وبتتسكّر */}
        <BreakdownPanel title="توزيع المهتمين" storageKey="leads-breakdown-open"
          hint="الأعداد حسب الحالة والمتابعة والموظفين والنوع… — اضغط لعرضها"
          active={breakdownActive} onClearAll={clearBreakdown}>
          <BoxSection plain icon={<CircleDot size={13}/>} title="حسب الحالة">
            {byStatus.map(s => (
              <CountBox key={s.label} label={s.label} count={s.count}
                active={filters.request_status === s.label} onClick={() => toggleF('request_status', s.label)} />
            ))}
          </BoxSection>
          <BoxSection plain icon={<Calendar size={13}/>} title="حسب حالة المتابعة">
            {byFollowUp.map(s => (
              <CountBox key={s.label} label={s.label} count={s.count}
                active={filters.follow_up_status === s.label} onClick={() => toggleF('follow_up_status', s.label)} />
            ))}
          </BoxSection>
          <BoxSection plain icon={<UserCheck size={13}/>} title="حسب الأوبريشن">
            {byOperation.length === 0 && <p className="text-xs text-gray-600 col-span-full">لا يوجد موظفين أوبريشن</p>}
            {byOperation.map(e => (
              <CountBox key={e.id} label={e.label} count={e.count}
                active={String(filters.employee_id) === String(e.id)} onClick={() => toggleF('employee_id', e.id)} />
            ))}
          </BoxSection>
          <BoxSection plain icon={<Users size={13}/>} title="حسب الأخصائيين">
            {bySpecialist.length === 0 && <p className="text-xs text-gray-600 col-span-full">ما في مهتمين انحوّلوا لأخصائي لهلق</p>}
            {bySpecialist.map(e => (
              <CountBox key={e.id} label={e.label} count={e.count}
                active={String(filters.specialist_id) === String(e.id)} onClick={() => toggleF('specialist_id', e.id)} />
            ))}
          </BoxSection>
          <BoxSection plain icon={<UserCheck size={13}/>} title="حسب صفة المتقدم">
            {byApplicant.map(a => (
              <CountBox key={a.label} label={a.label} count={a.count}
                active={filters.applicant_type === a.label} onClick={() => toggleF('applicant_type', a.label)} />
            ))}
          </BoxSection>
          <BoxSection plain icon={<Banknote size={13}/>} title="حسب الميزانية">
            {byBudget.map(b => (
              <CountBox key={b.label} label={b.label} count={b.count}
                active={filters.price_category === b.label} onClick={() => toggleF('price_category', b.label)} />
            ))}
          </BoxSection>
          <BoxSection plain icon={<Home size={13}/>} title="حسب النوع">
            {byType.map(t => (
              <CountBox key={t.id} label={t.label} count={t.count}
                active={String(filters.property_type_id) === String(t.id)} onClick={() => toggleF('property_type_id', t.id)} />
            ))}
          </BoxSection>
          <BoxSection plain icon={<Compass size={13}/>} title="حسب الاتجاه">
            {byDirection.map(d => (
              <CountBox key={d.label} label={d.label} count={d.count}
                active={filters.direction === d.label} onClick={() => toggleF('direction', d.label)} />
            ))}
          </BoxSection>

        </BreakdownPanel>

        {/* ③ الفلاتر */}
        <FilterPanel activeCount={activeFilters} onClear={clearFilters}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <Select label="الأوبريشن" value={filters.employee_id || ''} onChange={e => setF('employee_id', e.target.value)}
              options={byOperation.map(e => ({ value: String(e.id), label: e.label }))} />
            <Select label="الأخصائي" value={filters.specialist_id || ''} onChange={e => setF('specialist_id', e.target.value)}
              options={bySpecialist.map(e => ({ value: String(e.id), label: e.label }))} />
            <Input label="بحث باسم المهتم" placeholder="اكتب الاسم..." value={filters.name || ''}
              onChange={e => setF('name', e.target.value)} />
            <Input label="بحث برقم الجوال" placeholder="05xxxxxxxx" value={filters.phone || ''}
              onChange={e => setF('phone', e.target.value)} dir="ltr" />
            <Select label="حالة المتابعة" value={filters.follow_up_status || ''} onChange={e => setF('follow_up_status', e.target.value)}
              options={['اليوم','قادم','متأخر'].map(v => ({ value: v, label: v }))} />
            <Select label="حالة الطلب" value={filters.request_status || ''} onChange={e => setF('request_status', e.target.value)}
              options={[{ value: 'مفتوح', label: 'طلب مفتوح' }, { value: 'مغلق', label: 'طلب مغلق' }]} />
          </div>
        </FilterPanel>

        {/* Tabs */}
        <div className="flex bg-gray-800 rounded-lg p-1 w-full sm:w-fit overflow-x-auto">
          {[['leads','قائمة المهتمين'],['visits','الزيارات المجدولة'],['operation','لوحة الأوبريشن']].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex-1 sm:flex-none whitespace-nowrap px-3 sm:px-5 py-2 rounded-md text-xs sm:text-sm font-semibold transition-all ${tab === key ? 'bg-gray-700 text-gray-100' : 'text-gray-400 hover:text-gray-200'}`}>
              {label}
            </button>
          ))}
        </div>

        {/* Leads Table */}
        {tab === 'leads' && (
          <Card title="قائمة المهتمين">
            {isLoading ? <Loading /> : (<>
              {/* الجوال: كروت مختصرة بتفتح بالضغط — الشاشات الأكبر: الجدول */}
              <div className="sm:hidden p-2.5 space-y-2.5">
                {data?.data?.data?.map(lead => (
                  <LeadMobileCard key={lead.id} lead={lead}
                    onOpen={() => detail.open(lead.id)}
                    onEdit={() => { setEditing(lead); setShowForm(true); }}
                    onDelete={() => confirm('حذف المهتم؟') && deleteMut.mutate(lead.id)}
                    onQuick={patch => quickMut.mutate({ id: lead.id, ...patch })} />
                ))}
              </div>
              <div className="hidden sm:block">
              <Table headers={['اسم المهتم','الأوبريشن','صفة المتقدم','رقم التواصل','فئة العقار','فئة السعر','التصنيف','حالة الطلب','تاريخ المتابعة','حالة المتابعة','حالة التحديث','تاريخ التحديث','تحديث حالة الطلب','']}>
                {data?.data?.data?.map(lead => {
                  const closed = lead.request_status === 'مغلق';
                  const dash = <span className="text-gray-600 text-xs">—</span>;
                  return (
                  <Tr key={lead.id} onClick={() => detail.open(lead.id)}>
                    <Td className="text-sm font-semibold text-gray-100 whitespace-nowrap">{lead.name || dash}</Td>
                    <Td className="text-xs">{lead.operation_employee?.full_name || dash}</Td>
                    <Td className="text-xs">{lead.applicant_type || dash}</Td>
                    <Td className="text-gray-400"><PhoneText value={lead.phone} /></Td>
                    <Td className="text-xs">{lead.property_type?.name || dash}</Td>
                    <Td className="text-xs whitespace-nowrap">{lead.price_category ? ltrNums(lead.price_category) : dash}</Td>
                    <Td>{lead.classification ? <Badge label={lead.classification} color={CLASS_COLOR[lead.classification]}/> : dash}</Td>
                    <Td>
                      <BadgeSelect value={lead.request_status} options={['مفتوح', 'مغلق']} colors={STATUS_COLOR}
                        onChange={v => quickMut.mutate({ id: lead.id, request_status: v })} />
                    </Td>
                    <Td className="text-xs whitespace-nowrap">{!closed && lead.follow_up_date ? formatDate(lead.follow_up_date) : dash}</Td>
                    <Td>{!closed && lead.follow_up_date ? <FollowUpBadge date={lead.follow_up_date} /> : dash}</Td>
                    <Td>
                      <BadgeSelect value={lead.update_status} options={UPDATE_STATUSES} colors={UPDATE_COLOR}
                        onChange={v => quickMut.mutate({ id: lead.id, update_status: v, update_date: todayISO() })} />
                    </Td>
                    <Td className="text-xs whitespace-nowrap">{lead.update_date ? formatDate(lead.update_date) : dash}</Td>
                    <Td className="text-xs max-w-[220px]">
                      {lead.update_notes ? <p className="truncate" title={lead.update_notes}>{lead.update_notes}</p> : dash}
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                        <Btn size="sm" variant="ghost" onClick={() => { setEditing(lead); setShowForm(true); }}>
                          <Pencil size={13}/>
                        </Btn>
                        <Btn size="sm" variant="ghost" className="hover:text-red-400"
                          onClick={() => confirm('حذف المهتم؟') && deleteMut.mutate(lead.id)}>
                          <Trash2 size={13}/>
                        </Btn>
                      </div>
                    </Td>
                  </Tr>
                  );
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
        )}

        {/* Visits Table */}
        {tab === 'visits' && (
          <Card title="الزيارات المجدولة">
            <Table headers={['الرقم','اسم العميل','العقار','التاريخ','الوقت','الموظف المسؤول','الحالة']}>
              {visitsData?.data?.data?.map(v => (
                <Tr key={v.id}>
                  <Td><span className="font-mono text-xs text-blue-400">{v.visit_code}</span></Td>
                  <Td className="font-semibold">{v.lead?.name}</Td>
                  <Td className="text-gray-400">{v.property?.name || v.location}</Td>
                  <Td>{formatDate(v.visit_date)}</Td>
                  <Td>{v.visit_time?.slice(0,5)}</Td>
                  <Td>{v.assigned_employee?.full_name || '—'}</Td>
                  <Td><Badge label={v.status} color={v.status === 'مؤكدة' ? 'green' : 'blue'}/></Td>
                </Tr>
              ))}
            </Table>
            {visitsData?.data?.data?.length === 0 && (
              <p className="text-center text-sm text-gray-500 py-10">ما في زيارات اليوم ولا قادمة</p>
            )}
          </Card>
        )}

        {/* Operation Dashboard */}
        {tab === 'operation' && <OperationDashboard />}
      </div>

      <LeadForm open={showForm} onClose={() => setShowForm(false)} editing={editing} />
      {showDetail && <LeadDetail id={showDetail} onClose={detail.close} nav={detail.nav} />}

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
function PropertyChip({ p, onRemove }) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-800 border border-gray-700">
      <Home size={16} className="text-blue-400 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-5 gap-x-3 gap-y-1 text-xs">
        <div>
          <p className="text-gray-500">الكود</p>
          <p className="font-mono font-bold text-gray-100" dir="ltr">{p.property_code}</p>
          {p.trial_property_code && <p className="text-gray-400" dir="ltr" title="الكود التجريبي">{p.trial_property_code}</p>}
        </div>
        <div><p className="text-gray-500">الحي</p><p className="text-gray-200">{p.neighborhood?.name || '—'}</p></div>
        <div><p className="text-gray-500">المنطقة</p><p className="text-gray-200">{p.city?.name || '—'}</p></div>
        <div><p className="text-gray-500">السعر</p><p className="text-blue-300 font-semibold">{p.listed_price ? `${formatMoney(p.listed_price)} ريال` : '—'}</p></div>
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
function PropertySuggest({ q, onPick, excludeIds = [], children }) {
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
  const show = focused && debounced.length > 0 && (items.length > 0 || !isFetching);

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
            <p className="px-3 py-2 text-gray-500">ما في عقار بيطابق "{debounced}"</p>
          ) : items.map((p, i) => (
            <button key={p.id} type="button" onMouseDown={e => e.preventDefault()} onClick={() => pick(p)} onMouseEnter={() => setHi(i)}
              className={`w-full text-right px-3 py-2 flex items-center gap-2 border-b border-gray-800 last:border-0 ${i === hi ? 'bg-blue-500/15' : ''}`}>
              <span className="font-mono font-bold text-gray-100" dir="ltr">{p.trial_property_code || p.property_code}</span>
              {p.trial_property_code && <span className="font-mono text-gray-500" dir="ltr">{p.property_code}</span>}
              <span className="text-gray-400 truncate flex-1">{[p.property_type?.name, p.neighborhood?.name].filter(Boolean).join(' · ')}</span>
              {p.listed_price ? <span className="text-blue-300 shrink-0">{formatMoney(p.listed_price)}</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// العقارات اللي المهتم مهتم فيها — بيكتب الكود وبتنجاب بيانات العقار تلقائياً
function InterestedProperties({ value = [], onChange }) {
  const [code, setCode]       = useState('');
  const [looking, setLooking] = useState(false);

  const add = async () => {
    const c = code.trim();
    if (!c) return;
    setLooking(true);
    try {
      const p = (await leadsApi.propertyLookup(c)).data.data;
      if (value.some(x => x.id === p.id)) toast.error('العقار مضاف من قبل');
      else { onChange([...value, p]); setCode(''); }
    } catch (err) {
      if (!err.response?.data?.message) toast.error('ما في عقار بهاد الكود');   // غير هيك الرسالة بتطلع من client.js
    } finally { setLooking(false); }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <PropertySuggest q={code} excludeIds={value.map(x => x.id)}
            onPick={p => { onChange([...value, p]); setCode(''); }}>
            {(suggestKey) => (
              <Input dir="ltr" label="كود العقار المهتم فيه (الكود أو الكود التجريبي)" value={code} placeholder="اكتب أول الكود… مثلاً 7" autoComplete="off"
                onChange={e => setCode(e.target.value)}
                onKeyDown={e => { if (suggestKey(e)) return; if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
            )}
          </PropertySuggest>
        </div>
        <Btn variant="outline" onClick={add} loading={looking}><Plus size={14} /> إضافة</Btn>
      </div>
      {value.map(p => (
        <PropertyChip key={p.id} p={p} onRemove={() => onChange(value.filter(x => x.id !== p.id))} />
      ))}
    </div>
  );
}

function LeadForm({ open, onClose, editing }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(LEAD_DEFAULTS);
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
    .map(e => ({ value: String(e.id), label: e.full_name }));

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
      setForm(editing ? {
        ...LEAD_DEFAULTS,
        ...editing,
        property_type_id:      editing.property_type_id      != null ? String(editing.property_type_id)      : '',
        operation_employee_id: editing.operation_employee_id != null ? String(editing.operation_employee_id) : '',
        follow_up_date: toDateInput(editing.follow_up_date),
        update_date:    toDateInput(editing.update_date),
        trial_added_date: toDateInput(editing.trial_added_date),
        properties: editing.properties || [],
      } : { ...LEAD_DEFAULTS, first_channel: 'اتصال', follow_up_date: daysFromNow(2) });
    }
  }, [open, editing]);

  const handleSave = async () => {
    if (!form.phone?.trim()) { toast.error('رقم التواصل مطلوب'); return; }
    setLoading(true);
    const { properties, requests: _r, ...rest } = form; // eslint-disable-line no-unused-vars
    const payload = { ...rest, property_ids: properties.map(p => p.id) };
    try {
      if (editing) await leadsApi.update(editing.id, payload);
      else         await leadsApi.create(payload);
      toast.success(editing ? 'تم التحديث' : 'تم إضافة المهتم');
      qc.invalidateQueries(['leads']);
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
        <Input dir="ltr"  label="رقم التواصل *"   value={form.phone} onChange={e => set('phone', e.target.value.replace(/\s+/g, ''))} />
        <div className="sm:col-span-2">
          <InterestedProperties value={form.properties} onChange={v => {
            set('properties', v);
            const t = v[0]?.property_type_id;
            if (t != null && String(t) !== String(form.property_type_id)) handlePropertyTypeChange(String(t));
          }} />
        </div>
        <Select label="صفة المتقدم"     value={form.applicant_type}    onChange={e => set('applicant_type', e.target.value)}
          options={['مهتم','مشتري','مستأجر','وسيط','وكيل','مطور'].map(v => ({ value: v, label: v }))} />
        <Select label="مصدر الطلب"      value={form.source}            onChange={e => set('source', e.target.value)}
          options={SOURCES.map(v => ({ value: v, label: v }))} />
        <Input label="تاريخ الإضافة التجريبي" type="date" min="2000-01-01" max={todayISO()}
          value={form.trial_added_date || ''} onChange={e => set('trial_added_date', e.target.value)} />
        {!editing && (
          <Select label="موظف الأوبريشن"  value={form.operation_employee_id} onChange={e => set('operation_employee_id', e.target.value)}
            options={operationEmployeeOptions} />
        )}
        <Select label="التصنيف"          value={form.classification}   onChange={e => set('classification', e.target.value)}
          options={['جاد','استفسار','بحث'].map(v => ({ value: v, label: v }))} />
        <Select label="هدف الشراء"       value={form.purchase_goal || ''} onChange={e => set('purchase_goal', e.target.value)}
          options={['استثمار','سكن','سكن واستثمار'].map(v => ({ value: v, label: v }))} />
        <Select label="حالة التحديث"     value={form.update_status || ''} onChange={e => set('update_status', e.target.value)}
          options={UPDATE_STATUSES.map(v => ({ value: v, label: v }))} />
        {editing ? (
          <p className="sm:col-span-2 text-xs text-gray-500 p-3 rounded-xl bg-gray-800 border border-gray-700">
            التحديثات والمتابعة وحالة الطلب وموظف الأوبريشن صاروا لكل طلب لحاله — من <b className="text-gray-300">تفاصيل المهتم ← سجل الطلب</b>، وكل تعديل باين مين عمله.
          </p>
        ) : (
          <div className="sm:col-span-2 space-y-2.5 p-3 rounded-xl border border-dashed border-gray-600">
            <p className="text-xs font-semibold text-gray-300">أول تحديث <span className="font-normal text-gray-500">— بينحفظ بسجل الطلب باسمك مع التاريخ والوقت</span></p>
            <ChannelPicker value={form.first_channel || 'اتصال'} onChange={v => set('first_channel', v)} />
            <Textarea placeholder="شو طلب العميل؟ شو العقار اللي بيسأل عنه؟" value={form.update_notes || ''} onChange={e => set('update_notes', e.target.value)} />
            <FollowUpPicker value={form.follow_up_date ?? ''} onChange={v => set('follow_up_date', v)} />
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
  return isNaN(d) ? str : d.toLocaleString('ar-SA-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};
const requestLabel = (r) => r.property ? (r.property.name || r.property.property_code) : 'طلب عام (بدون عقار)';
const showErrors = (err) => {
  const errors = err.response?.data?.errors;
  if (errors) Object.values(errors).flat().forEach(e => toast.error(e));
};

// اختيار موعد المتابعة الجاية — مرن: أزرار سريعة أو تاريخ يدوي أو بدون
function FollowUpPicker({ value, onChange }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-gray-400">المتابعة الجاية</p>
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
        <button type="button" onClick={() => onChange('')}
          className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${!value ? 'bg-gray-700 border-gray-600 text-gray-200' : 'border-gray-700 text-gray-500 hover:border-gray-600'}`}>
          بدون متابعة
        </button>
      </div>
    </div>
  );
}

function ChannelPicker({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {CHANNELS.map(({ v, icon: Icon }) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border transition-colors ${value === v ? 'bg-blue-500/15 border-blue-500 text-blue-300' : 'border-gray-700 text-gray-400 hover:border-gray-600'}`}>
          <Icon size={12} /> {v}
        </button>
      ))}
    </div>
  );
}

// تحديث جديد — التاريخ والوقت والكاتب بينحفظوا تلقائي
// ردود جاهزة: كبسة وحدة بتعبّي النص والقناة وموعد المتابعة (والموظف بيقدر يعدّل قبل الحفظ)
const QUICK_NOTES = [
  { label: 'ما رد',          body: 'اتصلت وما رد',                       channel: 'اتصال',  d: 1 },
  { label: 'بعتله التفاصيل', body: 'بعتله تفاصيل العقار وبستنى رده',    channel: 'واتساب', d: 2 },
  { label: 'بدو يفكر',       body: 'طلب وقت يفكر ويرجعلنا',              channel: 'اتصال',  d: 3 },
  { label: 'حجزنا زيارة',    body: 'اتفقنا على زيارة للعقار',            channel: 'اتصال',  d: 1 },
  { label: 'بدو عقار تاني',  body: 'مش مناسب إله، بدو عقار تاني: ',      channel: 'اتصال',  d: 3 },
  { label: 'مش مهتم',        body: 'مش مهتم حالياً',                     channel: 'اتصال',  d: null },
];

export function AddUpdateForm({ requestId, onSaved }) {
  const [body, setBody]       = useState('');
  const [channel, setChannel] = useState('واتساب');
  const [follow, setFollow]   = useState(daysFromNow(2));
  const [quick, setQuick]     = useState(null);
  const pickQuick = (q) => {
    setQuick(q.label);
    setBody(q.body);
    setChannel(q.channel);
    setFollow(q.d ? daysFromNow(q.d) : '');
  };
  const mut = useMutation({
    mutationFn: () => leadRequestsApi.addUpdate(requestId, { body, channel, next_follow_up_date: follow || null }),
    onSuccess: () => { toast.success('تم حفظ التحديث'); setBody(''); setQuick(null); setFollow(daysFromNow(2)); onSaved(); },
    onError: showErrors,
  });
  return (
    <div className="p-3 rounded-xl border border-dashed border-gray-600 space-y-2.5">
      <p className="text-xs font-semibold text-gray-300">+ تحديث جديد <span className="font-normal text-gray-500">— التاريخ والوقت واسمك بينحفظوا تلقائي</span></p>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_NOTES.map(q => (
          <button key={q.label} type="button" onClick={() => pickQuick(q)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors
              ${quick === q.label ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300' : 'border-gray-600 text-gray-300 hover:border-gray-500'}`}>
            {q.label}
          </button>
        ))}
      </div>
      <ChannelPicker value={channel} onChange={setChannel} />
      <Textarea rows={3} placeholder="اختار رد جاهز فوق، أو اكتب شو صار مع العميل" value={body} onChange={e => { setBody(e.target.value); if (!e.target.value) setQuick(null); }} />
      <FollowUpPicker value={follow} onChange={setFollow} />
      <div className="flex justify-end">
        <Btn size="sm" loading={mut.isPending} onClick={() => { if (!body.trim()) { toast.error('اكتب التحديث'); return; } mut.mutate(); }}>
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
        <span>· {u.employee?.full_name || '—'}</span>
        {!isSystem && u.channel && <span>· {u.channel}</span>}
        {!isSystem && !editing && (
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
          <FollowUpPicker value={form.next_follow_up_date} onChange={v => setForm(f => ({ ...f, next_follow_up_date: v }))} />
          <p className="text-[11px] text-amber-400">التعديل بينحفظ باسمك، والنص الأصلي بيضل محفوظ بالنسخ السابقة.</p>
          <div className="flex gap-2">
            <Btn size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>حفظ التعديل</Btn>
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
              ✎ عدّله {u.editor?.full_name || '—'} · {formatDateTime(u.edited_at)}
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
                    {i === revs.length - 1 ? `النص الأصلي — كتبه ${u.employee?.full_name || '—'}` : 'نسخة سابقة'} · تغيّر بتعديل {rv.editor?.full_name || '—'} · {formatDateTime(rv.created_at)}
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

function RequestPanel({ lead, r, onChanged }) {
  const [showHandover, setShowHandover] = useState(false);
  const [showAmount, setShowAmount]     = useState(false);
  const [changingOp, setChangingOp]     = useState(false);
  const closed = r.request_status === 'مغلق';
  // بس الأوبريشن اللي الطلب عنده بيقدر ينقله
  const myId = useAuthStore(s => s.employee?.id);
  // وبعد التسليم للأخصائي الأوبريشن بيثبت
  const canMoveOp = !r.broker_employee_id && (!r.operation_employee_id || String(myId) === String(r.operation_employee_id));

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

  const run = useMutation({
    mutationFn: ({ fn, data }) => fn(r.id, data),
    onSuccess: (res) => { toast.success(res.data?.message || 'تم'); onChanged(); },
    onError: showErrors,
  });

  const toggleStatus = () => {
    if (closed) return run.mutate({ fn: leadRequestsApi.status, data: { request_status: 'مفتوح' } });
    const reason = window.prompt('سبب إغلاق الطلب (اختياري):', '');
    if (reason === null) return;
    run.mutate({ fn: leadRequestsApi.status, data: { request_status: 'مغلق', reason } });
  };

  const updates = r.updates || [];
  const typeId = r.property?.property_type_id ?? lead.property_type_id;
  const typeName = r.property?.property_type?.name ?? lead.property_type?.name;

  return (
    <div className="space-y-3">
      {r.property ? <PropertyChip p={r.property} /> : (
        <p className="text-xs text-gray-500 p-3 rounded-xl bg-gray-800 border border-gray-700">طلب عام — مش مربوط بعقار محدد</p>
      )}

      {/* المسؤولين والحالة */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="p-2.5 rounded-xl bg-gray-800">
          <p className="text-gray-500 mb-0.5">الأوبريشن</p>
          {changingOp ? (
            <select autoFocus className="w-full bg-gray-900 border border-gray-700 rounded-md text-xs py-1" defaultValue=""
              onChange={e => { if (e.target.value) { run.mutate({ fn: leadRequestsApi.operationEmployee, data: { operation_employee_id: e.target.value } }); setChangingOp(false); } }}
              onBlur={() => setChangingOp(false)}>
              <option value="">{opAssignData && !opEmployees.length ? 'ما في أوبريشن تاني بالإعدادات' : 'اختار…'}</option>
              {opEmployees.map(e => <option key={e.id} value={e.id}>{e.forType ? '⭐ ' : ''}{e.full_name}</option>)}
            </select>
          ) : (
            <p className="text-gray-100 font-semibold flex items-center gap-1">
              {r.operation_employee?.full_name || '—'}
              {canMoveOp && (
                <button type="button" title="نقل الطلب لأوبريشن تاني" className="text-gray-500 hover:text-blue-300" onClick={() => setChangingOp(true)}><Pencil size={11} /></button>
              )}
            </p>
          )}
        </div>
        <div className="p-2.5 rounded-xl bg-gray-800">
          <p className="text-gray-500 mb-0.5">الأخصائي</p>
          {r.broker_employee_id || closed ? (
            <p className="text-gray-100 font-semibold">{r.broker_employee?.full_name || '—'}</p>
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

      {/* الرحلة: أوبريشن ← أخصائي */}
      <div className="p-3 bg-gray-800 rounded-xl">
        {!r.broker_employee_id ? (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-gray-400">حالة الأوبريشن</p>
            <div className="flex flex-wrap gap-2">
              {OPERATION_STATUSES.map(status => (
                <button key={status} onClick={() => run.mutate({ fn: leadRequestsApi.operationStatus, data: { operation_status: status } })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors
                    ${r.operation_status === status ? 'bg-blue-500/15 border-blue-500 text-blue-300' : 'border-gray-700 text-gray-400 hover:border-gray-600'}`}>
                  {status}
                </button>
              ))}
            </div>
            {!closed && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-700">
                <p className="text-[11px] text-gray-500">العميل بده يلتقي بالأخصائي؟ بينتقل الطلب كامل مع كل تحديثاته.</p>
                <Btn size="sm" onClick={() => setShowHandover(true)}><UserCheck size={13} /> تسليم للأخصائي</Btn>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-gray-400">مرحلة الأخصائي</p>
              <p className="text-[11px] text-gray-500">
                سلّمه {r.handover_employee?.full_name || '—'}{r.handed_over_at ? ` · ${formatDateTime(r.handed_over_at)}` : ''}
                {!closed && <button type="button" className="mr-2 underline hover:text-gray-200" onClick={() => setShowHandover(true)}>تغيير الأخصائي</button>}
              </p>
            </div>
            <SpecialistStepper current={r.specialist_stage || 'تواصل'}
              onSelect={(stage) => stage === 'حجز' ? setShowAmount(true) : run.mutate({ fn: leadRequestsApi.stage, data: { specialist_stage: stage } })} />
            {r.specialist_stage === 'حجز' && r.agreed_amount && (
              <div className="p-2.5 bg-green-500/10 border border-green-500/30 rounded-lg text-sm text-green-300 font-semibold">
                المبلغ المتفق عليه: {Number(r.agreed_amount).toLocaleString('en-US')} ريال
              </div>
            )}
          </div>
        )}
      </div>

      {/* سجل التحديثات */}
      {closed
        ? <p className="text-xs text-gray-500 text-center py-1">الطلب مغلق — افتحه من جديد لتضيف تحديث</p>
        : <AddUpdateForm key={r.id} requestId={r.id} onSaved={onChanged} />}
      <div>
        <p className="text-xs font-semibold text-gray-400 mb-3 flex items-center gap-1.5"><History size={13} /> سجل الطلب ({updates.length})</p>
        {updates.length === 0
          ? <p className="text-xs text-gray-500">لسا ما في تحديثات على هاد الطلب</p>
          : updates.map((u, i) => <UpdateItem key={u.id} u={u} last={i === updates.length - 1} onSaved={onChanged} />)}
      </div>

      {showHandover && (
        <AssignSpecialistModal requestId={r.id} propertyTypeId={typeId} propertyTypeName={typeName}
          currentId={r.broker_employee_id} onClose={() => setShowHandover(false)}
          onAssigned={() => { setShowHandover(false); onChanged(); }} />
      )}
      {showAmount && (
        <AgreedAmountModal defaultValue={r.agreed_amount} loading={run.isPending} onClose={() => setShowAmount(false)}
          onConfirm={(amount) => run.mutate({ fn: leadRequestsApi.stage, data: { specialist_stage: 'حجز', agreed_amount: amount } },
            { onSuccess: () => setShowAmount(false) })} />
      )}
    </div>
  );
}

// تبويب لكل طلب (عقار) + فتح طلب جديد لعقار تاني
function LeadRequests({ lead, onChanged }) {
  const requests = lead.requests || [];
  const firstOpen = requests.find(r => r.request_status !== 'مغلق') || requests[0];
  const [activeId, setActiveId] = useState(firstOpen?.id);
  const [adding, setAdding]     = useState(false);
  const [code, setCode]         = useState('');
  const active = requests.find(r => r.id === activeId) || firstOpen;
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
    onError: showErrors,
  });

  return (
    <div className="mt-4">
      <p className="text-xs font-semibold text-gray-400 mb-2">طلبات المهتم ({requests.length})</p>
      <div className="flex flex-wrap gap-2 mb-3">
        {requests.map(r => {
          const on = active?.id === r.id;
          const stageText = r.broker_employee_id ? `عند الأخصائي · ${r.specialist_stage || 'تواصل'}` : 'عند الأوبريشن';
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
              {requests.length > 1 && (
                <button type="button" title="إلغاء هاد الطلب" onClick={() => setCancelling(r)}
                  className="absolute left-1.5 top-1.5 w-6 h-6 flex items-center justify-center rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10">
                  <X size={13} />
                </button>
              )}
            </div>
          );
        })}
        {!adding ? (
          <button type="button" onClick={() => setAdding(true)}
            className="px-3 py-2 rounded-xl border border-dashed border-gray-600 text-xs text-gray-400 hover:text-gray-200 hover:border-gray-500 inline-flex items-center gap-1">
            <Plus size={13} /> طلب لعقار تاني
          </button>
        ) : (
          <div className="flex items-center gap-2 p-1.5 rounded-xl border border-gray-600">
            <PropertySuggest q={code} excludeIds={requests.map(r => r.property_id).filter(Boolean)}
              onPick={p => { setCode(p.trial_property_code || p.property_code); createMut.mutate(p.property_code); }}>
              {(suggestKey) => (
                <input autoFocus dir="ltr" value={code} onChange={e => setCode(e.target.value)} placeholder="كود العقار" autoComplete="off"
                  onKeyDown={e => { if (suggestKey(e)) return; if (e.key === 'Enter') createMut.mutate(); if (e.key === 'Escape') setAdding(false); }}
                  className="w-32 px-2 py-1 rounded-lg text-xs bg-gray-800 border border-gray-700 text-gray-100" />
              )}
            </PropertySuggest>
            <Btn size="sm" loading={createMut.isPending} onClick={() => createMut.mutate()}>فتح</Btn>
            <button type="button" className="text-gray-500 hover:text-gray-200" onClick={() => setAdding(false)}><X size={14} /></button>
          </div>
        )}
      </div>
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

export function LeadDetail({ id, onClose, nav }) {
  const qc = useQueryClient();
  const [showVisitForm, setShowVisitForm]   = useState(false);
  const [visitForm, setVisitForm]         = useState({ location: '', visit_date: '', visit_time: '', notes: '' });

  const { data, isLoading, isPlaceholderData } = useQuery({
    queryKey: ['lead', id],
    queryFn: () => leadsApi.show(id).then(r => r.data.data),
    placeholderData: keepPreviousData, // ما نفرّغ البوب أب وإحنا ننتقل للمهتم التالي
  });

  // مع كل انتقال: سكّر النوافذ الفرعية
  useEffect(() => { setShowVisitForm(false); }, [id]);

  useNavKeys(nav, showVisitForm);

  const invalidate = () => { qc.invalidateQueries(['lead', id]); qc.invalidateQueries(['leads']); };

  // تعديل مباشر من التفاصيل: الاسم، الصفة، حالة التحديث
  const editMut = useMutation({
    mutationFn: (data) => leadsApi.update(id, data),
    onSuccess: () => { toast.success('تم الحفظ'); invalidate(); },
    onError: showErrors,
  });

  const visitMut = useMutation({
    mutationFn: (data) => visitsApi.create({ ...data, lead_id: id }),
    onSuccess: () => {
      toast.success('تم حجز الزيارة');
      qc.invalidateQueries(['visits']);
      setShowVisitForm(false);
    },
  });

  if (isLoading) return <Modal open onClose={onClose} title="تفاصيل المهتم" headerExtra={<DetailNav nav={nav} noun="المهتم" />}><Loading /></Modal>;
  const l = data;

  return (
    <Modal open onClose={onClose} title="تفاصيل المهتم" width="max-w-2xl"
      headerExtra={<DetailNav nav={nav} noun="المهتم" />}
      topBar={<NavLoadingBar show={isPlaceholderData || nav?.busy} />}
      footer={
        <>
          <Btn onClick={() => setShowVisitForm(true)}><Calendar size={14}/> حجز زيارة</Btn>
          <Btn variant="outline" onClick={onClose}>إغلاق</Btn>
        </>
      }>
      <div key={l.id} className={navSlideClass(nav, isPlaceholderData)}>
      <div className="flex items-center gap-4 mb-5 pb-4 border-b border-gray-800">
        <Avatar name={l.name} size="lg" />
        <div>
          <EditableName value={l.name} saving={editMut.isPending} onSave={(name, done) => editMut.mutate({ name }, { onSuccess: done })} />
          <p className="text-xs text-gray-500 font-mono">{l.lead_code} · <PhoneText value={l.phone} /></p>
          <div className="flex gap-2 mt-1">
            {l.update_status && <Badge label={l.update_status} color={UPDATE_COLOR[l.update_status]}/>}
            <Badge label={l.request_status} color={STATUS_COLOR[l.request_status]}/>
          </div>
        </div>
      </div>
      <InfoRow label="صفة المتقدم"     value={
        <BadgeSelect value={l.applicant_type} options={APPLICANT_TYPES} colors={APPLICANT_COLOR}
          onChange={applicant_type => editMut.mutate({ applicant_type })} />} />
      <InfoRow label="المصدر"          value={l.source} />
      <InfoRow label="الميزانية"       value={l.budget ? `${Number(l.budget).toLocaleString('en-US')} ريال` : '—'} valueClass="text-blue-400" />
      <InfoRow label="هدف الشراء"     value={l.purchase_goal} />
      <InfoRow label="تاريخ الإضافة التجريبي" value={l.trial_added_date ? formatDate(l.trial_added_date) : null} />
      <InfoRow label="حالة التحديث"   value={
        <span className="inline-flex items-center gap-2">
          {l.update_date && <span className="text-xs text-gray-500 font-normal">آخر تحديث {formatDate(l.update_date)}</span>}
          <BadgeSelect value={l.update_status} options={UPDATE_STATUSES} colors={UPDATE_COLOR}
            onChange={update_status => editMut.mutate({ update_status })} />
        </span>} />
      <LeadRequests key={l.id} lead={l} onChanged={invalidate} />

      {l.visits?.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-gray-400 uppercase mb-2">الزيارات السابقة</p>
          {l.visits.map(v => (
            <div key={v.id} className="flex items-center justify-between p-2.5 bg-gray-800 rounded-lg mb-2 text-xs">
              <span className="text-gray-300">{formatDate(v.visit_date)} — {v.visit_time?.slice(0,5)}</span>
              <Badge label={v.status} color={v.status === 'مؤكدة' ? 'green' : 'blue'} />
            </div>
          ))}
        </div>
      )}
      </div>

      {showVisitForm && (
        <div className="mt-4 p-4 bg-gray-800 rounded-xl space-y-3">
          <p className="text-sm font-bold text-gray-200">حجز زيارة جديدة</p>
          <Input label="العقار / الموقع *" value={visitForm.location}    onChange={e => setVisitForm(f => ({ ...f, location: e.target.value }))} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="التاريخ *" value={visitForm.visit_date} onChange={e => setVisitForm(f => ({ ...f, visit_date: e.target.value }))} type="date" />
            <Input label="الوقت *"   value={visitForm.visit_time} onChange={e => setVisitForm(f => ({ ...f, visit_time: e.target.value }))} type="time" />
          </div>
          <Textarea label="ملاحظات" value={visitForm.notes} onChange={e => setVisitForm(f => ({ ...f, notes: e.target.value }))} rows={2} />
          <div className="flex gap-2">
            <Btn size="sm" onClick={() => visitMut.mutate(visitForm)} loading={visitMut.isPending}>📅 حجز الزيارة</Btn>
            <Btn size="sm" variant="outline" onClick={() => setShowVisitForm(false)}>إلغاء</Btn>
          </div>
        </div>
      )}

    </Modal>
  );
}

function SpecialistStepper({ current, onSelect }) {
  const currentIndex = SPECIALIST_STAGES.indexOf(current);
  return (
    <div className="flex flex-wrap gap-2">
      {SPECIALIST_STAGES.map((stage, i) => (
        <button key={stage} onClick={() => onSelect(stage)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors
            ${stage === current
              ? 'bg-blue-500/15 border-blue-500 text-blue-300'
              : i < currentIndex
                ? 'border-gray-700 text-gray-500 hover:border-gray-600'
                : 'border-gray-700 text-gray-400 hover:border-gray-600'}`}>
          {stage}
        </button>
      ))}
    </div>
  );
}

export function AssignSpecialistModal({ requestId, propertyTypeId, propertyTypeName, currentId, onClose, onAssigned }) {
  const [picked, setPicked] = useState(null);

  const { data: employeesData, isLoading } = useQuery({
    queryKey: ['employees-all'],
    queryFn:  () => employeesApi.list({ per_page: 200, status: 'نشط' }).then(r => r.data),
  });
  const employees = employeesData?.data?.data || [];

  // الأخصائيين المسؤولين عن نوع عقار المهتم (من الإعدادات ← تخصيص الأخصائيين)
  const { data: specAssign } = useQuery({
    queryKey: ['specialist-assignments'],
    queryFn:  () => specialistAssignmentsApi.list().then(r => r.data?.data || []),
  });
  const responsible = (specAssign || []).filter(a => propertyTypeId && String(a.property_type_id) === String(propertyTypeId));
  const responsibleIds = [...new Set(responsible.map(a => String(a.employee_id)))];
  // اقتراح تلقائي: إذا في أخصائي واحد مسؤول عن النوع
  const specialistId = picked ?? (responsibleIds.length === 1 && String(currentId) !== responsibleIds[0] ? responsibleIds[0] : '');
  const setSpecialistId = setPicked;
  const options = [
    ...employees.filter(e => responsibleIds.includes(String(e.id))).map(e => ({ value: String(e.id), label: `⭐ ${e.full_name} — مسؤول عن ${propertyTypeName || 'النوع'}` })),
    // بعدهم المسجّلين كأخصائيين، وبعدين باقي الموظفين
    ...employees.filter(e => !responsibleIds.includes(String(e.id)))
      .sort((a, b) => (b.is_specialist ? 1 : 0) - (a.is_specialist ? 1 : 0))
      .map(e => ({ value: String(e.id), label: e.is_specialist ? `${e.full_name} — أخصائي` : e.full_name })),
  ];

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

function OperationDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ['operation-dashboard'],
    queryFn:  () => leadsApi.operationDashboard().then(r => r.data),
  });
  const items = data?.data || [];

  if (isLoading) return <Card title="لوحة الأوبريشن"><Loading /></Card>;

  return (
    <Card title="لوحة الأوبريشن — العدد النشط لكل موظف">
      {items.length === 0 ? (
        <p className="text-center py-10 text-gray-500 text-sm">لا توجد بيانات بعد</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map(emp => (
            <div key={emp.employee_id} className="bg-gray-800 border border-gray-700 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Avatar name={emp.full_name} size="sm" />
                <p className="font-semibold text-gray-100 text-sm">{emp.full_name}</p>
              </div>
              {emp.property_types?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {emp.property_types.map(pt => <Badge key={pt} label={pt} color="gray" />)}
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-gray-400"><Users size={14}/> مهتمون نشطون</span>
                <span className="font-bold text-blue-400">{emp.active_leads_count}</span>
              </div>
              <div className="flex items-center justify-between text-sm mt-1.5">
                <span className="flex items-center gap-1.5 text-gray-400"><Home size={14}/> ملاك نشطون</span>
                <span className="font-bold text-green-400">{emp.active_owners_count}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}