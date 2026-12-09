# 互動與無障礙底線（含中文輸入法、長字串、動態、收尾偵測）

> 來源：繁中改寫，非逐字翻譯——nextlevelbuilder/ui-ux-pro-max-skill @b37ebc7a（quick-reference.md §1 §2 §5 §8 §9、ux-guidelines.csv、docs/ime-composition.md）、jakubkrehel/skills @672ae44（better-accessibility、better-motion、break/scenarios.md、收尾偵測表）、Leonxlnx/taste-skill @952435f（motion.md）。WCAG 條號取自 WCAG 2.2。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。
>
> **誰讀**：design-language §對齊檢查清單 第 5 項；design-language §照設計稿施工（稿上有表單、dialog、動畫時）。
>
> **底線的意思**：不分風格、不分前後台都要過；與該區既有做法衝突時，先過底線，再盡量貼近既有樣式。只有 §7 的收尾偵測線索可以被「該區刻意且一致的慣例」豁免。**範圍只管這次新增或改動的部分**：既有畫面原本就違反的，列為發現交給 user，不順手改（順手改會把小改變成沒人審過的大改）。

## 1. 點擊區與焦點

- **點擊區最小尺寸看指標與視口**：桌機（滑鼠）**至少 24×24 CSS px**（WCAG 2.5.8；小於 24 的目標，以它中心為圓心畫直徑 24px 的圓，這個圓碰不到別的目標、也碰不到其他小於 24 的目標的同樣圓圈，算符合間距例外，擠在一起才算違反）；**觸控指標（`pointer: coarse`）或窄視口（寬 ≤820px，手機與平板直式）至少 44×44**。控制項視覺可以比點擊區小：不到 44 時用 padding / 偽元素擴大點擊區，不必放大視覺。媒體查詢用該區既有的窄螢幕斷點（例 `@media (pointer: coarse), (max-width: <該區斷點>)`）；該區沒有斷點就只用 `@media (pointer: coarse)`，或所有寬度都給 44。不要為了這條另立斷點值（對齊清單第 2 項不准發明斷點），820 是量測標準，不是要寫進 CSS 的值。
- **鍵盤走得到每個控制項**：可點的東西用 `<button>` / `<a href>`，不用 `<div onClick>`；非用不可就補 `role`、`tabindex="0"`、Enter / Space 處理。
- **拖曳的功能要有不用拖曳的做法**（WCAG 2.5.7）：拖曳排序、拖曳移動要另有按鈕（上移 / 下移、移到…）或選單；只有鍵盤快捷鍵對滑鼠與觸控使用者不夠。
- **焦點看得見**：`:focus-visible` 樣式對比 ≥3:1；拿掉 `outline` 必須同時給替代。
- **黏性標頭不擋住焦點元素**（WCAG 2.4.11）：有 sticky header 時設 `scroll-padding-top` 等於標頭高。**為什麼**：Tab 到被標頭蓋住的欄位，使用者看不到自己在哪。
- **hover 樣式包在 `@media (hover: hover)`**：觸控裝置點一下會卡在 hover 樣式。
- **顏色不是唯一提示**：錯誤、必填、狀態要有文字或圖形，色盲與黑白列印才分得出。

## 2. Dialog（modal、抽屜、確認框）

開啟時焦點移進 dialog（第一個可操作元素或標題）→ Tab 在 dialog 內循環、不跑到背後頁面 → Esc 關閉 → 關閉後焦點回到觸發它的按鈕。原生 `<dialog>` 搭 `showModal()` 內建前三項，第四項仍要自己做。

**為什麼**：焦點沒回去，鍵盤使用者關掉 dialog 後要從頁首重新 Tab；焦點沒鎖住，Tab 會走進背後看不到的連結。

## 3. 表單

- **送出失敗**：焦點移到錯誤摘要或第一個錯誤欄位；**已輸入的值全部保留**。
- **錯誤訊息綁欄位**：`aria-describedby` 指向錯誤訊息、欄位加 `aria-invalid="true"`；訊息放欄位旁、說怎麼修。
- **送出鈕不預先停用**：欄位沒填完就 disabled，使用者不知道差在哪；讓他按，按了再告訴他。
- **不擋貼上**（密碼、確認 email 欄位也不擋）：密碼管理器與身障使用者靠貼上。
- 必填標示照該區慣例，但要有文字（`*` 旁邊有「必填」說明或 `aria-required`）。

### 中文輸入法：Enter 送出要先判斷是否在選字

注音、倉頡、拼音輸入時，**按 Enter 是在確認選字，不是送出**。自訂「Enter 送出」（聊天框、搜尋框、行內編輯、標籤輸入）沒判斷的話，選字那一下就把半截文字送出去了——英文輸入法測不到這個 bug。

