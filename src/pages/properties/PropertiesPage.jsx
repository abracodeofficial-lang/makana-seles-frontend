import { usePriceCategories } from '../../lib/usePriceCategories';
import { useDirections } from '../../lib/useDirections';
import { PAYMENT_OPTIONS, DOCUMENT_OPTIONS, LAND_DOCUMENT_OPTIONS, descriptionLines, hasTemplate, isBuilding, hasUnits, isLand, linesToHtml, mergeDescription, splitList, syncCode, toggleList } from '../../lib/propertyDescription';
import { shortName } from '../../lib/shortName';
import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useOpenParam } from '../../lib/useOpenParam';
import { useDetailNav, useNavKeys, navSlideClass } from '../../lib/useDetailNav';
import { DetailNav, NavLoadingBar } from '../../components/ui/DetailNav';
import useAuthStore from '../../store/authStore';
import * as XLSX from 'xlsx';
import { MARKETING_TYPES } from '../../lib/marketingTypes';
import { propertiesApi, propertyDraftsApi, ownersApi, lookupApi } from '../../api/services';
import { PageHeader } from '../../components/layout/Layout';
import {
  PhoneText, MoneyInput, formatMoney, formatArea, Btn, Badge, Card, Modal, Input, Select, Textarea,
  Loading, ErrorMsg, InfoRow, Avatar,
  Table, Tr, Td, CountBars, BreakdownPanel, FilterPanel,
  InlineSelect,
} from '../../components/ui';
import { useNavigate } from 'react-router-dom';
import { PROPERTY_STATUSES, DetailSection, LinkValue, PropertyBasicSection, PropertyDetailsSection, fmt, isEmpty, isUrl, publishDate, publishISO } from './PropertySections';
import { UnitModels } from './UnitModels';
import { BookingTab, BookingDetails, bookingError, saveBooking } from './BookingSection';
import { PublishStateBadge } from '../publishing/shared';
import { RichText, toHtml } from '../../components/ui/RichText';
// المحرر (TipTap) تقيل — بينحمّل بس لما ينفتح فورم العقار
const RichTextEditor = lazy(() => import('../../components/ui/RichTextEditor'));
import { Plus, Pencil, Trash2, Building2, CheckCircle, Clock, XCircle, ChevronRight, ChevronLeft, ChevronDown, MessageCircle, Phone, Home, X, Download, Compass, TrendingUp, Send, FileText, Sparkles, Image as ImageIcon, UploadCloud, ExternalLink, Star, UserPlus } from 'lucide-react';

const STATUS_COLOR = { 'متاح': 'green', 'محجوز': 'amber', 'مباع': 'red' };
const MEDIA_COLOR  = { 'تم': 'green', 'جاري': 'amber', 'معلق': 'red', 'ملغي': 'gray', 'جديد': 'blue' };
const todayISO      = () => new Date().toISOString().slice(0, 10);


// المساحة بالفورم رقم بس: "1,975" بتصير 1975، والنص القديم اللي مش رقم ("205 - 285") بيرجع فاضي
const areaNumber = (p) => {
  const t = String(p?.total_area_text || (Number(p?.total_area) ? Number(p.total_area) : '')).replace(/,/g, '').trim();
  return t && !isNaN(Number(t)) ? t : '';
};

// واجهة العقار: بتنحفظ كنص "شمالية، شرقية" (عقار زاوية = أكتر من واجهة)
const FACADES = ['شمالية', 'جنوبية', 'شرقية', 'غربية'];
const parseFacade  = (s) => (s || '').split(/[،,]/).map(x => x.trim()).filter(Boolean);
const toggleFacade = (s, f) => {
  const cur = parseFacade(s);
  const next = cur.includes(f) ? cur.filter(x => x !== f) : [...cur, f];
  return FACADES.filter(x => next.includes(x)).join('، ');
};

const waPhone = (phone = '') => {
  const d = phone.replace(/\D/g, '');
  if (d.startsWith('966')) return d;
  if (d.startsWith('0'))   return '966' + d.slice(1);
  return '966' + d;
};

function MediaBar({ photo, design, video }) {
  const items = [
    { label: 'تصوير', value: photo },
    { label: 'تصميم', value: design },
    { label: 'فيديو',  value: video },
  ];
  return (
    <div className="flex gap-1 mt-2">
      {items.map(item => (
        <div key={item.label} className="flex-1">
          <div className={`h-1 rounded-full ${
            item.value === 'تم'    ? 'bg-green-500' :
            item.value === 'جاري' ? 'bg-amber-500' :
            item.value === 'معلق' ? 'bg-red-500'   :
            item.value === 'ملغي' ? 'bg-gray-600'  : 'bg-gray-700'
          }`} />
          <p className="text-[9px] text-gray-500 mt-0.5 text-center">{item.label}</p>
        </div>
      ))}
    </div>
  );
}


// واتساب مالك العقار مع رسالة جاهزة عن العقار، أو null إذا ما في رقم
const ownerWa = (p) => {
  const phone = p.owner?.whatsapp || p.owner?.phone;
  return phone ? `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(`السلام عليكم، بخصوص العقار: ${p.name} (${p.property_code})`)}` : null;
};
const canSend   = (p) => ['draft', 'returned'].includes(p.workflow_status);
const sendLabel = (p) => (p.workflow_status === 'returned' ? 'إعادة الإرسال للمراجعة' : 'إرسال للمراجعة');
const placeOf   = (p) => [p.neighborhood?.name, p.city?.name].filter(Boolean).join('، ');
const priceOf   = (p) => (Number(p.listed_price) > 0 ? `${Number(p.listed_price).toLocaleString('en-US')} ريال` : null);
const meterOf   = (p) => (Number(p.price_per_meter) > 0 ? `${Number(p.price_per_meter).toLocaleString('en-US')} ريال/م²` : null);
const areaOf    = (p) => { const a = formatArea(p); return a && a !== '0' && a !== '—' ? `${a} م²` : null; };
const Dash      = () => <span className="text-gray-600 text-xs">—</span>;

// صورة العقار بالقائمة — وإذا ما في صورة بيظهر مكانها أيقونة
function Thumb({ p, className }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`relative shrink-0 overflow-hidden rounded-lg border border-gray-700 bg-gray-800 flex items-center justify-center text-gray-500 ${className}`}>
      {p.thumbnail && !broken
        ? <img src={p.thumbnail} alt="" loading="lazy" onError={() => setBroken(true)} className="absolute inset-0 w-full h-full object-cover" />
        : <Building2 size={22} />}
    </span>
  );
}

// كرت العقار على الجوال: المهم ظاهر دايماً، والباقي لما ينفتح (نفس كرت المهتم)
function PropertyMobileCard({ p, seesOwners, canWrite, canStatus, canReview, sending, onOpen, onEdit, onStatus, onSend, onReview }) {
  const [open, setOpen] = useState(false);
  const wa = seesOwners && ownerWa(p);
  const action = 'h-11 flex items-center justify-center gap-1.5 rounded-lg border border-gray-700 text-sm font-semibold text-gray-200 active:bg-gray-800 disabled:opacity-50';
  const row = (label, value) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-xs text-gray-500 shrink-0">{label}</dt>
      <dd className="text-sm text-gray-200 text-left min-w-0 break-words">{value || '—'}</dd>
    </div>
  );
  return (
    <div className="rounded-xl border border-gray-700 bg-gray-900 overflow-hidden">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="w-full p-3 text-start active:bg-gray-800/60">
        <span className="flex items-stretch gap-3">
          <Thumb p={p} className="w-24 min-h-24 self-stretch" />
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2">
              <span className="flex-1 min-w-0 truncate text-base font-bold text-gray-100">{p.name || 'بدون اسم'}</span>
              <ChevronDown size={18} className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
            </span>
            <span className="mt-0.5 block text-lg font-black text-blue-400 tabular-nums">{priceOf(p) || <span className="text-sm font-semibold text-gray-500">السعر غير محدد</span>}</span>
            <span className="block truncate text-xs text-gray-400">{[placeOf(p), areaOf(p)].filter(Boolean).join(' • ') || '—'}</span>
            <span className="mt-2 flex flex-wrap items-center gap-1.5">
              <bdi dir="ltr" className="rounded-md bg-gray-800 border border-gray-700 px-1.5 py-0.5 text-xs font-bold text-gray-100">{p.property_code}</bdi>
              {p.status && <Badge label={p.status} color={STATUS_COLOR[p.status]} />}
              {p.is_hold && <HoldBadge />}
                          {p.is_opportunity && <OpportunityBadge />}
            </span>
          </span>
        </span>
      </button>

      {open && (
        <div className="border-t border-gray-700 px-3 pb-3">
          <dl className="divide-y divide-gray-800">
            {row('حالة العقار', <InlineSelect label="حالة العقار" value={p.status} options={PROPERTY_STATUSES} colors={STATUS_COLOR} disabled={!canStatus} onChange={onStatus} />)}
            {row('نوع العقار', p.property_type?.name)}
            {row('الموقع', placeOf(p))}
            {row('المساحة', areaOf(p))}
            {row('سعر المتر', meterOf(p))}
            {row('الاستخدام', p.usage_type?.name)}
            {p.publish_state && p.publish_state.key !== 'none' && row('النشر', <PublishStateBadge state={p.publish_state} />)}
            {p.is_verified && row('التحقق', <Badge label="محقق" color="green" />)}
            {seesOwners && row('المالك', p.owner?.name && <>{p.owner.name}{p.owner.owner_code && <bdi dir="ltr" className="text-xs text-gray-500"> {p.owner.owner_code}</bdi>}</>)}
            {seesOwners && p.owner?.phone && row('جوال المالك', <PhoneText value={p.owner.phone} />)}
            {seesOwners && p.owner?.whatsapp && p.owner.whatsapp !== p.owner.phone && row('واتساب المالك', <PhoneText value={p.owner.whatsapp} />)}
          </dl>
          {p.workflow_status === 'returned' && p.return_note && (
            <p className="mt-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-gray-200">ملاحظات المدير: {p.return_note}</p>
          )}
          <MediaBar photo={p.photo_status} design={p.design_status} video={p.video_status} />
          <Btn onClick={onOpen} className="w-full h-11 justify-center mt-3">فتح صفحة العقار</Btn>
          {seesOwners && p.owner?.phone && (
            <div className="grid grid-cols-2 gap-2 mt-2">
              <a href={`tel:${p.owner.phone}`} className={action}><Phone size={15} /> اتصال بالمالك</a>
              <a href={wa} target="_blank" rel="noopener noreferrer" className={action}><MessageCircle size={15} /> واتساب المالك</a>
            </div>
          )}
          {canReview && <button type="button" onClick={onReview} className={`w-full mt-2 ${action}`}><CheckCircle size={14} /> مراجعة</button>}
          {canWrite && canSend(p) && <button type="button" disabled={sending} onClick={onSend} className={`w-full mt-2 ${action}`}><Send size={14} /> {sendLabel(p)}</button>}
          {canWrite && <button type="button" onClick={onEdit} className={`w-full mt-2 ${action}`}><Pencil size={14} /> تعديل</button>}
        </div>
      )}
    </div>
  );
}

// زر "إضافة عقار هولد" مخفي بطلب الإدارة. true بترجّعه، وكل شي وراه شغال
const SHOW_HOLD_BUTTON = false;

