---
name: design-direction
description: |
  定新設計方向（繁中）：三方向真實視覺讓 user 選、反 AI slop、6 維度評審。
  載入：brainstorm 合併確認選「出三版」且 branch 已建、spec 已落檔；亦可顯式要求。既有設計語言查 design-language；改完驗畫面用 frontend-test。
  下游：T3 → write-plan；T2 → 回 `brainstorm` 3.5 回寫施工清單。
---

# design-direction

> 來源：本 skill 的骨架（三方向流程、反 AI slop、評審、取圖）改寫自 alchaincyf/huashu-design @a790f70（`SKILL.md`），`assets/design_canvas.jsx` 與 `scripts/fetch_images.py` 也源自該專案；後來補的段落另在段首註明來源。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。

`design.size=大改` 時，產出三個差異化方向讓 user 選。**你不是在寫 HTML，你是在做設計決策**——交付標準是「看得出有人做過選擇」，不是「能跑」。

## 使用契約（強制）

**載入前提**：`design.size=大改`，且設計語言由 `design-language` 供給（本 skill 不自己抽 token）。**載入後依序執行**：

1. 讀 §對外契約 的輸入欄位。
2. **對齊假設 ＋ 確認設計路徑**：
   - 受眾 / 核心訊息 / **輸出尺寸** / 真實內容來源，缺任一走 `AskUserQuestion` 問。**輸出尺寸在這一步定案**、三版共用才能橫向比較；它是**截圖用的視口**，產出必須**填滿瀏覽器視窗**（寬 `100%`、高 `100dvh` 或等效；`100vw` 在有捲軸時會多出橫捲、`100vh` 在手機會被網址列遮住）、不留黑邊。
   - **設計路徑已於 `brainstorm` 0c/0d 合併確認第 3 題選定**（出三版／跳過三方向）；走到本 skill 就是選了出三版，**此處不重複問**。本步只對齊上面那四項假設。
3. 依 `design.precedent` 決定**可變維度**（見 §可變維度）。
4. 圖片前置：判斷圖片是不是**內容必需**（判準見 §圖片是不是必需）。必需就先取齊真圖，三版共用同一批。
5. **並行 spawn 3 個 subagent**，各產一版真實視覺（見 §三個 subagent 的跑法）。
6. 三版一起攤出來，走 `AskUserQuestion` 讓 user 選（見 §選定與落檔）。
7. 定案方向 ＋ user 選擇原話回寫 `spec.md`，並把選定的方向寫成設計配方（§選定與落檔）。施工時照 §照設計稿施工 對稿。

**落檔時機（硬規則）**：3 份 HTML ＋ 3 張截圖 ＋ 回寫 `spec.md` 全落 `docs/work/<branch-name>/` 底下，**必須 branch 已建立**——Phase 0 仍在 `main`，`hooks/guard.mjs`（branch-safety 段）會 `exit 2` 擋掉。`<branch-name>` 沿用 `frontend-test` §branch-name fallback 鏈（feature branch → `task-<id>` → `manual-<sha>`），`/` 保留為目錄層。

**禁止**：user 沒看到真實視覺就選方向（沒依據的選擇無效）；自行選定後繼續執行（含 autonomous；headless 走 `headless-mode` B 類 `design-direction/pick`：三版產出後留言列方向 + 推薦、結束本輪，其餘無人值守情境停在這裡等）；從對話文字推斷 user 想跳過（違反 rules.md §決策點選單「**禁文字 token NLP**」，豁免只來自那個選單）。

## §對外契約

**輸入**：

```yaml
design:                      # 來自 brainstorm 0b′，見 design-language §對外契約
  involved: true
  scope: <區塊名|null>
  scope_evidence: <path|null>
  size: 大改
  precedent: <bool>
  map_status: <ok|remapped|absent|unknown|pending>
design_language_summary: <design-language §設計語言抽取 的六類輸出|null>
alignment:
  audience: <目標受眾>
  core_message: <核心訊息>
  output_size: <寬,高>
  content_source: <真實內容從哪來>
```

**輸出**：

```yaml
design_demos_dir: docs/work/<branch-name>/design-demos/   # 3 HTML + 3 截圖，不進版控
direction_decided: <定案方向的文字描述>                     # 回寫 spec.md
user_choice_quote: <user 選擇原話>                         # 回寫 spec.md
design_recipe: docs/reference/design-recipe-<slug>.md      # 選定方向寫成的配方，入版控（格式見 design-language §設計配方）
```

**`scope=null` 時**（`map_status` 為 `absent` / `remapped`）：`design_language_summary` 為 null，走 `precedent=false` 路徑，以風格庫三方向為共用輸入。截圖驗完即刪（D14），**不得以截圖路徑作事後追溯依據**。

## §檔案路徑解析

本 skill 是多檔結構（`references/` / `assets/` / `scripts/`），路徑相對於本 skill 目錄：plugin 安裝時 `${CLAUDE_PLUGIN_ROOT}/skills/design-direction/<相對路徑>`，repo 內開發時 `<repo>/skills/design-direction/<相對路徑>`。Read 需絕對路徑，引用前先解析；解析不到就明說，**不要拿 SKILL.md 的摘要當作已讀過細則**。

