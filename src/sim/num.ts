export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function safeNumber(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

export function roundMoney(value: number): number {
  return Math.round(safeNumber(value));
}

export function formatMoney(value: number): string {
  const rounded = roundMoney(value);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}¥${Math.abs(rounded).toLocaleString('zh-CN')}`;
}

export function formatDelta(value: number): string {
  const rounded = roundMoney(value);
  if (rounded === 0) return '±¥0';
  return rounded > 0 ? `+¥${rounded.toLocaleString('zh-CN')}` : `-¥${Math.abs(rounded).toLocaleString('zh-CN')}`;
}
