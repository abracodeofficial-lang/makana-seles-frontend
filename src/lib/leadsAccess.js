// صفحة المهتمين للإدارة بس (الأدمن واللي عنده اعتماد المهتمين). الأوبريشن بيضيف وبيعدّل وبيحذف من لوحتي.
// اللي ما عنده لوحتي أصلاً بتضل الصفحة مفتوحة إله، حتى ما ينقطع عن المهتمين
export const seesLeadsPage = ({ isAdmin, can, limited }) =>
  isAdmin() || can('leads', 'approve') || (!limited && can('leads') && !can('my_board'));
