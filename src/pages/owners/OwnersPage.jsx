import { useDirections } from '../../lib/useDirections';
import { shortName } from '../../lib/shortName';
import { usePriceCategories } from '../../lib/usePriceCategories';
import { MARKETING_TYPES } from '../../lib/marketingTypes';
import { isUrl } from '../properties/PropertySections';
import { STAGE_OPTIONS, STAGE_FILTERS, STAGE_COLOR, REQUEST_STATUSES, REQUEST_COLOR, stageValue, stagePatch } from './ownerJourney';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useOpenParam } from '../../lib/useOpenParam';
import { useDetailNav, useNavKeys, navSlideClass } from '../../lib/useDetailNav';
import { DetailNav, NavLoadingBar } from '../../components/ui/DetailNav';
import * as XLSX from 'xlsx';
import { ownersApi, ownerBoardApi, lookupApi } from '../../api/services';
import useAuthStore from '../../store/authStore';
import { PageHeader } from '../../components/layout/Layout';
import {
  PhoneText, Btn, Badge, Table, Tr, Td, Modal, Input, Select,
  Textarea, SearchBox, Avatar, Card, Loading, ErrorMsg, InfoRow, FilterPanel, BreakdownPanel, CountBars,
  InlineSelect, SectionTab,
} from '../../components/ui';
import { Plus, Pencil, Trash2, Building2, Users, MessageCircle, X, Download, Route, FileSignature, ClipboardCheck, FolderOpen, Info, ExternalLink, ChevronDown, Phone } from 'lucide-react';

const toDateInput = (d) => d ? String(d).slice(0, 10) : '';
const waPhone = (p = '') => { const d = p.replace(/\D/g,''); return d.startsWith('966') ? d : d.startsWith('0') ? '966'+d.slice(1) : '966'+d; };
const todayISO = () => new Date().toISOString().slice(0, 10);

