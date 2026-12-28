// توليد وصف العقار من حقوله، ومزامنته معها: كل سطر بالقالب إله مفتاح، ولما يتغيّر حقل بيتبدّل سطره بس.
// القوالب حسب نوع العقار: العمارة، والأرض، والأدوار والفلل والشقق والتاون هاوس (قالب واحد)، وأي نوع جديد بينضاف على TEMPLATES
const OPENING = 'من مكانة العقارية اخترنا لك هذه الفرصة';
const CONTACT = '0539063687';

export const PAYMENT_OPTIONS  = ['كاش', 'تمويل بنكي'];
export const DOCUMENT_OPTIONS = ['صك مستقل', 'رخصة بناء', 'عقود الايجار', 'شهادة إتمام بناء'];
export const LAND_DOCUMENT_OPTIONS = ['صك مستقل', 'رخصة بناء'];
export const splitList  = (s) => String(s || '').split(/[،,]/).map(x => x.trim()).filter(Boolean);
export const toggleList = (s, v, order) => {
  const on = splitList(s), next = on.includes(v) ? on.filter(x => x !== v) : [...on, v];
  return next.sort((a, b) => order.indexOf(a) - order.indexOf(b)).join('، ');
};

const num   = (v) => { const n = Number(String(v ?? '').replace(/,/g, '')); return n > 0 ? n : 0; };
const money = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
// 650000 → "650 ألف"، وأي مبلغ مش مدوّر بينكتب كامل
const shortMoney = (n) => (n < 1_000_000 && n % 1000 === 0 ? `${n / 1000} ألف` : `${money(n)} ريال`);
const count = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);

const hoodOf  = (p) => (p.neighborhood ? (/^حي\s/.test(p.neighborhood) ? p.neighborhood : `حي ${p.neighborhood}`) : '');
// المدن بالنظام مناطق (شمال الرياض)، والإعلان بيكتب المدينة بس
const cityOf  = (p) => p.city?.replace(/^(شمال|جنوب|شرق|غرب|وسط)\s+(?=الرياض)/, '');
const listOf  = (prefix, items, mark) => items.map((x, i) => [`${prefix}${i}`, `${mark}${x}`]);
const linesOf = (text) => String(text || '').split('\n').map(x => x.trim()).filter(Boolean);
const places  = (p) => linesOf(p.nearby_places);
const heading = (p, name) => ['', '', [['opening', OPENING], ['title', [name, hoodOf(p), p.code && `كود ${p.code}`].filter(Boolean).join(' - ')]]];
const docs    = (p) => ['docs', '✦ المستندات المتوفرة', splitList(p.available_documents).map(d => [`doc:${d}`, `▪️${d}`])];
const closing = (price) => [
  ['', '', [
    ['price', price && `💵 | سعر البيع : ${price}`],
    ['contact', `📲 | للاستفسار او الحجز التواصل معنا على واتساب ( ${CONTACT} )`],
  ]],
  ['', '', [
    ['trust', '❇️ | ثقة عملاؤنا مصدر تميزنا .'],
    ['proof', 'يمكنك الاطلاع على كافة المستندات والتحقق من صحتها حال اثبات الجدية'],
  ]],
  ['', '', [
    ['promise', '✦ من مكانة ننتقي لك أفضل العقارات مع الملاك مباشرة ونقدمها لك بموثوقية واحترافية وتجربة اسهل.'],
    ['follow', 'ـــ تابعنا على حساباتنا في منصات التواصل الاجتماعي وقناتنا على الواتساب ليصلك احدث الفرص العقارية'],
  ]],
];

