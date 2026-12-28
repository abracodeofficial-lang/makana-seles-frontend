import { useDirections } from '../../lib/useDirections';
import { shortName } from '../../lib/shortName';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useOpenParam } from '../../lib/useOpenParam';
import { useDetailNav, useNavKeys, navSlideClass } from '../../lib/useDetailNav';
import { DetailNav, NavLoadingBar } from '../../components/ui/DetailNav';
import * as XLSX from 'xlsx';
import { ownersApi, ownerBoardApi } from '../../api/services';
import useAuthStore from '../../store/authStore';
import { PageHeader } from '../../components/layout/Layout';
import {
  PhoneText, Btn, Badge, Table, Tr, Td, Modal, Input, Select,
  Textarea, SearchBox, Avatar, Card, Loading, ErrorMsg, InfoRow, FilterPanel, BreakdownPanel, CountBars,
  InlineSelect,
} from '../../components/ui';
import { Plus, Pencil, Trash2, Building2, Users, Star, MessageCircle, X, Download, CheckCircle, ShieldCheck, Compass, Banknote, ChevronDown, Phone } from 'lucide-react';

const toDateInput = (d) => d ? String(d).slice(0, 10) : '';
const waPhone = (p = '') => { const d = p.replace(/\D/g,''); return d.startsWith('966') ? d : d.startsWith('0') ? '966'+d.slice(1) : '966'+d; };
const todayISO = () => new Date().toISOString().slice(0, 10);

const STATUS_COLOR = { تم: 'green', لا: 'gray', جاري: 'amber', ملغي: 'red' };
const TYPE_COLOR   = { مالك: 'blue', وكيل: 'teal', وسيط: 'purple', مكتب: 'amber', مطور: 'green', مشروع: 'blue' };
const OWNER_TYPES  = Object.keys(TYPE_COLOR);
const DEAL_STATUSES = ['لا', 'جاري', 'تم', 'ملغي'];
const GROUPS = [{ value: 'A', label: 'المجموعة A' }, { value: 'B', label: 'المجموعة B' }, { value: 'C', label: 'المجموعة C' }];

