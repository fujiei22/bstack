# 3D 畫質規範

> 來源：繁中改寫並取交集，非逐字翻譯、沒有複製程式碼——scottstts/Threejs-Awesome-Graphics-Agent-Skills @9384ecd（threejs-reference-reading、threejs-visual-validation：風格決定做法、錨定原則、分層截圖、在問題所在的那層修）、achimala/dream-loop @9bddb90（pro-mode workflow：對照參考圖逐項評分、卡住就重想）。色彩管線依 three.js 官方 Color management 文件。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。
>
> **數字與宣稱分四種**，讀的時候分清楚：
> - 標「實測」：2026-12 用一個原型頁驗過（three.js 0.187.0、本機 Playwright 1.59 內建 Chromium、無 GPU 的軟體繪製）。
> - 標「原始碼」：讀 three.js 0.187.0 的原始碼確認，沒做畫面測試。
> - 標「起始值」：bstack 自訂的起點，沒有對錯，照 §5 的截圖調。合格門檻與輪數上限也是 bstack 自訂。
> - 其他沒標的：上述來源的通則，沒在 bstack 實測，照做時以自己的截圖為準。
>
> **誰讀**：`design.three_d.use=true`（brainstorm §3D 題 user 選了用 3D）時，做 3D 場景的人讀完 `webgl-3d.md` 接著讀本檔：三版的每一版 subagent、施工時改到 3D 場景的 task。`webgl-3d.md` 管做得對（載入、退路、無障礙、效能），本檔管做得好看。

## 1. 動工前：宣告風格、參考與招牌元素

三版說明（或施工時的 spec「設計方向」段）寫這三行，之後每一張截圖都拿來對照：

1. **風格**（選一）：寫實／風格化（低多邊形、黏土、卡通、線稿……）／抽象（資料、幾何、粒子）。
2. **參考**：user 給的圖，或 user 指名的公開作品。沒有就寫一段目標畫面：光從哪個方向來、什麼時間、主要材質、前中後景各有什麼。參考只拿來對照，不放進頁面、不照抄（版權，見 `content-guidelines.md`）。
3. **招牌元素** 2–5 個：這個畫面靠什麼被記住，例如「挑高中庭灑下的一道光」「等高線一層層疊出的山形」。招牌元素要當成設計過的結構來做，不能用方塊、圓柱帶過。

**風格只改上色、光和調色，不改結構正確**。風格化不是幾何粗糙的藉口：地面要平、牆要直、接合處要接上、重複的東西節奏一致。兩種失敗：

- 處處偏離真實（形體、光、接地全丟），結果是廉價卡通，不是風格。
- 把刻意的不合理「修正」掉（例如漂浮的島被放回地面），畫面就失去它的特色。刻意的不合理用一句話寫明，只限在那個元素，其他部分照常合理。

## 2. 不分風格都要做到

例外只有一個：**抽象風格（資料、粒子）不適用「光：三層」「接地」「縱深」三段**。資料的位置與顏色本身就是資訊，霧會讓遠處的資料點變淡、等於扭曲資料，光影會讓同值的點看起來不同色。抽象風格照 §3 那一列，色彩管線與「不靠後製」照常適用。

### 色彩管線

- **貼圖**：顏色貼圖設 `texture.colorSpace = THREE.SRGBColorSpace`；法線、粗糙度、金屬度這類資料貼圖不要設（保持預設）。設反了，顏色會發灰、凹凸會歪。
- **色調映射設在 `renderer.toneMapping`**：有後製時，renderer 畫到中間的畫布時不做色調映射，由最後一個 `OutputPass` 照 `renderer.toneMapping` 的設定做一次（原始碼）。不要在 shader 或調色裡再自己做一次。
- **選哪一種色調映射**（實測：同一個場景，主光 2.5、半球光 0.6、環境貼圖 0.6，霧色等於背景色）：

