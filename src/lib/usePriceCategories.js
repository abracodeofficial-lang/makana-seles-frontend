import { useQuery } from '@tanstack/react-query';
import { lookupApi } from '../api/services';

// فئات السعر من مصدر واحد بالسيرفر (App\Support\PriceCategories): [{ value: 'lt4', label: 'أقل من 4M' }, ...]
export function usePriceCategories() {
  const { data = [] } = useQuery({
    queryKey: ['lookup-price-categories'],
    queryFn:  () => lookupApi.priceCategories().then(r => r.data),
    staleTime: Infinity,
  });
  return data;
}