// كرت المالك على الجوال — نفس كرت المهتم: المهم ظاهر دايماً، والباقي لما ينفتح
function OwnerMobileCard({ owner, canEdit, operationOptions, onOpen, onEdit, onProps, onQuick }) {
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
          {owner.type && <span className="ms-auto"><Badge label={owner.type} color={TYPE_COLOR[owner.type] || 'gray'} /></span>}
        </span>
        <span className="mt-2 grid grid-cols-3 gap-3 text-xs">
          <span className="min-w-0">
            <span className="block text-gray-500">الأوبريشن</span>
            <span className="block truncate text-gray-200">{shortName(owner.sales_employee_owners?.full_name) || '—'}</span>
          </span>
          <span className="min-w-0">
            <span className="block text-gray-500">الكود</span>
            <span className="block truncate font-semibold text-blue-400"><bdi dir="ltr">{owner.owner_code}</bdi></span>
          </span>
          <span className="min-w-0">
            <span className="block text-gray-500">العقارات</span>
            <span className="block font-semibold text-gray-200 tabular-nums">{owner.properties_count}</span>
          </span>
        </span>
      </button>

      {open && (
        <div className="border-t border-gray-700 px-3 pb-3">
          <dl className="divide-y divide-gray-800">
            {row('الأوبريشن', <InlineSelect label="الأوبريشن" value={owner.sales_employee_owners_id} options={operationOptions} disabled={!canEdit}
              allowEmpty emptyLabel="غير محدد" onChange={v => onQuick({ sales_employee_owners_id: v })} />)}
            {row('نوع المالك', <InlineSelect label="نوع المالك" value={owner.type} options={OWNER_TYPES} colors={TYPE_COLOR} disabled={!canEdit}
              onChange={v => onQuick({ type: v })} />)}
            {row('الحصري', <InlineSelect label="الحصرية" value={owner.exclusive_status} options={DEAL_STATUSES} colors={STATUS_COLOR} disabled={!canEdit}
              onChange={v => onQuick({ exclusive_status: v })} />)}
            {row('المجموعة', <InlineSelect label="المجموعة" value={owner.group} options={GROUPS} colors={{ A: 'purple', B: 'purple', C: 'purple' }} disabled={!canEdit}
              allowEmpty emptyLabel="بدون مجموعة" onChange={v => onQuick({ group: v })} />)}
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

// الموظف المحدد حالياً لازم يضل ظاهر بالقائمة حتى لو انشال من الفريق
const withCurrent = (options, owner) => {
  const id = owner?.sales_employee_owners_id;
  if (!id || options.some(o => o.value === String(id))) return options;
  return [...options, { value: String(id), label: shortName(owner.sales_employee_owners?.full_name) || `#${id}` }];
};

export default function OwnersPage() {
  const directions = useDirections();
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
  const FILTER_KEYS = ['sales_employee_owners_id', 'exclusive_status', 'property_type_id', 'direction', 'price_range', 'type'];
  const activeFilters = FILTER_KEYS.filter(k => filters[k]).length;
  const hasFilters = activeFilters > 0;
  const clearFilters = () => setFilters(f => ({ date_from: f.date_from, date_to: f.date_to }));

  // تعديل مباشر من الجدول (الصفة / الحصرية / المجموعة)
  const canEdit = useAuthStore(s => s.can)('owners', 'edit');
  const quickMut = useMutation({
    mutationFn: ({ id, ...data }) => ownersApi.update(id, data),
    onSuccess: () => { toast.success('تم الحفظ'); return qc.invalidateQueries({ queryKey: ['owners'] }); },
  });

  const deleteMut = useMutation({
    mutationFn: ownersApi.delete,
    onSuccess: () => { toast.success('تم حذف المالك'); detail.close(); qc.invalidateQueries(['owners']); },
  });

  const stats          = data?.stats            || {};
  const byOwnerType    = data?.by_owner_type    || [];
  const byPropertyType = data?.by_property_type || [];
  const byDirection    = data?.by_direction     || [];
  const byPrice        = data?.by_price         || [];

  // لوحة التوزيع: الفلاتر اللي بتتحكم فيها البوكسات
  const BREAKDOWN = [
    ['property_type_id', 'النوع', () => byPropertyType], ['direction', 'الاتجاه'],
    ['price_range', 'السعر', () => byPrice.map(p => ({ id: p.value, label: p.label }))], ['type', 'نوع المالك'],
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
      const res     = await ownersApi.export({ search, ...filters });
      const records = res.data?.data || [];

      if (!records.length) {
        toast.error('لا توجد بيانات ضمن الفترة المحددة');
        return;
      }

      const rows = records.map(o => ({
        'الكود':            o.owner_code,
        'الاسم':            o.name,
        'نوع المالك':       o.type,
        'الهاتف':           o.phone,
        'المدينة':          o.city?.name || '—',
        'عدد العقارات':     o.properties_count,
        'حالة الحصري':      o.exclusive_status,
        'المجموعة':         o.group || '—',
        'موظف الأوبريشن':   o.sales_employee_owners?.full_name || '—',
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
            <SearchBox value={search} onChange={v => { setSearch(v); setFilters(f => ({ ...f, page: undefined })); }} placeholder="بحث بالاسم أو الكود..." />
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

        {/* ② العدادات — نفس عرض المهتمين، وكل رقم بالداش بورد بيفلتر القائمة */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              ['العقارات المضافة',        stats.properties_added,    Building2,   'text-blue-400'],
              ['العقارات المقبولة',       stats.properties_accepted, CheckCircle, 'text-green-400'],
              ['العقارات المضافة رسمياً', stats.properties_verified, ShieldCheck, 'text-purple-400'],
            ].map(([label, value, Icon, tone]) => (
              <div key={label} className="flex items-center gap-3 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5">
                <Icon size={18} className={`${tone} shrink-0`} />
                <span className="text-sm font-bold text-gray-300">{label}</span>
                <span className={`ms-auto sm:ms-0 text-2xl font-black tabular-nums ${tone}`}>{value ?? '—'}</span>
              </div>
            ))}
          </div>
          <BreakdownPanel title="داش بورد الملاك" storageKey="owners-breakdown-open"
            hint="نوع العقار، الاتجاه، السعر ونوع المالك — اضغط لعرضها"
            active={breakdownActive} onClearAll={clearBreakdown}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 py-3">
              <CountBars icon={<Building2 size={14}/>} title="حسب نوع العقار" items={byPropertyType}
                isActive={i => String(filters.property_type_id) === String(i.id)} onPick={i => toggleF('property_type_id', i.id)} />
              <CountBars icon={<Compass size={14}/>} title="حسب الاتجاه" items={byDirection}
                isActive={i => filters.direction === i.label} onPick={i => toggleF('direction', i.label)} />
              <CountBars icon={<Banknote size={14}/>} title="حسب السعر" items={byPrice}
                isActive={i => filters.price_range === i.value} onPick={i => toggleF('price_range', i.value)} />
              <CountBars icon={<Users size={14}/>} title={`حسب نوع المالك (${stats.total ?? 0})`} items={byOwnerType}
                isActive={i => filters.type === i.label} onPick={i => toggleF('type', i.label)} />
            </div>
          </BreakdownPanel>
        </div>

        {/* ③ الفلاتر */}
        <FilterPanel activeCount={activeFilters} onClear={clearFilters}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <Select label="اسم الأوبريشن" value={filters.sales_employee_owners_id || ''}
              onChange={e => setF('sales_employee_owners_id', e.target.value)} options={operationEmployees} />
            <Select label="الحالة (حصري)" value={filters.exclusive_status || ''} onChange={e => setF('exclusive_status', e.target.value)}
              options={['تم', 'لا', 'جاري', 'ملغي'].map(v => ({ value: v, label: v }))} />
            <Select label="نوع العقار" value={filters.property_type_id || ''} onChange={e => setF('property_type_id', e.target.value)}
              options={byPropertyType.map(t => ({ value: String(t.id), label: t.label }))} />
            <Select label="الاتجاه" value={filters.direction || ''} onChange={e => setF('direction', e.target.value)}
              options={directions} />
            <Select label="سعر العقار" value={filters.price_range || ''} onChange={e => setF('price_range', e.target.value)}
              options={byPrice.map(p => ({ value: p.value, label: p.label }))} />
          </div>
        </FilterPanel>

        {/* Table */}
        <Card title="قائمة الملاك">
          {/* الجوال: كروت مختصرة بتفتح بالضغط — الشاشات الأكبر: الجدول */}
          <div className="sm:hidden p-2.5 space-y-2.5">
            {data?.data?.data?.map(owner => (
              <OwnerMobileCard key={owner.id} owner={owner} canEdit={canEdit} operationOptions={withCurrent(operationEmployees, owner)}
                onOpen={() => detail.open(owner.id)}
                onProps={() => setShowProps(owner.id)}
                onEdit={() => { setEditing(owner); setShowForm(true); }}
                onQuick={patch => quickMut.mutateAsync({ id: owner.id, ...patch })} />
            ))}
          </div>
          <div className="hidden sm:block">
          <Table headers={['الكود','اسم المالك','الأوبريشن','نوع المالك','الهاتف','العقارات','حصري','المجموعة','']}>
            {data?.data?.data?.map(owner => (
              <Tr key={owner.id} onClick={() => detail.open(owner.id)}>
                <Td className="text-xs font-semibold whitespace-nowrap"><bdi dir="ltr">{owner.owner_code}</bdi></Td>
                <Td>
                  <div className="flex items-center gap-2">
                    <Avatar name={owner.name} size="sm" />
                    <span className="block max-w-[220px] truncate font-semibold text-gray-100" title={owner.name || undefined}>{owner.name || <span className="text-gray-500 font-normal">بدون اسم</span>}</span>
                  </div>
                </Td>
                <Td>
                  <InlineSelect label="الأوبريشن" value={owner.sales_employee_owners_id} options={withCurrent(operationEmployees, owner)} disabled={!canEdit}
                    allowEmpty emptyLabel="غير محدد" onChange={v => quickMut.mutateAsync({ id: owner.id, sales_employee_owners_id: v })} />
                </Td>
                <Td>
                  <InlineSelect label="نوع المالك" value={owner.type} options={OWNER_TYPES} colors={TYPE_COLOR} disabled={!canEdit}
                    onChange={v => quickMut.mutateAsync({ id: owner.id, type: v })} />
                </Td>
                <Td className="text-xs text-gray-400">
                  <span className="flex items-center gap-2">
                    <span className="flex-1"><PhoneText value={owner.phone || owner.whatsapp} /></span>
                    {(owner.whatsapp || owner.phone) && (
                      <a href={`https://wa.me/${waPhone(owner.whatsapp || owner.phone)}`} target="_blank" rel="noopener noreferrer" title="واتساب المالك" aria-label="واتساب المالك"
                        onClick={e => e.stopPropagation()} className="shrink-0 rounded-lg bg-green-600 hover:bg-green-500 text-white p-1.5 transition-colors"><MessageCircle size={13} /></a>
                    )}
                  </span>
                </Td>
                <Td>
                  <button onClick={e => { e.stopPropagation(); setShowProps(owner.id); }}
                    className="text-blue-400 hover:text-blue-300 text-xs font-semibold flex items-center gap-1">
                    <Building2 size={13}/> {owner.properties_count}
                  </button>
                </Td>
                <Td>
                  <InlineSelect label="الحصرية" value={owner.exclusive_status} options={DEAL_STATUSES} colors={STATUS_COLOR} disabled={!canEdit}
                    onChange={v => quickMut.mutateAsync({ id: owner.id, exclusive_status: v })} />
                </Td>
                <Td>
                  <InlineSelect label="المجموعة" value={owner.group} options={GROUPS} colors={{ A: 'purple', B: 'purple', C: 'purple' }} disabled={!canEdit}
                    allowEmpty emptyLabel="بدون مجموعة" onChange={v => quickMut.mutateAsync({ id: owner.id, group: v })} />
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

      <OwnerForm open={showForm} onClose={() => setShowForm(false)} editing={editing} operationOptions={withCurrent(operationEmployees, editing)} />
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

const OWNER_DEFAULTS = {
  name: '', type: 'مالك', phone: '', whatsapp: '', address: '',
  sales_employee_owners_id: '', exclusive_status: 'لا', brokerage_status: 'لا', group: '',
  photo_status: 'جديد', design_status: 'جديد',
  video_status: 'جديد', publishing_status: 'جديد', notes: '',
};

function OwnerForm({ open, onClose, editing, operationOptions }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(OWNER_DEFAULTS);
  const [loading, setLoading] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => {
    if (open) {
      setForm(editing ? {
        ...OWNER_DEFAULTS,
        ...editing,
        price_update_date:  toDateInput(editing.price_update_date),
        agreement_end_date: toDateInput(editing.agreement_end_date),
      } : OWNER_DEFAULTS);
    }
  }, [open, editing]);

  const handleSave = async () => {
    if (!waCodePreview(form.whatsapp)) {
      toast.error(form.whatsapp ? 'رقم الواتساب لازم يكون فيه 4 أرقام على الأقل' : 'رقم الواتساب مطلوب');
      return;
    }
    setLoading(true);
    try {
      if (editing) await ownersApi.update(editing.id, form);
      else         await ownersApi.create(form);
      toast.success(editing ? 'تم التحديث' : 'تم إضافة المالك');
      qc.invalidateQueries(['owners']);
      onClose();
    } catch (err) {
      const errors = err.response?.data?.errors;
      if (errors) Object.values(errors).flat().forEach(e => toast.error(e));
    } finally { setLoading(false); }
  };

  const typeOpts   = ['مالك','وكيل','وسيط','مكتب','مطور','مشروع'].map(v => ({ value: v, label: v }));
  const statusOpts = ['تم','لا','جاري','ملغي'].map(v => ({ value: v, label: v }));
  const mediaOpts  = ['جديد','تم','جاري','معلق','ملغي'].map(v => ({ value: v, label: v }));
  const groupOpts  = ['A','B','C'].map(v => ({ value: v, label: `المجموعة ${v}` }));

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
        <Input  label="اسم المالك"        value={form.name}  onChange={e => set('name', e.target.value)} placeholder="الاسم الكامل" />
        <Select label="نوع المالك *"         value={form.type}  onChange={e => set('type', e.target.value)} options={typeOpts} />
        <Input dir="ltr"  label="رقم الهاتف *"         value={form.phone}     onChange={e => set('phone', e.target.value.replace(/\s+/g, ''))} placeholder="05xxxxxxxx" />
        <div className="space-y-1">
          <Input dir="ltr"  label="رقم الواتساب *"       value={form.whatsapp || ''} onChange={e => set('whatsapp', e.target.value.replace(/\s+/g, ''))} placeholder="05xxxxxxxx" />
          {!editing && (
            <p className="text-xs text-gray-500">
              كود المالك: {waCodePreview(form.whatsapp)
                ? <b className="text-blue-300 font-mono">{waCodePreview(form.whatsapp)}</b>
                : 'بيتولّد تلقائياً من آخر 4 أرقام بالواتساب'}
            </p>
          )}
        </div>
        <Select label="حالة الحصري"          value={form.exclusive_status}  onChange={e => set('exclusive_status', e.target.value)}  options={statusOpts} />
        <Select label="حالة الوساطة"         value={form.brokerage_status}  onChange={e => set('brokerage_status', e.target.value)}  options={statusOpts} />
        <Input  label="تاريخ تحديث السعر"    value={form.price_update_date || ''}    onChange={e => set('price_update_date', e.target.value)}    type="date" />
        <Input  label="تاريخ انتهاء الاتفاق" value={form.agreement_end_date || ''}   onChange={e => set('agreement_end_date', e.target.value)}   type="date" />
        <Select label="المجموعة"             value={form.group || ''}       onChange={e => set('group', e.target.value)}             options={groupOpts} />
        <Select label="اسم الأوبريشن"        value={form.sales_employee_owners_id || ''} onChange={e => set('sales_employee_owners_id', e.target.value)} options={operationOptions} />
        <Select label="حالة التصوير"         value={form.photo_status}      onChange={e => set('photo_status', e.target.value)}      options={mediaOpts} />
        <Select label="حالة التصميم"         value={form.design_status}     onChange={e => set('design_status', e.target.value)}     options={mediaOpts} />
        <Select label="حالة الفيديو"         value={form.video_status}      onChange={e => set('video_status', e.target.value)}      options={mediaOpts} />
        <Select label="حالة النشر"           value={form.publishing_status} onChange={e => set('publishing_status', e.target.value)} options={mediaOpts} />
        <div className="sm:col-span-2">
          <Input label="العنوان" value={form.address || ''} onChange={e => set('address', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <Textarea label="ملاحظات" value={form.notes || ''} onChange={e => set('notes', e.target.value)} />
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
          <Badge label={o.type} color={TYPE_COLOR[o.type] || 'gray'} />
        </div>
      </div>
      <InfoRow label="الهاتف"          value={<PhoneText value={o.phone} />} />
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
      <InfoRow label="المدينة"         value={o.city?.name} />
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