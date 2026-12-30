import { ExternalLink } from 'lucide-react';
import { InfoRow, formatArea } from '../../components/ui';
import { isBuilding, hasUnits, isLand } from '../../lib/propertyDescription';
import { shortName } from '../../lib/shortName';
import { RichText } from '../../components/ui/RichText';

// أقسام عرض العقار المشتركة بين صفحة العقارات وطلبات الأخصائي
// تاريخ النشر عمود نصي: القديم محفوظ 2026/11/25 والتقويم بيحفظ 2026-11-25
export const publishISO  = (v) => String(v || '').trim().replace(/\//g, '-');
export const publishDate = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(publishISO(v)); return m ? `${m[3]}/${m[2]}/${m[1]}` : v; };
export const isEmpty   = (v) => v === '' || v === null || v === undefined;
export const isUrl     = (v) => { try { return /^https?:$/.test(new URL(v).protocol); } catch { return false; } };
export const yn = (v) => v ? 'نعم' : 'لا';
export const fmt = (n) => n ? Number(n).toLocaleString('en-US') : '—';

export const PROPERTY_STATUSES = ['متاح', 'محجوز', 'مباع'];
export const PROPERTY_STATUS_COLOR = { 'متاح': 'green', 'محجوز': 'amber', 'مباع': 'red' };

// رابط للعرض — http/https بس، وأي قيمة تانية بتنعرض نص حتى ما تنفتح كسكربت
export function LinkValue({ url }) {
  if (!isUrl(url)) return <span dir="ltr" className="break-all">{url}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" dir="ltr"
      className="inline-flex items-center gap-1 text-blue-400 underline underline-offset-2 hover:text-blue-300 break-all">
      <ExternalLink size={12} className="flex-shrink-0" /> {new URL(url).hostname.replace(/^www\./, '')}
    </a>
  );
}

// قسم بشاشة التفاصيل: عنوان واضح وحقول بعمودين (تنين بكل سطر بنفس ترتيب الفورم)
export function DetailSection({ title, top, children }) {
  return (
    <section className="mt-6">
      <h3 className="text-sm font-bold text-blue-400 border-r-4 border-blue-400 pr-2.5 mb-2">{title}</h3>
      {top}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">{children}</div>
    </section>
  );
}

export function PropertyBasicSection({ p }) {
  return (
    <DetailSection title="معلومات العقار">
      <InfoRow label="اسم العقار"    value={p.name} />
      <InfoRow label="نوع العقار"    value={p.property_type?.name} />
      <InfoRow label="المساحة"       value={formatArea(p) ? `${formatArea(p)} م²` : null} />
      <InfoRow label="المدينة"       value={p.city?.name} />
      <InfoRow label="الحي"          value={p.neighborhood?.name} />
      <InfoRow label="الاستخدام"     value={p.usage_type?.name} />
      <InfoRow label="الكود"         value={p.property_code} />
      <InfoRow label="فئة العقارات"  value={p.marketing_type?.name} />
      <InfoRow label="فئة السعر"     value={p.price_category} />
      <InfoRow label="فئة المواقع"   value={p.location_category} />
      <InfoRow label="رقم القطعة"    value={p.plot_number} />
      <InfoRow label="رقم المخطط"    value={p.plan_number} />
      <InfoRow label="رابط موقع العقار" value={p.map_url && <LinkValue url={p.map_url} />} />
      {p.created_at && <InfoRow label="تاريخ الإضافة" value={publishDate(p.created_at.slice(0, 10))} />}
      <InfoRow label="تاريخ النشر التجريبي" value={publishDate(p.trial_publish_date)} />
      <InfoRow label="سعر البيع"      value={`${fmt(p.listed_price)} ريال`} />
      <InfoRow label="سعر المتر"      value={Number(p.price_per_meter) > 0 ? `${fmt(p.price_per_meter)} ريال/م²` : null} />
      <InfoRow label="الحالة"        value={p.status} />
      {/* الأخصائي ما بيوصله مين أضاف العقار، فالسطر ما بيظهر عنده */}
      {'created_by' in p && <InfoRow label="منشئ العقار" value={shortName(p.created_by?.full_name) || null} />}
    </DetailSection>
  );
}

