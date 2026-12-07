# 3D 場景規範（three.js / WebGL）

> 本檔為 bstack 自撰。版本、integrity 值與 §4、§5、§7 的做法於 2026-12 用一個測試頁實測（本機 Playwright 1.59 的函式庫與 CLI，用它內建的 Chromium，無 GPU、軟體繪製；其他版本或沒有 GPU 的 CI 能不能畫 WebGL 沒驗過）：three.js 0.187.0 在 unpkg 與 jsDelivr 的非壓縮 build 雜湊值一致；測試頁的三個捲動位置、`?webgl=off`、`?motion=reduce`、integrity 不符四種情況都照預期顯示；inline React 與 three.js 同頁可用（§2）；oklch 色值直接交給 three.js 會變成白色，§3 的轉換寫法可以取回正確顏色。
>
> **前提**：brainstorm §3D 題 user 選了用 3D（`design.three_d.use=true`）。沒選就不准用 three.js / WebGL 做場景，本檔也不用讀。
>
> **誰讀**：`three_d.use=true` 時，design-direction 每一版的 subagent（spawn 範本會給本檔與 `webgl-3d-quality.md` 的路徑，兩份都讀完才准寫 three.js）；execute-plan §前端檔處理 的「3D 場景」段，施工時碰到 3D 場景的 task 動工前；design-language §對齊檢查清單 第 5 項，這次改動含 3D 場景時；frontend-test 矩陣「改動畫 / 過場 / 捲動效果」列，頁面含 3D 場景時。畫面好不好看（風格、光、材質、分層驗收）在 `webgl-3d-quality.md`，本檔管做得對。
>
> 本檔是 `motion.md` 的補充：時長、緩動、減少動態、超過 5 秒的循環要能暫停、`transform` / `opacity` 底線，都照 `motion.md`。這裡只寫 3D 場景多出來的事。

## 1. 先過理由關：3D 是內容，還是裝飾

user 選了用 3D，三版就都用 3D，差別放在場景的做法（捲動穿越、可轉角度的檢視、局部嵌入）和其他設計軸。理由關檢查的是**這個場景有沒有承載內容**，不是要不要用 3D。

3D 可以是設計的核心，例如建築事務所網站讓人穿過一個空間、產品頁讓人從各個角度看產品。但「加一個會轉的物件比較有質感」仍是 `motion.md` §2 說的裝飾。

**判準**：拿掉 3D，換成**幾張靜態圖或一段影片**，頁面要講的事就講不清楚，才算 3D 是內容。常見的成立情境：

- 主角本身是立體的：空間、建築、產品、地形，使用者要換角度或穿越它才看得懂
- 捲動敘事的主線就是一段空間旅程，每一段捲動對應一段要讀的內容
- 資料本身有空間維度（座標、立體結構）

**不算**：沒有對應內容的旋轉物件、漂浮粒子背景、跟著滑鼠傾斜的卡片、只為了「看起來高級」的光暈與景深。

**理由句**（用 3D 的版本一定要交，格式固定）：

> 這個場景讓使用者 **〈動作〉** 來看 **〈內容〉**；換成幾張靜態圖或一段影片做不到，因為 **〈原因〉**。

- 〈內容〉必須點名真實內容裡的具體對象：哪一個空間、哪一個零件、哪一段旅程。「產品」「質感」「品牌氛圍」不算。
- 〈動作〉必須寫使用者實際做的事：轉動、穿越、捲動時看到什麼依序出現。
- **主 agent 審**：把這句套到任何一個同類網站都還成立，就是萬用句，代表場景沒有承載內容。退回給那一版的 subagent 改場景，讓它對應到具體內容，不是改寫一句話過關，也不是改回平面（user 已選用 3D）。這次退回算進 design-direction 產出自檢的 2 輪修正；改完重新對骨架指紋與刻度的門檻。

**理由成立就放手用**：理由成立時，3D 場景可以占滿首屏，也可以是整頁的骨架。

