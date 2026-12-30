import { shortName } from '../../lib/shortName';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import client from '../../api/client';
import { PageHeader } from '../../components/layout/Layout';
import { Btn, Badge, Card, Modal, Input, Select, ClearableSelect, Table, Tr, Td, Loading } from '../../components/ui';
import { useInterestLevels } from '../../lib/useInterestLevels';
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, Flame, MapPin, Building2, Clock, Calendar, Settings, Timer, Users, Bell, Send, Target } from 'lucide-react';

// ── التبويبات ─────────────────────────────────────────────────
const TABS = [
  { id: 'cities',          label: 'المدن والأحياء',   icon: MapPin      },
  { id: 'prop-types',      label: 'أنواع العقارات',   icon: Building2   },
  { id: 'interest-levels', label: 'درجات الاهتمام',  icon: Flame       },
  { id: 'board-targets',   label: 'أهداف لوحتي',      icon: Target      },
  { id: 'operation-assign', label: 'تخصيص الأوبريشن', icon: Users       },
  { id: 'specialist-assign', label: 'تخصيص الأخصائيين', icon: Users      },
  { id: 'shifts',          label: 'الشفتات',           icon: Clock       },
  { id: 'leave-types',     label: 'أنواع الإجازات',   icon: Calendar    },
  { id: 'perm-durations',  label: 'مدد الإذونات',     icon: Timer       },
  { id: 'attendance',      label: 'إعدادات الدوام',   icon: Settings    },
  { id: 'followup',        label: 'أتمتة المتابعة',   icon: Bell        },
];

