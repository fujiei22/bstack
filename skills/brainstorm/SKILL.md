---
name: brainstorm
description: |
  需求釐清 + Phase 0 入口分流（繁中）：Track / Tier / UI 面判定，spec 落 docs/work/<branch-name>/spec.md。
  載入：dev-workflow 使用契約第 2 步；不因自然語言自動觸發。
---

# brainstorm

把模糊 idea 變成可實作的 spec，同時完成入口分流（Track + Tier）。

## 使用契約（強制）

**載入後立即動作**：

0. **先分流**：state 已有 `tier=T2` 且 `spec_path` 存在、且是 execute-plan / dispatch-parallel / verify-done 退回來補清單 → 直跳 §補施工清單入口，**不跑 Phase 0**。從 review 退回（`review_user_action: reject_to_route_sketch` 或 `triggered_route_sketch`）→ 直跳 §方案草圖 的「從 review 退回」，不重跑 0a，0b 只補新路線的影響檔（`codebase_impact` 要換成新路線的，0d 靠它判 Tier）；branch 依該段的處置選單決定。其餘往下。
1. 進 Phase 0 子步驟（0a → 0b → §方案草圖 → 0b′ → 0c → 0d），不跳過；方案草圖依其條件可記理由後略過。
2. 0b′／0c／0d 的判定**合併成一個 `AskUserQuestion` 一次確認**（見 §Phase 0c/0d 合併確認）；**禁文字 token NLP 判斷**。
3. 完成後 spec 落檔 `docs/work/<branch-name>/spec.md`、commit。
3.5 **`design.size=大改` 且第 3 題選了「出三版」** → 此時 branch 已建立、spec 已落檔，**載入 `design-direction`** 走三方向流程；選定後**回寫本檔的「設計方向」段落**（`direction_decided` / `user_choice_quote` / 資產清單），再進第 4 步交棒。
   第 3 題選了「跳過三方向」→ 不載入 `design-direction`，把**理由**寫進「設計方向」段落，直接進第 4 步。
   **T2 且走過三方向** → 依 `direction_decided` 回寫 `## 施工清單`，只對這張表再 `AskUserQuestion` 確認一次（不重問 spec），再進第 4 步。
4. T0 → user 點頭後直接交實作；T1 → 交棒 execute-plan（無 plan）；**T2 → spec 末尾附 `## 施工清單` 後交棒 execute-plan**（不進 write-plan / review-plan）；T3 → 交棒 write-plan。Bug track 一律 debug-systematic。

**硬規定**：任何實作動作（寫 code / 改檔 / 跑 build / 安裝套件）一律等 spec 與 tier 敲完。**包括看起來「一行就好」的 task**——由 Tier 判定，不是你決定。

## §Phase 0a — 對話釐清

**目的**：把 user 模糊敘述 → 可被你 reasoning 的明確需求。

1. **讀 memory**（必）：路徑依 hosts.md §Memory 路徑，吸收 user 偏好 / 領域背景 / 過去關鍵決策；讀不到 → hand-off state 寫 `memory_loaded: false`、原因寫進 spec §待釐清，**不能因此卡住**。讀到了才算過 0a 這步。
2. **Paraphrase**：用自己的話複述 user 想做的事（一兩句話）。
3. **如複述不準 / 有歧義** → 反問**一次一題**，preferring 多選（`AskUserQuestion`），open-ended 也可。headless 時 → B 類 `brainstorm/0a-ambiguous`，留言後結束本輪（`headless-mode`）。
4. **抓 success criteria**：「做完什麼樣算對？」沒這條 0d 判 tier 會偏。headless 時抓不到 → 同上 B 類。

## §Phase 0b — 看 codebase

**目的**：估改動範圍、發現潛在連動。估到能評 tier 即可，不需 100% 看完。

