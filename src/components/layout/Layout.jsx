import { seesLeadsPage } from '../../lib/leadsAccess';
import { shortName } from '../../lib/shortName';
import { useState, useEffect, Component } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import useAuthStore from '../../store/authStore';
import toast from 'react-hot-toast';
import { attendanceApi, authApi, pushApi } from '../../api/services';
import { pushSupported, enablePush, syncPush, isIOS, isStandalone } from '../../lib/push';
import { Avatar } from '../ui';
import {
  Home, Building2, Users, UserCheck, Clock, Calendar,
  FileCheck, Bell, BellRing, MessageCircle, LogOut, Menu, X, Fingerprint, Settings, BarChart2, ShieldCheck,
  Sun, Moon, Trash2, History, Send, ImageDown, Palette, ChevronDown, KanbanSquare, BookOpen, ContactRound,
} from 'lucide-react';
import { useTheme } from '../../lib/theme';

export function ThemeToggle({ size = 16, className = '' }) {
  const [theme, toggle] = useTheme();
  const Icon = theme === 'light' ? Moon : Sun;
  return (
    <button onClick={toggle} className={`text-gray-500 hover:text-blue-400 transition-colors ${className}`}
      title={theme === 'light' ? 'الوضع الداكن' : 'الوضع الفاتح'}>
      <Icon size={size} />
    </button>
  );
}

const NAV = [
  { label: 'الرئيسية',        path: '/',             icon: Home,        section: null },
  { label: 'العقارات',         path: '/properties',   icon: Building2,   section: 'المبيعات',         perm: 'properties' },
  { label: 'النشر',            path: '/publishing',    icon: Send,        section: 'المبيعات',         perm: 'publishing' },
  { label: 'الملاك',           path: '/owners',        icon: Users,       section: 'المبيعات',         perm: 'owners' },
  { label: 'المهتمون',         path: '/leads',         icon: UserCheck,   section: 'المبيعات',         perm: 'leads' },
  { label: 'لوحتي',            path: '/my-requests',   icon: KanbanSquare, section: 'المبيعات',        perm: 'my_board' },
  { label: 'لوحتي (الملاك)',    path: '/my-owners',     icon: ContactRound, section: 'المبيعات',        perm: 'owners_board' },
  { label: 'رسائل واتساب',     path: '/broadcast',     icon: MessageCircle, section: 'التصميم والتسويق',      perm: 'broadcast' },
  { label: 'ضغط الصور',        path: '/marketing/images', icon: ImageDown, section: 'التصميم والتسويق', perm: 'marketing' },
  { label: 'الموظفون',         path: '/employees',    icon: Users,       section: 'الموارد البشرية', perm: 'employees' },
  { label: 'الحضور',           path: '/attendance',    icon: Clock,       section: 'الموارد البشرية', perm: 'attendance' },
  { label: 'بصمتي',            path: '/punch',         icon: Fingerprint, section: 'الموارد البشرية' },
  { label: 'الإجازات',         path: '/leaves',        icon: Calendar,    section: 'الموارد البشرية', perm: 'leave_requests' },
  { label: 'الإذونات',         path: '/permissions',   icon: FileCheck,   section: 'الموارد البشرية', perm: 'permissions' },
  { label: 'صفحتي',            path: '/team/me',       icon: BarChart2,   section: null },
  { label: 'الإشعارات',        path: '/notifications', icon: Bell,        section: null },
  { label: 'دليل الاستخدام',   path: '/guide',         icon: BookOpen,    section: null },
  { label: 'التقارير',         path: '/reports',       icon: BarChart2,   section: 'الإدارة', perm: 'reports'  },
  { label: 'الأدوار والصلاحيات',path: '/roles',        icon: ShieldCheck, section: 'الإدارة', perm: 'roles' },
  { label: 'الإعدادات',        path: '/settings',      icon: Settings,    section: 'الإدارة', perm: 'settings' },
  { label: 'سجل العمليات',     path: '/audit-log',     icon: History,     section: 'الإدارة', adminOnly: true },
  { label: 'المحذوفات',        path: '/trash',         icon: Trash2,      section: 'الإدارة', adminOnly: true },
];

// أقسام المنيو المنسدلة بالترتيب (العناصر بدون قسم بتظهر فوق دائماً)
const SECTIONS = [
  { key: 'المبيعات',          icon: Building2 },
  { key: 'التصميم والتسويق',  icon: Palette },
  { key: 'الموارد البشرية',   icon: Users },
  { key: 'الإدارة',           icon: Settings },
];
const OPEN_KEY = 'nav-open-sections';

