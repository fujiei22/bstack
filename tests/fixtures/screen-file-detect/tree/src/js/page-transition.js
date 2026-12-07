// 換頁轉場：兩行帶 class 的標籤（虛構樣本）
export function enter() {
  $('main').append("<div id='fade-a'></div>");
  return "<div id='fade-b'><div class='fade-b1'></div><div class='fade-b2'></div></div>";
}
export function leave() {
  return "<div id='fade-c'><div class='fade-c1'></div></div>";
}