1. `Glob` / `Grep` 列出可能改動的檔（檔名 + 模組 + 大概行數）。
2. **若 prompt / 0a 敘述含 DB 關鍵詞**（DB / SQL / mysql / mariadb / postgres / postgresql / sqlite / sql server / mssql / oracle / schema / table / 表 / 欄位 / migration / SELECT / INSERT / UPDATE / DELETE / DDL）→ **載入 `db-access` skill**、依其指示查 schema。
3. 注意既有 pattern / 命名慣例（後續實作對齊）、既有 lint / test / build script（後續 verify 要跑什麼）；既有問題只在**直接影響本 task** 時列入 spec，無關 refactor 不主動納入。
4. **Track 預判為 Bug 時額外收集**：症狀原文、錯誤訊息 / stack trace、重現步驟、最近一次正常的時間點或 commit，寫進 `state.bug_context` 交給 `debug-systematic` 的 Triage——不在這裡收，Triage 第一步就得回頭再問一次。
5. **T3 視角判定**：依 rules.md §Tier 機制「視角依改動面向」，從 `codebase_impact` 判命中哪些面向——機械可驗（regex / 資料檔 / 契約 / 測試）→ Eng（下限）；有人要讀（規則 / prompt / 文案 / README）→ DX；跨模組兩端契約或對外介面（UI / API / 流程圖 / hand-off state）→ Design。命中幾個派幾個，寫 `state.review_perspectives`。以 0d 定案為準；定案不是 T3、或 Track=Bug → 清掉這欄。

## §方案草圖

**目的**：路線在進流程前定，不在 review 後才改向。改向的代價是整套 spec / plan / review 重來（2026-11-09 PR #103：三次改向，丟掉 18 個 commit 與一輪 T3）。

**觸發**（0b 之後）：有 **≥2 條可行做法**，且在「使用者要做的事 / 長期維護成本 / 對外介面」任一面差異明顯 → 產草圖。

**跳過**：只有一條明顯做法時跳過，例如 bug fix、typo、照既有 pattern 加一項。user 已指定做法時，只有在找不到明顯更便宜的替代（使用者步驟或維護成本少一截）才跳過；有就照樣列出來給 user 比。state 寫 `route_sketch: {skipped: <一句理由>}`，不問。

**做法**：
1. 列 2–3 條路線，一張表：做法（一句）/ 使用者要做什麼 / 長期維護成本 / 主要風險 / 估計 Tier。**必含一條「最小做法」**（只改規則 / 文件、用現成工具、或不做），讓「要不要背這份維護」在開工前就被問到。不做深入調查，草圖幾分鐘內完成。
2. 決定路線的關鍵事實不確定（體積、相容性、某工具支不支援）→ 先查一次再放進表；查不到就標「未查證」，不把猜測寫成事實。表裡的數字依 rules.md §白話優先 的底線寫指標與出處。
3. `AskUserQuestion` 選一條（推薦放第一並附理由；「都不對」由平台附的 `Other` 承接，不另列）。推薦的**不是**最小做法時，理由要多寫一句「為什麼值得背這份維護」：具體指出最小做法缺了什麼、缺這個的代價（例：「最小做法達不到『不用另跑腳本』這個目標」）。寫不出來就改推薦最小做法；最小做法是「不做」時，寫明它沒達成 user 的哪個目標，交 user 選，不自己決定不做。
4. 選定後 state 寫 `route_sketch: {chosen, rejected: [...]}`；spec 落檔時寫進「## 方案草圖」段。選定的路線決定**範圍**；Tier 仍由 0d 依其規則判（含 File-type 硬規則自動升級），草圖裡的「估計 Tier」只供比較路線。

headless 時 → B 類 `brainstorm/route-sketch`：路線是高成本決定，留言列路線表、結束本輪等人選（`headless-mode`）。

