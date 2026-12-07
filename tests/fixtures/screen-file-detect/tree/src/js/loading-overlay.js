// 載入遮罩：HTML 存在變數裡、只有一行帶 class（虛構樣本）
const overlay = `<div class="loading-wrap"><span class="loading-dot"></span></div>`;
export function showLoading() {
  $('body').append(overlay);
}