**3D 不綁 Motion 刻度**：捲動驅動的空間旅程通常是 Motion 8–10；只能手動轉角度的產品檢視可以是 Motion 3。

## 2. 載入：mockup 與正式專案不同

### 三版 mockup（單一 HTML，從 CDN 載入）

一律固定版本，並在 import map 寫 `integrity`。兩個雜湊值直接抄，自己生不出來：

```html
<script type="importmap">
{
  "imports": {
    "three": "https://unpkg.com/three@0.187.0/build/three.module.js"
  },
  "integrity": {
    "https://unpkg.com/three@0.187.0/build/three.module.js": "sha384-T/E3B9AvPtLn5PKD7aTSFqizQcA4kHDfU0lub7u0fvM4w9BMGcSb3yI7r5LqMAMn",
    "https://unpkg.com/three@0.187.0/build/three.core.js": "sha384-drH6BueSlcvoXCwAqWkNJvXwu2Ax3mnGOmZnIXaomedIw+uXSP9Bf/XIUINgLUW+"
  }
}
</script>
```

- **兩個檔都要寫**：`three.module.js` 會再載入同目錄的 `three.core.js`，只寫一個等於另一個沒有防線。
- **用非壓縮的 build**：jsDelivr 的 `.min.js` 是它即時壓縮產生的，檔案內容可能變，不能用 integrity；unpkg 沒有 `.min.js`。
- **import map 放在所有 `type="module"` 的 script 之前。**
- **examples / addons**（例如 `GLTFLoader`）：沒有必要就不用。要用時固定 `three@0.187.0` 底下的路徑，把它**和它再 import 的每一個檔**的雜湊值都加進 `integrity`；沒列到的網址會照樣載入、不做檢查。
- **換版本時重算雜湊值**，每個檔各算一次：

```bash
curl -sL https://unpkg.com/three@<版本>/build/three.core.js | openssl dgst -sha384 -binary | openssl base64 -A
```

**和 inline React 一起用**：React / Babel 照 `react-setup.md`，Babel 的 script 維持 `type="text/babel"`、不改成 module。`text/babel` 裡不能寫 `import`，改由一段 module script 把 three 交給 `window`，React 元件等它到了再用：

```html
<script type="module">
  import * as THREE from 'three';
  window.THREE = THREE;
  dispatchEvent(new Event('three-ready'));
</script>
<script type="text/babel">
  function useThree() {
    const [T, setT] = React.useState(window.THREE || null);
    React.useEffect(() => {
      if (T) return;
      const on = () => setT(window.THREE);
      addEventListener('three-ready', on);
      return () => removeEventListener('three-ready', on);
    }, []);
    return T;   // null 時先顯示退路畫面（§4）
  }
  Object.assign(window, { useThree });   // 不同 babel script 之間不共用 scope（react-setup.md 規矩 2）
</script>
```

### 正式專案

- 專案已經有 three.js 就沿用它的版本，不另裝第二份。
- 專案有套件管理與建置流程（有 `package.json` 且頁面經過打包）：走套件管理安裝固定版本（例如 `npm install three@0.187.0`），不要從 CDN 載入。
- 沒有套件管理的專案（純靜態 HTML、伺服器樣板直接輸出頁面）：照上面 mockup 的寫法從 CDN 載入，固定版本、每個檔都寫 `integrity`。不要為了 three.js 替專案導入一套建置流程。
- 兩種都是新增外部依賴，屬於 rules.md §Auto-fix 的危險類，先問 user 用哪一種。
- **場景程式拆成外部檔**（`<script type="module" src="js/scene.js">`）後，`file://` 開頁面會載不到它（瀏覽器擋跨來源的 module，實測整頁停在退路）；本機檢視與截圖一律用 §3 的本機伺服器。只有寫在 HTML 裡的 module 才能直接用 `file://` 開。

## 3. 內容、顏色、模型

**內容不能只在 canvas 裡**。canvas 裡畫出來的字，對螢幕閱讀器、搜尋引擎、複製貼上、瀏覽器翻譯都不存在。