## §適用邊界

**適用**：新頁、新區塊、既有區塊的視覺改版。**不適用**：`design.size=小改`（由 `design-language` §對齊檢查清單 承接）、純後端 / 無 DOM 改動、簡報 / 資訊圖 / 動畫 / 影片產線。

## §核心哲學

依優先序，衝突時上位者勝。

1. **從既有 context 長出來，不憑空畫**：`design.precedent=true` 時用 `design-language` 抄出的 exact values，**不臨場發明**。
2. **先對齊假設，再動手做**：四項對齊是 §使用契約 第 2 步，不是選配；理解錯了早改比晚改便宜。
3. **給 variations，不給「最終答案」**：三版跨不同維度，讓 user 能 mix and match（「表格優先的結構 ＋ 卡片瀏覽的層級」是合法選擇）。
4. **Placeholder 優於爛實現**：沒圖示留灰方塊 ＋ 文字標籤，沒資料寫註解等真資料；**誠實的 placeholder 比拙劣的真實嘗試好**。
5. **系統優先，不要填充**：每個元素都要 earn its place；警惕沒用的 stats、每個標題配 icon、所有背景上漸層。

## §反 AI slop

**什麼是 slop**：AI 語料裡的「視覺最大公約數」——問題不在醜，是**不攜帶任何品牌資訊**，用了等於把產品稀釋成「又一個 AI 做的頁面」。

| 元素 | 為什麼是 slop | 什麼情況可以用 |
|---|---|---|
| 激進紫色漸層 | 「科技感」的萬能公式，出現在每一個 SaaS / AI 落地頁 | 該區設計語言本來就用紫漸層 |
| Emoji 當圖示 | 「不夠專業就用 emoji 湊」的病 | 該區既有元件本來就這樣用 |
| 圓角卡片 ＋ 左彩色 border accent | 2020-2024 時期的爛大街組合，已成視覺噪音 | user 明確要求，或該組合在既有設計語言裡 |
| SVG 手畫人物 / 場景 | AI 畫的 SVG 人物永遠五官錯位、比例詭異 | 幾乎沒有——有圖用真圖，沒圖留誠實 placeholder |
| Inter / Roboto / Arial 當 display | 太常見，讀者分不出「有設計」還是「demo 頁」 | 該區設計語言明訂用這些 |
| 均勻深藍底 ＋ 通用青紫霓虹 glow | 這**一種特定組合**是爛大街複製 | 開發者工具產品且該區本來走這方向 |

**唯一合法的破例是「該區設計語言本來就這樣」**。**別誤殺整片暗色**：禁的只是「均勻深藍底 ＋ 通用霓虹」這一種偷懶解。

上表只列視覺；**文案 slop**（「賦能」「無縫」、`LABEL // YEAR`、「Scroll to explore」、John Doe / Acme 假名）與**預覽流程字樣**見 `references/content-guidelines.md` §文案陷阱 / §預覽流程字樣。**後台 / 資料畫面的 slop 長得不一樣**（KPI 卡堆圖示、斑馬紋、到處上色），拿上表去對幾乎全不適用，改對 `references/app-screens.md` §7。

**正向做什麼**（完整清單見 `references/content-guidelines.md`）：
- `text-wrap: pretty`、CSS Grid、container queries 這類排版細節——看起來像有人設計過
- **不憑空發明新顏色**：用 `design-language` 抄出的值，或從中推導
- 一個細節做到 120%、其餘 80%——品味是在對的地方用力

## §技術紅線

三版 mockup 用 HTML ＋ inline React + Babel 時不可違反（script 標籤細節見 `references/react-setup.md`）：

1. **不要**寫 `const styles = {...}`——多元件命名衝突會炸，**必須**給唯一名字（`heroStyles`）
2. **多個 `<script type="text/babel">` 之間 scope 不共享**，用 `Object.assign(window, {...})` 導出
3. **不要**用 `scrollIntoView`——會破壞容器捲動
4. React / Babel 一律 **pinned 版本 ＋ `integrity` hash**；六個 sha384 值在 `references/react-setup.md`，**產 HTML 的 subagent 必須先讀**（自己生不出來）——省略 `integrity` 等於拿掉 CDN 被劫持時的唯一防線
5. **3D 場景只在 brainstorm §3D 題 user 選了用 3D（`design.three_d.use=true`）時才准做**；沒選或沒出題，三版都不准用 three.js / WebGL 做場景。用時一律 **pinned 版本 ＋ import map `integrity`**，兩個 sha384 值在 `references/webgl-3d.md` §2；用非壓縮的 build（jsDelivr 的 `.min.js` 是即時產生的，不能用 integrity）。用之前先過該檔 §1 的理由關；退路預設可見、`<html data-scene>` 標狀態（該檔 §4）