// الأدمن بيحدده السيرفر (ونفس الفحص بيحمي مسارات المحذوفات)
export function useIsAdmin() {
  const employeeId = useAuthStore(s => s.employee?.id);
  const { data, isLoading } = useQuery({
    queryKey: ['is-admin', employeeId],
    queryFn:  () => authApi.me().then(r => {
      // الصلاحيات المحفوظة من الدخول ممكن تكون قديمة (مثلاً صفحة جديدة بالنظام)
      useAuthStore.setState({ permissions: r.data.data.permissions, limited: !!r.data.data.limited });
      return r.data.data.is_admin === true;
    }),
    enabled:  !!employeeId,
    staleTime: 5 * 60 * 1000,
  });
  return { isAdmin: data === true, isLoading };
}

// بيمسك أي خطأ بالصفحة ويعرض رسالة بدل شاشة سودا لكل النظام
class PageErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error('Page crashed:', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex flex-col items-center justify-center gap-3 p-8 text-center text-gray-400 min-h-[50vh]">
        <p className="text-4xl">⚠️</p>
        <p className="text-sm">صار خطأ بعرض هالصفحة.</p>
        <button onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">إعادة المحاولة</button>
      </div>
    );
  }
}

export default function Layout() {
  const { employee, permissions, limited, logout } = useAuthStore();
  const navigate   = useNavigate();
  const location   = useLocation();
  const [collapsed,  setCollapsed]  = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const { isAdmin } = useIsAdmin();

  const visibleNav = NAV.filter(item => {
    if (item.adminOnly) return isAdmin;
    if (item.path === '/leads' && !seesLeadsPage(useAuthStore.getState())) return false;
    if (limited && ['/leads', '/properties', '/owners', '/publishing'].includes(item.path)) return false; // الأخصائي شغله كله من لوحتي
    if (!item.perm) return true;
    // perm ممكن تكون مصفوفة: يظهر إذا عنده صلاحية على وحدة منهم
    return [].concat(item.perm).some(p => permissions?.[p]?.view === true);
  });

  // الأقسام المفتوحة بتنحفظ بالمتصفح، والقسم يلي فيه الصفحة الحالية بينفتح تلقائياً
  const [openSections, setOpenSections] = useState(() => {
    try { return JSON.parse(localStorage.getItem(OPEN_KEY)) || []; } catch { return []; }
  });
  const activeSection = visibleNav.find(i => i.path !== '/' && location.pathname.startsWith(i.path))?.section;
  useEffect(() => {
    if (activeSection) setOpenSections(s => (s.includes(activeSection) ? s : [...s, activeSection]));
  }, [activeSection]);
  useEffect(() => {
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(openSections)); } catch { /* ignore */ }
  }, [openSections]);
  const toggleSection = (key) => setOpenSections(s => (s.includes(key) ? s.filter(k => k !== key) : [...s, key]));

  const renderItem = (item, nested) => (
    <NavLink
      key={item.path}
      to={item.path}
      end={item.path === '/'}
      title={item.label}
      onClick={() => setMobileOpen(false)}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all
        ${nested && !collapsed ? 'ps-5' : ''}
        ${collapsed ? 'md:justify-center md:px-2' : ''}
        ${isActive
          ? 'bg-blue-600/20 text-blue-400'
          : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
        }`
      }
    >
      <item.icon size={16} className="flex-shrink-0" />
      <span className={collapsed ? 'md:hidden' : ''}>{item.label}</span>
    </NavLink>
  );

  return (
    <div className="flex h-screen bg-gray-950 font-[Cairo] overflow-hidden" dir="rtl">

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar — fixed drawer on mobile, static on desktop */}
      <aside className={`
        fixed inset-y-0 right-0 z-50
        md:relative md:inset-auto md:z-auto
        flex flex-col flex-shrink-0
        bg-gray-900 border-l border-gray-800
        transition-all duration-200
        w-64 ${collapsed ? 'md:w-16' : 'md:w-56'}
        ${mobileOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}
      `}>

        {/* Logo */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-gray-800 flex-shrink-0">
          <div className={collapsed ? 'md:hidden' : ''}>
            <p className="text-sm font-bold text-gray-100">نظام الإدارة</p>
            <p className="text-xs text-gray-500 hidden sm:block">المبيعات والموارد البشرية</p>
          </div>
          <button
            onClick={() => setCollapsed(c => !c)}
            className="hidden md:block text-gray-500 hover:text-gray-300 transition-colors"
          >
            <Menu size={18} />
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="md:hidden text-gray-500 hover:text-gray-300 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {/* عناصر عامة فوق: الرئيسية والإشعارات */}
          {visibleNav.filter(i => !i.section).map(item => renderItem(item, false))}

          {SECTIONS.map(({ key, icon: SectionIcon }) => {
            const items = visibleNav.filter(i => i.section === key);
            if (!items.length) return null;
            const open = openSections.includes(key);
            const hasActive = activeSection === key;
            return (
              <div key={key} className="pt-1">
                <button type="button" onClick={() => toggleSection(key)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-semibold transition-colors
                    ${collapsed ? 'md:hidden' : ''}
                    ${hasActive && !open ? 'text-blue-400' : 'text-gray-300 hover:bg-gray-800'}`}>
                  <SectionIcon size={16} className="flex-shrink-0" />
                  <span className="flex-1 text-start">{key}</span>
                  <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {/* بالمنيو المصغّرة (أيقونات بس) العناصر بتظهر كلها بدون عناوين */}
                <div className={`${open ? 'block' : 'hidden'} ${collapsed ? 'md:block' : ''} space-y-0.5 mt-0.5`}>
                  {items.map(item => renderItem(item, true))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* User footer */}
        <div className="p-3 border-t border-gray-800 flex-shrink-0">
          <div className={`flex items-center gap-1 ${collapsed ? 'md:hidden' : ''}`}>
            <NavLink
              to="/profile"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 px-2 py-2 flex-1 min-w-0 hover:bg-gray-800 rounded-lg transition-colors"
            >
              <Avatar name={shortName(employee?.full_name) || ''} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-gray-200 truncate">{shortName(employee?.full_name)}</p>
                <p className="text-xs text-gray-500 truncate">{employee?.job_title}</p>
              </div>
            </NavLink>
            <ThemeToggle size={16} className="p-1.5 flex-shrink-0" />
            <button onClick={handleLogout} className="p-1.5 text-gray-600 hover:text-red-400 transition-colors flex-shrink-0" title="تسجيل الخروج">
              <LogOut size={16} />
            </button>
          </div>
          {collapsed && (
            <>
              <ThemeToggle size={18} className="hidden md:flex w-full justify-center py-2" />
              <button onClick={handleLogout} className="hidden md:flex w-full justify-center py-2 text-gray-600 hover:text-red-400 transition-colors">
                <LogOut size={18} />
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">

        {/* Mobile top bar */}
        <div className="md:hidden flex items-center justify-between h-14 px-4 bg-gray-900 border-b border-gray-800 flex-shrink-0">
          <button onClick={() => setMobileOpen(true)} className="text-gray-400 hover:text-gray-200 transition-colors">
            <Menu size={22} />
          </button>
          <p className="text-sm font-bold text-gray-100">نظام الإدارة</p>
          <div className="flex items-center gap-3">
            <ThemeToggle size={18} />
            <button onClick={handleLogout} className="text-gray-500 hover:text-red-400 transition-colors">
              <LogOut size={18} />
            </button>
          </div>
        </div>

        <OnlineBar />
        <PushPrompt />

        <div className="flex-1 overflow-y-auto">
          {/* خطأ بصفحة وحدة ما بيطفّي كل النظام — key بيصفّر الحالة عند تغيير الصفحة */}
          <PageErrorBoundary key={location.pathname}>
            <Outlet />
          </PageErrorBoundary>
        </div>
      </main>
    </div>
  );
}

