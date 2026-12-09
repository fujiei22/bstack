# page-audit 檢查項與量不到的項目

> **誰讀**：frontend-e2e-runner 要在 Failure detail / Flaws 解釋某檢查項量什麼、門檻多少，或 `skipped` 想手動補驗時；人看 page-audit 結果時。判定由 `scripts/page-audit.js` 做（規格是該檔檔頭與程式本身，每筆結果自帶 `fix_hint`）；本表的 id 與腳本 `CHECK_IDS` 由契約 P25a 對齊。

| id | 量什麼 | FAIL | WARN |
|---|---|---|---|
| `overflow-x` | 頁面橫向捲動；列出伸出視窗、沒被祖先裁住的最外層元素 | 頁面捲得動 | 伸出去但被 html / body 的 overflow 藏起來 |
| `text-clipped` | 文字被 overflow 裁掉一部分（整段在框外的輪播 / 收合不算；ellipsis、line-clamp 不算） | — | 有 |
| `text-overlap` | 文字被別的、有畫東西的元素蓋住（固定 / 黏性元素、`aria-hidden` 裝飾不算；命中的是透明、不畫東西的 `::before` / `::after`，例如整列可點的 `inset: 0` 點擊層，也不算） | — | 有 |
| `contrast-text` | 字與實際疊在底下的底色（半透明先疊色、卡片上的字對卡片）；正文 4.5、大字 3；停用元件（`disabled`、`aria-disabled="true"`）上的字不量（WCAG 1.4.3 例外）；內部捲動容器裡被捲走的字會把容器捲過去量 | 實色底未達 | 不透明漸層底未達；圖片 / 半透明漸層底列 skipped |
| `contrast-nontext` | 輸入欄位邊界（本身或緊包的外框）對外面 | — | < 3:1 |
| `target-size` | 點擊目標尺寸，以實際點得到的範圍為準（偽元素擴大的點擊區用 `elementFromPoint` 在門檻方框上取樣）；句中行內連結、有 label 的原生勾選框、只為鍵盤捲動加 tabindex 的捲動區（無互動 role、無 onclick）例外 | < 24px 且 24px 圈內有別的目標 | 觸控條件（pointer: coarse 或視口 ≤ 820px）下 < 44px |
| `focus-visible` | 逐一 `focus()` 比對自己與往上 3 層祖先的樣式（焦點框畫在整列 / 整張卡片也算）；焦點框對比在焦點狀態量、取樣點依 `outline-offset` 落在框外緣 | 沒有可見差異 | 焦點框對比 < 3:1 |
| `focus-unreachable` | 帶 `onclick` 或互動 role、卻不能 Tab 到 | 有 | — |
| `font-size` | 可見文字字級 | — | < 12px |
| `font-loaded` | 第一順位字型：有 `@font-face` 卻沒載入（`document.fonts.check`）、或沒宣告也沒裝 | — | 有 |
| `hidden-content` | 捲過整頁後仍 opacity 0 / visibility hidden 卻佔著版面（浮動選單、輪播與分頁籤的其他頁不算） | — | 有 |
| `motion-reduce` | 正在跑的無限動畫 | 減少動態已開啟時仍在跑 | 沒有任何 `prefers-reduced-motion` 規則涵蓋 |
| `img-broken` | 圖片載入失敗 | 有 | — |
| `img-alt` | `<img>` 沒有 alt 屬性（`alt=""` 合法） | 有 | — |
| `img-size` | `<img>` 沒有 width / height、也沒有 aspect-ratio；明細只回前 5 筆，總數看 `summary.by_check` | — | 有 |
| `name-missing` | 連結、按鈕、表單欄位沒有可存取名稱 | 有 | — |
| `h1-count` | h1 數量 | — | ≠ 1 |
| `meta-viewport` | viewport meta | 沒有 | 禁止縮放 |
| `html-lang` | `<html lang>` | 沒有 | — |
| `anchor-broken` | 頁內錨點指向不存在的 id（`#`、`#/`、`#!`、`#top` 不算） | 有 | — |
| `id-duplicate` | 重複 id | 被 label / aria / 錨點引用 | 沒被引用 |

**量不到的（照 skipped 回報，不得寫成通過）**：減少動態的實際切換（工具白名單沒有切換 media 的工具，腳本只看 CSS 有沒有退路）、JS 驅動的動畫、跨網域樣式表、圖片或半透明漸層上的字、一直不在視窗內或量測點打不到的字（輪播其他張、pointer-events:none）、shadow DOM 內部。`focus-visible` 若因先前有滑鼠操作而沒觸發 `:focus-visible`，`skipped` 會寫明；要確認就用 `browser_press_key` `Tab` 走幾站、每站 `browser_evaluate` 看 `document.activeElement` 的 outline / box-shadow。console error 不在腳本內，照 runner §跑單一 scenario 第 6 步收。
