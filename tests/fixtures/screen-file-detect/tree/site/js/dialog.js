// 編輯對話框：開關、焦點、錯誤訊息。標記在 index.html，這裡只補兩段（虛構樣本）
import { clamp } from './helpers.js';

const dlg = document.querySelector('#edit-dialog');

export function open(item) {
  dlg.innerHTML = `<h2 class="dialog-title">${item.name}</h2>`;
  dlg.insertAdjacentHTML('beforeend', `<p class="dialog-hint">最多 ${clamp(item.max, 1, 99)} 字</p>`);
  dlg.showModal();
  dlg.querySelector('input, button')?.focus();
}
