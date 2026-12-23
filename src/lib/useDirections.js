import { useQuery } from '@tanstack/react-query';
import { lookupApi } from '../api/services';

// خيارات الاتجاه من مصدر واحد بالسيرفر (App\Support\Directions)
// current: قيمة محفوظة من قبل ومش بالقائمة، بتضل ظاهرة حتى ما تضيع عند التعديل
export function useDirections(current) {
  const { data = [] } = useQuery({
    queryKey: ['lookup-directions'],
    queryFn:  () => lookupApi.directions().then(r => r.data),
    staleTime: Infinity,
  });
  const list = current && !data.includes(current) ? [...data, current] : data;
  return list.map(v => ({ value: v, label: v }));
}