**從 review 退回**（review-plan 或 receive-review 的路線級 finding 選了退回）：
依序：
1. 忽略上面的跳過條件，必產草圖；原路線列為 rejected，放棄理由就是那幾條路線級 finding（原本是 `{skipped}` 的改寫成 `{chosen, rejected}`）。user 選定新路線。
2. **先定 branch，再寫 spec**。舊路線的文件與程式碼要刪或還原，屬 rules.md §Auto-fix 危險類（檔案刪除），一次 `AskUserQuestion` 問處置：
   1. 從 main 重開新 branch 做新路線，舊 branch 留著參考（推薦；已有實作 commit 時尤其如此）→ 新 spec 寫在 `docs/work/<新 branch>/`；舊 branch 的施工文件不經 finish-branch：在新 branch 的 finish-branch 時問 user，同意就用 `git show <舊 branch>:docs/work/<舊 branch>/<檔>` 取出、放進 `docs/archive/<年>/<主題>/`（放棄的路線不會解凍，不放 paused）
   2. 留在本 branch：`git revert` 舊路線的實作 commit、刪舊 plan.md / review.md（git 歷史保留）→ 就地改寫 spec；branch 名若只描述舊路線，在 finish-branch 前問 user 要不要 `git branch -m` 改名
3. 接 0b′ → 0c → 0d 合併確認（新路線可能碰到前端或改變量體）。
4. 寫 spec（Tier、設計方向、施工清單都用第 3 步的結果）：原路線摘要放進「## 方案草圖」的放棄理由。仍是 T3 → 重寫 plan、重跑 review-plan；降為 T2 → 不寫 plan.md，改在 spec 寫 `## 施工清單`（選 2 時舊 plan.md 只刪不重寫）。

**本階段只問不寫檔**（仍在主分支，同 0b′；從 review 退回時已在 feature branch，照上一段處理）。

## §Phase 0b′ — UI 面判定

**目的**：判斷本次改動有沒有碰畫面、屬於哪一套設計語言、是小改還是大改。**必跑**——包含看起來純後端的 task；判斷在 brainstorm 自己做、成本低，不命中就不載 `design-language`（SKILL.md 約 32 KB，2026-12-07 以 `wc -c` 量檔案位元組數），這是它延遲載入的唯一入口。

1. **自己判畫面檔**（不載 design-language）：對 0b 的 `codebase_impact.files` 在專案根目錄跑判定腳本（plugin 根 = 本 skill 的 Base directory 往上兩層；唯一真相在 design-language §畫面檔判斷，規則只住在腳本裡、本處不重列）：

   ```bash
   node <plugin 根>/scripts/screen-file-detect.mjs <改動檔>...
   ```

   每檔一行 `SCREEN` / `NOT` / `EXCLUDED`，最後一行 `involved=true|false`。腳本會先剔除 skill 定義目錄（路徑含 `skills/<name>/` 且該目錄有 `SKILL.md`；**不用裸 `skills/` 比對**——某些專案有叫 `skills/` 的產品目錄），再逐檔過三層：第 1 層內建副檔名、第 2 層 `<專案>/docs/reference/design-map.md` 的 `## 本專案畫面檔類型` 段、第 3 層依類型分流（樣板與樣式語言看名稱、程式碼與其他類型數帶 class / style 的標籤）。腳本跑不起來 → 照 design-language §畫面檔判斷 的「跑不起來」處理，不要自己另寫一套。
   > 為什麼不只比對副檔名：清單認不得 `.blade.php`、Pug、Twig 這類專案自己的樣板，那些畫面改動會靜默漏掉設計對齊（實測一個 Laravel 專案有 757 個 `.blade.php`）。為什麼交給腳本：三層有十幾張清單與兩個門檻，照文字手動跑容易出錯，兩處各抄一份也會漂。成本只有跑一次腳本（讀地圖一段、對程式碼與其他類型的改動檔數行），仍不載 design-language。