**可讀性硬底線（任何風格都不豁免）**：正文 ≥14px、行動端 ≥16px、標籤 ≥12px、對比度 ≥4.5:1、點擊區桌機（滑鼠）≥24×24、觸控指標或窄視口（≤820px，含 390 寬截圖）≥44×44（細則 `references/interaction-floor.md` §1）；留白必須是**構圖**（首屏有視覺錨點），不是內容缺席。

**動態底線（有任何動畫或過場就適用）**：位移與縮放只動 `transform` / `opacity`（顏色過渡可以）、不寫 `transition: all`、`prefers-reduced-motion: reduce` 時直接顯示完成狀態、超過 5 秒的循環要能暫停（細則與數字見 `references/motion.md`）。Motion 刻度給得再高也不豁免——高動態版本最需要退路。

## §可變維度

三版要差在哪，取決於 `design.precedent`：

| `precedent` | 鎖死 | 可變 |
|---|---|---|
| **`true`**（該區有可繼承的設計語言） | 色彩 token / 字型 / 元件庫（用 `design-language` 抄出的 exact values） | 版面結構、資訊層級、互動模式 |
| **`false`**（0→1 或全新區塊、無先例） | —— | 連設計語言本身一起變 |

**`precedent=true` 硬要求**：三版**骨架必須互異**——下面 §骨架指紋 兩兩過門檻；**不許只換色換字型**，一眼看穿是換皮。
**`precedent=false`**：從 `references/design-styles.md` §網頁風格庫 取三個差異化方向；**兩條路徑都要讀**同檔 §色彩推導協議。

> 本節以下四小段為繁中改寫，來源：jakubkrehel/skills @672ae44（variant）、zarazhangrui/frontend-slides @9906a34（SKILL.md）、Nutlope/hallmark @04977e1（macrostructures、anatomy）、google-labs-code/stitch-skills @74b8bcf（taste-design §1）；授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。

**1. 先命名差異軸**：spawn 前用一句話寫出三版差在哪，從 結構 / 密度 / 強調 / 字型 / 語氣 挑 1–2 軸（`precedent=true` 時字型鎖死，從其餘四軸挑）。**版名取自它在軸上的位置**（「表格優先」「卡片瀏覽」「單欄敘事」），不叫 A / B / C。
> 為什麼：沒命名差異軸，三版會各自亂變、user 無從比較；版名有意義，user 才說得出「要表格優先的結構＋卡片瀏覽的強調」。

**2. 配比：一穩、一大膽、一自由**：穩妥版最貼近該區既有做法或同類產品慣例；大膽版在差異軸上推到極端；自由版由 subagent 自選角度（仍受鎖死維度約束）。**高正式度**（董事會、法務、醫療、財報）三版都收斂在穩妥側，只在結構與層級上分化。**穩妥版照樣要過反 slop 表**——穩妥不等於範本。
> 為什麼：三版都安全，user 看不到可能性；三版都大膽，沒有能直接上線的選項。

**3. 骨架指紋**：每版回報六軸的值——標題位置（置左 / 置中 / 分割 / 疊圖）、內文排法（單欄 / 多欄 / 格線 / 表格）、分隔方式（留白 / 線 / 底色 / 卡片）、按鈕語氣（實心 / 外框 / 文字連結）、圖片處理（滿版 / 框內 / 裁切 / 無圖）、進場動畫（無 / 一次錯落 / 捲動觸發）。3D 場景算在「圖片處理」：滿版舞台填「滿版」、框內的產品檢視填「框內」；捲動驅動的場景，「進場動畫」填「捲動觸發」。**門檻只算真的能變的軸**：先扣掉該頁客觀上沒有的軸（無圖的後台頁沒有「圖片處理」）、被鎖死的軸（`precedent=true` 時元件庫定死了按鈕樣式 → 扣「按鈕語氣」）、三版 Motion 都 ≤3 時的「進場動畫」，剩下 n 軸；**三版兩兩至少 min(n, max(2, n−2)) 軸不同**（6 軸 → 4、5 軸 → 3、4 軸以下 → 2）。不到門檻＝換皮，退回重產；扣了哪幾軸、為什麼，寫在三版說明裡。
> 為什麼：原本的「骨架差在哪」一句話靠自評，三句寫得不一樣、畫面卻雷同的情況擋不住；六軸是可以逐項對的欄位。為什麼同一個公式扣軸：後台頁常常沒圖、不做進場動畫、按鈕被元件庫鎖死，不扣的話 6 軸要 4 軸不同根本做不到，會卡在重跑上限 1 次。

**4. Density / Variance / Motion 刻度（各 1–10）**：Density＝資訊密度（1 大量留白、10 資料牆）、Variance＝版面變化（1 規整格線、10 每區不同）、Motion＝動態量（1 幾乎不動、10 捲動敘事）。3D 場景不綁 Motion 高低：捲動驅動的空間旅程通常 8–10，只能手動轉角度的產品檢視可以是 3（`references/webgl-3d.md` §1）。spawn 時指派三版各自的位置，**至少一個刻度三版之間差距 ≥4**。後台 / 資料畫面通常 Density ≥5、Motion ≤3（`references/app-screens.md`）。Motion ≥4 的那一版必讀 `references/motion.md`。
> 為什麼：「大膽一點」對 subagent 不可執行，數字才指派得清楚、事後對得起來。

