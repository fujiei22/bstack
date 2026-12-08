---
name: design-language
description: |
  既有設計語言辨識與對齊（繁中）：畫面檔三層判斷唯一真相、區塊偵測、exact values、design-map.md 與設計配方、寫死值掃描、六項對齊檢查。
  載入：brainstorm 0b′ 判出畫面檔才載；execute-plan 動畫面檔的 task 前後必載。新設計決策交 design-direction。
---

# design-language

回答兩個問題：**這次改的地方屬於哪一套設計語言**、**那套語言長什麼樣**。不做設計決策（那是 `design-direction` 的事）；改**完**要驗畫面 → `frontend-test`。

## 使用契約（強制）

1. **先算 `involved`（低成本，必為第一步）**：拿呼叫端給的改動檔清單跑 §畫面檔判斷 的判定腳本。腳本會**先剔除 skill 定義目錄底下的檔**（路徑含 `skills/<name>/` 且該目錄有 `SKILL.md`——plugin 快取、專案 `.claude/skills/`（Claude Code）與 `.agents/skills/`（Codex）、repo `skills/` 都算；那是**工具範本**，不是這個專案的介面，輸出標 `EXCLUDED`），剩下的逐檔照三層判。
   **沒有任何 `SCREEN` → 立即回傳**（第 2 層只讀地圖的類型段，不跑失效檢查、不讀其他段）：`{involved:false, scope:null, scope_evidence:null, size:null, precedent:false, map_status:unknown}`，結束。
   > 為什麼這步必須在最前面：本 skill 隨 plugin 在每個啟用它的專案生效；不做會讓每個專案的每個 task（含純後端）都付一次偵測成本。
   > 為什麼錨定「含 `*/SKILL.md`」而非裸 `skills/`：有些專案有叫 `skills/` 的產品目錄；不做會把真實介面靜默排除。
2. **判 `size`**：依 §兩根尺 的判準表判小改／大改。**不看 Tier**。
3. 讀 `<專案>/docs/reference/design-map.md`；不存在 → 進 §首次偵測。
4. 存在 → 跑 §失效檢查；地圖的「配方：」那行是「未問（headless）」、而這輪是互動模式 → 照 §首次偵測 第 5a 步補問一次。
5. 查表得 `scope` 與 `scope_evidence`，依 §設計語言抽取 讀出該區塊的 exact values（該區有 §設計配方 就一併讀）。
6. 回傳六個欄位（見 §對外契約）。
7. 呼叫端為「小改」路徑 → 額外執行 §對齊檢查清單。

**禁止**：憑檔名／目錄名**猜**區塊歸屬（須有 token 來源檔佐證，路徑放進 `scope_evidence` 回傳）；憑印象寫 token 值（從實際檔案抄 exact values）；用 `Tier` 推導 `size`（見 §兩根尺）。

**落檔時機（硬規則）**：**不在 brainstorm Phase 0 當下寫任何檔**——此時仍在 `main`，`hooks/guard.mjs`（branch-safety 段）會 `exit 2` 擋掉 repo 內寫入；`design-map.md` 延到 **branch 建立後**落檔。

## §畫面檔判斷（唯一真相）

一個改動檔算不算**畫面檔**（改了會影響使用者看到的樣子、要對齊設計語言），依序過三層，**任一層命中就算，後面不用看**。三層的清單、pattern 與門檻**只住在** `scripts/screen-file-detect.mjs`（plugin 根底下；plugin 根 = 本 skill 的 Base directory 往上兩層）；本節只說明怎麼跑、怎麼讀、為什麼這樣判。

> 為什麼不只是一張副檔名清單：清單認不得專案自己的樣板（Laravel `.blade.php`、Pug、Twig、ERB、Razor…），清單外的畫面改動會靜默漏掉設計對齊；把每種樣板都加進清單又永遠加不完。所以清單只當快速通過，其餘交給專案自己的引用關係和檔案內容判斷。
> 為什麼做成腳本（2026-12-07）：規則有十幾張清單與兩個門檻，原本寫成文字、brainstorm 與本 skill 各抄一份由 AI 照著跑 `Grep`；條件一多，照做出錯的機會變大，兩份也會漂。腳本由契約 P11 跑 fixture 守著。

**怎麼跑**（在被施工的專案根目錄；Codex 同）：

```bash
node <plugin 根>/scripts/screen-file-detect.mjs <改動檔>...
```

每個檔印一行 `判定<tab>命中方式<tab>路徑<tab>依據`，最後一行 `involved=true|false`：

| 判定 | 意思 |
|---|---|
| `SCREEN` | 畫面檔；依據欄寫第幾層哪一條命中（給 brainstorm 確認題的「哪個檔、第幾層命中」直接抄這欄） |
| `NOT` | 不是畫面檔；依據欄寫被哪一條排除，或數到幾行、門檻幾行 |
| `EXCLUDED` | skill 定義目錄底下的工具範本，不參與判定 |

**輸入要注意**：

- 相對路徑以**目前目錄**為準（跟 shell 一樣）；加 `--root <專案根>` 只換專案根、不換參數的基準
- **刪除的檔不要傳**：腳本把不存在的檔當新檔、看同目錄同類型，刪掉的畫面檔會判成 `SCREEN`。從 git 取清單用 `git diff --name-only --diff-filter=d`（小寫 `d` 排除刪除）。腳本不把「不存在」當刪除，因為 brainstorm 判的正是還沒建立的計畫檔
- 測試目錄（路徑有 `__tests__/`、`tests/`、`e2e/` 這一段）底下的檔一律 `NOT`，排在第 1 層之前：測試與 fixture 裡的 `.vue`、`.html` 是比對樣本，不是專案介面
- vendor 與建置產物一律 `NOT`，也排在第 1 層之前：路徑任一段是腳本常數 `VENDOR_DIRS` 的目錄名（就是 §首次偵測 第 2 步那張），或被 `.gitignore` 命中（用 `git check-ignore`，已進版控的檔不受影響；不是 git repo 就跳過這條）。不排除的話 `dist/index.html` 會被第 1 層判成畫面檔，§失效檢查 第 2 條還會因為它不在任何區塊而要求重畫

腳本跑不起來（沒有 node、路徑解析不到）→ 讀腳本開頭的常數與 `judge()` 手動照判，並在回報與確認題註明「判定腳本未執行」。不要憑印象另寫一套規則。

### 第 1 層：內建副檔名（不讀任何檔）

腳本常數 `LAYER1`（rules.md §設計語言對齊 與四處觸發用引用重列這張，契約守逐值相等）。檔名以其中任一結尾就命中（`.module.css`、`.component.html` 也算）。

### 第 2 層：本專案學到的類型（只讀地圖一段）

讀 `<專案>/docs/reference/design-map.md` 的 `## 本專案畫面檔類型` 段，表格第一欄列的類型就是這個專案的畫面檔類型，檔名以其結尾就命中。地圖不存在、或是沒有這一段 → 本層跳過，直接進第 3 層（沒有地圖不代表不是畫面檔）。

**類型**＝檔名有兩個以上的點、且倒數第二段以英文字母開頭時取最後兩段（`index.blade.php` → `.blade.php`、`show.html.erb` → `.html.erb`），否則取最後一段（`_base.pug` → `.pug`、`jquery-3.2.1.js` → `.js`）；腳本的 `typeOf()`。怎麼學來的見 §首次偵測 第 3a 步。