2. **不命中** → hand-off state 寫 `design: {involved: false, scope: null, scope_evidence: null, size: null, precedent: false, map_status: unknown, three_d: {asked: false, use: false, existing: false, model_source: null, model_paths: [], reference: null, reason: "不涉及 UI"}}`，**不載 design-language**，直接進 0c。例外：照 §3D 題 的「既有場景偵測」再查一次，命中就改寫 `three_d: {asked: false, use: true, existing: true, …, reason: "沿用既有 3D 場景"}`（只改純 JS 的場景檔、只換模型檔時，判定腳本會判成不是畫面檔，但那仍是在改 3D 場景）。
3. **命中才載**：載入 `design-language`，**照它的使用契約從第 1 步跑**（第 1 步會重算 `involved`，結果必為 true，多一層自我校驗），取回六欄寫進 `design:` 區塊。
4. **`involved=true`** → 判定結果進 §Phase 0c/0d 合併確認 的第 3 題一起問；題目描述附上**哪個檔、第幾層命中**（抄腳本輸出的依據欄，例「`resources/views/a.blade.php` 第 3 層② 樣板複合類型 .blade.php」），user 才看得出為什麼判成畫面改動。

**本階段只判不做、不寫任何檔（硬規則）**。Phase 0 仍在 `main`，`hooks/guard.mjs`（branch-safety 段）會 `exit 2` 擋掉 repo 內的寫入：`design-map.md` 延到 branch 建立後落檔；`size=大改` 的三方向流程在 branch 建立且 spec 落檔之後才跑（見 §spec 文件結構與落檔），**不得在 Phase 0 期間載入 `design-direction`**。判定結果只進 hand-off state 與 `spec.md` 的「設計方向」段落。

**禁止用 Tier 推導 `size`**（0d 還沒判，也不准先看量體猜；細則見 `design-language` §兩根尺）。**判不出來時**：`map_status: absent`（專案尚無設計語言）照樣繼續、`precedent=false`，不要卡住流程。

## §Phase 0c — Track 判定

**Bug** or **Dev**。Heuristic：

| user prompt 關鍵詞 | 預判 |
|---|---|
| 修 / fix / bug / 壞了 / 不對 / 異常 / 失敗 / 沒反應 / report / 報錯 / 跑不起來 | Bug |
| 加 / 改 / 寫 / 實作 / build / feature / refactor / 重構 / 整合 / 升級 / 換 | Dev |
| 兼有 / 模糊 | Dev（保守、走完整流程；若中途發現純 bug 再 fallback） |

判定結果留給 §Phase 0c/0d 合併確認 一次問，**本節不單獨發問**。

## §Phase 0d — Tier 判定

T0 / T1 / T2 / T3。Heuristic：

| 量體訊號 | Tier |
|---|---|
| 1 行 / 純設定值 / typo / 註解 | T0 |
| ≤2 個檔 / 單模組局部 / 小 helper / 簡單 bug fix | T1 |
| 3-10 個檔 / 單模組 feature / 中型 refactor / 多步 bug fix | T2 |
| >10 個檔 / 跨模組 / 新建 module / DB schema 改動 / API 介面 / 架構決策 / 含 migration | T3 |

**拆 PR 提議**：同時判「能不能拆成 ≥2 個獨立 PR」（`session-team` §拆工判定 三條全中）。全中 → 合併確認多一題「跑法」：單一 session / session-team 分工，推薦依實據、每個選項寫代價（session-team：每個 worker 是完整一份 Claude Code + 一套 MCP server，記憶體與 usage 隨人數疊加）。選 session-team → 載 `session-team`，本 session 當主 session、本 skill 到此結束（每個 worker 自己跑 devwork）。**不提議**：Codex、headless、本 session 是 worker（收過開頭為「派工：」的 cross-session 訊息）。

判定結果留給 §Phase 0c/0d 合併確認 一次問，**本節不單獨發問**。**Tier 升降 trigger**（理由：這幾類的爆炸半徑與行數無關）：File-type 硬規則（見 rules.md）命中 DB migration / CI/CD / lock / infra 等 → 自動升至少 T2。

## §Phase 0c/0d 合併確認

0b′ / 0c / 0d 判完後，**用一個 `AskUserQuestion` 一次確認**，不要問三次。headless 時 → A 類 `brainstorm/0cd-confirm` 採推薦、每題記 `auto_decisions`；第 3 題 `size=大改` → B 類 `brainstorm/0cd-design-size`；3D 題見下方 §3D 題（`headless-mode`）。