| 情況 | 用 | 實測結果 |
|---|---|---|
| 顏色要接近設計 token、場景淡入頁面背景（多數網站） | `NeutralToneMapping` | 色相與飽和度保留；霧淡入處和背景只差 1–2（0–255 的色階） |
| 寫實、場景自帶背景、不必和頁面接色 | `AgXToneMapping` | 飽和度明顯降低；霧中的地面比背景暗 3–9，看得出一條接縫 |
| 不做 | `NoToneMapping` | 光加總超過 1 的地方直接過曝，地面變成 (255,255,235) |

  原因：three.js 的 shader 先做色調映射、再混霧（原始碼），`scene.background` 設成顏色時也不經色調映射，所以霧色和背景色本身相同；差別出在物體顏色先被 AgX 改暗，霧還沒完全蓋住的那段距離就露出來。Neutral 對這個亮度範圍改動很小，所以接得上。不要去調霧色補償。

- **要和 token 一模一樣的平面色**（標示、色塊）：材質設 `toneMapped: false`。實測 AgX 下 `#0f74c5` 經過色調映射讀回 (63,136,187)，設了以後讀回 (15,116,197)，和 token 相同。

### 光：三層

- **主光**：有方向、會投影（`DirectionalLight` 或 `SpotLight`），決定哪一面亮、哪一面暗。
- **補光**：環境貼圖（§4）或 `HemisphereLight`，讓背光面有層次。實測：拿掉半球光和環境貼圖，背光面與影子變成純黑。
- **分離**：主體和背景要有亮度差，靠從後方打的輪廓光、較暗或較亮的背景，或霧。
- **不准只放一盞 `AmbientLight`**：沒有明暗面，形體是扁的。
- **金屬一定要有環境貼圖**：實測 `metalness: 1` 沒有環境貼圖時是一顆黑球，只剩主光一個亮點，有半球光也一樣。

### 接地

物體接觸地面處要有影子，不然看起來浮著。

- 即時陰影：`renderer.shadowMap.enabled = true`，類型用 `PCFShadowMap` 或 `VSMShadowMap`。**0.187 已移除 `PCFSoftShadowMap`**：實測設了會印一行 warning，退回 `PCFShadowMap`，退路測試的 console 檢查會被這行干擾。
- 陰影相機的範圍框緊主體（範圍越大影子越糊）；`mapSize` 2048，窄視口 1024。
- `bias` 從 -0.0005、`normalBias` 從 0.02 起調（起始值）：表面出現條紋就加大，影子和物體分開就減小。
- 低階裝置關掉即時陰影時，在物體下方放一張半透明的漸層影子貼片，不是直接不要影子。

### 縱深

遠處不能和近處一樣清楚、一樣飽和。用霧（`scene.fog = new THREE.Fog(背景色, 近, 遠)`，霧色等於背景色），或讓前中後景的亮度與飽和度遞減。

### 形體

- **剪影先對**：第一眼看到的是輪廓，比例錯了，材質再好都救不回來。
- **邊角要倒角**（寫實、黏土，以及程式生成的模型；低多邊形、線稿依風格可以不做）：完全直角的方塊在光下抓不到高光邊，看起來像軟體的預設物件。核心的 `ExtrudeGeometry` 就有 `bevelEnabled`，不必多載 addon。
- **著色方式全場一致**：平滑著色和平面著色（`flatShading`）不要混用。
- **重複的東西要有變化**：自然物（樹、石頭）的大小、角度、色調各差 15–25%（來源的通則）；人造物用規則的節奏（固定間距、交替）。不要完全相同的複製。
- **材質不要全場同一組參數**：粗糙度依實物分開設；金屬度只用 0 或 1。

### 不靠後製

關掉後製（光暈、調色、景深）畫面仍要成立，後製只能加分。三版 mockup 不用後製：每多一個 addon 檔就要多加一筆 integrity（`webgl-3d.md` §2）。

## 3. 各風格的起始值

表裡的參數都是起始值，不是終點，照 §5 的截圖調。風格名稱旁的「實測」表示該寫法在原型頁畫得出來、console 沒有錯誤，不代表效果已調好。