> 為什麼學「類型」不記「檔案」：Laravel 只有版型檔會寫 `asset('css/…')` 引用樣式，幾百個局部樣板不會；只記檔案會漏掉局部樣板，記類型 `.blade.php` 才涵蓋全部。

### 第 3 層：依類型分流（只看前兩層沒命中的改動檔）

依序判，**先中的那一條決定結果**（輸出依據欄的 ①–⑥ 就是這裡的條號）：

1. **不看、不算**：二進位檔與圖片（含 `.svg`）、建置產物 `.map`、沒有副檔名的檔、rules.md §File-type 硬規則 表列的類型、鎖檔、測試檔（`.test.` `.spec.`、`__tests__/` `tests/` `e2e/` 底下）。
2. **樣板複合類型 → 算**，不讀檔：類型兩段、最後一段是程式碼、內層段是標記語言或樣板引擎名稱（`index.blade.php`、`list.tpl.php`；清單 `TPL_INNER`）。
3. **樣式 / 樣板語言 → 算**，不讀檔（`.sass` `.less` `.pug` `.twig`…；清單 `NAMED`）。
4. **文件 / 資料類型 → 不算**，不讀檔（清單 `DOC`）。
5. **程式碼類型 → 數行**（清單 `CODE`）：數「同一行有帶 class / className / style 屬性的標籤」（`CLASS_TAG`），達 `CODE_MIN`（3）行才算。
6. **其他類型 → 數同一個 pattern**，達 `OTHER_MIN`（1）行就算。

第 5、6 條遇到新檔或空檔，看同目錄、同類型的既有檔最多 3 個，任一達標就算；同目錄沒有同類型的檔 → 不算。`DOC` 與 `CODE` 兩張清單取自 `request-review` §副檔名分流 的純文件與程式碼副檔名，去掉第 1 層已有的（契約守兩邊相等）。`NAMED` 只是**冷啟動備援**：主要靠第 2 層從引用關係學類型，這張補的是專案還沒有地圖的時候（擁有者 2026-12-07 決定保留）。

> 為什麼其他類型改成「看內容」而不是「判不出來就算」（2026-12-04 驗證前提後改）：原前提「沒見過的類型判不出來，當畫面檔」實測不成立——對 16 個實際專案（Laravel、Vue、Pug＋Sass、Python 工具等）的全部版控檔，落進這一條的 1,700 個檔只有 724 個（`.pug` `.sass` `.less`）真的是畫面，另外 976 個是 `.svg` 圖、`.map` 產物、`.ini` `.env.example` `.lock` 這類設定，誤判比命中多。改成現在的規則後：`.svg` `.map` 鎖檔由第 1 條排除；724 個畫面檔全由第 3 條涵蓋；剩下 33 個設定類檔跑第 6 條全部命中 0 行、判為不是。
> 為什麼第 3 條要列名稱，不全靠嗅探：Pug（`div.card`）、Sass、Less 沒有尖括號，標籤 pattern 看不到（實測 116 個 `.sass`、75 個 `.less` 命中 0 個）；改用樣式 / 縮排 pattern 嗅探，會漏 4 個 `.sass`、13 個 `.less`，又會把 Gradle 的 `android.defaultConfig {`、Scala 的 `logger.info(...)` 當成 Pug。專案還沒有地圖、這次又只改 `.pug` `.sass` 時，第 2 層幫不上，只能靠這張清單。
> 剩下的風險：清單外、又沒有尖括號的樣板語言，在專案還沒有地圖時會判成不是畫面檔。發現時把類型手動加進地圖的 `## 本專案畫面檔類型` 段（依據欄寫「user 指定」）。
> 為什麼程式碼要數行、門檻 3（2026-12-07 由 5 改 3）：程式裡的 `{{`、`<link`、`class="` 常常只是字串、註解或測試樣本，只看「有沒有」會把它們判成畫面；真的在產生畫面的檔會有一段。門檻 5 漏掉標籤跨行寫的小型 helper（一個 Laravel 專案輸出前台文章 HTML 的兩支 helper 各 3 行）與一支示範頁 JS（3 行）。改看「程式有沒有把 HTML 寫進頁面」（`innerHTML`、jQuery `.html()` / `.append()`、PHP `echo` 帶標籤…，命中一次就算）實測過，沒有比門檻 3 好：漏判 3 個（門檻 3 漏 2 個），還多出註解行、除錯用 `echo '…<br>'`、倒數計時 `.html(分:秒)` 這類誤判，兩者並用也一樣多出這些誤判，所以不採用。其他類型門檻 1：它們不是程式語言，出現帶 class 的標籤就是在寫標記（例 `.mdx`）。
> **已知限制**（記下、不另加規則補）：HTML 存在變數裡再 `append`、整支檔只有 1–2 行帶 class 的標籤（一個前台專案的載入遮罩與換頁轉場 JS）、又沒有和同批畫面檔互相引用時判不到；引用寫成打包工具的別名（`@/x`）、或網址路徑和檔案路徑對不上（`/js/x.js` 實際在 `public/js/x.js`）時看不到引用；第三方函式庫放在 `VENDOR_DIRS` 以外的目錄（例 `public/plugins/`）時，被同批頁面載入的未壓縮版本仍會補判成畫面檔；bstack 自己的 `scripts/plugin-contract.mjs` 有 3 行 HTML 測試樣本，改它會被判成畫面檔、多載一次本 skill。測試目錄排除只看路徑段名，真的把畫面放在叫 `tests/` 的目錄底下的專案會漏判。
> 為什麼樣板複合類型不讀檔：實測一個 Laravel 專案有 118 個 `.blade.php` 只呼叫 `{{Helper::render([...])}}` 這類 helper、一個標籤都沒有，數行判不出來；內層段 `blade` 已經說明它是樣板。
> 為什麼文件不嗅探：文件的範例常含 HTML（bstack 自己的 design-map.md 就是），但改文件不會改到畫面。
> 為什麼測試檔不算：測試裡的 HTML 是拿來比對輸出的樣本，畫面本身在被測的檔；實測一個 Laravel 專案有 15 行 class 標籤的測試、一個 Vue 專案有 11 行的 spec。
> 為什麼新檔沒有同類就不算：新的 `app/Services/Billing/Invoice.php` 或新的 Python 套件不該只因為沒有前例就被當畫面；新的樣板與樣式檔由第 1–3 條看副檔名就判到。

**同批互相引用**（只在一批改動檔一起判時）：程式碼類型只有 1–2 行帶 class 的標籤（未達門檻、但不是 0）、而且與同一批裡已判成 `SCREEN` 的檔互相引用 → 也算（`count`，依據欄寫「與同批畫面檔 … 互相引用」）。引用＝引號裡的路徑解析後就是那個檔：`<script src="js/x.js">`、`import … from './x.js'`（import 行可省略副檔名）、`/js/x.js` 相對專案根；方向不拘。只補一輪（補判到的不再帶出別的檔），壓縮檔（檔名含 `.min.`）不補。所以**整批改動檔要一次傳給腳本**，拆成一檔一檔判就看不到引用。

