import letterheadUrl from '../assets/letterhead.jpg';
import { amountInWords } from './amountInWords';

// استمارة حجز عقار: بتنرسم على ورق الشركة (A4 بدقة 200) وبتطلع صورة أو PDF، وكله بالمتصفح.
// الرسم على canvas لأن المتصفح بيشبك الحروف العربية صح
const W = 1654, H = 2339, INK = '#111111';
const SINGULAR = { 'أدوار': 'دور', 'فلل': 'فلة', 'شقق': 'شقة' };
const money = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('image'));
  img.src = src;
});

export async function drawBookingForm({ booking, property, stampUrl }) {
  const [paper, stamp] = await Promise.all([
    loadImage(letterheadUrl), stampUrl ? loadImage(stampUrl) : null,
    ...[400, 700].map(w => document.fonts.load(`${w} 34px Cairo`, 'استمارة 0123')),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, H);
  // الورق أطول شوي من A4: بينقص من فراغ فوق وتحت بدون ما ينمط الشعار
  const paperH = paper.height * (W / paper.width);
  c.drawImage(paper, 0, (H - paperH) / 2, W, paperH);

  c.direction = 'rtl';
  c.fillStyle = c.strokeStyle = INK;
  const font = (size, weight = 400) => { c.font = `${weight} ${size}px Cairo, Arial, sans-serif`; };
  // النص الطويل بيصغر خطه لحد ما يوسع
  const text = (t, x, y, { size = 34, weight = 400, align = 'right', max = 1290 } = {}) => {
    c.textAlign = align;
    for (let s = size; ; s -= 1) {
      font(s, weight);
      if (c.measureText(t).width <= max || s <= 16) break;
    }
    c.fillText(t, x, y);
  };
  const R = 1468;

  text('استمارة حجز عقار', W / 2, 500, { size: 42, weight: 700, align: 'center' });
  const tw = c.measureText('استمارة حجز عقار').width;
  c.fillRect(W / 2 - tw / 2, 518, tw, 3);
  text('معلومات العقار', R, 600);

  const hood = String(property.neighborhood || '').trim();
  const cols = [
    ['العقار', SINGULAR[property.type] || property.type || '—', 160],
    ['الحي', hood ? (/^حي\s/.test(hood) ? hood : `حي ${hood}`) : '—', 220],
    ['رقم التسجيل العقاري', property.deed_number || '—', 310],
    ['المساحة', property.area ? `${/^[\d.,]+$/.test(property.area) ? money(String(property.area).replace(/,/g, '')) : property.area} متر` : '—', 160],
    ['مبلغ الحجز', `${money(booking.booking_amount)} ريال`, 192],
    ['مبلغ البيع', booking.initial_sale_price ? `${money(booking.initial_sale_price)} ريال` : '—', 240],
  ];
  const top = 640, head = 76, row = 92;
  c.lineWidth = 2;
  let x = R;
  for (const [label, value, w] of cols) {
    x -= w;
    c.strokeRect(x, top, w, head);
    c.strokeRect(x, top + head, w, row);
    text(label, x + w / 2, top + 50, { size: 30, weight: 700, align: 'center', max: w - 16 });
    text(value, x + w / 2, top + head + 58, { size: 32, align: 'center', max: w - 16 });
  }

  const [y, m, d] = String(booking.booking_date).slice(0, 10).split('-');
  const amount = Number(booking.booking_amount);
  [
    `استلمنا من المشتري :  ${booking.lead?.name || ''}`,
    `هوية رقم :  ${booking.buyer_id_number}`,
    `مبلغ الحجز الإجمالي وقدره :  ${money(amount)} ريال ( فقط ${amountInWords(amount)} لا غير )`,
    `تاريخ الحجز :  ${d} / ${m} / ${y}`,
    'وذلك مقابل حجز العقار المذكور بالأعلى .',
    `طريقة السداد :  ${booking.payment_method}`,
  ].forEach((t, i) => text(t, R, 910 + i * 78));

  text('* يلتزم المشتري بإتمام شراء العقار خلال 7 أيام عمل ويعتبر مبلغ الحجز غير مسترد حال التراجع عن', R, 1450, { size: 32 });
  text('الشراء بعد مرور 48 ساعة من تاريخ الحجز .', R, 1506, { size: 32 });

  if (stamp) {
    const k = Math.min(500 / stamp.width, 350 / stamp.height);
    c.globalCompositeOperation = 'multiply'; // خلفية الختم البيضا بتختفي
    c.drawImage(stamp, W / 2 - (stamp.width * k) / 2, 1560, stamp.width * k, stamp.height * k);
    c.globalCompositeOperation = 'source-over';
  }
  return canvas;
}

const toBlob = (canvas, type, quality) => new Promise((resolve, reject) =>
  canvas.toBlob(b => (b ? resolve(b) : reject(new Error('blob'))), type, quality));

export const bookingImage = (canvas) => toBlob(canvas, 'image/png');

// PDF من صفحة A4 وحدة فيها الاستمارة كصورة — بدون مكتبة
export async function bookingPdf(canvas) {
  const jpg = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.93)).arrayBuffer());
  const enc = new TextEncoder();
  const chunks = [], offsets = [];
  let size = 0;
  const add = (part) => { const b = typeof part === 'string' ? enc.encode(part) : part; chunks.push(b); size += b.length; };
  const obj = (n, ...parts) => { offsets[n] = size; add(`${n} 0 obj\n`); parts.forEach(add); add('\nendobj\n'); };
  const draw = 'q 595.28 0 0 841.89 0 0 cm /F Do Q';

  add('%PDF-1.4\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</F 4 0 R>>>>/Contents 5 0 R>>');
  obj(4, `<</Type/XObject/Subtype/Image/Width ${canvas.width}/Height ${canvas.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, '\nendstream');
  obj(5, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
  const xref = size;
  add(`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