- 標題、說明、作品名、價格這類要讀的內容，一律放在 DOM。3D 場景是陪襯或視覺化，不是文字的唯一載體。
- canvas 加 `aria-hidden="true"`。場景本身有要傳達的資訊時，在 DOM 補一段等義的文字描述。
- 場景裡能點的東西（例如點建築打開作品頁）要有對應的 DOM 連結或按鈕，鍵盤可以操作、看得到焦點框。
- 自動量測只量得到 DOM，量不到 canvas 裡的字、對比和點擊區。這也是不要把字畫進 canvas 的原因。

**顏色**：材質、光源、霧、背景色一律取設計語言的值，從 CSS 變數讀，不在 JS 裡另寫色碼。光照產生的明暗不算新顏色。

three.js 只認 hex、rgb、hsl 和顏色名稱，**讀不懂 oklch**：直接交給它只會在 console 印一行 warning，顏色變成白色。bstack 的色彩推導用 oklch，所以一律先轉成 RGB：

```js
function tokenColor(THREE, name) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
  x.fillStyle = v; x.fillRect(0, 0, 1, 1);
  const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}
```

**疊在場景上的文字**：背後的畫面會動，對比會跟著變。文字要有實心或半透明的底，§7 每個捲動位置的截圖上對比都要過 4.5:1。

**模型與 poster 的來源**：照 brainstorm §3D 題 user 選的 `three_d.model_source`，三版共用同一個來源。

- `user`：用 user 給的模型檔，三版共用同一批，不各自找。
- `procedural`：用程式依規則生成（地形、幾何、資料）；畫質要求見 `webgl-3d-quality.md` §6。
- `placeholder`：用基本幾何做**誠實 placeholder**，畫面上標明「模型待補」。不要用方塊、圓柱拼出一個假產品，那等於 `content-guidelines.md` 禁止的手畫物品。
- 做的途中發現選的來源做不到（例如主角是真實產品、程式拼不出來）：停下來回報主 agent 改問 user，不要自己換來源。
- mockup 階段的 poster（§4 的退路畫面）用誠實 placeholder 加 DOM 文字即可，不必做出和場景構圖相同的圖；正式專案再換成場景的定格截圖。
- 本機的模型檔不要從 `file://` 頁面直接載入，改用 `node <plugin 根>/scripts/static-serve.mjs <站根> <port>` 起本機伺服器（plugin 根是 spawn 範本給的 `<skill 絕對路徑>` 往上兩層），或寫成 data URI。用伺服器時，§7 的截圖網址從 `file:///…` 換成 `http://localhost:<port>/…`。

## 4. 退路：三種情況都要能看

**原則同 `motion.md` §4「預設可見」**：poster 與 DOM 文字預設就顯示，場景成功畫出第一格之後，才把 canvas 換上來。反過來寫（預設藏 poster、失敗才顯示）時，CDN 斷線或 integrity 不符會讓 module 整段不執行，頁面只剩空白。

1. **WebGL 不能用、three.js 沒載到、JS 出錯**：
   - 建立 renderer 之前，先用一個**另外建立、用完就丟**的 canvas 探測 `getContext('webgl2')`；拿不到就直接走退路，不要呼叫 `WebGLRenderer`（three.js 建立失敗時會先印一行 console error，退路測試就會被當成失敗）。不要拿場景的 canvas 探測：同一個 canvas 第一次 `getContext` 就把參數定死，three.js 之後傳的 `antialias`、`alpha` 會被忽略。
   - 另寫一段傳統 script 設逾時：時間到場景還沒就緒，就標成退路。module 載不到時只有這段會執行。**逾時不要短於 20 秒**：實測 CDN 沒有快取時，軟體繪製的截圖環境要 9.4–11.4 秒才畫出第一格（原型頁量兩次、一個建築網站試跑量一次），設 8 秒會把正常載入誤判成退路。