> 為什麼（2026-12-08）：試跑時對話框程式拆成另一支 JS，標記在頁面、這支只剩 2 行帶 class 的標籤，單檔看判成不是畫面檔，結果對齊檢查與畫面審查都沒看它。只降門檻會把字串裡帶一兩個標籤的邏輯檔都算進來；要求「同批有畫面檔引用它（或它引用畫面檔）」才算，0 行的純邏輯檔與沒有引用關係的檔都不受影響。實測 19 個專案（約 1.2 萬個版控檔，新舊腳本對照）：整個 repo 當一批（最壞情況）多判 11 檔、最近 1,093 個 commit 各自當一批多判 8 檔；其中純邏輯檔 0 個，頁面腳本或介面程式 6 個（該算），放在 `VENDOR_DIRS` 以外目錄的第三方函式庫 5 個（見下方已知限制）。`.min.` 不補：不排除時最壞情況多判 31 檔，多出來的都是頁面載入的壓縮函式庫。

**命中方式**（輸出第二欄，給 verify-done 決定 e2e 用）：`name`＝看名稱判到（第 1 層、第 2 層、第 3 層第 2、3 條）；`count`＝數行判到（第 3 層第 5、6 條）。兩種都要做設計對齊與漏網複查；e2e 只對看名稱判到的照常觸發，數行判到的要指得出用到它的頁面才跑（見 `verify-done` §UI / browser e2e）。

> 為什麼分開：設計對齊看輸出的 class 跟既有設計語言一不一致，讀程式碼就能做；e2e 要開得起一個頁面。後台 controller 或 helper 拼的 HTML 要登入、要特定資料才出現，硬載 frontend-test 只會卡在找不到頁。

**成本**：brainstorm 0b′ 原本說「零成本」，指的是不讀任何檔、不載本 skill。三層之後**仍然不載本 skill**，多出來的只有跑一次腳本：讀地圖一段、對前兩層沒命中的程式碼與其他類型改動檔數行（新檔或空檔多看同目錄最多 3 個同類檔）；批次裡有 1–2 行的程式碼檔時，多讀同批的畫面檔找引用；問一次 `git check-ignore`。輸出只有每檔一行。

## §對外契約

```yaml
design:
  involved: <bool>
  scope: <區塊名|null>
  scope_evidence: <token 來源檔路徑|null>
  size: <小改|大改|null>
  precedent: <bool>
  map_status: <ok|remapped|absent|unknown|pending>
```

| 情境 | involved | scope | scope_evidence | size | precedent | map_status |
|---|---|---|---|---|---|---|
| 不含畫面檔 | `false` | null | null | null | `false` | `unknown` |
| 含畫面檔、專案無設計語言 | `true` | null | null | 小改/大改 | `false` | `absent` |
| 含畫面檔、命中地圖 | `true` | 區塊名 | token 檔路徑 | 小改/大改 | `true` | `ok` |
| 地圖過期並重畫 | `true` | 區塊名 | token 檔路徑 | 小改/大改 | `true` | `remapped` |
| 重畫後仍歸不了區 | `true` | null | null | 小改/大改 | `false` | `remapped` |
| **首次偵測完成、尚未落檔** | `true` | 區塊名 | token 檔路徑 | 小改/大改 | `true` | **`pending`** |

**`pending`**：落檔延到 branch 建立後（見 §使用契約 落檔時機），「已偵測出地圖、檔案還沒寫」需要一個值——`ok` 不成立（下個 session 讀不到檔）、`absent` 與實情相反。**新專案第一個 UI task 必中此狀態**，落檔後改記 `ok`。

**`scope_evidence`**：讓「區塊判錯」看得見——呼叫端跟 user 確認判定時必須把 `scope` / `scope_evidence` / `map_status` 一起顯示，否則 user 在沒依據下按確認，錯了要到樣式跑掉才發現。

## §兩根尺（禁止混用）

| 尺 | 量什麼 | 決定什麼 |
|---|---|---|
| `Tier`（T0-T3） | code 改動量體與風險 | TDD ／ review 視角數 ／ security ／ plan 要不要寫 |
| `size`（小改／大改） | 新視覺決策的量體 | 要不要先出三版讓 user 選 |

**禁止用 Tier 推導 `size`。** 兩者系統性錯開：文件站整站換臉動 2 檔 = **T1** 卻是**大改**；10 個元件各加同一個 loading state >10 檔 = **T3** 卻零新視覺決策 = **小改**。

| 判準 | size |
|---|---|
| 沿用既有 token 與元件，無新視覺決策（加欄位、改文案、補既有狀態） | 小改 |
| 新頁 / 新區塊 / 改版 / 需要新的版面結構或資訊層級 | 大改 |

## §首次偵測（`design-map.md` 不存在時）

只在 `involved=true` 且地圖 absent 時才跑。

1. **找 token 來源檔**：先 `Glob` 具名檔 `**/tokens*.css` `**/theme.{ts,js}` `**/colors.{ts,js}` `**/_variables.{scss,sass}` `**/globals.css` `**/styles.css` `**/tailwind.config.*`，**再用 `**/*.{css,scss,sass,less}` 兜底**，以「檔內含 `--` custom property 或 `$` / `@` 變數宣告」篩選。
   > 為什麼要兜底：具名檔清單會漏掉 style 進入點叫 `app.css` / `main.css` / `index.css` 的專案；不做會**不報錯、直接說這專案沒有設計語言**——比報錯更糟。兜底含 `.sass` `.less`：Sass 縮排語法與 Less 專案的變數檔不是 `.scss`（實測一個 Pug＋Sass 專案的 token 在 `_variable.sass`，只掃 `.css` `.scss` 會判成沒有設計語言）。