const building = (p) => {
  const hood    = hoodOf(p);
  const streets = [p.street_width, p.street_width_2].map(num).filter(Boolean).map(w => `${w}م`).join(' - ');
  const facing  = (splitList(p.facade).join(' ') || p.direction || '').replace(/ية(?=\s|$)/g, 'ي');
  const unit    = [
    num(p.rooms_count) && count(num(p.rooms_count), 'غرفة واحدة', 'غرفتين', 'غرف', 'غرفة'),
    num(p.bathrooms_count) && count(num(p.bathrooms_count), 'دورة مياه', 'دورتين مياه', 'دورات مياه', 'دورة مياه'),
    p.kitchen_type && `مطبخ ${p.kitchen_type}`,
  ].filter(Boolean).join(' - ');
  const rented  = p.rental_status === 'مؤجر' ? 'مؤجرة' : p.rental_status === 'جزئي' ? 'مؤجرة جزئياً' : '';
  const pay     = splitList(p.payment_methods).join(' - ');

  // كل قسم: [مفتاح العنوان، العنوان، الأسطر]. القسم اللي بدون أسطر ما بيظهر، وسطر فاضي بين الأقسام
  return [
    heading(p, p.name),
    ['about', `✦ ${p.name || 'عمارة للبيع'}`, [
      ['place', [hood, p.city].filter(Boolean).join(' - ')],
      ['usage', p.usage],
      ['area', num(p.total_area_text) && `المساحة : ${num(p.total_area_text)}م`],
    ]],
    ['parts', '✦ مكونات العمارة', [
      ['floors', num(p.floors_count) && `عدد الأدوار: ${num(p.floors_count)}`],
      ['units', num(p.units_count) > 1 && `عدد الشقق: ${num(p.units_count)}`],
      ['unit', unit && `(كل شقة مكونة من ${unit})`],
    ]],
    ['', '', [
      ['street', (streets || facing) && `▪️${streets ? `واجهة شارع عرض ${streets}` : 'واجهة'}${facing ? ` (اتجاه ${facing})` : ''}`],
      ['rent', rented && `▪️${[rented, p.rental_info?.trim(), p.contract_duration?.trim() && `لمدة ${p.contract_duration.trim()}`, num(p.annual_income) && `الايجار السنوي ${shortMoney(num(p.annual_income))}`].filter(Boolean).join(' ')}`],
      ['meters', num(p.electricity_meters) && `▪️عدد عدادات الكهرباء (${num(p.electricity_meters)})`],
      ['age', num(p.building_age) && `▪️عمر العمارة ${count(num(p.building_age), 'سنة', 'سنتين', 'سنوات', 'سنة')}`],
      ['pay', pay && `▪️امكانية الشراء عبر (${pay})`],
    ]],
    ['services', '✦ الموقع والخدمات', listOf('service', places(p), '📍 ')],
    docs(p),
    ...closing(num(p.listed_price) && `${money(num(p.listed_price))} ريال`),
  ];
};

const LAND_USAGE = { 'سكني': 'سكنية', 'تجاري': 'تجارية', 'سكني تجاري': 'سكنية تجارية', 'زراعي': 'زراعية' };
// "14.33*25" → "14.33 م * 25 م"، وأي كتابة تانية بتضل زي ما هي
const sides = (v) => {
  const m = /^([\d.,]+)\s*م?\s*[*x×]\s*([\d.,]+)\s*م?$/i.exec(String(v || '').trim());
  return m ? `${m[1]} م * ${m[2]} م` : String(v || '').trim();
};
// سعر الأرض بينكتب بالنظام للمتر (6200). ولو انكتب السعر كامل بينقسم على المساحة
const landMeterPrice = (p) => {
  const price = num(p.listed_price), area = num(p.total_area_text);
  return price < 100_000 ? price : area ? Math.round(price / area) : 0;
};

const land = (p) => {
  const usage   = LAND_USAGE[p.usage];
  const name    = p.name || 'أرض للبيع';
  const title   = usage && !name.includes(usage) ? name.replace(/^([أا]رض)(?=\s|$)/, `$1 ${usage}`) : name;
  const facing  = splitList(p.facade).join(' ') || p.direction || '';
  const streets = [p.street_width, p.street_width_2].map(num).filter(Boolean).map(w => `${w} م`).join(' - ');
  const meter   = landMeterPrice(p);

  return [
    heading(p, title),
    ['about', `✦ ${name}`, [
      ['place', [hoodOf(p), cityOf(p)].filter(Boolean).join(' - ')],
      ['usage', p.usage],
      ['area', num(p.total_area_text) && `المساحة : ${num(p.total_area_text)} م`],
    ]],
    ['details', '✦ تفاصيل العقار', [
      ['facing', facing && `▪️واجهة ${facing}`],
      ['street', streets && `▪️عرض الشارع ${streets}`],
      ['sides', sides(p.dimensions) && `▪️الاطوال : ${sides(p.dimensions)}`],
    ]],
    ['services', '✦ الموقع والخدمات', listOf('service', places(p), '📍')],
    docs(p),
    ...closing(meter && `${meter} ريال للمتر`),
  ];
};