## §圖片是不是必需

§使用契約 第 4 步的判準：

| 內容類型 | 判定 |
|---|---|
| 介紹一個具體事物（產品 / 地點 / 人物 / 生物 / 歷史） | 圖片**內容必需** |
| 工具 / 資料 / 文件 / 純觀點型 | 可能不需要 |
| 拿不準 | **按內容必需處理**（寧可取真圖） |

**真圖誠實性測試**：「去掉這張圖，資訊是否有損？」有損才用；無損 = 裝飾 = slop。
**取圖**：`scripts/fetch_images.py`（Wikimedia Commons 公共領域），搜 5 輪、找 10 個、選 2 個、每個 8/10 以上——**寧缺毋濫**。**取不到時三級兜底（不許卡死）**：① 換其他公共領域來源 → ② 標「圖待補」的**誠實 placeholder** 並在三版說明註明 → ③ **繼續 spawn 三版**，降級不停止。
**具名第三方產品 / 品牌**另走 `references/brand-asset-protocol.md`；取到的 logo / 產品圖同截圖處理：落 `docs/work/<branch-name>/design-demos/assets/`（不進版控），**資產清單與來源網址**寫進 `spec.md`——路徑隨 branch 消失，來源才留得住；三個 subagent 共用。

## §三個 subagent 的跑法

**用 subagent 平行，不開 Agent Teams，也不問 user**：rules.md §協作模式判定 判準 1、3 成立（3 塊、不同檔 `design-demos/*.html`、T2+），判準 2「需要互相反駁或交換發現」**不成立**——三版必須**獨立 context、互不參考**才不會趨同；唯讀 fan-out 一律 subagent。

**spawn 範本**（三個各一，只換 `<版名>`、配比角色與刻度的指派）：

```yaml
Agent:
  description: "design-direction 方向 <版名>"
  subagent_type: general-purpose
  prompt: |
    你要產出一版真實的設計視覺（純 HTML/CSS，必要時 inline React）。

    **開工前必讀**（用絕對路徑 Read，讀不到就說讀不到、不要憑摘要做）：
    - <skill 絕對路徑>/references/content-guidelines.md   # 反 slop 與可讀性底線
    - <skill 絕對路徑>/references/typography.md            # 字型配對
    - <skill 絕對路徑>/references/react-setup.md           # 用 inline React 時必讀，含 6 個 integrity hash
    - <skill 絕對路徑>/references/design-styles.md §色彩推導協議   # 一律讀（決定色彩就要）
    - <skill 絕對路徑>/references/design-styles.md §網頁風格庫     # 僅 precedent=false 時
    - <skill 絕對路徑>/references/app-screens.md       # 僅設計含後台 / 表格 / 儀表板 / 圖表時
    - <skill 絕對路徑>/references/motion.md            # 僅本版 Motion ≥4 或有任何動畫 / 過場時
    - <skill 絕對路徑>/references/webgl-3d.md          # 僅 three_d.use=true；必讀，含 2 個 integrity hash
    - <skill 絕對路徑>/references/webgl-3d-quality.md  # 僅 three_d.use=true；必讀，畫質底線、風格起始值、分層驗收
    - <skill 絕對路徑>/references/interaction-floor.md # 僅設計含表單 / dialog / 自訂 Enter 送出時

    設計語言（必須照抄 exact values，不得臨場發明）：<design_language_summary>
    對齊假設：受眾 <audience> / 核心訊息 <core_message> / 輸出尺寸 <output_size>
    真實內容：<content_source 提供的實際文字，不是 Lorem>
    真圖：<共用的那批圖，或「無，用誠實 placeholder」>
    差異軸：<§可變維度 第 1 段命名的軸>；你這一版：<版名>，配比角色 <穩妥 / 大膽 / 自由>
    刻度：Density <n> / Variance <n> / Motion <n>
    3D：<three_d.use=false 時寫「不准用 three.js / WebGL 做場景」；true 時寫「用 3D，模型來源 <user / procedural / placeholder>（user 給的模型檔路徑）」>
    3D 參考：<three_d.reference 的路徑或網址；null 時寫「無，照 webgl-3d-quality.md §1 自寫目標畫面」；不用 3D 時省略這行>

    產出：
    1. 一份 HTML 落 docs/work/<branch>/design-demos/<版名>.html；</body> 前加
       <script>document.fonts.ready.then(()=>document.documentElement.setAttribute('data-fonts-ready',''))</script>
       （截圖指令等這個屬性出現才拍，字型沒載完拍到的是後備字型）
    2. 一句話說明「本版的骨架差在哪」，加上骨架指紋六軸的值（標題位置 / 內文排法 / 分隔方式 / 按鈕語氣 / 圖片處理 / 進場動畫，沒有的軸寫「無此軸」）
    3. 用 3D 場景時：webgl-3d.md §1 格式的理由句，加一句退路怎麼做；webgl-3d-quality.md §1 的風格、參考、招牌元素三行；§5 最後一次評分與扣分點。沒用寫「無 3D」

    禁止參考其他兩版；禁止 Lorem；禁止發明新顏色。
    畫面上禁止出現流程字樣：版名、Option A/B/C、穩妥 / 大膽 / 自由、preview、template、mockup、檔名路徑、「受眾：」「核心訊息：」——頁首頁尾只放真實內容。
    你不是 headless 主流程：禁 gh issue comment / git push / 寫 snapshot / 印 [bstack headless] 行；要問 user 的問題回報給派工你的 agent，由它決定。
```