2. **排除 vendor 與產物**：`node_modules/`、`dist/`、`build/`、`vendor/`、`design-demos/`（任一層目錄）、`.gitignore` 命中的路徑。判定腳本用同一張（常數 `VENDOR_DIRS`，契約守兩邊逐值相等），所以判定輸出已經不含這些檔。
3. **追引用圖**：用 `Grep` 找誰引用每個 token 來源檔，得到用該套 token 的檔案集合（第 4 步用這些**直接引用端**劃區塊）。**引用**＝檔案內容字面出現 token 來源檔的路徑或檔名，不看語法、不分框架：
   - 比對**帶副檔名的檔名**（去掉查詢字串 `?v=20240101`）；需要編譯的 `.scss` `.sass` `.less` 另外用同名 `.css` 比對（頁面引用的是打包後的名字：`pages.scss` → `pages.css`）
   - token 來源是 JS / TS 模組（`.ts` `.js` `.mjs` `.cjs`，例 `theme.ts` `colors.js`）時，`import` / `require` / `from` 那一行裡**不帶副檔名的路徑**也算：路徑最後一段等於檔名去掉副檔名（`from '../theme'` 指 `theme.ts`），或檔名是 `index` 時等於所在目錄名（`from './tokens'` 指 `tokens/index.ts`）——JS / TS 慣例省略副檔名，不收這條 React / TS 專案會找不到任何引用端
   - Sass / Less 省略開頭 `_` 與副檔名的寫法（`@import "var"` 指 `_var.scss`）**只在 `@import` / `@use` / `@forward` 那一行算**——不帶副檔名的 `var` `theme` `navbar` 在一般程式與樣板裡到處都是（實測一個 Laravel 專案不加這條限制會誤學到約 60 種類型，例如 jQuery 外掛的 `.spectrum-ar.js`）
   - 好幾個檔同名（例如多個 `style.css`）時，以路徑後綴對得最長的那個為準
   - 常見寫法舉例，**不是清單**，沒列到的照樣算：`<link rel="stylesheet" href>`、`@import` / `@use`、`import`、Laravel `asset()` / `@vite()` / `mix()`、Django / Jinja `{% static %}`、Rails `stylesheet_link_tag`、ASP.NET `~/css/…`、Pug `link(href=…)`
   > 為什麼寫成「字面出現」而不是列引用語法：每個樣板引擎的資產 helper 都不一樣，列語法就會變成另一張永遠補不完的清單。

   **3a. 學畫面檔類型**（給 §畫面檔判斷 第 2 層用）：順著同一張引用圖往外追——被引用的是樣式檔，就再找誰引用它，**最多追 3 層**（`_var.scss` ← `pages.scss` ← 引用 `pages.css` 的版型檔）。收集每個引用端的類型（定義見 §畫面檔判斷 第 2 層），扣掉：
   1. 以第 1 層副檔名結尾的——已經涵蓋
   2. 最後一段是第 3 層的文件 / 資料或程式碼類型（判定腳本 `kindOf()` 回 `doc` / `code`），**除非是樣板複合類型**（`kindOf()` 回 `tpl`：內層段是標記語言或樣板引擎名稱，例 `.blade.php`）——Vite 的 `main.ts` 會 import CSS、README 會提到 token 檔路徑；`.service.ts` `.controller.php` `.module.ts` `.d.ts` 這類複合類型是程式碼，記進去會讓整類檔案跳過第 3 層、全變成畫面檔。被這條排除的複合類型在第 5 步一併列出，user 認為是樣板可以指定加入
   3. 測試、建置設定與壓縮產物：檔名含 `.test.` `.spec.` `.config.` `.min.`、以 `.config` 結尾（`prepros.config`），或在 `__tests__/` `tests/` `e2e/` 底下——它們引用 token 檔是為了驗證、打包或本身就是產物，不是畫面
   4. rules.md §File-type 硬規則 表列的類型（例 `composer.lock`）

   剩下的每個類型記一列「類型＋一個依據（引用端 → token 來源）」，寫進地圖的 `## 本專案畫面檔類型` 段。樣板複合類型照記：`.blade.php` 不等於 `.php`，只涵蓋樣板、不會把 controller 拖進來。
4. **合併成區塊**：共用同一組 token 來源的集合 = 一個區塊。「檔案範圍」要涵蓋兩群檔，各取最大公因目錄、可以寫成多個 glob：
   1. 第 3 步的直接引用端（多半是樣式檔）
   2. 第 3a 步順著引用圖追到、**算畫面檔**的引用端（第 1 層副檔名或第 3a 步學到的類型，例版型 `.blade.php`）
   例：token 在 `public/site/scss/_variables.scss`、版型在 `resources/views/site/layout.blade.php` → 檔案範圍寫 `` `public/site/**`、`resources/views/site/**` ``。
   > 為什麼要納入樣板（2026-12-07）：Laravel 這類專案的樣式在 `public/` 底下、樣板在 `resources/views/`，只取直接引用端時檔案範圍只有樣式目錄，之後每次改樣板都會觸發 §失效檢查 第 2 條、走一次重畫。兩群各取公因目錄而不是合起來取：合起來的公因目錄常常是專案根目錄，等於沒有範圍。
   > 舊地圖（範圍只有樣式目錄）不用另外遷移：下次改樣板時第 2 條會響、重跑本節，照這一步重畫就補上。
5. **`AskUserQuestion` 給 user 確認或修正**（必經，不得自行定案；headless 時 → A 類 `design-language/confirm-map`，採你的判定並記 `auto_decisions`，見 `headless-mode`）。區塊表與類型段一起列給 user 看。選項：
   1. 表正確，寫入（推薦）
   2. 區塊切錯，我來指認邊界
   3. 此專案先不建地圖（回 `map_status: absent`）

   **5a. 問一次要不要補寫配方**（只在第一次畫地圖時問；地圖已經有「配方：」那行就不再問）：第 5 步選 1 或 2（地圖會寫入）、且有區塊還沒有配方（`docs/reference/design-recipe-*.md` 的「區塊」行對不到）時，放在第 5 步**同一個 `AskUserQuestion`** 的第二題，問「要不要替這些區塊補寫設計配方」，列出沒有配方的區塊名（rules.md §決策點選單）：
   1. 先不補（推薦）——沒有配方照常小改，抽值輸出寫「配方：無」；之後要補直接說。推薦理由：既有區塊的配方要從現有元件歸納用途、再請你確認，是獨立的一件事，夾進這次 task 會讓這次 PR 混進兩件事
   2. 要補，這個 branch 一起做——每區一份，照 §設計配方 寫，跑 §失效檢查 的配方那段到 STALE 為零

   答案在第 6 步寫進地圖的「配方：」那行（格式見 §`design-map.md` 格式）。各區都已有配方 → 不問，那行寫「不用問（各區都有配方）」。地圖過期重畫（§失效檢查 回到這裡）時照抄原本那行，不重問。
   headless 時 → `design-language/recipe-backfill`（B 類，記下不問）：不留言、不結束本輪，那行寫「未問（headless）」；之後**互動模式**讀到這行時補問一次（同上兩個選項，單獨一個 `AskUserQuestion`），改寫成「已問過」。
6. 依 §使用契約 的落檔時機寫入 `<專案>/docs/reference/design-map.md`（**branch 建立後才寫**），含第 5a 步的「配方：」那行。

**同檔多區**：同一份 CSS 用 class prefix 分前後台（`.admin-*` vs `.site-*`）時 import 圖會判成一個區塊——地圖填「選擇器範圍」欄，§設計語言抽取 只讀該 prefix 的規則塊與它 `var()` 到的 token，**不要整份讀**（會吃到兩套 token）。

**偵測不到任何 token 來源檔**：不要猜，回 `map_status: absent`、`precedent: false`，告訴呼叫端此專案無可繼承的設計語言。

## §`design-map.md` 格式

落在**被施工的專案**：`<專案>/docs/reference/design-map.md`（**入版控**；該專案的 `docs/` 若被 gitignore 則不 `git add`，依 rules.md §Docs 落檔）。

