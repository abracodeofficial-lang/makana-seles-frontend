import { shortName } from '../../lib/shortName';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { teamDashboardApi } from '../../api/services';
import { Loading } from '../../components/ui';

export default function TeamRoles({ titles }) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['team-roles'],
    queryFn:  () => teamDashboardApi.roles().then(r => r.data.data),
    staleTime: 5 * 60_000,
  });

  if (isLoading) return <Loading />;
  if (isError) return (
    <p className="text-sm text-gray-400">
      ما قدرنا نجيب القائمة. <button type="button" onClick={() => refetch()} className="text-blue-400 underline">جرّب مرة تانية</button>
    </p>
  );

  return (
    <div className="guide-content">
      <p>كل موظف نشط ودوره بالنظام. اضغط على الدور بيفتح شرحه. الأدوار محسوبة من الصلاحيات ومن التخصيص بالإعدادات، والقائمة بتتحدّث لحالها.</p>
      <div className="guide-table">
        <table>
          <thead><tr><th>الموظف</th><th>المسمى الوظيفي</th><th>أقسام الدليل اللي إله</th></tr></thead>
          <tbody>
            {data.map(e => (
              <tr key={e.id}>
                <td>
                  <span className="font-semibold text-gray-100">{shortName(e.full_name)}</span>
                  {!e.has_access && <span className="block text-xs text-amber-400">لسا ما عنده دخول</span>}
                </td>
                <td>{e.job_title || '—'}</td>
                <td>
                  <span className="flex flex-wrap gap-x-4 gap-y-1">
                    {(e.roles.length ? e.roles : ['everyone']).map(r => <Link key={r} to={`#${r}`}>{titles[r].replace(/ \(.*/, '')}</Link>)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
