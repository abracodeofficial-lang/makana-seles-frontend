import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, LogIn, Search, X } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import { ThemeToggle } from '../../components/layout/Layout';
import TeamRoles from './TeamRoles';
import content from './guideContent.json';

// دليل الاستخدام — صفحة عامة بدون تسجيل دخول. القسم بالرابط (#specialist) عشان ينبعت مباشرة للموظف
// المحتوى ثابت من عندنا (guideContent.json)، ما فيه أي نص من المستخدمين
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// كل عنوان فرعي مع نصه — للفهرس والبحث
const TOPICS = content.flatMap(s => s.html.split(/(?=<h3 )/).map(part => {
  const m = part.match(/^<h3 id="([^"]+)">(.*?)<\/h3>/);
  return { section: s, id: m?.[1] || s.id, title: m ? plain(m[2]) : s.title, isSub: !!m, text: plain(part) };
}));

// قسم أسماء الموظفين — للمسجّلين دخول بس، والأسماء بتيجي من الخادم (مش من ملفات الصفحة العامة)
const TEAM = { id: 'team', title: 'مين بأي دور' };

export default function GuidePage() {
  const { hash } = useLocation();
  const token = useAuthStore(s => s.token);
  const [q, setQ] = useState('');
  const sections = useMemo(() => (token ? [content[0], TEAM, ...content.slice(1)] : content), [token]);

  const target  = decodeURIComponent(hash.slice(1));
  const topic   = TOPICS.find(t => t.id === target);
  const index   = Math.max(0, sections.findIndex(s => s.id === (topic?.section.id || target || 'start')));
  const current = sections[index];

  useEffect(() => {
    document.title = `${current.title} — دليل نظام مكانة`;
    return () => { document.title = 'نظام إدارة العقارات والموارد البشرية'; };
  }, [current]);

  useEffect(() => {
    const el = topic?.isSub && document.getElementById(target);
    if (el) el.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }, [target, topic]);

  const results = useMemo(() => {
    const term = q.trim();
    return term.length < 2 ? null : TOPICS.filter(t => t.text.includes(term) || t.title.includes(term)).slice(0, 12);
  }, [q]);

  const prev = sections[index - 1];
  const next = sections[index + 1];

  return (
    <div dir="rtl" className="min-h-screen bg-gray-950 font-[Cairo] text-gray-300">
      <header className="sticky top-0 z-20 bg-gray-900 border-b border-gray-800">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <Link to="/guide" className="font-bold text-gray-100">دليل نظام مكانة</Link>
          <div className="flex items-center gap-3">
            <ThemeToggle size={18} />
            <Link to={token ? '/' : '/login'} className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-400 hover:text-blue-300">
              {token ? <ArrowRight size={15} /> : <LogIn size={15} />} {token ? 'رجوع للنظام' : 'دخول النظام'}
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-5 md:py-8 md:grid md:grid-cols-[240px_minmax(0,1fr)] md:gap-10">
        <aside className="md:sticky md:top-20 md:self-start md:max-h-[calc(100vh-6rem)] md:overflow-y-auto mb-5 md:mb-0">
          <div className="relative mb-3">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="دوّر بالدليل" aria-label="بحث بالدليل"
              className="w-full h-11 pr-9 pl-9 rounded-lg text-sm bg-gray-800 border border-gray-700 text-gray-100 outline-none focus:border-blue-500" />
            {q && <button type="button" title="مسح البحث" onClick={() => setQ('')} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-200"><X size={15} /></button>}
          </div>
          {/* الموبايل: قائمة اختيار — الكمبيوتر: فهرس جانبي */}
          <select aria-label="قسم الدليل" value={current.id} onChange={e => { window.location.hash = e.target.value; }}
            className="md:hidden w-full h-11 px-3 rounded-lg text-sm bg-gray-800 border border-gray-700 text-gray-100">
            {sections.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
          <nav className="hidden md:block space-y-0.5">
            {sections.map(s => {
              const active = s.id === current.id;
              return (
                <div key={s.id}>
                  <Link to={`#${s.id}`} onClick={() => setQ('')} aria-current={active ? 'page' : undefined}
                    className={`block px-3 py-2 rounded-lg text-sm font-semibold ${active ? 'bg-blue-600/20 text-blue-400' : 'text-gray-300 hover:bg-gray-800'}`}>{s.title}</Link>
                  {active && TOPICS.filter(t => t.isSub && t.section === s).map(t => (
                    <Link key={t.id} to={`#${t.id}`} onClick={() => setQ('')}
                      className={`block ps-6 pe-3 py-1.5 text-xs hover:text-gray-100 ${t.id === target ? 'text-blue-400' : 'text-gray-400'}`}>{t.title}</Link>
                  ))}
                </div>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 max-w-3xl">
          {results ? (
            <>
              <h1 className="text-xl font-bold text-gray-100 mb-4">نتائج "{q.trim()}"</h1>
              {!results.length && <p className="text-sm text-gray-400">ما في نتائج. جرّب كلمة تانية، مثلاً: تسليم، إجازة، زيارة.</p>}
              <ul className="divide-y divide-gray-800">
                {results.map(t => (
                  <li key={t.id}>
                    <Link to={`#${t.id}`} onClick={() => setQ('')} className="flex flex-wrap items-baseline gap-2 py-3 hover:text-gray-100">
                      <span className="font-semibold text-gray-100">{t.title}</span>
                      {t.isSub && <span className="text-xs text-gray-500">{t.section.title}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-black text-gray-100 mb-4">{current.title}</h1>
              {current === TEAM ? <TeamRoles titles={Object.fromEntries(content.map(s => [s.id, s.title]))} />
                : <article className="guide-content" dangerouslySetInnerHTML={{ __html: current.html }} />}
              <div className="flex justify-between gap-3 mt-10 pt-5 border-t border-gray-800 text-sm font-semibold">
                {prev ? <Link to={`#${prev.id}`} className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"><ChevronRight size={16} />{prev.title}</Link> : <span />}
                {next && <Link to={`#${next.id}`} className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300">{next.title}<ChevronLeft size={16} /></Link>}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