2. **`prefers-reduced-motion: reduce`**：停掉相機飛行、自動旋轉、粒子漂移；捲動時直接跳到各段的定格畫面，或整段換成 poster。CSS 的兜底管不到 three.js，要自己讀 `matchMedia('(prefers-reduced-motion: reduce)')`（`motion.md` §5）。
3. **低階手機**：降低解析度和數量（§6），不是整個拿掉。

**場景狀態寫在 `<html>` 上**：成功畫出第一格設 `data-scene="ready"`，走退路設 `data-scene="fallback"`。截圖與測試依要拍的畫面等對應的值（§7）：拍場景等 `ready`，拍退路等 `fallback`。只等屬性出現不夠，場景失敗時拍到的會是 poster。

## 5. 捲動與互動

- **不攔截原生捲動**：不對 `wheel` / `touchmove` 呼叫 `preventDefault`，不做「捲一下跳一段」的 scroll-jacking。使用者的捲動速度、慣性、鍵盤翻頁、拖拉捲軸都要照常可用。
- **高捲動區加黏住的舞台**：
  - 外層高度用 `svh` 這類穩定單位，例如 `height: 400svh`。不要用 `dvh`：手機網址列伸縮時 `dvh` 會變，總高跟著變，捲到一半場景就跳動（`motion.md` §6）。
  - 內層 `position: sticky; top: 0; height: 100dvh` 放 canvas。外層的祖先元素有 `overflow: hidden` 或 `auto` 時，sticky 會失效。
  - 捲動進度：`Math.min(Math.max(-outer.getBoundingClientRect().top / (outer.offsetHeight - innerHeight), 0), 1)`，再把 0–1 對應到相機路徑或時間軸。
- **捲動事件只記進度，渲染放進 `requestAnimationFrame`**：每格最多算一次、畫一次，不要在 `scroll` 事件裡直接渲染。
- **用進度算位置，不累加差值**：從錨點跳進來、重新整理、按上一頁回來時，場景要和捲動位置對得上。累加每次捲動的差值，跳轉後就會錯位。
- **時長**：捲動驅動的動畫跟著進度走，沒有時長。點擊觸發的相機移動算頁面層級過場，照 `motion.md` §3 不超過 500ms；需要更長的旅程（例如穿越整個空間），就改成捲動驅動，讓使用者自己控制速度。
- **跟著進度出現的文字段落**，仍照 `motion.md` §4「預設可見」，JS 沒跑時內容不能卡在透明。
- **讓人轉角度看產品時，不要用 OrbitControls 接在滿版舞台上**：它會把 canvas 設成 `touch-action: none`，滾輪縮放也會攔截捲動，手機上整頁捲不動。改成放在不滿版的框內，設 `enableZoom = false`、把 `touch-action` 改回 `pan-y`；或用 DOM 按鈕切換幾個固定角度。

## 6. 效能底線

- **像素比上限**：`renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`，窄視口（≤820px）上限 1.5。
- **看不到就停**：canvas 離開視窗（`IntersectionObserver`）或分頁被切走（`visibilitychange`）時停止渲染；畫面靜止時不要每格重畫。
- **共用 renderer**：一頁盡量只用一個 WebGL context。瀏覽器同時能開的 context 有上限，手機更少，每個都吃 GPU 記憶體。要多個場景時，用同一個 renderer 切換，或讓離開視窗的停止渲染。
- **數量分級**：粒子數、實例數依視窗寬度分級，窄視口至少減半；貼圖邊長 ≤2048。
- **尺寸交給 CSS**：canvas 的大小由 CSS 決定，視窗改變時（節流）讀 `canvas.clientWidth` / `clientHeight`，呼叫 `renderer.setSize(w, h, false)`（第三個參數 `false` 表示不覆寫 CSS 尺寸），再更新 `camera.aspect` 與 `camera.updateProjectionMatrix()`。手機網址列伸縮造成的小幅高度變化可以略過。
- **離開要清乾淨**：元件卸載或換頁時 `dispose()` geometry、material、texture 和 renderer。
- **首屏不等 3D**：poster 和文字先出來，場景就緒再淡入（只動 `opacity`）。

## 7. 怎麼檢查