| 情境 | 問幾題 |
|---|---|
| `design.involved=false` | 2 題：Track、Tier（**不問 3D**） |
| `design.involved=true` | 3 題：Track、Tier、UI 判定 |
| `design.involved=true` 且 3D 題觸發 | 上一列再加 1 題「3D」（見 §3D 題） |
| 0d 拆 PR 提議成立 | 上面再加 1 題「跑法」 |

**一次問不完時**：Claude Code 一次最多 4 題，Codex 的 `request_user_input` 一次最多 3 題（`devwork/hosts.md`）。超過時，3D 題以外的題目照常一起問，3D 題留到這次回答之後**接著問**（第二次呼叫只有 3D 這一題），不要拿掉任何一題。跑法選了 session-team 時不問 3D 題：brainstorm 到此結束，每個 worker 自己跑 devwork 時會再判一次。

**第 3 題（UI 判定）的選項**，題目描述必須同時顯示 `scope` / `scope_evidence` / `map_status` 三項，讓 user 看得到判斷依據。

**`size=小改` 時維持 3 個選項**：

1. `<區塊名>` ＋ 小改，正確（推薦）
2. 區塊判錯，我來指認
3. `size` 判錯

**`size=大改` 時第 3 題 4 個選項**（設計路徑攤平進來，仍是同一次呼叫、仍是 3 題）：

1. `<區塊名>` ＋ 大改，**判定正確，出三版**（推薦）
2. `<區塊名>` ＋ 大改，**判定正確，跳過三方向、直接做一版**——**理由記入 `spec.md`**
3. 區塊判錯，我來指認
4. `size` 判錯

> 為什麼攤平而不是加第 4 題：`options` 是平行陣列、沒有巢狀，做不到「選了選項 1 之後再追問」。攤平後路徑仍是可機械讀取的選項（§決策點選單 禁文字 token NLP），不做會多一次呼叫、破壞「一次確認」不變式（2026-08-31 #42 設計時定）
>
> 為什麼只有兩條路徑：`design-direction` 沒有非三版的執行路徑（產出自檢硬性要求 `design-demos/` 下有 3 個 `.html`），選項 2 根本不載入它。不做會讓折衷版數卡在自檢——要開放得先給 `design-direction` 一條非三版路徑（2026-08-31 #42 設計時定）
>
> **只前移「設計路徑」這一項**。`design-direction` §使用契約 第 2 步的四項對齊（受眾 / 核心訊息 / **輸出尺寸** / 內容來源）**留在 design-direction**——那四項在 Phase 0 根本問不出來。

**`size=小改` 不問設計路徑**（沒有新視覺決策，問了是雜訊）。三者並列同一個選單，是讓 `Tier` 與 `design.size` 的錯位當場可見——「T1 ＋ 大改」或「T3 ＋ 小改」都是合法組合。

### §3D 題（條件題）

**先決條件**：0b′ 判出 `design.involved=true`。沒有畫面的改動不問 3D、也不准做 3D（`three_d` 寫法見 §Phase 0b′ 第 2 點）。

**先看專案是不是本來就有 3D 場景**（既有場景偵測）：在專案根目錄跑

```bash
git grep -lE "from ['\"]three['\"]|three@[0-9]|getContext\(['\"]webgl" -- <改動檔>
```

有命中，或改動檔裡有模型檔（`.glb` / `.gltf` / `.obj` / `.fbx`）而同一條 `git grep` 不帶 `-- <改動檔>` 在專案裡有命中，就是這次改到了既有場景 → 不出題，寫 `{asked: false, use: true, existing: true, model_source: null, model_paths: [], reference: null, reason: "沿用既有 3D 場景"}`：沿用專案原本的載入方式與版本，改到的部分照 3D 規範檢查，沒改到的部分不要求補齊。專案裝了 three.js（例如 `package.json` 有 `three`）但這次改動沒碰到場景、或要在**別處新增**一個 3D 場景 → 照下面的出題條件判，新增時沿用專案已裝的版本。

