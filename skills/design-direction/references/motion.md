# 動態效果規範（介面微互動、過場、捲動效果）

> 來源：繁中改寫並取交集，非逐字翻譯——jakubkrehel/skills @672ae44（better-motion）、Leonxlnx/taste-skill @952435f（motion.md）、cathrynlavery/diagram-design @8a6398c（animation.md）、zarazhangrui/frontend-slides @9906a34（animation-patterns）、JCodesMore/ai-website-cloner-template @14085f8（framer-and-motion）、oso95/scroll-world @71cc36d。各來源數字不同時取保守值。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。
>
> **誰讀**：design-direction 三版 mockup 有任何動畫或過場時；design-language §對齊檢查清單 第 5 項（這次改動含動畫時）；frontend-test 矩陣「改動畫 / 捲動效果」列。**不管**：簡報、影片、動畫產線（design-direction §適用邊界 已排除）。
>
> **該區已有動態慣例**（既有 `transition` 時長、緩動變數）→ 沿用該區的值，本檔只補「該區沒有規定」的部分；與本檔數字不同不算錯。

## 1. 先問：這個動畫由什麼帶動

| 帶動來源 | 例 | 要驗的事 |
|---|---|---|
| 時間（載入後自動播） | 進場淡入、輪播 | 播完停在哪；>5 秒的循環能不能暫停 |
| 捲動進場（進到視窗觸發一次） | 區塊浮現 | 往回捲再往下捲會不會重播或卡在半透明 |
| 連續捲動（捲動距離直接驅動） | 視差、捲動敘事 | 手機快速捲動掉不掉格（見 §6） |
| 點擊 / 滑過 | 選單展開、按下回饋 | 動畫中再點一次會不會卡住 |
| 游標位置 | 跟隨游標的光暈 | 觸控裝置上有沒有退路 |

**為什麼先分類**：不同帶動來源壞掉的方式不同；不分類就只會測「看起來有在動」，測不到往回捲、連點、觸控這些真正會出事的路徑。

## 2. 該不該動

- **越常用的東西越不動**：每天按幾十次的按鈕、表格列、側欄項目，回饋要短到幾乎察覺不到；一天看一次的歡迎畫面才有資格演。**為什麼**：重複看的動畫第三次就變成等待。
- **一次編排好的進場勝過到處散落的小動作**：頁面載入時一段錯落淡入（每項延遲 30–60ms）比十個元件各自彈跳更像有人設計過。
- **不當裝飾用**：漸層網紋背景、3D 傾斜卡片、粒子背景、發光脈衝、彈跳——只為了「有質感」而加時，這些是 AI 頁面的常見裝飾（見 `content-guidelines.md`），不是動態設計。**例外**：3D 場景或粒子本身承載內容或概念（拿掉、換成靜態圖就講不清楚）時可以用，而且可以是整頁的核心；先過 `webgl-3d.md` §1 的理由關，載入、退路與檢查照該檔。

## 3. 時長與緩動

| 情境 | 時長 |
|---|---|
| 按下回饋 | 90ms |
| hover 進入 / 離開 | 150ms / 120ms |
| 小元素（tooltip、勾選、切換鈕） | 150ms |
| 選單、下拉、popover | 200–250ms |
| modal、側邊抽屜 | 300–400ms |
| 頁面層級過場 | ≤ 500ms |

- **退場比進場短**（約 70–80%）：使用者要關掉的東西不該讓他等。
- **緩動只用一條主曲線**：進場與狀態變化用 ease-out 類，建議 `cubic-bezier(0.16, 1, 0.3, 1)`；`linear` 只給進度條、載入轉圈這類「等速才誠實」的東西。**為什麼**：一個介面混三四條曲線，動起來像不同人做的。
- **不彈跳**：spring 的 bounce 設 0、不用 overshoot 曲線。**為什麼**：彈跳讓元件看起來不穩，後台尤其不合適。
- **按下縮放**最多到 `scale(0.96)`；**位移**4–24px，超過 24px 像在飛。
- **從觸發點長出來**：選單、popover 的 `transform-origin` 設在觸發它的按鈕那一側。

## 4. 會動的只用 transform 與 opacity

