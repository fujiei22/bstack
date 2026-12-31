/**
 * bstack — dev-workflow flowchart 結構化資料
 *
 * 來源：rules.md 強制守則 + 9 階段流程 + skills/* + agents/*
 *
 * 節點型別（對應 styles.css 的 --c-* tokens）：
 *   gate    - USER GATE（黃）
 *   agent   - subagent 派遣（藍）
 *   stop    - 強制暫停 / abort（紅）
 *   skill   - skill 載入（綠）
 *   policy  - 主線仲裁 / rules.md 強制守則（灰）
 *   impl    - AI 實際寫 code / 操作（紫）
 *   hook    - Hook 攔截點（橙）
 *   default - 一般流程（無 classDef）
 *
 * 形狀：
 *   stadium - 圓角膠囊 (Start / End)
 *   diamond - 決策菱形
 *   rect    - 一般矩形
 */
// `var` 而不是 `const`：這份檔可能被掛兩次（實測：預覽 / 嵌入環境下 helmet 會重新掛載），
// const 重複宣告是 SyntaxError —— 第二份整張不執行，console 就多一條硬錯。
// var 可重複宣告，重跑只是拿同一份資料再賦一次值。
var FLOW_DATA = {
  /**
   * 版面分組（給可摺疊 phase block + legend 用）
   * order 決定 legend 垂直順序（不影響 dagre layout）
   *
   * **這 16 筆不是「9 階段」。** 對外講的 9 階段是 brainstorm→retro 那條開發流程；
   * 這裡多出 prelude（前導）、hook、Track/Tier 分流、T0 直送、design lane 這些
   * 純版面用的分組。UI 上一律叫「區段」，把「階段」留給那 9 個。
   */
  phases: [
    { id: 'prelude',      label: '前導：user prompt + 強制守則',       order: -2 },
    { id: 'hook',         label: 'PreToolUse hooks',                    order: -1 },
    { id: 'headless',     label: '無人模式：headless-mode（排程容器）',  order: -0.5 },
    { id: 'phase0',       label: 'Phase 1：brainstorm + Phase 0 分流',  order: 0  },
    { id: 'phase_split',  label: 'Track / Tier 分流',                   order: 1  },
    { id: 'phase_t0',     label: 'T0 直送',                             order: 1.5 },
    { id: 'phase_design',  label: 'Phase 1.5：取得設計稿（大改路徑）', order: 1.8 },
    { id: 'phase_plan',   label: 'Phase 2：write-plan + review-plan（T3）',   order: 2  },
    { id: 'phase_bug',    label: 'Phase 3 (Bug)：debug-systematic',     order: 3  },
    { id: 'phase_exec',   label: 'Phase 3 (Dev)：execute-plan + TDD',   order: 3.5 },
    { id: 'phase_verify', label: 'Phase 4：verify-done',                order: 4  },
    { id: 'phase_review', label: 'Phase 5：request-review + receive',   order: 5  },
    { id: 'phase_sec',    label: 'Phase 6：security-audit + checklist', order: 6  },
    { id: 'phase_finish', label: 'Phase 7：finish-branch',              order: 7  },
    { id: 'phase_pr',     label: 'Phase 8：pr-explain（T3）',                 order: 8  },
    { id: 'phase_retro',  label: 'Phase 9：retro（手動）',              order: 9  },
  ],

  /**
   * 節點清單（id → 屬性）
   * label 用 \n 分行
   */
  nodes: {
    // ───────── prelude ─────────
    Start:        { phase: 'prelude', type: 'default', shape: 'stadium', label: 'user 輸入 /devwork + 要做的事\n（Codex：$bstack:devwork）\n不下指令 = 普通 Claude Code / Codex' },
    LoadDevwork:  { phase: 'prelude', type: 'skill',   shape: 'rect',    label: '載入 skill：devwork\n唯一入口，讀 rules.md' },
    ClaudeMd:     { phase: 'prelude', type: 'policy',  shape: 'rect',    label: 'rules.md 強制守則仲裁\n優先於任何 skill' },
    DevWfSkill:   { phase: 'prelude', type: 'skill',   shape: 'rect',    label: '載入 skill：dev-workflow\n（由 devwork 載入，不自動觸發）' },

    // ───────── hooks ─────────
    HBranch:      { phase: 'hook', type: 'hook', shape: 'rect',    label: 'guard.mjs（branch-safety 段）\nPreToolUse: Write / Edit / NotebookEdit\n（Codex：apply_patch）' },
    HFile:        { phase: 'hook', type: 'hook', shape: 'rect',    label: 'guard.mjs（file-type 段）\n密鑰 / migration / lockfile / CI / infra' },
    StopBranch:   { phase: 'hook', type: 'stop', shape: 'rect',    label: 'STOP：命中 main / master / production\n→ AskUserQuestion 取 branch 名 → checkout' },
    StopFile:     { phase: 'hook', type: 'stop', shape: 'rect',    label: 'STOP：密鑰 / .env 禁 commit\n→ block；其他類型 → 二次確認' },

    // ───────── headless：無人模式旁線（devwork 1b） ─────────
    HeadlessQ:    { phase: 'headless', type: 'policy',  shape: 'diamond', label: '無人環境？\n沒有 AskUserQuestion + BSTACK_HEADLESS=1\n且不是被派的 subagent' },
    LoadHL:       { phase: 'headless', type: 'skill',   shape: 'rect',    label: '載入 skill：headless-mode\n偵測 → 分流表 → 結束協定' },
    HLA:          { phase: 'headless', type: 'policy',  shape: 'rect',    label: 'A 類：採推薦、記 auto_decisions\n（Track / Tier / branch 名 / spec gate / 跑法）' },
    HLB:          { phase: 'headless', type: 'gate',    shape: 'rect',    label: 'B 類：gh issue comment 編號選項\n結束本輪，等人回覆（表外一律 B）' },
    HLResume:     { phase: 'headless', type: 'default', shape: 'rect',    label: '下一輪：headless-reply.mjs 只認第一行編號\n答了 → context-resume 接續；沒答 → waiting' },

    // ───────── phase 0：brainstorm ─────────
    BS:           { phase: 'phase0', type: 'skill',   shape: 'rect',    label: '載入 skill：brainstorm' },
    P0a:          { phase: 'phase0', type: 'default', shape: 'rect',    label: 'Phase 0a：對話釐清\nparaphrase 確認 / 反問補足' },
    MemRead:      { phase: 'phase0', type: 'policy',  shape: 'rect',    label: '§Memory hook（讀）\nuser 偏好 / 領域 / 過去決策' },
    P0b:          { phase: 'phase0', type: 'default', shape: 'rect',    label: 'Phase 0b：看 codebase\nRead / Grep 影響檔 + 列 dep\nT1+ 先列「既有可用」：現成的 function / 模組' },
    DBKW:         { phase: 'phase0', type: 'default', shape: 'diamond', label: '含 DB / SQL / schema /\nmigration 等關鍵詞？' },
    LoadDB:       { phase: 'phase0', type: 'skill',   shape: 'rect',    label: '載入 skill：db-access\n（DB 存取規範，支援多種資料庫）' },
    RouteSketch:  { phase: 'phase0', type: 'gate',    shape: 'diamond', label: '§方案草圖：做法 ≥2 條且成本差異明顯？\n是 → AskUserQuestion 選路線（必含一條最小做法）\n只有一條明顯做法 → 記理由略過' },
    P0c:          { phase: 'phase0', type: 'gate',    shape: 'diamond', label: 'Phase 0c：Track 判定\nAskUserQuestion: Bug / Dev' },
    P0d:          { phase: 'phase0', type: 'gate',    shape: 'diamond', label: 'Phase 0d：Tier 判定\nAskUserQuestion: T0 / T1 / T2 / T3\n可拆 ≥2 個獨立 PR → 多問一題「跑法」' },
    LoadDLang:    { phase: 'phase0', type: 'skill',   shape: 'rect',    label: '載入 skill：design-language\n判出畫面檔才載\n只守既有設計，新視覺由 user 決定' },
    DesignQ:      { phase: 'phase0', type: 'default', shape: 'diamond', label: 'Phase 0b′：改動檔是畫面檔？\n兩層：副檔名 ∪ 類型名稱與內容\n.css .scss .tsx .jsx .vue .svelte .html' },
    DesignMap:    { phase: 'phase0', type: 'default', shape: 'rect',    label: '查 design-map.md + 失效檢查\n得 scope / scope_evidence / size' },
    P0Design:     { phase: 'phase0', type: 'gate',    shape: 'diamond', label: '合併確認第 3 題：UI 判定\n（involved=true 才出現；size=大改 時一併選設計路徑）' },
    TierUp:       { phase: 'phase0', type: 'policy',  shape: 'rect',    label: 'Tier 自動升級（brainstorm §0d）\nFile-type 命中 migration / CI / lock / infra\n→ 自動升至少 T2' },
    BranchSpec:   { phase: 'phase0', type: 'impl',    shape: 'rect',    label: 'git checkout -b <branch>\n→ 寫 docs/work/<branch-name>/spec.md\n落檔順序硬規則：確認後才建 branch、才寫檔\n（T0 不寫 spec）' },
    SpecGate:     { phase: 'phase0', type: 'gate',    shape: 'diamond', label: 'spec 交 user 看（AskUserQuestion）\nT2：施工清單同一個 gate 確認，之後直接施工' },

    // ───────── Track / Tier 分流 ─────────
    TierSplit:    { phase: 'phase_split', type: 'default', shape: 'diamond', label: '依 Tier 分流' },
    TrackSplit:   { phase: 'phase_split', type: 'default', shape: 'diamond', label: 'T1+：依 Track 分流' },

    // ───────── T0 直送 ─────────
    T0Impl:       { phase: 'phase_t0', type: 'impl', shape: 'rect', label: 'T0 直接實作\n跳 plan / TDD / review / security' },

    // ───────── Phase 1.5：取得設計稿（僅 involved=true 且 size=大改）─────────
    GetDraft:     { phase: 'phase_design', type: 'gate',   shape: 'diamond', label: '取得設計稿\nuser 給，或用 user 在 prompt 指定的設計工具產出\n（bstack 不指定工具）' },
    DemoIgnore:   { phase: 'phase_design', type: 'policy', shape: 'rect',    label: 'design-demos/ 不進版控\n稿是檔案時放這裡' },

    // ───────── Phase 2：write-plan + review-plan（Dev only）─────────
    LoadWP:       { phase: 'phase_plan', type: 'skill',   shape: 'rect',    label: '載入 skill：write-plan' },
    WritePlan:    { phase: 'phase_plan', type: 'impl',    shape: 'rect',    label: '寫 docs/work/<branch-name>/plan.md（T3）\nbite-sized task + 並行性分析' },
    LoadRP:       { phase: 'phase_plan', type: 'skill',   shape: 'rect',    label: '載入 skill：review-plan' },
    RPT3:         { phase: 'phase_plan', type: 'agent',   shape: 'rect',    label: 'T3：依改動面向 1-3 視角\nEng 下限 / DX / Design' },
    UG1:          { phase: 'phase_plan', type: 'gate',    shape: 'diamond', label: 'USER GATE 1\nAskUserQuestion: 核准 plan？' },
    FixPlan:      { phase: 'phase_plan', type: 'default', shape: 'rect',    label: '依回饋修 plan' },

    // ───────── Phase 3 (Bug)：debug-systematic ─────────
    LoadDebug:    { phase: 'phase_bug', type: 'skill', shape: 'rect',    label: '載入 skill：debug-systematic' },
    BugFlow:      { phase: 'phase_bug', type: 'impl',  shape: 'rect',    label: 'Triage → Reproduce → Min Repro\n→ Fix → 防回歸測試' },
    IncidentQ:    { phase: 'phase_bug', type: 'default', shape: 'diamond', label: 'T2+ 跨系統 / production 異常 /\nintermittent / flaky？' },
    LoadIncident: { phase: 'phase_bug', type: 'skill', shape: 'rect',    label: '載入 skill：incident-investigate' },
    HypAgent:     { phase: 'phase_bug', type: 'agent', shape: 'rect',    label: '派 agent：hypothesis-tester\n≥3 假設並行 fan-out' },

    // ───────── Phase 3 (Dev)：execute-plan + TDD ─────────
    LoadExec:     { phase: 'phase_exec', type: 'skill',   shape: 'rect',    label: '載入 skill：execute-plan' },
    LoadTDD:      { phase: 'phase_exec', type: 'skill',   shape: 'rect',    label: '載入 skill：tdd-cycle' },
    ParaQ:        { phase: 'phase_exec', type: 'default', shape: 'diamond', label: '遇 parallel-group >1 task？' },
    LoadDispatch: { phase: 'phase_exec', type: 'skill',   shape: 'rect',    label: '載入 skill：dispatch-parallel\n（spawn 多 subagent）' },
    CollabGate:   { phase: 'phase_exec', type: 'gate',    shape: 'diamond', label: '§協作模式判定：三判準全中才提議\nAskUserQuestion：Agent Teams / subagent 平行 / 串行\n唯讀 fan-out 一律 subagent、不開隊友也不問' },
    TDDLoop:      { phase: 'phase_exec', type: 'impl',    shape: 'rect',    label: '紅綠循環：RED → GREEN → REFACTOR\n逐 task commit' },
    MidPivotQ:    { phase: 'phase_exec', type: 'default', shape: 'diamond', label: '§Task 推進規則 第 2 步：要動的檔\n都在 codebase_impact.files 內？' },
    AlignQ:       { phase: 'phase_exec', type: 'default', shape: 'diamond', label: '本 task 動到畫面檔？\ndesign.involved=true' },
    AlignChk:     { phase: 'phase_exec', type: 'impl',    shape: 'rect',    label: 'task 前後載 design-language\n動第一個畫面檔前：先記既有頁面的功能清單與截圖\n寫完先掃寫死值，再做\n五項對齊：元件與資料狀態 / 斷點 / 表單 / dark mode / 互動底線\n有稿時另做照稿比對表\n該區客觀上無此維度 → 標 N/A 並附依據' },
    MidPivot:     { phase: 'phase_exec', type: 'gate',    shape: 'diamond', label: '§前端檔處理（中途轉進）\n暫停 → 補判 → 六選項 → 記 design_rejudge' },
    TaskFail:     { phase: 'phase_exec', type: 'gate',    shape: 'diamond', label: '§Task fail 處置（6 選項）\nretry / adjust+retry / rollback 該 task\n/ 退 write-plan（T3）或 brainstorm 補施工清單（T2）\n/ 退 brainstorm 重釐清需求 / escalate' },
    Blocker:      { phase: 'phase_exec', type: 'stop',    shape: 'rect',    label: '§Blocker：立即停下提 user\n缺 dependency / plan 與 codebase 牴觸 /\ntask 指令不清 / verify 反覆失敗 >2 次' },

    // ───────── Phase 4：verify-done ─────────
    LoadVerify:   { phase: 'phase_verify', type: 'skill',   shape: 'rect',    label: '載入 skill：verify-done' },
    VerifyRun:    { phase: 'phase_verify', type: 'impl',    shape: 'rect',    label: 'test / lint / build / type-check\n全 Tier：寫死值掃描（顏色 / 字型）\nT2+：多輪 + 寫安全依據（附證據等級）' },
    UIQ:          { phase: 'phase_verify', type: 'default', shape: 'diamond', label: 'T3 + UI 改動？\n只動文字節點 / data-*（text-only-diff.mjs 判）→ 主 agent smoke、不派 runner' },
    LoadFE:       { phase: 'phase_verify', type: 'skill',   shape: 'rect',    label: '載入 skill：frontend-test' },
    FEAgent:      { phase: 'phase_verify', type: 'agent',   shape: 'rect',    label: '派 agent：frontend-e2e-runner\n（Playwright 隔離 context）\n頁面量測 + 改版前後功能清單比對' },
    LeakQ:        { phase: 'phase_verify', type: 'default', shape: 'diamond', label: '§使用契約 2.5 漏網複查（全 Tier）\n實改含前端檔但 involved=false / scope 對不上？' },
    LeakRecheck:  { phase: 'phase_verify', type: 'impl',    shape: 'rect',    label: '重跑 design-language 判定 + 五項對齊檢查\n已在 design_rejudge 的檔不重複觸發' },
    VerifyFail:   { phase: 'phase_verify', type: 'gate',    shape: 'diamond', label: '§Verify fail 處置（9 選項）\nretry / adjust+retry / rollback / 退 execute-plan\n/ 退 write-plan（T3）或補施工清單（T2）/ 退 brainstorm 重判設計\n/ 補做 / 接受並記技術債 / escalate' },

    // ───────── Phase 5：request-review + receive-review ─────────
    LoadReq:      { phase: 'phase_review', type: 'skill',   shape: 'rect',    label: '載入 skill：request-review' },
    ReviewQ:      { phase: 'phase_review', type: 'default', shape: 'diamond', label: '依副檔名 × Tier 分流\n（純文件 diff 跳 code-review；T2 只做 spec 自檢、T3 對齊 subagent 照派）' },
    RevT1:        { phase: 'phase_review', type: 'impl',    shape: 'rect',    label: 'T1：self review' },
    RevT2:        { phase: 'phase_review', type: 'agent',   shape: 'rect',    label: 'T2：內建 /code-review medium\n（不帶 --fix）+ 主 agent 對 spec 自檢' },
    RevT3:        { phase: 'phase_review', type: 'agent',   shape: 'rect',    label: 'T3：內建 /code-review high\n+ 1 個 spec / 架構對齊 subagent（附語言 idiom）' },
    NewFn:        { phase: 'phase_review', type: 'impl',    shape: 'rect',    label: '新增函式比對（程式碼 diff）\n列出每個新函式，逐個查有沒有重寫現成的' },
    UIRev:        { phase: 'phase_review', type: 'agent',   shape: 'rect',    label: '畫面審查：派 1 個 UI 審查 subagent\n只看截圖與畫面檔 diff' },
    LoadRecv:     { phase: 'phase_review', type: 'skill',   shape: 'rect',    label: '載入 skill：receive-review' },
    AutoFixQ:     { phase: 'phase_review', type: 'default', shape: 'diamond', label: '危險類問題？\n（DB / 認證 / payment / infra）' },
    AutoFix:      { phase: 'phase_review', type: 'impl',    shape: 'rect',    label: '不危險：AI 自動修\n（typo / lint / 格式 / rename）' },
    AskFix:       { phase: 'phase_review', type: 'gate',    shape: 'diamond', label: '危險 / 路線級：AskUserQuestion\n問該不該修 / 怎麼修 / 要不要換路線' },

    // ───────── Phase 6：security-audit + checklist + db-reviewer ─────────
    SecQ:         { phase: 'phase_sec', type: 'default', shape: 'diamond', label: '觸發 security？\nT2 涉認證 / 資料層；T3 程式碼 diff 必跑\n純文件 diff 且無 File-type 硬規則命中 → 跳' },
    LoadSec:      { phase: 'phase_sec', type: 'skill',   shape: 'rect',    label: '載入 skill：security-audit' },
    SecAgent:     { phase: 'phase_sec', type: 'agent',   shape: 'rect',    label: '派 agent：security-auditor\nOWASP Top 10 + STRIDE + PII 檢查' },
    SecCritical:  { phase: 'phase_sec', type: 'gate',    shape: 'diamond', label: '§Critical-finding 流程（4 選項）\n採用建議 fix / 改 fix / 標 known issue 進 PR\n/ 退回 execute-plan 重做\n多個 Critical 一個一個問，不批次' },
    LoadChk:      { phase: 'phase_sec', type: 'skill',   shape: 'rect',    label: '載入 skill：security-checklist\n（T3 程式碼 diff 必跑；純文件 diff 同 SecQ 跳）' },
    DBQ:          { phase: 'phase_sec', type: 'default', shape: 'diamond', label: 'T3 涉 DB schema / migration？' },
    DBAgent:      { phase: 'phase_sec', type: 'agent',   shape: 'rect',    label: '派 agent：db-reviewer\nschema / index / migration 安全' },

    // ───────── Phase 7：finish-branch ─────────
    LoadFin:      { phase: 'phase_finish', type: 'skill', shape: 'rect',    label: '載入 skill：finish-branch' },
    Rebase:       { phase: 'phase_finish', type: 'impl',  shape: 'rect',    label: 'clean check（禁盲目 git add .）\n→ git fetch origin && git rebase origin/main' },
    ConflictGate: { phase: 'phase_finish', type: 'gate',  shape: 'diamond', label: '§Conflict 流程（3 選項）\nAI propose resolution 給 user 選 /\nuser 直接指定 / abort 退回 receive-review' },
    Commit:       { phase: 'phase_finish', type: 'impl',  shape: 'rect',    label: '寫 commit（繁中 type:subject 格式）\n受 §File-type 硬規則把關' },
    LoadSafety:   { phase: 'phase_finish', type: 'skill', shape: 'rect',    label: '載入 skill：safety-guard\n（commit 前掃 PII / 密鑰）' },
    Lesson:       { phase: 'phase_finish', type: 'gate',  shape: 'diamond', label: '§教訓收集（T0 跳過）\n有 fail 或被 user 糾正過才問\n勾選的 → 開 issue 或寫 memory' },
    PushPR:       { phase: 'phase_finish', type: 'impl',  shape: 'rect',    label: 'push --force-with-lease\ngh pr create（繁中 PR body）' },
    MergeGate:    { phase: 'phase_finish', type: 'gate',  shape: 'diamond', label: 'User Gate：授權 auto-merge？\n預設交 user merge' },
    Squash:       { phase: 'phase_finish', type: 'impl',  shape: 'rect',    label: 'squash merge 回 main\nremote feature branch 自動刪' },
    ArchiveDocs:  { phase: 'phase_finish', type: 'impl',  shape: 'rect',    label: 'merge 後歸檔（finish-branch 契約第 7 步）\ndocs/work/<branch-name>/ → docs/archive/<年>/<主題>\n主題不帶 type prefix；規則性文件挑進 docs/reference/' },

    // ───────── Phase 8：pr-explain ─────────
    LoadPrEx:     { phase: 'phase_pr', type: 'skill', shape: 'rect',    label: '載入 skill：pr-explain（T3）' },
    PrExAgent:    { phase: 'phase_pr', type: 'agent', shape: 'rect',    label: '派 agent：pr-explainer\n獨立 context 重讀 diff' },
    DocsReviews:  { phase: 'phase_pr', type: 'impl',  shape: 'rect',    label: '落 docs/work/<branch-name>/pr-review.md\n為何 + 怎做 + 關聯' },
    PostComment:  { phase: 'phase_pr', type: 'impl',  shape: 'rect',    label: '貼到 PR comment' },
    End:          { phase: 'phase_pr', type: 'default', shape: 'stadium', label: '主流程完' },

    // ───────── Phase 9：retro（手動）─────────
    LoadRetro:    { phase: 'phase_retro', type: 'skill',  shape: 'rect', label: '載入 skill：retro\n（user 主動觸發）' },
    RetroPeriod:  { phase: 'phase_retro', type: 'gate',   shape: 'diamond', label: 'AskUserQuestion：期間？\n本週 / 本月 / 自上次 retro' },
    RetroAnalyze: { phase: 'phase_retro', type: 'impl',   shape: 'rect', label: '分析 git log + PR + TaskList\n抽反覆模式' },
    MemUpdate:    { phase: 'phase_retro', type: 'policy', shape: 'rect', label: '§Memory hook（補）\n產 memory proposal → user review' },

  },

  /**
   * Edges：[from, to, label?, kind?]
   * kind：'solid'（預設）/ 'dashed'（hook / 旁線 / optional）
   */
  edges: [
    // prelude
    ['Start',        'LoadDevwork',  '',                           'solid'],
    ['LoadDevwork',  'ClaudeMd',     '讀 rules.md',                'solid'],
    ['ClaudeMd',     'DevWfSkill',   '',                           'solid'],
    ['DevWfSkill',   'HBranch',      '寫入動作前',                  'dashed'],
    ['DevWfSkill',   'HFile',        'commit / 改特定檔',           'dashed'],
    ['DevWfSkill',   'BS',           '進主流程',                    'solid'],

    // headless 旁線（devwork 1b：判定在 dev-workflow 之前）
    ['LoadDevwork',  'HeadlessQ',    '1b',                          'dashed'],
    ['HeadlessQ',    'DevWfSkill',   '否：互動模式',                'solid'],
    ['HeadlessQ',    'LoadHL',       '是',                          'solid'],
    ['LoadHL',       'DevWfSkill',   '進主流程',                    'solid'],
    ['LoadHL',       'HLA',          '決策點命中 A 類',             'dashed'],
    ['LoadHL',       'HLB',          'B 類 / 表外',                 'dashed'],
    ['HLB',          'HLResume',     '下一輪 cron',                 'solid'],
    ['HLResume',     'LoadHL',       '讀到編號 → 接續',             'dashed'],

    // hooks 旁線
    ['HBranch',      'StopBranch',   '命中 protected branch',       'solid'],
    ['HFile',        'StopFile',     '密鑰 / 敏感檔',               'solid'],

    // phase 0
    ['BS',           'P0a',          '',                            'solid'],
    ['P0a',          'MemRead',      'Memory hook',                 'dashed'],
    ['P0a',          'P0b',          '',                            'solid'],
    ['P0b',          'DBKW',         '',                            'solid'],
    ['DBKW',         'LoadDB',       'yes',                         'solid'],
    ['DBKW',         'RouteSketch',  'no',                          'solid'],
    ['LoadDB',       'RouteSketch',  '',                            'solid'],
    ['P0c',          'P0d',          'Track 確認',                  'solid'],
    ['P0d',          'P0Design',     '同一個 AskUserQuestion',      'solid'],
    ['P0d',          'TierUp',       'File-type 命中 → 升 Tier',     'dashed'],
    ['P0Design',     'TierSplit',    'Track / Tier / 設計路徑 一次確認', 'solid'],

    // T0 直送：依 rules.md §Tier 與 finish-branch §特殊情境「Tier T0 直接到此」，
    // T0 跳所有中間 Phase 但仍進 finish-branch（不是跳過它直接 commit）。
    ['TierSplit',    'T0Impl',       'T0（不寫 spec）',              'solid'],
    ['T0Impl',       'LoadFin',      'T0 直接到 finish-branch',      'solid'],

    // T1+ → 建 branch + 落 spec → Track 分流
    ['TierSplit',    'BranchSpec',   'T1 / T2 / T3',                'solid'],
    ['BranchSpec',   'SpecGate',     '',                            'solid'],
    ['SpecGate',     'BranchSpec',   'user 要求改 spec',             'solid'],
    ['SpecGate',     'TrackSplit',   'user 確認',                    'solid'],

    // Bug Track
    ['TrackSplit',   'LoadDebug',    'Bug',                         'solid'],
    ['LoadDebug',    'BugFlow',      '',                            'solid'],
    ['BugFlow',      'IncidentQ',    '',                            'solid'],
    ['IncidentQ',    'LoadIncident', 'yes',                         'solid'],
    ['LoadIncident', 'HypAgent',     '≥3 假設',                     'solid'],
    ['HypAgent',     'LoadVerify',   '',                            'solid'],
    ['IncidentQ',    'LoadVerify',   'no',                          'solid'],

    // Dev Track
    // T1 / T2 依 rules.md §Tier 表跳 Phase 2：T2 的 task 來源是 spec §施工清單；
    // review-plan 只服務 T3（2026-09-04 T2 lane 精簡）。
    ['TrackSplit',   'LoadExec',     'Dev + T1 / T2\n跳 Phase 2（T2 的 task 來源 = spec §施工清單）', 'solid'],
    ['TrackSplit',   'LoadWP',       'Dev + T3',               'solid'],
    ['LoadWP',       'BS',           'scope 過大：停下拆 sub-spec',  'dashed'],
    ['LoadWP',       'WritePlan',    '',                            'solid'],
    ['WritePlan',    'LoadRP',       '',                            'solid'],
    ['LoadRP',       'RPT3',         '',                            'solid'],
    ['RPT3',         'UG1',          '',                            'solid'],
    ['UG1',          'FixPlan',      'reject',                      'solid'],
    ['UG1',          'RouteSketch',  '路線級 finding：重選路線',    'dashed'],
    ['FixPlan',      'WritePlan',    '',                            'solid'],
    ['UG1',          'LoadExec',     'accept',                      'solid'],
    ['LoadExec',     'LoadTDD',      '',                            'solid'],
    ['LoadTDD',      'ParaQ',        '',                            'solid'],
    ['ParaQ',        'LoadDispatch', 'yes',                         'solid'],
    ['LoadDispatch', 'CollabGate',   '',                            'solid'],
    ['CollabGate',   'MidPivotQ',    '選定跑法後派工',               'solid'],
    ['ParaQ',        'MidPivotQ',    'no',                          'solid'],
    ['TDDLoop',      'LoadVerify',   '全 task 完',                   'solid'],

    // execute-plan 的 task 級失敗（§Task fail 處置 + §Blocker）
    ['TDDLoop',      'TaskFail',     'task verify 非綠',             'solid'],
    ['TaskFail',     'TDDLoop',      'retry / adjust+retry / rollback', 'solid'],
    ['TaskFail',     'LoadWP',       '退 write-plan（T3）',      'solid'],
    ['TaskFail',     'BS',           'T2：交棒 brainstorm §補施工清單入口 /\n需求理解就錯：重釐清', 'dashed'],
    ['TaskFail',     'Blocker',      'escalate / verify 反覆失敗 >2 次', 'solid'],

    // verify
    ['LoadVerify',   'VerifyRun',    '',                            'solid'],
    ['VerifyRun',    'LeakQ',        '全綠',                         'solid'],
    ['VerifyRun',    'VerifyFail',   '非綠',                         'solid'],
    ['VerifyFail',   'TDDLoop',      'retry / adjust+retry / rollback\n/ 退回 execute-plan 改實作', 'solid'],
    ['VerifyFail',   'LoadWP',       '退 write-plan（T3）',      'solid'],
    ['VerifyFail',   'BS',           'T2：補施工清單 /\n退回 brainstorm 重判設計',      'dashed'],
    ['UIQ',          'LoadFE',       'T3 + UI',                     'solid'],
    ['LoadFE',       'FEAgent',      '',                            'solid'],
    ['FEAgent',      'LoadReq',      '',                            'solid'],
    ['UIQ',          'LoadReq',      '否',                          'solid'],


    // 設計 lane：Phase 0b′ 判定（純後端在 DesignQ 就結束）
    ['RouteSketch',  'DesignQ',      '選定 / 略過',                 'solid'],
    ['DesignQ',      'P0c',          'no：involved=false，到此為止', 'solid'],
    ['DesignQ',      'LoadDLang',    'yes',                         'solid'],
    ['LoadDLang',    'DesignMap',    '',                            'solid'],
    ['DesignMap',    'P0c',          '六欄位進 hand-off state',      'solid'],

    // 設計 lane：照設計稿（Dev + 大改；小改與豁免走原路）
    ['TrackSplit',   'GetDraft',     'Dev + 大改\n第 3 題選「照設計稿」',      'solid'],
    ['TrackSplit',   'LoadWP',       'Dev + T3 + 大改\n第 3 題選「沿用既有設計語言」\nuser 原話記入 spec.md', 'solid'],
    ['GetDraft',     'DemoIgnore',   '稿是檔案時',                   'dashed'],
    ['GetDraft',     'LoadWP',       'T3：write-plan 2.5 依稿拆 task',  'solid'],
    ['GetDraft',     'LoadExec',     'T2：依稿回寫施工清單、再確認 → execute-plan', 'solid'],

    // 設計 lane：execute-plan 中途轉進
    ['MidPivotQ',    'MidPivot',     '有前端檔不在清單',              'solid'],
    ['MidPivot',     'GetDraft',     '停下來等稿',                   'solid'],
    ['MidPivot',     'TDDLoop',      '縮回小改 / 撤掉 / 記技術債\n接回第 3 步，不重跑紅綠', 'solid'],

    // 設計 lane：verify-done 漏網複查
    ['LeakQ',        'LeakRecheck',  'yes',                         'solid'],
    ['LeakRecheck',  'UIQ',          '',                            'solid'],
    ['MidPivotQ',    'AlignQ',       '全在清單內',                   'solid'],
    ['AlignQ',       'AlignChk',     'yes',                         'solid'],
    ['AlignChk',     'TDDLoop',      '',                            'solid'],
    ['AlignQ',       'TDDLoop',      'no（純後端 task）',            'solid'],
    ['LeakQ',        'UIQ',          'no',                          'solid'],

    // review
    ['LoadReq',      'ReviewQ',      '',                            'solid'],
    ['ReviewQ',      'RevT1',        'T1',                          'solid'],
    ['ReviewQ',      'RevT2',        'T2',                          'solid'],
    ['ReviewQ',      'RevT3',        'T3',                          'solid'],
    ['ReviewQ',      'NewFn',        'T1+ 且有程式碼',              'solid'],
    ['ReviewQ',      'UIRev',        'T2 / T3 且動到畫面檔',        'solid'],
    ['NewFn',        'LoadRecv',     '',                            'solid'],
    ['UIRev',        'LoadRecv',     '',                            'solid'],
    ['RevT2',        'LoadRecv',     '',                            'solid'],
    ['RevT3',        'LoadRecv',     '',                            'solid'],
    ['RevT1',        'LoadRecv',     '',                            'solid'],
    ['LoadRecv',     'AutoFixQ',     '',                            'solid'],
    ['LoadRecv',     'SecQ',         'review 全綠 0 finding：短路',   'solid'],
    ['AutoFixQ',     'AutoFix',      '不危險',                      'solid'],
    ['AutoFixQ',     'AskFix',       '危險 / 路線級 / 多 reviewer 衝突 /\nreviewer 給的 fix 本身有問題', 'solid'],
    ['AutoFix',      'SecQ',         '',                            'solid'],
    ['AskFix',       'SecQ',         '採用 / 改用 user 方式 / 列 TODO', 'solid'],
    ['AskFix',       'LoadExec',     '退回 execute-plan 重做\n（含 triggered_rollback）', 'solid'],

    ['AskFix',       'RouteSketch',  '路線級：退回重選路線',        'dashed'],

    // security
    ['SecQ',         'LoadSec',      '觸發',                        'solid'],
    ['SecQ',         'LoadFin',      '否（T1 / T2 未涉）',          'solid'],
    ['LoadSec',      'SecAgent',     '',                            'solid'],
    ['SecAgent',     'SecCritical',  '有 Critical finding',          'solid'],
    ['SecCritical',  'LoadExec',     '退回 execute-plan 重做',       'solid'],
    ['SecCritical',  'LoadFin',      '採用 fix / 標 known issue',    'solid'],
    ['SecAgent',     'LoadChk',      'T3',                          'solid'],
    ['SecAgent',     'LoadFin',      'T2 通過',                     'solid'],
    ['LoadChk',      'DBQ',          '',                            'solid'],
    ['DBQ',          'DBAgent',      'T3 + DB',                     'solid'],
    ['DBAgent',      'LoadFin',      '',                            'solid'],
    ['DBQ',          'LoadFin',      '否',                          'solid'],

    // finish
    ['LoadFin',      'Rebase',       '',                            'solid'],
    ['Rebase',       'ConflictGate', 'rebase 遇 conflict',           'solid'],
    ['ConflictGate', 'Rebase',       'propose resolution → continue', 'solid'],
    ['ConflictGate', 'LoadRecv',     'abort：退回 receive-review 重評', 'dashed'],
    ['Rebase',       'Commit',       'clean',                       'solid'],
    ['Commit',       'LoadSafety',   'commit 前掃描',               'dashed'],
    ['Commit',       'Lesson',       '',                            'solid'],
    ['Lesson',       'PushPR',       '',                            'solid'],
    // pr-explain 接在「PR 開好」之後，不是接在 merge 之後：finish-branch 使用契約
    // 第 6 步是「印 PR URL + 交棒 pr-explain」，且明訂 merge 由 user 觸發、預設不自動
    // merge。掛在 Squash 後面會讓「交 user 自行 merge」這條預設路徑跳過整個 Phase 8。
    ['PushPR',       'LoadPrEx',     'T3：PR 開好即交棒',               'solid'],
    ['PushPR',       'MergeGate',    'T0-T2：PR 開好即停，等 user merge', 'solid'],

    // pr-explain
    ['LoadPrEx',     'PrExAgent',    '',                            'solid'],
    ['PrExAgent',    'DocsReviews',  '',                            'solid'],
    ['DocsReviews',  'PostComment',  '',                            'solid'],
    ['PostComment',  'MergeGate',    '',                            'solid'],
    ['MergeGate',    'Squash',       'user 授權',                   'solid'],
    ['MergeGate',    'End',          '交 user 自行 merge',          'solid'],
    ['Squash',       'ArchiveDocs',  '',                            'solid'],
    ['ArchiveDocs',  'End',          '',                            'solid'],

    // retro（手動，不接 End）
    ['LoadRetro',    'RetroPeriod',  '',                            'solid'],
    ['RetroPeriod',  'RetroAnalyze', '',                            'solid'],
    ['RetroAnalyze', 'MemUpdate',    '',                            'solid'],
  ],

  /**
   * Ambient（圖外）規則 / skill：環境性、非流程步驟。
   * 之前畫在主圖卻無 edge 連接，造成「孤島 node」。
   * 改放 sidebar 區塊，明示這些不在主線、但全程適用 / 按需載入。
   *
   * 結構：每組 { id, title, desc, kind, items[] }
   * - kind='policy' → items 不可點（rules.md 章節，無獨立 doc）
   * - kind='skill'  → items 有 docKey，可點開 doc drawer（對應 NODE_DOCS / REFERENCE_DOCS）
   */
  ambient: [
    {
      id: 'policy',
      title: 'rules.md 強制守則（/devwork 載入）',
      desc: '優先於任何 skill；環境規則，全程適用、非流程步驟',
      kind: 'policy',
      items: [
        { name: '§事實核實',      desc: '最高指導原則：儲存實資料 + codebase 使用點雙 source' },
        { name: '§Task 追蹤',     desc: 'TaskCreate / TaskUpdate' },
        { name: '§決策點選單',   desc: 'AskUserQuestion；禁文字 token NLP 當 gate' },
        { name: '§Branch safety', desc: 'PreToolUse hook 擋 protected branch' },
        { name: '§File-type 硬規則', desc: '密鑰 / migration / lockfile / CI / infra' },
        { name: '§PII 安全底線',  desc: 'email / phone / 身分證 / 信用卡' },
        { name: '§DB 操作',       desc: '自裝 DB MCP 唯讀查 / 寫入交 user 跑' },
        { name: '§設計語言對齊',  desc: '動畫面檔前先讀該區既有設計語言、抄 exact values；新視覺由 user 決定' },
        { name: '§Docs 落檔',     desc: 'docs/work/<branch-name>/；按壽命分不按類型分' },
      ],
    },
    {
      id: 'devflow',
      title: '開發流程政策',
      desc: 'rules.md「開發流程」與「程式碼規範」章節；決定流程怎麼跑，本身不是流程步驟',
      kind: 'policy',
      items: [
        { name: '§Tier 機制',     desc: 'T0-T3 決定 brainstorm / plan / TDD / review / security / pr-explain 深度' },
        { name: '§協作模式判定',  desc: 'Agent Teams gate：三判準全中才提議；唯讀 fan-out 一律 subagent' },
        { name: '§Trace 標籤',    desc: '每輪結尾 Phase / Tier / Track / Skill' },
        { name: '§Auto-fix',      desc: '不危險自動修 / 危險問 user' },
        { name: '§Fail handling', desc: '不靜默重試 → AskUserQuestion 5 選；同前提連敗兩次先驗前提' },
        { name: '§Settings.json', desc: 'permissions.allow 僅限唯讀 / 查詢類' },
        { name: '重用優先',       desc: '寫新 function 前先找現成的；規劃時列、review 時逐個比對' },
      ],
    },
    {
      id: 'crosscut',
      title: '跨流程 skill（按需載入）',
      desc: 'user 顯式觸發或特定情境載入；不在主線、無固定銜接點',
      kind: 'skill',
      items: [
        { name: 'lock-files',       docKey: 'LoadLock',  desc: 'user 顯式鎖檔禁改' },
        { name: 'cmd-guard',        docKey: 'LoadCmdG',  desc: 'rm -rf / drop / force push 前防呆' },
        { name: 'context-snapshot', docKey: 'LoadCtxS',  desc: '中斷 / 跨 session 暫停存進度' },
        { name: 'context-resume',   docKey: 'LoadCtxR',  desc: '接續上次進度' },
        { name: 'headless-mode',    docKey: 'LoadHL',    desc: '無人環境：決策點採推薦或留言問人' },
        { name: 'session-team',     docKey: 'LoadST',    desc: '拆多個獨立 PR：Windows Terminal 分頁起 worker session 分工' },
        { name: 'write-skill',      docKey: 'LoadWS',    desc: 'meta：新增 / 改 skill' },
      ],
    },
  ],

  /**
   * Node type legend（給左側 legend 渲染用，依宣告順序顯示）
   */
  legend: [
    { type: 'default', label: '一般流程' },
    { type: 'skill',   label: 'skill 載入' },
    { type: 'agent',   label: 'subagent 派遣' },
    { type: 'gate',    label: 'USER GATE / 決策' },
    { type: 'impl',    label: 'AI 實作 / 操作' },
    { type: 'policy',  label: 'rules.md 強制守則' },
    { type: 'hook',    label: 'PreToolUse hook' },
    { type: 'stop',    label: 'STOP / abort' },
  ],
};

// 向下相容 app.js 的 FLOW_DATA_VERSIONS 機制
window.FLOW_DATA = FLOW_DATA;

// ── 上下游 / 邊查詢 helper（供 detail panel 上下游清單用）──
function getUpstream(nodeId) {
  return FLOW_DATA.edges.filter(([, to]) => to === nodeId).map(([from]) => from);
}
function getDownstream(nodeId) {
  return FLOW_DATA.edges.filter(([from]) => from === nodeId).map(([, to]) => to);
}
function getAdjacentEdges(nodeId) {
  return FLOW_DATA.edges
    .map((e, i) => ({ id: `e${i}`, from: e[0], to: e[1], label: e[2], kind: e[3] }))
    .filter(e => e.from === nodeId || e.to === nodeId);
}
window.getUpstream = getUpstream;
window.getDownstream = getDownstream;
window.getAdjacentEdges = getAdjacentEdges;
