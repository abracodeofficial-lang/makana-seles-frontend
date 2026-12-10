import { useEffect, useState } from 'react';

// التنقل بين سجلات الجدول من داخل بوب أب التفاصيل (يمشي على ترتيب الجدول ويعبر الصفحات)
// pageInfo = استجابة paginate من لارافيل ({ data, current_page, last_page, per_page, total })
export function useDetailNav({ pageInfo, current, setCurrent, setFilters }) {
  const [pending, setPending] = useState(null); // { page, edge: 'first'|'last' }
  const [dir, setDir]         = useState(null); // 'next' | 'prev' — لاتجاه الانزلاق

  const rows     = pageInfo?.data || [];
  const curPage  = pageInfo?.current_page || 1;
  const lastPage = pageInfo?.last_page || 1;
  const idx      = rows.findIndex(r => r.id === current);

  useEffect(() => {
    if (!pending || pageInfo?.current_page !== pending.page || !rows.length) return;
    setCurrent(pending.edge === 'first' ? rows[0].id : rows[rows.length - 1].id);
    setPending(null);
  }, [pageInfo, pending]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (d) => {
    if (idx < 0 || pending) return;
    setDir(d);
    const j = idx + (d === 'next' ? 1 : -1);
    if (j >= 0 && j < rows.length) return setCurrent(rows[j].id);
    const p = curPage + (d === 'next' ? 1 : -1);
    if (p < 1 || p > lastPage) return;
    setPending({ page: p, edge: d === 'next' ? 'first' : 'last' });
    setFilters(f => ({ ...f, page: p }));
  };

  const nav = idx < 0 && !pending ? null : {
    hasPrev: pending ? false : (idx > 0 || curPage > 1),
    hasNext: pending ? false : (idx < rows.length - 1 || curPage < lastPage),
    pos:     idx < 0 ? null : (curPage - 1) * (pageInfo?.per_page || rows.length) + idx + 1,
    total:   pageInfo?.total || rows.length,
    busy:    !!pending,
    dir,
    onPrev:  () => go('prev'),
    onNext:  () => go('next'),
  };

  return {
    nav,
    open:  (id) => { setDir(null); setCurrent(id); },
    close: () => { setCurrent(null); setPending(null); },
  };
}

// أسهم الكيبورد: → السابق، ← التالي (إلا إذا المستخدم بيكتب أو disabled)
export function useNavKeys(nav, disabled = false) {
  useEffect(() => {
    if (!nav || disabled) return;
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelectorAll('.fixed.inset-0').length > 1) return; // في نافذة فرعية مفتوحة فوق البوب أب
      if (e.key === 'ArrowRight' && nav.hasPrev) { e.preventDefault(); nav.onPrev(); }
      if (e.key === 'ArrowLeft'  && nav.hasNext) { e.preventDefault(); nav.onNext(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav, disabled]);
}

// كلاس الانزلاق + تعتيم وقت التحميل لمحتوى البوب أب
export const navSlideClass = (nav, loading) =>
  `${nav?.dir === 'next' ? 'nav-in-left' : nav?.dir === 'prev' ? 'nav-in-right' : ''} ${loading ? 'opacity-60 pointer-events-none' : ''} transition-opacity`;