| 風格 | 材質 | 光 | 色調映射 | 影子 | 常見錯 |
|---|---|---|---|---|---|
| 寫實 | `MeshStandardMaterial` / `MeshPhysicalMaterial`，粗糙度依實物 | 主光＋環境貼圖，必要時加輪廓光 | AgX（場景自帶背景）或 Neutral | 即時陰影 | 粗糙度全一樣像塑膠；金屬沒有環境貼圖 |
| 低多邊形（實測） | `MeshStandardMaterial`，`flatShading: true`，低細分 | 主光＋半球光 | Neutral | 即時陰影 | 平滑與平面著色混用 |
| 黏土、柔和 | 粗糙度 0.8–1、低飽和 | 環境貼圖為主、主光弱 | Neutral | `VSMShadowMap` 柔影或影子貼片 | 對比太低，一片灰 |
| 卡通（實測） | `MeshToonMaterial`，`gradientMap` 用 3 階、`NearestFilter` 的 `DataTexture` | 主光決定明暗分界，補光弱 | Neutral | 硬邊影子 | 階數太多又變回寫實 |
| 線稿、技術圖（實測） | 面用淺色材質；邊線 `new THREE.EdgesGeometry(geometry, 30)` 配 `LineSegments` | 不重要，靠線 | Neutral 或不做 | 可省，用接地線 | 線太粗太密 |
| 抽象（資料、粒子） | `MeshBasicMaterial` / `PointsMaterial`，`toneMapped: false` 保留 token 色 | 通常不需要 | 不做或 Neutral | 通常不需要 | 數量太多糊成一片 |

## 4. 環境貼圖寫法

`RoomEnvironment` 是 addon，只再 import `three`，所以只要多一筆 integrity（實測可載入）：

```html
<script type="importmap">
{
  "imports": {
    "three": "https://unpkg.com/three@0.187.0/build/three.module.js",
    "three/addons/": "https://unpkg.com/three@0.187.0/examples/jsm/"
  },
  "integrity": {
    "https://unpkg.com/three@0.187.0/build/three.module.js": "sha384-T/E3B9AvPtLn5PKD7aTSFqizQcA4kHDfU0lub7u0fvM4w9BMGcSb3yI7r5LqMAMn",
    "https://unpkg.com/three@0.187.0/build/three.core.js": "sha384-drH6BueSlcvoXCwAqWkNJvXwu2Ax3mnGOmZnIXaomedIw+uXSP9Bf/XIUINgLUW+",
    "https://unpkg.com/three@0.187.0/examples/jsm/environments/RoomEnvironment.js": "sha384-/H49oz0ZtMgJNgMZ+OhhuMuKBOsaiC3kY0/PZSvgJJXAOJJwmSBJjzlV5lJul3MB"
  }
}
</script>
<script type="module">
  import * as THREE from 'three';
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
  // renderer、scene 建好之後：
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;   // 起始值（原型頁用這個值）；暗面太亮就降
</script>
```

## 5. 驗收：分層看、對照參考、卡住就重想

### 加一個網址參數 `?look=`

和 `webgl-3d.md` §7 的參數一樣，只改顯示、沒有副作用：

| 參數 | 作用 | 寫法 |
|---|---|---|
| `?look=clay` | 全部換成同一種灰色材質，只看形體和光 | `scene.overrideMaterial = new THREE.MeshStandardMaterial({ color: 0xbfbfbf, roughness: 0.9 })`（實測可用）。線和點也會被換掉（原始碼：只看材質的 `allowOverride`，不分物件種類），先把它們的材質設 `allowOverride = false` 保留原樣 |
| `?look=albedo` | 換成不受光的原色，只看配色 | 每個 mesh 換成 `new THREE.MeshBasicMaterial({ color: 原本的 color, map: 原本的 map, toneMapped: false })`（實測可用；帶 map 是因為模型檔的顏色多半在貼圖裡、`color` 是白的）。一個物件有多個材質時（`material` 是陣列）逐一換 |
| 不帶 | 成品 | |

