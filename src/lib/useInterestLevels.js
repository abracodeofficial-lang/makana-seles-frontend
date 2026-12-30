import { useQuery } from '@tanstack/react-query';
import { lookupApi } from '../api/services';

// درجات الاهتمام من الإعدادات. names: الظاهرة بالترتيب (للاختيار)، all: مع المخفية (للفلاتر)، colors: لكل الدرجات (حتى المخفية)، byKey: درجات النظام
export function useInterestLevels() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['interest-levels'],
    queryFn:  () => lookupApi.interestLevels().then(r => r.data.data),
    staleTime: 60_000,
  });
  return {
    levels: data, isLoading,
    all:    data.map(l => l.name),
    names:  data.filter(l => l.is_active).map(l => l.name),
    colors: Object.fromEntries(data.map(l => [l.name, l.color])),
    byKey:  Object.fromEntries(data.filter(l => l.key).map(l => [l.key, l])),
  };
}

// القيمة الحالية بتضل ظاهرة بالقائمة حتى لو الدرجة انخفت من الإعدادات
export const withCurrentLevel = (names, current) => (current && !names.includes(current) ? [...names, current] : names);