**什麼時候出題**（任一條成立；`size` 小改大改都適用）：

1. 需求明說要 3D：寫到 3D、立體場景、3D 模型、WebGL、three.js，或附了模型檔（`.glb` / `.gltf` / `.obj` / `.fbx`）。只寫「模型」不算（常指資料模型、AI 模型）。
2. 內容的主角本身是立體的實體：空間、建築、實體產品、地形，或資料本身有空間維度（座標、立體結構）。軟體產品、SaaS 的產品頁不算。

都不成立就不出題，`design.three_d` 寫 `{asked: false, use: false, existing: false, model_source: null, model_paths: [], reference: null, reason: "<一句不出題的理由>"}`，spec 的「設計方向」段照抄這句，user 看 spec 時看得到。

**選項**（模型來源攤平進來，理由同上面的設計路徑：`options` 沒有巢狀）：

1. 不用 3D
2. 用 3D，模型我提供
3. 用 3D，用程式生成模型（幾何、地形、資料這類能用規則算出來的形體）
4. 用 3D，先放誠實的 placeholder（標明「模型待補」，之後再換真模型）

題目描述寫：觸發的是哪一條、3D 在這個需求裡能讓使用者多看到什麼（一句）、代價（多一個外部依賴、要做沒有 WebGL 時的退路、截圖與測試多幾張）。

**推薦哪一個**：

- 只因第 2 條觸發（需求沒提 3D）→ 推薦「不用 3D」，user 沒要求就不主動加。
- 第 1 條觸發 → 推薦用 3D；附了模型檔推薦選項 2，主角能用規則算出來推薦選項 3，其他（真實產品、真實建築）推薦選項 4。**程式拼不出真實產品**，用方塊圓柱硬拼等於假圖（`design-direction` `references/content-guidelines.md`）。

**選了之後**：

- 「不用 3D」→ 本 task 全程不准用 three.js / WebGL 做場景，三版也一樣。
- 用 3D → 寫 `design.three_d`：`model_paths` 抄 user 附的模型檔路徑（選項 2；還沒給就寫空陣列，交棒前向 user 要）；`reference` 抄需求附的參考圖或 user 指名的作品，沒有就 `null`（不另外問，做的人照 `webgl-3d-quality.md` §1 寫一段目標畫面）。
- 規範在哪裡讀：走三方向時 `design-direction` 把兩份 3D 規範交給每一版；施工時 `execute-plan` §前端檔處理 的「3D 場景」段，碰到 3D 場景的 task 動工前先讀。

**headless**：推薦「不用 3D」→ A 類，採推薦；推薦用 3D → B 類 `brainstorm/0cd-3d`（新增外部依賴與模型來源要人決定，見 `headless-mode`）。

## §spec 文件結構與落檔

**順序（硬規則）**：合併確認 → `git checkout -b <branch>` → 寫 `spec.md` → **（`size=大改` 且選了出三版時）載入 `design-direction`** → 回寫「設計方向」段落 → 交棒。三方向的產出全落在 `docs/work/<branch-name>/design-demos/`，**branch 不存在就跑不了**。

**T0** 不寫 spec。其餘按下面結構寫至 `docs/work/<branch-name>/spec.md`：