**頁面要支援網址參數**，讓截圖指令和測試工具都能驗。這些參數只改顯示，沒有副作用；正式專案保留它們，frontend-test 才能用（只在開發環境啟用時，測正式 build 的步驟改列手動驗證）：

| 參數 | 作用 | 誰要做 |
|---|---|---|
| `?progress=0.5` | 不看捲動，場景直接停在這個進度（0–1） | 捲動驅動的場景 |
| `?view=1` | 直接停在第 n 個固定角度 | 可轉角度、不跟著捲動的場景 |
| `?webgl=off` | 當作 WebGL 不能用，走退路 | 全部 |
| `?motion=reduce` | 當作使用者開了減少動態 | 全部 |

**三版 mockup 的截圖**：等待條件依要拍的畫面而定，失敗就逾時、不出圖：

- 拍場景的，包括 design-direction 原本每版兩張（主尺寸、390 寬）：等 `html[data-fonts-ready][data-scene="ready"]`。
- 拍退路的：等 `html[data-fonts-ready][data-scene="fallback"]`。

捲動驅動的場景另加下面 5 張。除了 0、0.5、1，**每一段內容對應的停點**（例如第 2 段文字出現時的進度）也各拍一張成品，檔名用進度值（`-p30`）：0、0.5、1 之間可能正好有一段鏡頭沒對準主體，只拍三張會漏掉。

```bash
npx playwright screenshot "file:///<絕對路徑>.html?progress=0" "<輸出>-p0.png" "--viewport-size=<output_size>" "--wait-for-selector=html[data-fonts-ready][data-scene=ready]"
npx playwright screenshot "file:///<絕對路徑>.html?progress=0.5" "<輸出>-p50.png" "--viewport-size=<output_size>" "--wait-for-selector=html[data-fonts-ready][data-scene=ready]"
npx playwright screenshot "file:///<絕對路徑>.html?progress=1" "<輸出>-p100.png" "--viewport-size=<output_size>" "--wait-for-selector=html[data-fonts-ready][data-scene=ready]"
npx playwright screenshot "file:///<絕對路徑>.html?webgl=off" "<輸出>-fallback.png" "--viewport-size=<output_size>" "--wait-for-selector=html[data-fonts-ready][data-scene=fallback]"
npx playwright screenshot "file:///<絕對路徑>.html?progress=0.5&motion=reduce" "<輸出>-reduce.png" "--viewport-size=390,844" "--wait-for-selector=html[data-fonts-ready][data-scene=ready]"
```

可轉角度、不跟著捲動的場景：把前三張換成 `?view=1`、`?view=2` 兩個固定角度（檔名 `-v1`、`-v2`），共 4 張。

逐張看：
1. 捲動進度或角度不同的幾張，畫面確實不同；**每一張主體都在畫面內**，沒被裁掉、沒背對鏡頭、沒被前景擋住；疊在場景前的文字都讀得清楚、對比夠。
2. `fallback` 那張有 poster 和全部文字，頁面讀得完。
3. `reduce` 那張場景停在定格，內容全部看得到。

**畫質**：上面拍場景的每一個位置，再各拍一張 `?look=clay`，照 `webgl-3d-quality.md` §5 分層看、評分；未合格時照該節「卡住就重想」處理：三版階段到上限就附分數與扣分點交件，施工階段到上限就停下問 user，不要卡著不交。

**frontend-test**：runner 用同樣的網址參數導覽，不需要改瀏覽器啟動參數。拍場景、量測前等 `html[data-scene="ready"]`，驗退路時等 `fallback`：

- `?webgl=off` 那次 console 不能有 error。
- 拍一張 `?motion=reduce`。
- 頁面沒有這些參數時，對應的步驟列成手動驗證。
- 系統層級的減少動態和 CPU 降速，工具能模擬就直接驗；不能時，照 frontend-test 現行寫法列成「手動驗證」待辦：
  - 開系統的減少動態再看一次。
  - 390 寬、CPU 降速 4–6 倍，快速上下捲兩輪，不能掉格、白塊、內容跳動。