**截圖**（`--viewport-size` **必須帶引號**，PowerShell 下逗號會被當參數分隔、實測回 `Invalid viewport size format`）：

```bash
# 主尺寸，再加一張 390 寬（手機）——三版都要兩張；--wait-for-selector 等字型載完（spawn 範本要求 HTML 帶這個屬性）
# 用 3D 場景的版本：這兩張改等 html[data-fonts-ready][data-scene=ready]，否則可能拍到退路的 poster；
# 另加捲動停點或固定角度、退路、減少動態，以及每個場景位置的 ?look=clay，指令見 references/webgl-3d.md §7
npx playwright screenshot "file:///<絕對路徑>.html" "<輸出>.png" "--viewport-size=<output_size>" "--wait-for-selector=html[data-fonts-ready]"
npx playwright screenshot "file:///<絕對路徑>.html" "<輸出>-390.png" "--viewport-size=390,844" "--wait-for-selector=html[data-fonts-ready]"
```

> 為什麼加 390：`output_size` 通常是桌面寬，三版在手機上誰會崩只有這張看得出來。為什麼等字型：不等的話截到的是後備字型，user 比較的是三個 Times New Roman。

> 為什麼沒 playwright CLI 就改用 `frontend-test`：本機能跑靠的是 `@playwright/mcp` 附帶的 browser binary、不保證有；不做會卡在現場下載，流程停擺。`npx` 拉到較新版 Playwright、本機卻沒有對應的 browser build 時同樣報錯，一樣改用 `frontend-test`。HTML 沒帶 `data-fonts-ready` 屬性時 `--wait-for-selector` 會逾時失敗、不會拍出半成品（fail-closed）。

**產出自檢（進 §選定與落檔 前必查）**：
1. `design-demos/` 下有 **3 個 `.html`**（少於 3 = 沒跑完，補齊），每版兩張截圖（主尺寸＋390；用 3D 場景的版本另加 `references/webgl-3d.md` §7 的捲動停點或固定角度、退路、減少動態，以及每個場景位置一張 `?look=clay`）。
2. 骨架指紋六軸兩兩過門檻（§可變維度 第 3 段），三句「骨架差在哪」不是講同一件事（雷同 = 換皮，退回重產）。
3. `grep -E 'width: *(1440|1280|1920)px' *.html` 零命中（命中 = 大螢幕有信箱框，退回改成填滿視口）。
4. **流程字樣與文案 slop**：
   ```bash
   grep -niE 'option [abc]\b|方向 ?[abc]\b|穩妥|大膽|自由版|(^|[^-_a-z</])(preview|template|mockup)([^-_a-z]|$)|design-demos|受眾[:：]|核心訊息[:：]' *.html
   grep -niE 'elevate|seamless|unleash|next-gen|scroll to explore|john doe|jane smith|acme|lorem|賦能|無縫|釋放潛能|[A-Z]{3,} *// *[0-9]{4}' *.html
   ```
   `preview` / `template` / `mockup` 只比對獨立的字：前後接 `-` `_` 英文字母的（`grid-template-areas`、`.preview-card`）與 `<template>` 標籤不算。命中仍要**人工複看**（可能在註解、`class="preview"`、或是真實內容本來就有），在畫面上看得到的才退回改。
