import { usePriceCategories } from '../../lib/usePriceCategories';
import { useDirections } from '../../lib/useDirections';
import { shortName } from '../../lib/shortName';
import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useOpenParam } from '../../lib/useOpenParam';
import { useDetailNav, useNavKeys, navSlideClass } from '../../lib/useDetailNav';
import { DetailNav, NavLoadingBar } from '../../components/ui/DetailNav';
import useAuthStore from '../../store/authStore';
import * as XLSX from 'xlsx';
import { propertiesApi, propertyDraftsApi, ownersApi, lookupApi } from '../../api/services';
import { PageHeader } from '../../components/layout/Layout';
import {
  PhoneText, MoneyInput, formatMoney, formatArea, Btn, Badge, Card, Modal, Input, Select,
  Textarea, Loading, ErrorMsg, InfoRow, Avatar,
  Table, Tr, Td, CountBars, BreakdownPanel, FilterPanel,
  InlineSelect,
} from '../../components/ui';
import { RichText, toHtml } from '../../components/ui/RichText';
// المحرر (TipTap) تقيل — بينحمّل بس لما ينفتح فورم العقار
const RichTextEditor = lazy(() => import('../../components/ui/RichTextEditor'));
import { Plus, Pencil, Trash2, Building2, Eye, CheckCircle, Clock, XCircle, ChevronRight, ChevronLeft, ChevronDown, MessageCircle, Phone, Home, X, Download, Compass, TrendingUp, Send, FileText, Image as ImageIcon, UploadCloud, ExternalLink, Star } from 'lucide-react';

const STATUS_COLOR = { 'متاح': 'green', 'محجوز': 'amber', 'مباع': 'red', 'قيد المراجعة': 'purple' };
const MEDIA_COLOR  = { 'تم': 'green', 'جاري': 'amber', 'معلق': 'red', 'ملغي': 'gray', 'جديد': 'blue' };
const todayISO      = () => new Date().toISOString().slice(0, 10);

// تاريخ النشر عمود نصي: القديم محفوظ 2026/11/25 والتقويم بيحفظ 2026-11-25
const publishISO  = (v) => String(v || '').trim().replace(/\//g, '-');
const publishDate = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(publishISO(v)); return m ? `${m[3]}/${m[2]}/${m[1]}` : v; };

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

const PROPERTY_STATUSES = ['متاح', 'محجوز', 'مباع', 'قيد المراجعة'];