export const FLOOR_OPTIONS = ['الدور الأرضي', 'الدور الأول', 'الدور الثاني', 'الدور الثالث', 'الملحق'];
export const isModelFilled = (m) => ['area', 'floor', 'contents', 'price'].some(k => String(m?.[k] ?? '').trim() && String(m[k]) !== '0');
// أقل وأعلى قيمة: "من X إلى Y"، أو القيمة لحالها إذا وحدة
const range = (values, unit, show) => {
  const all = values.map(num).filter(Boolean);
  if (!all.length) return null;
  const min = Math.min(...all), max = Math.max(...all);
  return { min, single: min === max, text: min === max ? `${show(min)} ${unit}` : `من ${show(min)} ${unit} إلى ${show(max)} ${unit}` };
};

// مشروع بنماذج وحدات: أدوار، فلل، شقق، تاون هاوس
const units = (p) => {
  const models = (Array.isArray(p.unit_models) ? p.unit_models : []).filter(isModelFilled);
  // بدون نماذج: السعر والمساحة من معلومات العقار
  const prices = range(models.map(m => m.price), 'ريال', money) || range([p.listed_price], 'ريال', money);
  const areas  = range(models.map(m => m.area), 'م', String) || range([p.total_area_text], 'م', String);
  const model  = (m, i) => {
    const price = num(m.price) && `السعر: ${money(num(m.price))} ريال`;
    const text  = [m.contents?.trim() && `مكونة من ${m.contents.trim()}`, price].filter(Boolean).join(' = ');
    return [
      [`model${i}`, `▪️ ${[`نموذج ${String(m.name || '').trim()}`.trim(), num(m.area) && `المساحة ${num(m.area)} م`, m.floor?.trim() && `(${m.floor.trim()})`].filter(Boolean).join(' ')}`],
      [`contents${i}`, text && `(${text})`],
    ];
  };

  return [
    heading(p, p.name || 'وحدات للبيع'),
    ['about', `✦ ${p.name || 'وحدات للبيع'}`, [['place', [hoodOf(p), cityOf(p)].filter(Boolean).join(' – ')]]],
    ['', '', [['prices', prices && `💵 ${prices.single ? 'السعر' : 'الأسعار'} ${prices.text}`]]],
    ['', '', [['areas', areas && `📐 ${areas.single ? 'المساحة' : 'المساحات'} ${areas.text}`]]],
    ...models.map((m, i) => [i ? '' : 'models', i ? '' : '✦ تفاصيل الوحدات المتاحة', model(m, i)]),
    ['features', '✦ مميزات المشروع', listOf('feature', p.features_list || [], '▪️ ')],
    ['services', '✦ الموقع والخدمات', listOf('service', places(p), '📍 ')],
    ['warranties', '✦ الضمانات', listOf('warranty', linesOf(p.warranties), '▪️ ')],
    ['', '', [['price', prices && `💵 | ${prices.single ? 'السعر:' : 'الأسعار تبدأ من:'} ${money(prices.min)} ريال (غير شامل السعي)`]]],
    ['', '', [['contact', `📲 | للاستفسار أو الحجز التواصل معنا على واتساب (${CONTACT})`]]],
    ['', '', [
      ['trust', '❇️ | ثقة عملاؤنا مصدر تميزنا'],
      ['proof', 'يمكنك الاطلاع على كافة المستندات والتحقق من صحتها حال إثبات الجدية.'],
    ]],
    ['', '', [['promise', '✦ من مكانة ننتقي لك أفضل العقارات مع الملاك مباشرة، ونقدمها لك بموثوقية واحترافية وتجربة أسهل.']]],
    ['', '', [['follow', 'تابعنا على حساباتنا في منصات التواصل الاجتماعي وقناتنا على الواتساب ليصلك أحدث الفرص العقارية.']]],
  ];
};