### 要拍哪些

`webgl-3d.md` §7 要拍的每一個位置（捲動停點或固定角度），成品之外再各拍一張 `?look=clay`。可轉角度的場景另拍一個平常不會停的角度（背面或低角度），看有沒有破洞、穿插、懸空。

### 逐層找問題，在問題所在的那層修

| 看到什麼 | 在哪張看 | 修哪裡 |
|---|---|---|
| 形體不像、比例錯、穿插、浮空 | clay | 幾何 |
| 整片平、暗面死黑、沒有接地 | clay | 光、影子 |
| 配色不對 | albedo | 材質顏色、token |
| 塑膠感、太亮或太暗 | 成品 | 材質參數、曝光 |

**不准用調色蓋問題**：形體或光的問題用曝光、飽和度、後製去遮，換個角度就露餡。

### 對照參考評分

把成品截圖和 §1 的參考放在一起，照四項打分；每個扣分點寫出位置、原因和改法（「看起來假」不算，要寫是哪個表面、為什麼假、怎麼改）：

| 項目 | 分數 | 看什麼 |
|---|---|---|
| 構圖 | 0–3 | 鏡頭位置、主體的位置與大小、留白；每個停點主體都在畫面內、沒被裁掉或背對鏡頭 |
| 光 | 0–3 | 明暗面清楚、有接地、有縱深；暗面不是死黑 |
| 材質 | 0–3 | 每個表面像它該是的東西，沒有塑膠感、沒有預設灰 |
| 細節 | 0–1 | §1 的招牌元素都做出來了 |

**合格**：總分 ≥7，且招牌元素都在（門檻是 bstack 自訂）。誠實 placeholder 與抽象風格的算法見 §6。

**誰評**：三版階段每一版的 subagent 自己評、自己修，交件時附最後一次的分數與扣分點；主 agent 收件時用同一張表抽查。施工階段由做 3D 場景那個 task 的執行者評。

### 卡住就重想

- 連兩輪總分沒進步 1 分，或同一個扣分點被點名兩次：停止微調，回頭檢查大方向（鏡頭、光的方向、模型做法、風格選錯），做一次大改。
- 大改後還是沒進步：停下來，把截圖和扣分點給 user 看，問要不要接受現況。三版階段這一步由主 agent 收件時一起列出，不是每一版各自去問 user。
- 最多 3 輪（2 輪微調、1 次大改），三版階段與施工階段都一樣。三版階段算在每一版 subagent 自己的工作裡，不佔 design-direction 產出自檢的 2 輪修正，到上限附分數與扣分點交件；施工階段到上限就停下問 user。

## 6. 依模型來源與風格調整要求

| 模型來源（`three_d.model_source`） | 要求 |
|---|---|
| user 提供（`user`） | 不改模型本身；功夫放在光、材質微調、構圖 |
| 程式生成（`procedural`） | §2 全部；招牌元素要有結構：接合、厚度、倒角 |
| 沿用既有場景（`three_d.existing=true`） | 只對這次改到的部分評分與檢查；沒改到的部分不要求補齊，看到的問題寫進回報 |
| 誠實 placeholder（`placeholder`） | 只要求光、構圖、接地正確，畫面標明「模型待補」；評分不算材質與細節，滿分改 6，合格 ≥4。§1 的招牌元素照寫，但只用來定構圖，不要求做出來（不用「招牌元素不能用方塊帶過」那條） |
| 抽象風格（任何來源） | 不算 §5 評分表的「光」：滿分改 7，合格 ≥5；改看資料讀不讀得出來（同值同色、遠近不改變顏色） |

**窄視口與低階裝置**：照 `webgl-3d.md` §6 降解析度和數量，影子 `mapSize` 降到 1024 或改用影子貼片；環境貼圖與三層光保留，那是畫質的底，不是裝飾（抽象風格本來就不套三層光，照 §2 開頭的例外）。
