// 同名但不同目錄：沒有被 site/index.html 引用（虛構樣本）
export function render(t) {
  const a = `<b class="x">${t}</b>`;
  return a + `<i class="y"></i>`;
}