- **位移、縮放、出現消失**只改 `transform`、`opacity`（必要時 `filter`）。改 `width` `height` `top` `margin` 會讓整頁重排，低階手機上會掉格。**顏色過渡不受此限**：hover 時背景色、文字色、邊框色的短過渡只重繪不重排，可以用。
- **該區已有刻意的版面動畫手法**（例：用 `grid-template-rows: 0fr → 1fr` 做展開收合，並寫了減少動態的退路）→ 沿用它，不要另寫一套；本條管的是新寫的動畫。
- **禁 `transition: all`**：會連帶動到你沒想到的屬性（顏色、陰影、版面），也會讓焦點框跟著淡入。明列屬性：`transition: opacity 150ms, transform 150ms`。
- **焦點框不做動畫**：鍵盤使用者按 Tab 的當下就要看到框，淡入 150ms 等於這段時間不知道焦點在哪。
- **動畫不能撐寬頁面**：滑入動畫的起點在視窗外時，手機上會出現橫向捲軸。可以在**那個動畫元素的直接外層**加 `overflow: clip`，但只限兩個條件都成立：① 量測確認橫捲來源就是這個動畫元素（拿掉動畫或停在終點時 `scrollWidth` 不再大於視窗寬）② 外層只包這個動畫元素，不是 `body`、`html` 或整個內容區。不符合的就不是動畫問題，是內容太寬——加 `overflow` 蓋掉等於藏溢出（frontend-test §證據分級 禁止的為過關而改），要改版面。
- **動畫不能永久藏內容**：用 `opacity: 0` 等待捲動觸發的內容，JS 沒跑、觀察器沒觸發、或使用者直接跳到錨點時，必須仍然看得到（預設可見、加 class 才隱藏，或設 fallback）。**為什麼**：「載入後內容還是隱藏的」是最難發現的壞法——截圖看起來只是空白區塊。

## 5. 減少動態與可暫停

- **`prefers-reduced-motion: reduce` 一律處理**：位移、縮放、視差、自動播放影片全部關掉，直接顯示完成狀態；可保留 ≤150ms 的透明度變化當狀態提示。
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
  }
  ```
  上面是兜底；元件自己的 JS 動畫（`requestAnimationFrame`、動畫函式庫）要另外讀 `matchMedia('(prefers-reduced-motion: reduce)')` 判斷，CSS 管不到它們。
- **超過 5 秒的循環或自動播放要能暫停**（WCAG 2.2.2）：輪播、跑馬燈、背景影片都要有看得見的暫停鈕。
- **不閃爍**：每秒閃超過 3 次的內容禁用（WCAG 2.3.1，可能誘發癲癇）。

## 6. 手機捲動與大型媒體（只在這兩種情況做）

**觸發條件（窄）**：這次改動有**捲動驅動的動畫**（§1 第 2、3 列），或首屏 / 背景有**影片、大圖序列、canvas 動畫**。一般按鈕過場、選單展開不必做本節。3D 場景（three.js / WebGL）另外照 `webgl-3d.md` §5–§7。

- 影片在第一格載入前顯示靜態預覽圖（`poster`）；iOS 自動播放要 `playsinline muted`。
- 全螢幕區塊高度用 `100dvh`（可先寫一行 `100vh` 當舊瀏覽器後備）；底部固定元素加 `env(safe-area-inset-bottom)`，`<meta name="viewport">` 帶 `viewport-fit=cover`。**為什麼**：手機網址列伸縮時 `100vh` 會被遮住一截。
- 網址列伸縮時只該改高度、不該讓版面重排：捲動中途內容跳動 = 用了會跟著變的單位去算版面。
- 實測：手機視口、DevTools CPU 降速 4–6 倍，快速上下捲兩輪，看有沒有掉格、白塊、內容跳動。

## 7. 怎麼檢查

1. **慢放**：DevTools Animations 面板調 10% 速度（或 `document.getAnimations().forEach(a => a.playbackRate = 0.1)`），看起點、中途、終點三格有沒有閃一下、跳位、被裁。
2. **打斷**：動畫進行中再點一次、往回捲、切到別的分頁再回來——不能卡在半途狀態。
3. **減少動態**：DevTools Rendering 面板模擬 `prefers-reduced-motion: reduce` 重看一次，內容要全部可見、無無限動畫。
4. **Tab 一輪**：焦點框立即出現、不跟著淡入。

## 8. 收尾可 grep 的線索

命中只代表「要看一下」，不是自動判錯（該區刻意且一致的慣例只算偏好，見 `interaction-floor.md` §6 的校準）：

| pattern | 問題 |
|---|---|
| `transition:\s*all` / `transition-all` | 動到沒想到的屬性 |
| `transition[^;]*(width\|height\|top\|left\|margin)` | 動版面屬性，會重排（該區既有的展開收合手法除外，見 §4） |
| `@keyframes` 或 `animation:` 但全專案沒有 `prefers-reduced-motion` | 沒有減少動態的退路 |
| `animation[^;]*infinite` | 無限循環：要能暫停、或 ≤5 秒 |
| `autoplay` 但同一標籤沒有 `muted` / `playsinline` | iOS 不播或跳全螢幕 |
| `:focus[^-{]*\{[^}]*transition` | 焦點框在做動畫 |
