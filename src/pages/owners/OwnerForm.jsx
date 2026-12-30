import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useDirections } from '../../lib/useDirections';
import { usePriceCategories } from '../../lib/usePriceCategories';
import { MARKETING_TYPES } from '../../lib/marketingTypes';
import { ownersApi, lookupApi } from '../../api/services';
import { Btn, Modal, Input, Select, Textarea } from '../../components/ui';
import { OwnerStageSteps } from './OwnerStageSteps';
import { REQUEST_STATUSES, stageValue, stagePatch } from './ownerJourney';

// فورم إضافة وتعديل المالك — نفسه بصفحة الملاك وبلوحتي (الملاك)
export const TYPE_COLOR  = { مالك: 'blue', وكيل: 'teal', وسيط: 'purple', مكتب: 'amber', مطور: 'green', مشروع: 'blue' };
export const OWNER_TYPES = Object.keys(TYPE_COLOR);
export const toOptions   = (list) => list.map(v => ({ value: v, label: v }));
const AD_SOURCES = ['واتس اب مكانة', 'تطبيق عقار', 'بيوت', 'حراج', 'لوحة على العقار', 'سوشال ميديا', 'معرفة شخصية'];

// كود المالك بيتولّد بالسيرفر من آخر 4 أرقام بالواتساب — هون بس للمعاينة
const waCodePreview = (n = '') => {
  const d = String(n).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
  return d.length >= 4 ? d.slice(-4) : '';
};

const OWNER_DEFAULTS = {
  name: '', type: 'مالك', phone: '', property_type_id: '', area: '', city_id: '', neighborhood_id: '',
  map_url: '', ad_url: '', ad_source: '', marketing_type_id: '', location_category: '', price_category: '',
  request_status: 'مفتوح', stage: 'تواصل', sales_employee_owners_id: '', notes: '',
};

// كل الحقول إلزامية، ما عدا الاسم والملاحظات. [الحقل، اسمه، اسمه ببيانات عقار المالك]
const REQUIRED_FIELDS = [
  ['phone', 'رقم التواصل'], ['type', 'صفة المعلن'], ['property_type_id', 'نوع العقار', 'property_type'],
  ['area', 'المساحة', 'area'], ['city_id', 'المدينة', 'city'], ['neighborhood_id', 'الحي', 'neighborhood'], ['map_url', 'لوكيشن', 'map_url'],
  ['ad_url', 'رابط الإعلان'], ['ad_source', 'مصدر الإعلان'], ['marketing_type_id', 'فئة العقار', 'marketing_type'],
  ['location_category', 'فئة الموقع', 'location_category'], ['price_category', 'فئة السعر', 'price_category'],
  ['request_status', 'حالة الطلب'], ['stage', 'رحلة البيع'], ['sales_employee_owners_id', 'الأوبريشن'],
];

// self: موظف الأوبريشن اللي بيضيف من لوحته — المالك بيتحدد إله
export default function OwnerForm({ open, onClose, editing, operationOptions, typeOptions, self }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(OWNER_DEFAULTS);
  const [loading, setLoading] = useState(false);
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
    || (k === 'sales_employee_owners_id' && (self || !operationOptions.length));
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
    setTried(false);
    if (!editing) { setForm({ ...OWNER_DEFAULTS, sales_employee_owners_id: self || '' }); return; }
    // حقول الفورم بس، حتى ما ينبعت شي تاني من بيانات المالك
    const own = Object.fromEntries(Object.keys(OWNER_DEFAULTS).map(k => [k, editing[k] ?? OWNER_DEFAULTS[k]]));
    setForm({ ...own, stage: stageValue(editing) });
  }, [open, editing, self]);

  // الرقم ممنوع يتكرر: تنبيه وقت الكتابة، والسيرفر بيرفض الحفظ بكل الأحوال
  const phoneDigits  = String(form.phone || '').replace(/\D/g, '');
  const phoneChanged = !editing || form.phone !== editing.phone;
  const [phoneToCheck, setPhoneToCheck] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setPhoneToCheck(open && phoneChanged && phoneDigits.length >= 8 ? form.phone : ''), 350);
    return () => clearTimeout(t);
  }, [open, form.phone, phoneChanged, phoneDigits.length]);
  const { data: phoneCheck } = useQuery({
    queryKey: ['owner-phone-check', phoneToCheck, editing?.id],
    queryFn:  () => ownersApi.phoneCheck(phoneToCheck, editing?.id).then(r => r.data.data),
    enabled:  !!phoneToCheck,
    staleTime: 0,
  });
  const phoneTaken = phoneToCheck && phoneToCheck === form.phone && phoneCheck?.taken ? phoneCheck.message : '';

  const handleSave = async () => {
    setTried(true);
    const missing = REQUIRED_FIELDS.filter(isMissing).map(f => f[1]);
    if (missing.length) { toast.error(`عبّي الحقول المطلوبة: ${missing.join('، ')}`); return; }
    if (!waCodePreview(form.phone)) { toast.error('رقم التواصل لازم يكون فيه 4 أرقام على الأقل'); return; }
    if (phoneTaken) { toast.error(phoneTaken); return; }
    setLoading(true);
    try {
      const { stage, ...rest } = form;
      const payload = { ...rest, ...stagePatch(stage || 'تواصل'), request_status: rest.request_status || 'مفتوح' };
      // الواتساب بيتبع رقم التواصل، إلا إذا كان محفوظ رقم مختلف من قبل
      if (editing && editing.whatsapp === editing.phone) payload.whatsapp = null;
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

  const code = waCodePreview(form.phone);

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
        <Input label="اسم المعلن" {...field('name')} placeholder="الاسم الكامل" />
        <div className="space-y-1">
          <Input dir="ltr" {...field('phone')} {...(phoneTaken ? { error: phoneTaken } : {})} onChange={e => set('phone', e.target.value.replace(/\s+/g, ''))} placeholder="05xxxxxxxx" />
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
        <Select clearable={false} {...field('request_status')} options={toOptions(REQUEST_STATUSES)} />
        {!self && <Select {...field('sales_employee_owners_id')} options={operationOptions} />}
        <div className="sm:col-span-2"><OwnerStageSteps label="رحلة البيع *" value={form.stage} onChange={v => set('stage', v)} /></div>
        <div className="sm:col-span-2"><Textarea label="ملاحظات" {...field('notes')} /></div>
      </div>
    </Modal>
  );
}