5. **頁面量測**：`node <plugin 根>/scripts/static-serve.mjs docs/work/<branch>/design-demos <port>` 起伺服器（Playwright MCP 擋 `file://`），三版各在主尺寸與 390 寬跑 `<plugin 根>/scripts/page-audit.js`（`Read` 全文當 `browser_evaluate` 的 `function`；換寬度 `browser_resize` 後跑 `() => window.__pageAudit()`，做法同 `frontend-e2e-runner` §頁面量測）。FAIL 要修（算進第 6 項的 2 輪上限），WARN 與 `skipped` 寫進三版說明；跑完關伺服器、`browser_close`。沒有 Playwright MCP → 三版說明寫「未量測」，不准跳過不提。plugin 根 = 本 skill 的 Base directory 往上兩層。
6. **看截圖找毛病**：逐張開截圖（真的讀圖，不是看檔案在不在），每版至少指出一個毛病（修掉，或寫進三版說明），或逐項說明為什麼沒有（文字被裁、重疊、對比、390 寬破版、字型沒載到）。修正**最多 2 輪**；兩輪後還有的毛病照實寫進三版說明，不再修。規則同 `frontend-test` §證據分級——沒開圖不准寫「看過沒問題」；不准用藏溢出、縮字、刪內容讓畫面「看起來過了」。
7. **寫死值掃描**：三版 HTML 不進版控（git 看不到），用整檔模式跑：
   ```bash
   node <plugin 根>/scripts/hardcoded-values.mjs --files docs/work/<branch>/design-demos/<版名1>.html docs/work/<branch>/design-demos/<版名2>.html docs/work/<branch>/design-demos/<版名3>.html --tokens <scope_evidence>   # precedent=false 沒有 token 檔，拿掉 --tokens
   ```
   判讀看 `kind`：`precedent=true` 時，`color-var-def`（版內 `:root` 抄 token）建議欄要全是「同值」，不是同值＝發明了新顏色，退回改；`color-literal`（沒經過變數的色值）每筆都要退回改成 `var()`。`precedent=false` 時沒有 token 檔，版內 `:root` 的變數就是它的 token、不會報，只看 `color-literal`：顏色要集中定義在 `:root`、其餘都用 `var()`，選定後才寫得出配方。exit 3 或命中標「只記錄」（沒有 token 來源、該版也沒定義任何變數）在這裡**不放行**：只記錄是給既有專案的施工用的，三版是新寫的，沒有 `:root` 就是還沒把顏色集中定義，照樣退回改。`transition: all`、`100vw`、vh 的命中照 §技術紅線 與 §使用契約 第 2 步改。修正與第 6 項共用 2 輪上限。
8. **用 3D 場景的版本**：理由句過 `references/webgl-3d.md` §1 的審核（套到任何同類網站都成立 = 萬用句，退回給那一版改場景、讓它承載具體內容，不改回平面；算進第 6 項的 2 輪修正，改完重對第 2 項的骨架指紋與刻度門檻）；HTML 有 `three@0.187.0`，import map 有兩筆 `integrity`；`fallback` 那張截圖讀得完全部內容；用 `references/webgl-3d-quality.md` §5 的表抽查評分，和 subagent 交的分數差 2 分以上就退回重評（算進第 6 項的 2 輪修正）。`three_d.use=false` 時改查三版都沒有 `three@` 與 `getContext('webgl`。第 5 項的頁面量測等 `html[data-scene]` 出現再跑，canvas 裡的內容量不到（`webgl-3d.md` §3）。

## §選定與落檔

**三版全部完成後一起攤出來**，每版標明可變維度上的選擇、骨架差在哪、為什麼，附一張取捨表（版名 / 適合什麼時候 / 代價，例「表格優先｜每天比對大量資料的人｜第一次來的人看不出重點」）；並排展示用 `assets/design_canvas.jsx`（讀內容 → inline 進展示 HTML 的 `<script>` → 三版 slot 進去）。展示頁可以有版名與說明，三版 HTML 本身不行（§產出自檢 第 4 項）。

**走 `AskUserQuestion`**（rules.md §決策點選單；**禁文字 token NLP**，不得從「就這個吧」「不錯」推斷選擇）：

1. `<版名 1>` —— `<骨架差異一句話>`
2. `<版名 2>` —— `<骨架差異一句話>`
3. `<版名 3>` —— `<骨架差異一句話>`
4. 混合（選了之後我再問你要取哪版的哪部分）
5. 都不對，重跑三版

> **本選單刻意不標推薦**：三版等價，標一版等於替 user 預選，違背 §核心哲學 3；「推薦選項放第一」在此不適用。

**重跑上限**：同一 task **最多重跑 1 次**；第 2 次仍全否 → 走 `AskUserQuestion`：① 改由 user 描述方向、我做一版 ② 退回 `brainstorm` 重釐清 ③ 暫停。不設上限會無限迴圈。
**落檔**：三份 HTML ＋ 截圖 → `docs/work/<branch-name>/design-demos/`，**不進版控**；**截圖驗完即刪**，`spec.md` 「設計方向」段落記 `direction_decided` 與 `user_choice_quote`。

**寫設計配方**（選定後、交棒下游前）：照 `design-language` §設計配方 的格式寫 `<專案>/docs/reference/design-recipe-<slug>.md`，入版控、隨本 branch commit。內容從選定那版來：設計意圖取自差異軸上的選擇與 user 原話、token 用途取自那版實際怎麼用色與間距、Do / Don't 取自反 slop 表與那版刻意避開的做法、「新增時一律」寫給之後的小改看。
- `precedent=true`：token 已存在（鎖死維度），配方直接引用 token 檔裡的名字。寫完跑 design-language §失效檢查 的配方那段，STALE 為零。
- `precedent=false`：新方向的 token 還沒落地。配方先用施工時要建的 token 名寫，「token 來源」寫預定路徑；第一個施工 task 把 token 檔建好，之後 design-language 首次偵測把這一區加進地圖，配方的「區塊」與地圖對上（之前 §失效檢查 第 8 條只會列出來、不擋）。
- 已有同區塊的配方（改版）→ 改寫那份，不另開一份；舊的意圖被推翻就刪掉，不留兩套。