export default function PropertiesPage() {
  const priceCategories = usePriceCategories();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [filters, setFilters]       = useState({});
  const [showForm, setShowForm]     = useState(false);
  const [showDetail, setShowDetail] = useState(null);
  useOpenParam(setShowDetail);
  const canAuth = useAuthStore(s => s.can);
  const canWrite = canAuth('properties', 'edit');
  const canStatus = canAuth('property_status', 'edit'); // فريق الملاك والأدمن
  const canApprove = canAuth('publishing', 'approve');
  const seesOwners = canAuth('owners', 'view') || canWrite;
  const [editing, setEditing]       = useState(null);
  const [holdMode, setHoldMode]     = useState(false); // إضافة عقار هولد: الكود وتاريخ الإضافة بالإيد
  const [exporting, setExporting]   = useState(false);

  // المسودات المحفوظة بالسيرفر
  const [showDrafts, setShowDrafts] = useState(false);
  const [draftId, setDraftId]       = useState(null);
  const { data: drafts = [] } = useQuery({
    queryKey: ['property-drafts'],
    queryFn: () => propertyDraftsApi.list().then(r => r.data.data),
    enabled: canWrite,
    staleTime: 30_000,
  });
  const clearDraft = () => { setDraftForm(null); setDraftOwner(null); setDraftId(null); };
  const openDraft = (d) => {
    setDraftForm(draftToForm(d));
    setDraftOwner(d.owner);
    setDraftId(d.id);
    setEditing(null);
    setShowDrafts(false);
    setShowForm(true);
  };

  // حفظ مؤقت لفورم الإضافة بين فتحات الـ popup
  const [draftForm, setDraftForm]   = useState(null);
  const [draftOwner, setDraftOwner] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['properties', filters],
    queryFn: () => propertiesApi.list({ ...filters }).then(r => r.data),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const detail = useDetailNav({ pageInfo: data?.data, current: showDetail, setCurrent: setShowDetail, setFilters });
  // الضغط على أي مكان بالسطر بيفتح التفاصيل، إلا الأزرار والروابط والقوائم وتحديد النص للنسخ
  const openFromRow = (e, id) => {
    if (e.target.closest('button, a, select, input, label') || window.getSelection()?.toString()) return;
    detail.open(id);
  };

  // أي تغيير بالفلاتر بيرجّع لأول صفحة
  const setF = (k, v) => setFilters(f => ({ ...f, [k]: v || undefined, page: undefined }));
  const toggleF = (k, v) => setFilters(f => ({ ...f, [k]: String(f[k]) === String(v) ? undefined : v, page: undefined }));
  const hasDate    = !!(filters.date_from || filters.date_to);
  const activeFilters = ['status', 'publish_state', 'property_type_id', 'direction', 'price_range', 'code', 'is_hold'].filter(k => filters[k]).length;
  const hasFilters = activeFilters > 0 || !!filters.advertiser_role || !!filters.created_by;
  const clearFilters = () => setFilters(f => ({ date_from: f.date_from, date_to: f.date_to }));

  const readyMut = useMutation({
    mutationFn: propertiesApi.markReady,
    onSuccess: () => { toast.success('تم إرسال العقار لمراجعة المدير'); qc.invalidateQueries({ queryKey: ['properties'] }); },
  });

  // تغيير الحالة مباشرة من الكرت
  const statusMut = useMutation({
    mutationFn: ({ id, status }) => propertiesApi.changeStatus(id, status),
    onSuccess: () => { toast.success('تم الحفظ'); return qc.invalidateQueries({ queryKey: ['properties'] }); },
  });

  const rows        = data?.data?.data   || [];
  const stats       = data?.stats        || {};
  const byType      = data?.by_type      || [];
  const byDirection = data?.by_direction || [];
  const byPublish   = data?.by_publish   || [];
  const byStatus    = data?.by_status    || [];
  const byPrice     = data?.by_price     || [];
  const byRole      = data?.by_role      || [];
  const byCreator   = (data?.by_creator || []).map(x => ({ ...x, label: x.id === 'none' ? x.label : shortName(x.label) }));

  // لوحة التوزيع: الفلاتر اللي بتتحكم فيها البوكسات
  const BREAKDOWN = [['status', 'الحالة'], ['property_type_id', 'النوع', () => byType], ['price_range', 'فئة السعر', () => byPrice],
    ['advertiser_role', 'صفة المالك', () => byRole], ['created_by', 'أضافه', () => byCreator], ['direction', 'الاتجاه'], ['publish_state', 'النشر', () => byPublish.map(x => ({ ...x, id: x.key }))]];
  const breakdownActive = BREAKDOWN.filter(([k]) => filters[k]).map(([k, group, list]) => ({
    key: k, group, onClear: () => setF(k, ''),
    label: list ? (list().find(x => String(x.id) === String(filters[k]))?.label || filters[k]) : filters[k],
  }));
  const clearBreakdown = () => setFilters(f => ({ ...f, ...Object.fromEntries(BREAKDOWN.map(([k]) => [k, undefined])), page: undefined }));

  // التصدير بياخد نفس الفترة والفلاتر المطبّقة على الصفحة
  const handleExport = async () => {
    setExporting(true);
    try {
      const res     = await propertiesApi.export(filters);
      const records = res.data?.data || [];

      if (!records.length) {
        toast.error('لا توجد بيانات ضمن الفترة المحددة');
        return;
      }

      const rows = records.map(p => ({
        'الكود':          p.property_code,
        'تاريخ النشر التجريبي': publishDate(p.trial_publish_date) || '—',
        'الاسم':          p.name,
        'نوع العقار':      p.property_type?.name || '—',
        ...(seesOwners && { 'المالك': p.owner?.name || '—' }),
        'المدينة':        p.city?.name || '—',
        'الحي':           p.neighborhood?.name || '—',
        'فئة السعر':      p.price_category || '—',
        'فئة المواقع':    p.location_category || '—',
        'الاتجاه':        p.direction || '—',
        'الواجهة':        p.facade || '—',
        'رقم المخطط':     p.plan_number || '—',
        'رقم القطعة':     p.plot_number || '—',
        'نوع التسويق':    p.marketing_agreement || '—',
        'رقم السجل العقاري أو الصك': p.deed_number || '—',
        'رقم عقد الوساطة': p.brokerage_contract_number || '—',
        'انتهاء عقد الوساطة': p.brokerage_contract_expiry?.slice(0, 10) || '—',
        'العمولة ضمن سعر البيع': yesNo(p.commission_included) || '—',
        'رقم الترخيص':    p.license_number || '—',
        'عرض الشارع':     Number(p.street_width) || '—',
        'التقييم العام (من 5)': isEmpty(p.rating_overall) ? '—' : Number(p.rating_overall),
        'الحالة':         p.status,
        'تصنيف النشر':    p.publish_state?.note || p.publish_state?.label || '—',
        'هولد':           p.is_hold ? 'نعم' : 'لا',
        'منشئ العقار':    p.created_by?.full_name || '—',
        'سعر البيع':      p.listed_price,
        'سعر المتر':      Number(p.price_per_meter) || '—',
        'السعر الصافي':   p.net_price,
        'تاريخ تحديث السعر': p.price_update_date?.slice(0, 10) || '—',
        'مبلغ عمولة مكانة': Number(p.commission_amount) || '—',
        [DEAL_LABEL]:     yesNo(p.has_deal_90d) || '—',
        [LICENSES_LABEL]: p.licenses_90d ?? '—',
        'المساحة':        formatArea(p),
        'تاريخ الإضافة':  p.created_at?.slice(0, 10),
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'العقارات');
      const period = hasDate ? `${filters.date_from || 'start'}-${filters.date_to || todayISO()}` : 'all';
      XLSX.writeFile(wb, `properties-${period}.xlsx`);
      toast.success(`تم تصدير ${records.length} عقار`);
    } catch { toast.error('فشل التصدير'); }
    finally { setExporting(false); }
  };

  if (error)     return <ErrorMsg />;

  return (
    <div>
      <PageHeader
        title="إدارة العقارات"
        subtitle="عرض وإدارة جميع العقارات المسجلة"
        actions={canWrite && (
          <div className="flex flex-wrap gap-2">
            {drafts.length > 0 && (
              <Btn variant="outline" onClick={() => setShowDrafts(true)}>
                <FileText size={16}/> المسودات ({drafts.length})
              </Btn>
            )}
            {SHOW_HOLD_BUTTON && <Btn variant="outline" onClick={() => { setEditing(null); setHoldMode(true); setShowForm(true); }}>
              <Plus size={16}/> إضافة عقار هولد
            </Btn>}
            <Btn onClick={() => { setEditing(null); setHoldMode(false); setShowForm(true); }}>
              <Plus size={16}/> إضافة عقار جديد
            </Btn>
          </div>
        )}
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
              {hasDate ? 'الأرقام والقائمة والتصدير حسب الفترة المحددة' : 'بدون فترة = كل العقارات'}
            </p>
          </div>
        </div>

        {/* ② العدادات — كل رقم بالداش بورد بيفلتر القائمة */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5">
            <TrendingUp size={18} className="text-blue-400 shrink-0" />
            <span className="text-sm font-bold text-gray-300">عدد العقارات الجاري تسويقها</span>
            <span className="text-2xl font-black tabular-nums text-blue-400">{stats.marketing ?? '—'}</span>
            <span className="text-xs text-gray-500">من أصل {stats.total ?? '—'} عقار</span>
          </div>
          <BreakdownPanel title="داش بورد العقارات" storageKey="properties-breakdown-open"
            hint="الحالة والنوع وفئة السعر وصفة المالك والموظف — اضغط لعرضها"
            active={breakdownActive} onClearAll={clearBreakdown}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 py-3">
              <CountBars icon={<CheckCircle size={14}/>} title="حالات العقار" items={byStatus}
                isActive={x => String(filters.status) === String(x.id)} onPick={x => toggleF('status', x.id)} />
              <CountBars icon={<Building2 size={14}/>} title="نوع العقارات" items={byType}
                isActive={t => String(filters.property_type_id) === String(t.id)} onPick={t => toggleF('property_type_id', t.id)} />
              <CountBars icon={<TrendingUp size={14}/>} title="فئة السعر" items={byPrice}
                isActive={x => String(filters.price_range) === String(x.id)} onPick={x => toggleF('price_range', x.id)} />
              {byRole.length > 0 && <CountBars icon={<Home size={14}/>} title="حسب صفة المالك" items={byRole}
                isActive={x => String(filters.advertiser_role) === String(x.id)} onPick={x => toggleF('advertiser_role', x.id)} />}
              <CountBars icon={<UserPlus size={14}/>} title="حسب الموظف اللي أضاف" items={byCreator}
                isActive={x => String(filters.created_by) === String(x.id)} onPick={x => toggleF('created_by', x.id)} />
              <CountBars icon={<Compass size={14}/>} title="اتجاهات العقارات" items={byDirection} emptyText="ما في اتجاهات معبّاية"
                isActive={d => filters.direction === d.label} onPick={d => toggleF('direction', d.label)} />
              <CountBars icon={<Send size={14}/>} title="تصنيف النشر" items={byPublish}
                isActive={x => filters.publish_state === x.key} onPick={x => toggleF('publish_state', x.key)} />
            </div>
          </BreakdownPanel>
        </div>

        {/* ③ الفلاتر */}
        <FilterPanel activeCount={activeFilters} onClear={clearFilters}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            <Select label="الحالة" value={filters.status || ''} onChange={e => setF('status', e.target.value)}
              options={PROPERTY_STATUSES.map(v => ({ value: v, label: v }))} />
            <Select label="تصنيف النشر" value={filters.publish_state || ''} onChange={e => setF('publish_state', e.target.value)}
              options={byPublish.map(x => ({ value: x.key, label: x.label }))} />
            <Select label="نوع العقار" value={filters.property_type_id || ''} onChange={e => setF('property_type_id', e.target.value)}
              options={byType.map(t => ({ value: String(t.id), label: t.label }))} />
            <Select label="الاتجاه" value={filters.direction || ''} onChange={e => setF('direction', e.target.value)}
              options={byDirection.map(d => ({ value: d.label, label: d.label }))} />
            <Select label="سعر العقار" value={filters.price_range || ''} onChange={e => setF('price_range', e.target.value)}
              options={priceCategories} />
            <Select label="الهولد" value={filters.is_hold ?? ''} onChange={e => setF('is_hold', e.target.value)}
              options={[{ value: '1', label: 'هولد بس' }, { value: '0', label: 'بدون الهولد' }]} />
            <Input label="بحث بالكود" placeholder="مثال: 7145 أو F1285" value={filters.code || ''}
              onChange={e => setF('code', e.target.value)} />
          </div>
        </FilterPanel>

        {/* الجوال: كروت مختصرة بتفتح بالضغط — الشاشات الأكبر: الجدول */}
        <Card title="قائمة العقارات">
        {isLoading ? <Loading /> : (<>
          <div className="sm:hidden p-2.5 space-y-2.5">
            {rows.map(p => (
              <PropertyMobileCard key={p.id} p={p} seesOwners={seesOwners} canWrite={canWrite} canStatus={canStatus}
                canReview={canApprove && p.publish_state?.key === 'review'} sending={readyMut.isPending && readyMut.variables === p.id}
                onOpen={() => detail.open(p.id)} onEdit={() => { setEditing(p); setShowForm(true); }}
                onStatus={v => statusMut.mutateAsync({ id: p.id, status: v })}
                onSend={() => readyMut.mutate(p.id)} onReview={() => navigate(`/publishing/${p.id}`)} />
            ))}
          </div>
          {rows.length > 0 && <div className="hidden sm:block">
            <Table headers={['العقار', 'الموقع', 'السعر والمساحة', 'الحالة', 'النشر والمحتوى', ...(seesOwners ? ['المالك'] : []), '']}>
              {rows.map(p => (
                <Tr key={p.id} onClick={e => openFromRow(e, p.id)}>
                  <Td>
                    <span className="flex items-center gap-3">
                      <Thumb p={p} className="w-20 h-16" />
                      <span className="min-w-0">
                        <span className="block max-w-[190px] truncate font-bold text-gray-100" title={p.name || undefined}>{p.name}</span>
                        <span className="mt-1 flex items-center gap-1.5">
                          <bdi dir="ltr" className="rounded-md bg-gray-900 border border-gray-700 px-1.5 py-0.5 text-xs font-bold text-gray-100">{p.property_code}</bdi>
                          {p.is_hold && <HoldBadge />}
                          {p.is_opportunity && <OpportunityBadge />}
                          {p.is_verified && <Badge label="محقق" color="green" />}
                        </span>
                        <span className="mt-1 block text-xs text-gray-500">{[p.property_type?.name, p.usage_type?.name].filter(Boolean).join(' · ') || '—'}</span>
                      </span>
                    </span>
                  </Td>
                  <Td className="text-xs whitespace-nowrap">
                    {p.neighborhood?.name || p.city?.name || <Dash />}
                    {p.neighborhood?.name && p.city?.name && <span className="block text-gray-500">{p.city.name}</span>}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <span className="text-base font-black text-blue-400 tabular-nums">{priceOf(p) || <Dash />}</span>
                    <span className="block text-xs text-gray-500">{[areaOf(p), meterOf(p)].filter(Boolean).join(' • ')}</span>
                  </Td>
                  <Td>
                    <InlineSelect label="حالة العقار" value={p.status} options={PROPERTY_STATUSES} colors={STATUS_COLOR} disabled={!canStatus}
                      onChange={v => statusMut.mutateAsync({ id: p.id, status: v })} />
                  </Td>
                  <Td className="max-w-[170px]">
                    {p.publish_state && p.publish_state.key !== 'none' ? <PublishStateBadge state={p.publish_state} /> : null}
                    {p.workflow_status === 'returned' && p.return_note && (
                      <p className="mt-1 text-xs text-amber-400 truncate" title={p.return_note}>ملاحظات المدير: {p.return_note}</p>
                    )}
                    <div className="w-28"><MediaBar photo={p.photo_status} design={p.design_status} video={p.video_status} /></div>
                  </Td>
                  {seesOwners && (
                    <Td className="max-w-[190px]">
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 text-xs">
                          <span className="block truncate text-gray-200" title={p.owner?.name || undefined}>{p.owner?.name || <span className="text-gray-500">بدون اسم</span>}</span>
                          {p.owner?.phone && <PhoneText value={p.owner.phone} className="text-gray-500" />}
                        </span>
                        {ownerWa(p) && (
                          <a href={ownerWa(p)} target="_blank" rel="noopener noreferrer" title="واتساب المالك" aria-label="واتساب المالك"
                            className="shrink-0 rounded-lg bg-green-600 hover:bg-green-500 text-white p-1.5 transition-colors"><MessageCircle size={13} /></a>
                        )}
                      </span>
                    </Td>
                  )}
                  <Td>
                    <div className="flex items-center gap-0.5">
                      {canApprove && p.publish_state?.key === 'review' && (
                        <Btn size="sm" variant="ghost" className="!px-2" title="مراجعة" aria-label="مراجعة" onClick={() => navigate(`/publishing/${p.id}`)}><CheckCircle size={14} /></Btn>
                      )}
                      {canWrite && canSend(p) && (
                        <Btn size="sm" variant="ghost" className="!px-2" title={sendLabel(p)} aria-label={sendLabel(p)} loading={readyMut.isPending && readyMut.variables === p.id}
                          onClick={() => readyMut.mutate(p.id)}><Send size={14} /></Btn>
                      )}
                      {canWrite && <Btn size="sm" variant="ghost" className="!px-2" title="تعديل" aria-label="تعديل" onClick={() => { setEditing(p); setShowForm(true); }}><Pencil size={14} /></Btn>}
                    </div>
                  </Td>
                </Tr>
              ))}
            </Table>
          </div>}
        </>)}

        {!isLoading && rows.length === 0 && (
          <p className="text-center text-sm text-gray-500 py-10">لا توجد عقارات مطابقة</p>
        )}

        {/* الصفحات */}
        {(data?.data?.last_page || 1) > 1 && (
          <div className="flex items-center justify-center gap-3 text-sm p-3 border-t border-gray-700">
            <Btn size="sm" variant="outline" disabled={(data.data.current_page || 1) <= 1}
              onClick={() => setFilters(f => ({ ...f, page: (data.data.current_page || 1) - 1 }))}>
              <ChevronRight size={14}/> السابق
            </Btn>
            <span className="text-gray-400">
              صفحة {data.data.current_page} من {data.data.last_page} · {data.data.total} عقار
            </span>
            <Btn size="sm" variant="outline" disabled={data.data.current_page >= data.data.last_page}
              onClick={() => setFilters(f => ({ ...f, page: data.data.current_page + 1 }))}>
              التالي <ChevronLeft size={14}/>
            </Btn>
          </div>
        )}
        </Card>
      </div>

      <PropertyForm
        open={showForm}
        onClose={() => setShowForm(false)}
        editing={editing}
        holdMode={holdMode}
        draft={editing ? null : draftForm}
        draftOwner={editing ? null : draftOwner}
        onSaveDraft={(f, o) => { setDraftForm(f); setDraftOwner(o); }}
        draftId={editing ? null : draftId}
        onClearDraft={clearDraft}
      />
      <DraftsModal open={showDrafts} onClose={() => setShowDrafts(false)} drafts={drafts} onOpen={openDraft} />
      {showDetail && <PropertyDetail id={showDetail} onClose={detail.close} nav={detail.nav} />}

    </div>
  );
}

// ── Property Form (5 تبويبات) ─────────────────────────────────
const FORM_DEFAULTS = {
  name: '', property_type_id: '', marketing_type_id: '', usage_type_id: '',
  status: 'متاح', listed_price: 0, net_price: 0, total_area_text: '',
  marketing_agreement: '', deed_number: '', brokerage_contract_number: '', brokerage_contract_expiry: '', ad_license_url: '', commission_included: null, commission_amount: '', price_update_date: '', has_deal_90d: null, licenses_90d: null,
  ad_license_expiry: '',
  city_id: '', neighborhood_id: '', location_category: '', price_category: '', plan_number: '', plot_number: '', street_width: '', direction: '', facade: '',
  map_url: '', latitude: '', longitude: '', nearby_places: '',
  owner_id: '', advertiser_role: 'مالك', mortgage_status: 'غير مرهون',
  mortgage_amount: 0, rental_status: 'غير مؤجر', annual_income: 0,
  rooms_count: 0, bathrooms_count: 0, halls_count: 0, floors_count: 0,
  building_age: 0, is_furnished: false, has_pool: false, has_garden: false,
  has_elevator: false, parking: 'غير متوفر',
  description: '', features: '',
  unit_models: [], warranties: '', dimensions: '', units_count: '', street_width_2: '', kitchen_type: '', rental_info: '', contract_duration: '', electricity_meters: '', payment_methods: '', available_documents: '',
  rating_location: '', rating_specs: '', rating_price: '',
  photo_status: 'جديد', design_status: 'جديد',
  video_status: 'جديد',
  is_opportunity: null, sign_suitable: null, sign_status: '', published_site: null, published_aqar: null, published_bayut: null,
  designs_url: '', brochure_url: '', tiktok_url: '',
  photos_url: '', commission_rate: '',
};

const USAGE_OPTIONS = [{value:'1',label:'سكني'},{value:'2',label:'تجاري'},{value:'3',label:'سكني تجاري'},{value:'4',label:'مستودعات'},{value:'5',label:'زراعي'}];

// حقول المباني: ما بتظهر للأرض
const BUILT_FIELDS = ['rooms_count', 'bathrooms_count', 'halls_count', 'floors_count', 'building_age', 'parking', 'is_furnished', 'has_pool', 'has_garden', 'has_elevator', 'rental_status', 'annual_income'];
const withoutBuilt = (f) => ({ ...f, ...Object.fromEntries(BUILT_FIELDS.map(k => [k, FORM_DEFAULTS[k]])) });

const TAB_KEYS = ['basic', 'owner', 'details', 'media', 'marketing', 'finance'];

// ── فحص فورم العقار تاب تاب (نفس قواعد السيرفر) ─────────────────


// خانة رابط بالفورم: الرابط الصحيح بينعرض لينك بينفتح بالضغط، وزر القلم بيرجعه للتعديل
function UrlField({ label, error, value, onChange }) {
  const [editing, setEditing] = useState(false);

  if (editing || error || !isUrl(value)) {
    return (
      <Input dir="ltr" error={error} label={label} placeholder="https://..." autoFocus={editing} value={value || ''} onChange={onChange}
        onFocus={() => setEditing(true)} onBlur={() => setEditing(false)} />
    );
  }
  return (
    <div className="space-y-1">
      <p className="block text-xs font-semibold text-gray-400 uppercase tracking-wide">{label}</p>
      <div className="flex items-center gap-2 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 h-[42px]">
        <button type="button" title="تعديل الرابط" aria-label={`تعديل ${label}`} onClick={() => setEditing(true)}
          className="p-1 text-gray-500 hover:text-gray-200 flex-shrink-0"><Pencil size={13}/></button>
        <a href={value} target="_blank" rel="noopener noreferrer" dir="ltr"
          className="flex-1 min-w-0 flex items-center gap-1.5 text-sm text-blue-400 underline underline-offset-2 hover:text-blue-300">
          <ExternalLink size={13} className="flex-shrink-0" /><span className="truncate">{value}</span>
        </a>
      </div>
    </div>
  );
}
const negative  = (v) => !isEmpty(v) && Number(v) < 0;
const badInt    = (v) => !isEmpty(v) && (!Number.isInteger(Number(v)) || Number(v) < 0);
const tooLong   = (v, n) => String(v ?? '').length > n;
const outOf     = (v, min, max) => !isEmpty(v) && (isNaN(Number(v)) || Number(v) < min || Number(v) > max);

// تقييم العقار من 5 — العام معدّل المعبّى منهم (السيرفر بيحسبه بنفس الطريقة وبيحفظه)
const RATINGS = [['rating_location', 'تقييم الموقع'], ['rating_specs', 'تقييم المواصفات'], ['rating_price', 'تقييم السعر']];
const overallRating = (f) => {
  const filled = RATINGS.map(([k]) => f[k]).filter(v => !isEmpty(v) && !isNaN(Number(v))).map(Number);
  return filled.length ? Math.round(filled.reduce((a, b) => a + b, 0) / filled.length * 10) / 10 : null;
};
// تقييم عام 4.3 وأعلى = فرصة تلقائياً (نفس الرقم بالسيرفر: Property::OPPORTUNITY_RATING)
const OPPORTUNITY_RATING = 4.3;
const autoOpportunity = (f) => (overallRating(f) ?? 0) >= OPPORTUNITY_RATING;
const HoldBadge = () => <Badge color="purple" label="هولد" />;
const OpportunityBadge = () => <Badge color="amber" label={<span className="inline-flex items-center gap-1"><Star size={11} fill="currentColor" /> فرصة</span>} />;
const Rating = ({ value }) => (isEmpty(value)
  ? <span className="text-sm text-gray-500">—</span>
  : <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-300"><Star size={14} fill="currentColor" /> {Number(value)} من 5</span>);

// المميزات: كل ميزة بسطر لحالها. بتنحفظ كقائمة HTML بنفس الحقل، فالعرض والنشر بيضلوا شغالين عليها
const FEATURES_MIN = 3, FEATURES_MAX = 5, PROJECT_FEATURES_MAX = 10; // مشروع كامل (أدوار، فلل، شقق) فمميزاته أكتر
const parseFeatures = (value) => {
  if (!value) return [];
  const doc = new DOMParser().parseFromString(toHtml(value), 'text/html');
  const blocks = [...doc.querySelectorAll('li, p, h2, h3')].filter(el => !el.querySelector('li, p'));
  return (blocks.length ? blocks.map(el => el.textContent) : [doc.body.textContent]).map(t => t.trim()).filter(Boolean);
};
const buildFeatures = (rows) => {
  const items = rows.map(r => r.trim()).filter(Boolean);
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return items.length ? `<ul>${items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
};

function FeatureList({ value, onChange, max = FEATURES_MAX }) {
  const [rows, setRows] = useState(() => {
    const items = parseFeatures(value);
    return [...items, ...Array(Math.max(0, FEATURES_MIN - items.length)).fill('')];
  });
  const update = (next) => { setRows(next); onChange(buildFeatures(next)); };
  return (
    <div className="space-y-2">
      <p className="text-sm font-bold text-gray-200">مميزات العقار <span className="text-xs font-normal text-gray-500">(من {FEATURES_MIN} إلى {max} ميزات)</span></p>
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-6 text-center text-xs font-bold text-gray-500">{i + 1}</span>
          <input value={row} maxLength={150} placeholder="اكتب ميزة وحدة" aria-label={`الميزة ${i + 1}`}
            onChange={e => update(rows.map((r, x) => (x === i ? e.target.value : r)))}
            className="flex-1 min-w-0 h-[42px] bg-gray-800 border border-gray-700 rounded-lg px-3 text-sm text-gray-100 outline-none focus:border-blue-500" />
          <button type="button" title="حذف الميزة" aria-label={`حذف الميزة ${i + 1}`}
            onClick={() => update(rows.length > FEATURES_MIN ? rows.filter((_, x) => x !== i) : rows.map((r, x) => (x === i ? '' : r)))}
            className="p-2 text-gray-500 hover:text-red-400"><X size={15} /></button>
        </div>
      ))}
      {rows.length < max && (
        <Btn size="sm" variant="outline" onClick={() => setRows([...rows, ''])}><Plus size={14} /> إضافة ميزة</Btn>
      )}
    </div>
  );
}

// قسم التسويق
const SIGN_STATUSES  = ['توجد لوحة مكانة', 'توجد لوحة وسيط', 'لا توجد لوحة'];
const PLATFORM_FLAGS = [['published_site', 'النشر على الموقع'], ['published_aqar', 'النشر على منصة عقار'], ['published_bayut', 'النشر على منصة بيوت']];
const CONTENT_LINKS  = [['designs_url', 'رابط محتوى التصاميم'], ['photos_url', 'رابط محتوى التصوير'], ['brochure_url', 'رابط محتوى البروشور']];

// نسبة عمولة مكانة — نفس الشرط بالسيرفر (PropertyController::requireBasicInfo). القيمة المحفوظة بترجع "40.00"
const COMMISSION_RATES = [40, 50, 60, 70, 80, 90, 100];
const commissionOptions = COMMISSION_RATES.map(v => ({ value: String(v), label: `${v}%` }));
const commissionValue = (v) => (Number(v) > 0 ? String(Number(v)) : '');

// كل حقول "معلومات العقار" إجبارية بالإضافة والتعديل، ومعهم السعر الصافي بتاب المالك (نفس القائمة بالسيرفر: PropertyController::BASIC_REQUIRED)
const BASIC_REQUIRED = {
  name: 'اسم العقار', property_type_id: 'نوع العقار', total_area_text: 'المساحة', city_id: 'المدينة', neighborhood_id: 'الحي',
  usage_type_id: 'الاستخدام', marketing_type_id: 'فئة العقارات', price_category: 'فئة السعر',
  location_category: 'فئة المواقع', plot_number: 'رقم القطعة', plan_number: 'رقم المخطط', map_url: 'رابط موقع العقار',
  listed_price: 'سعر البيع',
  trial_publish_date: 'تاريخ النشر التجريبي', status: 'الحالة',
};
const missingBasic = (f) => Object.fromEntries(Object.entries(BASIC_REQUIRED)
  .filter(([k]) => !String(f[k] ?? '').trim() || (['total_area_text', 'listed_price'].includes(k) && Number(f[k]) === 0))
  .map(([k, label]) => [k, `${label}: حقل مطلوب`]));

const localToday = () => new Date().toLocaleDateString('en-CA');
// فورم فاضي: عقار عادي، أو هولد بكود وتاريخ بينكتبوا بالإيد
const blankForm = (hold) => (hold ? { ...FORM_DEFAULTS, is_hold: true, property_code: '', created_date: localToday() } : FORM_DEFAULTS);

const TAB_RULES = {
  basic: (f) => ({
    plan_number:  tooLong(f.plan_number, 50) && 'رقم المخطط طويل (50 حرف كحد أقصى)',
    plot_number:  tooLong(f.plot_number, 50) && 'رقم القطعة طويل (50 حرف كحد أقصى)',
    map_url:      !isEmpty(f.map_url) && !isUrl(f.map_url) && 'الرابط لازم يكون كامل ويبلّش بـ https://',
    listed_price:     negative(f.listed_price) && 'السعر ما بيصير سالب',
    total_area_text:  tooLong(f.total_area_text, 50) && 'المساحة طويلة (50 حرف كحد أقصى)',
    trial_publish_date: !isEmpty(f.trial_publish_date) && !/^\d{4}-\d{2}-\d{2}$/.test(publishISO(f.trial_publish_date)) && 'اختار التاريخ من التقويم',
    property_code: f.is_hold && (isEmpty(f.property_code) || !String(f.property_code).trim() ? 'الكود: حقل مطلوب' : tooLong(f.property_code, 30) && 'الكود طويل (30 حرف كحد أقصى)'),
    created_date:  f.is_hold && (isEmpty(f.created_date) ? 'تاريخ الإضافة: حقل مطلوب' : f.created_date > localToday() && 'تاريخ الإضافة ما بيصير بعد اليوم'),
    ...missingBasic(f),
  }),
  owner: (f) => ({
    net_price:       !Number(f.net_price) ? 'السعر الصافي: حقل مطلوب' : negative(f.net_price) && 'السعر ما بيصير سالب',
    commission_amount: negative(f.commission_amount) && 'المبلغ ما بيصير سالب',
    commission_rate: Number(f.commission_rate) > 0 && !COMMISSION_RATES.includes(Number(f.commission_rate)) && 'اختار النسبة من القائمة',
    deed_number:     tooLong(f.deed_number, 100) && 'رقم الصك طويل (100 حرف كحد أقصى)',
    brokerage_contract_number: tooLong(f.brokerage_contract_number, 100) && 'رقم العقد طويل (100 حرف كحد أقصى)',
    ad_license_url:  !isEmpty(f.ad_license_url) && !isUrl(f.ad_license_url) && 'الرابط لازم يكون كامل ويبلّش بـ https://',
    mortgage_amount: f.mortgage_status === 'مرهون' && negative(f.mortgage_amount) && 'مبلغ الرهن ما بيصير سالب',
  }),
  details: (f) => ({
    annual_income:   negative(f.annual_income) && 'الإيراد ما بيصير سالب',
    street_width: negative(f.street_width) && 'عرض الشارع ما بيصير سالب',
    latitude:     outOf(f.latitude, -90, 90) && 'خط الطول لازم يكون بين -90 و 90',
    longitude:    outOf(f.longitude, -180, 180) && 'خط العرض لازم يكون بين -180 و 180',
    rooms_count:     badInt(f.rooms_count) && 'لازم رقم صحيح (0 أو أكتر)',
    bathrooms_count: badInt(f.bathrooms_count) && 'لازم رقم صحيح (0 أو أكتر)',
    halls_count:     badInt(f.halls_count) && 'لازم رقم صحيح (0 أو أكتر)',
    floors_count:    badInt(f.floors_count) && 'لازم رقم صحيح (0 أو أكتر)',
    units_count:        badInt(f.units_count) && 'لازم رقم صحيح (0 أو أكتر)',
    electricity_meters: badInt(f.electricity_meters) && 'لازم رقم صحيح (0 أو أكتر)',
    unit_models:        (f.unit_models || []).some(m => negative(m.area) || negative(m.price)) && 'المساحة والسعر بالنماذج ما بيصيروا سالب',
    warranties:         tooLong(f.warranties, 3000) && 'الضمانات طويلة',
    dimensions:         tooLong(f.dimensions, 255) && 'الأطوال طويلة (255 حرف كحد أقصى)',
    street_width_2:     negative(f.street_width_2) && 'عرض الشارع ما بيصير سالب',
    building_age:    badInt(f.building_age) && 'لازم رقم صحيح (0 أو أكتر)',
  }),
  media: (f) => Object.fromEntries(RATINGS.map(([k]) => [k, outOf(f[k], 0, 5) && 'التقييم من 0 إلى 5'])),
  marketing: (f) => ({
    ...Object.fromEntries([...CONTENT_LINKS.map(([k]) => k), 'tiktok_url'].map(k =>
      [k, !isEmpty(f[k]) && !isUrl(f[k]) && 'الرابط لازم يكون كامل ويبلّش بـ https://'])),
  }),
};

// أي حقل بأي تاب (لأخطاء السيرفر)
TAB_RULES.finance = () => ({}); // الحجز إله فحصه وحفظه (BookingSection)
const FIELD_TAB = Object.fromEntries(
  Object.entries(TAB_RULES).flatMap(([tab, rule]) => Object.keys(rule({})).map(k => [k, tab]))
);

const tabErrors = (tab, form) =>
  Object.fromEntries(Object.entries(TAB_RULES[tab]?.(form) || {}).filter(([, msg]) => msg));



// نعم / لا / لسا ما تحدد
const yesNo = (v) => (v === null || v === undefined || v === '' ? '' : v ? 'نعم' : 'لا');


// اسم العقار بيتركّب من النوع: "أدوار للبيع"، "فلة للبيع"
const saleName = (type) => (type ? `${type} للبيع` : '');

// المسودة بترجع من السيرفر بدون القيم الفاضية، فبنكمّلها من الفورم الفاضي. المالك المحذوف ما بينربط
const draftToForm = (d) => ({
  ...FORM_DEFAULTS,
  ...Object.fromEntries(Object.entries(d.data).filter(([, v]) => v !== null)),
  owner_id: d.owner?.id || '',
});

function DraftsModal({ open, onClose, drafts, onOpen }) {
  const qc = useQueryClient();
  const deleteMut = useMutation({
    mutationFn: propertyDraftsApi.delete,
    onSuccess: () => { toast.success('تم حذف المسودة'); return qc.invalidateQueries({ queryKey: ['property-drafts'] }); },
  });
  return (
    <Modal open={open} onClose={onClose} title="مسودات العقارات" width="max-w-2xl">
      <div className="space-y-2">
        {!drafts.length && <p className="py-6 text-center text-sm text-gray-500">ما في مسودات محفوظة</p>}
        {drafts.map(d => {
          const missing = Object.keys(missingBasic(draftToForm(d))).map(k => BASIC_REQUIRED[k]);
          return (
            <div key={d.id} className="flex flex-col sm:flex-row sm:items-center gap-3 bg-gray-800 border border-gray-700 rounded-xl p-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-gray-100">
                  {d.data.name || 'عقار بدون اسم'} {d.data.is_hold && <HoldBadge />}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {[d.created_by && shortName(d.created_by), `آخر حفظ ${new Date(d.updated_at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}`].filter(Boolean).join(' · ')}
                </p>
                <p className={`mt-1 text-xs ${missing.length ? 'text-amber-300' : 'text-green-400'}`}>
                  {missing.length ? `ناقص ${missing.length}: ${missing.slice(0, 4).join('، ')}${missing.length > 4 ? '…' : ''}` : 'معلومات العقار مكتملة'}
                </p>
              </div>
              <div className="flex gap-2">
                <Btn size="sm" onClick={() => onOpen(d)} className="flex-1 sm:flex-none justify-center"><Pencil size={13}/> متابعة</Btn>
                <Btn size="sm" variant="outline" title="حذف المسودة" aria-label="حذف المسودة" disabled={deleteMut.isPending}
                  onClick={() => confirm('حذف المسودة نهائياً؟') && deleteMut.mutate(d.id)}><Trash2 size={13}/></Btn>
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

function PropertyForm({ open, onClose, editing, holdMode, draft, draftOwner, draftId, onSaveDraft, onClearDraft }) {
  const canStatus = useAuthStore(s => s.can('property_status', 'edit'));
  const me = useAuthStore(s => s.employee);
  const canAddOwner = useAuthStore(st => st.can('owners', 'add'));
  const qc = useQueryClient();
  const [tab, setTab]               = useState('basic');
  const [loading, setLoading]       = useState(false);
  const [pendingImages, setPendingImages] = useState({}); // { cover: File, poster: File } لعقار جديد — بتنرفع بعد الحفظ
  const [booking, setBooking] = useState(null); // قسم المالية: null = ما في شي مش محفوظ
  const [ownerSearch, setOwnerSearch] = useState('');
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [form, setForm]             = useState(FORM_DEFAULTS);
  const wasOpen = useRef(false);
  const [session, setSession] = useState(0); // كل فتحة للفورم، حتى وصف عقار ما يتزامن مع حقول اللي قبله
  const [savingDraft, setSavingDraft] = useState(false);

  // عند كل فتح للـ modal: نحمّل المسودة أو بيانات التعديل أو نبدأ من جديد
  useEffect(() => {
    if (open && !wasOpen.current) {
      setSession(n => n + 1);
      setTab('basic');
      setTriedSave(false);
      setErrors({});
      setNewOwner(null);
      // فورم إضافة تسكّر ورجع انفتح: الصور المختارة بتضل مع باقي البيانات
      if (editing || !draft || draftId) setPendingImages({});
      setBooking(null);
      if (editing) {
        setForm({ ...editing, total_area_text: areaNumber(editing), created_date: editing.created_at?.slice(0, 10) || '' });
        setSelectedOwner(editing.owner || null);
        setOwnerSearch(editing.owner?.name || '');
      } else if (draft) {
        // فورم تسكّر وانفتح من الزر التاني: البيانات بتضل، وبيتغيّر نوع الكود بس
        setForm({ ...(draftId || !!draft.is_hold === holdMode ? draft : { ...draft, is_hold: holdMode, property_code: '', created_date: localToday() }), total_area_text: areaNumber(draft) });
        setSelectedOwner(draftOwner || null);
        setOwnerSearch(draftOwner?.name || '');
      } else {
        setForm(blankForm(holdMode));
        setSelectedOwner(null);
        setOwnerSearch('');
      }
    }
    wasOpen.current = open;
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => {
    setForm(f => ({ ...f, [k]: v }));
    setErrors(e => (e[k] ? { ...e, [k]: undefined } : e));
  };
  const [errors, setErrors] = useState({});
  const hold = !!form.is_hold;

  // نفس حسبة السيرفر عند الحفظ: سعر البيع ÷ المساحة
  const meterArea  = Number(String(form.total_area_text ?? '').replace(/,/g, ''));
  const meterPrice = Number(form.listed_price) > 0 && meterArea > 0 ? (Math.round((form.listed_price / meterArea) * 100) / 100).toLocaleString('en-US') : '';

  // أي تغيير بالسعر بيحط تاريخ اليوم بـ"تاريخ تحديث السعر"، وبيضل قابل للتعديل
  const setPrice = (k, v) => {
    set(k, v);
    if (Number(v) !== Number(form[k])) set('price_update_date', new Date().toLocaleDateString('en-CA'));
  };

  // لما التقييم يوصل حد الفرصة بيصير "نعم"، ولما ينزل عنه بيرجع بدون اختيار
  const setRating = (k, v) => {
    set(k, v);
    const was = autoOpportunity(form), now = autoOpportunity({ ...form, [k]: v });
    if (was !== now) set('is_opportunity', now ? true : null);
  };

  // بيفحص تاب (أو مجموعة تابات) وبيعرض الأخطاء تحت الحقول. بيرجّع أول تاب فيه غلط (أو null)
  const validateTabs = (tabs) => {
    let firstBad = null, firstMsg = null;
    const next = { ...errors };
    for (const t of tabs) {
      for (const k of Object.keys(TAB_RULES[t]({}))) delete next[k];
      const errs = tabErrors(t, form);
      Object.assign(next, errs);
      if (!firstBad && Object.keys(errs).length) { firstBad = t; firstMsg = Object.values(errs)[0]; }
    }
    setErrors(next);
    if (firstBad) {
      setTab(firstBad);
      toast.error(firstMsg, { id: 'property-form-validation', duration: 4000 });
    }
    return firstBad;
  };

  // التنقل حر بين التابات حتى تنعبّى المسودة من أي مكان. كل الشروط بتنفحص عند الحفظ
  const goToTab = setTab;

  // إغلاق: عقار جديد بيضل محفوظ مؤقتاً بالصفحة، والمسودة بترجع لآخر نسخة محفوظة
  const handleClose = () => {
    if (booking?.dirty && !confirm('بيانات المالية ما انحفظت. تسكّر بدون حفظ؟')) return;
    if (draftId) {
      const changed = JSON.stringify(form) !== JSON.stringify({ ...draft, total_area_text: areaNumber(draft) });
      if (changed && !confirm('في تعديلات ما انحفظت بالمسودة. تسكّر بدون حفظ؟')) return;
      onClearDraft?.();
    } else if (!editing) onSaveDraft?.(form, selectedOwner);
    onClose();
  };

  const saveDraft = async () => {
    if (JSON.stringify(form) === JSON.stringify(blankForm(hold))) { toast.error('عبّي حقل واحد على الأقل'); return; }
    if (Object.values(pendingImages).some(Boolean) && !confirm('الصور اللي اخترتها ما بتنحفظ مع المسودة، ولازم تختارها من جديد عند إضافة العقار. تكمّل؟')) return;
    if (booking?.dirty && !confirm('بيانات المالية ما بتنحفظ مع المسودة. تكمّل؟')) return;
    setSavingDraft(true);
    try {
      await propertyDraftsApi.save(draftId, { ...form, owner_id: selectedOwner?.id || null });
      toast.success('انحفظت المسودة');
      qc.invalidateQueries({ queryKey: ['property-drafts'] });
      onClearDraft?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'تعذّر حفظ المسودة، حاول مرة تانية');
    } finally { setSavingDraft(false); }
  };

  // تحميل المدن
  const directions = useDirections(form.direction);
  const locationCategories = useDirections(form.location_category);
  const priceCategories = usePriceCategories();
  const { data: citiesData } = useQuery({
    queryKey: ['lookup-cities'],
    queryFn: () => lookupApi.cities().then(r => r.data),
    staleTime: Infinity,
  });

  // تحميل الأحياء بناءً على المدينة المختارة
  const { data: neighborhoodsData } = useQuery({
    queryKey: ['lookup-neighborhoods', form.city_id],
    queryFn: () => lookupApi.neighborhoods(form.city_id).then(r => r.data),
    enabled: !!form.city_id,
    staleTime: Infinity,
  });

  // الكود بيعطيه النظام: حسب فئة العقارات، وF لما يكون نوع التسويق "اتفاق مرن"
  // عقار لسا على الكود القديم (RE-) بياخد كود جديد لما تنحط فئته
  // والمضاف من فورم المهتم كوده القديم بيضل زي ما انكتب
  const typedCode = !!editing?.manual_code;
  const savedCode = typedCode || /^F?[1-7]\d{3}$/.test(editing?.property_code || '') ? editing.property_code : '';
  const { data: nextCode } = useQuery({
    queryKey: ['property-next-code', form.marketing_type_id, form.marketing_agreement || ''],
    queryFn: () => propertiesApi.nextCode({ marketing_type_id: form.marketing_type_id, marketing_agreement: form.marketing_agreement || undefined }).then(r => r.data.data.code),
    enabled: open && !hold && !savedCode && !!form.marketing_type_id,
    staleTime: 0,
  });
  const shownCode = hold ? String(form.property_code || '').trim() : typedCode ? savedCode : !savedCode ? ((form.marketing_type_id && nextCode) || '')
    : (form.marketing_agreement || '') === (editing.marketing_agreement || '') ? savedCode
    : savedCode.replace(/^F?\s*([1-7]\d{3})$/i, (_, n) => (form.marketing_agreement === 'اتفاق مرن' ? 'F' : '') + n);

  // البحث عن الملاك
  const { data: ownersData, isFetching: ownersFetching } = useQuery({
    queryKey: ['owners-search', ownerSearch],
    queryFn: () => ownersApi.list({ search: ownerSearch }).then(r => r.data),
    enabled: ownerSearch.length > 1 && !selectedOwner,
  });
  const ownerResults = ownerSearch.length > 1 ? (ownersData?.data?.data || []) : [];

  const handleOwnerSelect = (owner) => {
    setSelectedOwner(owner);
    set('owner_id', owner.id);
    setOwnerSearch(owner.name || owner.owner_code || '');
    setNewOwner(null);
  };

  // إضافة مالك جديد من جوّا الفورم (لما المالك مش موجود بالنظام)
  const [newOwner, setNewOwner] = useState(null);   // { name, phone, type }
  const [savingOwner, setSavingOwner] = useState(false);
  const createOwner = async () => {
    if (!newOwner.phone?.trim() || !newOwner.whatsapp?.trim()) {
      toast.error('رقم الجوال ورقم الواتساب مطلوبين');
      return;
    }
    setSavingOwner(true);
    try {
      const res = await ownersApi.create({ quick: true, name: newOwner.name?.trim() || null, phone: newOwner.phone.trim(), whatsapp: newOwner.whatsapp.trim(), type: newOwner.type || 'مالك' });
      handleOwnerSelect(res.data.data);
      qc.invalidateQueries(['owners']);
      toast.success('تم إضافة المالك واختياره للعقار');
    } catch (err) {
      const errors = err.response?.data?.errors;
      toast.error(errors ? Object.values(errors).flat()[0] : 'تعذّر إضافة المالك');
    } finally { setSavingOwner(false); }
  };
  const [triedSave, setTriedSave] = useState(false);

  // أنواع العقارات من الإعدادات (مش قائمة ثابتة)
  const { data: typesData } = useQuery({
    queryKey: ['lookup-property-types'],
    queryFn: () => lookupApi.propertyTypes().then(r => r.data),
    staleTime: 300_000,
  });
  const propertyTypeOptions = (Array.isArray(typesData?.data) ? typesData.data : Array.isArray(typesData) ? typesData : [])
    .filter(t => t.is_active !== false || String(t.id) === String(form.property_type_id))
    .map(t => ({ value: String(t.id), label: t.name }));

  // قائمة الأسماء من الأنواع، والاسم القديم المكتوب بالإيد بيضل خيار لحد ما ينتغيّر
  const typeName = (id) => propertyTypeOptions.find(o => o.value === String(id))?.label;
  const [oldName, setOldName] = useState('');
  useEffect(() => { if (open) setOldName((editing || draft)?.name || ''); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const saleNames = propertyTypeOptions.map(o => saleName(o.label));
  const nameOptions = [...new Set([oldName, form.name, ...saleNames].filter(Boolean))].map(n => ({ value: n, label: n }));

  // الاسم والنوع بيعبّوا بعض: الفاضي بيتعبّى، والاسم المركّب بيلحق النوع. الاسم القديم ما بينلمس
  const pickName = (name) => {
    set('name', name);
    const type = propertyTypeOptions.find(o => saleName(o.label) === name);
    if (type && !form.property_type_id) set('property_type_id', type.value);
  };
  const pickType = (id) => {
    set('property_type_id', id);
    if (id && (!form.name || form.name === saleName(typeName(form.property_type_id)))) set('name', saleName(typeName(id)));
  };

  // توليد الوصف: الأسطر بتنحسب من الحقول، وأي تغيير فيها بيتبدّل بالوصف المولّد مباشرة
  const typeLabel  = typeName(form.property_type_id);
  const labelOf    = (items, id) => (Array.isArray(items) ? items : []).find(x => String(x.id) === String(id))?.name || '';
  const linesReady = !!typesData && (!form.city_id || (!!citiesData && !!neighborhoodsData)) && (!form.marketing_type_id || !!shownCode || hold);
  const lines = linesReady ? descriptionLines(typeLabel, {
    ...form, features_list: hasUnits(typeLabel) ? parseFeatures(form.features) : [], code: shownCode, city: labelOf(citiesData, form.city_id), neighborhood: labelOf(neighborhoodsData, form.neighborhood_id),
    usage: USAGE_OPTIONS.find(u => u.value === String(form.usage_type_id))?.label,
  }) : null;
  const linesKey = lines ? JSON.stringify(lines) : '';
  const synced   = useRef({ session: 0, lines: null });
  useEffect(() => {
    if (!open) { synced.current = { session: 0, lines: null }; return; }
    if (!lines) return;
    const prev = synced.current.session === session ? synced.current.lines : null;
    synced.current = { session, lines };
    setForm(f => {
      const description = syncCode(prev ? mergeDescription(f.description, prev, lines) : f.description, shownCode);
      return description === f.description ? f : { ...f, description };
    });
  }, [open, session, linesKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const generateDescription = () => {
    if (form.description && !confirm('الوصف الحالي رح يتبدّل بالنص المولّد من الحقول. تكمّل؟')) return;
    set('description', linesToHtml(lines));
  };
  const chips = (key, options) => (
    <div className="flex flex-wrap gap-2">
      {options.map(o => {
        const on = splitList(form[key]).includes(o);
        return (
          <button key={o} type="button" aria-pressed={on} onClick={() => set(key, toggleList(form[key], o, options))}
            className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors
              ${on ? 'bg-blue-600 border-blue-600 text-white' : 'bg-gray-800 border-gray-700 text-gray-300 hover:border-gray-500'}`}>
            {o}
          </button>
        );
      })}
    </div>
  );

  const handleSave = async () => {
    // فحص كل التابات، وبيوقف على أول تاب فيه غلط
    setTriedSave(true);
    if (validateTabs(TAB_KEYS)) return;
    const badBooking = booking?.dirty && bookingError(booking);
    if (badBooking) { setTab('finance'); toast.error(badBooking); return; }
    setLoading(true);
    try {
      let code = '', savedId = editing?.id;
      if (editing) await propertiesApi.update(editing.id, form);
      else {
        // أرض جديدة: أي شي انكتب بحقول المباني قبل ما يتغيّر النوع ما بينحفظ
        const data = isLand(typeLabel) ? withoutBuilt(form) : form;
        const created = (await propertiesApi.create(draftId ? { ...data, draft_id: draftId } : data)).data.data;
        code = created.property_code;
        savedId = created.id;
        for (const [kind, label] of [['verify', VERIFY_LABEL], ...IMAGE_SLOTS]) {
          if (!pendingImages[kind]) continue;
          try { await uploadSlotImage(created.id, kind, pendingImages[kind]); }
          catch (err) { toast.error(`انحفظ العقار بس ما انرفعت ${label}: ${uploadError(err)}`); }
        }
      }
      if (booking?.dirty) {
        try { await saveBooking(savedId, booking); qc.invalidateQueries({ queryKey: ['property-booking', savedId] }); }
        catch { toast.error('انحفظ العقار بس الحجز ما انحفظ. افتح تعديل العقار ← المالية وعبّيه من جديد', { duration: 7000 }); }
      }
      toast.success(editing ? 'تم التحديث' : `تم إضافة العقار — الكود ${code}`);
      qc.invalidateQueries(['properties']);
      qc.invalidateQueries({ queryKey: ['property-drafts'] });
      onClearDraft?.();
      onClose();
    } catch (err) {
      const serverErrors = err.response?.data?.errors;
      if (serverErrors) {
        const mapped = Object.fromEntries(Object.entries(serverErrors).map(([k, v]) => [k, [].concat(v)[0]]));
        setErrors(mapped);
        const firstField = Object.keys(mapped).find(k => FIELD_TAB[k]) || Object.keys(mapped)[0];
        if (FIELD_TAB[firstField]) setTab(FIELD_TAB[firstField]);
        toast.error(mapped[firstField], { id: 'property-form-validation' });
      } else {
        toast.error(err.response?.data?.message || 'تعذّر حفظ العقار، حاول مرة تانية');
      }
    } finally { setLoading(false); }
  };

  const tabIdx = TAB_KEYS.indexOf(tab);
  const tabs = [
    { key: 'basic',    label: 'معلومات العقار' },
    { key: 'owner',    label: 'معلومات المالك' },
    { key: 'details',  label: 'التفاصيل' },
    { key: 'media',    label: 'المميزات' },
    { key: 'marketing', label: 'التسويق' },
    { key: 'finance', label: 'المالية' },
  ];

  const mediaOpts = ['جديد','تم','جاري','معلق','ملغي'].map(v => ({ value: v, label: v }));

  // مؤشر اكتمال التابات — فقط الحقول الإلزامية
  const tabComplete = {
    basic:    !Object.keys(tabErrors('basic', form)).length,
    owner:    !Object.keys(tabErrors('owner', form)).length,
    details:  true,
    media:    true,
    marketing: true,
    finance:  false,
  };

  // قائمة نعم/لا أو تم/لا: بتنحفظ صح/خطأ، وفاضية = ما تحدد
  const boolSelect = (key, label, yes) => (
    <Select label={label} value={yesNo(form[key]) && (form[key] ? yes : 'لا')}
      onChange={e => set(key, e.target.value === '' ? null : e.target.value === yes)}
      options={[yes, 'لا'].map(v => ({ value: v, label: v }))} />
  );

  return (
    <Modal open={open} onClose={handleClose}
      title={editing ? (hold ? 'تعديل عقار هولد' : 'تعديل بيانات العقار') : draftId ? (hold ? 'متابعة مسودة عقار هولد' : 'متابعة مسودة عقار') : hold ? 'إضافة عقار هولد' : 'إضافة عقار جديد'}
      width="max-w-3xl"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 w-full">
          {/* التنقل بين التابات */}
          <div className="flex gap-2">
            {tabIdx > 0 && (
              <Btn variant="outline" className="flex-1 sm:flex-none justify-center" onClick={() => setTab(TAB_KEYS[tabIdx - 1])}>
                <ChevronRight size={14}/> السابق
              </Btn>
            )}
            {tabIdx < TAB_KEYS.length - 1 && (
              <Btn variant="outline" className="flex-1 sm:flex-none justify-center" onClick={() => goToTab(TAB_KEYS[tabIdx + 1])}>
                التالي <ChevronLeft size={14}/>
              </Btn>
            )}
          </div>
          {/* أزرار الحفظ والإلغاء */}
          <div className="flex flex-wrap gap-2">
            {!editing && (
              <Btn variant="outline" onClick={saveDraft} loading={savingDraft} disabled={loading} className="flex-1 sm:flex-none justify-center">
                <FileText size={14}/> حفظ كمسودة
              </Btn>
            )}
            {/* بالإضافة: زر الحفظ بآخر تاب بس. بالتعديل: ظاهر دايماً */}
            {(editing || tabIdx === TAB_KEYS.length - 1) && (
              <Btn onClick={handleSave} loading={loading} disabled={savingDraft} className="flex-1 sm:flex-none justify-center">
                💾 {editing ? 'حفظ التعديلات' : 'إضافة العقار'}
              </Btn>
            )}
            <Btn variant="outline" onClick={handleClose}>إلغاء</Btn>
          </div>
        </div>
      }>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-800 rounded-lg p-1 mb-5 overflow-x-auto">
        {tabs.map(t => (
          <button key={t.key} onClick={() => goToTab(t.key)}
            className={`flex-1 whitespace-nowrap px-2.5 py-2 rounded-md text-xs font-semibold transition-all relative ${
              tab === t.key ? 'bg-gray-700 text-gray-100' : 'text-gray-400 hover:text-gray-200'
            }`}>
            {t.label}
            {/* نقطة خضراء إذا التاب مكتمل، وحمرا إذا ناقص بعد محاولة الحفظ */}
            {Object.keys(TAB_RULES[t.key]({})).some(k => errors[k]) ? (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            ) : tabComplete[t.key] && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-green-400" />
            )}
          </button>
        ))}
      </div>

      {/* Tab: معلومات العقار */}
      {tab === 'basic' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select error={errors.name} label="اسم العقار *" value={form.name || ''} onChange={e => pickName(e.target.value)} options={nameOptions} />
          <Select error={errors.property_type_id} label="نوع العقار *"   value={form.property_type_id ? String(form.property_type_id) : ''} onChange={e => pickType(e.target.value)}
            options={propertyTypeOptions} />
          <MoneyInput error={errors.total_area_text} label="المساحة (م²) *" value={form.total_area_text ?? ''}
            placeholder={editing?.total_area_text && !areaNumber(editing) ? `المحفوظ: ${editing.total_area_text} — اكتب رقم واحد` : 'مثال: 565.56'} onChange={e => set('total_area_text', e.target.value)} />
          <Select error={errors.city_id} label="المدينة *" value={form.city_id}
            onChange={e => { set('city_id', e.target.value); set('neighborhood_id', ''); }}
            options={(citiesData || []).map(c => ({ value: String(c.id), label: c.name }))} />
          <Select error={errors.neighborhood_id} label="الحي *" value={form.neighborhood_id}
            onChange={e => set('neighborhood_id', e.target.value)}
            options={(neighborhoodsData || []).map(n => ({ value: String(n.id), label: n.name }))}
            disabled={!form.city_id} />
          <Select error={errors.usage_type_id} label="الاستخدام *"      value={form.usage_type_id} onChange={e => set('usage_type_id', e.target.value)}
            options={USAGE_OPTIONS} />
          {hold ? (<>
            <Input error={errors.property_code} label="الكود *" value={form.property_code || ''} maxLength={30} placeholder="اكتب كود العقار" dir={form.property_code ? 'ltr' : 'rtl'} autoComplete="off" onChange={e => set('property_code', e.target.value)} />
            <Input error={errors.created_date} label="تاريخ الإضافة *" type="date" max={localToday()} value={form.created_date || ''} onChange={e => set('created_date', e.target.value)} />
          </>) : <Input label={typedCode ? 'الكود' : 'الكود (تلقائي)'} disabled value={shownCode} placeholder="بيطلع لما تختار فئة العقارات" dir={shownCode ? 'ltr' : 'rtl'} />}
          <Select error={errors.marketing_type_id} label="فئة العقارات *"    value={form.marketing_type_id} onChange={e => set('marketing_type_id', e.target.value)}
            options={MARKETING_TYPES} />
          <Select error={errors.price_category} label="فئة السعر *" value={form.price_category || ''} onChange={e => set('price_category', e.target.value)}
            options={priceCategories.map(p => ({ value: p.label, label: p.label }))} />
          <Select error={errors.location_category} label="فئة المواقع *" value={form.location_category || ''} onChange={e => set('location_category', e.target.value)} options={locationCategories} />
          <Input error={errors.plot_number} label="رقم القطعة *" value={form.plot_number || ''} onChange={e => set('plot_number', e.target.value)} dir="ltr" />
          <Input error={errors.plan_number} label="رقم المخطط *" value={form.plan_number || ''} onChange={e => set('plan_number', e.target.value)} dir="ltr" />
          <UrlField error={errors.map_url} label="رابط موقع العقار *" value={form.map_url} onChange={e => set('map_url', e.target.value)} />
          <Input error={errors.trial_publish_date} label="تاريخ النشر التجريبي *" type="date" value={publishISO(form.trial_publish_date)} onChange={e => set('trial_publish_date', e.target.value)} />
          <MoneyInput error={errors.listed_price} label="سعر البيع (ريال) *" value={form.listed_price} onChange={e => setPrice('listed_price', e.target.value)} />
          <Input label="سعر المتر (تلقائي)" disabled value={meterPrice} placeholder="سعر البيع ÷ المساحة" dir={meterPrice ? 'ltr' : 'rtl'} />
          <Select error={errors.status} label={canStatus ? 'الحالة *' : 'الحالة (بيغيرها فريق الملاك)'} disabled={!canStatus} value={canStatus || editing ? form.status : 'متاح'} onChange={e => set('status', e.target.value)}
            options={PROPERTY_STATUSES.map(v => ({ value: v, label: v }))} />
          <Input label="منشئ العقار (تلقائي)" disabled value={shortName(editing ? editing.created_by?.full_name : me?.full_name) || '—'} />
        </div>
      )}

      {/* Tab: المالك */}
      {tab === 'owner' && (
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wide">مالك العقار <span className="normal-case font-normal text-gray-500">(اختياري)</span></label>
              {canAddOwner && !selectedOwner && !newOwner && (
                <button type="button" onClick={() => setNewOwner({ name: ownerSearch, phone: '', whatsapp: '', type: 'مالك' })}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300">
                  <Plus size={13}/> إضافة مالك جديد
                </button>
              )}
            </div>
            {!selectedOwner && (
              <input
                value={ownerSearch}
                onChange={e => { setOwnerSearch(e.target.value); set('owner_id', ''); setSelectedOwner(null); }}
                placeholder="اكتب اسم المالك أو رقمه أو الكود…"
                autoFocus
                className={`w-full bg-gray-800 border rounded-lg px-3 py-2.5 text-sm text-gray-100 outline-none focus:border-blue-500
                  ${errors.owner_id ? 'border-red-500' : 'border-gray-700'}`}
              />
            )}
            {errors.owner_id && <p className="text-xs text-red-400">{errors.owner_id}</p>}
            {!selectedOwner && (
              <p className="text-xs text-gray-500">
                {ownerSearch.length < 2
                  ? 'اكتب حرفين على الأقل، وبعدين اضغط على اسم المالك من القائمة اللي بتطلع.'
                  : ownersFetching ? 'عم يبحث…'
                  : ownerResults.length > 0 ? <span className="text-amber-300">👆 اضغط على اسم المالك من القائمة لتختاره — الكتابة لحالها ما بتكفي.</span>
                  : null}
              </p>
            )}
            {/* ما في نتائج: إضافة مالك جديد من هون */}
            {!selectedOwner && ownerSearch.length >= 2 && !ownersFetching && ownerResults.length === 0 && !newOwner && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-sm text-amber-200">
                ما لقينا مالك بهالاسم.
                <Btn size="sm" onClick={() => setNewOwner({ name: ownerSearch, phone: '', whatsapp: '', type: 'مالك' })}>
                  <Plus size={14}/> إضافة "{ownerSearch}" كمالك جديد
                </Btn>
              </div>
            )}
            {!selectedOwner && newOwner && (
              <div className="p-3 rounded-lg bg-gray-800 border border-blue-500/40 space-y-3">
                <p className="text-sm font-semibold text-gray-100">مالك جديد</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input label="الاسم" value={newOwner.name} onChange={e => setNewOwner(o => ({ ...o, name: e.target.value }))} />
                  <Input label="رقم الجوال *" value={newOwner.phone} onChange={e => setNewOwner(o => ({ ...o, phone: e.target.value.replace(/\s+/g, '') }))} dir="ltr" placeholder="05xxxxxxxx" />
                  <Input dir="ltr" label="رقم الواتساب *" value={newOwner.whatsapp || ''} onChange={e => setNewOwner(o => ({ ...o, whatsapp: e.target.value }))} placeholder="05xxxxxxxx" />
                  <Select label="الصفة" clearable={false} value={newOwner.type} onChange={e => setNewOwner(o => ({ ...o, type: e.target.value }))}
                    options={['مالك','وكيل','وسيط','مكتب','مطور','مشروع'].map(v => ({ value: v, label: v }))} />
                </div>
                <div className="flex gap-2">
                  <Btn size="sm" loading={savingOwner} onClick={createOwner}>حفظ المالك واختياره</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setNewOwner(null)}>إلغاء</Btn>
                </div>
                <p className="text-xs text-gray-500">باقي بيانات المالك بتقدر تكمّلها بعدين من صفحة الملاك.</p>
              </div>
            )}
            {ownerResults.length > 0 && !selectedOwner && (
              <div className="bg-gray-800 border border-gray-700 rounded-lg overflow-hidden mt-1">
                {ownerResults.slice(0, 8).map(owner => (
                  <div key={owner.id} onClick={() => handleOwnerSelect(owner)}
                    className="flex items-center gap-3 px-3 py-2.5 hover:bg-gray-700 cursor-pointer border-b border-gray-700 last:border-0">
                    <Avatar name={owner.name} size="sm" />
                    <div>
                      <p className="text-sm font-semibold text-gray-100">{owner.name || <span className="text-gray-500 font-normal">بدون اسم</span>}</p>
                      <p className="text-xs text-gray-500">{owner.owner_code} · <PhoneText value={owner.phone} /></p>
                    </div>
                    <Badge label={owner.type} color="blue" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedOwner && (
            <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar name={selectedOwner.name} size="md" />
                  <div>
                    <p className="font-bold text-gray-100">{selectedOwner.name || <span className="text-gray-500 font-normal">بدون اسم</span>}</p>
                    <p className="text-xs text-gray-400">{selectedOwner.owner_code} · <PhoneText value={selectedOwner.phone} /></p>
                  </div>
                </div>
                <Btn size="sm" variant="ghost" onClick={() => { setSelectedOwner(null); setOwnerSearch(''); set('owner_id', ''); }}>
                  تغيير
                </Btn>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            <MoneyInput error={errors.net_price} label="السعر الصافي (ريال) *" value={form.net_price} onChange={e => setPrice('net_price', e.target.value)} />
            <Input error={errors.price_update_date} type="date" label="تاريخ تحديث السعر" value={String(form.price_update_date || '').slice(0, 10)} onChange={e => set('price_update_date', e.target.value)} />
            <Select label="الصفة" value={form.advertiser_role || ''} onChange={e => set('advertiser_role', e.target.value)}
              options={['مالك','وكيل','وسيط','مطور'].map(v => ({ value: v, label: v }))} />
            <Select label="نوع التسويق" value={form.marketing_agreement || ''} onChange={e => set('marketing_agreement', e.target.value)}
              options={['عقد وساطة','اتفاق مرن'].map(v => ({ value: v, label: v }))} />
            <Select error={errors.commission_rate} label="نسبة عمولة مكانة (%)" value={commissionValue(form.commission_rate)} onChange={e => set('commission_rate', e.target.value)} options={commissionOptions} />
            <MoneyInput error={errors.commission_amount} label="مبلغ عمولة مكانة (ريال)" value={form.commission_amount ?? ''} onChange={e => set('commission_amount', e.target.value)} />
            <Input error={errors.deed_number} label="رقم السجل العقاري أو الصك" value={form.deed_number || ''} onChange={e => set('deed_number', e.target.value)} dir="ltr" />
            <Input error={errors.brokerage_contract_number} label="رقم عقد الوساطة" value={form.brokerage_contract_number || ''} onChange={e => set('brokerage_contract_number', e.target.value)} dir="ltr" />
            <Input type="date" label="تاريخ انتهاء عقد الوساطة" value={String(form.brokerage_contract_expiry || '').slice(0, 10)} onChange={e => set('brokerage_contract_expiry', e.target.value)} />
            <UrlField error={errors.ad_license_url} label="رابط الترخيص الإعلاني" value={form.ad_license_url} onChange={e => set('ad_license_url', e.target.value)} />
            <Input type="date" label="تاريخ انتهاء الترخيص الإعلاني" value={String(form.ad_license_expiry || '').slice(0, 10)} onChange={e => set('ad_license_expiry', e.target.value)} />
            <Select label="العمولة ضمن سعر البيع" value={yesNo(form.commission_included)}
              onChange={e => set('commission_included', e.target.value === '' ? null : e.target.value === 'نعم')}
              options={['نعم','لا'].map(v => ({ value: v, label: v }))} />
            {boolSelect('sign_suitable', 'هل العقار ملائم لتركيب لوحة', 'نعم')}
            <Select label="اللوحة على العقار" value={form.sign_status || ''} onChange={e => set('sign_status', e.target.value)}
              options={SIGN_STATUSES.map(v => ({ value: v, label: v }))} />
            <Select label="حالة الرهن"   value={form.mortgage_status}   onChange={e => set('mortgage_status', e.target.value)}
              options={['مرهون','غير مرهون'].map(v => ({ value: v, label: v }))} />
            {form.mortgage_status === 'مرهون' && (
              <MoneyInput error={errors.mortgage_amount} label="مبلغ الرهن" value={form.mortgage_amount} onChange={e => set('mortgage_amount', e.target.value)} />
            )}
            {boolSelect('has_deal_90d', DEAL_LABEL, 'نعم')}
            <Select error={errors.licenses_90d} label={LICENSES_LABEL} value={String(form.licenses_90d ?? '')}
              onChange={e => set('licenses_90d', e.target.value === '' ? null : Number(e.target.value))}
              options={['0', '1', '2', '3'].map(v => ({ value: v, label: v }))} />
          </div>
          <PropertyImageSlot propertyId={editing?.id} kind="verify" label={VERIFY_LABEL} hint="للاستخدام الداخلي، ما بتنزل مع صور النشر"
            pending={pendingImages.verify} onPendingChange={file => setPendingImages(p => ({ ...p, verify: file }))} />
        </div>
      )}

      {/* Tab: التفاصيل */}
      {tab === 'details' && (
        <div className="space-y-4">
        {!isLand(typeLabel) && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <Input error={errors.rooms_count} label={isBuilding(typeLabel) ? 'عدد الغرف بكل شقة' : 'عدد الغرف'} value={form.rooms_count}     onChange={e => set('rooms_count',     e.target.value)} type="number" />
            <Input error={errors.bathrooms_count} label={isBuilding(typeLabel) ? 'عدد الحمامات بكل شقة' : 'عدد الحمامات'} value={form.bathrooms_count} onChange={e => set('bathrooms_count', e.target.value)} type="number" />
            <Input error={errors.halls_count} label="عدد الصالات"    value={form.halls_count}     onChange={e => set('halls_count',     e.target.value)} type="number" />
            <Input error={errors.floors_count} label="عدد الأدوار"    value={form.floors_count}    onChange={e => set('floors_count',    e.target.value)} type="number" />
            <Input error={errors.building_age} label="عمر العقار (سنة)" value={form.building_age}  onChange={e => set('building_age',    e.target.value)} type="number" />
            <Select label="موقف سيارات"   value={form.parking}         onChange={e => set('parking', e.target.value)}
              options={['متوفر','غير متوفر'].map(v => ({ value: v, label: v }))} />
            <Select label="مفروش"         value={form.is_furnished ? 'نعم' : 'لا'} onChange={e => set('is_furnished', e.target.value === 'نعم')}
              options={[{value:'نعم',label:'نعم'},{value:'لا',label:'لا'}]} />
            <Select label="مسبح"          value={form.has_pool    ? 'نعم' : 'لا'} onChange={e => set('has_pool',     e.target.value === 'نعم')}
              options={[{value:'نعم',label:'نعم'},{value:'لا',label:'لا'}]} />
            <Select label="حديقة"         value={form.has_garden  ? 'نعم' : 'لا'} onChange={e => set('has_garden',   e.target.value === 'نعم')}
              options={[{value:'نعم',label:'نعم'},{value:'لا',label:'لا'}]} />
            <Select label="مصعد"          value={form.has_elevator? 'نعم' : 'لا'} onChange={e => set('has_elevator', e.target.value === 'نعم')}
              options={[{value:'نعم',label:'نعم'},{value:'لا',label:'لا'}]} />
            <Select label="حالة التأجير" value={form.rental_status}    onChange={e => set('rental_status', e.target.value)}
              options={['مؤجر','غير مؤجر','جزئي'].map(v => ({ value: v, label: v }))} />
            {form.rental_status !== 'غير مؤجر' && (
              <MoneyInput error={errors.annual_income} label="الإيراد السنوي" value={form.annual_income} onChange={e => set('annual_income', e.target.value)} />
            )}
          </div>
        )}
        {/* الموقع: الشارع والاتجاه والإحداثيات */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input error={errors.street_width} label="عرض الشارع (متر)" value={form.street_width || ''} onChange={e => set('street_width', e.target.value)}
            type="number" min="0" step="0.5" placeholder="مثلاً 20" />
          <Select label="الاتجاه" value={form.direction || ''} onChange={e => set('direction', e.target.value)}
            options={directions} />
          <div className="sm:col-span-2 space-y-1">
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wide">
              واجهة العقار <span className="normal-case font-normal text-gray-500">(اختار أكتر من وحدة إذا العقار زاوية)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {FACADES.map(f => {
                const on = parseFacade(form.facade).includes(f);
                return (
                  <button key={f} type="button" onClick={() => set('facade', toggleFacade(form.facade, f))}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors
                      ${on ? 'bg-blue-600 border-blue-600 text-white' : 'bg-gray-800 border-gray-700 text-gray-300 hover:border-gray-500'}`}>
                    {f}
                  </button>
                );
              })}
            </div>
          </div>
          <Input error={errors.latitude} label="خط الطول" value={form.latitude  || ''} onChange={e => set('latitude',  e.target.value)} type="number" />
          <Input error={errors.longitude} label="خط العرض" value={form.longitude || ''} onChange={e => set('longitude', e.target.value)} type="number" />
        </div>
        {isBuilding(typeLabel) && (
          <div className="space-y-4 p-4 rounded-xl border border-gray-700">
            <p className="text-sm font-bold text-gray-200">بيانات العمارة</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input error={errors.units_count} label="عدد الشقق" type="number" min="0" value={Number(form.units_count) > 1 || !editing ? form.units_count ?? '' : ''} onChange={e => set('units_count', e.target.value)} />
              <Select label="المطبخ بكل شقة" value={form.kitchen_type || ''} onChange={e => set('kitchen_type', e.target.value)}
                options={['مستقل', 'مفتوح'].map(v => ({ value: v, label: v }))} />
              <Input error={errors.street_width_2} label="عرض الشارع الثاني (متر)" type="number" min="0" step="0.5" placeholder="إذا على شارعين" value={form.street_width_2 || ''} onChange={e => set('street_width_2', e.target.value)} />
              <Input error={errors.electricity_meters} label="عدد عدادات الكهرباء" type="number" min="0" value={form.electricity_meters ?? ''} onChange={e => set('electricity_meters', e.target.value)} />
              {form.rental_status !== 'غير مؤجر' && <>
                <Input label="تفاصيل التأجير" placeholder="مثلاً: بعقد واحد على شركة" value={form.rental_info || ''} onChange={e => set('rental_info', e.target.value)} />
                <Input label="مدة العقد" placeholder="مثلاً: 3 سنوات" maxLength={255} value={form.contract_duration || ''} onChange={e => set('contract_duration', e.target.value)} />
              </>}
            </div>
            <div className="space-y-1"><p className="text-xs font-semibold text-gray-400">طرق الشراء</p>{chips('payment_methods', PAYMENT_OPTIONS)}</div>
            <div className="space-y-1"><p className="text-xs font-semibold text-gray-400">المستندات المتوفرة</p>{chips('available_documents', DOCUMENT_OPTIONS)}</div>
            <Textarea label="الموقع والخدمات (كل نقطة بسطر)" rows={3} placeholder={'بجانب محطة مترو الدار البيضاء\nمصعد مجهز بكاميرات مراقبة'} value={form.nearby_places || ''} onChange={e => set('nearby_places', e.target.value)} />
          </div>
        )}
        {isLand(typeLabel) && (
          <div className="space-y-4 p-4 rounded-xl border border-gray-700">
            <p className="text-sm font-bold text-gray-200">بيانات الأرض</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input error={errors.dimensions} label="الأطوال (متر)" placeholder="مثلاً: 14.33 * 25" maxLength={255} value={form.dimensions || ''} onChange={e => set('dimensions', e.target.value)} />
              <Input error={errors.street_width_2} label="عرض الشارع الثاني (متر)" type="number" min="0" step="0.5" placeholder="إذا على شارعين" value={form.street_width_2 || ''} onChange={e => set('street_width_2', e.target.value)} />
            </div>
            <div className="space-y-1"><p className="text-xs font-semibold text-gray-400">المستندات المتوفرة</p>{chips('available_documents', LAND_DOCUMENT_OPTIONS)}</div>
            <Textarea label="الموقع والخدمات (كل نقطة بسطر)" rows={3} placeholder={'بالقرب من طريق الأمير فيصل بن بندر\nيقع شمال طريق الملك سلمان'} value={form.nearby_places || ''} onChange={e => set('nearby_places', e.target.value)} />
          </div>
        )}
        {hasUnits(typeLabel) && (
          <div className="space-y-4 p-4 rounded-xl border border-gray-700">
            <UnitModels value={form.unit_models} onChange={v => set('unit_models', v)} error={errors.unit_models} />
            <Textarea label="الموقع والخدمات (كل نقطة بسطر)" rows={3} placeholder={'على بُعد دقيقتين من طريق الملك سلمان\nقريب من مطار الملك خالد الدولي'} value={form.nearby_places || ''} onChange={e => set('nearby_places', e.target.value)} />
            <Textarea error={errors.warranties} label="الضمانات (كل ضمان بسطر)" rows={3} placeholder={'سنة = ضمان شامل\n10 سنوات = أعمال العزل المائي والحراري'} value={form.warranties || ''} onChange={e => set('warranties', e.target.value)} />
            <p className="text-xs text-gray-500">مميزات المشروع بالنص بتنقرأ من قسم المميزات.</p>
          </div>
        )}
        {hasTemplate(typeLabel) && (
          <div className="flex flex-wrap items-center gap-3">
            <Btn type="button" disabled={!lines} onClick={generateDescription}><Sparkles size={15} /> توليد النص</Btn>
            <p className="text-xs text-gray-500">بيتولّد من حقول العقار، وأي حقل بتغيّره بيتغيّر بالوصف لحاله. الحقل الفاضي ما بيظهر.</p>
          </div>
        )}
        <Suspense fallback={<Loading />}>
          <RichTextEditor label="وصف العقار" value={form.description || ''} onChange={v => set('description', v)} minHeight={160} />
        </Suspense>
        </div>
      )}

      {/* Tab: المميزات */}
      {tab === 'media' && (
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-bold text-gray-200">تقييم العقار <span className="text-xs font-normal text-gray-500">(من 0 إلى 5)</span></p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-start">
              {RATINGS.map(([key, label]) => (
                <Input key={key} type="number" min="0" max="5" step="0.5" placeholder="من 5" label={label} error={errors[key]}
                  value={form[key] ?? ''} onChange={e => setRating(key, e.target.value)} />
              ))}
              <div className="space-y-1">
                <p className="block text-xs font-semibold text-gray-400">التقييم العام</p>
                <div className="h-[42px] px-3 rounded-lg border border-amber-500/40 bg-amber-500/10 flex items-center" title="معدّل التقييمات المعبّاية">
                  <Rating value={overallRating(form)} />
                </div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {autoOpportunity(form) ? (
              <div className="space-y-1">
                <p className="block text-xs font-semibold text-gray-400">هل العقار يعتبر فرصة؟</p>
                <div className="h-[42px] px-3 rounded-lg border border-amber-500/40 bg-amber-500/10 flex items-center gap-2 text-sm font-bold text-amber-300">
                  نعم <span className="text-xs font-normal text-gray-500">تلقائي لأن التقييم {OPPORTUNITY_RATING} أو أعلى</span>
                </div>
              </div>
            ) : boolSelect('is_opportunity', 'هل العقار يعتبر فرصة؟', 'نعم')}
          </div>
          <FeatureList max={hasUnits(typeLabel) ? PROJECT_FEATURES_MAX : FEATURES_MAX} value={form.features} onChange={v => set('features', v)} />
        </div>
      )}

      {/* Tab: التسويق */}
      {tab === 'marketing' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="حالة التصوير"  value={form.photo_status}     onChange={e => set('photo_status',     e.target.value)} options={mediaOpts} />
            <Select label="حالة التصميم"  value={form.design_status}    onChange={e => set('design_status',    e.target.value)} options={mediaOpts} />
            <Select label="حالة الفيديو"  value={form.video_status}     onChange={e => set('video_status',     e.target.value)} options={mediaOpts} />
          </div>
          <p className="text-sm font-bold text-gray-200 pt-2">متابعة النشر في المنصات</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {PLATFORM_FLAGS.map(([key, label]) => <div key={key}>{boolSelect(key, label, 'تم')}</div>)}
          </div>
          <p className="text-sm font-bold text-gray-200 pt-2">روابط المحتوى</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CONTENT_LINKS.map(([key, label]) => (
              <UrlField key={key} error={errors[key]} label={label} value={form[key]} onChange={e => set(key, e.target.value)} />
            ))}
          </div>
          <p className="text-sm font-bold text-gray-200 pt-2">للنشر على الموقع</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {IMAGE_SLOTS.map(([kind, label]) => (
              <PropertyImageSlot key={kind} propertyId={editing?.id} kind={kind} label={label}
                pending={pendingImages[kind]} onPendingChange={file => setPendingImages(p => ({ ...p, [kind]: file }))} />
            ))}
          </div>
          <UrlField error={errors.tiktok_url} label="رابط فيديو التيك توك" value={form.tiktok_url} onChange={e => set('tiktok_url', e.target.value)} />
        </div>
      )}

      {/* Tab: المالية */}
      {tab === 'finance' && <BookingTab propertyId={editing?.id} price={form.listed_price} value={booking} onChange={setBooking} />}
    </Modal>
  );
}

// ── Property Detail ───────────────────────────────────────────
const IMAGE_LABEL = { cover: 'الكفر', poster: 'البوستر' };

const SectionTitle = ({ children }) => (
  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 mt-4 first:mt-0">{children}</p>
);


const IMAGE_SLOTS = [['cover', 'صورة الكفر'], ['poster', 'صورة البوستر']];
const DEAL_LABEL     = 'وجود صفقة عقار في بسيطة آخر 90 يوم';
const LICENSES_LABEL = 'عدد التراخيص في العقار آخر 90 يوم';
const VERIFY_LABEL = 'صورة العقار للتحقق';
const IMAGE_MAX_MB = 10;
const uploadSlotImage = (propertyId, kind, file) => {
  const fd = new FormData();
  fd.append('images[]', file);
  fd.append('kind', kind);
  return propertiesApi.uploadImages(propertyId, fd);
};

// صورة وحدة محددة (كفر / بوستر): رفع صورة جديدة بيستبدل القديمة. بعقار جديد بتنختار هلأ وبتنرفع مع الحفظ
function PropertyImageSlot({ propertyId, kind, label, hint, pending, onPendingChange }) {
  const qc = useQueryClient();
  const { data: all = [] } = useQuery({
    queryKey: ['property-images', propertyId],
    queryFn:  () => propertiesApi.show(propertyId).then(r => [...(r.data.data.images || []), r.data.data.verification_image].filter(Boolean)),
    enabled:  !!propertyId,
  });
  const image   = all.find(i => i.kind === kind);
  const refresh = () => qc.invalidateQueries({ queryKey: ['property-images', propertyId] });
  const uploadMut = useMutation({
    mutationFn: (file) => uploadSlotImage(propertyId, kind, file),
    onSuccess: () => { toast.success(`تم رفع ${label}`); refresh(); },
    onError: (err) => toast.error(uploadError(err)),
  });
  const deleteMut = useMutation({ mutationFn: (id) => propertiesApi.deleteImage(propertyId, id), onSuccess: refresh });

  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!pending) { setPreview(null); return; }
    const url = URL.createObjectURL(pending);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pending]);
  const src = propertyId ? image?.url : preview;

  const pick = (file) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast.error('الصورة لازم تكون JPG أو PNG أو WEBP'); return; }
    if (file.size > IMAGE_MAX_MB * 1024 * 1024) { toast.error(`حجم الصورة أكبر من ${IMAGE_MAX_MB}MB`); return; }
    if (propertyId) uploadMut.mutate(file); else onPendingChange(file);
  };
  const remove = () => {
    if (!propertyId) onPendingChange(null);
    else if (confirm('حذف الصورة؟')) deleteMut.mutate(image.id);
  };

  return (
    <div className="p-3 rounded-xl border border-gray-700 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-200">{label}</p>
          <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-600 text-gray-300 hover:border-blue-500 cursor-pointer ${uploadMut.isPending ? 'opacity-50 pointer-events-none' : ''}`}>
            <UploadCloud size={13}/> {uploadMut.isPending ? 'جاري الرفع...' : src ? 'تغيير' : 'رفع صورة'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
              onChange={e => { pick(e.target.files[0]); e.target.value = ''; }} />
          </label>
      </div>
      {!src ? <p className="text-xs text-gray-500">اختيارية — JPG أو PNG أو WEBP لحد {IMAGE_MAX_MB}MB{hint && ` · ${hint}`}</p> : (
          <div className="relative">
            <img src={src} alt={label} loading="lazy" className="w-full h-32 object-cover rounded-lg" />
            <button type="button" title="حذف" onClick={remove}
              className="absolute top-1 left-1 p-1 rounded-md bg-black/60 text-white hover:bg-red-600"><X size={12}/></button>
          </div>
        )}
    </div>
  );
}

const PROJECT_FILE = 'ملف المشروع';

const uploadError = (err) => {
  const errors = err.response?.data?.errors;
  if (errors) return Object.values(errors).flat()[0];
  return err.response?.status === 413 ? 'حجم الملف أكبر من المسموح على السيرفر' : (err.response?.data?.message || 'تعذّر الرفع');
};

// الرابط بيحتاج تسجيل دخول، فبنجيب الملف بالتوكن وبنفتحه بتبويب جديد
const openDocument = async (propertyId, doc) => {
  const tab = window.open('', '_blank');
  try {
    const { data } = await propertiesApi.documentFile(propertyId, doc.id);
    const url = URL.createObjectURL(data);
    if (tab) tab.location = url; else window.location.href = url;
  } catch {
    tab?.close();
    toast.error('تعذّر فتح الملف');
  }
};

function DocIcon({ name }) {
  return /\.pdf$/i.test(name || '')
    ? <FileText size={14} className="text-red-400 flex-shrink-0" />
    : <ImageIcon size={14} className="text-blue-400 flex-shrink-0" />;
}

function PropertyDetail({ id, onClose, nav }) {
  const canAuth = useAuthStore(s => s.can);
  const seesOwners = canAuth('owners', 'view') || canAuth('properties', 'edit');
  const { data, isLoading, isPlaceholderData } = useQuery({
    queryKey: ['property', id],
    queryFn: () => propertiesApi.show(id).then(r => r.data.data),
    placeholderData: keepPreviousData,
  });
  useNavKeys(nav);
  const qc = useQueryClient();
  const deleteMut = useMutation({
    mutationFn: propertiesApi.delete,
    onSuccess: () => { toast.success('تم حذف العقار'); onClose(); qc.invalidateQueries({ queryKey: ['properties'] }); },
  });

  if (isLoading) return <Modal open onClose={onClose} title="تفاصيل العقار" headerExtra={<DetailNav nav={nav} noun="العقار" />}><Loading /></Modal>;
  const p = data;
  if (!p) return null;

  const waMsg     = encodeURIComponent(`السلام عليكم، بخصوص العقار: ${p.name} (${p.property_code})`);
  const ownerWa   = p.owner?.whatsapp || p.owner?.phone;

  return (
    <Modal open onClose={onClose} title="تفاصيل العقار" width="max-w-3xl"
      headerExtra={<DetailNav nav={nav} noun="العقار" />}
      topBar={<NavLoadingBar show={isPlaceholderData || nav?.busy} />}
      footer={
        <div className="flex items-center gap-2">
          {ownerWa && (
            <a
              href={`https://wa.me/${waPhone(ownerWa)}?text=${waMsg}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 bg-green-600 hover:bg-green-500 text-white text-sm font-bold px-4 py-2 rounded-lg transition-colors"
            >
              <MessageCircle size={14}/> واتساب المالك
            </a>
          )}
          <Btn variant="outline" onClick={onClose}>إغلاق</Btn>
          {canAuth('properties', 'edit') && (
            <Btn variant="ghost" className="text-red-400" title="حذف العقار" aria-label="حذف العقار" disabled={isPlaceholderData || deleteMut.isPending}
              onClick={() => confirm(`حذف العقار "${p.name}" (${p.property_code})؟`) && deleteMut.mutate(p.id)}>
              <Trash2 size={16}/>
            </Btn>
          )}
        </div>
      }>
      <div key={p.id} className={navSlideClass(nav, isPlaceholderData)}>

      {/* ─── Header ─── */}
      <div className="bg-gradient-to-l from-blue-600/20 to-purple-600/20 rounded-xl p-4 mb-4">
        <div className="flex items-start justify-between mb-2">
          <div>
            <div className="flex gap-2 mb-1 flex-wrap">
              <Badge label={p.property_type?.name || '—'} color="blue" />
              <Badge label={p.status} color={STATUS_COLOR[p.status]} />
              <PublishStateBadge state={p.publish_state} />
              {p.is_hold && <HoldBadge />}
              {p.is_verified && <Badge label="محقق" color="green" />}
              {p.usage_type?.name && <Badge label={p.usage_type.name} color="gray" />}
            </div>
            <h2 className="text-xl font-black text-gray-100">{p.name}</h2>
            <p className="text-xs text-gray-400 font-mono mt-0.5">{p.property_code}</p>
          </div>
          <div className="text-left">
            <p className="text-2xl font-black text-blue-400">{fmt(p.listed_price)} ريال</p>
            <p className="text-xs text-gray-500">{formatArea(p) || 0} م²{Number(p.price_per_meter) > 0 && ` •${fmt(p.price_per_meter)} ريال/م²`}</p>
          </div>
        </div>
        <MediaBar photo={p.photo_status} design={p.design_status} video={p.video_status} />
      </div>

      {/* نفس أقسام وترتيب فورم إضافة العقار */}
      <PropertyBasicSection p={p} />

      <DetailSection title={seesOwners ? 'معلومات المالك' : 'بيانات التسويق والعقد'} top={
        !seesOwners ? null : !p.owner ? (
        <p className="bg-gray-800 rounded-xl p-3 mb-3 text-sm text-gray-500">لم يُحدَّد مالك لهذا العقار</p>
      ) : (
      <div className="bg-gray-800 rounded-xl p-3 mb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Avatar name={p.owner?.name || ''} size="md" />
            <div>
              <p className="font-bold text-gray-100 text-sm">{p.owner?.name}</p>
              <p className="text-xs text-gray-500 font-mono">{p.owner?.owner_code}</p>
              <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                <Phone size={10}/> <PhoneText value={p.owner?.phone} />
              </p>
              {p.owner?.whatsapp && p.owner.whatsapp !== p.owner.phone && (
                <p className="text-xs text-green-400 flex items-center gap-1">
                  <MessageCircle size={10}/> <PhoneText value={p.owner.whatsapp} />
                </p>
              )}
            </div>
          </div>
          {p.owner?.phone && (
            <a
              href={`https://wa.me/${waPhone(p.owner.phone)}?text=${waMsg}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 bg-green-600 hover:bg-green-500 text-white text-xs font-bold px-2 py-1.5 rounded-lg transition-colors"
            >
              <MessageCircle size={11}/> واتساب
            </a>
          )}
        </div>
      </div>
      )
      }>
        <InfoRow label="السعر الصافي"   value={`${fmt(p.net_price)} ريال`} />
        <InfoRow label="تاريخ تحديث السعر" value={p.price_update_date?.slice(0, 10)} />
        <InfoRow label="الصفة"          value={p.advertiser_role} />
        <InfoRow label="نوع التسويق"    value={p.marketing_agreement} />
        <InfoRow label="نسبة عمولة مكانة" value={p.commission_rate > 0 ? `${Number(p.commission_rate)}%` : null} />
        <InfoRow label="مبلغ عمولة مكانة" value={p.commission_amount > 0 ? `${fmt(p.commission_amount)} ريال` : null} />
        <InfoRow label="رقم السجل العقاري أو الصك" value={p.deed_number} />
        <InfoRow label="رقم عقد الوساطة" value={p.brokerage_contract_number} />
        <InfoRow label="تاريخ انتهاء عقد الوساطة" value={p.brokerage_contract_expiry?.slice(0, 10)} />
        <InfoRow label="رابط الترخيص الإعلاني" value={p.ad_license_url && <LinkValue url={p.ad_license_url} />} />
        <InfoRow label="تاريخ انتهاء الترخيص الإعلاني" value={p.ad_license_expiry?.slice(0, 10)} />
        <InfoRow label="العمولة ضمن سعر البيع" value={yesNo(p.commission_included) || null} />
        <InfoRow label="ملائم لتركيب لوحة" value={yesNo(p.sign_suitable) || null} />
        <InfoRow label="اللوحة على العقار" value={p.sign_status} />
        <InfoRow label="حالة الرهن"     value={p.mortgage_status} />
        {p.mortgage_amount > 0 && <InfoRow label="مبلغ الرهن" value={`${fmt(p.mortgage_amount)} ريال`} />}
        <InfoRow label={DEAL_LABEL}     value={yesNo(p.has_deal_90d) || null} />
        <InfoRow label={LICENSES_LABEL} value={p.licenses_90d} />
      </DetailSection>
      {p.verification_image && (
        <div className="mt-3">
          <p className="text-xs text-gray-500 mb-1.5">{VERIFY_LABEL}</p>
          <a href={p.verification_image.url} target="_blank" rel="noopener noreferrer" className="block w-full sm:w-64">
            <img src={p.verification_image.url} alt={VERIFY_LABEL} loading="lazy" className="w-full h-40 object-cover rounded-lg" />
          </a>
        </div>
      )}

      <PropertyDetailsSection p={p} />

      <DetailSection title="المميزات">
        {RATINGS.map(([key, label]) => <InfoRow key={key} label={label} value={isEmpty(p[key]) ? null : `${Number(p[key])} من 5`} />)}
        <InfoRow label="التقييم العام" value={isEmpty(p.rating_overall) ? null : <Rating value={p.rating_overall} />} />
        <InfoRow label="هل العقار يعتبر فرصة؟" value={p.is_opportunity ? <OpportunityBadge /> : yesNo(p.is_opportunity) || null} />
      </DetailSection>
      {p.features && (
        <div className="mt-3">
          <p className="text-xs text-gray-500 mb-1.5">ميزات العقار</p>
          <RichText html={p.features} className="text-sm text-gray-300 bg-gray-800 rounded-xl p-3" />
        </div>
      )}

      <DetailSection title="التسويق">
        {[['حالة التصوير', p.photo_status], ['حالة التصميم', p.design_status], ['حالة الفيديو', p.video_status]].map(([label, val]) => (
          <InfoRow key={label} label={label} value={<Badge label={val || 'جديد'} color={MEDIA_COLOR[val] || 'blue'} />} />
        ))}
        {PLATFORM_FLAGS.map(([key, label]) => <InfoRow key={key} label={label} value={yesNo(p[key]) ? (p[key] ? 'تم' : 'لا') : null} />)}
        {CONTENT_LINKS.map(([key, label]) => <InfoRow key={key} label={label} value={p[key] && <LinkValue url={p[key]} />} />)}
      </DetailSection>
      {p.images?.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-3">
          {p.images.map(img => (
            <a key={img.id} href={img.url} target="_blank" rel="noopener noreferrer" className="block">
              <img src={img.url} alt="" loading="lazy" className="w-full h-24 object-cover rounded-lg" />
              {IMAGE_LABEL[img.kind] && <p className="text-xs text-gray-500 text-center mt-1">{IMAGE_LABEL[img.kind]}</p>}
            </a>
          ))}
        </div>
      )}

      <div className="mt-3"><InfoRow label="رابط فيديو التيك توك" value={p.tiktok_url && <LinkValue url={p.tiktok_url} />} /></div>

      <BookingDetails propertyId={p.id} />

      {/* بيانات مش موجودة بالفورم */}
      <DetailSection title="معلومات إضافية">
        {p.license_number && <InfoRow label="رقم الترخيص" value={p.license_number} />}
        {p.street && <InfoRow label="الشارع" value={p.street} />}
        {p.nearby_places && !hasTemplate(p.property_type?.name) && <InfoRow label="مواقع قريبة" value={p.nearby_places} />}
        {p.tenants_count > 0 && <InfoRow label="عدد المستأجرين" value={p.tenants_count} />}
        {p.contract_end_date && <InfoRow label="نهاية عقد الإيجار" value={p.contract_end_date} />}
        {p.market_price_3months > 0 && <InfoRow label="سعر السوق (3 أشهر)" value={`${fmt(p.market_price_3months)} ريال`} />}
        {p.discount_amount > 0 && <InfoRow label="الخصم" value={`${fmt(p.discount_amount)} ريال`} />}
        {p.assigned_employee && <InfoRow label="الموظف المسؤول" value={shortName(p.assigned_employee.full_name)} />}
        {p.assigned_employee?.phone && <InfoRow label="جوال الموظف المسؤول" value={<PhoneText value={p.assigned_employee.phone} />} />}
      </DetailSection>

      {/* ─── المستندات ─── */}
      {[
        [PROJECT_FILE, p.documents?.filter(d => d.type === PROJECT_FILE)],
        ['المستندات المرفقة', p.documents?.filter(d => d.type !== PROJECT_FILE)],
      ].map(([title, docs]) => docs?.length > 0 && (
        <div key={title} className="mt-4">
          <SectionTitle>{title} ({docs.length})</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {docs.map(doc => (
              <button key={doc.id} type="button" onClick={() => openDocument(p.id, doc)}
                className="flex items-center gap-2 p-2 text-right bg-gray-800 rounded-lg hover:bg-gray-700 transition-colors">
                <DocIcon name={doc.file_name} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-gray-200 truncate">{doc.type}</p>
                  <p className="text-xs text-gray-500 truncate">{doc.file_name}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
      </div>
    </Modal>
  );
}