```markdown
# <task 短標題>
> Track: <Bug/Dev> | Tier: <T0-T3> | 建立: <YYYY-MM-DD>

## 動機 / Why
<為何要做、user 在意什麼>

## 目標 / Success criteria
- <可驗證的 outcome>

## 範圍 / Scope
**包含**：...
**排除**（明寫避免 scope creep）：...

## 方案草圖
<!-- §方案草圖 跑過才寫：選定路線 + 被放棄的路線各一行（做法 / 放棄理由）；略過時寫一句理由 -->

## 影響檔案 / Codebase impact
| 檔 / 模組 | 改動類型 | 風險 |
|---|---|---|
| ... | new/edit/delete | ... |

## 設計方向（`design.involved=true` 時必填）
- 區塊（`scope`）：　依據（`scope_evidence`）：
- 地圖狀態（`map_status`）：
- `size`：小改 / 大改
- 3D（`three_d`）：不用 / 用＋模型來源（user 提供 / 程式生成 / 誠實 placeholder）/ 沿用既有場景；沒出題時寫不出題的理由
  - 用 3D 時另寫三行（`webgl-3d-quality.md` §1）：風格、參考（或目標畫面）、招牌元素；走三方向時選定後回寫定案那版的
- 設計語言摘要：<六類值的重點；N/A 的類別要寫依據>
- **以下 `size=大改` 走過三方向時才填**（小改留空並註明「小改，未走三方向」）：
  - `direction_decided`：<定案方向的文字描述>
  - `user_choice_quote`：<user 選擇原話>
  - 資產清單：<若設計裡出現具名第三方品牌，依 `design-direction` `references/brand-asset-protocol.md` §Step 5 把資產與**來源網址**列在這裡>
  > **跳過三方向時，這裡改記「跳過的理由」**（第 3 題選項 2 的 user 原話），三個欄位留空。
  > 三方向的 HTML 與截圖落在 `docs/work/<branch-name>/design-demos/`（不進版控、驗完即刪），**不得以截圖路徑作為事後追溯依據**。

## DB 影響（如有）
- schema 改動 / migration / mask 規則

## 風險與 trade-off
- ...

## 待釐清（如有）
- ...

## 施工清單
<!-- T2 必填；T1 / T3 刪掉本段與下一段 -->
| # | group | 檔（可多個） | 做什麼 | 怎麼驗 |
|---|---|---|---|---|
| 1 | 1 | `exact/path` | <一句> | <可跑的 check，或可對照的引文 / 截圖> |

## 施工紀錄
<!-- execute-plan 施工中追加：六項對齊檢查（N/A 附依據）、執行偏差、實際產出 -->
```

**施工清單規則（T2）**：標題行**恰為** `## 施工清單`（裸、無括號，execute-plan 精確比對這一行）；列數上限依 rules.md §Tier 表，超過回 0d 升 T3；`group` 預設每列不同號，同號只在真的獨立且各自可驗時用（同號會觸發 dispatch-parallel 的協作模式問句）；「怎麼驗」不寫「確認正常」。這張表跟 spec 同一個 gate 確認；確認後 execute-plan 逐列當 task。

**T1** spec 可短至 30 行；**T2+** 所有 section 都要寫（T3 不含施工清單兩段）。寫完跑「self-review」：找 TBD / TODO / placeholder → 補；section 互相矛盾 → 改；ambiguous 要求 → 收斂、選一個；scope 太大 → 提示 user 拆 sub-task。

self-review 完 → user 看 spec。**走 `AskUserQuestion`，不要用自由文字問**——rules.md §決策點選單 禁止拿文字回覆當 gate 信號：

```
問：spec 已寫至 docs/work/<branch-name>/spec.md，請看一下。（T2：末尾的施工清單就是全部的計畫，這是最後一次看計畫，下一步直接施工）
選項：
  1. spec 正確，進 execute-plan（T1 / T2）／ write-plan（T3）／ debug-systematic（Bug）（推薦）
  2. 我要改 spec（告訴我改哪裡）
  3. 退回 0a 重新釐清需求
```

headless 時 → A 類 `brainstorm/spec-gate`：spec §待釐清 先寫「headless 自動採用」子清單（每筆 auto_decisions 六欄），再留一則 `<!-- bstack-progress -->` 進度留言（不等回覆、不結束本輪、每 issue 一次），直接交棒（`headless-mode`）。

## §補施工清單入口