// ── الصفحة الرئيسية ──────────────────────────────────────────
export default function SettingsPage() {
  const [tab, setTab] = useState('cities');

  return (
    <div>
      <PageHeader title="الإعدادات" subtitle="إدارة إعدادات النظام العامة" />

      <div className="p-4 sm:p-6">
        <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">

          {/* رأس التبويبات */}
          <div className="flex border-b border-gray-700 overflow-x-auto">
            {TABS.map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 px-4 py-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all border-b-2 -mb-px flex-shrink-0
                  ${tab === t.id
                    ? 'border-blue-500 text-blue-400 bg-blue-500/5'
                    : 'border-transparent text-gray-500 hover:text-gray-300 hover:bg-gray-700/30'
                  }`}
              >
                <t.icon size={14}/>
                {t.label}
              </button>
            ))}
          </div>

          {/* محتوى التبويب */}
          <div className="p-4 sm:p-6">
            {tab === 'cities'         && <TabCities />}
            {tab === 'prop-types'     && <TabPropertyTypes />}
            {tab === 'interest-levels' && <TabInterestLevels />}
            {tab === 'board-targets'  && <TabBoardTargets />}
            {tab === 'operation-assign' && <TabOperationAssignments />}
            {tab === 'specialist-assign' && <TabOperationAssignments kind="specialist" />}
            {tab === 'shifts'         && <TabShifts />}
            {tab === 'leave-types'    && <TabLeaveTypes />}
            {tab === 'perm-durations' && <TabPermissionDurations />}
            {tab === 'attendance'     && <TabAttendanceSettings />}
            {tab === 'followup'       && <TabFollowupAutomation />}
          </div>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// تبويب 1: المدن والأحياء
// ══════════════════════════════════════════════════════════════
function TabCities() {
  const qc = useQueryClient();
  const [showCityForm, setShowCityForm]     = useState(false);
  const [editCity,     setEditCity]         = useState(null);
  const [showNHForm,   setShowNHForm]       = useState(false);
  const [editNH,       setEditNH]           = useState(null);
  const [selectedCity, setSelectedCity]     = useState('');

  // جلب المدن
  const { data: citiesData, isLoading: citiesLoading } = useQuery({
    queryKey: ['cities'],
    queryFn:  () => client.get('/lookups/cities').then(r => r.data),
  });
  const cities = citiesData?.data || [];

  // جلب أحياء المدينة المختارة
  const { data: nhData, isLoading: nhLoading } = useQuery({
    queryKey: ['neighborhoods', selectedCity],
    queryFn:  () => client.get(`/lookups/cities/${selectedCity}/neighborhoods`).then(r => r.data),
    enabled:  !!selectedCity,
  });
  const neighborhoods = nhData?.data || [];

  const invalidateCities = () => qc.invalidateQueries({ queryKey: ['cities'] });
  const invalidateNH     = () => qc.invalidateQueries({ queryKey: ['neighborhoods'] });

  const deleteCityMut = useMutation({
    mutationFn: (id) => client.delete(`/lookups/cities/${id}`),
    onSuccess:  () => { toast.success('تم حذف المدينة'); invalidateCities(); },
    onError:    () => toast.error('فشل الحذف'),
  });

  const deleteNHMut = useMutation({
    mutationFn: (id) => client.delete(`/lookups/neighborhoods/${id}`),
    onSuccess:  () => { toast.success('تم حذف الحي'); invalidateNH(); },
    onError:    () => toast.error('فشل الحذف'),
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

      {/* ── المدن ── */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-gray-200 flex items-center gap-2">
            <MapPin size={14} className="text-blue-400"/> المدن
          </h3>
          <Btn size="sm" onClick={() => { setEditCity(null); setShowCityForm(true); }}>
            <Plus size={12}/> إضافة مدينة
          </Btn>
        </div>

        {citiesLoading ? <Loading /> : cities.length === 0 ? (
          <EmptyState msg="لا توجد مدن مسجّلة" />
        ) : (
          <Table headers={['المدينة', 'الرمز', 'إجراءات']}>
            {cities.map(city => (
              <Tr key={city.id}>
                <Td className="font-semibold text-gray-200">{city.name}</Td>
                <Td className="font-mono text-xs text-blue-400">{city.code || '—'}</Td>
                <Td>
                  <RowActions
                    onEdit={() => { setEditCity(city); setShowCityForm(true); }}
                    onDelete={() => {
                      if (confirm('هل أنت متأكد من حذف المدينة؟')) deleteCityMut.mutate(city.id);
                    }}
                  />
                </Td>
              </Tr>
            ))}
          </Table>
        )}
      </div>

      {/* ── الأحياء ── */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-gray-200 flex items-center gap-2">
            <MapPin size={14} className="text-green-400"/> الأحياء
          </h3>
          <Btn size="sm" onClick={() => { setEditNH(null); setShowNHForm(true); }}>
            <Plus size={12}/> إضافة حي
          </Btn>
        </div>

        {/* فلتر المدينة */}
        <ClearableSelect
          wrapperClassName="mb-4"
          value={selectedCity}
          onChange={e => setSelectedCity(e.target.value)}
          className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 outline-none focus:border-blue-500 transition-colors"
        >
          <option value="">اختر مدينة لعرض أحيائها...</option>
          {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </ClearableSelect>

        {!selectedCity ? (
          <EmptyState msg="اختر مدينة من القائمة أعلاه" />
        ) : nhLoading ? <Loading /> : neighborhoods.length === 0 ? (
          <EmptyState msg="لا توجد أحياء لهذه المدينة" />
        ) : (
          <Table headers={['الحي', 'المدينة', 'إجراءات']}>
            {neighborhoods.map(nh => (
              <Tr key={nh.id}>
                <Td className="font-semibold text-gray-200">{nh.name}</Td>
                <Td className="text-xs text-gray-400">
                  {nh.city?.name || cities.find(c => String(c.id) === selectedCity)?.name || '—'}
                </Td>
                <Td>
                  <RowActions
                    onEdit={() => { setEditNH(nh); setShowNHForm(true); }}
                    onDelete={() => {
                      if (confirm('هل أنت متأكد من حذف الحي؟')) deleteNHMut.mutate(nh.id);
                    }}
                  />
                </Td>
              </Tr>
            ))}
          </Table>
        )}
      </div>

      {/* Modals */}
      {showCityForm && (
        <CityFormModal
          city={editCity}
          onClose={() => { setShowCityForm(false); setEditCity(null); }}
          onSaved={() => { invalidateCities(); setShowCityForm(false); setEditCity(null); }}
        />
      )}
      {showNHForm && (
        <NeighborhoodFormModal
          nh={editNH}
          cities={cities}
          defaultCityId={selectedCity}
          onClose={() => { setShowNHForm(false); setEditNH(null); }}
          onSaved={() => { invalidateNH(); setShowNHForm(false); setEditNH(null); }}
        />
      )}
    </div>
  );
}

function CityFormModal({ city, onClose, onSaved }) {
  const isEdit = !!city;
  const [form, setForm] = useState({ name: city?.name || '', code: city?.code || '' });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const mut = useMutation({
    mutationFn: (d) => isEdit
      ? client.put(`/lookups/cities/${city.id}`, d)
      : client.post('/lookups/cities', d),
    onSuccess: () => { toast.success(isEdit ? 'تم تعديل المدينة' : 'تمت إضافة المدينة'); onSaved(); },
    onError:   (err) => handleFormError(err),
  });

  return (
    <Modal open onClose={onClose} title={isEdit ? 'تعديل مدينة' : 'إضافة مدينة'}
      footer={<FormFooter onSave={() => {
        if (!form.name.trim()) { toast.error('اسم المدينة مطلوب'); return; }
        mut.mutate(form);
      }} loading={mut.isPending} onClose={onClose} />}
    >
      <div className="space-y-4">
        <Input label="اسم المدينة *" value={form.name} onChange={e => set('name', e.target.value)} placeholder="مثال: الرياض" />
        <Input label="الرمز"         value={form.code} onChange={e => set('code', e.target.value.toUpperCase())} placeholder="مثال: RN" />
      </div>
    </Modal>
  );
}

function NeighborhoodFormModal({ nh, cities, defaultCityId, onClose, onSaved }) {
  const isEdit = !!nh;
  const [form, setForm] = useState({
    name:    nh?.name    || '',
    city_id: nh?.city_id || defaultCityId || '',
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const cityOptions = [
    { value: '', label: 'اختر المدينة...' },
    ...cities.map(c => ({ value: String(c.id), label: c.name })),
  ];

  const mut = useMutation({
    mutationFn: (d) => isEdit
      ? client.put(`/lookups/neighborhoods/${nh.id}`, d)
      : client.post('/lookups/neighborhoods', d),
    onSuccess: () => { toast.success(isEdit ? 'تم تعديل الحي' : 'تمت إضافة الحي'); onSaved(); },
    onError:   (err) => handleFormError(err),
  });

  return (
    <Modal open onClose={onClose} title={isEdit ? 'تعديل حي' : 'إضافة حي'}
      footer={<FormFooter onSave={() => {
        if (!form.city_id)      { toast.error('المدينة مطلوبة'); return; }
        if (!form.name.trim())  { toast.error('اسم الحي مطلوب'); return; }
        mut.mutate(form);
      }} loading={mut.isPending} onClose={onClose} />}
    >
      <div className="space-y-4">
        <Select label="المدينة *" value={form.city_id} onChange={e => set('city_id', e.target.value)} options={cityOptions} />
        <Input  label="اسم الحي *" value={form.name} onChange={e => set('name', e.target.value)} placeholder="مثال: حي النزهة" />
      </div>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════
// تبويب 2: أنواع العقارات
// ══════════════════════════════════════════════════════════════
function TabPropertyTypes() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['property-types'],
    queryFn:  () => client.get('/lookups/property-types').then(r => r.data),
  });
  const items = data?.data || [];

  const deleteMut = useMutation({
    mutationFn: (id) => client.delete(`/lookups/property-types/${id}`),
    onSuccess:  () => { toast.success('تم الحذف'); qc.invalidateQueries({ queryKey: ['property-types'] }); },
    onError:    () => toast.error('فشل الحذف'),
  });

  const close = () => { setShowForm(false); setEditItem(null); };

  return (
    <div>
      <SectionHeader label="أنواع العقارات" onAdd={() => { setEditItem(null); setShowForm(true); }} addLabel="إضافة نوع" />

      {isLoading ? <Loading /> : items.length === 0 ? <EmptyState msg="لا توجد أنواع عقارات" /> : (
        <Table headers={['النوع', 'الحالة', 'إجراءات']}>
          {items.map(item => (
            <Tr key={item.id}>
              <Td className="font-semibold text-gray-200">{item.name}</Td>
              <Td>
                <StatusToggle item={item} url={`/lookups/property-types/${item.id}`} payload={{ name: item.name }} queryKey={['property-types']} />
              </Td>
              <Td>
                <RowActions
                  onEdit={() => { setEditItem(item); setShowForm(true); }}
                  onDelete={() => { if (confirm('هل أنت متأكد من الحذف؟')) deleteMut.mutate(item.id); }}
                />
              </Td>
            </Tr>
          ))}
        </Table>
      )}

      {showForm && (
        <PropertyTypeFormModal
          item={editItem}
          onClose={close}
          onSaved={() => { qc.invalidateQueries({ queryKey: ['property-types'] }); close(); }}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// تبويب: درجات الاهتمام
// ══════════════════════════════════════════════════════════════
const LEVEL_COLORS = [['green', 'أخضر'], ['blue', 'كراميل'], ['purple', 'أزرق'], ['amber', 'أصفر'], ['teal', 'تركواز'], ['red', 'أحمر'], ['gray', 'رمادي']];
// هدف بطاقات لوحتي: [المفتاح، الاسم، الشرح]. open حد أعلى والباقي حد أدنى
const BOARD_TARGETS = [
  ['open',    'الطلبات المفتوحة — أعلى نسبة مسموحة', 'أكتر من هاي النسبة أحمر، وأقل أو تساويها أخضر.'],
  ['initial', 'اهتمام أولي',                          'من هاي النسبة وفوق أخضر، وأقل منها أحمر.'],
  ['search',  'طلبات بحث',                           'من هاي النسبة وفوق أخضر، وأقل منها أحمر.'],
  ['handed',  'الطلبات المحوّلة للمبيعات',           'من هاي النسبة وفوق أخضر، وأقل منها أحمر. بتظهر بلوحة الأوبريشن بس.'],
  ['sold',    'البيع وإغلاق الصفقات',                'من هاي النسبة وفوق أخضر، وأقل منها أحمر.'],
];

// أهداف لوحتي (الملاك): كلها حد أدنى
const OWNER_TARGETS = [
  ['owner_contact',  'التواصل',  'الملاك اللي تم التواصل معهم. من هاي النسبة وفوق أخضر، وأقل منها أحمر.'],
  ['owner_approval', 'الموافقة', 'الملاك اللي وصلوا للموافقة أو الإضافة. من هاي النسبة وفوق أخضر، وأقل منها أحمر.'],
  ['owner_added',    'الإضافة',  'الملاك اللي وصلوا للإضافة. من هاي النسبة وفوق أخضر، وأقل منها أحمر.'],
];
const TARGET_GROUPS = [
  ['أهداف بطاقات لوحتي', 'كل نسبة محسوبة من إجمالي طلبات الموظف. الخانة الفاضية = بدون تلوين.', BOARD_TARGETS],
  ['أهداف لوحتي (الملاك)', 'كل نسبة محسوبة من عدد ملاك الموظف. الخانة الفاضية = بدون تلوين.', OWNER_TARGETS],
];

function TabBoardTargets() {
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['board-targets'],
    queryFn:  () => client.get('/lookups/board-targets').then(r => r.data.data),
  });
  const [edits, setEdits] = useState({});
  const val = (k) => edits[k] ?? data?.[k] ?? '';
  const mut = useMutation({
    mutationFn: (d) => client.put('/lookups/board-targets', d),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['board-targets'] }); setEdits({}); toast.success('تم حفظ الأهداف'); },
    onError: handleFormError,
  });
  const save = () => {
    const d = Object.fromEntries([...BOARD_TARGETS, ...OWNER_TARGETS].map(([k]) => [k, val(k) === '' ? null : Number(val(k))]));
    if (Object.values(d).some(v => v !== null && !(v >= 0.1 && v <= 100))) { toast.error('الهدف لازم يكون رقم من 0.1 إلى 100'); return; }
    mut.mutate(d);
  };

  if (isLoading) return <Loading />;
  if (isError) return <p className="text-sm text-red-400">ما قدرنا نجيب الأهداف، حدّث الصفحة</p>;
  return (
    <div className="max-w-4xl space-y-5">
      <div className="grid gap-8 md:grid-cols-2">
        {TARGET_GROUPS.map(([title, about, fields]) => (
          <section key={title} className="space-y-5">
            <div>
              <h3 className="text-sm font-bold text-gray-200">{title}</h3>
              <p className="mt-1 text-xs text-gray-500">{about}</p>
            </div>
            {fields.map(([k, label, hint]) => (
              <div key={k}>
                <Input label={`${label} (%)`} type="number" min="0.1" max="100" step="0.1" value={val(k)} onChange={e => setEdits(x => ({ ...x, [k]: e.target.value }))} />
                <p className="mt-1 text-xs text-gray-500">{hint}</p>
              </div>
            ))}
          </section>
        ))}
      </div>
      <Btn onClick={save} disabled={mut.isPending}>{mut.isPending ? 'جاري الحفظ…' : 'حفظ'}</Btn>
    </div>
  );
}

function TabInterestLevels() {
  const qc = useQueryClient();
  const { levels, isLoading } = useInterestLevels();
  const [form, setForm]         = useState(null);  // { item } — item فاضي للإضافة
  const [removing, setRemoving] = useState(null);
  const refresh = () => Promise.all([['interest-levels'], ['leads'], ['lead'], ['lead-clients']].map(queryKey => qc.invalidateQueries({ queryKey })));

  const orderMut = useMutation({
    mutationFn: (ids) => client.put('/lookups/interest-levels/order', { ids }),
    onSuccess:  refresh,
    onError:    handleFormError,
  });
  const move = (i, by) => {
    const ids = levels.map(l => l.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    orderMut.mutate(ids);
  };

  return (
    <div>
      <SectionHeader label="درجات الاهتمام" onAdd={() => setForm({})} addLabel="إضافة درجة" />
      <p className="text-xs text-gray-500 mb-3">بتظهر بهاد الترتيب بصفحة المهتمين وبلوحتي. تغيير الاسم بيتغيّر عند كل المهتمين اللي عليهم الدرجة.</p>
      {isLoading ? <Loading /> : levels.length === 0 ? <EmptyState msg="لا توجد درجات اهتمام" /> : (
        <Table headers={['الترتيب', 'الدرجة', 'عدد المهتمين', 'الحالة', 'إجراءات']}
              card={{ title: 'الدرجة', foot: ['الترتيب', 'إجراءات'] }}>
          {levels.map((item, i) => (
            <Tr key={item.id}>
              <Td>
                <div className="flex gap-1">
                  <Btn size="sm" variant="ghost" title="لفوق" aria-label={`تقديم ${item.name}`} disabled={i === 0 || orderMut.isPending} onClick={() => move(i, -1)}><ArrowUp size={13} /></Btn>
                  <Btn size="sm" variant="ghost" title="لتحت" aria-label={`تأخير ${item.name}`} disabled={i === levels.length - 1 || orderMut.isPending} onClick={() => move(i, 1)}><ArrowDown size={13} /></Btn>
                </div>
              </Td>
              <Td><Badge label={item.name} color={item.color} /></Td>
              <Td className="tabular-nums">{item.leads_count ?? '—'}</Td>
              <Td><Badge label={item.is_active ? 'ظاهرة' : 'مخفية'} color={item.is_active ? 'green' : 'gray'} /></Td>
              <Td>
                <div className="flex items-center gap-1">
                  <Btn size="sm" variant="ghost" title="تعديل" aria-label={`تعديل ${item.name}`} onClick={() => setForm({ item })}><Pencil size={13} /></Btn>
                  {item.key === 'sold' ? <span className="text-xs text-gray-500">مربوطة بالمبيعات</span> : (
                    <Btn size="sm" variant="ghost" className="hover:text-red-400" title="حذف" aria-label={`حذف ${item.name}`} onClick={() => setRemoving(item)}><Trash2 size={13} /></Btn>
                  )}
                </div>
              </Td>
            </Tr>
          ))}
        </Table>
      )}
      {form && <InterestLevelFormModal item={form.item} onClose={() => setForm(null)} onSaved={() => { refresh(); setForm(null); }} />}
      {removing && <InterestLevelDeleteModal item={removing} others={levels.filter(l => l.id !== removing.id)} onClose={() => setRemoving(null)} onSaved={() => { refresh(); setRemoving(null); }} />}
    </div>
  );
}

function InterestLevelFormModal({ item, onClose, onSaved }) {
  const [form, setForm] = useState({ name: item?.name || '', color: item?.color || 'blue', is_active: item?.is_active ?? true });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const mut = useMutation({
    mutationFn: (d) => item ? client.put(`/lookups/interest-levels/${item.id}`, d) : client.post('/lookups/interest-levels', d),
    onSuccess: () => { toast.success(item ? 'تم التعديل' : 'تمت الإضافة'); onSaved(); },
    onError:   (err) => handleFormError(err),
  });
  return (
    <Modal open onClose={onClose} title={item ? 'تعديل درجة اهتمام' : 'إضافة درجة اهتمام'}
      footer={<FormFooter onSave={() => {
        if (!form.name.trim()) { toast.error('اسم الدرجة مطلوب'); return; }
        mut.mutate(form);
      }} loading={mut.isPending} onClose={onClose} />}>
      <div className="space-y-4">
        <Input label="اسم الدرجة *" value={form.name} maxLength={100} onChange={e => set('name', e.target.value)} placeholder="مثال: اهتمام متوسط" />
        {item?.leads_count > 0 && form.name.trim() !== item.name && <p className="text-xs text-amber-400">الاسم رح يتغيّر عند {item.leads_count} مهتم.</p>}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-gray-400">اللون</p>
          <div className="flex flex-wrap gap-2">
            {LEVEL_COLORS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={form.color === value} onClick={() => set('color', value)}
                className={`rounded-lg border px-2 py-1.5 ${form.color === value ? 'border-blue-500 ring-1 ring-blue-500' : 'border-gray-700 hover:border-gray-500'}`}>
                <Badge label={label} color={value} />
              </button>
            ))}
          </div>
        </div>
        <CheckboxField label="ظاهرة بالقوائم" checked={form.is_active} onChange={v => set('is_active', v)} />
      </div>
    </Modal>
  );
}

function InterestLevelDeleteModal({ item, others, onClose, onSaved }) {
  const [moveTo, setMoveTo] = useState('');
  const mut = useMutation({
    mutationFn: () => client.delete(`/lookups/interest-levels/${item.id}`, { data: { move_to: moveTo || null } }),
    onSuccess: () => { toast.success('تم الحذف'); onSaved(); },
    onError:   (err) => handleFormError(err),
  });
  const used = item.leads_count > 0;
  return (
    <Modal open onClose={onClose} title={`حذف درجة "${item.name}"`}
      footer={<>
        <Btn variant="danger" disabled={mut.isPending || (used && !moveTo)} onClick={() => mut.mutate()}>{used ? 'نقل وحذف' : 'حذف'}</Btn>
        <Btn variant="outline" onClick={onClose}>إلغاء</Btn>
      </>}>
      {used ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-300">في {item.leads_count} مهتم على هاي الدرجة. لأي درجة ينتقلوا؟</p>
          <Select label="ينتقلوا إلى *" value={moveTo} onChange={e => setMoveTo(e.target.value)} options={others.map(l => ({ value: String(l.id), label: l.name }))} />
        </div>
      ) : <p className="text-sm text-gray-300">ما في مهتمين على هاي الدرجة. تأكيد الحذف؟</p>}
    </Modal>
  );
}

function PropertyTypeFormModal({ item, onClose, onSaved }) {
  const isEdit = !!item;
  const [form, setForm] = useState({ name: item?.name || '', is_active: item?.is_active ?? true });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const mut = useMutation({
    mutationFn: (d) => isEdit
      ? client.put(`/lookups/property-types/${item.id}`, d)
      : client.post('/lookups/property-types', d),
    onSuccess: () => { toast.success(isEdit ? 'تم التعديل' : 'تمت الإضافة'); onSaved(); },
    onError:   (err) => handleFormError(err),
  });

  return (
    <Modal open onClose={onClose} title={isEdit ? 'تعديل نوع عقار' : 'إضافة نوع عقار'}
      footer={<FormFooter onSave={() => {
        if (!form.name.trim()) { toast.error('اسم النوع مطلوب'); return; }
        mut.mutate(form);
      }} loading={mut.isPending} onClose={onClose} />}
    >
      <div className="space-y-4">
        <Input label="اسم النوع *" value={form.name} onChange={e => set('name', e.target.value)} placeholder="مثال: شقة" />
        <CheckboxField
          label="نشط"
          checked={form.is_active}
          onChange={v => set('is_active', v)}
        />
      </div>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════
// تبويب: تخصيص الأوبريشن (نوع العقار ↔ موظف الأوبريشن)
// ══════════════════════════════════════════════════════════════
// نفس الجدول لتخصيص الأوبريشن والأخصائيين — الفرق بالـ endpoint والتسميات
const ASSIGN_KINDS = {
  operation: {
    key: 'operation-assignments', role: 'موظف الأوبريشن', title: 'تخصيص موظفي الأوبريشن لأنواع العقارات',
    hint: 'يحدد هذا الجدول مين من موظفي الأوبريشن مسؤول عن كل نوع عقار — قابل للتعديل بالكامل هنا، ويمكن لنفس الموظف أن يُسند إليه أكثر من نوع.',
  },
  specialist: {
    key: 'specialist-assignments', role: 'الأخصائي', title: 'تخصيص الأخصائيين لأنواع العقارات',
    hint: 'وقت تحويل مهتم لأخصائي، النظام بيقترح تلقائياً الأخصائي المسؤول عن نوع عقار المهتم. فيك تحط أكتر من أخصائي لنفس النوع، وأخصائي واحد لأكتر من نوع.',
  },
};

function TabOperationAssignments({ kind = 'operation' }) {
  const cfg = ASSIGN_KINDS[kind];
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: [cfg.key],
    queryFn:  () => client.get(`/lookups/${cfg.key}`).then(r => r.data),
  });
  const items = data?.data || [];

  const deleteMut = useMutation({
    mutationFn: (id) => client.delete(`/lookups/${cfg.key}/${id}`),
    onSuccess:  () => { toast.success('تم الحذف'); qc.invalidateQueries({ queryKey: [cfg.key] }); },
    onError:    () => toast.error('فشل الحذف'),
  });

  return (
    <div>
      <SectionHeader label={cfg.title} onAdd={() => setShowForm(true)} addLabel="إضافة تخصيص" />
      <p className="text-xs text-gray-500 mb-4">{cfg.hint}</p>

      {isLoading ? <Loading /> : items.length === 0 ? <EmptyState msg="لا توجد تخصيصات مضافة بعد" /> : (
        <Table headers={['نوع العقار', cfg.role, 'إجراءات']}>
          {items.map(item => (
            <Tr key={item.id}>
              <Td className="font-semibold text-gray-200">{item.property_type?.name || '—'}</Td>
              <Td className="text-gray-300">{shortName(item.employee?.full_name) || '—'}</Td>
              <Td>
                <Btn size="sm" variant="ghost" onClick={() => { if (confirm('حذف هذا التخصيص؟')) deleteMut.mutate(item.id); }}
                  className="text-red-400 hover:text-red-300 hover:bg-red-500/10">
                  <Trash2 size={12}/>
                </Btn>
              </Td>
            </Tr>
          ))}
        </Table>
      )}

      {showForm && (
        <OperationAssignmentFormModal
          cfg={cfg}
          onClose={() => setShowForm(false)}
          onSaved={() => { qc.invalidateQueries({ queryKey: [cfg.key] }); setShowForm(false); }}
        />
      )}
    </div>
  );
}

function OperationAssignmentFormModal({ cfg = ASSIGN_KINDS.operation, onClose, onSaved }) {
  const [form, setForm] = useState({ employee_id: '', property_type_id: '' });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const { data: employeesData } = useQuery({
    queryKey: ['employees-all'],
    queryFn:  () => client.get('/employees', { params: { per_page: 200, status: 'نشط' } }).then(r => r.data),
  });
  const employees = employeesData?.data?.data || [];

  const { data: typesData } = useQuery({
    queryKey: ['property-types'],
    queryFn:  () => client.get('/lookups/property-types').then(r => r.data),
  });
  const propertyTypes = typesData?.data || [];

  const mut = useMutation({
    mutationFn: (d) => client.post(`/lookups/${cfg.key}`, d),
    onSuccess: () => { toast.success('تمت إضافة التخصيص'); onSaved(); },
    onError:   (err) => handleFormError(err),
  });

  return (
    <Modal open onClose={onClose} title={`إضافة تخصيص — ${cfg.role}`}
      footer={<FormFooter onSave={() => {
        if (!form.employee_id)      { toast.error(`اختر ${cfg.role}`); return; }
        if (!form.property_type_id) { toast.error('اختر نوع العقار'); return; }
        mut.mutate(form);
      }} loading={mut.isPending} onClose={onClose} />}
    >
      <div className="space-y-4">
        <Select label={`${cfg.role} *`} value={form.employee_id} onChange={e => set('employee_id', e.target.value)}
          options={employees.map(e => ({ value: String(e.id), label: shortName(e.full_name) }))} />
        <Select label="نوع العقار *" value={form.property_type_id} onChange={e => set('property_type_id', e.target.value)}
          options={propertyTypes.map(t => ({ value: String(t.id), label: t.name }))} />
      </div>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════
// تبويب 3: الشفتات
// ══════════════════════════════════════════════════════════════
function TabShifts() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['shifts'],
    queryFn:  () => client.get('/lookups/shifts').then(r => r.data),
  });
  const items = data?.data || [];

  const deleteMut = useMutation({
    mutationFn: (id) => client.delete(`/lookups/shifts/${id}`),
    onSuccess:  () => { toast.success('تم الحذف'); qc.invalidateQueries({ queryKey: ['shifts'] }); },
    onError:    () => toast.error('فشل الحذف'),
  });

  const close = () => { setShowForm(false); setEditItem(null); };

  return (
    <div>
      <SectionHeader label="الشفتات" onAdd={() => { setEditItem(null); setShowForm(true); }} addLabel="إضافة شفت" />

      {isLoading ? <Loading /> : items.length === 0 ? <EmptyState msg="لا توجد شفتات مسجّلة" /> : (
        <Table headers={['الشفت', 'البداية', 'النهاية', 'سماح التأخير', 'إجراءات']}>
          {items.map(item => (
            <Tr key={item.id}>
              <Td className="font-semibold text-gray-200">{item.name}</Td>
              <Td className="font-mono text-green-400 text-xs">{(item.start_time || '').slice(0, 5)}</Td>
              <Td className="font-mono text-red-400 text-xs">{(item.end_time   || '').slice(0, 5)}</Td>
              <Td className="text-gray-400 text-xs">{item.late_tolerance_minutes ?? 0} دقيقة</Td>
              <Td>
                <RowActions
                  onEdit={() => { setEditItem(item); setShowForm(true); }}
                  onDelete={() => { if (confirm('هل أنت متأكد من حذف الشفت؟')) deleteMut.mutate(item.id); }}
                />
              </Td>
            </Tr>
          ))}
        </Table>
      )}

      {showForm && (
        <ShiftFormModal
          shift={editItem}
          onClose={close}
          onSaved={() => { qc.invalidateQueries({ queryKey: ['shifts'] }); close(); }}
        />
      )}
    </div>
  );
}

function ShiftFormModal({ shift, onClose, onSaved }) {
  const isEdit = !!shift;
  const [form, setForm] = useState({
    name:                   shift?.name                   || '',
    start_time:             (shift?.start_time  || '').slice(0, 5),
    end_time:               (shift?.end_time    || '').slice(0, 5),
    late_tolerance_minutes: shift?.late_tolerance_minutes ?? 15,
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const mut = useMutation({
    mutationFn: (d) => isEdit
      ? client.put(`/lookups/shifts/${shift.id}`, d)
      : client.post('/lookups/shifts', d),
    onSuccess: () => { toast.success(isEdit ? 'تم تعديل الشفت' : 'تمت إضافة الشفت'); onSaved(); },
    onError:   (err) => handleFormError(err),
  });

  return (
    <Modal open onClose={onClose} title={isEdit ? 'تعديل شفت' : 'إضافة شفت'}
      footer={<FormFooter onSave={() => {
        if (!form.name.trim())  { toast.error('اسم الشفت مطلوب'); return; }
        if (!form.start_time)   { toast.error('وقت البداية مطلوب'); return; }
        if (!form.end_time)     { toast.error('وقت النهاية مطلوب'); return; }
        mut.mutate(form);
      }} loading={mut.isPending} onClose={onClose} />}
    >
      <div className="space-y-4">
        <Input
          label="اسم الشفت *"
          value={form.name}
          onChange={e => set('name', e.target.value)}
          placeholder="مثال: الشفت الصباحي"
        />
        <div className="grid grid-cols-2 gap-4">
          <Input label="وقت البداية *" type="time" value={form.start_time} onChange={e => set('start_time', e.target.value)} />
          <Input label="وقت النهاية *" type="time" value={form.end_time}   onChange={e => set('end_time',   e.target.value)} />
        </div>
        <Input
          label="فترة السماح بالتأخير (دقيقة) *"
          type="number" min="0"
          value={form.late_tolerance_minutes}
          onChange={e => set('late_tolerance_minutes', Number(e.target.value))}
        />
      </div>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════
// تبويب 4: أنواع الإجازات
// ══════════════════════════════════════════════════════════════
function TabLeaveTypes() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['leave-types'],
    queryFn:  () => client.get('/lookups/leave-types').then(r => r.data),
  });
  const items = data?.data || [];

  const deleteMut = useMutation({
    mutationFn: (id) => client.delete(`/lookups/leave-types/${id}`),
    onSuccess:  () => { toast.success('تم الحذف'); qc.invalidateQueries({ queryKey: ['leave-types'] }); },
    onError:    () => toast.error('فشل الحذف'),
  });

  const close = () => { setShowForm(false); setEditItem(null); };

  return (
    <div>
      <SectionHeader label="أنواع الإجازات" onAdd={() => { setEditItem(null); setShowForm(true); }} addLabel="إضافة نوع" />

      {isLoading ? <Loading /> : items.length === 0 ? <EmptyState msg="لا توجد أنواع إجازات" /> : (
        <Table headers={['النوع', 'الرصيد (يوم)', 'طريقة الاحتساب', 'مرفق', 'الحالة', 'إجراءات']}>
          {items.map(item => (
            <Tr key={item.id}>
              <Td className="font-semibold text-gray-200">{item.name}</Td>
              <Td className="font-mono text-center text-blue-400">{item.total_days >= 999 ? '∞' : item.total_days}</Td>
              <Td className="text-xs">
                {item.deduct_from_type_id
                  ? <span className="text-amber-400">بينخصم من رصيد: {items.find(t => t.id === item.deduct_from_type_id)?.name || '—'}</span>
                  : item.prorate
                    ? <span className="text-green-400">بالتناسب لأول سنة</span>
                    : <span className="text-gray-500">رصيد ثابت</span>}
              </Td>
              <Td>
                <Badge
                  label={item.requires_attachment ? 'مطلوب' : 'اختياري'}
                  color={item.requires_attachment ? 'amber' : 'gray'}
                />
              </Td>
              <Td>
                <StatusToggle item={item} url={`/lookups/leave-types/${item.id}`} queryKey={['leave-types']}
                  payload={{ name: item.name, total_days: item.total_days, prorate: !!item.prorate, deduct_from_type_id: item.deduct_from_type_id ?? null, requires_attachment: !!item.requires_attachment }} />
              </Td>
              <Td>
                <RowActions
                  onEdit={() => { setEditItem(item); setShowForm(true); }}
                  onDelete={() => { if (confirm('هل أنت متأكد من الحذف؟')) deleteMut.mutate(item.id); }}
                />
              </Td>
            </Tr>
          ))}
        </Table>
      )}

      {showForm && (
        <LeaveTypeFormModal
          item={editItem}
          allTypes={items}
          onClose={close}
          onSaved={() => { qc.invalidateQueries({ queryKey: ['leave-types'] }); close(); }}
        />
      )}
    </div>
  );
}

function LeaveTypeFormModal({ item, allTypes = [], onClose, onSaved }) {
  const isEdit = !!item;
  const [form, setForm] = useState({
    name:                item?.name                || '',
    total_days:          item?.total_days          ?? 30,
    prorate:             item?.prorate             ?? false,
    deduct_from_type_id: item?.deduct_from_type_id ?? null,
    requires_attachment: item?.requires_attachment ?? false,
    is_active:           item?.is_active           ?? true,
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const mut = useMutation({
    mutationFn: (d) => isEdit
      ? client.put(`/lookups/leave-types/${item.id}`, d)
      : client.post('/lookups/leave-types', d),
    onSuccess: () => { toast.success(isEdit ? 'تم التعديل' : 'تمت الإضافة'); onSaved(); },
    onError:   (err) => handleFormError(err),
  });

  return (
    <Modal open onClose={onClose} title={isEdit ? 'تعديل نوع إجازة' : 'إضافة نوع إجازة'}
      footer={<FormFooter onSave={() => {
        if (!form.name.trim())           { toast.error('الاسم مطلوب'); return; }
        if (!form.total_days || form.total_days < 1) { toast.error('الرصيد الإجمالي مطلوب (أيام)'); return; }
        mut.mutate(form);
      }} loading={mut.isPending} onClose={onClose} />}
    >
      <div className="space-y-4">
        <Input
          label="اسم نوع الإجازة *"
          value={form.name}
          onChange={e => set('name', e.target.value)}
          placeholder="مثال: إجازة سنوية"
        />
        <Input
          label="الرصيد الإجمالي (أيام) *"
          type="number" min="1"
          value={form.total_days}
          onChange={e => set('total_days', Number(e.target.value))}
        />
        <p className="text-xs text-gray-500 -mt-2">999 = بدون حد (مثل الإجازة بدون أجر)</p>

        <Select label="الرصيد" clearable={false}
          value={form.deduct_from_type_id ? String(form.deduct_from_type_id) : ''}
          onChange={e => set('deduct_from_type_id', e.target.value ? Number(e.target.value) : null)}
          options={[
            { value: '', label: 'رصيد مستقل لهالنوع' },
            ...allTypes
              .filter(t => t.id !== item?.id && !t.deduct_from_type_id && t.total_days < 999)
              .map(t => ({ value: String(t.id), label: `بينخصم من رصيد: ${t.name}` })),
          ]} />
        {form.deduct_from_type_id && (
          <p className="text-xs text-amber-400 -mt-2">أيام هالنوع بتنحسب من رصيد النوع المختار (والرصيد المكتوب فوق ما بينستخدم).</p>
        )}

        {!form.deduct_from_type_id && form.total_days < 999 && (
          <div className="rounded-xl border border-gray-700 p-3 space-y-1">
            <CheckboxField label="احتساب بالتناسب للموظف الجديد (أول سنة)"
              checked={form.prorate} onChange={v => set('prorate', v)} />
            <p className="text-xs text-gray-500">
              للي تعاقد خلال السنة: (31/12 − تاريخ التعاقد) × ({form.total_days || 0} ÷ 365)، مقرّب لأقرب نص يوم.
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <CheckboxField
            label="تستلزم مرفقاً"
            checked={form.requires_attachment}
            onChange={v => set('requires_attachment', v)}
          />
          <CheckboxField
            label="نشط"
            checked={form.is_active}
            onChange={v => set('is_active', v)}
          />
        </div>
      </div>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════
// تبويب 5: مدد الإذونات
// ══════════════════════════════════════════════════════════════
function TabPermissionDurations() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['permission-durations'],
    queryFn:  () => client.get('/lookups/permission-durations').then(r => r.data),
  });
  const items = data?.data || [];

  const deleteMut = useMutation({
    mutationFn: (id) => client.delete(`/lookups/permission-durations/${id}`),
    onSuccess:  () => { toast.success('تم الحذف'); qc.invalidateQueries({ queryKey: ['permission-durations'] }); },
    onError:    () => toast.error('فشل الحذف'),
  });

  const close = () => { setShowForm(false); setEditItem(null); };

  return (
    <div>
      <SectionHeader label="مدد الإذونات" onAdd={() => { setEditItem(null); setShowForm(true); }} addLabel="إضافة مدة" />
      <p className="text-xs text-gray-500 mb-4">تظهر هذه الخيارات للموظف عند تقديم طلب إذن جديد.</p>

      {isLoading ? <Loading /> : items.length === 0 ? <EmptyState msg="لا توجد مدد مضافة — أضف مدة أولى" /> : (
        <Table headers={['المدة', 'الترتيب', 'إجراءات']}>
          {items.map(item => (
            <Tr key={item.id}>
              <Td className="font-semibold text-gray-200">{item.name}</Td>
              <Td className="text-center text-gray-500 text-xs">{item.sort_order}</Td>
              <Td>
                <RowActions
                  onEdit={() => { setEditItem(item); setShowForm(true); }}
                  onDelete={() => { if (confirm('هل أنت متأكد من حذف هذه المدة؟')) deleteMut.mutate(item.id); }}
                />
              </Td>
            </Tr>
          ))}
        </Table>
      )}

      {showForm && (
        <PermissionDurationFormModal
          item={editItem}
          onClose={close}
          onSaved={() => { qc.invalidateQueries({ queryKey: ['permission-durations'] }); close(); }}
        />
      )}
    </div>
  );
}

function PermissionDurationFormModal({ item, onClose, onSaved }) {
  const isEdit = !!item;
  const [form, setForm] = useState({
    name:       item?.name       || '',
    sort_order: item?.sort_order ?? 0,
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const mut = useMutation({
    mutationFn: (d) => isEdit
      ? client.put(`/lookups/permission-durations/${item.id}`, d)
      : client.post('/lookups/permission-durations', d),
    onSuccess: () => { toast.success(isEdit ? 'تم التعديل' : 'تمت الإضافة'); onSaved(); },
    onError:   (err) => handleFormError(err),
  });

  return (
    <Modal open onClose={onClose} title={isEdit ? 'تعديل مدة إذن' : 'إضافة مدة إذن'}
      footer={<FormFooter onSave={() => {
        if (!form.name.trim()) { toast.error('اسم المدة مطلوب'); return; }
        mut.mutate(form);
      }} loading={mut.isPending} onClose={onClose} />}
    >
      <div className="space-y-4">
        <Input
          label="اسم المدة *"
          value={form.name}
          onChange={e => set('name', e.target.value)}
          placeholder="مثال: ساعة واحدة"
        />
        <Input
          label="الترتيب في القائمة"
          type="number" min="0"
          value={form.sort_order}
          onChange={e => set('sort_order', Number(e.target.value))}
        />
      </div>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════
// تبويب 6: إعدادات الدوام
// ══════════════════════════════════════════════════════════════
function TabAttendanceSettings() {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    late_tolerance_minutes:    15,
    overtime_multiplier:       1.5,
    deduction_after_late_days: 3,
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const { data, isLoading } = useQuery({
    queryKey: ['attendance-settings'],
    queryFn:  () => client.get('/lookups/attendance-settings').then(r => r.data),
  });

  useEffect(() => {
    if (!data) return;
    const s = data?.data || data;
    setForm({
      late_tolerance_minutes:    s.late_tolerance_minutes    ?? 15,
      overtime_multiplier:       s.overtime_multiplier       ?? 1.5,
      deduction_after_late_days: s.deduction_after_late_days ?? 3,
    });
  }, [data]);

  const mut = useMutation({
    mutationFn: (d) => client.put('/lookups/attendance-settings', d),
    onSuccess:  () => { toast.success('تم حفظ الإعدادات'); qc.invalidateQueries({ queryKey: ['attendance-settings'] }); },
    onError:    () => toast.error('فشل الحفظ'),
  });

  if (isLoading) return <Loading />;

  return (
    <div className="max-w-md space-y-5">
      <h3 className="text-sm font-bold text-gray-200 mb-5">إعدادات الدوام والحضور</h3>

      <Input
        label="فترة السماح بالتأخير (دقيقة)"
        type="number" min="0"
        value={form.late_tolerance_minutes}
        onChange={e => set('late_tolerance_minutes', Number(e.target.value))}
      />
      <Input
        label="معامل حساب الساعة الإضافية"
        type="number" min="1" step="0.1"
        value={form.overtime_multiplier}
        onChange={e => set('overtime_multiplier', Number(e.target.value))}
      />
      <Input
        label="عدد أيام التأخير قبل تطبيق الخصم"
        type="number" min="0"
        value={form.deduction_after_late_days}
        onChange={e => set('deduction_after_late_days', Number(e.target.value))}
      />

      <Btn onClick={() => mut.mutate(form)} loading={mut.isPending}>
        💾 حفظ الإعدادات
      </Btn>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// تبويب: أتمتة المتابعة (ملخص صباحي لكل موظف + تنبيه المدير بالمتأخر)
// ══════════════════════════════════════════════════════════════
function TabFollowupAutomation() {
  const qc = useQueryClient();
  const [form, setForm] = useState(null);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const { data, isLoading } = useQuery({
    queryKey: ['lead-followup'],
    queryFn:  () => client.get('/lead-followup').then(r => r.data.data),
  });

  useEffect(() => {
    if (!data) return;
    const s = data.settings;
    setForm({
      digest_enabled: !!s.digest_enabled,
      alert_enabled:  !!s.alert_enabled,
      send_time:      s.send_time || '09:00',
      overdue_days:   s.overdue_days ?? 3,
    });
  }, [data]);

  const save = useMutation({
    mutationFn: (d) => client.put('/lead-followup', d),
    onSuccess:  () => { toast.success('تم حفظ الإعدادات'); qc.invalidateQueries({ queryKey: ['lead-followup'] }); },
    onError:    (e) => toast.error(e?.response?.data?.message || 'فشل الحفظ'),
  });
  const test = useMutation({
    mutationFn: () => client.post('/lead-followup/test'),
    onSuccess:  (r) => toast.success(r.data.message),
    onError:    (e) => toast.error(e?.response?.data?.message || 'فشل الإرسال'),
  });

  if (isLoading || !form) return <Loading />;
  const p = data.preview;
  const dirty = form.overdue_days !== data.settings.overdue_days;

  return (
    <div className="space-y-6">
      <div className="max-w-xl space-y-4">
        <h3 className="text-sm font-bold text-gray-200">أتمتة المتابعة</h3>
        <p className="text-xs text-gray-400 leading-relaxed">
          كل يوم عمل (مش الجمعة والسبت) بوقت الإرسال: كل موظف بيوصله إشعار بعدد متابعاته المستحقة اليوم والمتأخرة،
          والمدراء (مدير النظام ومين عنده اعتماد المهتمين) بيوصلهم ملخص بالطلبات المتأخرة. الإشعار بيروح كمان عالواتساب إذا مفعّل.
        </p>

        <label className="flex items-start gap-3 bg-gray-900/40 border border-gray-700 rounded-lg p-3 cursor-pointer">
          <input type="checkbox" className="mt-1" checked={form.digest_enabled} onChange={e => set('digest_enabled', e.target.checked)} />
          <span>
            <span className="block text-sm text-gray-200 font-semibold">ملخص صباحي لكل موظف</span>
            <span className="block text-xs text-gray-500">"متابعاتك اليوم: مستحقة 3 — متأخرة 2" مع رابط لصفحة لوحتي</span>
          </span>
        </label>

        <label className="flex items-start gap-3 bg-gray-900/40 border border-gray-700 rounded-lg p-3 cursor-pointer">
          <input type="checkbox" className="mt-1" checked={form.alert_enabled} onChange={e => set('alert_enabled', e.target.checked)} />
          <span>
            <span className="block text-sm text-gray-200 font-semibold">تنبيه المدير بالطلبات المتأخرة</span>
            <span className="block text-xs text-gray-500">عدد الطلبات اللي متابعتها متأخرة أكتر من الأيام المحددة، وعند مين</span>
          </span>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <Input label="وقت الإرسال" type="time" value={form.send_time} onChange={e => set('send_time', e.target.value)} />
          <Input label="متأخر أكتر من (يوم)" type="number" min="1" max="60" value={form.overdue_days}
                 onChange={e => set('overdue_days', Number(e.target.value))} />
        </div>

        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => save.mutate(form)} loading={save.isPending}>💾 حفظ الإعدادات</Btn>
          <Btn variant="ghost" onClick={() => test.mutate()} loading={test.isPending} title="بيبعت الملخص والتنبيه إلك إنت بس">
            <Send size={13}/> جرّب عليّ
          </Btn>
        </div>
        {(data.settings.last_digest_on || data.settings.last_alert_on) && (
          <p className="text-xs text-gray-500">
            آخر ملخص: {data.settings.last_digest_on || '—'} · آخر تنبيه: {data.settings.last_alert_on || '—'}
          </p>
        )}
      </div>

      {/* معاينة: شو رح ينبعت لو الإرسال صار هلق */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-gray-200">معاينة اليوم {dirty && <span className="text-xs text-amber-400 font-normal">(احفظ لتتحدّث المعاينة)</span>}</h3>

        <div className="bg-gray-900/40 border border-gray-700 rounded-lg p-3 text-sm">
          <div className="text-gray-400 text-xs mb-1">تنبيه المدراء ({p.managers.map(m => m.name).join('، ') || 'ما في'})</div>
          <div className="text-gray-200">{p.alert.text || `ما في طلبات متأخرة أكتر من ${p.alert.overdue_days} أيام`}</div>
        </div>

        {p.employees.length === 0 ? (
          <p className="text-xs text-gray-500">ما في موظف عنده متابعات مستحقة اليوم.</p>
        ) : (
          <Table headers={['الموظف', 'مستحقة اليوم', 'متأخرة', 'نص الإشعار']}
              card={{ grid: ['مستحقة اليوم', 'متأخرة'], wide: ['نص الإشعار'] }}>
            {p.employees.map(e => (
              <Tr key={e.employee_id}>
                <Td label="الموظف" className="font-semibold">{e.name}</Td>
                <Td label="مستحقة اليوم">{e.due_today}</Td>
                <Td label="متأخرة"><span className={e.overdue ? 'text-red-400' : ''}>{e.overdue}</span></Td>
                <Td label="نص الإشعار" className="text-xs text-gray-400">{e.text}</Td>
              </Tr>
            ))}
          </Table>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// مكوّنات مساعدة مشتركة
// ══════════════════════════════════════════════════════════════

function SectionHeader({ label, onAdd, addLabel }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h3 className="text-sm font-bold text-gray-200">{label}</h3>
      <Btn size="sm" onClick={onAdd}>
        <Plus size={12}/> {addLabel}
      </Btn>
    </div>
  );
}

function RowActions({ onEdit, onDelete }) {
  return (
    <div className="flex items-center gap-1">
      <Btn size="sm" variant="ghost" onClick={onEdit} title="تعديل">
        <Pencil size={12}/>
      </Btn>
      <Btn size="sm" variant="ghost" onClick={onDelete} title="حذف"
        className="text-red-400 hover:text-red-300 hover:bg-red-500/10">
        <Trash2 size={12}/>
      </Btn>
    </div>
  );
}

function FormFooter({ onSave, loading, onClose }) {
  return (
    <>
      <Btn onClick={onSave} loading={loading}>حفظ</Btn>
      <Btn variant="outline" onClick={onClose}>إلغاء</Btn>
    </>
  );
}

function CheckboxField({ label, checked, onChange }) {
  return (
    <label className="flex items-center gap-3 p-3 bg-gray-900/60 border border-gray-700 rounded-xl cursor-pointer hover:border-gray-600 transition-colors">
      <input
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
        className="w-4 h-4 rounded accent-blue-500"
      />
      <span className="text-sm text-gray-300">{label}</span>
    </label>
  );
}

function EmptyState({ msg }) {
  return (
    <div className="text-center py-10 text-gray-500 text-sm bg-gray-900/30 rounded-xl border border-gray-700/50">
      {msg}
    </div>
  );
}

function handleFormError(err) {
  const errors = err.response?.data?.errors;
  if (errors) Object.values(errors).flat().forEach(e => toast.error(e));
  // client interceptor already shows generic messages
}

// ── مفتاح تشغيل/إيقاف للحالة (نشط / غير نشط) مباشرة من الجدول ──
function StatusToggle({ item, url, payload, queryKey }) {
  const qc = useQueryClient();
  const mut = useMutation({
    mutationFn: () => client.put(url, { ...payload, is_active: !item.is_active }),
    onSuccess:  () => { toast.success(item.is_active ? 'صار غير نشط' : 'صار نشط'); qc.invalidateQueries({ queryKey }); },
    onError:    (err) => toast.error(err.response?.data?.message || 'فشل تغيير الحالة'),
  });
  const on = !!item.is_active;
  return (
    <button type="button" onClick={() => mut.mutate()} disabled={mut.isPending}
      title={on ? 'اضغط للإيقاف' : 'اضغط للتفعيل'}
      className={`inline-flex items-center gap-2 text-xs font-semibold disabled:opacity-50 ${on ? 'text-green-500' : 'text-gray-500'}`}>
      <span dir="ltr" className={`relative inline-block w-9 h-5 rounded-full transition-colors ${on ? 'bg-green-500' : 'bg-gray-600'}`}>
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
      {on ? 'نشط' : 'غير نشط'}
    </button>
  );
}
