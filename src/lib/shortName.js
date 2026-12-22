// اسم الموظف للعرض: الأول والأخير بس. الأسماء المركبة بتضل كاملة (عبد الله، ابو ليلة، نور الدين)
const PREFIX = /^(عبد|[أا]بو|[أا]م|بن|[اإ]بن|آل|ال)$/;
const SUFFIX = /^(الله|الدين|الرحمن)$/;

export function shortName(name) {
  const w = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  const parts = [];
  for (let i = 0; i < w.length; i++) {
    const prev = parts.length - 1;
    if (prev >= 0 && (PREFIX.test(w[i - 1]) || SUFFIX.test(w[i]))) parts[prev] += ` ${w[i]}`;
    else parts.push(w[i]);
  }
  return parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : parts.join(' ');
}
