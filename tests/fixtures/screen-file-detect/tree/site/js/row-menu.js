// 列的小選單：兩行帶 class 的標籤，借用清單畫面的列（虛構樣本）
import { row } from './list-view.js';

export function menu(item) {
  const head = '<div class="menu">';
  return row(item) + head + '<button class="menu-item">編輯</button></div>';
}