```markdown
# 設計語言區塊地圖

> 由 design-language skill 產生。修改後請保留欄位結構。

配方：已問過，先不補，<YYYY-MM-DD>

| 區塊 | 檔案範圍 | 選擇器範圍 | token 來源 | dark 機制 | 框架 | CSS 方案 |
|---|---|---|---|---|---|---|
| 前台 | `src/pages/**` | — | `tokens/public.css` | `prefers-color-scheme` | React | CSS Modules |
| 後台 | `src/admin/**` | — | `tokens/admin.css` | 無 | React | CSS Modules |
| 文件站 | `docs/**` | — | `docs/css/styles.css` | `[data-theme]` | 無 | 外部 stylesheet |
| 官網 | `public/site/**`、`resources/views/site/**` | — | `public/site/scss/_variables.scss` | 無 | Laravel Blade | 外部 stylesheet |

## 本專案畫面檔類型

| 類型 | 依據（引用端 → token 來源） |
|---|---|
| `.blade.php` | `resources/views/site/layout.blade.php` → `public/site/scss/_variables.scss` |
```

**「配方：」那行**：§首次偵測 第 5a 步的答案，記了就不再問。寫法三種：`配方：已問過，<先不補 | 這個 branch 一起補>，<YYYY-MM-DD>`、`配方：不用問（各區都有配方），<YYYY-MM-DD>`、`配方：未問（headless），<YYYY-MM-DD>`（只有這一種會在之後的互動模式補問）。這行不在任何表格、不帶反引號，掃描器與 §失效檢查 都不讀它；這一行出現之前畫的舊地圖沒有它，**不補問**（只在第一次畫地圖時問）。

**`## 本專案畫面檔類型` 段**：§首次偵測 第 3a 步的產出，§畫面檔判斷 第 2 層讀第一欄。學不到任何類型（引用端都在第 1 層、或都被排除）時仍要寫這一段，只放一列 `| — | 引用端都在內建清單或已排除 |`——**段在、列空**表示「學過、沒有」，**段不在**表示「還沒學過」，§失效檢查 第 4 條靠這個區分。段標題是 brainstorm 0b′ 與本 skill 共用的介面，**不得改名**。

| 欄 | 內容 | 為什麼要 |
|---|---|---|
| 區塊 | 人看得懂的名字 | `scope` 的值 |
| 檔案範圍 | glob，可以多個（每個用反引號包起來，`、` 分隔） | 由改動檔反查區塊；**§失效檢查 第 2 條只吃這一欄** |
| 選擇器範圍 | class prefix，無則填 `—` | 同檔多區時用；不參與路徑比對 |
| token 來源 | 實際檔案路徑 | 抽 exact values 的入口；`scope_evidence` 的值；**§失效檢查 第 1 條只吃這一欄** |
| dark 機制 | `prefers-color-scheme` / `[data-theme]` / `.dark` / 無 | 抽取端知道去哪找第二套值 |
| 框架 | React / Vue / Svelte / 無 | 小改要照該區寫法改 |
| CSS 方案 | CSS Modules / styled-components / Tailwind / 外部 stylesheet / inline | 同上 |

後三欄是本專案自寫——沒有它們，小改會用錯寫法、漏掉第二套色值。

## §失效檢查（每次查表前必跑）

地圖會過期，**用機械檢查偵測，不靠記得維護**。失效條件（任一中即需重畫）：

1. 地圖某列的「token 來源」檔案**已不存在**
2. 本次改動檔**落在所有已知區塊的「檔案範圍」之外**
3. 改動檔實際 `import` 到的 token 檔，**與地圖判到的那一列對不上**

> 為什麼要第 3 條：新區塊長在舊區塊的 glob 底下（`前台 = src/pages/**` 之後長出 `src/pages/admin/**`）時前兩條都不響、`precedent=true`；不做會把前台 token 餵給後台，**比沒有地圖更糟**——沒地圖時 `precedent=false` 至少會停下來。

類型段另有兩條，**只需補學類型段、不重畫區塊表**（只重跑 §首次偵測 第 3a 步，結果照第 5 步給 user 確認、照落檔時機寫入）：

4. 地圖**沒有** `## 本專案畫面檔類型` 段（加入這一段之前產生的舊地圖）
5. 類型段某列「依據」的引用端檔**已不存在**

> 為什麼第 4 條要補學而不是當作沒有類型：舊地圖沒學過，第 2 層對它永遠是空的，清單外的樣板只能每次靠第 3 層嗅探；補學一次之後就能直接命中。
> 為什麼類型段失效不重畫區塊：類型只影響「算不算畫面檔」，區塊表影響「讀哪套 token」，兩者各自失效、各自修，避免為了補一段把 user 已確認的區塊表重問一遍。

設計配方（§設計配方）另有三條，**只修配方、不重畫區塊表**：

6. 配方的「token 來源」檔不存在，或配方反引號裡的 token 名（`--x` / `$x` / `@x`）在 token 來源找不到——token 改名或刪了，配方沒跟上
7. 配方裡出現色值（hex、`rgb(` `hsl(` `oklch(`…）——違反「配方不抄數值」，token 改值後配方就在說謊
8. 配方的「區塊」在地圖的區塊表找不到——區塊改名，或 `precedent=false` 的新方向還在施工、地圖還沒有這一區（後者正常，施工完首次偵測補上區塊後就對得上）

處置：這次改動有碰到 token 檔或配方 → 本 branch 一併改配方（token 改名就改引用，token 刪了就把那行移到 Known Gaps）；沒碰到 → 回傳時列為發現，不順手改。第 8 條只列給呼叫端看，不擋。

> 為什麼配方要機械檢查：配方只寫用途、引用 token 名，token 一改名配方就指向不存在的東西，下一個讀它的人照著寫會寫出無效的 `var()`；色值抄進配方則是兩份真相，改了 token 配方還寫舊值。

**怎麼檢查**（跑在被施工的專案，同一支判定腳本）：

```bash
node <plugin 根>/scripts/screen-file-detect.mjs --check-map <改動檔>...
# 設計配方（第 6–8 條，判定腳本不查）；沒有配方檔時整段不輸出
for r in docs/reference/design-recipe-*.md; do
  [ -e "$r" ] || continue
  srcs=$(grep -E '^- token 來源：' "$r" | grep -oE '`[^`]+`' | tr -d '`')
  for s in $srcs; do [ -e "$s" ] || echo "STALE: $r 的 token 來源不存在 -> $s"; done
  grep -oE '`(--|\$|@)[A-Za-z0-9_-]+`' "$r" | tr -d '`' | sort -u | while read -r t; do
    case "$t" in *-) continue;; esac   # `--st-*` 這種系列寫法只取到前綴，不查
    found=; for s in $srcs; do grep -qE -- "(^|[^A-Za-z0-9_-])$(printf '%s' "$t" | sed 's/[$]/\\$/g')[[:space:]]*:" "$s" && found=1; done
    [ -n "$found" ] || echo "STALE: $r 引用的 $t 不在 token 來源"
  done
  grep -qE '#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|oklch|oklab)\(' "$r" && echo "STALE: $r 抄了色值（只寫 token 名）"
  b=$(grep -E '^- 區塊：' "$r" | sed 's/^- 區塊：//')
  grep -qF "| $b |" docs/reference/design-map.md || echo "WARN: $r 的區塊「$b」不在地圖"
done
```

命中的條件各印一行 `STALE <條號><tab>說明`，最後一行 `map=ok|stale|absent`。離開碼：`stale` 回 1；`ok` 與 `absent`（沒有地圖，改走 §首次偵測）回 0——看離開碼或最後一行都可以，兩者一致。腳本機械檢查第 1、2、4、5 條：

- 第 1 條只看區塊表「token 來源」欄的路徑；表格外的備註、其他欄提到的檔名**不算**——備註常寫「原本的 token 來源 `xxx.css` 已刪除」，把它當路徑會每次誤報（實測 bstack 自己的地圖用舊版 grep 會誤報 2 筆）
- 第 2 條只檢查判為畫面檔（`SCREEN`）的改動檔，判法與 §畫面檔判斷 同一套（vendor / 產物排除、同批引用都一樣）；一起改的 controller、設定檔、`dist/` 產物不是畫面，不該因為不在任何區塊就要求重畫。「檔案範圍」一格可以有多個 glob，落在任一個就算在區塊內
- 第 1 條只拿看起來像路徑的內容（含 `/` 或以副檔名結尾）去查；同一格寫的 `:root` 這類選擇器不是檔案
- 「檔案範圍」的 glob 支援 `**`、`*`、`?`、`{a,b}`（可巢狀）；`[abc]` 不支援、照字面比
- 第 5 條只看依據欄 `→` 左邊的引用端；右邊的 token 來源由第 1 條管
- 區塊表的表頭要有「檔案範圍」與「token 來源」兩欄（照 §`design-map.md` 格式 的欄名）；認不出來時印 `STALE 表頭`、`map=stale`，第 1、2 條不跑——欄名被改掉時，第 1 條會沒東西可查而靜默通過、第 2 條會把每個畫面檔都報成區外，兩種都是錯的結論。改回範本欄名就好

第 3 條要讀改動檔實際 import 到哪個 token 檔，腳本不做，照上面的定義自己比對。

**終止條件（不許無限重跑）**：同一次 task 內已重畫過一次、改動檔仍落在所有區塊之外 → 停止重跑，回 `scope: null` / `map_status: remapped`，走 `AskUserQuestion`（headless 時 → B 類 `design-language/confirm-map`）：

1. 我指認它屬於哪一區
2. 此檔不納入地圖（例如 `design-demos/` 這類產物）

> 為什麼需要終止條件：§首次偵測 靠 import 圖，**還沒被任何檔 import 的新建檔永遠歸不了區**；不設上限會 stale → 重跑 → 再 stale 無限循環。

**不要做的事**：因 stale 自行改地圖（一律回 §首次偵測 走 `AskUserQuestion`）；把「新增了一個檔案」當 stale（只有落在**所有**區塊範圍外才算）。

## §設計語言抽取

> 來源：本節的讀法（token 檔、2–3 個代表性元件、global stylesheet、抄 exact value）改寫自 alchaincyf/huashu-design @a790f70（`references/design-context.md` Step 3）。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。

拿到 `scope` 後，只讀**那一區**、不跨區，讀四樣：

1. **token 來源檔**（地圖已記）
2. **2-3 個代表性元件**；**該區若有表單，其中必含一個表單元件**
3. **global stylesheet**：基礎 reset、字體載入
4. **第二套色值**：依地圖的「dark 機制」欄去找——`prefers-color-scheme` media query／`[data-theme]` 屬性選擇器／`.dark` class，**三種都要看**，不要只找其中一種
5. **設計配方**（有才讀）：`docs/reference/design-recipe-*.md` 裡「區塊」那行等於 `scope` 的那一份（格式見 §設計配方）。配方回答「這個 token 該用在哪、不該用在哪、新增東西一律用什麼」；**數值照樣從 token 檔抄**，配方不寫數值。配方與現況 code 不一致（配方說主要按鈕用 A，code 用 B）→ 列為發現交 user，不自行改任一邊——配方是 user 選過的意圖，code 是現況，誰對要 user 定。沒有配方 → 輸出寫「配方：無」，**不補寫**（補寫要整理整區的用途，是獨立工作；user 要求、§首次偵測 第 5a 步選了補寫，或 design-direction 選定時才寫）

**怎麼讀**：**抄 exact value，不憑印象重畫**——色碼、px / rem 數值、font stack、border-radius、斷點值全部照抄，並記來源檔與行號。

**驗收門檻（質性，非數量）**：**六類**——色彩 token／字體（display / body / mono，含 fallback 鏈）／間距 scale／圓角 / 陰影／斷點／dark mode 第二套值——每類都要有實際值，或明確標 `N/A（依據：<檔＋grep 結果>）`。

> **為什麼不用數量門檻**：不可一致執行——實測同一個檔（940 行的文件站 stylesheet）「行首宣告的 distinct 名」26 個、「任意位置 `--name:` 宣告」34 個，因為它一行寫兩個變數；用數量會讓同一個檔因怎麼數而落在「30 個」門檻兩側。

**輸出格式**（交給呼叫端，不落檔）：

```markdown
區塊：<scope>（依據：<scope_evidence>）
1 色彩：--c-x: #XXXXXX（來源：<檔:行>）…
2 字體：display / body / mono，含 fallback 鏈
3 間距：<實際 scale>
4 圓角 / 陰影：<實際值>
5 斷點：<實際值 或 N/A（依據：…）>
6 dark mode：<機制> + 第二套值來源 或 N/A（依據：…）
7 表單慣例：必填標示 / 錯誤訊息位置 / 錯誤與欄位的關聯做法 或 N/A（依據：…）
框架 / CSS 方案：<取自地圖>
配方：<docs/reference/design-recipe-<slug>.md：設計意圖一句＋這次相關的 token 用途 / Do / Don't / 新增時一律 | 無>
```

**抽不到時**：明說抽不到哪幾類、`precedent: false`，**不要拿別區的值頂替**——那正是「把前台樣式套到後台」的誤植路徑。

## §設計配方

一個區塊一份，記「token 該怎麼用」：token 檔回答「主色是多少」，配方回答「主色用在哪、不用在哪、新增按鈕一律用什麼」。抽值時一併讀（§設計語言抽取 第 5 項）、§失效檢查 第 6–8 條守它。

> 本節格式為繁中改寫，來源：google-labs-code/stitch-skills @74b8bcf（extract-design-md 的 DESIGN.md：token、顏色用途、元件狀態、留白策略、設計意圖）、zarazhangrui/frontend-slides @9906a34（templates 的 design.md：Do's and Don'ts、Iteration Guide、Known Gaps）；授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。

**誰寫、什麼時候寫**：`design-direction` §選定與落檔 在 user 選定方向後寫；既有區塊**不強制補寫**（沒有配方的區塊照常小改，抽值輸出寫「配方：無」），user 要求、或第一次畫地圖時 §首次偵測 第 5a 步選了補寫才補（那一題只問一次，答案記在地圖的「配方：」那行）。有配方的區塊，小改時碰到配方沒寫到的情況（新元件沒有對應的「新增時一律」、發現 token 用途對不上），在本 branch 把它加進 Known Gaps。

**位置與檔名**：`<專案>/docs/reference/design-recipe-<slug>.md`，和 `design-map.md` 同一層（入版控，規則同地圖）；`<slug>` 是區塊名的英文 kebab-case（`前台` → `site`、`Dashboard` → `dashboard`），檔內「區塊」那行寫地圖上的區塊名原文，靠這行對應地圖，不靠檔名。

> 為什麼檔名用英文 slug、對應靠檔內欄位：區塊名常是中文，中文檔名在 git 輸出會被跳脫成 `"\345\211\215..."`，指令與連結都難用；檔內欄位逐字比對地圖，改檔名也不會斷。
> 為什麼不在地圖加一欄指向配方：地圖的表格欄位是 brainstorm 0b′、§失效檢查 與 `hardcoded-values.mjs` 共用的介面，加欄要動三處；`design-recipe-*.md` 用 glob 找得到，不需要登記。

**原則：token 檔是唯一真相，配方只寫用途與意圖、引用 token 名，不抄數值**（不寫色碼、不寫 px）。token 改值，配方不用動；token 改名或刪除，§失效檢查 第 6 條會抓到。

```markdown
# 設計配方：<區塊名>

> 由 design-direction 選定方向後寫成（或 user 要求補寫）。數值的唯一真相是 token 檔：本檔只寫用途與意圖、引用 token 名，不抄色碼與 px。

- 區塊：<design-map 的區塊名，逐字相同>
- token 來源：`<token 檔路徑>`
- 來由：<哪次改版選了哪個方向（PR 編號）／或「既有區塊補寫，依據 …」>

## 設計意圖
<2–4 句：給誰用、在什麼情境、第一眼要感覺到什麼；為了什麼放棄了什麼>

## token 用途
| token | 用在 | 不要用在 |
|---|---|---|
| `--c-primary` | 主要按鈕、選取中的分頁 | 大面積底色、一般連結 |

## 元件狀態
| 元件 | 有哪些態 | 各態用的 token / class |
|---|---|---|

## 留白與密度
<哪個間距 token 用在元件內、元件之間、區段之間；資訊密度高低與理由>

## Do / Don't
- Do：…
- Don't：…（附一句為什麼）

## 新增時一律
- 新增任何 <X>，一律用 <Y>

## Known Gaps
- <已知不一致、沒定義的狀態、缺的 token；沒有就寫「無」>
```

七個段落都要有；某段客觀上沒有內容（例如沒有表單元件）寫「無（依據：…）」，不刪段——段在才知道是「想過、沒有」而不是「忘了寫」。

**寫的時候怎麼查**：token 名從 token 檔抄（不憑印象）；用途從該區既有元件實際怎麼用歸納，或從 user 選定的方向說明來；寫完跑 §失效檢查 的驗證指令（配方那段），STALE 為零才算寫完。

## §對齊檢查清單（小改路徑必跑）

改完 production code、commit 之前逐項對；**每項只問一個能當場回答的問題**。

**先跑寫死值掃描**（不算一項、不能 N/A）：在被施工的專案根目錄跑

```bash
node <plugin 根>/scripts/hardcoded-values.mjs <base>   # <base> = 本 branch 起點（verify-done §漏網複查 的取法）；含還沒 commit 的改動與未追蹤檔
```

它只看畫面檔（§畫面檔判斷）的新增行（改到的舊行裡原本就有的值不算：舊行只多加一個屬性，整行原本的色碼不會變成新命中；token 檔只認地圖「token 來源」欄與 `--tokens` 列的路徑，不看檔名），抓寫死的色值、字型、`transition: all`、`100vw`、hero / 滿版用 vh，每筆附「為什麼」與該區最接近的 token。**命中不一定錯**：每筆改成 token，或在施工紀錄寫一句理由才能留（例：第三方元件要求的固定色、該區刻意且一致的慣例——判斷方法同 `interaction-floor.md` §6 的校準）。建議欄標「同值，用途要對得上」時先對配方的 token 用途表——數值一樣但用途不同（拿底色 token 當白字）是 token 缺口，列進配方 Known Gaps 或問 user，不硬套；標「色階不同要先問」「沒有接近的 token」時不准為了湊數字新增 token，問 user。第 4 項（dark mode）的「新增的色彩」以這份清單為準。exit 1 時也看第一行有沒有「另有 N 個畫面檔讀不到、沒掃」（子模組、型別改變）：那些檔沒被掃，六項要對它們人工看過，並在施工紀錄寫下檔名。**exit 3（第一行標「沒有 token 來源、只記錄」）**：專案沒給 `--tokens`、地圖不存在或每個區塊的 token 來源都是空的（區塊表認不出來不算，照常擋）、命中的檔自己也沒定義變數——沒有 token 可換，命中只記錄、不用改也不用理由，但不是「掃完乾淨」：施工紀錄記一行筆數。腳本每次執行都會印一句「可以建立 token 檔」的提醒，**整個 branch 只轉告 user 一次**：第一次出現時轉告，並在施工紀錄寫一行「已轉告：可以建立 token 檔」；之後的 task 看到這行就只記筆數，verify-done 抄進驗證報告、不再轉告（T1 沒有施工紀錄，看這個對話轉告過沒有）。色值命中另標「・沿用 N 次」或「・新色碼」（和 `<base>` 那個版本的畫面檔比；`--diff` / `--files` 沒有 base 版本，不標）：沿用的照只記錄處理；**新色碼**是站上原本沒有的顏色，等於「沒有接近的 token」——有設計稿或 user 指定就在施工紀錄記一句來由，沒有就問 user，不自己挑。第 4 項照樣以這份清單為準。同一輪混著照常處理的命中時是 exit 1，標「・只記錄」的那幾筆照這段、其餘照上面處理。

- [ ] **1 元件與資料區塊狀態**：新增或改動的互動元件，`default / hover / focus / active / disabled / loading / error / success` 八態有漏嗎？新增或改動「去拿資料再顯示」的區塊（列表、表格、圖表、KPI），載入中 / 空 / 錯誤 / 正常四態有漏嗎？對照該區既有同類元件；缺哪態補哪態，該區本來就沒有的態不強加。
- [ ] **2 斷點**：沿用該區現有斷點了嗎？不得自行發明新斷點值；該區若用 container queries 就跟著用，不要混進 media query。
- [ ] **3 表單**：必填標示、錯誤訊息的位置與樣式、錯誤與欄位的關聯做法，跟該區既有表單一致嗎？
- [ ] **4 dark mode**：該區有第二套值嗎（依 §設計語言抽取 的三機制判定）？有 → 新增的色彩必須同時補第二套；沒有 → 不要單獨為這次改動引入一套。
- [ ] **5 動態效果與減少動態**：這次新增或改動的動畫 / 過場，用的是該區既有的動畫 class 或時長 / 緩動 token 嗎？是 → 確認該區對它有 `prefers-reduced-motion: reduce` 的退路即可；否（新寫的）→ 位移與縮放只用 `transform` / `opacity`（顏色過渡可以）、時長與緩動照該區既有值（沒有就照 `motion.md` §3）、減少動態時停掉或直接顯示完成狀態、超過 5 秒的循環能暫停嗎？
- [ ] **6 互動與無障礙底線**：這次新增或改動的可點元素、dialog、表單、自訂 Enter 送出、長字串容器，過了 `interaction-floor.md` 對應段（§1–§4）嗎？再對這次 diff 的新增行跑該檔 §6 的合併 grep（**本項是否 N/A 都要跑**），命中的逐條說明是「該區刻意且一致的慣例」還是要修。

**細則在哪**（第 1、5、6 項；只在該項不是 N/A 時讀，讀對應那一段就好）：`<plugin 根>/skills/design-direction/references/` 底下的 `app-screens.md`（第 1 項，§2 狀態；改到表格 / 圖表且該區沒有慣例時加讀 §3 §5）、`motion.md`（第 5 項）、`interaction-floor.md`（第 6 項）。plugin 根 = 本 skill 的 Base directory 往上兩層。

**N/A 出口（六項通用）**：該區客觀上沒有這個維度時**標 N/A 並寫明依據**（檔名＋grep 結果），不算沒讀夠，例：`斷點：N/A（依據：docs/css/styles.css 全檔 @media 與 @container 皆零命中）`。第 5、6 項看的是**這次改動**而不是整區：
- 第 5 項 N/A：這次 diff 的新增行沒有任何動畫或捲動觸發——CSS 過渡與動畫（`transition` `animation` `@keyframes`、Tailwind `animate-*`）、元件動畫（Vue `<Transition>`、framer-motion 的 `motion.` `whileHover` `whileInView`、GSAP / `ScrollTrigger`）、手寫逐格（`requestAnimationFrame`）、捲動觸發（`IntersectionObserver`、`scroll` 監聽、`onScroll` / `@scroll`）、自動播放（`autoplay`）。依據用這行，清單與上句一一對應：
  ```bash
  git diff -U0 <base> -- . ':!*.md' ':!*.json' ':!*.test.*' ':!*.spec.*' ':!*__tests__/*' | grep '^+' | grep -ciE 'transition|animation|@keyframes|animate-|motion\.|whileHover|whileInView|gsap|ScrollTrigger|requestAnimationFrame|IntersectionObserver|scroll|autoplay'
  ```
  （`':!…'` 排除文件、JSON 與測試檔：spec、量測基準 JSON 的說明文字本來就有 `requestAnimationFrame` 這類字樣，不排除的話建過基準後這項永遠要人工排除）
  （`-i`：Vue 的 `<Transition>`、React 動畫元件是大寫開頭）回 0 才能寫 `動態：N/A（依據：新增行動態 grep 0 筆）`；有命中就逐條判斷是不是動畫（例 `overflow-y: scroll` 不是），判完沒有才 N/A。
- 第 6 項 N/A 要**兩個條件都成立**：① 這次沒新增或改動任何可點元素、表單欄位、dialog、鍵盤處理或文字容器寬度 ② `interaction-floor.md` §6 的合併 grep 對新增行 0 筆。**§6 那行不論如何都要跑**——只改樣式值也可能新增 `outline: none`、`width: 100vw`、px 行高、沒包的 `:hover`、`body { overflow: hidden }`；有命中就不能 N/A，逐條說明是慣例還是要修。

> 為什麼第 5、6 項看改動不看整區：該區有沒有動畫、有沒有表單是整區的事，這次有沒有碰到才是這次要回答的；看整區的話，有一個輪播的專案每次改按鈕顏色都得答動畫題。
> 為什麼加這兩項（2026-12-04）：原本四項全是「跟既有一致嗎」，沒有一項問「有沒有過底線」——該區本來就沒做 focus、沒做減少動態時，照抄既有只會把缺口複製一份。

**什麼時候要回去補讀**：**該區有這個維度但你答不出來**才回 §設計語言抽取（前一版寫「任一項答不出來就補讀」，在沒斷點也沒表單的專案上會無限迴圈——補讀回去也沒東西可讀）。第 5、6 項答不出來是讀細則（上面那三份），不是回 §設計語言抽取。

## §與 dev-workflow 銜接

| 呼叫端 | 何時 | 期待輸出 |
|---|---|---|
| `brainstorm` §Phase 0b′ | Phase 0，0b 之後、0c 之前。brainstorm 自己先跑 §畫面檔判斷 的判定腳本（不載本 skill），**命中才載本 skill**、載入後照 §使用契約 從第 1 步跑（重算 involved 必為 true） | 六個欄位進 hand-off state；**不落檔** |
| `execute-plan` | `design.involved=true` 且 `size=小改`，動到前端檔的 task 前後 | 前：§設計語言抽取 輸出；後：§對齊檢查清單 逐項結果 |
| `design-direction` | 大改出三方向前，鎖定該區設計語言；選定後照 §設計配方 寫配方 | §設計語言抽取 輸出（含配方） |
| `verify-done` | 實際改動檔含畫面檔（§畫面檔判斷）但 `design.involved=false`（或 `scope` 對不上）時的漏網複查 | 重跑判定 ＋ §對齊檢查清單 |

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「檔名看起來就是後台」「顏色我記得是那個藍」 | 區塊歸屬要有 token 來源檔佐證並放進 `scope_evidence`；色值抄 exact value，憑印象一定走樣 |
| 「T1 這麼小，不用讀設計語言」 | Tier 與 `size` 是兩根尺，禁止互推 |
| 「地圖看起來還能用，跳過失效檢查」「純後端 task，這個 skill 跳過」 | 失效檢查是機械的、很便宜；被載入就代表 brainstorm 0b′ 已命中，別在這裡重判 |
| 「抽不到 token，先拿隔壁區的值頂著」「這區沒有 dark mode，我順手加一套」 | 頂替就是「把前台樣式套到後台」；補一套 dark mode 超出本次 scope，是獨立決策 |
| 「先寫個 design-map 再說」 | Phase 0 還在 main，寫檔會被 branch-safety 擋；落檔延到 branch 建立後 |
| 「`.blade.php` / `.pug` 不在副檔名清單，不算畫面檔」 | 清單只是第 1 層；還有地圖學到的類型與內容嗅探，三層都沒命中才不算 |
| 「這支 controller 在拼 HTML 字串，但它是後端檔」 | 帶 class / style 的標籤數到 3 行以上就算（判定腳本會數）——它輸出的就是畫面，class 一樣要對齊 |
| 「新的 Service 沒有前例可看，判不出來就當畫面檔」 | 新檔沒有同類就不算；樣板與樣式檔看副檔名就判得到，不需要前例 |
| 「嗅探要讀檔，太貴，跳過第 3 層」「腳本太麻煩，我自己看副檔名判」 | 跑一次判定腳本就三層全判完，只回每檔一行；跳過或自己判就回到認不得樣板、兩套規則漂移的老問題 |
| 「這個副檔名沒看過，判不出來就當畫面」 | 沒看過的類型照第 3 層第 6 條看內容，有帶 class / style 的標籤才算；實測「判不出來就算」誤判比命中多 |
| 「這個檔是數行判到的，所以一定要跑 e2e」 | 數行判到的只保證要做設計對齊；e2e 要指得出用到它的頁面才跑，見下方「命中方式」 |
| 「該區本來就沒做 focus / 減少動態，照抄既有就是對齊」 | 第 6 項是底線不是一致性：這次新寫的部分要過；既有缺口列為發現，不順手改 |
| 「這專案到處都有動畫，第 5 項每次都要答」「整區沒表單所以第 6 項 N/A」 | 第 5、6 項看這次 diff，不看整區；diff 沒碰到就 N/A 附 grep 依據，碰到了就要答 |
| 「收尾偵測命中就是錯，全部改掉」 | 命中只是線索；該區刻意且一致的慣例只算偏好，逐條說明，不為了清零而改既有寫法 |
| 「掃描說同值，直接換成那個 token」「沒有接近的 token，那就新增一個」 | 同值只代表數值一樣，用途要對配方；沒有接近的是新顏色，要問 user，不為湊數字新增 token |
| 「配方寫一下主色是 #1a73e8 比較好查」「這區沒配方，我順手補一份」 | 配方只寫 token 名，抄數值就有兩份真相（§失效檢查 第 7 條）；沒配方不補寫，補寫是獨立工作（第一次畫地圖時問過一次，答案在地圖「配方：」那行） |