```js
input.addEventListener('keydown', (e) => {
  // isComposing：正在選字；keyCode 229：部分瀏覽器（Safari）確認選字那一下 isComposing 已是 false
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
});
```

- React 用 `e.nativeEvent.isComposing`；Vue 的 `@keydown.enter` 一樣會在選字時觸發，處理函式內要做同樣判斷。
- **保留看得見的送出按鈕**：觸控鍵盤與輔助科技不一定送得出 Enter。
- **手動驗證**（自動化測不到輸入法）：① 切到注音或拼音 ② 在欄位打一個要選字的詞 ③ 候選字出現時按 Enter → **不該送出**、文字正確上屏 ④ 再按一次 Enter → 送出一次 ⑤ 有多行需求的話 Shift+Enter 換行 ⑥ Safari 重做 ③④（keyCode 229 的情況）。

## 4. 長字串、縮放、窄螢幕

- **320px 寬不可橫捲**（WCAG 1.4.10）；**放大到 200% 不裁切文字**（1.4.4）。刻意的橫捲（寬表格、輪播）只限該元件自己捲，頁面本身不捲。
- `<meta name="viewport">` **不設** `maximum-scale=1` / `user-scalable=no`：等於禁止放大。
- **長網址、長英數字串**（訂單號、email、hash）用 `overflow-wrap: anywhere`；一般內文**不要**用 `word-break: break-all`（會把英文單字從中間切斷，中文本來就能任意斷行，不需要它）。
- flex 子元素要截斷或換行時加 `min-width: 0`，否則長字串把容器撐破。
- **標籤、chip 放不下**：先換行；換行也放不下才收成可點開的「+n」，不要直接 `overflow: hidden` 裁掉。
- 全螢幕區塊高度用 `100dvh`（可先寫一行 `100vh` 當舊瀏覽器後備）：手機網址列伸縮時 `100vh` 會被遮住一截。

## 5. 動態

**該區已有動態慣例**（既有 `transition` 時長、緩動變數）→ 沿用該區的值；本節只管不分風格都要守的部分，不規定時長與曲線。

- **會動的只用 `transform` 與 `opacity`**（必要時 `filter`）：改 `width` `height` `top` `margin` 會讓整頁重排，低階手機上會掉格。顏色的短過渡只重繪不重排，可以用。該區已有刻意的版面動畫手法（例 `grid-template-rows: 0fr → 1fr` 展開收合、且有減少動態的退路）→ 沿用它。
- **禁 `transition: all`**：會連帶動到你沒想到的屬性，也會讓焦點框跟著淡入。明列屬性：`transition: opacity 150ms, transform 150ms`。
- **焦點框不做動畫**：鍵盤使用者按 Tab 的當下就要看到框。
- **動畫不能撐寬頁面**：滑入動畫的起點在視窗外時，手機上會出現橫向捲軸。可以在**那個動畫元素的直接外層**加 `overflow: clip`，但只限兩個條件都成立：① 量測確認橫捲來源就是這個動畫元素（拿掉動畫或停在終點時 `scrollWidth` 不再大於視窗寬）② 外層只包這個動畫元素，不是 `body`、`html` 或整個內容區。不符合的就是內容太寬，要改版面，不准用 `overflow` 藏起來。
- **動畫不能永久藏內容**：用 `opacity: 0` 等待捲動觸發的內容，JS 沒跑、觀察器沒觸發、或使用者直接跳到錨點時，必須仍然看得到（預設可見、加 class 才隱藏）。**為什麼**：截圖看起來只是空白區塊，最難發現。
- **`prefers-reduced-motion: reduce` 一律處理**：位移、縮放、視差、自動播放影片全部關掉，直接顯示完成狀態；可保留 ≤150ms 的透明度變化當狀態提示。元件自己的 JS 動畫（`requestAnimationFrame`、動畫函式庫）要另外讀 `matchMedia('(prefers-reduced-motion: reduce)')`，CSS 管不到它們。
- **超過 5 秒的循環或自動播放要能暫停**（WCAG 2.2.2）：輪播、跑馬燈、背景影片都要有看得見的暫停鈕。
- **不閃爍**：每秒閃超過 3 次的內容禁用（WCAG 2.3.1，可能誘發癲癇）。
- 影片自動播放要 `muted playsinline`（iOS 才會播、不跳全螢幕）。

## 6. 壓力情境（只測這次改動碰到的軸）

