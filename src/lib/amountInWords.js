// تفقيط المبلغ للاستمارات الرسمية: 10000 ← "عشرة آلاف ريال سعودي"
const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر',
  'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDREDS = ['', 'مئة', 'مئتان', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة'];
// [مفرد، مثنى، جمع (3-10)، تمييز (11-99)]
const SCALES = [null, ['ألف', 'ألفان', 'آلاف', 'ألفاً'], ['مليون', 'مليونان', 'ملايين', 'مليوناً'], ['مليار', 'ملياران', 'مليارات', 'ملياراً']];

const below1000 = (n) => {
  const rest = n % 100;
  const parts = [HUNDREDS[Math.floor(n / 100)]];
  if (rest < 20) parts.push(ONES[rest]);
  else parts.push(ONES[rest % 10], TENS[Math.floor(rest / 10)]);
  return parts.filter(Boolean).join(' و');
};
const counted = (n, [one, two, few, many]) => {
  if (n === 1) return one;
  if (n === 2) return two;
  const rest = n % 100;
  if (n > 100 && rest > 0 && rest < 3) return `${below1000(n - rest)} ${one} و${rest === 1 ? one : two}`; // مئة ألف وألفان
  const noun = rest >= 3 && rest <= 10 ? few : rest >= 11 ? many : one;
  // المئتان قبل المعدود بتنشال نونها: مئتا ألف
  return `${n === 200 ? 'مئتا' : below1000(n)} ${noun}`;
};

export function amountInWords(value) {
  const total  = Math.round(Number(value) * 100);
  if (!(total > 0)) return '';
  const riyals = Math.floor(total / 100), halalas = total % 100;
  const groups = [];
  for (let n = riyals, i = 0; n > 0; n = Math.floor(n / 1000), i++) {
    const g = n % 1000;
    if (g) groups.unshift(i === 0 ? below1000(g) : counted(g, SCALES[i]));
  }
  const rest = riyals % 100;
  let words = groups.join(' و').replace(/(مئت|ألف|مليون|مليار)ان$/, '$1ا').replace(/(ألف|مليون|مليار)اً$/, '$1'); // ألفا ريال، خمسون ألف ريال
  if (riyals === 1) words = 'ريال سعودي واحد';
  else if (riyals === 2) words = 'ريالان سعوديان';
  else if (riyals) words += rest >= 3 && rest <= 10 ? ' ريالات سعودية' : rest >= 11 ? ' ريالاً سعودياً' : ' ريال سعودي';
  return [words, halalas && `${halalas} هللة`].filter(Boolean).join(' و');
}