execute-plan、dispatch-parallel 或 verify-done 退回來「改施工清單」時走這裡：state 已有 `tier=T2` 且 `spec_path` 存在 → **不跑 Phase 0**，只做：Read spec → 改寫 `## 施工清單`（改完列數上限仍依 rules.md §Tier 表；超過才回 0d 升 T3）→ 同一顆 spec gate 只問這張表 → 交棒 execute-plan。把 user 拉回 0a 重問 Track / Tier 是錯的。

## §交棒（hand-off state）

寫進 dev-workflow state：

```yaml
state:
  task_id: <topic-slug>
  track: <Bug|Dev>
  tier: <T0|T1|T2|T3>
  spec_path: docs/work/<branch-name>/spec.md
  plan_path: <docs/work/<branch-name>/plan.md | null>   # T1 / T2 為 null；T3 由 write-plan 填
  review_perspectives: [Eng, DX, Design]                 # T3 才有；0b 第 5 點依改動面向判
  route_sketch: {chosen: <路線>, rejected: [...]} | {skipped: <理由>}   # §方案草圖
  codebase_impact:
    files: [...]
    modules: [...]
    db_involved: <bool>
  bug_context:                # 0b 第 4 點；只在 Track=Bug 時有值，給 debug-systematic Triage 用
    symptom: <症狀原文|null>
    error: <錯誤訊息 / stack trace|null>
    repro_steps: [...]
    last_known_good: <時間點或 commit|null>
  design:                     # 0b′；欄位語意見 design-language §對外契約
    involved: <bool>
    scope: <區塊名|null>
    scope_evidence: <token 來源檔路徑|null>
    size: <小改|大改|null>
    precedent: <bool>
    map_status: <ok|remapped|absent|unknown|pending>
    direction_decided: <定案方向文字|null>   # size=大改 且走過三方向才有
    user_choice_quote: <user 選擇原話|null>  # 同上
    three_d:                  # §3D 題
      asked: <bool>
      use: <bool>
      existing: <bool>        # 專案本來就有 3D 場景、這次只改它
      model_source: <user|procedural|placeholder|null>
      model_paths: [...]      # model_source=user 時 user 給的模型檔
      reference: <參考圖路徑或作品網址|null>
      reason: <不出題的理由|null>
  memory_loaded: true
  current_phase: brainstorm-done
```

**下一 phase**：
- T0 → 直接實作（不交 skill）
- T1 → `execute-plan`（plan_path null，依 spec success criteria 自拆 task）
- T2 Dev → `execute-plan`（plan_path null，task 來源 = spec `## 施工清單`）
- T3 Dev → `write-plan`
- T1+ Bug → `debug-systematic`

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「user 看起來知道要做什麼，跳 0a；memory 太雜不用讀」 | 0a 就是要把「知道」結構化；memory 必讀，user 偏好若漏會走錯路 |
| 「我猜 tier 算了不問」 | tier 必經 `AskUserQuestion`；headless 例外見 `headless-mode` |
| 「spec 短到不用落檔 / 設計這麼簡單還要 spec」 | T1+ 都要落 docs/work/；spec 短也要、user approval 不可省（headless 時 spec gate 是 A 類，靠進度留言讓人喊停，見 `headless-mode`） |
| 「純後端 task，0b′ 跳過」 | 0b′ 必跑；brainstorm 自己跑畫面檔判定腳本（不載 design-language），不命中就不載 |
| 「副檔名不在清單，不是前端」 | 清單只是第 1 層；判定腳本還會看地圖學到的類型、第 3 層的樣板 / 樣式清單，其他類型看內容有沒有帶 class / style 的標籤 |
| 「主角是立體的，直接做 3D 比較好看」「user 沒提，順手加個 3D」 | 3D 一律 user 選了才做：只因主角立體而出題時推薦不用；`three_d.use=false` 全程不准用 three.js / WebGL 做場景 |
| 「T1 這麼小，不用問 UI 判定」 | 禁止用 Tier 推導 size；兩根尺各自判 |
| 「T2 也寫個 plan.md 比較保險」 | rules.md §Tier 表：T2 的計畫就是施工清單，寫 plan.md 是走回舊 lane |