| 軸 | 測什麼 | 什麼時候要測 |
|---|---|---|
| 內容長度 | 極短、極長、無空格長字串、中英混排 | 改了文字容器、標題、按鈕、表格欄 |
| 內容形狀 | 有圖 / 無圖、缺某個欄位、多行 | 改了卡片、列表項、詳情頁 |
| 數量 | 0 / 1 / 實際量 / 10 倍 | 改了列表、表格、選單、標籤群 |
| 容器 | 320px、側欄收合、放大 200% | 改了版面、格線、固定寬度 |
| 狀態 | 載入中、空、錯誤、停用、權限不足 | 改了會拿資料或有權限分支的區塊 |
| 環境 | 深色模式、減少動態、中文輸入法、觸控 | 改了顏色、動畫、輸入框、hover 互動 |

**為什麼只測碰到的軸**：全測一輪成本很高、多數軸跟這次改動無關；但碰到的軸不測，壞掉的通常就是那一個（長名字撐破卡片、0 筆時整塊空白）。

## 7. 收尾偵測（對 diff grep）

收尾時對**這次 diff 的新增行**跑一遍，**不論對齊清單第 5 項其餘部分是不是 N/A 都要跑**——只改樣式值也可能新增 `outline: none`、`100vw`、px 行高；命中是「要看一下」，不是自動判錯。

```bash
# <base> = 本 branch 起點（verify-done §漏網複查 的取法）；只取新增行；排除文件、JSON 與測試檔（說明文字會寫到 outline: none 這類字樣）
git diff -U0 <base> -- . ':!*.md' ':!*.json' ':!*.test.*' ':!*.spec.*' ':!*__tests__/*' | grep '^+' | grep -niE 'outline:\s*(none|0)|<div[^>]*(onclick|@click|v-on:click)|tabindex="[1-9]|draggable|dragstart|<img\b|<button\b|maximum-scale=1|user-scalable=no|width:\s*100vw|height:\s*100vh|h-screen|break-all|line-height:\s*[0-9.]+px|:hover|keydown|keyup|paste|disabled=|transition:\s*all|transition-all|transition[^;]*(width|height|top|left|margin)|animation[^;]*infinite|autoplay|overflow:\s*(hidden|clip)'
```

> **校準**：該區**刻意且一致**的慣例只算偏好，不算問題——例如全專案統一用 `100vh` 且是桌面後台、或整套元件庫自己處理了 focus。判斷依據：同一寫法在該區既有檔案裡一致出現、且有替代做法（例：拿掉 outline 但另有 `box-shadow` focus 樣式）。只有這次新寫、該區其他地方不這樣做的，才算問題。

| pattern（大致） | 問題 | 底線出處 |
|---|---|---|
| `outline:\s*(none\|0)` 且同區無 `:focus-visible` | 焦點看不見 | §1 |
| `<div[^>]*(onClick\|@click\|v-on:click)` | 鍵盤點不到 | §1 |
| `tabindex="[1-9]` | 打亂 Tab 順序 | §1 |
| `draggable` / `@dragstart` / `onDragStart` / 拖曳函式庫 | 有沒有不用拖曳的做法 | §1 |
| `<img` 沒有 `alt=` | 圖片沒有替代文字 | §1 |
| `<button` 內只有圖示、沒有文字或 `aria-label` | 按鈕沒有名稱 | §1 |
| `:hover` 未包在 `@media (hover: hover)` | 觸控卡在 hover | §1 |
| `keydown` / `keyup` / `@keydown.enter` / `onKeyDown` 判 Enter 但沒有 `isComposing` | 中文選字時誤送出 | §3 |
| `onpaste` / `@paste` 裡 `preventDefault` | 擋貼上 | §3 |
| `disabled` 綁在表單是否填完（`:disabled="!valid"`） | 送出鈕預先停用 | §3 |
| `maximum-scale=1` / `user-scalable=no` | 禁止放大 | §4 |
| `width:\s*100vw` | 有捲軸時多出橫捲 | §4 |
| `height:\s*100vh` / `h-screen` | 手機網址列遮住底部（改 `100dvh`） | §4 |
| `word-break:\s*break-all` | 英文單字被切斷 | §4 |
| `line-height:\s*\d+px` | 放大字級時行高不跟著變 | §4 |
| `overflow:\s*(hidden\|clip)` 加在 `body` / `html` / 內容容器 | 用藏溢出掩蓋橫捲（唯一例外：§5 的動畫起點裁切） | §4、§5 |
| `transition:\s*all` / `transition-all` | 動到沒想到的屬性 | §5 |
| `transition[^;]*(width\|height\|top\|left\|margin)` | 動版面屬性，會重排（該區既有的展開收合手法除外） | §5 |
| `animation[^;]*infinite` | 無限循環：要能暫停、或 ≤5 秒 | §5 |
| `autoplay` 但同一標籤沒有 `muted` / `playsinline` | iOS 不播或跳全螢幕 | §5 |
| 新增 `@keyframes` / `animation:`，但全專案沒有 `prefers-reduced-motion` | 沒有減少動態的退路（這條要另外 grep 全專案） | §5 |
