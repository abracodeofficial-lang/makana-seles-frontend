import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

// رابط مباشر لسجل: /leads?open=12 بيفتح تفاصيله (سجل العمليات) — و?lead=12 (روابط الإشعارات)
export function useOpenParam(open) {
  const [params, setParams] = useSearchParams();

  useEffect(() => {
    const key = params.get('open') ? 'open' : params.get('lead') ? 'lead' : null;
    const id = key ? Number(params.get(key)) : 0;
    if (!id) return;
    open(id);
    params.delete(key);
    setParams(params, { replace: true });
  }, [params]);
}
