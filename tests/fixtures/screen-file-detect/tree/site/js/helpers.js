// 純邏輯工具；註解裡的範例：<span class="hint">x</span>（虛構樣本）
export function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}
