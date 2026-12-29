import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FileText, Image as ImageIcon, Search, Stamp, Trash2, UploadCloud, UserPlus, X } from 'lucide-react';
import { bookingsApi } from '../../api/services';
import { Btn, InfoRow, Input, Loading, MoneyInput, PhoneText, Select, formatMoney } from '../../components/ui';
import { shortName } from '../../lib/shortName';
import { bookingImage, bookingPdf, downloadBlob, drawBookingForm } from '../../lib/bookingForm';
import { DetailSection } from './PropertySections';
import useAuthStore from '../../store/authStore';

const PAYMENTS = ['كاش', 'تحويل بنكي', 'شيك', 'شبكة'];
const MAX_MB = 10;
const today = () => new Date().toLocaleDateString('en-CA');
const digits = (v) => String(v || '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/\D/g, '');

// حالة قسم المالية بالفورم. dirty = في شي انكتب ولسا ما انحفظ
export const newBooking = (price) => ({
  customer: null, booking_date: today(), booking_amount: '', buyer_id_number: '', initial_sale_price: price || '', payment_method: 'كاش', file: null, dirty: false,
});
const fromServer = (b) => ({
  customer: b.lead, booking_date: String(b.booking_date).slice(0, 10), booking_amount: b.booking_amount, buyer_id_number: b.buyer_id_number || '',
  initial_sale_price: b.initial_sale_price ?? '', payment_method: b.payment_method || '', file: null, dirty: false,
});

// أول غلط بالحجز، أو null
export const bookingError = (v) => {
  const c = v.customer;
  if (!c) return 'اختار العميل بقسم المالية';
  if (!c.id && !c.operation_employee_id) return 'اختار موظف الأوبريشن للعميل الجديد';
  if (!c.name?.trim() && !c.new_name?.trim()) return 'اكتب اسم العميل بقسم المالية';
  if (!v.booking_date) return 'حدد تاريخ الحجز';
  if (!(Number(v.booking_amount) > 0)) return 'اكتب مبلغ الحجز';
  if (Number(v.initial_sale_price) > 0 && Number(v.booking_amount) > Number(v.initial_sale_price)) return 'مبلغ الحجز أكبر من سعر البيع';
  if (v.buyer_id_number && v.buyer_id_number.length !== 10) return 'رقم الهوية لازم يكون 10 أرقام';
  return null;
};

export const saveBooking = (propertyId, v) => {
  const fd = new FormData();
  const put = (k, x) => { if (x !== null && x !== undefined && x !== '') fd.append(k, x); };
  const c = v.customer;
  if (c.id) put('lead_id', c.id);
  else { put('customer_phone', c.phone); put('operation_employee_id', c.operation_employee_id); }
  put('customer_name', c.new_name?.trim());
  ['booking_date', 'booking_amount', 'buyer_id_number', 'initial_sale_price', 'payment_method'].forEach(k => put(k, v[k]));
  put('id_image', v.file);
  return bookingsApi.save(propertyId, fd);
};

// اختيار العميل: قائمة بتبحث بالاسم أو الجوال. بدون بحث بتعرض المهتمين بالعقار
function CustomerPicker({ propertyId, value, onChange }) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const { data, isFetching } = useQuery({
    queryKey: ['booking-customers', debounced, propertyId],
    queryFn:  () => bookingsApi.customers(debounced, propertyId).then(r => r.data.data),
    enabled:  open,
    placeholderData: keepPreviousData,
  });
  const items = data?.items || [];
  const phone = digits(debounced);
  const canAdd = !isFetching && debounced === q.trim() && !items.length && phone.length >= 8 && phone.length === digits(q).length && !/[^\d\s+()٠-٩-]/.test(q);
  const pick = (c) => { onChange(c); setQ(''); setOpen(false); };

  if (value) return (
    <div className="sm:col-span-2 space-y-3">
      <div>
        <p className="block text-xs font-semibold text-gray-400 tracking-wide mb-1">اسم العميل (المهتم) *</p>
        <div className="flex items-center justify-between gap-2 bg-gray-800 border border-gray-700 rounded-lg px-3 h-[42px]">
          <p className="text-sm text-gray-100 truncate">
            <b>{value.name || (value.id ? 'بدون اسم' : 'عميل جديد')}</b>
            <span className="text-gray-400 mr-2"><PhoneText value={value.phone} /></span>
            {value.lead_code && <span className="text-xs text-gray-500 font-mono mr-2">{value.lead_code}</span>}
          </p>
          <button type="button" title="تغيير العميل" aria-label="تغيير العميل" onClick={() => onChange(null)} className="p-1 text-gray-500 hover:text-red-400"><X size={15} /></button>
        </div>
      </div>
      {!value.name && (
        <div className="rounded-xl border border-dashed border-gray-700 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <p className="sm:col-span-2 text-xs text-gray-400 flex items-center gap-1.5">
            <UserPlus size={13} /> {value.id ? 'هاد الرقم مسجّل بدون اسم. الاسم اللي بتكتبه بينحفظ بملف المهتم.' : 'رقم جديد. العميل بينضاف للمهتمين مع طلب على هالعقار.'}
          </p>
          <Input label="اسم العميل *" value={value.new_name || ''} onChange={e => onChange({ ...value, new_name: e.target.value })} />
          <Input label="رقم الجوال" dir="ltr" value={value.phone} disabled />
          {!value.id && (
            <Select label="موظف الأوبريشن *" value={value.operation_employee_id || ''} onChange={e => onChange({ ...value, operation_employee_id: e.target.value })}
              options={(value.operations || []).map(e => ({ value: String(e.id), label: shortName(e.full_name) }))} />
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="sm:col-span-2 relative" onFocus={() => setOpen(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Input label="اسم العميل (المهتم) *" placeholder="دوّر بالاسم أو رقم الجوال" value={q} onChange={e => { setQ(e.target.value); setOpen(true); }} />
      <Search size={15} className="absolute left-3 bottom-3.5 text-gray-500 pointer-events-none" />
      {open && (
        <div className="absolute z-50 top-full mt-1 inset-x-0 max-h-64 overflow-y-auto rounded-xl border border-gray-700 bg-gray-900 shadow-xl text-sm">
          {debounced.length < 2 && items.length > 0 && <p className="px-3 pt-2 text-[11px] text-gray-500">المهتمين بهالعقار</p>}
          {items.map(c => (
            <button key={c.id} type="button" onMouseDown={e => e.preventDefault()} onClick={() => pick(c)}
              className="w-full text-right px-3 py-2 flex items-center gap-2 border-b border-gray-800 last:border-0 hover:bg-blue-500/15">
              <span className={`flex-1 truncate ${c.name ? 'font-semibold text-gray-100' : 'text-gray-500'}`}>{c.name || 'بدون اسم'}</span>
              <span className="text-gray-400"><PhoneText value={c.phone} /></span>
              <span className="text-[11px] font-mono text-gray-500">{c.lead_code}</span>
            </button>
          ))}
          {!items.length && (canAdd ? (
            <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => pick({ id: null, name: '', phone, operations: data?.operations || [] })}
              className="w-full text-right px-3 py-3 flex items-center gap-2 text-blue-300 font-semibold hover:bg-blue-500/15">
              <UserPlus size={15} /> إضافة عميل جديد برقم <span dir="ltr">{phone}</span>
            </button>
          ) : (
            <p className="px-3 py-2.5 text-xs text-gray-500">{isFetching ? 'جاري البحث...' : debounced.length < 2 ? 'اكتب الاسم أو رقم الجوال' : 'ما في عميل مطابق. اكتب رقم الجوال كامل لإضافته'}</p>
          ))}
        </div>
      )}
    </div>
  );
}

const openIdImage = async (propertyId) => {
  const tab = window.open('', '_blank');
  try {
    const url = URL.createObjectURL((await bookingsApi.idImage(propertyId)).data);
    if (tab) tab.location = url; else window.location.href = url;
  } catch { tab?.close(); toast.error('تعذّر فتح صورة الهوية'); }
};

// إصدار استمارة الحجز من البيانات المحفوظة: معاينة، وبعدها تنزيل PDF أو صورة
function BookingFormIssuer({ propertyId, info }) {
  const [canvas, setCanvas] = useState(null);
  const [src, setSrc]       = useState('');
  const [busy, setBusy]     = useState(false);
  const { booking, property } = info;
  useEffect(() => { setCanvas(null); setSrc(''); }, [info]); // بيانات جديدة: المعاينة القديمة ما بتضل

  const issue = async () => {
    const need = [[booking.lead?.name, 'اسم العميل'], [booking.buyer_id_number, 'رقم الهوية'], [booking.initial_sale_price, 'سعر البيع الأولي'], [booking.payment_method, 'طريقة السداد']]
      .filter(([v]) => !v).map(([, l]) => l);
    if (need.length) { toast.error(`عبّي واحفظ قبل الإصدار: ${need.join('، ')}`); return; }
    const missing = [[property.deed_number, 'رقم السجل العقاري'], [property.neighborhood, 'الحي'], [property.area, 'المساحة']].filter(([v]) => !v).map(([, l]) => l);
    if (missing.length && !confirm(`ناقص من بيانات العقار: ${missing.join('، ')}. الاستمارة رح تطلع بدونها. تكمّل؟`)) return;
    setBusy(true);
    let stampUrl = null;
    try {
      if (info.has_stamp) stampUrl = URL.createObjectURL((await bookingsApi.stamp()).data);
      const c = await drawBookingForm({ booking, property, stampUrl });
      setCanvas(c);
      setSrc(c.toDataURL('image/jpeg', 0.8));
    } catch { toast.error('تعذّر إصدار الاستمارة، حاول مرة تانية'); }
    finally { if (stampUrl) URL.revokeObjectURL(stampUrl); setBusy(false); }
  };
  const save = async (make, ext) => {
    try { downloadBlob(await make(canvas), `استمارة حجز ${property.code || propertyId} - ${booking.lead.name}.${ext}`); }
    catch { toast.error('تعذّر تنزيل الملف'); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Btn type="button" onClick={issue} loading={busy}><FileText size={15} /> إصدار استمارة حجز</Btn>
        {canvas && (
          <>
            <Btn type="button" variant="outline" onClick={() => save(bookingPdf, 'pdf')}><FileText size={15} /> تنزيل PDF</Btn>
            <Btn type="button" variant="outline" onClick={() => save(bookingImage, 'png')}><ImageIcon size={15} /> تنزيل صورة</Btn>
          </>
        )}
      </div>
      {src && <img src={src} alt="معاينة استمارة الحجز" className="w-full max-w-md mx-auto rounded-lg border border-gray-700" />}
    </div>
  );
}

function StampUpload({ has }) {
  const qc = useQueryClient();
  const admin = useAuthStore(s => s.isAdmin());
  const up = useMutation({
    mutationFn: bookingsApi.saveStamp,
    onSuccess: () => { toast.success('تم رفع الختم'); qc.invalidateQueries({ queryKey: ['property-booking'] }); },
  });
  if (!admin) return has ? null : <p className="text-xs text-amber-400">ختم الشركة لسا مش مرفوع، فالاستمارة بتطلع بدونه. الأدمن بيرفعه من هون.</p>;
  return (
    <label className={`inline-flex items-center gap-1.5 text-xs cursor-pointer ${has ? 'text-gray-500 hover:text-gray-300' : 'text-amber-400 font-semibold'} ${up.isPending ? 'opacity-50 pointer-events-none' : ''}`}>
      <Stamp size={14} /> {up.isPending ? 'جاري الرفع...' : has ? 'تغيير ختم الشركة' : 'ارفع ختم الشركة حتى يطلع على الاستمارة (مرة وحدة)'}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
        onChange={e => { const f = e.target.files[0]; if (f) up.mutate(f); e.target.value = ''; }} />
    </label>
  );
}

const useBooking = (propertyId, enabled = true) => useQuery({
  queryKey: ['property-booking', propertyId],
  queryFn:  () => bookingsApi.show(propertyId).then(r => r.data.data),
  enabled:  !!propertyId && enabled,
});

// تاب "المالية" بفورم العقار. القيم محفوظة بالفورم (value) حتى ما تروح مع التنقل بين التابات
export function BookingTab({ propertyId, price, value, onChange }) {
  const qc = useQueryClient();
  const { data: info, isLoading } = useBooking(propertyId);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState('');
  const v = value?.dirty ? value : info?.booking ? fromServer(info.booking) : (value || newBooking(price));
  const set = (patch) => onChange({ ...v, ...patch, dirty: true });

  useEffect(() => {
    if (!v.file) { setPreview(''); return; }
    const url = URL.createObjectURL(v.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [v.file]);

  const pickImage = (file) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast.error('الصورة لازم تكون JPG أو PNG أو WEBP'); return; }
    if (file.size > MAX_MB * 1024 * 1024) { toast.error(`حجم الصورة أكبر من ${MAX_MB}MB`); return; }
    set({ file });
  };
  const refresh = async () => {
    qc.invalidateQueries({ queryKey: ['leads'] });
    await qc.invalidateQueries({ queryKey: ['property-booking', propertyId] });
    onChange(null); // بعد ما توصل البيانات المحفوظة، حتى ما تفضى الخانات للحظة
  };
  const save = async () => {
    const err = bookingError(v);
    if (err) { toast.error(err); return; }
    setSaving(true);
    try { await saveBooking(propertyId, v); await refresh(); toast.success('تم حفظ الحجز'); }
    catch { /* الرسالة بتطلع من client */ } finally { setSaving(false); }
  };
  const cancel = async () => {
    if (!confirm(`إلغاء حجز ${info.booking.lead?.name || 'العميل'} على هالعقار؟`)) return;
    try { await bookingsApi.cancel(propertyId); await refresh(); toast.success('تم إلغاء الحجز'); } catch { /* الرسالة بتطلع من client */ }
  };

  if (propertyId && isLoading) return <Loading />;
  const hasSavedImage = !v.file && info?.booking?.has_id_image && v.customer?.id === info.booking.lead_id;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input type="date" label="تاريخ الحجز *" value={v.booking_date} onChange={e => set({ booking_date: e.target.value })} />
        <MoneyInput label="مبلغ الحجز (ريال) *" value={v.booking_amount} onChange={e => set({ booking_amount: e.target.value })} />
        <CustomerPicker propertyId={propertyId} value={v.customer} onChange={customer => set({ customer })} />
        <Input label="رقم الهوية" dir="ltr" inputMode="numeric" maxLength={10} value={v.buyer_id_number} onChange={e => set({ buyer_id_number: digits(e.target.value) })} />
        <MoneyInput label="سعر البيع الأولي (ريال)" value={v.initial_sale_price} onChange={e => set({ initial_sale_price: e.target.value })} />
        <Select label="طريقة السداد" value={v.payment_method} onChange={e => set({ payment_method: e.target.value })} options={PAYMENTS.map(x => ({ value: x, label: x }))} />
      </div>

      <div className="p-3 rounded-xl border border-gray-700 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-gray-200">صورة هوية العميل</p>
          <div className="flex gap-2">
            {hasSavedImage && <Btn type="button" size="sm" variant="outline" onClick={() => openIdImage(propertyId)}><ImageIcon size={13} /> عرض</Btn>}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-600 text-gray-300 hover:border-blue-500 cursor-pointer">
              <UploadCloud size={13} /> {v.file || hasSavedImage ? 'تغيير' : 'رفع صورة'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => { pickImage(e.target.files[0]); e.target.value = ''; }} />
            </label>
          </div>
        </div>
        {preview ? (
          <div className="relative">
            <img src={preview} alt="صورة الهوية" className="w-full h-40 object-contain rounded-lg bg-gray-800" />
            <button type="button" title="إزالة" aria-label="إزالة الصورة" onClick={() => set({ file: null })} className="absolute top-1 left-1 p-1 rounded-md bg-black/60 text-white hover:bg-red-600"><X size={12} /></button>
          </div>
        ) : <p className="text-xs text-gray-500">{hasSavedImage ? 'الصورة محفوظة.' : `اختيارية — JPG أو PNG أو WEBP لحد ${MAX_MB}MB.`} بيشوفها بس اللي عنده صلاحية على المالية.</p>}
      </div>

      {!propertyId ? (
        <p className="text-xs text-gray-400">الحجز بينحفظ مع العقار لما تضغط "إضافة العقار"، وبعدها بتصدر الاستمارة من تعديل العقار. إذا ما في حجز اترك القسم فاضي.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Btn type="button" variant="success" onClick={save} loading={saving} disabled={saving || !v.dirty}>💾 حفظ الحجز</Btn>
            {info?.booking && <Btn type="button" variant="ghost" className="text-red-400" onClick={cancel}><Trash2 size={14} /> إلغاء الحجز</Btn>}
          </div>
          <div className="border-t border-gray-700 pt-4 space-y-3">
            {info?.booking && !v.dirty
              ? <BookingFormIssuer propertyId={propertyId} info={info} />
              : <p className="text-xs text-gray-400">{info?.booking ? 'في تعديلات على الحجز. احفظها حتى تصدر الاستمارة.' : 'احفظ الحجز حتى تقدر تصدر استمارة الحجز.'}</p>}
            <StampUpload has={info?.has_stamp} />
          </div>
        </>
      )}
    </div>
  );
}

// "المالية" بنافذة تفاصيل العقار
export function BookingDetails({ propertyId }) {
  const allowed = useAuthStore(s => s.can('properties', 'edit') || s.can('finance'));
  const { data: info } = useBooking(propertyId, allowed);
  const b = info?.booking;
  if (!allowed || !b) return null;
  return (
    <>
      <DetailSection title="المالية">
        <InfoRow label="اسم العميل" value={b.lead?.name} />
        <InfoRow label="رقم الجوال" value={b.lead?.phone && <PhoneText value={b.lead.phone} />} />
        <InfoRow label="تاريخ الحجز" value={String(b.booking_date).slice(0, 10)} />
        <InfoRow label="مبلغ الحجز" value={`${formatMoney(b.booking_amount)} ريال`} />
        <InfoRow label="سعر البيع الأولي" value={b.initial_sale_price && `${formatMoney(b.initial_sale_price)} ريال`} />
        <InfoRow label="رقم الهوية" value={b.buyer_id_number} />
        <InfoRow label="طريقة السداد" value={b.payment_method} />
        <InfoRow label="صورة الهوية" value={b.has_id_image ? <button type="button" className="text-blue-400 underline underline-offset-2" onClick={() => openIdImage(propertyId)}>عرض الصورة</button> : 'مش مرفوعة'} />
      </DetailSection>
      <div className="mt-3"><BookingFormIssuer propertyId={propertyId} info={info} /></div>
    </>
  );
}