export function PropertyDetailsSection({ p }) {
  const building = isBuilding(p.property_type?.name);
  const land     = isLand(p.property_type?.name);
  return (
    <>
      <DetailSection title="التفاصيل">
        {!land && <>
          <InfoRow label={building ? 'عدد الغرف بكل شقة' : 'عدد الغرف'} value={p.rooms_count} />
          <InfoRow label={building ? 'عدد الحمامات بكل شقة' : 'عدد الحمامات'} value={p.bathrooms_count} />
          <InfoRow label="عدد الصالات"   value={p.halls_count} />
          <InfoRow label="عدد الأدوار"   value={p.floors_count} />
          <InfoRow label="عمر العقار"    value={p.building_age ? `${p.building_age} سنة` : null} />
          <InfoRow label="موقف سيارات"   value={p.parking} />
          <InfoRow label="مفروش"         value={p.rooms_count !== null ? yn(p.is_furnished) : null} />
          <InfoRow label="مسبح"          value={yn(p.has_pool)} />
          <InfoRow label="حديقة"         value={yn(p.has_garden)} />
          <InfoRow label="مصعد"          value={yn(p.has_elevator)} />
          <InfoRow label="حالة التأجير"  value={p.rental_status} />
          {p.annual_income > 0 && <InfoRow label="الإيراد السنوي" value={`${fmt(p.annual_income)} ريال`} />}
        </>}
        <InfoRow label="عرض الشارع"    value={Number(p.street_width) ? `${Number(p.street_width)} م` : null} />
        {building && <>
          <InfoRow label="عرض الشارع الثاني" value={Number(p.street_width_2) ? `${Number(p.street_width_2)} م` : null} />
          <InfoRow label="عدد الشقق"     value={p.units_count > 1 ? p.units_count : null} />
          <InfoRow label="المطبخ"        value={p.kitchen_type} />
          <InfoRow label="عدادات الكهرباء" value={p.electricity_meters} />
          <InfoRow label="طرق الشراء"    value={p.payment_methods} />
          <InfoRow label="المستندات المتوفرة" value={p.available_documents} />
          {p.rental_status !== 'غير مؤجر' && <InfoRow label="تفاصيل التأجير" value={p.rental_info} />}
          {p.rental_status !== 'غير مؤجر' && <InfoRow label="مدة العقد" value={p.contract_duration} />}
          <InfoRow label="الموقع والخدمات" value={p.nearby_places && <span className="whitespace-pre-line">{p.nearby_places}</span>} />
        </>}
        {land && <>
          <InfoRow label="عرض الشارع الثاني" value={Number(p.street_width_2) ? `${Number(p.street_width_2)} م` : null} />
          <InfoRow label="الأطوال"       value={p.dimensions} />
          <InfoRow label="المستندات المتوفرة" value={p.available_documents} />
          <InfoRow label="الموقع والخدمات" value={p.nearby_places && <span className="whitespace-pre-line">{p.nearby_places}</span>} />
        </>}
        {hasUnits(p.property_type?.name) && <InfoRow label="الموقع والخدمات" value={p.nearby_places && <span className="whitespace-pre-line">{p.nearby_places}</span>} />}
        {p.warranties && <InfoRow label="الضمانات" value={<span className="whitespace-pre-line">{p.warranties}</span>} />}
        <InfoRow label="الاتجاه"       value={p.direction} />
        <InfoRow label="واجهة العقار"  value={p.facade} />
        {!isEmpty(p.latitude) && !isEmpty(p.longitude) && <InfoRow label="الإحداثيات" value={<span dir="ltr">{Number(p.latitude)}, {Number(p.longitude)}</span>} />}
      </DetailSection>
      {p.unit_models?.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-gray-500 mb-1.5">نماذج الوحدات ({p.unit_models.length})</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {p.unit_models.map((m, i) => (
              <div key={i} className="bg-gray-800 rounded-xl p-3 space-y-1">
                <p className="text-sm font-bold text-gray-100">نموذج {m.name || i + 1}{m.floor && <span className="font-normal text-gray-400"> · {m.floor}</span>}</p>
                <p className="text-sm"><span className="font-bold text-blue-400">{Number(m.price) ? `${fmt(m.price)} ريال` : '—'}</span>{Number(m.area) > 0 && <span className="text-gray-400"> · {Number(m.area)} م²</span>}</p>
                {m.contents && <p className="text-xs text-gray-400">{m.contents}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      {p.description && (
        <div className="mt-3">
          <p className="text-xs text-gray-500 mb-1.5">وصف العقار</p>
          <RichText html={p.description} className="text-sm text-gray-300 bg-gray-800 rounded-xl p-3" />
        </div>
      )}
    </>
  );
}
