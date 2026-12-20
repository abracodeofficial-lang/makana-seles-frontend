import toast from 'react-hot-toast';

// المتصفح ممكن يضل ماسك index.html قديم بعد النشر، أو التبويب يضل مفتوح أيام.
// بنقارن ملف التطبيق الشغّال بالموجود على السيرفر:
//   • أول ما تفتح الصفحة: تحديث تلقائي (المستخدم لسا ما كتب شي)
//   • والصفحة مفتوحة من قبل: إشعار فيه زر، عشان ما تضيع بيانات عم تنكتب
const ENTRY = /assets\/index-[\w-]+\.js/;
const EVERY = 10 * 60_000;
const EARLY = 5_000;

const running = () => [...document.scripts].map(s => s.src.match(ENTRY)?.[0]).find(Boolean);

async function latest() {
  try {
    const res = await fetch(`/index.html?v=${Date.now()}`, { cache: 'no-store' });
    return res.ok ? (await res.text()).match(ENTRY)?.[0] : null;
  } catch { return null; }
}

// مرة وحدة لكل نسخة — عشان ما ندخل بحلقة تحديث
function firstTry(version) {
  try {
    if (sessionStorage.getItem('reloaded-for') === version) return false;
    sessionStorage.setItem('reloaded-for', version);
    return true;
  } catch { return false; }
}

async function check(startedAt) {
  const current = running();
  const live = current && await latest();
  if (!live || live === current) return;
  if (startedAt && Date.now() - startedAt < EARLY && firstTry(live)) { window.location.reload(); return; }
  toast(() => (
    <span className="flex items-center gap-3 text-sm">
      في نسخة جديدة من النظام
      <button type="button" onClick={() => window.location.reload()}
        className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold">تحديث</button>
    </span>
  ), { id: 'new-version', duration: Infinity });
}

export function watchVersion() {
  if (import.meta.env.DEV) return;
  let last = Date.now();
  check(last);
  const again = () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < EVERY) return;
    last = Date.now();
    check();
  };
  document.addEventListener('visibilitychange', again);
  setInterval(again, 60_000);
}