> 為什麼要寫配方（2026-12 起）：以前選定後只留 `direction_decided` 一段文字，demo 驗完即刪，施工與之後的小改只能憑那段話猜「這個藍色用在哪」，越改越走樣；配方把選定的意圖變成之後每次小改都會讀到的規則。
**豁免**：只來自 `brainstorm` 合併確認第 3 題（見 §使用契約 第 2 步），記進 `spec.md`；選「跳過三方向」的 task 不會走到本 skill。

## §照設計稿施工

**什麼時候用**：把一份設計稿做成正式 code 時——`spec.md` 有 `direction_decided`（選定那版的 HTML 就是稿），或 user 直接給了 Figma / 圖片 / HTML。由 `execute-plan` §前端檔處理 在動畫面檔的 task 載入；小改（沒有稿）不走這節。

> 本節為繁中改寫，來源：jakubkrehel/skills @672ae44（build-design 第 2–5 步）、google-labs-code/stitch-skills @74b8bcf（stitch-loop Step 4.5 視覺比對）；授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。

**原則：稿決定長相，token 決定數值。** 稿上的值要落在既有 token 上；稿沒畫的東西不是你的設計題。

1. **讀稿**：選定那版的 HTML 從原始碼讀值（色、間距、字級、圓角、元件）；Figma 用工具讀確切值；只有圖片時值都是估的——寫明假設的縮放比例，每個數字標「估」。稿畫了幾個寬度就做幾個寬度，稿沒畫的寬度照該區既有斷點的行為。
2. **設計值對 token**，每個值歸一類：

   | 稿上 | code 裡 |
   |---|---|
   | 綁了 token / 變數 | 同名或同值的 token |
   | 寫死、但等於某個 token | 那個 token |
   | 寫死、沒有相等的 token | 最接近的 token，在比對表標「取整」 |
   | 某個元件 | 專案裡同名元件、稿上那個變體 |
   | 專案沒有的元件 | 在原地寫標記，列為偏差、問要不要做成元件 |

   **偏差超過 2px（間距、尺寸），或色值落到不同色階 → 停下來問 user**（`AskUserQuestion`；headless 時屬 `headless-mode` §分流表 以外的決策點，一律 B 類）。色階判斷用 `hardcoded-values.mjs` 的建議欄：標「色階不同要先問」或「沒有接近的 token」就是要問。**不為了湊數字新增 token、不寫任意值**（`w-[343px]`、寫死色碼）。`precedent=false` 時配方列的新 token 在第一個施工 task 建好，之後同樣只能用 token。
3. **只做稿上畫出來的**：稿畫了 hover、空狀態、錯誤才做；沒畫的態用該區既有同類元件的樣式（對齊清單第 1 項），既有也沒有就列「缺狀態」交 user，不自己設計。稿以外的地方不動——順手改旁邊的文案、換圖示、整理鄰近 code，是 diff 比稿寬最常見的原因。
4. **逐寬度比對表**：每個寬度一張，逐元素寫，寫進 spec 的 `## 施工紀錄`（T2）或 plan 該 task 底下（T3）：

   | 元素 | 設計值 | 實作值 | 狀態 |
   |---|---|---|---|
   | 卡片內距 | 20px | `--sp-10` | 相符 |
   | 標題字級 | 15px | `--fs-panel` | 取整到 token |
   | 徽章 | 實心膠囊 | 文字標籤 | 偏差，已問：專案沒有徽章元件 |

   狀態只有四種：相符 / 取整到 token / 偏差（已問：<user 決定>）/ 缺狀態。「看起來差不多」不是發現，「間距 12px、稿是 16px」才是。
5. **同視口並排比骨架**：稿與實作在同一個視口、同一個捲動位置、字型載完後各拍一張，並排比三項——① 區塊順序與數量 ② 欄數與對齊 ③ 主要元素（標題、主按鈕、主圖）的相對大小與位置。這是目視比對、不是像素 diff，報告寫明；沒截圖就寫「未比對」，不准寫相符（`frontend-test` §證據分級）。自己造成的不符修掉再比一次，直到剩下的只有「取整」與「已問」。

> 為什麼要比對表：「照稿做完了」是自評，沒有逐元素的設計值 / 實作值，user 看不出哪裡被取整、哪裡被偷改；表格讓偏差變成一列一列可以點頭或退回的東西。
> 為什麼 2px：小於 2px 的取整肉眼幾乎分不出、換來的是不多一個 token；超過就看得出來，是設計決定，不是實作細節。

## §評審

user 提「評審 / 好不好看 / 打分」或你想主動質檢時，按 `references/critique-guide.md` 走 **6 維度**評分，各 0-10：**概念 / 立意**（**權重最高**、一票否決：≤5 分時總評封頂 6.0）、哲學一致性（`precedent=false` 走風格庫時才有明確輸入，否則以該區設計語言為對照）、視覺層級、細節執行、功能性、創新性。
輸出：總評 ＋ Keep ＋ Fix（分致命 / 重要 / 優化）＋ 5 分鐘內能做的前 3 件事。**評設計，不評設計師。**