export default function PropertiesPage() {
  const priceCategories = usePriceCategories();
  const qc = useQueryClient();
  const [filters, setFilters]       = useState({});
  const [showForm, setShowForm]     = useState(false);
  const [showDetail, setShowDetail] = useState(null);
  useOpenParam(setShowDetail);
  const canAuth = useAuthStore(s => s.can);
  const canWrite = canAuth('properties', 'edit');
  const seesOwners = canAuth('owners', 'view') || canWrite;
  const [editing, setEditing]       = useState(null);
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

  // أي تغيير بالفلاتر بيرجّع لأول صفحة
  const setF = (k, v) => setFilters(f => ({ ...f, [k]: v || undefined, page: undefined }));
  const toggleF = (k, v) => setFilters(f => ({ ...f, [k]: String(f[k]) === String(v) ? undefined : v, page: undefined }));
  const hasDate    = !!(filters.date_from || filters.date_to);
  const activeFilters = ['status', 'property_type_id', 'direction', 'price_range', 'code'].filter(k => filters[k]).length;
  const hasFilters = activeFilters > 0;
  const clearFilters = () => setFilters(f => ({ date_from: f.date_from, date_to: f.date_to }));

  const readyMut = useMutation({
    mutationFn: propertiesApi.markReady,
    onSuccess: () => { toast.success('تم تحويل العقار لجاهز للنشر'); qc.invalidateQueries({ queryKey: ['properties'] }); },
  });

  // تغيير الحالة مباشرة من الكرت
  const statusMut = useMutation({
    mutationFn: ({ id, status }) => propertiesApi.update(id, { status }),
    onSuccess: () => { toast.success('تم الحفظ'); return qc.invalidateQueries({ queryKey: ['properties'] }); },
  });

  const deleteMut = useMutation({
    mutationFn: propertiesApi.delete,
    onSuccess: () => { toast.success('تم حذف العقار'); qc.invalidateQueries(['properties']); },
  });

  const stats       = data?.stats        || {};
  const byType      = data?.by_type      || [];
  const byDirection = data?.by_direction || [];

  // لوحة التوزيع: الفلاتر اللي بتتحكم فيها البوكسات
  const BREAKDOWN = [['property_type_id', 'النوع', () => byType], ['direction', 'الاتجاه']];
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
        'الكود التجريبي': p.trial_property_code || '—',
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
        'السعر المعروض':  p.listed_price,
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
            <Btn onClick={() => { setEditing(null); setShowForm(true); }}>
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
            hint="نوع العقارات واتجاهاتها — اضغط لعرضها"
            active={breakdownActive} onClearAll={clearBreakdown}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-3">
              <CountBars icon={<Building2 size={14}/>} title="نوع العقارات" items={byType}
                isActive={t => String(filters.property_type_id) === String(t.id)} onPick={t => toggleF('property_type_id', t.id)} />
              <CountBars icon={<Compass size={14}/>} title="اتجاهات العقارات" items={byDirection} emptyText="ما في اتجاهات معبّاية"
                isActive={d => filters.direction === d.label} onPick={d => toggleF('direction', d.label)} />
            </div>
          </BreakdownPanel>
        </div>

        {/* ③ الفلاتر */}
        <FilterPanel activeCount={activeFilters} onClear={clearFilters}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <Select label="الحالة" value={filters.status || ''} onChange={e => setF('status', e.target.value)}
              options={PROPERTY_STATUSES.map(v => ({ value: v, label: v }))} />
            <Select label="نوع العقار" value={filters.property_type_id || ''} onChange={e => setF('property_type_id', e.target.value)}
              options={byType.map(t => ({ value: String(t.id), label: t.label }))} />
            <Select label="الاتجاه" value={filters.direction || ''} onChange={e => setF('direction', e.target.value)}
              options={byDirection.map(d => ({ value: d.label, label: d.label }))} />
            <Select label="سعر العقار" value={filters.price_range || ''} onChange={e => setF('price_range', e.target.value)}
              options={priceCategories} />
            <Input label="بحث بالكود" placeholder="مثال: RE-2026-001" value={filters.code || ''}
              onChange={e => setF('code', e.target.value)} />
          </div>
        </FilterPanel>

        {/* Cards Grid */}
        {isLoading && <Loading />}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data?.data?.data?.map(prop => (
            <div key={prop.id}
              className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden hover:border-gray-600 transition-all">

              {/* Header */}
              <div className="bg-gradient-to-l from-blue-600/20 to-purple-600/20 p-3">
                <MediaBar
                  photo={prop.photo_status}
                  design={prop.design_status}
                  video={prop.video_status}
                />
              </div>

              {/* Content */}
              <div className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      {prop.is_opportunity && <OpportunityBadge />}
                      <Badge label={prop.property_type?.name || '—'} color="blue" />
                      <InlineSelect label="حالة العقار" value={prop.status} options={PROPERTY_STATUSES} colors={STATUS_COLOR} disabled={!canWrite}
                        onChange={v => statusMut.mutateAsync({ id: prop.id, status: v })} />
                      {prop.is_verified && <Badge label="محقق" color="green" />}
                    </div>
                    <h3 className="font-bold text-gray-100 text-sm">{prop.name}</h3>
                    <p className="text-xs text-gray-500 font-mono">{prop.property_code}</p>
                  </div>
                </div>

                <p className="text-xs text-gray-400 mb-2">
                  📍 {prop.neighborhood?.name}{prop.city?.name ? `، ${prop.city.name}` : ''}
                </p>

                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-lg font-black text-blue-400">
                      {Number(prop.listed_price).toLocaleString('en-US')} ريال
                    </p>
                    <p className="text-xs text-gray-500">
                      {formatArea(prop) || 0} م²{Number(prop.price_per_meter) > 0 && ` •${Number(prop.price_per_meter).toLocaleString('en-US')} ريال/م²`}
                    </p>
                  </div>
                </div>

                {/* Owner + WhatsApp */}
                {seesOwners && <div className="border-t border-gray-700 pt-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Avatar name={prop.owner?.name || ''} size="sm" />
                      <div>
                        <p className="text-xs font-semibold text-gray-200">{prop.owner?.name || <span className="text-gray-500 font-normal">بدون اسم</span>}</p>
                        <p className="text-xs text-gray-500 font-mono">{prop.owner?.owner_code}</p>
                      </div>
                    </div>
                    {(prop.owner?.whatsapp || prop.owner?.phone) && (
                      <a
                        href={`https://wa.me/${waPhone(prop.owner.whatsapp || prop.owner.phone)}?text=${encodeURIComponent(`السلام عليكم، بخصوص العقار: ${prop.name} (${prop.property_code})`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 bg-green-600 hover:bg-green-500 text-white text-xs font-bold px-2.5 py-1.5 rounded-lg transition-colors flex-shrink-0"
                      >
                        <MessageCircle size={11}/> واتساب
                      </a>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    {prop.owner?.phone && (
                      <p className="text-xs text-gray-500 font-mono flex items-center gap-1">
                        <Phone size={10}/> <PhoneText value={prop.owner.phone} />
                      </p>
                    )}
                    {prop.owner?.whatsapp && prop.owner.whatsapp !== prop.owner.phone && (
                      <p className="text-xs text-green-400 font-mono flex items-center gap-1">
                        <MessageCircle size={10}/> <PhoneText value={prop.owner.whatsapp} />
                      </p>
                    )}
                  </div>
                </div>}

                {prop.workflow_status === 'returned' && prop.return_note && (
                  <p className="mt-3 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-gray-200">رجع من الناشر: {prop.return_note}</p>
                )}
                {prop.workflow_status === 'ready_for_publish' && <p className="mt-3 text-xs text-blue-400">بانتظار الناشر</p>}

                {/* Usage + Action Buttons */}
                <div className="flex items-center justify-between mt-3">
                  <div className="text-xs text-gray-500">
                    <span>{prop.usage_type?.name || '—'}</span>
                    {prop.marketing_type?.name && <><span className="mx-1">·</span><span>{prop.marketing_type.name}</span></>}
                  </div>
                  <div className="flex gap-1 flex-wrap justify-end">
                    <Btn size="sm" onClick={() => detail.open(prop.id)}>
                      <Eye size={12}/> عرض
                    </Btn>
                    {canWrite && (
                      <>
                        {['draft', 'returned'].includes(prop.workflow_status) && (
                          <Btn size="sm" variant="outline" loading={readyMut.isPending && readyMut.variables === prop.id}
                            onClick={() => readyMut.mutate(prop.id)}>
                            <Send size={12}/> جاهز للنشر
                          </Btn>
                        )}
                        <Btn size="sm" variant="outline" onClick={() => { setEditing(prop); setShowForm(true); }}>
                          <Pencil size={12}/> تعديل
                        </Btn>
                        <Btn size="sm" variant="ghost" className="hover:text-red-400"
                          onClick={() => confirm('حذف العقار؟') && deleteMut.mutate(prop.id)}>
                          <Trash2 size={12}/>
                        </Btn>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {!isLoading && data?.data?.data?.length === 0 && (
          <p className="text-center text-sm text-gray-500 py-10">لا توجد عقارات مطابقة</p>
        )}

        {/* الصفحات */}
        {(data?.data?.last_page || 1) > 1 && (
          <div className="flex items-center justify-center gap-3 text-sm">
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
      </div>

      <PropertyForm
        open={showForm}
        onClose={() => setShowForm(false)}
        editing={editing}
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
  marketing_agreement: '', deed_number: '', brokerage_contract_number: '', brokerage_contract_expiry: '', ad_license_url: '', commission_included: null,
  ad_license_expiry: '',
  city_id: '', neighborhood_id: '', location_category: '', price_category: '', plan_number: '', plot_number: '', street_width: '', direction: '', facade: '',
  map_url: '', latitude: '', longitude: '', nearby_places: '',
  owner_id: '', advertiser_role: 'مالك', mortgage_status: 'غير مرهون',
  mortgage_amount: 0, rental_status: 'غير مؤجر', annual_income: 0,
  rooms_count: 0, bathrooms_count: 0, halls_count: 0, floors_count: 0,
  building_age: 0, is_furnished: false, has_pool: false, has_garden: false,
  has_elevator: false, parking: 'غير متوفر',
  description: '', features: '',
  rating_location: '', rating_specs: '', rating_price: '',
  photo_status: 'جديد', design_status: 'جديد',
  video_status: 'جديد',
  is_opportunity: null, sign_suitable: null, sign_status: '', published_site: null, published_aqar: null, published_bayut: null,
  designs_url: '', brochure_url: '', tiktok_url: '',
  photos_url: '', commission_rate: '',
};

const TAB_KEYS = ['basic', 'owner', 'details', 'media', 'marketing'];

// ── فحص فورم العقار تاب تاب (نفس قواعد السيرفر) ─────────────────
const isEmpty   = (v) => v === '' || v === null || v === undefined;
const isUrl     = (v) => { try { return /^https?:$/.test(new URL(v).protocol); } catch { return false; } };

// رابط للعرض — http/https بس، وأي قيمة تانية بتنعرض نص حتى ما تنفتح كسكربت
function LinkValue({ url }) {
  if (!isUrl(url)) return <span dir="ltr" className="break-all">{url}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" dir="ltr"
      className="inline-flex items-center gap-1 text-blue-400 underline underline-offset-2 hover:text-blue-300 break-all">
      <ExternalLink size={12} className="flex-shrink-0" /> {new URL(url).hostname.replace(/^www\./, '')}
    </a>
  );
}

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
const OpportunityBadge = () => <Badge color="amber" label={<span className="inline-flex items-center gap-1"><Star size={11} fill="currentColor" /> فرصة</span>} />;
const Rating = ({ value }) => (isEmpty(value)
  ? <span className="text-sm text-gray-500">—</span>
  : <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-300"><Star size={14} fill="currentColor" /> {Number(value)} من 5</span>);

// المميزات: كل ميزة بسطر لحالها. بتنحفظ كقائمة HTML بنفس الحقل، فالعرض والنشر بيضلوا شغالين عليها
const FEATURES_MIN = 3, FEATURES_MAX = 5;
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

function FeatureList({ value, onChange }) {
  const [rows, setRows] = useState(() => {
    const items = parseFeatures(value);
    return [...items, ...Array(Math.max(0, FEATURES_MIN - items.length)).fill('')];
  });
  const update = (next) => { setRows(next); onChange(buildFeatures(next)); };
  return (
    <div className="space-y-2">
      <p className="text-sm font-bold text-gray-200">مميزات العقار <span className="text-xs font-normal text-gray-500">(من {FEATURES_MIN} إلى {FEATURES_MAX} ميزات)</span></p>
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
      {rows.length < FEATURES_MAX && (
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

// كل حقول "معلومات العقار" إجبارية بالإضافة والتعديل (نفس القائمة بالسيرفر: PropertyController::BASIC_REQUIRED)
const BASIC_REQUIRED = {
  name: 'اسم العقار', property_type_id: 'نوع العقار', total_area_text: 'المساحة', city_id: 'المدينة', neighborhood_id: 'الحي',
  usage_type_id: 'الاستخدام', trial_property_code: 'الكود', marketing_type_id: 'فئة العقارات', price_category: 'فئة السعر',
  location_category: 'فئة المواقع', plot_number: 'رقم القطعة', plan_number: 'رقم المخطط', map_url: 'رابط موقع العقار',
  net_price: 'السعر الصافي', listed_price: 'السعر المعروض',
  trial_publish_date: 'تاريخ النشر التجريبي', status: 'الحالة',
};
const missingBasic = (f) => Object.fromEntries(Object.entries(BASIC_REQUIRED)
  .filter(([k]) => !String(f[k] ?? '').trim() || (['total_area_text', 'net_price', 'listed_price'].includes(k) && Number(f[k]) === 0))
  .map(([k, label]) => [k, `${label}: حقل مطلوب`]));

const TAB_RULES = {
  basic: (f) => ({
    plan_number:  tooLong(f.plan_number, 50) && 'رقم المخطط طويل (50 حرف كحد أقصى)',
    plot_number:  tooLong(f.plot_number, 50) && 'رقم القطعة طويل (50 حرف كحد أقصى)',
    map_url:      !isEmpty(f.map_url) && !isUrl(f.map_url) && 'الرابط لازم يكون كامل ويبلّش بـ https://',
    listed_price:     negative(f.listed_price) && 'السعر ما بيصير سالب',
    net_price:        negative(f.net_price) && 'السعر ما بيصير سالب',
    total_area_text:  tooLong(f.total_area_text, 50) && 'المساحة طويلة (50 حرف كحد أقصى)',
    trial_publish_date: !isEmpty(f.trial_publish_date) && !/^\d{4}-\d{2}-\d{2}$/.test(publishISO(f.trial_publish_date)) && 'اختار التاريخ من التقويم',
    trial_property_code: tooLong(f.trial_property_code, 50) && 'الكود طويل (50 حرف كحد أقصى)',
    ...missingBasic(f),
  }),
  owner: (f) => ({
    commission_rate: Number(f.commission_rate) > 0 && !COMMISSION_RATES.includes(Number(f.commission_rate)) && 'اختار النسبة من القائمة',
    deed_number:     tooLong(f.deed_number, 100) && 'رقم الصك طويل (100 حرف كحد أقصى)',
    brokerage_contract_number: tooLong(f.brokerage_contract_number, 100) && 'رقم العقد طويل (100 حرف كحد أقصى)',
    ad_license_url:  !isEmpty(f.ad_license_url) && !isUrl(f.ad_license_url) && 'الرابط لازم يكون كامل ويبلّش بـ https://',
    mortgage_amount: f.mortgage_status === 'مرهون' && negative(f.mortgage_amount) && 'مبلغ الرهن ما بيصير سالب',
    annual_income:   negative(f.annual_income) && 'الإيراد ما بيصير سالب',
  }),
  details: (f) => ({
    street_width: negative(f.street_width) && 'عرض الشارع ما بيصير سالب',
    latitude:     outOf(f.latitude, -90, 90) && 'خط الطول لازم يكون بين -90 و 90',
    longitude:    outOf(f.longitude, -180, 180) && 'خط العرض لازم يكون بين -180 و 180',
    rooms_count:     badInt(f.rooms_count) && 'لازم رقم صحيح (0 أو أكتر)',
    bathrooms_count: badInt(f.bathrooms_count) && 'لازم رقم صحيح (0 أو أكتر)',
    halls_count:     badInt(f.halls_count) && 'لازم رقم صحيح (0 أو أكتر)',
    floors_count:    badInt(f.floors_count) && 'لازم رقم صحيح (0 أو أكتر)',
    building_age:    badInt(f.building_age) && 'لازم رقم صحيح (0 أو أكتر)',
  }),
  media: (f) => Object.fromEntries(RATINGS.map(([k]) => [k, outOf(f[k], 0, 5) && 'التقييم من 0 إلى 5'])),
  marketing: (f) => ({
    ...Object.fromEntries([...CONTENT_LINKS.map(([k]) => k), 'tiktok_url'].map(k =>
      [k, !isEmpty(f[k]) && !isUrl(f[k]) && 'الرابط لازم يكون كامل ويبلّش بـ https://'])),
  }),
};

// أي حقل بأي تاب (لأخطاء السيرفر)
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
                  {d.data.name || 'عقار بدون اسم'}
                  {d.data.trial_property_code && <span dir="ltr" className="mr-2 text-xs font-normal text-gray-400">{d.data.trial_property_code}</span>}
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

function PropertyForm({ open, onClose, editing, draft, draftOwner, draftId, onSaveDraft, onClearDraft }) {
  const canAddOwner = useAuthStore(st => st.can('owners', 'add'));
  const qc = useQueryClient();
  const [tab, setTab]               = useState('basic');
  const [loading, setLoading]       = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]); // ملفات مشروع عقار جديد — بتنرفع بعد الحفظ
  const [pendingImages, setPendingImages] = useState({}); // { cover: File, poster: File } لعقار جديد — بتنرفع بعد الحفظ
  const [ownerSearch, setOwnerSearch] = useState('');
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [form, setForm]             = useState(FORM_DEFAULTS);
  const wasOpen = useRef(false);
  const [savingDraft, setSavingDraft] = useState(false);

  // عند كل فتح للـ modal: نحمّل المسودة أو بيانات التعديل أو نبدأ من جديد
  useEffect(() => {
    if (open && !wasOpen.current) {
      setTab('basic');
      setTriedSave(false);
      setErrors({});
      setNewOwner(null);
      // فورم إضافة تسكّر ورجع انفتح: الملفات المختارة بتضل مع باقي البيانات
      if (editing || !draft || draftId) { setPendingFiles([]); setPendingImages({}); }
      if (editing) {
        setForm({ ...editing, total_area_text: areaNumber(editing) });
        setSelectedOwner(editing.owner || null);
        setOwnerSearch(editing.owner?.name || '');
      } else if (draft) {
        setForm({ ...draft, total_area_text: areaNumber(draft) });
        setSelectedOwner(draftOwner || null);
        setOwnerSearch(draftOwner?.name || '');
      } else {
        setForm(FORM_DEFAULTS);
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
    if (draftId) {
      const changed = JSON.stringify(form) !== JSON.stringify({ ...draft, total_area_text: areaNumber(draft) });
      if (changed && !confirm('في تعديلات ما انحفظت بالمسودة. تسكّر بدون حفظ؟')) return;
      onClearDraft?.();
    } else if (!editing) onSaveDraft?.(form, selectedOwner);
    onClose();
  };

  const saveDraft = async () => {
    if (JSON.stringify(form) === JSON.stringify(FORM_DEFAULTS)) { toast.error('عبّي حقل واحد على الأقل'); return; }
    if ((pendingFiles.length || Object.values(pendingImages).some(Boolean)) && !confirm('الملفات والصور اللي اخترتها ما بتنحفظ مع المسودة، ولازم تختارها من جديد عند إضافة العقار. تكمّل؟')) return;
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
      const res = await ownersApi.create({ name: newOwner.name?.trim() || null, phone: newOwner.phone.trim(), whatsapp: newOwner.whatsapp.trim(), type: newOwner.type || 'مالك' });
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

  const handleSave = async () => {
    // فحص كل التابات، وبيوقف على أول تاب فيه غلط
    setTriedSave(true);
    if (validateTabs(TAB_KEYS)) return;
    setLoading(true);
    try {
      if (editing) await propertiesApi.update(editing.id, form);
      else {
        const created = (await propertiesApi.create(draftId ? { ...form, draft_id: draftId } : form)).data.data;
        for (const file of pendingFiles) {
          try { await uploadProjectFile(created.id, file); }
          catch (err) { toast.error(`انحفظ العقار بس ما انرفع ${file.name}: ${uploadError(err)}`); }
        }
        for (const [kind, label] of IMAGE_SLOTS) {
          if (!pendingImages[kind]) continue;
          try { await uploadSlotImage(created.id, kind, pendingImages[kind]); }
          catch (err) { toast.error(`انحفظ العقار بس ما انرفعت ${label}: ${uploadError(err)}`); }
        }
      }
      toast.success(editing ? 'تم التحديث' : 'تم إضافة العقار');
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
  ];

  const mediaOpts = ['جديد','تم','جاري','معلق','ملغي'].map(v => ({ value: v, label: v }));

  // مؤشر اكتمال التابات — فقط الحقول الإلزامية
  const tabComplete = {
    basic:    !Object.keys(tabErrors('basic', form)).length,
    owner:    true,
    details:  true,
    media:    true,
    marketing: true,
  };

  // قائمة نعم/لا أو تم/لا: بتنحفظ صح/خطأ، وفاضية = ما تحدد
  const boolSelect = (key, label, yes) => (
    <Select label={label} value={yesNo(form[key]) && (form[key] ? yes : 'لا')}
      onChange={e => set(key, e.target.value === '' ? null : e.target.value === yes)}
      options={[yes, 'لا'].map(v => ({ value: v, label: v }))} />
  );

  return (
    <Modal open={open} onClose={handleClose}
      title={editing ? 'تعديل بيانات العقار' : draftId ? 'متابعة مسودة عقار' : 'إضافة عقار جديد'}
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
            options={[{value:'1',label:'سكني'},{value:'2',label:'تجاري'},{value:'3',label:'سكني تجاري'},{value:'4',label:'مستودعات'},{value:'5',label:'زراعي'}]} />
          <Input error={errors.trial_property_code} label="الكود *" value={form.trial_property_code || ''} onChange={e => set('trial_property_code', e.target.value)} dir="ltr" />
          <Select error={errors.marketing_type_id} label="فئة العقارات *"    value={form.marketing_type_id} onChange={e => set('marketing_type_id', e.target.value)}
            options={[{value:'1',label:'ملاك أفراد'},{value:'2',label:'مزادات'},{value:'3',label:'مشاريع على الخارطة'},{value:'4',label:'مشاريع جاهزة'}]} />
          <Select error={errors.price_category} label="فئة السعر *" value={form.price_category || ''} onChange={e => set('price_category', e.target.value)}
            options={priceCategories.map(p => ({ value: p.label, label: p.label }))} />
          <Select error={errors.location_category} label="فئة المواقع *" value={form.location_category || ''} onChange={e => set('location_category', e.target.value)} options={locationCategories} />
          <Input error={errors.plot_number} label="رقم القطعة *" value={form.plot_number || ''} onChange={e => set('plot_number', e.target.value)} dir="ltr" />
          <Input error={errors.plan_number} label="رقم المخطط *" value={form.plan_number || ''} onChange={e => set('plan_number', e.target.value)} dir="ltr" />
          <UrlField error={errors.map_url} label="رابط موقع العقار *" value={form.map_url} onChange={e => set('map_url', e.target.value)} />
          <MoneyInput error={errors.net_price} label="السعر الصافي (ريال) *"  value={form.net_price}    onChange={e => set('net_price', e.target.value)} />
          <MoneyInput error={errors.listed_price} label="السعر المعروض (ريال) *" value={form.listed_price} onChange={e => set('listed_price', e.target.value)} />
          <Input error={errors.trial_publish_date} label="تاريخ النشر التجريبي *" type="date" value={publishISO(form.trial_publish_date)} onChange={e => set('trial_publish_date', e.target.value)} />
          <Select error={errors.status} label="الحالة *"         value={form.status} onChange={e => set('status', e.target.value)}
            options={['متاح','محجوز','مباع','قيد المراجعة'].map(v => ({ value: v, label: v }))} />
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
            <Select label="الصفة" value={form.advertiser_role || ''} onChange={e => set('advertiser_role', e.target.value)}
              options={['مالك','وكيل','وسيط','مطور'].map(v => ({ value: v, label: v }))} />
            <Select label="نوع التسويق" value={form.marketing_agreement || ''} onChange={e => set('marketing_agreement', e.target.value)}
              options={['عقد وساطة','اتفاق مرن'].map(v => ({ value: v, label: v }))} />
            <Select error={errors.commission_rate} label="نسبة عمولة مكانة (%)" value={commissionValue(form.commission_rate)} onChange={e => set('commission_rate', e.target.value)} options={commissionOptions} />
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
            <Select label="حالة التأجير" value={form.rental_status}    onChange={e => set('rental_status', e.target.value)}
              options={['مؤجر','غير مؤجر','جزئي'].map(v => ({ value: v, label: v }))} />
            {form.rental_status !== 'غير مؤجر' && (
              <MoneyInput error={errors.annual_income} label="الإيراد السنوي" value={form.annual_income} onChange={e => set('annual_income', e.target.value)} />
            )}
          </div>
        </div>
      )}

      {/* Tab: التفاصيل */}
      {tab === 'details' && (
        <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <Input error={errors.rooms_count} label="عدد الغرف"      value={form.rooms_count}     onChange={e => set('rooms_count',     e.target.value)} type="number" />
          <Input error={errors.bathrooms_count} label="عدد الحمامات"   value={form.bathrooms_count} onChange={e => set('bathrooms_count', e.target.value)} type="number" />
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
        </div>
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
          <div className="sm:col-span-2">
            <Textarea label="المواقع القريبة" value={form.nearby_places || ''} onChange={e => set('nearby_places', e.target.value)} placeholder="مدارس، مساجد، أسواق..." />
          </div>
        </div>
        <ProjectFiles propertyId={editing?.id} pending={pendingFiles} onPendingChange={setPendingFiles} />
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
          <FeatureList value={form.features} onChange={v => set('features', v)} />
          <Suspense fallback={<Loading />}>
            <RichTextEditor label="وصف العقار"    value={form.description || ''} onChange={v => set('description', v)} minHeight={160} />
          </Suspense>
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
    </Modal>
  );
}

// ── Property Detail ───────────────────────────────────────────
const SectionTitle = ({ children }) => (
  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 mt-4 first:mt-0">{children}</p>
);

const yn = (v) => v ? 'نعم' : 'لا';
const fmt = (n) => n ? Number(n).toLocaleString('en-US') : '—';

const IMAGE_SLOTS = [['cover', 'صورة الكفر'], ['poster', 'صورة البوستر']];
const IMAGE_MAX_MB = 10;
const uploadSlotImage = (propertyId, kind, file) => {
  const fd = new FormData();
  fd.append('images[]', file);
  fd.append('kind', kind);
  return propertiesApi.uploadImages(propertyId, fd);
};

// صورة وحدة محددة (كفر / بوستر): رفع صورة جديدة بيستبدل القديمة. بعقار جديد بتنختار هلأ وبتنرفع مع الحفظ
function PropertyImageSlot({ propertyId, kind, label, pending, onPendingChange }) {
  const qc = useQueryClient();
  const { data: all = [] } = useQuery({
    queryKey: ['property-images', propertyId],
    queryFn:  () => propertiesApi.show(propertyId).then(r => r.data.data.images || []),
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
      {!src ? <p className="text-xs text-gray-500">اختيارية — JPG أو PNG أو WEBP لحد {IMAGE_MAX_MB}MB</p> : (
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
const PROJECT_FILE_EXT = /\.(pdf|jpe?g|png|webp)$/i;
const PROJECT_FILE_MAX_MB = 20;

const uploadProjectFile = (propertyId, file) => {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('type', PROJECT_FILE);
  return propertiesApi.uploadDocument(propertyId, fd);
};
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

// ملف المشروع: سحب وإفلات، PDF وصور بس
function ProjectFiles({ propertyId, pending, onPendingChange }) {
  const qc = useQueryClient();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(0);

  const { data: files = [] } = useQuery({
    queryKey: ['property-project-files', propertyId],
    queryFn:  () => propertiesApi.show(propertyId).then(r => (r.data.data.documents || []).filter(d => d.type === PROJECT_FILE)),
    enabled:  !!propertyId,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['property-project-files', propertyId] });
    qc.invalidateQueries({ queryKey: ['property', propertyId] });
  };
  const deleteMut = useMutation({
    mutationFn: (docId) => propertiesApi.deleteDocument(propertyId, docId),
    onSuccess: refresh,
  });

  // إفلات ملف برّا المربع كان بيفتحه المتصفح وبيضيّع الفورم
  useEffect(() => {
    const block = (e) => e.preventDefault();
    window.addEventListener('dragover', block);
    window.addEventListener('drop', block);
    return () => {
      window.removeEventListener('dragover', block);
      window.removeEventListener('drop', block);
    };
  }, []);

  const addFiles = async (list) => {
    const accepted = [];
    for (const file of list) {
      if (!PROJECT_FILE_EXT.test(file.name)) toast.error(`${file.name}: مسموح PDF وصور (JPG, PNG, WEBP) بس`);
      else if (file.size > PROJECT_FILE_MAX_MB * 1024 * 1024) toast.error(`${file.name}: الحد الأقصى ${PROJECT_FILE_MAX_MB}MB`);
      else accepted.push(file);
    }
    if (!accepted.length) return;
    if (!propertyId) { onPendingChange([...pending, ...accepted]); return; }

    setUploading(accepted.length);
    for (const file of accepted) {
      try { await uploadProjectFile(propertyId, file); }
      catch (err) { toast.error(`${file.name}: ${uploadError(err)}`); }
      setUploading(n => n - 1);
    }
    refresh();
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    addFiles([...e.dataTransfer.files]);
  };

  return (
    <div className="space-y-2">
      <p className="block text-xs font-semibold text-gray-400 uppercase tracking-wide">{PROJECT_FILE}</p>
      <label
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center gap-1 p-5 rounded-xl border-2 border-dashed text-center cursor-pointer transition-colors focus-within:border-blue-500 ${
          dragging ? 'border-blue-500 bg-blue-500/10' : 'border-gray-700 hover:border-gray-600'
        } ${uploading ? 'opacity-60 pointer-events-none' : ''}`}>
        <UploadCloud size={22} className={dragging ? 'text-blue-400' : 'text-gray-500'} />
        <span className="text-sm font-semibold text-gray-300">
          {uploading ? `جاري الرفع... (باقي ${uploading})` : dragging ? 'أفلت الملفات هون' : 'اسحب الملفات هون أو اضغط للاختيار'}
        </span>
        <span className="text-xs text-gray-500">PDF وصور (JPG, PNG, WEBP) — لحد {PROJECT_FILE_MAX_MB}MB للملف</span>
        <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp" className="sr-only"
          onChange={e => { addFiles([...e.target.files]); e.target.value = ''; }} />
      </label>

      {(files.length > 0 || pending.length > 0) && (
        <div className="space-y-1.5">
          {files.map(doc => (
            <div key={doc.id} className="flex items-center gap-2 p-2 bg-gray-800 rounded-lg">
              <DocIcon name={doc.file_name} />
              <button type="button" onClick={() => openDocument(propertyId, doc)} className="flex-1 min-w-0 text-right text-xs text-gray-200 hover:text-blue-400 truncate">{doc.file_name}</button>
              <button type="button" title="حذف" onClick={() => confirm(`حذف ${doc.file_name}؟`) && deleteMut.mutate(doc.id)} className="p-1 text-gray-500 hover:text-red-400"><X size={13}/></button>
            </div>
          ))}
          {pending.map((file, i) => (
            <div key={`${file.name}-${i}`} className="flex items-center gap-2 p-2 bg-gray-800 rounded-lg">
              <DocIcon name={file.name} />
              <span className="flex-1 min-w-0 text-xs text-gray-200 truncate">{file.name}</span>
              <span className="text-xs text-gray-500 shrink-0">بينرفع مع الحفظ</span>
              <button type="button" title="إزالة" onClick={() => onPendingChange(pending.filter((_, j) => j !== i))} className="p-1 text-gray-500 hover:text-red-400"><X size={13}/></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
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
              {p.is_verified && <Badge label="محقق" color="green" />}
              {p.usage_type?.name && <Badge label={p.usage_type.name} color="gray" />}
            </div>
            <h2 className="text-xl font-black text-gray-100">{p.name}</h2>
            <p className="text-xs text-gray-400 font-mono mt-0.5">{p.property_code}</p>
          </div>
          <div className="text-left">
            <p className="text-2xl font-black text-blue-400">{fmt(p.listed_price)} ريال</p>
            <p className="text-xs text-gray-400">صافي: {fmt(p.net_price)} ريال</p>
            <p className="text-xs text-gray-500">{formatArea(p) || 0} م²{Number(p.price_per_meter) > 0 && ` •${fmt(p.price_per_meter)} ريال/م²`}</p>
          </div>
        </div>
        <MediaBar photo={p.photo_status} design={p.design_status} video={p.video_status} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">

        {/* ─── العمود الأيمن ─── */}
        <div>
          <SectionTitle>الموقع</SectionTitle>
          <InfoRow label="المدينة"       value={p.city?.name} />
          <InfoRow label="الحي"          value={p.neighborhood?.name} />
          <InfoRow label="رقم المخطط"    value={p.plan_number} />
          <InfoRow label="رقم القطعة"    value={p.plot_number} />
          {p.street && <InfoRow label="الشارع" value={p.street} />}
          <InfoRow label="عرض الشارع"    value={Number(p.street_width) ? `${Number(p.street_width)} م` : null} />
          <InfoRow label="الاتجاه"       value={p.direction} />
          <InfoRow label="الواجهة"       value={p.facade} />
          {p.nearby_places && <InfoRow label="مواقع قريبة" value={p.nearby_places} />}
          {p.map_url && <InfoRow label="رابط الموقع" value={<LinkValue url={p.map_url} />} />}

          <SectionTitle>تفاصيل العقار</SectionTitle>
          <InfoRow label="فئة العقارات"  value={p.marketing_type?.name} />
          <InfoRow label="فئة السعر"     value={p.price_category} />
          <InfoRow label="فئة المواقع"   value={p.location_category} />
          <InfoRow label="الكود التجريبي" value={p.trial_property_code} />
          <InfoRow label="تاريخ النشر التجريبي" value={publishDate(p.trial_publish_date)} />
          <InfoRow label="رقم الترخيص"   value={p.license_number} />
          <InfoRow label="المساحة"       value={formatArea(p) ? `${formatArea(p)} م²` : null} />
          <InfoRow label="الغرف"         value={p.rooms_count} />
          <InfoRow label="الحمامات"      value={p.bathrooms_count} />
          <InfoRow label="الصالات"       value={p.halls_count} />
          <InfoRow label="الأدوار"       value={p.floors_count} />
          <InfoRow label="عمر العقار"    value={p.building_age ? `${p.building_age} سنة` : null} />
          <InfoRow label="موقف سيارات"   value={p.parking} />
          <InfoRow label="مفروش"         value={p.rooms_count !== null ? yn(p.is_furnished) : null} />
          <InfoRow label="مسبح"          value={yn(p.has_pool)} />
          <InfoRow label="حديقة"         value={yn(p.has_garden)} />
          <InfoRow label="مصعد"          value={yn(p.has_elevator)} />

          <SectionTitle>التجهيز الإعلامي</SectionTitle>
          {[
            ['التصوير', p.photo_status],
            ['التصميم', p.design_status],
            ['الفيديو',  p.video_status],
          ].map(([label, val]) => (
            <div key={label} className="flex items-center justify-between py-1 border-b border-gray-800 text-xs">
              <span className="text-gray-500">{label}</span>
              <Badge label={val || 'جديد'} color={MEDIA_COLOR[val] || 'blue'} />
            </div>
          ))}
          <InfoRow label="هل العقار فرصة" value={p.is_opportunity ? <OpportunityBadge /> : yesNo(p.is_opportunity) || null} />
          <InfoRow label="ملائم لتركيب لوحة" value={yesNo(p.sign_suitable) || null} />
          <InfoRow label="اللوحة على العقار" value={p.sign_status} />
          {PLATFORM_FLAGS.map(([key, label]) => <InfoRow key={key} label={label} value={yesNo(p[key]) && (p[key] ? 'تم' : 'لا')} />)}
          {[...CONTENT_LINKS, ['tiktok_url', 'رابط فيديو التيك توك']].map(([key, label]) => p[key] && <InfoRow key={key} label={label} value={<LinkValue url={p[key]} />} />)}
        </div>

        {/* ─── العمود الأيسر ─── */}
        <div>
          <SectionTitle>{seesOwners ? 'المالك' : 'حالة العقار'}</SectionTitle>
          {!seesOwners ? null : !p.owner ? (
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
          )}
          <InfoRow label="الصفة"          value={p.advertiser_role} />
          <InfoRow label="نوع التسويق"    value={p.marketing_agreement} />
          <InfoRow label="رقم السجل العقاري أو الصك" value={p.deed_number} />
          <InfoRow label="رقم عقد الوساطة" value={p.brokerage_contract_number} />
          <InfoRow label="انتهاء عقد الوساطة" value={p.brokerage_contract_expiry?.slice(0, 10)} />
          {p.ad_license_url && <InfoRow label="رابط الترخيص الإعلاني" value={<LinkValue url={p.ad_license_url} />} />}
          <InfoRow label="انتهاء الترخيص الإعلاني" value={p.ad_license_expiry?.slice(0, 10)} />
          <InfoRow label="العمولة ضمن سعر البيع" value={yesNo(p.commission_included) || null} />
          <InfoRow label="حالة الرهن"     value={p.mortgage_status} />
          {p.mortgage_amount > 0 && <InfoRow label="مبلغ الرهن" value={`${fmt(p.mortgage_amount)} ريال`} />}
          <InfoRow label="حالة التأجير"   value={p.rental_status} />
          {p.annual_income > 0 && <InfoRow label="الإيراد السنوي" value={`${fmt(p.annual_income)} ريال`} />}
          {p.tenants_count > 0 && <InfoRow label="عدد المستأجرين" value={p.tenants_count} />}
          {p.contract_end_date  && <InfoRow label="نهاية العقد"   value={p.contract_end_date} />}

          <SectionTitle>المعلومات المالية</SectionTitle>
          <InfoRow label="السعر المعروض"  value={`${fmt(p.listed_price)} ريال`} />
          <InfoRow label="السعر الصافي"   value={`${fmt(p.net_price)} ريال`} />
          <InfoRow label="سعر المتر"      value={Number(p.price_per_meter) > 0 ? `${fmt(p.price_per_meter)} ريال/م²` : null} />
          {p.commission_rate > 0 && <InfoRow label="عمولة مكانة" value={`${Number(p.commission_rate)}%`} />}
          {p.market_price_3months > 0 && <InfoRow label="سعر السوق (3 أشهر)" value={`${fmt(p.market_price_3months)} ريال`} />}
          {p.discount_amount > 0 && <InfoRow label="الخصم" value={`${fmt(p.discount_amount)} ريال`} />}

          {p.assignedEmployee && (
            <>
              <SectionTitle>الموظف المسؤول</SectionTitle>
              <InfoRow label="الاسم"  value={shortName(p.assignedEmployee.full_name)} />
              <InfoRow label="الهاتف" value={<PhoneText value={p.assignedEmployee.phone} />} />
            </>
          )}

          <SectionTitle>أُنشئ بواسطة</SectionTitle>
          <InfoRow label="الموظف" value={shortName(p.createdBy?.full_name)} />
        </div>
      </div>

      {/* ─── التقييم ─── */}
      {!isEmpty(p.rating_overall) && (
        <div className="mt-4">
          <SectionTitle>تقييم العقار</SectionTitle>
          {RATINGS.map(([key, label]) => <InfoRow key={key} label={label} value={isEmpty(p[key]) ? null : `${Number(p[key])} من 5`} />)}
          <InfoRow label="التقييم العام" value={<Rating value={p.rating_overall} />} />
        </div>
      )}

      {/* ─── الوصف والمميزات ─── */}
      {(p.description || p.features) && (
        <div className="mt-4 space-y-3">
          {p.description && (
            <div>
              <SectionTitle>الوصف</SectionTitle>
              <RichText html={p.description} className="text-sm text-gray-300 bg-gray-800 rounded-xl p-3" />
            </div>
          )}
          {p.features && (
            <div>
              <SectionTitle>المميزات</SectionTitle>
              <RichText html={p.features} className="text-sm text-gray-300 bg-gray-800 rounded-xl p-3" />
            </div>
          )}
        </div>
      )}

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