// ── شريط "متصل الآن" — الموظفون الحاضرون حالياً (بصموا حضور ولسا ما بصموا انصراف) ──
const fmtHM = (t) => t ? t.slice(0, 5) : '';

// "4 س 15 د" / "35 د"
const fmtDuration = (mins) => {
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h === 0) return `${m} د`;
  return m === 0 ? `${h} س` : `${h} س ${m} د`;
};

// الدقائق المتبقية لنهاية الدوام (سالبة = تجاوز نهاية الدوام).
// لو الدوام ليلي (نهايته قبل وقت البصمة) منعتبر النهاية باليوم التالي.
const minutesUntilShiftEnd = (shiftEnd, checkIn, now) => {
  const [eh, em] = shiftEnd.split(':').map(Number);
  const end = new Date(now);
  end.setHours(eh, em, 0, 0);
  const inMatch = checkIn && String(checkIn).match(/(\d{1,2}):(\d{2})/);
  if (inMatch) {
    const inMins = Number(inMatch[1]) * 60 + Number(inMatch[2]);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    if (eh * 60 + em < inMins && nowMins >= inMins) end.setDate(end.getDate() + 1);
  }
  return Math.round((end - now) / 60000);
};

const remainingLabel = (o, now) => {
  if (!o.shift_end) return '';
  const mins = minutesUntilShiftEnd(o.shift_end, o.check_in, now);
  const status = mins > 0
    ? `المتبقي من الدوام: ${fmtDuration(mins)}`
    : mins === 0 ? 'دوامه خالص هلق' : `تجاوز نهاية الدوام بـ ${fmtDuration(-mins)}`;
  return `\nيخلص دوامه: ${fmtHM(o.shift_end)}\n${status}`;
};

