// 動效示範頁：用 innerHTML 組畫面（虛構樣本）
const items = (list) => list.map((x) => `<div class="item">${x}</div>`).join('');
export function mount(el, list) {
  el.innerHTML = `<input placeholder="search"><div class="list">${items(list)}</div>`;
  el.querySelector('.list').insertAdjacentHTML('beforeend', '<div class="empty">none</div>');
}