## §References 路由

**必讀**（每次都要）：

| 檔 | 為什麼 |
|---|---|
| `references/content-guidelines.md` | 反 slop 與可讀性底線，每一版都要對 |
| `references/typography.md` | 每一版都要選字型 |

**條件讀**：

| 條件 | 讀 |
|---|---|
| `precedent=false`（要從風格庫取方向） | `references/design-styles.md` §網頁風格庫 |
| 決定色彩時（兩條路徑都適用） | `references/design-styles.md` §色彩推導協議 |
| 三版要用 inline React + Babel | `references/react-setup.md`（**含 6 個 integrity hash，subagent 必讀**） |
| 走 §評審 | `references/critique-guide.md` |
| 設計裡要出現具名的第三方產品 / 品牌 | `references/brand-asset-protocol.md` |
| `design.three_d.use=true`（brainstorm §3D 題 user 選了用 3D），每一版都給 | `references/webgl-3d.md`（理由關、載入方式與 **2 個 integrity hash**、退路、截圖）＋ `references/webgl-3d-quality.md`（風格與參考、畫質底線、各風格起始值、分層驗收與評分） |
| 設計含後台 / 表格 / 儀表板 / 圖表（行銷頁、文件站不讀） | `references/app-screens.md` |
| 某一版 Motion ≥4，或任何一版有動畫 / 過場（只有 hover 變色不算） | `references/motion.md`（只給那一版的 subagent） |
| 設計含表單 / dialog / 自訂 Enter 送出 | `references/interaction-floor.md` |

後三份也是 `design-language` §對齊檢查清單 第 1、5、6 項的細則，小改時由該清單依條件讀，不經本 skill。

**資產**：

| 資產 | 用途 |
|---|---|
| `assets/design_canvas.jsx` | 三版並排展示的網格版面（讀內容 → inline 進展示 HTML） |
| `scripts/fetch_images.py` | 從 Wikimedia Commons 取公共領域真圖 |

## §與 dev-workflow 銜接

**上游**：`design-language`（供給設計語言）。**下游**：T3 → `write-plan`（依定案方向拆 task）；T2 → 回 `brainstorm` 3.5 依方向回寫 `## 施工清單` 後交 execute-plan。施工時 `execute-plan` 照 §照設計稿施工 對稿；設計配方之後由 `design-language` 每次抽值時讀。

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「直接做一版」「先給文字方案讓 user 選」 | 大改一律三版真實視覺，沒看到視覺的選擇無效；豁免只來自選單 |
| 「換色換字型就好」「尺寸之後再說」 | `precedent=true` 骨架必須互異，骨架指紋照 §可變維度 第 3 段的公式過門檻；尺寸是第 2 步產物，不同就無法橫向比較 |
| 「三版都做穩一點比較保險」「差異軸做完再說」 | 一穩一大膽一自由，高正式度才全收斂；先命名差異軸，否則三版各自亂變、user 無從比較 |
| 「頁首寫『方向 A：大膽版』比較好認」「截圖不用等字型」 | 流程字樣讓 user 評的是草稿不是設計，版名只放展示頁；不等字型截到的是後備字型 |
| 「截圖存在就算看過」「這個溢出藏起來就好」 | 要真的開圖找毛病；藏溢出、縮字、刪內容是為過關而改，禁止（`frontend-test` §證據分級） |
| 「三個 subagent 互相看一下」「開 Agent Teams 跑」 | 獨立 context 是產出價值本身；判準 2 不成立，subagent 平行即可、不問不開 |
| 「user 說『不錯』就是選 A」「都不對就一直重跑」 | 禁文字 token NLP，一律走 `AskUserQuestion`；重跑上限 1 次，之後走選單改路徑 |
| 「加個會轉的 3D 物件比較有質感」「user 沒選 3D，但這版用 3D 一定更好」 | 3D 只在 user 選了用 3D 時才做；選了以後，場景要承載內容（拿掉就講不清楚），理由成立就放手用。判準與退路見 `references/webgl-3d.md` §1 |
| 「3D 畫得出來就好，畫質之後再調」「調一下曝光和飽和度就好看了」 | 先宣告風格與參考，照 `references/webgl-3d-quality.md` 分層看、評分；形體或光的問題用調色蓋，換個角度就露餡 |
| 「reference 讀不到照摘要做」「截圖路徑寫進 spec」 | 摘要不是細則，`integrity` hash 自己生不出來；截圖驗完即刪，spec 記文字與 user 原話 |
| 「選好了，direction_decided 寫一段就夠」 | 選定後寫設計配方，之後的小改才讀得到「這個 token 用在哪」；一段文字會越改越走樣 |
| 「稿是 14px，token 只有 13 和 16，加個 14 吧」「稿沒畫 loading，我補一個好看的」 | 不為湊數字新增 token，超過 2px 就問；稿沒畫的態用既有元件預設、列缺狀態 |
| 「照稿做完了，看起來一樣」 | 每個寬度一張逐元素比對表＋同視口並排截圖；沒截圖就寫未比對 |