function OnlineBar() {
  // تحديث الوقت الحالي كل 30 ثانية حتى يضل "المتبقي" دقيق
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const { data } = useQuery({
    queryKey: ['attendance-online'],
    queryFn:  () => attendanceApi.online().then(r => r.data.data),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const online = data || [];

  if (online.length === 0) return null;

  return (
    <div className="flex items-center gap-3 px-4 py-2 bg-gray-900/60 border-b border-gray-800 flex-shrink-0 overflow-x-auto">
      <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 flex-shrink-0">
        <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
        متصل الآن ({online.length})
      </span>
      <div className="flex items-center gap-3">
        {online.map(o => (
          <div key={o.employee_id} className="relative flex-shrink-0"
            title={`${shortName(o.full_name)}${o.job_title ? ' — ' + o.job_title : ''}${o.department ? ' · ' + o.department : ''}${remainingLabel(o, now)}`}>
            <Avatar name={shortName(o.full_name)} size="sm" />
            <span className="absolute -bottom-0.5 -left-0.5 w-2.5 h-2.5 rounded-full bg-green-500 border-2 border-gray-900" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ── شريط تفعيل إشعارات الجهاز (تذكير بداية/نهاية الدوام) ──
const PUSH_DISMISS_KEY = 'push-prompt-dismissed';

const readDismissed = () => {
  try { return localStorage.getItem(PUSH_DISMISS_KEY) === new Date().toDateString(); } catch { return false; }
};

function PushPrompt() {
  const [hidden,  setHidden]  = useState(readDismissed);
  const [loading, setLoading] = useState(false);
  const [perm,    setPerm]    = useState(() => (pushSupported() ? Notification.permission : 'unsupported'));

  // الإذن معطى مسبقاً → منتأكد إن الاشتراك مربوط بالحساب الحالي
  useEffect(() => { if (perm === 'granted') syncPush(); }, [perm]);

  const dismiss = () => {
    try { localStorage.setItem(PUSH_DISMISS_KEY, new Date().toDateString()); } catch {}
    setHidden(true);
  };

  const enable = async () => {
    setLoading(true);
    try {
      await enablePush();
      setPerm('granted');
      toast.success('تم تفعيل الإشعارات على هذا الجهاز');
      pushApi.test().catch(() => {});
    } catch (e) {
      setPerm(pushSupported() ? Notification.permission : 'unsupported');
      toast.error(e.message === 'denied'
        ? 'تم رفض الإذن — فعّل الإشعارات من إعدادات المتصفح للموقع'
        : 'تعذّر تفعيل الإشعارات على هذا المتصفح');
    } finally {
      setLoading(false);
    }
  };

  if (hidden) return null;

  // آيفون بدون إضافة للشاشة الرئيسية: Safari ما بيدعم الإشعارات إلا هيك
  const iosHint = perm === 'unsupported' && isIOS() && !isStandalone();
  const denied  = perm === 'denied';
  if (perm !== 'default' && !iosHint && !denied) return null;

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-blue-500/10 border-b border-blue-500/20 flex-shrink-0">
      <BellRing size={16} className="text-blue-400 flex-shrink-0" />
      <p className="flex-1 text-xs sm:text-sm text-gray-200">
        {iosHint
          ? 'لتوصلك الإشعارات على الآيفون: اضغط زر المشاركة ثم "إضافة إلى الشاشة الرئيسية" وافتح النظام من هناك.'
          : denied
            ? 'الإشعارات محظورة لهذا الموقع — اضغط على أيقونة القفل 🔒 جنب الرابط واسمح بالإشعارات حتى توصلك إشعاراتك على جهازك.'
            : 'فعّل إشعارات الجهاز لتوصلك إشعاراتك (الطلبات، الموافقات، تذكير بداية ونهاية الدوام…) حتى لو النظام مسكّر.'}
      </p>
      {!iosHint && !denied && (
        <button onClick={enable} disabled={loading}
          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex-shrink-0 disabled:opacity-60">
          {loading ? 'جارٍ التفعيل…' : 'تفعيل'}
        </button>
      )}
      <button onClick={dismiss} className="text-gray-500 hover:text-gray-300 flex-shrink-0" title="لاحقاً">
        <X size={16} />
      </button>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="sm:sticky top-0 z-10 bg-gray-900/95 backdrop-blur border-b border-gray-800 px-4 sm:px-6 py-3 sm:py-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-gray-100 truncate">{title}</h1>
          {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