const TYPE_COLOR   = { مالك: 'blue', وكيل: 'teal', وسيط: 'purple', مكتب: 'amber', مطور: 'green', مشروع: 'blue' };
const OWNER_TYPES  = Object.keys(TYPE_COLOR);
const AD_SOURCES   = ['تطبيق عقار', 'بيوت', 'حراج', 'لوحة على العقار', 'سوشال ميديا', 'معرفة شخصية'];
const factPlace = (o) => [o.facts?.neighborhood, o.facts?.city].filter(Boolean).join('، ');
const areaText  = (o) => (o.facts?.area ? `${Number(o.facts.area).toLocaleString('en-US')} م²` : null);
const OutLink = ({ href, children }) => (isUrl(href)
  ? <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-400 hover:underline">{children} <ExternalLink size={12} /></a> : null);

// كرت المالك على الجوال — نفس كرت المهتم: المهم ظاهر دايماً، والباقي لما ينفتح
function OwnerMobileCard({ owner, canEdit, operationOptions, specialistOptions, onOpen, onEdit, onProps, onQuick }) {
  const [open, setOpen] = useState(false);
  const wa     = owner.whatsapp || owner.phone;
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
          <span className="flex-1 min-w-0 truncate text-base font-bold text-gray-100">{owner.name || 'بدون اسم'}</span>
          <ChevronDown size={18} className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-gray-300">
          {owner.phone ? <PhoneText value={owner.phone} /> : <span className="text-gray-500">بدون رقم</span>}
          <span className="ms-auto flex flex-wrap gap-1.5">
            <Badge label={stageValue(owner).replace(':', ' · ')} color={STAGE_COLOR[stageValue(owner)] || 'gray'} />
            {owner.request_status === 'مغلق' && <Badge label="مغلق" color="gray" />}
          </span>
        </span>
        <span className="mt-2 grid grid-cols-3 gap-3 text-xs">
          <span className="min-w-0">
            <span className="block text-gray-500">نوع العقار</span>
            <span className="block truncate text-gray-200">{owner.facts?.property_type || '—'}</span>
          </span>
          <span className="min-w-0">
            <span className="block text-gray-500">الكود</span>
            <span className="block truncate font-semibold text-blue-400"><bdi dir="ltr">{owner.owner_code}</bdi></span>
          </span>
          <span className="min-w-0">
            <span className="block text-gray-500">الموقع</span>
            <span className="block truncate text-gray-200">{factPlace(owner) || '—'}</span>
          </span>
        </span>
      </button>

      {open && (
        <div className="border-t border-gray-700 px-3 pb-3">
          <dl className="divide-y divide-gray-800">
            {row('الأوبريشن', <InlineSelect label="الأوبريشن" value={owner.sales_employee_owners_id} options={operationOptions} disabled={!canEdit}
              allowEmpty emptyLabel="غير محدد" onChange={v => onQuick({ sales_employee_owners_id: v })} />)}
            {row('أخصائي البيع', <InlineSelect label="أخصائي البيع" value={owner.sales_specialist_id} options={specialistOptions} disabled={!canEdit}
              allowEmpty emptyLabel="غير محدد" onChange={v => onQuick({ sales_specialist_id: v })} />)}
            {row('صفة المعلن', <InlineSelect label="صفة المعلن" value={owner.type} options={OWNER_TYPES} colors={TYPE_COLOR} disabled={!canEdit}
              onChange={v => onQuick({ type: v })} />)}
            {row('رحلة البيع', <InlineSelect label="رحلة البيع" value={stageValue(owner)} options={STAGE_OPTIONS} colors={STAGE_COLOR} disabled={!canEdit}
              onChange={v => onQuick(stagePatch(v))} />)}
            {row('حالة الطلب', <InlineSelect label="حالة الطلب" value={owner.request_status} options={REQUEST_STATUSES} colors={REQUEST_COLOR} disabled={!canEdit}
              onChange={v => onQuick({ request_status: v })} />)}
            {row('المساحة', areaText(owner))}
            {row('فئة العقار', owner.facts?.marketing_type)}
            {row('فئة الموقع', owner.facts?.location_category)}
            {row('فئة السعر', owner.facts?.price_category)}
            {row('اللوكيشن', isUrl(owner.facts?.map_url) && <OutLink href={owner.facts.map_url}>فتح الموقع</OutLink>)}
            {row('الإعلان', isUrl(owner.ad_url) ? <OutLink href={owner.ad_url}>{owner.ad_source || 'فتح الإعلان'}</OutLink> : owner.ad_source)}
          </dl>
          <Btn onClick={onOpen} className="w-full h-11 justify-center mt-2">فتح صفحة المالك</Btn>
          <button type="button" onClick={onProps} className={`${action} w-full mt-2`}><Building2 size={15} /> عقارات المالك ({owner.properties_count})</button>
          {wa && (
            <div className="grid grid-cols-2 gap-2 mt-2">
              <a href={`tel:${owner.phone || wa}`} className={action}><Phone size={15} /> اتصال</a>
              <a href={`https://wa.me/${waPhone(wa)}`} target="_blank" rel="noopener noreferrer" className={action}><MessageCircle size={15} /> واتساب</a>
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

const withCurrentSpecialist = (options, owner) => {
  const id = owner?.sales_specialist_id;
  if (!id || options.some(o => o.value === String(id))) return options;
  return [...options, { value: String(id), label: shortName(owner.sales_specialist?.full_name) || `#${id}` }];
};
// الموظف المحدد حالياً لازم يضل ظاهر بالقائمة حتى لو انشال من الفريق
const withCurrent = (options, owner) => {
  const id = owner?.sales_employee_owners_id;
  if (!id || options.some(o => o.value === String(id))) return options;
  return [...options, { value: String(id), label: shortName(owner.sales_employee_owners?.full_name) || `#${id}` }];
};

export default function OwnersPage() {
  const directions = useDirections();
  const prices     = usePriceCategories();
  const { data: typesData } = usePropertyTypes();
  const qc = useQueryClient();
  const [search, setSearch]         = useState('');
  const [filters, setFilters]       = useState({});
  const [showForm, setShowForm]     = useState(false);
  const [showDetail, setShowDetail] = useState(null);
  useOpenParam(setShowDetail);
  const [showProps, setShowProps]   = useState(null);
  const [editing, setEditing]       = useState(null);
  const [exporting, setExporting]   = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['owners', search, filters],
    queryFn: () => ownersApi.list({ search, ...filters }).then(r => r.data),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const detail = useDetailNav({ pageInfo: data?.data, current: showDetail, setCurrent: setShowDetail, setFilters });

  // أوبريشن الملاك بس (فريق لحاله بيحدده المدير من لوحتي (الملاك)) — مش أوبريشن المهتمين
  const { data: team } = useQuery({
    queryKey: ['owners-team'],
    queryFn: () => ownerBoardApi.team().then(r => r.data.data),
    staleTime: 300_000,
  });
  const operationEmployees = (team?.members || []).map(e => ({ value: String(e.id), label: shortName(e.full_name) }));

  // أي تغيير بالفلاتر بيرجّع لأول صفحة
  const setF = (k, v) => setFilters(f => ({ ...f, [k]: v || undefined, page: undefined }));
  const toggleF = (k, v) => setFilters(f => ({ ...f, [k]: String(f[k]) === String(v) ? undefined : v, page: undefined }));
  const hasDate    = !!(filters.date_from || filters.date_to);
  const FILTER_KEYS = ['type', 'phone', 'request_status', 'property_type_id', 'price_range', 'location_category', 'marketing_type_id', 'stage'];
  const activeFilters = FILTER_KEYS.filter(k => filters[k]).length;
  const hasFilters = activeFilters > 0;
  const clearFilters = () => setFilters(f => ({ date_from: f.date_from, date_to: f.date_to }));

  // تعديل مباشر من الجدول (الصفة / المرحلة / الحالة / الموظفين)
  const canEdit = useAuthStore(s => s.can)('owners', 'edit');
  const quickMut = useMutation({
    mutationFn: ({ id, ...data }) => ownersApi.update(id, data),
    onSuccess: () => { toast.success('تم الحفظ'); return qc.invalidateQueries({ queryKey: ['owners'] }); },
  });

  const deleteMut = useMutation({
    mutationFn: ownersApi.delete,
    onSuccess: () => { toast.success('تم حذف المالك'); detail.close(); qc.invalidateQueries(['owners']); },
  });

  const stats       = data?.stats || {};
  const specialists = (data?.specialists || []).map(e => ({ value: String(e.id), label: shortName(e.full_name) }));
  const typeOptions = (typesData || []).map(t => ({ value: String(t.id), label: t.name }));

  // الفلاتر اللي بتتحكم فيها أرقام الداش بورد
  const breakdownActive = [['stage', 'رحلة البيع'], ['request_status', 'حالة الطلب']].filter(([k]) => filters[k]).map(([key, group]) => ({
    key, group, onClear: () => setF(key, ''),
    label: key === 'stage' ? (filters.stage === 'إضافة:none' ? 'إضافة · غير محدد' : filters.stage.replace(':', ' · ')) : filters[key],
  }));
  const clearBreakdown = () => setFilters(f => ({ ...f, stage: undefined, request_status: undefined, page: undefined }));
  const stageBars = { isActive: i => filters.stage === i.value, onPick: i => toggleF('stage', i.value) };

  // التصدير بياخد نفس الفترة والفلاتر المطبّقة على الصفحة
  const handleExport = async () => {
    setExporting(true);
    try {
      const res     = await ownersApi.export({ search, ...filters });
      const records = res.data?.data || [];

      if (!records.length) {
        toast.error('لا توجد بيانات ضمن الفترة المحددة');
        return;
      }

      const rows = records.map(o => ({
        'الكود':            o.owner_code,
        'اسم المعلن':       o.name,
        'رقم التواصل':      o.phone,
        'صفة المعلن':       o.type,
        'نوع العقار':       o.facts?.property_type,
        'المساحة':          o.facts?.area,
        'المدينة':          o.facts?.city,
        'الحي':             o.facts?.neighborhood,
        'لوكيشن':           o.facts?.map_url,
        'رابط الإعلان':     o.ad_url,
        'مصدر الإعلان':     o.ad_source,
        'فئة العقار':       o.facts?.marketing_type,
        'فئة الموقع':       o.facts?.location_category,
        'فئة السعر':        o.facts?.price_category,
        'أخصائي البيع':     o.sales_specialist?.full_name,
        'الأوبريشن':        o.sales_employee_owners?.full_name,
        'رحلة البيع':       o.sale_stage,
        'تفاصيل المرحلة':   o.sale_stage_detail,
        'حالة الطلب':       o.request_status,
        'عدد العقارات':     o.properties_count,
        'تاريخ الإضافة':    o.created_at?.slice(0, 10),
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'الملاك');
      const period = hasDate ? `${filters.date_from || 'start'}-${filters.date_to || todayISO()}` : 'all';
      XLSX.writeFile(wb, `owners-${period}.xlsx`);
      toast.success(`تم تصدير ${records.length} مالك`);
    } catch { toast.error('فشل التصدير'); }
    finally { setExporting(false); }
  };

  if (isLoading && !data) return <Loading />;
  if (error)     return <ErrorMsg />;

  return (
    <div>
      <PageHeader
        title="إدارة الملاك"
        subtitle="عرض وإدارة جميع الملاك والوكلاء"
        actions={
          <>
            <SearchBox value={search} onChange={v => { setSearch(v); setFilters(f => ({ ...f, page: undefined })); }} placeholder="بحث بالاسم أو الكود أو الجوال..." />
            <Btn onClick={() => { setEditing(null); setShowForm(true); }}>
              <Plus size={16} /> إضافة مالك جديد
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
              {hasDate ? 'الأرقام والقائمة والتصدير حسب الملاك المضافين بالفترة المحددة' : 'بدون فترة = كل الملاك'}
            </p>
          </div>
        </div>

        {/* ② الداش بورد — كل رقم بيفلتر القائمة */}
        <BreakdownPanel title="داش بورد الملاك" storageKey="owners-dashboard-open" defaultOpen
          hint="عدد الملاك، رحلة البيع وحالة الطلب — اضغط لعرضها" active={breakdownActive} onClearAll={clearBreakdown}>
          <div className="space-y-3 py-3">
            <div className="flex items-center gap-3 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5">
              <Users size={18} className="text-blue-400 shrink-0" />
              <span className="text-sm font-bold text-gray-300">عدد الملاك</span>
              <span className="text-2xl font-black tabular-nums text-blue-400">{stats.total ?? '—'}</span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <CountBars icon={<Route size={14}/>} title="رحلة البيع" items={data?.by_stage || []} {...stageBars} />
              <CountBars icon={<ClipboardCheck size={14}/>} title="الموافقة" emptyText="ما في طلبات بالموافقة" items={data?.by_approval || []} {...stageBars} />
              <CountBars icon={<FileSignature size={14}/>} title="الإضافة" emptyText="ما في عقارات مضافة" items={data?.by_added || []} {...stageBars} />
              <CountBars icon={<FolderOpen size={14}/>} title="حالة الطلب" items={data?.by_status || []}
                isActive={i => filters.request_status === i.value} onPick={i => toggleF('request_status', i.value)} />
            </div>
          </div>
        </BreakdownPanel>

        {/* ③ الفلاتر */}
        <FilterPanel activeCount={activeFilters} onClear={clearFilters}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <Select label="صفة المعلن" value={filters.type || ''} onChange={e => setF('type', e.target.value)} options={toOptions(OWNER_TYPES)} />
            <Input label="بحث برقم الجوال" placeholder="05xxxxxxxx" dir="ltr" value={filters.phone || ''} onChange={e => setF('phone', e.target.value)} />
            <Select label="حالة الطلب" value={filters.request_status || ''} onChange={e => setF('request_status', e.target.value)} options={toOptions(REQUEST_STATUSES)} />
            <Select label="نوع العقار" value={filters.property_type_id || ''} onChange={e => setF('property_type_id', e.target.value)} options={typeOptions} />
            <Select label="فئة السعر" value={filters.price_range || ''} onChange={e => setF('price_range', e.target.value)} options={prices} />
            <Select label="فئة الموقع" value={filters.location_category || ''} onChange={e => setF('location_category', e.target.value)} options={directions} />
            <Select label="فئة العقار" value={filters.marketing_type_id || ''} onChange={e => setF('marketing_type_id', e.target.value)} options={MARKETING_TYPES} />
            <Select label="مرحلة الطلب" value={filters.stage || ''} onChange={e => setF('stage', e.target.value)}
              options={filters.stage === 'إضافة:none' ? [...STAGE_FILTERS, { value: 'إضافة:none', label: 'إضافة · غير محدد' }] : STAGE_FILTERS} />
          </div>
        </FilterPanel>

        {/* Table */}
        <Card title="قائمة الملاك">
          {/* الجوال: كروت مختصرة بتفتح بالضغط — الشاشات الأكبر: الجدول */}
          <div className="sm:hidden p-2.5 space-y-2.5">
            {data?.data?.data?.map(owner => (
              <OwnerMobileCard key={owner.id} owner={owner} canEdit={canEdit} operationOptions={withCurrent(operationEmployees, owner)} specialistOptions={withCurrentSpecialist(specialists, owner)}
                onOpen={() => detail.open(owner.id)}
                onProps={() => setShowProps(owner.id)}
                onEdit={() => { setEditing(owner); setShowForm(true); }}
                onQuick={patch => quickMut.mutateAsync({ id: owner.id, ...patch })} />
            ))}
          </div>
          <div className="hidden sm:block">
          <Table headers={['اسم المعلن','رقم التواصل','صفة المعلن','نوع العقار','الموقع','فئة السعر','أخصائي البيع','الأوبريشن','رحلة البيع','حالة الطلب','العقارات','']}>
            {data?.data?.data?.map(owner => (
              <Tr key={owner.id} onClick={() => detail.open(owner.id)}>
                <Td>
                  <span className="block max-w-[180px] truncate font-semibold text-gray-100" title={owner.name || undefined}>{owner.name || <span className="text-gray-500 font-normal">بدون اسم</span>}</span>
                  <bdi dir="ltr" className="text-xs text-gray-500">{owner.owner_code}</bdi>
                </Td>
                <Td className="text-xs text-gray-400">
                  <span className="flex items-center gap-2">
                    <span className="flex-1"><PhoneText value={owner.phone || owner.whatsapp} /></span>
                    {(owner.whatsapp || owner.phone) && (
                      <a href={`https://wa.me/${waPhone(owner.whatsapp || owner.phone)}`} target="_blank" rel="noopener noreferrer" title="واتساب المعلن" aria-label="واتساب المعلن"
                        onClick={e => e.stopPropagation()} className="shrink-0 rounded-lg bg-green-600 hover:bg-green-500 text-white p-1.5 transition-colors"><MessageCircle size={13} /></a>
                    )}
                  </span>
                </Td>
                <Td>
                  <InlineSelect label="صفة المعلن" value={owner.type} options={OWNER_TYPES} colors={TYPE_COLOR} disabled={!canEdit}
                    onChange={v => quickMut.mutateAsync({ id: owner.id, type: v })} />
                </Td>
                <Td className="text-xs">{owner.facts?.property_type || <Dash />}{areaText(owner) && <span className="block text-gray-500">{areaText(owner)}</span>}</Td>
                <Td className="text-xs">{factPlace(owner) || <Dash />}{owner.facts?.location_category && <span className="block text-gray-500">{owner.facts.location_category}</span>}</Td>
                <Td className="text-xs whitespace-nowrap">{owner.facts?.price_category || <Dash />}</Td>
                <Td>
                  <InlineSelect label="أخصائي البيع" value={owner.sales_specialist_id} options={withCurrentSpecialist(specialists, owner)} disabled={!canEdit}
                    allowEmpty emptyLabel="غير محدد" onChange={v => quickMut.mutateAsync({ id: owner.id, sales_specialist_id: v })} />
                </Td>
                <Td>
                  <InlineSelect label="الأوبريشن" value={owner.sales_employee_owners_id} options={withCurrent(operationEmployees, owner)} disabled={!canEdit}
                    allowEmpty emptyLabel="غير محدد" onChange={v => quickMut.mutateAsync({ id: owner.id, sales_employee_owners_id: v })} />
                </Td>
                <Td>
                  <InlineSelect label="رحلة البيع" value={stageValue(owner)} options={STAGE_OPTIONS} colors={STAGE_COLOR} disabled={!canEdit}
                    onChange={v => quickMut.mutateAsync({ id: owner.id, ...stagePatch(v) })} />
                </Td>
                <Td>
                  <InlineSelect label="حالة الطلب" value={owner.request_status} options={REQUEST_STATUSES} colors={REQUEST_COLOR} disabled={!canEdit}
                    onChange={v => quickMut.mutateAsync({ id: owner.id, request_status: v })} />
                </Td>
                <Td>
                  <button onClick={e => { e.stopPropagation(); setShowProps(owner.id); }}
                    className="text-blue-400 hover:text-blue-300 text-xs font-semibold flex items-center gap-1">
                    <Building2 size={13}/> {owner.properties_count}
                  </button>
                </Td>
                <Td>
                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                    <Btn size="sm" variant="ghost" className="!px-2" title="تعديل" aria-label="تعديل" onClick={() => { setEditing(owner); setShowForm(true); }}>
                      <Pencil size={13}/>
                    </Btn>
                  </div>
                </Td>
              </Tr>
            ))}
          </Table>
          </div>
          {data?.data?.data?.length === 0 && (
            <p className="text-center text-sm text-gray-500 py-10">لا يوجد ملاك مطابقين</p>
          )}

        {/* الصفحات */}
        {(data?.data?.last_page || 1) > 1 && (
          <div className="flex items-center justify-center gap-3 text-sm p-3 border-t border-gray-700">
            <Btn size="sm" variant="outline" disabled={(data.data.current_page || 1) <= 1}
              onClick={() => setFilters(f => ({ ...f, page: (data.data.current_page || 1) - 1 }))}>
              السابق
            </Btn>
            <span className="text-gray-400">صفحة {data.data.current_page} من {data.data.last_page} · {data.data.total} مالك</span>
            <Btn size="sm" variant="outline" disabled={data.data.current_page >= data.data.last_page}
              onClick={() => setFilters(f => ({ ...f, page: data.data.current_page + 1 }))}>
              التالي
            </Btn>
          </div>
        )}
        </Card>
      </div>

      <OwnerForm open={showForm} onClose={() => setShowForm(false)} editing={editing} operationOptions={withCurrent(operationEmployees, editing)}
        specialistOptions={withCurrentSpecialist(specialists, editing)} typeOptions={typeOptions} />
      {showDetail && <OwnerDetail id={showDetail} onClose={detail.close} nav={detail.nav} deleting={deleteMut.isPending}
        onDelete={() => confirm('حذف المالك؟') && deleteMut.mutate(showDetail)} />}
      {showProps  && <OwnerProperties id={showProps} onClose={() => setShowProps(null)} />}

    </div>
  );
}


// كود المالك بيتولّد بالسيرفر من آخر 4 أرقام بالواتساب — هون بس للمعاينة
const waCodePreview = (n = '') => {
  const d = String(n).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
  return d.length >= 4 ? d.slice(-4) : '';
};

const Dash = () => <span className="text-gray-600">—</span>;
const toOptions = (list) => list.map(v => ({ value: v, label: v }));
const usePropertyTypes = () => useQuery({
  queryKey: ['lookup-property-types', 'active'],
  queryFn: () => lookupApi.propertyTypes().then(r => (r.data?.data || []).filter(t => t.is_active !== false)),
  staleTime: 300_000,
});

const OWNER_DEFAULTS = {
  name: '', type: 'مالك', phone: '', property_type_id: '', area: '', city_id: '', neighborhood_id: '',
  map_url: '', ad_url: '', ad_source: '', marketing_type_id: '', location_category: '', price_category: '',
  sales_specialist_id: '', request_status: 'مفتوح', stage: 'تواصل', sales_employee_owners_id: '', notes: '',
  // معلومات إضافية (قديمة)
  whatsapp: '', exclusive_status: 'لا', brokerage_status: 'لا', group: '', price_update_date: '', agreement_end_date: '', address: '',
  photo_status: 'جديد', design_status: 'جديد', video_status: 'جديد', publishing_status: 'جديد',
};

// كل الحقول إلزامية، ما عدا الملاحظات و"معلومات إضافية". [الحقل، اسمه، اسمه ببيانات عقار المالك]
const REQUIRED_FIELDS = [
  ['name', 'اسم المعلن'], ['phone', 'رقم التواصل'], ['type', 'صفة المعلن'], ['property_type_id', 'نوع العقار', 'property_type'],
  ['area', 'المساحة', 'area'], ['city_id', 'المدينة', 'city'], ['neighborhood_id', 'الحي', 'neighborhood'], ['map_url', 'لوكيشن', 'map_url'],
  ['ad_url', 'رابط الإعلان'], ['ad_source', 'مصدر الإعلان'], ['marketing_type_id', 'فئة العقار', 'marketing_type'],
  ['location_category', 'فئة الموقع', 'location_category'], ['price_category', 'فئة السعر', 'price_category'],
  ['sales_specialist_id', 'أخصائي البيع'], ['request_status', 'حالة الطلب'], ['stage', 'رحلة البيع'], ['sales_employee_owners_id', 'الأوبريشن'],
];

function OwnerForm({ open, onClose, editing, operationOptions, specialistOptions, typeOptions }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(OWNER_DEFAULTS);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [tried, setTried] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const directions = useDirections(form.location_category);
  const prices     = usePriceCategories();
  const { data: cities } = useQuery({ queryKey: ['lookup-cities'], queryFn: () => lookupApi.cities().then(r => r.data), staleTime: 300_000, enabled: open });
  const { data: neighborhoods } = useQuery({
    queryKey: ['lookup-neighborhoods', String(form.city_id || '')],
    queryFn: () => lookupApi.neighborhoods(form.city_id).then(r => r.data),
    enabled: open && !!form.city_id,
  });
  const named = (list) => (list || []).map(x => ({ value: String(x.id), label: x.name }));

  // الفاضي عند المالك وموجود بعقاره المضاف بينعرض من العقار، فما بنطلبه مرة تانية
  const fromProperty = ([k, , fact]) => (fact && !editing?.[k] ? editing?.facts?.[fact] : null);
  const hasNoChoices = (k) => (k === 'neighborhood_id' && form.city_id && neighborhoods && !neighborhoods.length)
    || (k === 'sales_employee_owners_id' && !operationOptions.length);
  const isMissing = (f) => !String(form[f[0]] ?? '').trim() && !fromProperty(f) && !hasNoChoices(f[0]);
  const field = (k) => {
    const f = REQUIRED_FIELDS.find(x => x[0] === k);
    const props = { value: form[k] ?? '', onChange: e => set(k, e.target.value) };
    if (!f) return props;
    const known = !form[k] && fromProperty(f);
    return { ...props, label: `${f[1]}${k === 'area' ? ' (م²)' : ''} *${known ? ` — من العقار: ${k === 'map_url' ? 'موجود' : known}` : ''}`, error: tried && isMissing(f) ? 'مطلوب' : undefined };
  };

  useEffect(() => {
    if (!open) return;
    setMore(false);
    setTried(false);
    if (!editing) { setForm(OWNER_DEFAULTS); return; }
    // حقول الفورم بس، حتى ما ينبعت شي تاني من بيانات المالك
    const own = Object.fromEntries(Object.keys(OWNER_DEFAULTS).map(k => [k, editing[k] ?? OWNER_DEFAULTS[k]]));
    setForm({
      ...own, stage: stageValue(editing),
      whatsapp: editing.whatsapp === editing.phone ? '' : (editing.whatsapp || ''),
      price_update_date:  toDateInput(editing.price_update_date),
      agreement_end_date: toDateInput(editing.agreement_end_date),
    });
  }, [open, editing]);

  const handleSave = async () => {
    setTried(true);
    const missing = REQUIRED_FIELDS.filter(isMissing).map(f => f[1]);
    if (missing.length) { toast.error(`عبّي الحقول المطلوبة: ${missing.join('، ')}`); return; }
    if (!waCodePreview(form.phone)) { toast.error('رقم التواصل لازم يكون فيه 4 أرقام على الأقل'); return; }
    setLoading(true);
    try {
      const { stage, ...rest } = form;
      const payload = { ...rest, ...stagePatch(stage || 'تواصل'), request_status: rest.request_status || 'مفتوح' };
      if (editing) await ownersApi.update(editing.id, payload);
      else         await ownersApi.create(payload);
      toast.success(editing ? 'تم التحديث' : 'تم إضافة المالك');
      ['owners', 'owner', 'owner-board'].forEach(k => qc.invalidateQueries({ queryKey: [k] }));
      onClose();
    } catch (err) {
      const errors = err.response?.data?.errors;
      if (errors) Object.values(errors).flat().slice(1).forEach(e => toast.error(e));
    } finally { setLoading(false); }
  };

  const statusOpts = toOptions(['تم','لا','جاري','ملغي']);
  const mediaOpts  = toOptions(['جديد','تم','جاري','معلق','ملغي']);
  const code = waCodePreview(form.whatsapp) || waCodePreview(form.phone);
  const stageOptions = STAGE_OPTIONS.some(o => o.value === form.stage) ? STAGE_OPTIONS : [...STAGE_OPTIONS, { value: form.stage, label: form.stage }];

  return (
    <Modal open={open} onClose={onClose}
      title={editing ? 'تعديل بيانات المالك' : 'إضافة مالك جديد'}
      width="max-w-2xl"
      footer={
        <>
          <Btn onClick={handleSave} loading={loading}>💾 {editing ? 'حفظ التعديلات' : 'إضافة المالك'}</Btn>
          <Btn variant="outline" onClick={onClose}>إلغاء</Btn>
        </>
      }>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input {...field('name')} placeholder="الاسم الكامل" />
        <div className="space-y-1">
          <Input dir="ltr" {...field('phone')} onChange={e => set('phone', e.target.value.replace(/\s+/g, ''))} placeholder="05xxxxxxxx" />
          {!editing && <p className="text-xs text-gray-500">كود المالك: {code ? <b className="text-blue-300 font-mono">{code}</b> : 'بيتولّد تلقائياً من آخر 4 أرقام'}</p>}
        </div>
        <Select clearable={false} {...field('type')} options={toOptions(OWNER_TYPES)} />
        <Select {...field('property_type_id')} options={typeOptions} />
        <Input type="number" min="0" step="any" dir="ltr" {...field('area')} />
        <Select {...field('city_id')} onChange={e => setForm(f => ({ ...f, city_id: e.target.value, neighborhood_id: '' }))} options={named(cities)} />
        <Select {...field('neighborhood_id')} options={form.city_id ? named(neighborhoods) : []} disabled={!form.city_id} />
        <Input dir="ltr" {...field('map_url')} placeholder="https://maps.app.goo.gl/..." />
        <Input dir="ltr" {...field('ad_url')} placeholder="https://" />
        <div>
          <Input {...field('ad_source')} list="ad-sources" placeholder="اختار أو اكتب" />
          <datalist id="ad-sources">{AD_SOURCES.map(v => <option key={v} value={v} />)}</datalist>
        </div>
        <Select {...field('marketing_type_id')} options={MARKETING_TYPES} />
        <Select {...field('location_category')} options={directions} />
        <Select {...field('price_category')} options={prices.map(p => ({ value: p.label, label: p.label }))} />
        <Select {...field('sales_specialist_id')} options={specialistOptions} />
        <Select clearable={false} {...field('request_status')} options={toOptions(REQUEST_STATUSES)} />
        <Select clearable={false} {...field('stage')} options={stageOptions} />
        <Select {...field('sales_employee_owners_id')} options={operationOptions} />
        <div className="sm:col-span-2"><Textarea label="ملاحظات" {...field('notes')} /></div>
        <div className="sm:col-span-2">
          <SectionTab icon={<Info size={16} />} title="معلومات إضافية" open={more} onToggle={() => setMore(m => !m)}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input dir="ltr" label="رقم الواتساب (إذا غير رقم التواصل)" value={form.whatsapp || ''} onChange={e => set('whatsapp', e.target.value.replace(/\s+/g, ''))} />
              <Input  label="العنوان" {...field('address')} />
              <Select label="حالة الحصري" {...field('exclusive_status')} options={statusOpts} />
              <Select label="حالة الوساطة" {...field('brokerage_status')} options={statusOpts} />
              <Input  label="تاريخ تحديث السعر" type="date" {...field('price_update_date')} />
              <Input  label="تاريخ انتهاء الاتفاق" type="date" {...field('agreement_end_date')} />
              <Select label="المجموعة" {...field('group')} options={['A','B','C'].map(v => ({ value: v, label: `المجموعة ${v}` }))} />
              <Select label="حالة التصوير" {...field('photo_status')} options={mediaOpts} />
              <Select label="حالة التصميم" {...field('design_status')} options={mediaOpts} />
              <Select label="حالة الفيديو" {...field('video_status')} options={mediaOpts} />
              <Select label="حالة النشر" {...field('publishing_status')} options={mediaOpts} />
            </div>
          </SectionTab>
        </div>
      </div>
    </Modal>
  );
}

function OwnerDetail({ id, onClose, nav, onDelete, deleting }) {
  const { data, isLoading, isPlaceholderData } = useQuery({
    queryKey: ['owner', id],
    queryFn: () => ownersApi.show(id).then(r => r.data.data),
    placeholderData: keepPreviousData,
  });
  useNavKeys(nav);

  if (isLoading) return <Modal open onClose={onClose} title="تفاصيل المالك" headerExtra={<DetailNav nav={nav} noun="المالك" />}><Loading /></Modal>;
  const o = data;

  return (
    <Modal open onClose={onClose} title="تفاصيل المالك" width="max-w-xl"
      headerExtra={<DetailNav nav={nav} noun="المالك" />}
      topBar={<NavLoadingBar show={isPlaceholderData || nav?.busy} />}
      footer={<>
        <Btn variant="ghost" className="text-red-400" title="حذف المالك" aria-label="حذف المالك" disabled={isPlaceholderData || deleting} onClick={onDelete}><Trash2 size={16}/></Btn>
        <Btn variant="outline" onClick={onClose}>إغلاق</Btn>
      </>}>
      <div key={o.id} className={navSlideClass(nav, isPlaceholderData)}>
      <div className="flex items-center gap-4 mb-5 pb-4 border-b border-gray-800">
        <Avatar name={o.name} size="lg" />
        <div>
          <p className="text-lg font-bold text-gray-100">{o.name || <span className="text-gray-500 font-normal">بدون اسم</span>}</p>
          <p className="text-xs text-gray-500">{o.owner_code}</p>
          <span className="flex flex-wrap gap-1.5 mt-1">
            <Badge label={o.type} color={TYPE_COLOR[o.type] || 'gray'} />
            <Badge label={stageValue(o).replace(':', ' · ')} color={STAGE_COLOR[stageValue(o)] || 'gray'} />
            <Badge label={o.request_status} color={REQUEST_COLOR[o.request_status]} />
          </span>
        </div>
      </div>
      <InfoRow label="رقم التواصل"     value={<PhoneText value={o.phone} />} />
      {o.whatsapp && (
        <div className="flex items-center justify-between py-1.5 border-b border-gray-800 text-xs">
          <span className="text-gray-500">واتساب</span>
          <a
            href={`https://wa.me/${waPhone(o.whatsapp)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 bg-green-600 hover:bg-green-500 text-white font-bold px-2 py-1 rounded-lg transition-colors"
          >
            <MessageCircle size={11}/> <PhoneText value={o.whatsapp} />
          </a>
        </div>
      )}
      <InfoRow label="نوع العقار"      value={o.facts.property_type} />
      <InfoRow label="المساحة"         value={areaText(o)} />
      <InfoRow label="المدينة"         value={o.facts.city} />
      <InfoRow label="الحي"            value={o.facts.neighborhood} />
      <InfoRow label="لوكيشن"          value={isUrl(o.facts.map_url) ? <OutLink href={o.facts.map_url}>فتح الموقع</OutLink> : null} />
      <InfoRow label="رابط الإعلان"    value={isUrl(o.ad_url) ? <OutLink href={o.ad_url}>فتح الإعلان</OutLink> : null} />
      <InfoRow label="مصدر الإعلان"    value={o.ad_source} />
      <InfoRow label="فئة العقار"      value={o.facts.marketing_type} />
      <InfoRow label="فئة الموقع"      value={o.facts.location_category} />
      <InfoRow label="فئة السعر"       value={o.facts.price_category} />
      <InfoRow label="أخصائي البيع"    value={shortName(o.sales_specialist?.full_name)} />
      <InfoRow label="الأوبريشن"       value={shortName(o.sales_employee_owners?.full_name)} />
      <InfoRow label="حالة الحصري"    value={o.exclusive_status} />
      <InfoRow label="حالة الوساطة"   value={o.brokerage_status} />
      <InfoRow label="المجموعة"        value={o.group ? `المجموعة ${o.group}` : null} />
      <InfoRow label="انتهاء الاتفاق" value={o.agreement_end_date} />
      <InfoRow label="ملاحظات"        value={o.notes} />
      </div>
    </Modal>
  );
}

function OwnerProperties({ id, onClose }) {
  const { data, isLoading } = useQuery({
    queryKey: ['owner-props', id],
    queryFn: () => ownersApi.properties(id).then(r => r.data.data),
  });

  return (
    <Modal open onClose={onClose} title={`عقارات ${data?.owner?.name || '...'}`}
      footer={<Btn variant="outline" onClick={onClose}>إغلاق</Btn>}>
      {isLoading ? <Loading /> : (
        <div className="space-y-2">
          <p className="text-xs text-gray-500 mb-3">إجمالي العقارات: {data?.total}</p>
          {data?.properties?.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 p-3 bg-gray-800 rounded-lg">
              <div className="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center text-xs font-bold text-white">{i + 1}</div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-100">{p.name}</p>
                <p className="text-xs text-gray-500 font-mono">{p.property_code}</p>
              </div>
              <Badge label={p.status} color={p.status === 'متاح' ? 'green' : p.status === 'محجوز' ? 'amber' : 'red'} />
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}