const TEMPLATES = [[/عمار/, building], [/^\s*(أرض|ارض|أراض|اراض)/, land], [/^\s*(أدوار|ادوار|دور|فلل|فل[ةه]|فيل|شق|تاون)/, units]];
export const hasUnits = (type) => TEMPLATES[2][0].test(type || '');
export const isLand = (type) => TEMPLATES[1][0].test(type || '');
export const hasTemplate = (type) => TEMPLATES.some(([re]) => re.test(type || ''));
export const isBuilding = (type) => /عمار/.test(type || '');

// أسطر القالب: [{ key, text, gap }] — gap يعني قبله سطر فاضي. null إذا النوع ما إله قالب
export function descriptionLines(type, p) {
  const template = TEMPLATES.find(([re]) => re.test(type || ''))?.[1];
  if (!template) return null;
  const out = [];
  template(p).forEach(([key, title, rows], i) => {
    const lines = rows.filter(([, text]) => text).map(([k, text]) => ({ key: k, text }));
    if (!lines.length) return;
    if (title) lines.unshift({ key, text: title });
    lines[0].gap = i > 0;
    out.push(...lines);
  });
  return out;
}

const clean = (s) => s.replace(/\s+/g, ' ').trim();
const paragraph = (doc, text) => { const p = doc.createElement('p'); p.textContent = text; return p; };

export function linesToHtml(lines) {
  const doc = document.implementation.createHTMLDocument('');
  for (const l of lines) {
    if (l.gap) doc.body.append(paragraph(doc, ''));
    doc.body.append(paragraph(doc, l.text));
  }
  return doc.body.innerHTML;
}

const CODE = /(كود\s+)F?[1-7]\d{3}(?!\d)/g;
// كود جديد بياخد رقمه النهائي عند الحفظ، فالمسودة ممكن يكون فيها رقم قديم
export const syncCode = (html, code) => (code && html?.includes(OPENING) ? html.replace(CODE, `$1${code}`) : html);

// بيبدّل بالوصف الأسطر اللي تغيّرت بين prev وnext بس. السطر اللي تعدّل بالإيد أو انحذف ما بينلمس
export function mergeDescription(html, prev, next) {
  if (!html) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const used = new Set();
  const find = (text) => [...doc.body.children].find(el => !used.has(el) && clean(el.textContent) === clean(text));
  const before = new Map(), at = new Map();
  for (const l of prev) {
    before.set(l.key, l);
    const el = find(l.text);
    if (el) { at.set(l.key, el); used.add(el); }
  }
  if (!at.size) return html;

  const blank = (el) => !!el && !clean(el.textContent);
  const keep  = new Set(next.map(l => l.key));
  for (const l of prev) {
    const el = at.get(l.key);
    if (keep.has(l.key) || !el) continue;
    if (l.gap && blank(el.previousElementSibling)) el.previousElementSibling.remove();
    el.remove(); at.delete(l.key);
  }

  let anchor = null;
  for (const l of next) {
    const old = before.get(l.key);
    let el = at.get(l.key);
    if (el && old.text !== l.text) {
      // التنسيق (عريض، لون...) بيضل إذا كان على السطر كله
      let leaf = el;
      while (leaf.childNodes.length === 1 && leaf.firstChild.nodeType === 1) leaf = leaf.firstChild;
      leaf.textContent = l.text;
    } else if (!old && anchor) {
      el = paragraph(doc, l.text);
      anchor.after(el); at.set(l.key, el);
    }
    if (!el) continue;
    if (l.gap && !old?.gap && !blank(el.previousElementSibling)) el.before(paragraph(doc, ''));
    if (!l.gap && old?.gap && blank(el.previousElementSibling)) el.previousElementSibling.remove();
    anchor = el;
  }
  return doc.body.innerHTML;
}
