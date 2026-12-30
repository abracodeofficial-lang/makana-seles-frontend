import { useQuery } from '@tanstack/react-query';
import { lookupApi } from '../api/services';

// أنواع العقارات الفعّالة من الإعدادات
export const usePropertyTypes = () => useQuery({
  queryKey: ['lookup-property-types', 'active'],
  queryFn: () => lookupApi.propertyTypes().then(r => (r.data?.data || []).filter(t => t.is_active !== false)),
  staleTime: 300_000,
});
