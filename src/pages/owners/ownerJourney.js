// رحلة البيع: المرحلة وتفاصيلها بقيمة وحدة ("موافقة:مقبول") — نفس App\Models\Owner::STAGES
export const OWNER_STAGES = {
  تواصل: [],
  موافقة: ['مراجعة', 'مقبول', 'مرفوض'],
  إضافة: ['عقد وساطة', 'اتفاق مرن'],
};
export const REQUEST_STATUSES = ['مفتوح', 'مغلق'];
export const REQUEST_COLOR = { مفتوح: 'green', مغلق: 'gray' };

export const STAGE_OPTIONS = Object.entries(OWNER_STAGES).flatMap(([stage, details]) =>
  (details.length ? details.map(d => ({ value: `${stage}:${d}`, label: `${stage} · ${d}` })) : [{ value: stage, label: stage }]));
// الفلتر: المرحلة كلها، أو تفصيل منها
export const STAGE_FILTERS = Object.entries(OWNER_STAGES).flatMap(([stage, details]) =>
  [{ value: stage, label: stage }, ...details.map(d => ({ value: `${stage}:${d}`, label: `${stage} · ${d}` }))]);

export const STAGE_COLOR = {
  تواصل: 'blue', 'موافقة:مراجعة': 'amber', 'موافقة:مقبول': 'green', 'موافقة:مرفوض': 'red',
  إضافة: 'teal', 'إضافة:عقد وساطة': 'teal', 'إضافة:اتفاق مرن': 'purple',
};
export const stageValue = (o) => [o.sale_stage, o.sale_stage_detail].filter(Boolean).join(':');
export const stagePatch = (value) => {
  const [sale_stage, sale_stage_detail = null] = value.split(':');
  return { sale_stage, sale_stage_detail };
};
