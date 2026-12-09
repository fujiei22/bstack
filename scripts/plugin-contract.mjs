/**
 * plugin 結構契約（零依賴，只用 node 內建模組）。
 *
 * 為什麼要有：這個 repo 沒有 test runner。改成 plugin 後「manifest 對不對、觸發詞有沒有清乾淨、
 * 全域路徑字樣有沒有殘留、兩份計數有沒有漂移」只能靠肉眼，這支把它們變成機械判定。
 *   P1 manifest                      P2 hooks.json、腳本存在、state dir 不在 plugin 內
 *   P3a skill 數量與 name==目錄名     P3b devwork 入口存在   P3c 描述無「觸發：」
 *   P4 無 ~/.claude 安裝路徑字樣（白名單行跳過，且白名單行數有上限）
 *   P5 全域 sync 路徑已移除、範本合法   P6 rules.md 單一真相
 *   P7 agents frontmatter 與 README 計數   P8 README / index.html skill 計數 == 磁碟
 *   P9 T2 lane 兩端握手（施工清單標題、code-review 呼叫字面）   P10 verify-done 文字節點豁免判定器
 *   P11 design-language 延遲載入、畫面檔判定腳本 fixture 與清單 / 地圖段標題多處一致   P12 code_review_applicable 等 hand-off 欄位兩端一致
 *   P13 Codex manifest / marketplace / hooks.json 兩組 / 版本三處   P14 skill / agent 無 Claude 專屬字面 + hosts.md 反向白名單
 *   P15 agents → codex/agents/*.toml 產生器 --check + render()   P16 hosts.md 八節 / 表頭 / 錨點、Codex 工具名兩表一致、build-references 內嵌
 *   P17 install-codex.ps1 -WhatIf 冒煙（假 CODEX_HOME、不寫檔）
 *   P18 T2 security-audit 七項面向（既有，索引補記）   P19 headless-mode 接線 + 回覆 parser fixture
 *   P24 設計規則文件：對齊清單項數多處一致、細則檔存在、借用來源與 THIRD_PARTY_NOTICES、畫面證據欄三端一致
 *   P25 瀏覽器檢查（只守結構）：page-audit 檢查項 id 清單四處一致、注入腳本形狀、功能清單比對 fixture 與小案例、base 檔名三處一致、page-audit 既有問題基準（比對案例、位置、禁止自改、hand-off）
 *   P26 寫死值掃描（只守結構）：掃描器 selftest、三處接線與 hardcoded_values hand-off（含 unreadable_screen / no_token_source / record_only）、§照設計稿施工 錨點
 *   P27 重用優先（只守結構）：新增函式清單 selftest、spec「既有可用」段與 request-review「新增函式比對」節兩端接線
 *   P20 多資料庫結構   P21 方案草圖結構   P22 路線級退回結構（皆 2026-11-09 瘦身為只守結構）   P23 docs 站樣板包 <template>
 *
 * **只守結構**（2026-11-09 user 定）：壞了會機械性出錯、可確定性判斷的才放進來——manifest / 版本 / 檔案存在 / 名稱與計數一致、
 * 產生器 --check、判定器 fixture、執行腳本驗輸出、表格固定欄位值、hand-off 欄位名與 enum、frontmatter 白 / 黑名單、跨檔 id 或 § 標題錨點存在、
 * 多處清單逐值相等、介面名（環境變數 / 標記字串 / 腳本檔名 / 入口指令名）兩端一致、hand-off 路由（下一 phase 指向的 skill）、
 * 要原樣貼進 prompt 的模板固定句、安全不變式（禁止 AI 做危險動作的清單：禁用的 DB CLI、算寫的語句、merge 永不自動、不帶 --fix；
 * 用逐值清單比對，不只守標題）。測法：「改名或刪掉它，有沒有另一個檔的機械步驟會讀不到或對不上？」有 → 結構，留；
 * 只是 AI 讀到的意思變了 → 語意，不放（同字在別處會假綠、改寫措辭會誤報），交給審查：程式碼 diff 由 code-review 看；純文件（skill / 規則文本）依 request-review §副檔名分流 不跑 code-review，只靠 T2 主 agent 自檢、T3 對齊 subagent 與 review-plan——沒有機械語意檢查，是 user 2026-11-09 接受的取捨。
 * code 內段落順序是 P1 P2 P3 P7 P4 P5 P6 P8 P9 P10 P11 P12 P18 P13-P17 P19 P20 P21 P22 P23 P24 P25 P26 P27：P7 先算是因為 P4 要用 agentFiles 掃描；
 *
 * 跑法（**必須用 Bash，不要用 PowerShell**——$? 在 PowerShell 是布林、grep 不存在；
 * 在 pwsh 看 exit code 用 $LASTEXITCODE）：
 *   node scripts/plugin-contract.mjs
 *   node scripts/plugin-contract.mjs --selftest   # 驗 fail 路徑與 frontmatter 解析
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const SELFTEST = process.argv.includes('--selftest');
let failed = 0;

/** 一條契約：pass 印 PASS，否則印 FAIL + 期望/實際/後果 並累計。 */
function check(id, ok, detail) {
  if (ok) { console.log(`PASS  ${id}`); return; }
  failed++;
  console.log(`FAIL  ${id}\n      ${detail}`);
}
const rd = (p) => readFileSync(join(REPO, p), 'utf8');
const exists = (p) => existsSync(join(REPO, p));
const parseJson = (p) => { try { return JSON.parse(rd(p)); } catch (e) { return { __err: e.message }; } };

/** frontmatter（--- 到 --- 之間）；沒有就回空字串。開頭的 UTF-8 BOM 先剝掉，否則 ^--- 對不上。 */
function frontmatter(text) {
  const m = text.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return m ? m[1] : '';
}
/**
 * description 值。支援 YAML block scalar 四種指示符 `|` `|-` `>` `>-`，區塊 = 指示符之後
 * 所有「有縮排的行或空行」直到第一個無縮排的非空行；再退單行值。
 *
 * 兩個刻意的地方：
 * - 只吃 [ \t]，**不能用 \s**——\s 會吃掉換行連同下一行縮排，捕獲群組變空、退到單行分支抓到 "|"，
 *   斷言就恆綠（第一版實跑抓到過）。
 * - fail-closed：單行分支若抓到的只是指示符本身（`|` `>` `|-`…），回空字串。空描述會讓
 *   P3b 之類的斷言紅，而不是讓 P3c 因為「描述裡沒有觸發：」而假綠。
 */
function description(fm) {
  const multi = fm.match(/^description:[ \t]*[|>]-?[ \t]*\r?\n((?:(?:[ \t]+.*|[ \t]*)(?:\r?\n|$))*)/m);
  if (multi && multi[1].trim()) return multi[1];
  const single = fm.match(/^description:[ \t]*(.+)$/m);
  if (!single) return '';
  return /^[|>]-?$/.test(single[1].trim()) ? '' : single[1];
}

// selftest 先驗解析器本身，解析器壞掉時後面的 P3c / P7 都是假綠
if (SELFTEST) {
  const before = failed;
  const fake = 'name: x\ndescription: |\n  第一行。觸發：寫 / 改\n  第二行\ntools: []';
  const d = description(fake);
  check('S1 多行 description 抓得到內容、不吃到下一個 key', d.includes('觸發：') && d.includes('第二行') && !d.includes('tools'), `實際抓到 ${JSON.stringify(d)}`);
  check('S2 單行 description', description('description: 單行值') === '單行值', '單行分支壞了');
  const blank = 'description: |\n  第一段\n\n  空行之後才寫觸發：寫\nname: y';
  check('S4 區塊內空行不截斷', description(blank).includes('觸發：') && !description(blank).includes('name: y'), `實際抓到 ${JSON.stringify(description(blank))}`);
  check('S5 `>-` 折疊寫法抓得到內容', description('description: >-\n  折疊 觸發：改\n').includes('觸發：'), `實際抓到 ${JSON.stringify(description('description: >-\n  折疊 觸發：改\n'))}`);
  check('S6 只有指示符沒有內容 → 空字串（fail-closed）', description('description: |\nname: z') === '', `實際抓到 ${JSON.stringify(description('description: |\nname: z'))}`);
  check('S3 check() 累計失敗（本條必紅）', false, '刻意失敗');
  const ok = failed === before + 1;
  console.log(ok ? '\nSELFTEST PASS' : '\nSELFTEST FAIL');
  process.exitCode = ok ? 0 : 1;
} else {

// ── P1 manifest ─────────────────────────────────────────────────────────────
const plugin = parseJson('.claude-plugin/plugin.json');
const market = parseJson('.claude-plugin/marketplace.json');
check('P1a plugin.json 合法且 name=bstack',
  !plugin.__err && plugin.name === 'bstack' && typeof plugin.version === 'string' && typeof plugin.description === 'string',
  `期望 name=bstack 且有 version/description，實際 ${plugin.__err || JSON.stringify(plugin)}（後果：Claude Code 不認得這個目錄是 plugin）`);
check('P1b marketplace.json 必填齊且 source 指向 ./',
  !market.__err && market.name === 'bstack' && market.owner && typeof market.owner.name === 'string' &&
    Array.isArray(market.plugins) && market.plugins.length >= 1 &&
    market.plugins[0].name === 'bstack' && market.plugins[0].source === './',
  `期望 name=bstack、owner.name、plugins[0]={name:bstack, source:'./'}，實際 ${market.__err || JSON.stringify(market)}（後果：/plugin install bstack@bstack 找不到）`);
// P1c：bstack 依賴的第三方 mod（2026-10-14，feat/bundle-mods）。dependencies 與 marketplace 第三方條目一一對應——
// 依賴不在本 marketplace 會裝不起來，條目沒人依賴就是死條目。
// 2026-11-10 user 決定第三方 mod 跟著上游正式版、不鎖 commit（原本鎖 sha，每次升版要手改 ref / sha / version）：
// - 不得寫 sha、條目 version：寫了就卡在舊版（條目 version 只在上游 plugin.json 沒寫 version 時才生效，留著只會誤導）
// - ref 必填，且只能寫會移動的 branch（例 prismantis 的 release，上游打 tag 時自動移過去）：
//   不寫 ref 會跟上游 default branch，發版之間未發布的 commit 也會被裝到、版本號卻是舊的；
//   寫 tag（v1.2.3、v1.2.3-rc1、name--v1.2.3）或 40 位 commit hash 等於鎖版
// - 只收 git-subdir / url，url 必須是完整 https：owner/repo 簡寫（含 github 來源）會走 SSH，
//   沒設 GitHub host key 的機器裝不起來（2026-11-10 實測 Host key verification failed）；git-subdir 必須寫 path
const extras = (market.plugins || []).slice(1);
const pinned = extras.every((p) => typeof p.name === 'string' && ['git-subdir', 'url'].includes(p.source?.source)
  && /^https:\/\//.test(p.source.url || '')
  && (p.source.source !== 'git-subdir' || (typeof p.source.path === 'string' && p.source.path.length > 0))
  && typeof p.source.ref === 'string' && p.source.ref.length > 0
  && !/^v?\d/.test(p.source.ref) && !p.source.ref.includes('--') && !/^[0-9a-f]{40}$/.test(p.source.ref)
  && !('sha' in p.source) && !('version' in p));
const deps = Array.isArray(plugin.dependencies) ? plugin.dependencies : [];
const sameSet = deps.length === extras.length && deps.every((d) => typeof d === 'string' && extras.some((p) => p.name === d));
check('P1c marketplace 第三方 plugin 來源跟上游正式版（https、不鎖 sha / tag / version）、與 plugin.json dependencies 一一對應',
  pinned && sameSet,
  `第三方條目 ${JSON.stringify(extras.map((p) => ({ name: p.name, source: p.source, version: p.version })))}、dependencies=${JSON.stringify(plugin.dependencies)}（後果：鎖了 sha / tag / version 就收不到上游新版、簡寫 URL 走 SSH 裝不起來；依賴不在本 marketplace 會讓 /plugin install bstack@bstack 失敗）`);

// ── P2 hooks ────────────────────────────────────────────────────────────────
const hooks = parseJson('hooks/hooks.json');
const hookCmds = [];
// hooks.json 結構：{ hooks: { <event>: [ { matcher, hooks: [ { type, command } ] } ] } }
if (!hooks.__err && hooks.hooks) {
  for (const evt of Object.values(hooks.hooks)) for (const e of evt) for (const h of (e.hooks || [])) hookCmds.push(h.command || '');
}
const badCmd = hookCmds.filter((c) => !c.includes('${CLAUDE_PLUGIN_ROOT}'));
const missingScript = hookCmds.map((c) => (c.match(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^"']+)/) || [])[1]).filter(Boolean).filter((rel) => !exists(rel));
// 2026-09-07 起 hook 是一支 node（hooks/guard.mjs，兩段檢查），取代兩支 pwsh；command 走 shell form + 雙引號（官方範例同寫法）
const notNode = hookCmds.filter((c) => !/^node "/.test(c));
check('P2a hooks.json 合法、≥1 個 command、全用 node + ${CLAUDE_PLUGIN_ROOT}',
  !hooks.__err && hookCmds.length >= 1 && badCmd.length === 0 && notNode.length === 0,
  `期望 ≥1 個 command 全為 node "\${CLAUDE_PLUGIN_ROOT}/…"，實際 ${hooks.__err || `${hookCmds.length} 個、${badCmd.length} 個沒用變數、${notNode.length} 個不是 node`}（後果：hook 路徑寫死本機、或又回到每次編輯 3 秒的 pwsh）`);
check('P2b hooks.json 指到的腳本都存在', missingScript.length === 0,
  `期望 0 個缺，實際缺 [${missingScript.join(', ')}]（後果：每次 Write / Edit 噴 hook 執行失敗）`);
check('P2c guard.mjs 不寫 plugin 目錄內的 state/（含 docstring）、舊 ps1 已刪',
  exists('hooks/guard.mjs') && !/state[\\/]file-guard|\.\.[\\/]state/.test(rd('hooks/guard.mjs')) && !exists('hooks/branch-safety.ps1') && !exists('hooks/file-type-guard.ps1'),
  `guard.mjs 存在=${exists('hooks/guard.mjs')} 舊 ps1 殘留=${exists('hooks/branch-safety.ps1') || exists('hooks/file-type-guard.ps1')}（後果：token 寫進 plugin 快取更新即清空；或兩套 hook 並存）`);

// P2d：guard.mjs 的純判定對 fixture 執行——擋 / 放 / 雙訊息 / token 三態 / 大小寫 / 取不到路徑 / repo 外 shell config，
// 全部照 spec §等價清單（docs/archive 或 docs/work 的 skill-load-and-node-hook/spec.md）。字樣 grep 守不住判定邏輯，所以直接跑。
const G = await import('../hooks/guard.mjs');
const REPO_FIX = process.platform === 'win32' ? 'C:\\repo' : '/repo';
const inRepo = (rel) => REPO_FIX + (process.platform === 'win32' ? '\\' : '/') + rel;
const ctxOf = ({ branch = 'feat/x', token = 'none', stateDir = true, claimed = true } = {}) => ({
  repoDir: REPO_FIX, env: { TMP: 'C:/t', USERNAME: 'u' }, selfPath: 'X:/p/hooks/guard.mjs',
  realpath: (p) => { throw new Error('nope'); },   // fixture 路徑不存在磁碟上；讓 canonical 退到 path.resolve
  getBranch: () => branch,
  cwd: REPO_FIX,   // apply_patch 相對路徑的基準（Codex session cwd）；預設就是 repo root
  peekToken: () => ({ existed: token !== 'none', valid: token === 'valid' }),
  // claimed=false 模擬原子 claim 輸掉（另一個 hook 先 rename 走、或檔案鎖住）
  consumeToken: () => token === 'none' ? { existed: false, valid: false, claimed: false } : { existed: true, valid: token === 'valid' && claimed, claimed },
  ensureStateDir: () => stateDir,
});
// symlink / junction 別名：realpath 注入把 alias（原始路徑）解成 target，模擬「檔名普通、實際指到敏感檔」
const aliasCtx = (alias, target, o = {}) => ({ ...ctxOf(o), realpath: (p) => (p.toLowerCase() === resolve(REPO_FIX, alias).toLowerCase() ? resolve(REPO_FIX, target) : p) });
const W = (file_path, tool_name = 'Write') => ({ tool_name, tool_input: { file_path } });
// Codex apply_patch：tool_input.command 是整段 patch 文字、路徑相對 repo root
const AP = (files, op = 'Update File') => ({ tool_name: 'apply_patch', tool_input: { command: ['*** Begin Patch', ...files.map((f) => `*** ${op}: ${f}`), '*** End Patch'].join('\n') } });
// 多 token ctx：tokens = { [tokenPath]: true } 為有效；consumeToken 記錄呼叫（守「擋下就不消耗」與「逐檔 target 各對」）
const ctx2 = (o = {}) => { const c = ctxOf(o); c.consumed = []; c.peekToken = (p) => ({ existed: p in (o.tokens || {}), valid: (o.tokens || {})[p] === true }); c.consumeToken = (p, t) => { c.consumed.push({ p, t }); const claimed = !(o.claimFail || []).includes(p); return { existed: true, valid: claimed && (o.tokens || {})[p] === true, claimed }; }; return c; };
const tokOf = (rel) => G.tokenPathFor(resolve(REPO_FIX, rel).replace(/\\/g, '/').toLowerCase(), ctxOf().env);   // 不寫死 hash
const tags = (r) => ({ b: r.lines.some((l) => l.includes('目前在')), B: r.lines.some((l) => l.includes('BLOCK')), W: r.lines.some((l) => l.includes('WARN')), S: r.lines.some((l) => l.includes('state dir')), C: r.lines.some((l) => l.includes('消耗失敗')) });
const P2D = [
  ['1 protected + repo 內 → 擋', W(inRepo('src/a.ts')), ctxOf({ branch: 'main' }), 2, { b: true }],
  ['2 feature + repo 內 → 放', W(inRepo('src/a.ts')), ctxOf(), 0, {}],
  ['3 repo 外 settings.json（protected）→ 放', W('C:/Users/x/.claude/settings.json'), ctxOf({ branch: 'main' }), 0, {}],
  ['4 repo 外 .gitconfig（protected）→ WARN、無「目前在」', W('C:/Users/x/.gitconfig'), ctxOf({ branch: 'main' }), 2, { b: false, W: true }],
  ['5 protected + .env → 雙訊息', W(inRepo('.env')), ctxOf({ branch: 'main' }), 2, { b: true, B: true }],
  ['6 .env.example → 放', W(inRepo('.env.example')), ctxOf(), 0, {}],
  ['7 .env.local → BLOCK', W(inRepo('.env.local')), ctxOf(), 2, { B: true }],
  ['8 NotebookEdit id_rsa → BLOCK', { tool_name: 'NotebookEdit', tool_input: { notebook_path: inRepo('.ssh/id_rsa') } }, ctxOf(), 2, { B: true }],
  // 2026-09-10 前：裸相對路徑沒有前導斜線、/credentials\./ 對不上 → 放。canonical（path.resolve）那一邊有斜線 → 現在 BLOCK，與 35（apply_patch 相對 credentials.json）一致
  ['9 裸 credentials.json（無前導斜線）→ BLOCK（canonical 那一邊命中）', W('credentials.json'), ctxOf(), 2, { B: true }],
  ['10 migrations/x.sql 無 token → WARN', W(inRepo('db/migrations/x.sql')), ctxOf(), 2, { W: true }],
  ['11 同檔 token valid → 放', W(inRepo('db/migrations/x.sql')), ctxOf({ token: 'valid' }), 0, {}],
  ['12 同檔 token expired → WARN', W(inRepo('db/migrations/x.sql')), ctxOf({ token: 'expired' }), 2, { W: true }],
  ['13 package-lock.json → WARN', W(inRepo('package-lock.json')), ctxOf(), 2, { W: true }],
  ['14 Dockerfile → WARN', W(inRepo('Dockerfile')), ctxOf(), 2, { W: true }],
  ['15 a.ts feature → 放', W(inRepo('a.ts')), ctxOf(), 0, {}],
  ['16 tool_name 小寫 edit → 視同 Edit', W(inRepo('.env'), 'edit'), ctxOf(), 2, { B: true }],
  ['17 branch Main → 擋', W(inRepo('a.ts')), ctxOf({ branch: 'Main' }), 2, { b: true }],
  ['18 branch null（非 git）→ 放', W(inRepo('a.ts')), ctxOf({ branch: null }), 0, {}],
  ['19 detached HEAD → 放', W(inRepo('a.ts')), ctxOf({ branch: 'HEAD' }), 0, {}],
  ['20 空 stdin（payload undefined）protected → 2 只含「目前在」', undefined, ctxOf({ branch: 'main' }), 2, { b: true, B: false, W: false }],
  ['21 Write 無 tool_input protected → 擋', { tool_name: 'Write' }, ctxOf({ branch: 'main' }), 2, { b: true }],
  ['22 Write 無 file_path protected → 擋', { tool_name: 'Write', tool_input: {} }, ctxOf({ branch: 'main' }), 2, { b: true }],
  ['23 未知 tool → 放', { tool_name: 'Bash', tool_input: { command: 'x' } }, ctxOf({ branch: 'main' }), 0, {}],
  ['24 state dir 建不起來 + WARN → 擋、含 state dir', W(inRepo('Dockerfile')), ctxOf({ stateDir: false }), 2, { S: true, W: false }],
  // security-audit 實測繞過：file_path 是數字 → 舊版 path.resolve 拋錯被 catch 成「repo 外」放行；現在當沒帶路徑、branch 照查
  ['25 file_path 是數字（protected）→ 擋', W(123), ctxOf({ branch: 'main' }), 2, { b: true }],
  ['26 file_path 是物件（protected）→ 擋', W({ a: 1 }), ctxOf({ branch: 'main' }), 2, { b: true }],
  ['27 tool_input 是字串（protected）→ 擋（當沒帶路徑）', { tool_name: 'Write', tool_input: 'x' }, ctxOf({ branch: 'main' }), 2, { b: true }],
  ['28 JSON 字面 null（protected）→ 放（舊 .tool_name 取 null → exit 0）', null, ctxOf({ branch: 'main' }), 0, {}],
  ['29 空 stdin（payload undefined、protected）→ 擋', undefined, ctxOf({ branch: 'main' }), 2, { b: true }],
  // 8.3 短檔名：repoDir 給短檔名、file_path 給長檔名，realpath 注入把兩者都解成長檔名 → 仍在 repo 內 → 擋
  ['30 repoDir 8.3 短檔名 vs file_path 長檔名（protected）→ 擋', W('C:\\Users\\tommy_sian\\repo\\a.ts'),
    { ...ctxOf({ branch: 'main' }), repoDir: 'C:\\Users\\TOMMY_~1\\repo', realpath: (p) => p.replace(/TOMMY_~1/i, 'tommy_sian') }, 2, { b: true }],
  // 31-44：Codex apply_patch（相對路徑以 repoDir 解析、多檔、兩趟）。review CC1：相對路徑不能 fail-open
  ['31 apply_patch 相對 src/a.ts protected → 擋', AP(['src/a.ts', 'src/b.ts']), ctxOf({ branch: 'main' }), 2, { b: true }],
  ['32 apply_patch 相對 Dockerfile → WARN', AP(['Dockerfile']), ctxOf(), 2, { W: true }],
  ['33 apply_patch 相對 package-lock.json → WARN', AP(['package-lock.json']), ctxOf(), 2, { W: true }],
  ['34 apply_patch 相對 .github/workflows/ci.yml → WARN', AP(['.github/workflows/ci.yml']), ctxOf(), 2, { W: true }],
  ['35 apply_patch 相對 credentials.json → BLOCK（Write 裸 credentials.json 同樣 BLOCK，fixture 9）', AP(['credentials.json'], 'Add File'), ctxOf(), 2, { B: true }],
  ['36 apply_patch Move to id_rsa → BLOCK', { tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Update File: a.txt\n*** Move to: .ssh/id_rsa\n*** End Patch' } }, ctxOf(), 2, { B: true }],
  ['37 apply_patch 無 command → 當沒帶路徑（protected 擋）', { tool_name: 'apply_patch', tool_input: {} }, ctxOf({ branch: 'main' }), 2, { b: true }],
  ['38 apply_patch Delete .env.example → 放', AP(['.env.example'], 'Delete File'), ctxOf(), 0, {}],
  ['39 截斷 patch（無 End Patch）仍取到路徑 → .env BLOCK', { tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Add File: .env\n+X=1' } }, ctxOf(), 2, { B: true }],
  ['40 CRLF patch → Dockerfile WARN', { tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\r\n*** Update File: Dockerfile\r\n*** End Patch\r\n' } }, ctxOf(), 2, { W: true }],
  ['41 BLOCK + WARN 混合 → exit 2 雙訊息', AP(['.env', 'Dockerfile']), ctx2({ tokens: {} }), 2, { B: true, W: true }],
  ['42 兩 WARN 只一個有效 token → exit 2', AP(['Dockerfile', 'docker-compose.yml']), ctx2({ tokens: { [tokOf('Dockerfile')]: true } }), 2, { W: true }],
  ['43 兩 WARN 兩 token 都有效 → 放行', AP(['Dockerfile', 'docker-compose.yml']), ctx2({ tokens: { [tokOf('Dockerfile')]: true, [tokOf('docker-compose.yml')]: true } }), 0, {}],
  ['44 同路徑重複（Update + Move to 同檔）→ 只判一次', { tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Update File: Dockerfile\n*** Move to: Dockerfile\n*** End Patch' } }, ctx2({ tokens: { [tokOf('Dockerfile')]: true } }), 0, {}],
  // 45-46：相對路徑以 session cwd 解析（review C：用 toplevel 會讓子目錄 session 的 file-type 規則 fail-open）；../ 跳出去仍查 branch（fail-closed）
  ['45 cwd=repo/.github、patch workflows/ci.yml → 解析成 .github/workflows/ci.yml → WARN', AP(['workflows/ci.yml']), { ...ctxOf(), cwd: resolve(REPO_FIX, '.github') }, 2, { W: true }],
  ['46 cwd=repo/sub、patch ../x.txt（protected）→ 仍查 branch、擋', AP(['../x.txt']), { ...ctxOf({ branch: 'main' }), cwd: resolve(REPO_FIX, 'sub') }, 2, { b: true }],
  // 47-50：2026-09-10 Codex 外部 review 第 3、4 項——原子 claim 輸掉不放行；別名（symlink）走 canonical 也分類
  ['47 token valid 但 claim 失敗 → 擋、含「消耗失敗」、不含 WARN', W(inRepo('db/migrations/x.sql')), ctxOf({ token: 'valid', claimed: false }), 2, { C: true, W: false }],
  ['48 config.txt 是 .env 的 symlink → BLOCK', W(inRepo('config.txt')), aliasCtx('config.txt', '.env'), 2, { B: true }],
  ['49 .env.example 是 .env 的 symlink → BLOCK（EXEMPT 只豁免原始那一邊）', W(inRepo('.env.example')), aliasCtx('.env.example', '.env'), 2, { B: true }],
  ['50 notes.txt 是 Dockerfile 的 symlink → WARN、token 綁原始路徑', W(inRepo('notes.txt')), aliasCtx('notes.txt', 'Dockerfile'), 2, { W: true }],
];
// 31 / 41-44 的副作用斷言（P2D 表只看 exit + 訊息 tag）：每案用自己新建的 ctx，不共用、不受執行順序影響
const apSE = (payload, o) => { const c = ctx2(o); return { r: G.decide(payload, c), c }; };
const ap31 = G.decide(AP(['src/a.ts', 'src/b.ts']), ctxOf({ branch: 'main' })).lines.filter((l) => l.includes('目前在')).length === 1;   // branch 訊息只印一次
const ap41 = apSE(AP(['.env', 'Dockerfile']), { tokens: {} }).c.consumed.length === 0;                                                   // 擋下不消耗
const ap42 = apSE(AP(['Dockerfile', 'docker-compose.yml']), { tokens: { [tokOf('Dockerfile')]: true } });
const ap42ok = ap42.c.consumed.length === 0 && ap42.r.lines.filter((l) => l.includes('--token')).length === 1 && ap42.r.lines.filter((l) => l.includes('處置（依序執行）')).length === 1;   // 只列無效那個檔；共用步驟一次
const ap43 = apSE(AP(['Dockerfile', 'docker-compose.yml']), { tokens: { [tokOf('Dockerfile')]: true, [tokOf('docker-compose.yml')]: true } }).c;
const ap43ok = ap43.consumed.length === 2 && ap43.consumed.every((c) => /dockerfile|docker-compose\.yml/i.test(c.t)) && new Set(ap43.consumed.map((c) => c.p)).size === 2;   // 全過才逐檔消耗、target 各對
const ap44 = apSE({ tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Update File: Dockerfile\n*** Move to: Dockerfile\n*** End Patch' } }, { tokens: { [tokOf('Dockerfile')]: true } }).c.consumed.length === 1;   // 去重後只消耗一次
const ap47 = apSE(AP(['Dockerfile']), { tokens: { [tokOf('Dockerfile')]: false } });   // 過期 token（existed 但 !valid）：第一趟就消耗掉（刪 + log），仍 WARN
const ap47ok = ap47.r.exit === 2 && ap47.c.consumed.length === 1 && ap47.r.lines.some((l) => l.includes('WARN'));
// 50 的 token 身分：--token 指令印的是原始路徑（notes.txt）算出來的 hash，不是 Dockerfile 的
const ap50 = G.decide(W(inRepo('notes.txt')), aliasCtx('notes.txt', 'Dockerfile')).lines.some((l) => l.includes(tokOf('notes.txt').replace(/\\/g, '/')));
// 51：兩 WARN 兩 token 都有效、第二個 claim 輸掉 → 擋、兩個都嘗試過（第一個已消耗、不退還）
const ap51 = apSE(AP(['Dockerfile', 'docker-compose.yml']), { tokens: { [tokOf('Dockerfile')]: true, [tokOf('docker-compose.yml')]: true }, claimFail: [tokOf('docker-compose.yml')] });
const ap51ok = ap51.r.exit === 2 && ap51.c.consumed.length === 2 && ap51.r.lines.some((l) => l.includes('消耗失敗') && /docker-compose/.test(l)) && ap51.r.lines.some((l) => l.includes('不退還'));
const apExtra = ap31 && ap41 && ap42ok && ap43ok && ap44 && ap47ok && ap50 && ap51ok;
const p2dBad = P2D.filter(([, payload, ctx, exit, tg]) => { const r = G.decide(payload, ctx); const t = tags(r); return r.exit !== exit || Object.entries(tg).some(([k, v]) => t[k] !== v); }).map(([n]) => n);
// 25 / 26：token 路徑純運算——期望值用舊 ps1 對同一字串算過（2026-09-07：sha256("d:/x/.env") 前 16 hex）
const tp25 = G.tokenPathFor('d:/x/.env', { TMP: 'C:/t', USERNAME: 'u' }, 'win32', () => false).replace(/\\/g, '/');
const tp26 = G.tokenPathFor('d:/x/.env', { TEMP: 'C:/t2', USER: 'v' }, 'win32', () => false).replace(/\\/g, '/');
// scalar JSON / 只有空白的 stdin 在舊 ps1 都是 exit 0（.tool_name 取 null → default；ConvertFrom-Json 拋錯 → catch）
const p2dScalar = G.decide('x', ctxOf({ branch: 'main' })).exit === 0 && G.decide(123, ctxOf({ branch: 'main' })).exit === 0;
const HASH25 = '5cda4cbfd584ef07';
check(`P2d guard.mjs 純判定 ${P2D.length} 案全對（含 apply_patch 多檔兩趟）、scalar JSON 放行、token 路徑照 .NET 順序`,
  p2dBad.length === 0 && apExtra && p2dScalar && tp25 === `C:/t/bstack-file-guard-u/${HASH25}.token` && tp26 === `C:/t2/bstack-file-guard-v/${HASH25}.token`,
  `錯的案=[${p2dBad.join(' | ')}] apply_patch 副作用 31=${ap31} 41=${ap41} 42=${ap42ok} 43=${ap43ok} 44=${ap44} 過期消耗=${ap47ok} 別名 token 身分=${ap50} claim 輸掉=${ap51ok} scalar 放行=${p2dScalar} tp25=${tp25} tp26=${tp26}（後果：該擋沒擋 / 不該擋擋了、Codex 相對路徑 fail-open、一包 patch 裡別的檔失敗把 user 確認過的 token 燒掉、或 token 目錄跟舊版對不上；改處：hooks/guard.mjs decide / targetsOf / applyPatchPaths / tokenPathFor）`);
// P2e：真 spawn，守「CLI 有接上兩段 + 真的跑 git + --token 子命令 + consumeToken 的 IO」——P2d 全部 mock，這些只有這裡守
const { spawnSync, execFileSync: xgit } = await import('node:child_process');   // 在 else 區塊內，不能用 import 宣告
const { tmpdir } = await import('node:os');
const { mkdirSync: mkd, rmSync, writeFileSync: wf, readFileSync: rf } = await import('node:fs');
const p2eDir = join(tmpdir(), `bstack-p2e-${process.pid}`); rmSync(p2eDir, { recursive: true, force: true }); mkd(p2eDir, { recursive: true });
const p2eRepo = join(p2eDir, 'repo'); mkd(p2eRepo);
let gitOk = true;
try { xgit('git', ['init', '-q', '-b', 'main'], { cwd: p2eRepo, stdio: 'ignore' }); wf(join(p2eRepo, 'a'), 'x'); xgit('git', ['add', 'a'], { cwd: p2eRepo, stdio: 'ignore' }); xgit('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'i'], { cwd: p2eRepo, stdio: 'ignore' }); } catch { gitOk = false; }
const p2eEnv = { ...process.env, CLAUDE_PROJECT_DIR: p2eRepo, TMP: p2eDir, TEMP: p2eDir, TMPDIR: p2eDir }; delete p2eEnv.XDG_RUNTIME_DIR;
const spawnHook = (payload, extra = []) => spawnSync(process.execPath, [join(REPO, 'hooks/guard.mjs'), ...extra], { input: payload === undefined ? '' : JSON.stringify(payload), encoding: 'utf8', env: p2eEnv, cwd: p2eRepo });
const e1 = spawnHook({ tool_name: 'Read', tool_input: { file_path: join(p2eRepo, 'a') } });
const e2 = spawnHook({ tool_name: 'Write', tool_input: { file_path: join(p2eDir, 'outside', '.env') } });
const e3 = spawnHook({ tool_name: 'Write', tool_input: { file_path: join(p2eRepo, 'src', 'a.ts') } });   // 真 git：main → 擋
const dockerOut = join(p2eDir, 'outside', 'Dockerfile');
const e4 = spawnHook({ tool_name: 'Write', tool_input: { file_path: dockerOut } });                    // WARN、印 --token 指令
const tokenPath = ((e4.stderr || '').match(/--token "([^"]+)"/) || [])[1];
const e5 = tokenPath ? spawnHook(undefined, ['--token', tokenPath]) : { status: -1 };                  // 子命令建 token
const tokenMade = tokenPath ? exists(tokenPath) || (await import('node:fs')).existsSync(tokenPath) : false;
const e6 = spawnHook({ tool_name: 'Write', tool_input: { file_path: dockerOut } });                    // 有 token → 放行、token 刪、log +1
const tokenGone = tokenPath ? !(await import('node:fs')).existsSync(tokenPath) : false;
// 原子 claim 的殘留：rename 成 .claim-<pid> 後要刪掉，state dir 不能留 claim 檔
const claimResidue = tokenPath ? readdirSync(join(tokenPath, '..')).filter((f) => f.includes('.claim-')) : ['no-token'];
const logOk = tokenPath ? /consumed .*valid=True/.test((() => { try { return rf(join(tokenPath, '..', 'consumed.log'), 'utf8'); } catch { return ''; } })()) : false;
// Codex 路：沒有 CLAUDE_PROJECT_DIR、cwd 在 repo 子目錄、apply_patch 相對路徑 → 靠 git toplevel 算 repoDir，main 仍擋；stderr 自帶兩 host 答案
const p2eSub = join(p2eRepo, 'sub'); mkd(p2eSub, { recursive: true });
const codexEnv = { ...p2eEnv }; delete codexEnv.CLAUDE_PROJECT_DIR;
const AP2 = (files) => ({ tool_name: 'apply_patch', tool_input: { command: ['*** Begin Patch', ...files.map((f) => `*** Update File: ${f}`), '*** End Patch'].join('\n') } });
// apply_patch 沒帶 turn_id 也算 Codex（tool_name 是第二個訊號）→ exit 0 + JSON deny；子目錄 cwd 下 src/a.ts 仍在 repo 內
const denyOf = (r) => { try { return JSON.parse(r.stdout || '').hookSpecificOutput; } catch { return null; } };
const e7 = spawnSync(process.execPath, [join(REPO, 'hooks/guard.mjs')], { input: JSON.stringify(AP2(['src/a.ts'])), encoding: 'utf8', env: codexEnv, cwd: p2eSub });
const e7ok = e7.status === 0 && denyOf(e7)?.permissionDecision === 'deny' && /目前在/.test(e7.stderr || '') && /request_user_input/.test(e7.stderr || '') && /AskUserQuestion/.test(e7.stderr || '');
// 多檔 WARN：兩行 --token、共用步驟只印一次（main 上會同時印 branch 訊息，不影響計數）
const e8 = spawnSync(process.execPath, [join(REPO, 'hooks/guard.mjs')], { input: JSON.stringify(AP2(['Dockerfile', 'docker-compose.yml'])), encoding: 'utf8', env: codexEnv, cwd: p2eRepo });
const e8tok = ((e8.stderr || '').match(/--token "/g) || []).length;
const e8ok = e8.status === 0 && denyOf(e8)?.permissionDecision === 'deny' && e8tok === 2 && ((e8.stderr || '').match(/處置（依序執行）/g) || []).length === 1;
// 相對路徑以 payload.cwd 解析：cwd 給 repo/.github、patch 寫 workflows/ci.yml → 命中 GitHub Actions CI（用 toplevel 解析會 fail-open）
const p2eGh = join(p2eRepo, '.github'); mkd(p2eGh, { recursive: true });
const e10 = spawnSync(process.execPath, [join(REPO, 'hooks/guard.mjs')], { input: JSON.stringify({ ...AP2(['workflows/ci.yml']), cwd: p2eGh }), encoding: 'utf8', env: codexEnv, cwd: p2eRepo });
const e10ok = e10.status === 0 && /GitHub Actions CI/.test(denyOf(e10)?.permissionDecisionReason || '');
// Codex 的 block 契約：payload 帶 turn_id → exit 0 + stdout JSON permissionDecision=deny（2026-09-09 實測 Codex 不認 exit 2）；沒 turn_id（Claude Code）→ e3 / e7 已守 exit 2
const e9 = spawnSync(process.execPath, [join(REPO, 'hooks/guard.mjs')], { input: JSON.stringify({ ...AP2(['src/a.ts']), turn_id: 't1', hook_event_name: 'PreToolUse' }), encoding: 'utf8', env: codexEnv, cwd: p2eRepo });
let e9json = null; try { e9json = JSON.parse(e9.stdout || ''); } catch { /* 不是 JSON */ }
const e9ok = e9.status === 0 && e9json?.hookSpecificOutput?.permissionDecision === 'deny' && /目前在/.test(e9json?.hookSpecificOutput?.permissionDecisionReason || '') && /目前在/.test(e9.stderr || '');
const e9dup = ((e9.stderr || '').match(/若你沒在用 bstack 流程/g) || []).length === 1;   // 停用提示只印一次
rmSync(p2eDir, { recursive: true, force: true });
check('P2e guard.mjs 真 spawn：Read → 0；repo 外 .env → BLOCK；真 git main → 擋；WARN → --token 建檔 → 再跑放行且 token 已刪、consumed.log 有 valid=True；Codex apply_patch（無 CLAUDE_PROJECT_DIR、子目錄 cwd）走 git toplevel 仍擋且回 JSON deny、訊息含兩 host 工具名、多檔 WARN 兩行 --token 共用步驟一次、payload.cwd 解析相對路徑；帶 turn_id → JSON deny、停用提示只印一次',
  gitOk && e1.status === 0 && e2.status === 2 && /BLOCK/.test(e2.stderr || '') && e3.status === 2 && /目前在/.test(e3.stderr || '') &&
    e4.status === 2 && /WARN/.test(e4.stderr || '') && !!tokenPath && e5.status === 0 && tokenMade && e6.status === 0 && tokenGone && claimResidue.length === 0 && logOk && e7ok && e8ok && e9ok && e9dup && e10ok,
  `git=${gitOk} Read=${e1.status} .env=${e2.status} main擋=${e3.status}/${/目前在/.test(e3.stderr || '')} WARN=${e4.status} tokenPath=${!!tokenPath} --token=${e5.status}/${tokenMade} 放行=${e6.status} token刪=${tokenGone} claim殘留=[${claimResidue.join(',')}] log=${logOk} codex-toplevel=${e7.status}/${e7ok} 多檔WARN=${e8.status}/${e8tok}/${e8ok} codex-deny=${e9.status}/${e9ok}/${e9dup} cwd解析=${e10.status}/${e10ok}` +
    `（後果：CLI 沒接上判定、git spawn 寫壞會靜默放行、Codex 上 repoDir 退回 cwd 讓子目錄裡的相對路徑 fail-open、Codex 只看到 exit 2 不看到 JSON deny 就整個不擋（2026-09-09 實測）、或 WARN 指示照抄卻建不出 token；改處：hooks/guard.mjs main() / isCodexPayload / gitToplevel / consumeToken / --token）`);

// ── P3 skills ───────────────────────────────────────────────────────────────
const skillDirs = readdirSync(join(REPO, 'skills'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const nameBad = [], trigBad = [];
for (const name of skillDirs) {
  const p = `skills/${name}/SKILL.md`;
  if (!exists(p)) { nameBad.push(`${name}(無 SKILL.md)`); continue; }
  const fm = frontmatter(rd(p));
  const nm = ((fm.match(/^name:\s*(.+)$/m) || [])[1] || '').trim().replace(/^["']|["']$/g, '');
  if (nm !== name) nameBad.push(`${name}(name=${nm})`);
  const d = description(fm);
  if (!d) nameBad.push(`${name}(描述空)`);
  if (/觸發：/.test(d)) trigBad.push(name);
}
check('P3a ≥28 個 skill、name==目錄名、描述非空（下限而非精確值；精確計數由 P8 守）',
  skillDirs.length >= 28 && nameBad.length === 0, `實際 ${skillDirs.length} 個、問題 [${nameBad.join(', ')}]`);
check('P3b devwork 入口 skill 存在', exists('skills/devwork/SKILL.md'), '缺 skills/devwork/SKILL.md（後果：/devwork 無入口）');
check('P3c 沒有任何 skill 描述含「觸發：」', trigBad.length === 0,
  `實際 ${trigBad.length} 個：${trigBad.slice(0, 8).join(', ')}（後果：自然語言觸發詞還在 = 沒下 /devwork 也會被攔）`);

// ── P7 agents（先算，P4 要用 agentFiles）──────────────────────────────────────
const agentFiles = exists('agents') ? readdirSync(join(REPO, 'agents')).filter((f) => f.endsWith('.md')) : [];
const agentBad = [];
for (const f of agentFiles) {
  const fm = frontmatter(rd(`agents/${f}`));
  if (!/^name:/m.test(fm) || !/^description:/m.test(fm)) agentBad.push(`${f}(缺 name/description)`);
  const d = description(fm);
  if (!d) agentBad.push(`${f}(描述空)`);
  if (/觸發：/.test(d)) agentBad.push(`${f}(描述含「觸發：」)`);
}
// agent 用精確值而非下限：agent 變動頻率低、且 README「## Agents（N）」一起比，漂移當場紅
const readmeAgents = Number((rd('README.md').match(/^## Agents（(\d+)）/m) || [])[1]);
check(`P7 agents frontmatter 齊、描述無「觸發：」、README 計數 == 磁碟 ${agentFiles.length}`,
  agentFiles.length > 0 && agentBad.length === 0 && readmeAgents === agentFiles.length,
  `實際 ${agentFiles.length} 個、README=${readmeAgents}、問題 [${agentBad.join(', ')}]`);

// ── P4 全域安裝路徑字樣 ────────────────────────────────────────────────────────
// 白名單行：只有講「遷移 / 舊副本 / 遮蔽」的行才准提到 ~/.claude 安裝路徑，而且白名單行數有上限，
// 免得白名單本身漂移成漏洞（第一版用「舊版|不寫入|不碰」太寬，review 抓到）。
const FORBID = /(~|\$HOME|\$env:USERPROFILE)[\\/]\.claude[\\/](skills|hooks|agents|settings\.json|CLAUDE\.md|statusline\.sh)/;
const ALLOW_LINE = /-Migrate|setup\.ps1|遮蔽|bstack-bak|plugins\//;
const ALLOW_MAX = 6;
const refDocs = [];
for (const n of skillDirs) {
  const dir = join(REPO, 'skills', n, 'references');
  if (existsSync(dir)) for (const f of readdirSync(dir)) if (f.endsWith('.md')) refDocs.push(`skills/${n}/references/${f}`);
}
const scanTargets = [
  ...skillDirs.map((n) => `skills/${n}/SKILL.md`), ...refDocs, ...agentFiles.map((f) => `agents/${f}`),
  'hooks/guard.mjs', 'CLAUDE.md', 'README.md',
  'skills/devwork/rules.md', 'docs/index.html', 'docs/js/data.js',
].filter(exists);
const hits = [], allowed = [];
for (const p of scanTargets) rd(p).split(/\r?\n/).forEach((line, i) => {
  if (!FORBID.test(line)) return;
  (ALLOW_LINE.test(line) ? allowed : hits).push(`${p}:${i + 1}`);
});
check(`P4 無 ~/.claude/{skills,hooks,agents,settings.json,CLAUDE.md,statusline.sh} 字樣（白名單行 ${allowed.length} ≤ ${ALLOW_MAX}）`,
  hits.length === 0 && allowed.length <= ALLOW_MAX,
  `違規 ${hits.length} 處：${hits.slice(0, 8).join(' / ')}；白名單行 ${allowed.length} 處：${allowed.join(' / ')}（後果：文件教人去全域找檔，位置全錯；白名單超上限代表有人拿遷移措辭掩護新的全域路徑）`);

// ── P5 全域 sync 路徑已移除、範本合法 ────────────────────────────────────────────
const tmpl = exists('templates/project-settings.json') ? parseJson('templates/project-settings.json') : { __err: '不存在' };
const p5 = {
  'settings.json 已刪': !exists('settings.json'),
  'scripts/setup.ps1 已刪': !exists('scripts/setup.ps1'),
  'state/ 已刪': !exists('state'),
  'scripts/extras.ps1 存在': exists('scripts/extras.ps1'),
  'scripts/install.ps1 存在': exists('scripts/install.ps1'),
  'extras/statusline.sh 存在': exists('extras/statusline.sh'),
  'templates/project-settings.json 合法且 allow 含 Read': !tmpl.__err && Array.isArray(tmpl.permissions?.allow) && tmpl.permissions.allow.includes('Read') && tmpl.enabledPlugins?.['bstack@bstack'] === true,
  '範本啟用的 @bstack plugin 都在 marketplace': !tmpl.__err && Object.keys(tmpl.enabledPlugins || {}).filter((k) => k.endsWith('@bstack')).every((k) => (market.plugins || []).some((p) => `${p.name}@bstack` === k)),
};
const p5bad = Object.entries(p5).filter(([, ok]) => !ok).map(([k]) => k);
check('P5 全域 sync 路徑已移除、extras 與範本到位', p5bad.length === 0, `不過 [${p5bad.join(', ')}]`);

// ── P6 rules.md 單一真相 ──────────────────────────────────────────────────────
check('P6 rules.md 存在且 CLAUDE.md 以 @ 引用',
  exists('skills/devwork/rules.md') && /^@skills\/devwork\/rules\.md\s*$/m.test(rd('CLAUDE.md')) && /### §事實核實/.test(rd('skills/devwork/rules.md')),
  `期望 rules.md 有 §事實核實 且 CLAUDE.md 含獨立一行 @skills/devwork/rules.md（後果：兩份守則漂移）`);

// ── P8 計數 ─────────────────────────────────────────────────────────────────
// 2026-09-08 void 改版後 landing 的三處計數換了 markup：hero 從 `<b>N</b><span>skills</span>`
// 變成帶 inline style 的 <b>/<span>，legend 那條整個沒了，改成 inventory 列。錨點跟著換。
const n = skillDirs.length;
const readmeN = Number((rd('README.md').match(/^## Skills（(\d+)）/m) || [])[1]);
const html = exists('docs/index.html') ? rd('docs/index.html') : '';
// hero stat 列：<b …>28</b><span …>skills</span>
const heroN = Number((html.match(/<b[^>]*>(\d+)<\/b><span[^>]*>skills<\/span>/i) || [])[1]);
// inventory 列：…>skills</span>…（中間一段說明）…>28</span>
const invN = Number((html.match(/>skills<\/span>[\s\S]{0,400}?>(\d+)<\/span>/i) || [])[1]);
const metaN = Number((html.match(/content="(\d+) 個 skill/) || [])[1]);
// 最強的一條：landing 的 skill 索引卡是一份手寫清單，數字對了但清單漏一個照樣不會有人發現。
const listed = [...(html.match(/const SKILLS = \[[\s\S]*?\n\];/) || [''])[0].matchAll(/\['([^']+)'/g)].map((m) => m[1]);
const listMissing = skillDirs.filter((s) => !listed.includes(s));
const listExtra = listed.filter((s) => !skillDirs.includes(s));
check(`P8 README / index.html 的 skill 計數與清單 == 磁碟 ${n}`,
  readmeN === n && heroN === n && invN === n && metaN === n &&
    listed.length === n && listMissing.length === 0 && listExtra.length === 0,
  `README=${readmeN} hero=${heroN} inventory=${invN} meta=${metaN} 索引卡=${listed.length}` +
  `${listMissing.length ? ' 缺[' + listMissing.join(',') + ']' : ''}` +
  `${listExtra.length ? ' 多[' + listExtra.join(',') + ']' : ''}` +
  `（後果：公開站報錯數字，或新 skill 上了站但索引卡查不到；` +
  `改處：README.md「## Skills（N）」、index.html 的 hero stat 列 / inventory 列 / meta description / const SKILLS）`);

// ── P9 T2 lane 兩端握手（2026-11-09 瘦身：只留結構）────────────────────────
// 原 P9a / P9d–P9i 是「新舊措辭還在不在」的掃描，改由 code-review 看（見檔頭「只守結構」）。
// 留下的是兩端對同一個字面的握手：brainstorm 寫的標題、execute-plan 精確比對的標題；code-review 呼叫字面與旗標。
const rulesMd = rd('skills/devwork/rules.md');
const tierT2 = (rulesMd.match(/^\| \*\*T2\*\*.*$/m) || [''])[0];
const tierT3 = (rulesMd.match(/^\| \*\*T3\*\*.*$/m) || [''])[0];
const bsMd = rd('skills/brainstorm/SKILL.md'), exMd = rd('skills/execute-plan/SKILL.md');
check('P9b brainstorm 範本有裸標題「## 施工清單」「## 施工紀錄」、spec gate 路由到 execute-plan / write-plan / debug-systematic；execute-plan 精確比對施工清單、寫入施工紀錄、hand-off 允許 plan_path null',
  /^## 施工清單$/m.test(bsMd) && /^## 施工紀錄$/m.test(bsMd) && /恰為\*{0,2} `## 施工清單`/.test(exMd) && /`## 施工紀錄`/.test(exMd) && /plan_path.*null/.test(exMd) &&
    /進 execute-plan（T1 \/ T2）／ write-plan（T3）／ debug-systematic（Bug）/.test(bsMd),   // spec gate 的下一 phase 路由
  `brainstorm 標題=${/^## 施工清單$/m.test(bsMd)} 紀錄=${/^## 施工紀錄$/m.test(bsMd)} execute-plan 精確比對=${/恰為\*{0,2} \`## 施工清單\`/.test(exMd)} null=${/plan_path.*null/.test(exMd)}` +
    `（後果：兩端標題對不上 T2 就讀不到施工清單；改處：brainstorm「§spec 文件結構」、execute-plan「§使用契約」第 1 步）`);
const rrMd = rd('skills/request-review/SKILL.md'), dwMd = rd('skills/dev-workflow/SKILL.md');
// rules.md §Tier 表 review 欄是 lane 的唯一真相：T2 / T3 寫的 code-review 檔位要與 request-review 實際呼叫的 args 一致
const tierCol = (row, i) => (row.split('|').map((c) => c.trim())[i]) || '';   // 欄序：'' Tier 量體 brainstorm plan TDD review security pr-explain
check('P9c request-review：§副檔名分流 錨點、Skill("code-review") medium / high 呼叫字面且與 rules.md §Tier 表 review 欄檔位一致、args 不帶 --fix / --comment；T3 security 欄固定值',
  /§副檔名分流/.test(rrMd) && /Skill\("code-review", args="medium"\)/.test(rrMd) && /Skill\("code-review", args="high"\)/.test(rrMd) &&
    !/args="[^"]*--(fix|comment)/.test(rrMd) && /code-review medium/.test(tierCol(tierT2, 6)) && /code-review high/.test(tierCol(tierT3, 6)) &&
    /audit \+ checklist \+ db-reviewer/.test(tierCol(tierT3, 7)),
  `副檔名分流段=${/§副檔名分流/.test(rrMd)} Skill medium=${/Skill\("code-review", args="medium"\)/.test(rrMd)} high=${/Skill\("code-review", args="high"\)/.test(rrMd)} ` +
    `args 帶 --fix/--comment=${/args="[^"]*--(fix|comment)/.test(rrMd)} Tier 表 T2 review=「${tierCol(tierT2, 6).slice(0, 40)}」 T3 review=「${tierCol(tierT3, 6).slice(0, 40)}」 T3 security=「${tierCol(tierT3, 7).slice(0, 40)}」` +
    `（後果：帶 --fix 會直接改檔、繞過 receive-review；改處：request-review「§使用契約」「§副檔名分流」）`);
const fbMd = rd('skills/finish-branch/SKILL.md');
// hand-off 路由：下一 phase 指向的 skill 要存在，路由句改掉流程就斷在這
check('P9d hand-off 路由：finish-branch T3 → pr-explain；指向的 skill 存在',
  /下一 phase\*\*：T3 → `pr-explain`/.test(fbMd) && exists('skills/pr-explain/SKILL.md'),
  `finish-branch→pr-explain=${/下一 phase\*\*：T3 → `pr-explain`/.test(fbMd)}（後果：T3 開完 PR 不交 pr-explain；改處：finish-branch「§hand-off state」下一 phase）`);

// ── P10 verify-done 文字節點豁免（2026-09-04）────────────────────────────────
// T3 前端改動只動文字節點 / data-* 時不派 frontend-e2e-runner，改主 agent smoke；判定器是 scripts/text-only-diff.mjs。
// P10a 直接 import 判定器對 fixture 執行（code-review 抓到第一版行級比對被四種改法繞過，字樣 grep 守不住判定邏輯）；
// P10b 守 hand-off `e2e` enum 兩端（verify-done 產、finish-branch PR 模板讀）與判定器 / smoke 伺服器的檔名引用。
const { skeleton: tdSkeleton, judgeFiles: tdJudge, blockers: tdBlockers, porcelainPath: tdPorcelain } = await import('./text-only-diff.mjs');
// diff 檔名允許清單（fail-closed）：只有 HTML + .md / .txt 能豁免；樣板、樣式、程式、圖、沒看過的類型一律擋
const blockFx = [
  [['docs/x.html', 'README.md'], 0],
  [['resources/views/a.blade.php', 'docs/x.html'], 1],
  [['src/views/about.pug', 'docs/x.html'], 1],
  [['app/Http/Controllers/WidgetController.php', 'docs/x.html'], 1],
  [['docs/x.html', 'img/logo.svg', 'src/a.css'], 2],
  [['docs/x.html', 'page.mdx'], 1],
];
const blockBad = blockFx.filter(([paths, n]) => tdBlockers(paths).length !== n).map(([paths]) => paths.join('+'));
const porcelainOk = tdPorcelain(' M resources/views/a.blade.php') === 'resources/views/a.blade.php' &&
  tdPorcelain('R  old.html -> new.blade.php') === 'new.blade.php' && tdPorcelain('?? "docs/\\344.html"') === 'docs/\\344.html';
const H = (attrs = '') => `<!doctype html><html><head><script>var k="t";</script><style>.a{color:red}</style></head><body>\n<p class="x"${attrs}>hello</p>\n<p class="y" data-n="1">two</p>\n</body></html>`;
const fx = [
  ['文字節點改動 → 豁免', H().replace('hello', 'world'), true],
  ['data-* 值改動 → 豁免', H().replace('data-n="1"', 'data-n="9"'), true],
  ['多行文字重排（純文字行）→ 豁免', H().replace('hello', 'hel\nlo'), true],
  ['class 值改動 → NOT', H().replace('class="x"', 'class="z"'), false],
  ['新增 data-* 屬性 → NOT', H(' data-hidden="true"'), false],
  ['標籤順序對調 → NOT', H().replace('<p class="x">hello</p>\n<p class="y" data-n="1">two</p>', '<p class="y" data-n="1">two</p>\n<p class="x">hello</p>'), false],
  ['inline script 內容改動 → NOT', H().replace('var k="t"', 'var k="u"'), false],
  ['inline style 內容改動 → NOT', H().replace('color:red', 'color:blue'), false],
  ['多行標籤的屬性行改動 → NOT', H().replace('<p class="x">', '<p\n  class="w"\n  >'), false],
];
const fxBad = fx.filter(([, after, expect]) => tdJudge([{ path: 'a.html', before: H(), after }]).ok !== expect).map(([n]) => n);
const emptyOk = !tdJudge([]).ok, newFileOk = !tdJudge([{ path: 'b.html', before: null, after: H() }]).ok;
check('P10a text-only-diff.mjs 判定器對 9 個 fixture 全對、空集合與新增檔 fail-closed、diff 檔名允許清單 6 組 fixture 全對（樣板 / 樣式 / 程式 / 圖 / 沒看過的類型都擋）、porcelain 路徑解析對',
  fxBad.length === 0 && emptyOk && newFileOk && typeof tdSkeleton === 'function' && blockBad.length === 0 && porcelainOk,
  `錯的 fixture=[${fxBad.join(' | ')}] 允許清單判錯=[${blockBad.join(' | ')}] porcelain 解析=${porcelainOk} 空集合 fail-closed=${emptyOk} 新增檔 fail-closed=${newFileOk}（後果：豁免判錯 → T3 少跑整套 e2e；改處：scripts/text-only-diff.mjs skeleton / judgeFiles）`);
const vdMd = rd('skills/verify-done/SKILL.md');
const vdE2e = (vdMd.match(/^## §UI \/ browser e2e[\s\S]*?(?=^## )/m) || [''])[0];
const vdState = (vdMd.match(/## §hand-off state[\s\S]*?```[\s\S]*?```/) || [''])[0];
// 2026-12-08 瘦身：豁免與 smoke 細則搬到 references/ui-e2e.md，§UI / browser e2e 只留觸發與指向——本節要指得到細則檔、細則檔要寫得出兩支腳本名
const VD_E2E_REF = 'skills/verify-done/references/ui-e2e.md';
const vdE2eRef = exists(VD_E2E_REF) ? rd(VD_E2E_REF) : '';
const vdE2ePoint = vdE2e.includes('references/ui-e2e.md') && vdE2eRef !== '';
check('P10b verify-done hand-off `e2e: pass | fail | skipped | smoke` 與 finish-branch PR 模板 e2e 欄兩端一致；§UI / browser e2e 引用的 text-only-diff.mjs / static-serve.mjs 存在',
  /e2e: pass \| fail \| skipped \| smoke/.test(vdState) && /e2e: <pass \| smoke/.test(fbMd) &&
    vdE2ePoint && /text-only-diff\.mjs/.test(vdE2eRef) && /static-serve\.mjs/.test(vdE2eRef) && exists('scripts/text-only-diff.mjs') && exists('scripts/static-serve.mjs'),
  `verify-done enum=${/e2e: pass \| fail \| skipped \| smoke/.test(vdState)} finish-branch 模板=${/e2e: <pass \| smoke/.test(fbMd)} §UI 指向 ${VD_E2E_REF}=${vdE2ePoint} 細則檔引用判定器=${/text-only-diff\.mjs/.test(vdE2eRef)} 引用 static-serve=${/static-serve\.mjs/.test(vdE2eRef)} ` +
    `檔案存在=${exists('scripts/text-only-diff.mjs')}/${exists('scripts/static-serve.mjs')}（後果：smoke-only 的 PR 在 PR body 被寫成全綠、或引用到不存在的腳本；改處：verify-done「§hand-off state」「§UI / browser e2e」、finish-branch「§PR body 模板」）`);

// ── P11 design-language 延遲載入（2026-09-07；2026-12-04 改三層畫面檔判斷；2026-12-07 規則搬進判定腳本；2026-12-09 改兩層）──────────────
// 兩層規則（清單、pattern、門檻、類型定義、失效檢查第 1、2 條）只住在 scripts/screen-file-detect.mjs；
// brainstorm 0b′ 與 design-language 只寫怎麼跑、怎麼讀。本段守：腳本 fixture 全過（判定邏輯本身）；
// 第 1 層清單與 rules.md / 4 處觸發用引用逐值相等；DOC / CODE 兩張清單 = request-review §副檔名分流 各列 − 第 1 層；
// 呼叫端都指名腳本、腳本存在；判斷文字不再重抄清單與 pattern（抄了就又是兩套規則）。
const SFD = await import('./screen-file-detect.mjs');
const section = (text, startRe) => { const m = text.match(startRe); if (!m) return ''; const rest = text.slice(m.index + m[0].length); const end = rest.search(/^#{2,3} /m); return end < 0 ? rest : rest.slice(0, end); };
/** 只在下一個 `## ` 截斷（§畫面檔判斷 底下有 ### 第 N 層 小節，section() 會在第一個 ### 就停）。 */
const section2 = (text, startRe) => { const m = text.match(startRe); if (!m) return ''; const rest = text.slice(m.index + m[0].length); const end = rest.search(/^## /m); return end < 0 ? rest : rest.slice(0, end); };
/**
 * 從一段文字抓出「第 1 層清單」那一小段的副檔名，去重排序後以空白串成一行。
 * 不用固定的副檔名清單去抓：腳本 LAYER1 加了 .astro 而文件沒加時，固定清單根本看不到 .astro。
 * 改用通用 \.[a-z0-9]+，但只在清單那一小段裡抓——「內建」到第一個「∪」之間；流程圖 label 沒有「內建」，取 \n 之後到字串結尾。
 * 範圍外的 .blade.php、.pug、.mjs 是舉例與腳本名，不算清單。
 */
const exts = (seg) => {
  const i = seg.indexOf('內建'), nl = seg.indexOf('\\n');
  const end = i >= 0 ? seg.indexOf('∪', i) : -1;
  const part = i >= 0 ? seg.slice(i, end < 0 ? seg.length : end) : nl >= 0 ? seg.slice(nl + 2).split("'")[0] : '';
  return [...new Set((part.match(/\.[a-z0-9]+/gi) || []).map((e) => e.toLowerCase()))].sort().join(' ');
};
const dlMd = rd('skills/design-language/SKILL.md');
const dlSec = section2(dlMd, /^## §畫面檔判斷[^\n]*\n/m);
const L1 = [...SFD.LAYER1].sort().join(' ');
const dlStale = section2(dlMd, /^## §失效檢查[^\n]*\n/m);
const bs0b = section(bsMd, /^## §Phase 0b′[^\n]*\n/m);
const rulesDL = section(rulesMd, /^### §設計語言對齊[^\n]*\n/m);
const vdMiss = rd('skills/verify-done/SKILL.md');
const others = {
  'frontend-test': (rd('skills/frontend-test/SKILL.md').match(/^\| T2 \+ 畫面檔改動.*$/m) || [''])[0],
  'verify-done': (vdMiss.match(/^改動含 UI \/ 畫面檔.*$/m) || [''])[0],
  'dev-workflow': (dwMd.match(/^\| `frontend-test` \|.*$/m) || [''])[0],
  'data.js DesignQ': (rd('docs/js/data.js').match(/DesignQ:.*$/m) || [''])[0],
};
const othersBad = Object.entries(others).filter(([, seg]) => exts(seg) !== L1).map(([n, seg]) => `${n}=[${exts(seg)}]`);
// 觸發用引用要指回唯一真相（流程圖 label 給人看，不放 § 錨點）
const anchorBad = ['frontend-test', 'verify-done', 'dev-workflow'].filter((n) => !others[n].includes('§畫面檔判斷'));
// 兩張清單宣稱「取自 request-review §副檔名分流 的純文件與程式碼副檔名，去掉第 1 層已有的」——各自逐值比
const rrSplit = section(rrMd, /^## §副檔名分流[^\n]*\n/m);
// 只取表格第一欄：「為什麼」欄會提到 plugin-contract.mjs 這類檔名，抓進來會多出 .mjs
const rrRow = (re) => (((rrSplit.match(re) || [''])[0].split('|')[1] || '').match(/\.[a-z0-9]+\b/g) || []);
/** 副檔名陣列去重、扣掉第 1 層已有的、排序後以空白串成一行（拿來跟腳本的清單逐值比）。 */
const minusL1 = (list) => [...new Set(list)].filter((e) => !SFD.LAYER1.includes(e)).sort().join(' ');
const rrCode = minusL1(rrRow(/^\| 含任一程式碼副檔名.*$/m)), rrDoc = minusL1(rrRow(/^\| 只有純文件.*$/m));
const sortJoin = (list) => [...list].sort().join(' ');
// 呼叫端要指名腳本（改檔名而沒改呼叫端，brainstorm / design-language 就跑不到判定器）
const SCRIPT = 'screen-file-detect.mjs';
const callers = { 'brainstorm 0b′': bs0b, 'execute-plan §前端檔處理': section(rd('skills/execute-plan/SKILL.md'), /^## §前端檔處理[^\n]*\n/m), 'design-language §畫面檔判斷': dlSec, 'design-language §失效檢查': dlStale, 'rules.md §設計語言對齊': rulesDL, 'verify-done': vdMiss };
const callerBad = Object.entries(callers).filter(([, t]) => !t.includes(SCRIPT)).map(([k]) => k);
// 判斷文字不得再抄一份機械規則：pattern 原字串、程式碼 / 樣式樣板語言清單整串（抄了就又是兩套規則，會漂）
const copies = [SFD.CLASS_TAG.source, SFD.CODE.join(' '), SFD.NAMED.join(' '), SFD.TPL_INNER.join(' ')];
const copyBad = Object.entries({ 'brainstorm 0b′': bs0b, 'design-language §畫面檔判斷': dlSec })
  .filter(([, t]) => copies.some((c) => t.includes(c))).map(([k]) => k);
// §首次偵測 第 2 步的 vendor / 產物目錄表 = 腳本 VENDOR_DIRS（首次偵測找 token 檔與判定腳本用同一張；只取反引號裡以 / 結尾的目錄名）
const vendorLine = (dlMd.match(/^2\. \*\*排除 vendor 與產物\*\*.*$/m) || [''])[0];
const vendorDoc = [...vendorLine.matchAll(/`([^`]+)\/`/g)].map((m) => m[1]).sort().join(' ');
const sft = SFD.selftest();
const p11 = {
  layer1: L1 !== '' && exts(rulesDL) === L1 && othersBad.length === 0,
  anchors: anchorBad.length === 0 && rulesDL.includes('§畫面檔判斷') && bs0b.includes('§畫面檔判斷'),
  callers: callerBad.length === 0 && exists(`scripts/${SCRIPT}`),
  noCopy: copyBad.length === 0,
  lists: sortJoin(SFD.CODE) === rrCode && sortJoin(SFD.DOC) === rrDoc,
  vendor: vendorDoc !== '' && vendorDoc === sortJoin(SFD.VENDOR_DIRS),
  selftest: sft.ok,
  bsAnchors: /^## §Phase 0c/m.test(bsMd) && /^## §Phase 0d/m.test(bsMd),
};
check('P11 畫面檔判定腳本 scripts/screen-file-detect.mjs：fixture 全過（類型定義 / 分類 / pattern 正反樣本 / 門檻邊界 / 兩層與排除 / 新檔看同類 / 失效檢查第 1、2 條）；' +
    '第 1 層 LAYER1 與 rules.md、觸發用 frontend-test / verify-done / dev-workflow / DesignQ 逐值相等、觸發用指回 §畫面檔判斷；DOC / CODE = request-review 各列 − 第 1 層；' +
    'brainstorm 0b′ / design-language / rules.md / verify-done / execute-plan §前端檔處理 指名腳本且腳本存在；brainstorm 0b′ 與 §畫面檔判斷 不重抄 pattern 與清單；§首次偵測 第 2 步 vendor / 產物目錄 = 腳本 VENDOR_DIRS；brainstorm §Phase 0c / 0d 錨點存在',
  Object.values(p11).every(Boolean),
  `${Object.entries(p11).filter(([, v]) => !v).map(([k]) => k).join(', ')} 不過；腳本 LAYER1=[${L1}] rules.md=[${exts(rulesDL)}] 觸發用不符=[${othersBad.join(' ')}] 沒指回 §畫面檔判斷=[${anchorBad.join(' ')}] ` +
    `沒指名腳本=[${callerBad.join(' ')}] 重抄規則=[${copyBad.join(' ')}] 程式碼=[${sortJoin(SFD.CODE)}] request-review 推得=[${rrCode}] 文件=[${sortJoin(SFD.DOC)}] request-review 推得=[${rrDoc}] VENDOR_DIRS=[${sortJoin(SFD.VENDOR_DIRS)}] §首次偵測第 2 步=[${vendorDoc}] ` +
    `fixture 失敗=[${sft.lines.filter((l) => l.startsWith('FAIL')).join(' | ')}]` +
    `（改法：規則改 scripts/screen-file-detect.mjs 並補 tests/fixtures/screen-file-detect/cases.json；第 1 層改了要同步 rules.md 與四處觸發用引用；後果：brainstorm 與 design-language 判法不同、畫面改動漏掉設計對齊，或一般程式碼被誤判成畫面檔）`);

// ── P12 security-audit 純文件 T3 跳（2026-09-07，lane 改變）──────────────────
// 判定沿用 request-review 產出的 code_review_applicable：只守 hand-off 欄位兩端（產、讀）與 security-audit 的 state 欄位；
// 各處「純文件跳」的敘述是語意，2026-11-09 瘦身後交 code-review。
const saMd = rd('skills/security-audit/SKILL.md'), saAgent = rd('agents/security-auditor.md');
const saStep2 = (saMd.match(/^2\. \*\*判定要不要跑\*\*[\s\S]*?(?=^3\. )/m) || [''])[0];
const saState = (saMd.match(/## §hand-off state[\s\S]*?```[\s\S]*?```/) || [''])[0];
const rrState = (rrMd.match(/## §hand-off state[\s\S]*?```[\s\S]*?```/) || [''])[0];
check('P12 hand-off 欄位兩端一致：request-review 產 code_review_applicable、security-audit 第 2 步讀它；security-audit state 有 security_skipped_reason',
  /code_review_applicable/.test(rrState) && /code_review_applicable/.test(saStep2) && /security_skipped_reason/.test(saState),
  `request-review state=${/code_review_applicable/.test(rrState)} security-audit 第 2 步=${/code_review_applicable/.test(saStep2)} security_skipped_reason=${/security_skipped_reason/.test(saState)}` +
    `（後果：欄位名對不上，純文件 T3 判定讀不到、照舊全跑；改處：request-review「§hand-off state」、security-audit「§使用契約」第 2 步與「§hand-off state」）`);

// ── P18 T2 security-audit 觸發面向：rules.md 定義、其餘對齊（2026-09-10，Codex 外部 review 第 1 項）──
// 曾四處三種集合（rules.md 2 項、dev-workflow / security-audit 描述 3 項、security-audit 本文 7 項、agent 6 項）。
// 真相留在 rules.md §Tier 表 T2 security 欄（L122 明定表是唯一真相）；security-audit 本文與兩個 description 要帶完整集合
// （執行端與載入判斷都用得到）。只守四處逐字相同；舊短集合殘留掃描已刪（2026-11-09 瘦身，屬措辭）。
const SEVEN = '認證 / 授權 / 資料層 / API 邊界 / payment / 上傳 / PII';
const t2Sec = (tierT2.split('|').map((s) => s.trim())[7]) || '';
const saStep2b = (saMd.match(/^2\. \*\*判定要不要跑\*\*[\s\S]*?(?=^3\. )/m) || [''])[0].replace(/\*/g, '');
const p18 = {
  rulesCell: t2Sec.includes(SEVEN),
  saStep2: saStep2b.includes(SEVEN),
  saDesc: description(frontmatter(saMd)).includes(SEVEN),
  agentDesc: description(frontmatter(saAgent)).includes(SEVEN),
};
check('P18 T2 security-audit 七項面向在 rules.md T2 security 欄、security-audit 第 2 步與描述、security-auditor 描述四處逐字相同',
  Object.values(p18).every(Boolean),
  `${Object.entries(p18).filter(([, v]) => !v).map(([k]) => k).join(', ')} 不過；T2 security 欄=「${t2Sec}」` +
    `（後果：主 agent 照 rules.md 跳掉 security-audit 本文明明要求的稽核；改處：rules.md §Tier 表 T2 security 欄、security-audit 第 2 步 + description、agents/security-auditor.md description）`);

// ── P13-P16 Codex 支援（2026-09-09，feat/codex-install）──────────────────────
// 同一個 repo 同時是 Claude Code plugin 與 Codex plugin：兩份 manifest、一份 skills/、hosts.md 對照表、agents → TOML 產生器。
const lf = (s) => s.replace(/\r\n/g, '\n');   // autocrlf 機器工作樹是 CRLF，行尾錨定 regex 一律先正規化
// P13：Codex manifest / marketplace / hooks.json matcher 涵蓋三個寫入工具 / 版本三處 / 交叉（兩份 marketplace 的 plugin 名相同、source.path 下有 .codex-plugin、description host 中性）
const cpj = parseJson('.codex-plugin/plugin.json'), cmk = parseJson('.agents/plugins/marketplace.json'), apj = parseJson('.claude-plugin/plugin.json'), amk = parseJson('.claude-plugin/marketplace.json'), hj = parseJson('hooks/hooks.json');
const cme = cmk.plugins?.[0] || {}, ame = amk.plugins?.[0] || {};
const hookGroups = hj.hooks?.PreToolUse || [];
// Codex 把 Write / Edit 當 apply_patch 的別名比對 matcher（2026-09-09 實測：單一組 Write|Edit|NotebookEdit 在 Codex 照攔），不需要拆組；
// 只守「三個工具名都被某一組 matcher 整字匹配」，組數不管
const matched = (tool) => hookGroups.some((g) => { try { return new RegExp(`^(?:${g.matcher})$`).test(tool); } catch { return false; } });
const p13 = {
  codexManifest: !cpj.__err && cpj.name === 'bstack' && cpj.skills === './skills/' && exists('skills'),
  codexHooksField: !('hooks' in cpj) || (typeof cpj.hooks === 'string' && cpj.hooks.startsWith('./') && exists(cpj.hooks)),   // 沒填走預設 hooks/hooks.json；填了就必須存在
  codexMarketplace: !cmk.__err && cmk.name === 'bstack' && cme.name === 'bstack' && cme.source?.source === 'local' && cme.source?.path === './'
    && ['AVAILABLE', 'INSTALLED_BY_DEFAULT'].includes(cme.policy?.installation) && !!cme.policy?.authentication && !!cme.category,
  hooksMatchers: hookGroups.length >= 1 && ['Write', 'Edit', 'NotebookEdit'].every(matched),
  versionThreePlaces: !apj.__err && !amk.__err && typeof cpj.version === 'string' && apj.version === cpj.version && ame.version === cpj.version,
  cross: ame.name === cme.name && exists(join(cme.source?.path || '.', '.codex-plugin/plugin.json')),
  // plugin 自帶的 MCP（根目錄 .mcp.json，兩 host 都讀）：只准 playwright、stdio、版本 pin；mysql 含帳密不得進來
  mcpBundle: (() => { const m = parseJson('.mcp.json'); const s = m.mcpServers || {}; const pw = s.playwright; return !m.__err && Object.keys(s).length === 1 && pw?.type === 'stdio' && pw.command === 'npx' && /^@playwright\/mcp@\d+\.\d+\.\d+$/.test((pw.args || []).at(-1) || '') && !('mysql' in s); })(),
};
check('P13 Codex manifest（.codex-plugin/plugin.json skills=./skills/）、.agents/plugins/marketplace.json（local ./、policy、category）、hooks.json matcher 整字涵蓋 Write / Edit / NotebookEdit、版本三處一致、兩份 marketplace plugin 名相同、.mcp.json 只帶 pin 版 playwright（stdio）',
  Object.values(p13).every(Boolean),
  `${Object.entries(p13).filter(([, v]) => !v).map(([k]) => k).join(', ')} 不過；版本 [${apj.version}, ${ame.version}, ${cpj.version}]（後果：Codex 裝不起來或裝到沒 hook 的半套、Claude Code 與 Codex 版本漂移、Codex 的 Write|Edit 別名對不上 matcher；改處：.codex-plugin/plugin.json、.agents/plugins/marketplace.json、hooks/hooks.json、.claude-plugin/*）`);

// P14：skill / agent 內文禁 Claude 專屬字面（context-aware：同行有「Claude Code」的 NotebookEdit 放行）+ 正向雙寫（.claude/skills ↔ .agents/skills）
//      + 反向白名單：工具名 token 只能是 hosts.md 各節第一欄列過的抽象動詞，沒列的（TaskOutput / ExitPlanMode / WebFetch …）就紅——要嘛加進 hosts.md 對照、要嘛改寫。
//      刻意不含 rules.md / hosts.md：規則書與對照表本體就是要寫 host 專屬字面（兩邊的工具名並列），由 P16 明列守。
// 第三欄 = 同行有這個字樣就放行（雙 host 並列寫法、或明標 Claude Code 限定的段落）；null = 一律禁。
// `context: fork` 不禁：那是 Claude Code 的 fork 執行 harness，Codex 對它無反應（2026-09-09 實測），拔掉反而是 Claude Code 側的行為改變。
const BAN14 = [[/@skills\/devwork\/rules\.md/, 'CLAUDE.md @import 字樣', null], [/~\/\.claude\/projects/, 'Claude 專屬 memory 路徑', null],
  [/\bSendMessage\b/, 'SendMessage 沒並列 Codex 的 wait_agent', /wait_agent/],
  [/\/bstack:/, '/bstack: 前綴沒並列 $bstack:', /\$bstack:/], [/CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS/, 'Agent Teams 開關沒標 Claude Code 限定', /Claude Code 限定/]];
const p14Files = [...skillDirs.map((n) => `skills/${n}/SKILL.md`), ...agentFiles.map((f) => `agents/${f}`)].filter(exists);
const hostsMd = exists('skills/devwork/hosts.md') ? lf(rd('skills/devwork/hosts.md')) : '';
// 白名單：hosts.md 每個表列第一欄裡的反引號詞（欄位用未跳脫的 | 切，`\|` 是表格內的字面）；
// `subagent_type: <name>` 取冒號前、`mcp__<server>__<tool>` 取 mcp__、`Skill("code-review", …)` 取 code-review
const whitelist = new Set(hostsMd.split('\n').filter((l) => /^\| /.test(l)).flatMap((l) => [...l.split(/(?<!\\)\|/)[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]))
  .map((s) => s.replace(/^Skill\("([^"]+)".*$/, '$1').replace(/^(mcp__).*$/, '$1').replace(/[:(（].*$/, '').trim()).filter(Boolean));
// 手維護的候選清單：新的 Claude 專屬工具名要出現在 skill 裡，先加進這裡才會被檢查（review 已知限制；沒列的不設防）
const TOKEN14 = /\b(AskUserQuestion|TaskCreate|TaskUpdate|TaskList|TaskOutput|TaskGet|TaskStop|Agent|subagent_type|NotebookEdit|SendMessage|ExitPlanMode|EnterWorktree|WebFetch|WebSearch)\b|Skill\("code-review"/g;
const p14Hits = [];
for (const f of p14Files) lf(rd(f)).split('\n').forEach((line, i) => {
  for (const [re, why, unless] of BAN14) if (re.test(line) && !(unless && unless.test(line))) p14Hits.push(`${f}:${i + 1} ${why}`);
  if (/\.claude\/skills/.test(line) && !/\.agents\/skills/.test(line)) p14Hits.push(`${f}:${i + 1} 只寫 .claude/skills 沒雙寫 .agents/skills`);
  for (const m of line.matchAll(TOKEN14)) {
    const tok = m[1] || 'code-review';
    if (tok === 'NotebookEdit') { if (!/Claude Code/.test(line)) p14Hits.push(`${f}:${i + 1} NotebookEdit 同行沒標 Claude Code`); continue; }
    if (!whitelist.has(tok)) p14Hits.push(`${f}:${i + 1} 工具名 ${tok} 不在 hosts.md 第一欄`);
  }
});
check(`P14 skill / agent 內無 Claude 專屬字面（${p14Files.length} 檔；rules.md / hosts.md 刻意不掃）、.claude/skills 有雙寫 .agents/skills、工具名 token 都在 hosts.md 對照表第一欄（白名單 ${whitelist.size} 項）`,
  p14Hits.length === 0 && whitelist.size >= 6,
  `命中 [${p14Hits.slice(0, 12).join(' | ')}${p14Hits.length > 12 ? ` …另 ${p14Hits.length - 12} 處` : ''}] 白名單=[${[...whitelist].join(', ')}]（後果：Codex 上照字面去找不存在的工具、靜默略過決策點 / 派工，或剔除規則只認 .claude/skills 讓 .agents/skills 下的 skill 檔被當成前端介面；改處：命中的那行改成抽象動詞或雙 host 寫法，新工具名先加進 skills/devwork/hosts.md 對應節）`);

// P15：agents/*.md → codex/agents/*.toml 產生器 --check 綠（產物沒過期）+ render() 對 fixture 推導 sandbox_mode
const genChk = spawnSync(process.execPath, [join(REPO, 'scripts/gen-codex-agents.mjs'), '--check'], { encoding: 'utf8', cwd: REPO });
let renderOut = '', renderErr = '';
try { const { render } = await import('../scripts/gen-codex-agents.mjs'); renderOut = render('fx', '---\nname: fx\ndescription: |\n  測試用 agent。\n  第二句。\ntools: ["Read", "Grep"]\nmodel: sonnet\n---\n本文\n'); } catch (e) { renderErr = e.message; }
// 沒 tools 白名單時：disallowedTools 禁光寫檔工具 → read-only；什麼都沒寫 → workspace-write（繼承全部工具）
let p15Inherit = false;
try {
  const { render } = await import('../scripts/gen-codex-agents.mjs');
  const ro = render('fy', '---\nname: fy\ndescription: |\n  測試。\ndisallowedTools: ["Write", "Edit", "NotebookEdit"]\nmodel: sonnet\n---\n本文\n');
  const rw = render('fz', '---\nname: fz\ndescription: |\n  測試。\nmodel: sonnet\n---\n本文\n');
  const half = render('fw', '---\nname: fw\ndescription: |\n  測試。\ndisallowedTools: ["Write"]\nmodel: sonnet\n---\n本文\n');
  p15Inherit = /^sandbox_mode = "read-only"$/m.test(ro) && /^sandbox_mode = "workspace-write"$/m.test(rw) && /^sandbox_mode = "workspace-write"$/m.test(half);
} catch (e) { renderErr += ` inherit-err=${e.message}`; }
const p15Render = p15Inherit && /^name = "fx"$/m.test(renderOut) && /^description = "測試用 agent。 第二句。"$/m.test(renderOut) && /^sandbox_mode = "read-only"$/m.test(renderOut) && /^developer_instructions = '''$/m.test(renderOut) && !/\r/.test(renderOut);
check('P15 gen-codex-agents.mjs --check 綠（codex/agents/*.toml 與 agents/*.md 一致）、render() 從 tools 推導 read-only、description 單行、literal string',
  genChk.status === 0 && p15Render,
  `--check=${genChk.status} ${(genChk.stdout || genChk.stderr || '').trim().split('\n').slice(-2).join(' / ')} render=${p15Render}${renderErr ? ` err=${renderErr}` : ''}（後果：改了 agents/*.md 沒重產，Codex 端 spawn 到舊 prompt；或 Write 權限的 agent 被產成 read-only 動不了檔；改處：node scripts/gen-codex-agents.mjs 重產、或 render() 的推導）`);

// P16：hosts.md 八節標題（行首錨定）+ 四欄表頭 + devwork 讀 hosts.md 與兩 host 入口名 + rules.md 濃縮表與 hosts.md 的 Codex 工具名逐值相等 + build-references 內嵌 hosts.md
const dw16 = exists('skills/devwork/SKILL.md') ? lf(rd('skills/devwork/SKILL.md')) : '';
// 同一個抽象動詞，rules.md 濃縮表與 hosts.md 的 Codex 欄第一個反引號工具名要相同（Codex 上照哪張表都找得到同一個工具）
const codexTool = (text, verb) => { const row = text.split('\n').find((l) => l.startsWith(`| ${verb}`)) || ''; return ((row.split(/(?<!\\)\|/)[3] || '').match(/`([^`]+)`/) || ['', ''])[1]; };
const VERBS16 = ['`AskUserQuestion`', '`TaskCreate`', '`Agent`', '內建 `code-review`'];   // 列開頭（第一欄）
const codexDiff = VERBS16.map((v) => [v, codexTool(rulesMd, v), codexTool(hostsMd, v)]).filter(([, a, b]) => !a || a !== b);
const HEADS16 = ['Host 判定', '決策點', '任務追蹤', '派 subagent', '程式碼審查', 'MCP 工具', 'Memory 路徑', '停用 plugin'];
const missHead = HEADS16.filter((n) => !new RegExp(`^##[ \\t]+§${n}[ \\t]*$`, 'm').test(hostsMd));
// 四欄節的表頭固定（P14 白名單吃第一欄、hosts.md 自述第一欄是契約鍵）；§Host 判定 / §停用 plugin 兩節各有自己的表頭
const HEADER16 = '| 抽象動作 | Claude Code | Codex | 工具不在清單時 |';
const fourCol = HEADS16.filter((n) => !['Host 判定', '停用 plugin'].includes(n));
const missHeader = fourCol.filter((n) => { const sec = (hostsMd.match(new RegExp(`^##[ \\t]+§${n}[ \\t]*$\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm')) || [])[1] || ''; return !sec.split('\n').some((l) => l.trim() === HEADER16); });
const rr16 = exists('skills/request-review/SKILL.md') ? lf(rd('skills/request-review/SKILL.md')) : '';
const p16 = {
  heads: missHead.length === 0,
  headers: missHeader.length === 0,
  reviewerPrompt: /^## §Codex reviewer prompt$/m.test(rr16) && /§Codex reviewer prompt/.test(hostsMd),   // hosts.md 指向它，改名就斷鏈
  devwork: /hosts\.md/.test(dw16) && /\/devwork/.test(description(frontmatter(dw16))) && /\$bstack:devwork/.test(dw16),
  codexTools: codexDiff.length === 0,
  buildRefs: exists('scripts/build-references.ps1') && /hosts\.md/.test(rd('scripts/build-references.ps1')),
};
check('P16 hosts.md 八節標題行首錨定 + 四欄表頭固定、§Codex reviewer prompt 錨點、devwork 讀 hosts.md 且描述含 /devwork、內文含 $bstack:devwork、rules.md 與 hosts.md 的 Codex 工具名一致、build-references 內嵌 hosts.md',
  Object.values(p16).every(Boolean),
  `${Object.entries(p16).filter(([, v]) => !v).map(([k]) => k).join(', ')} 不過；缺節=[${missHead.join(', ')}] 缺表頭=[${missHeader.join(', ')}] Codex 工具名不一致=[${codexDiff.map(([v, a, b]) => `${v}: rules=${a} hosts=${b}`).join('; ')}]（後果：P14 白名單抽不到第一欄、Codex 上 devwork 不知道 AskUserQuestion 對應什麼、hosts.md 指向的 reviewer prompt 斷鏈、docs 站沒有對照表；改處：skills/devwork/hosts.md / SKILL.md / rules.md 濃縮表、skills/request-review/SKILL.md、scripts/build-references.ps1 $map）`);

// P17：install-codex.ps1 的 -WhatIf 冒煙（review M4：這支是唯一沒契約覆蓋的可執行檔）。真跑安裝留給人；這裡只驗「-WhatIf 什麼都不動、且六步訊息都在」。
// 安裝腳本 Windows PowerShell 5.1 / pwsh 7 都支援：win32 先找 pwsh、沒有就用內建的 powershell.exe；兩個都沒有才紅（Windows 使用者就是靠它裝）；其他平台沒 pwsh 只標 skipped
{
  const candidates = process.platform === 'win32' ? ['pwsh.exe', 'powershell.exe'] : ['pwsh'];
  const probeErr = [];
  const pwshBin = candidates.find((b) => {
    const r = spawnSync(b, ['-NoProfile', '-c', '$PSVersionTable.PSVersion.Major'], { encoding: 'utf8' });
    if (r.error || r.status !== 0) { probeErr.push(`${b}: ${r.error?.message || r.status}`); return false; }
    return true;
  });
  if (!pwshBin) {
    check('P17 install-codex.ps1 -WhatIf 冒煙', process.platform !== 'win32', `PowerShell 不在 PATH（${probeErr.join('；')}）：${process.platform === 'win32' ? 'Windows 上這是缺前置' : '非 Windows 跳過'}`);
  } else {
    const fakeHome = join(tmpdir(), `bstack-p17-${process.pid}`); rmSync(fakeHome, { recursive: true, force: true }); mkd(fakeHome, { recursive: true });
    const env17 = { ...process.env, CODEX_HOME: fakeHome };
    const w = spawnSync(pwshBin, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(REPO, 'scripts/install-codex.ps1'), '-WhatIf', '-Yes', '-SkipMigrate'], { encoding: 'utf8', env: env17, cwd: REPO });
    const u = spawnSync(pwshBin, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(REPO, 'scripts/install-codex.ps1'), '-Uninstall', '-WhatIf'], { encoding: 'utf8', env: env17, cwd: REPO });
    const wo = (w.stdout || '') + (w.stderr || ''), uo = (u.stdout || '') + (u.stderr || '');
    const touched = existsSync(join(fakeHome, 'bstack-codex.json')) || existsSync(join(fakeHome, 'config.toml')) || existsSync(join(fakeHome, 'agents'));
    rmSync(fakeHome, { recursive: true, force: true });
    const must = ['codex plugin add bstack@bstack', 'update_plan', '/hooks', 'bstack-codex.json', '步驟 4', '步驟 5'];
    const missing = must.filter((s) => !wo.includes(s));
    // 前置缺 codex 時腳本 exit 1（合理），只在有 codex 的機器要求 rc 0
    const hasCodex = /✔ codex CLI/.test(wo);
    check('P17 install-codex.ps1 -WhatIf -Yes 印出六步且不寫任何檔（假 CODEX_HOME）、-Uninstall -WhatIf 提到 manifest',
      missing.length === 0 && !touched && (!hasCodex || w.status === 0) && /bstack-codex\.json/.test(uo),
      `缺訊息=[${missing.join(', ')}] 動到假 CODEX_HOME=${touched} rc=${w.status}（有 codex=${hasCodex}） uninstall 提 manifest=${/bstack-codex\.json/.test(uo)}（後果：安裝腳本改壞沒人知道、-WhatIf 偷寫檔；改處：scripts/install-codex.ps1）`);
  }
}

// P19：headless 無人模式。政策單一真相在 skills/headless-mode/SKILL.md（條件載入）；rules.md 跨節例外、hosts.md 三列
//      指向它；每個有決策點（含 AskUserQuestion）或派工點的 skill 各有一行分流——漏一個，無人模式跑到那裡就印一個沒人回答的
//      問題、那一輪白跑。清單從磁碟推導（含 AskUserQuestion 的 SKILL.md），不寫死；只有 user 顯式呼叫才會跑的 skill 列白名單。
//      回覆解析是純函式，直接 import 對 fixture 跑（8 spawn 要 2 秒，import 2 ms），另留一次 CLI 冒煙；
//      skill 內引用的 decision_id 必須是 §分流表 的列；派工 skill 必含 §子 agent 約束 的字面句（無條件貼，互動模式是 no-op）。
//      不守「前提句」語意（每行是否以 headless 為條件），交 review。
{
  const rdOr = (p) => (exists(p) ? lf(rd(p)) : '');
  const hm = rdOr('skills/headless-mode/SKILL.md');
  const HEADS19 = ['使用契約（強制）', '§偵測', '§分流表', '§問人格式', '§讀回覆', '§本輪結束協定', '§子 agent 約束', '§hand-off state', '§Red Flags'];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\（）]/g, '\\$&');
  const missHead19 = HEADS19.filter((n) => !new RegExp(`^##[ \\t]+${esc(n)}[ \\t]*$`, 'm').test(hm));
  const hostsHost = section(hostsMd, /^## §Host 判定[^\n]*\n/m), rulesDP = section(rulesMd, /^### §決策點選單[^\n]*\n/m);
  const hmCls = (id) => ((hm.split('\n').find((l) => l.startsWith(`| \`${id}\``)) || '').split('|')[3] || '').trim();
  const hostRows = hostsHost.split('\n'), iSub = hostRows.findIndex((l) => /被 spawn 的 subagent/.test(l)), iHl = hostRows.findIndex((l) => /headless-mode/.test(l));
  // 分流清單推導：含 AskUserQuestion 的 skill 都要有分流；白名單 = 只由 user 顯式呼叫、headless 不會走到的
  const ONLY_EXPLICIT = new Set(['retro', 'lock-files']);
  const skillText = Object.fromEntries(skillDirs.map((s) => [s, rdOr(`skills/${s}/SKILL.md`)]));
  const needWire = skillDirs.filter((s) => s !== 'headless-mode' && !ONLY_EXPLICIT.has(s) && /AskUserQuestion/.test(skillText[s]));
  const missPhase = needWire.filter((s) => !/headless-mode/.test(skillText[s]));
  // decision_id：§分流表 第一欄的反引號 id 是全集；skill 裡任何長得像 `<skill>/<id>` 的反引號 token 都得在表裡
  const tableSec = section(hm, /^## §分流表[^\n]*\n/m);
  const tableIds = new Set([...tableSec.matchAll(/^\| `([a-z][a-z-]*\/[A-Za-z0-9*-]+)` \|/gm)].map((m) => m[1]));
  const idPrefixes = new Set([...skillDirs, 'branch', 'fallback']);
  const badIds = [];
  for (const s of skillDirs) for (const m of skillText[s].matchAll(/`([a-z][a-z-]*)\/([A-Za-z0-9-]+)`/g)) {
    if (!idPrefixes.has(m[1])) continue;
    const id = `${m[1]}/${m[2]}`;
    if (!tableIds.has(id) && !(m[1] === 'fallback')) badIds.push(`${s}:${id}`);
  }
  // 派工點：這些 skill 會 spawn subagent，prompt 範本必含約束句字面（無條件）
  const DISPATCHERS = ['dispatch-parallel', 'review-plan', 'request-review', 'security-audit', 'incident-investigate', 'frontend-test', 'pr-explain'];
  const missDispatch = DISPATCHERS.filter((s) => !/你不是 headless 主流程/.test(skillText[s] || ''));
  const dwf = skillText['dev-workflow'] || '';
  const gi = rdOr('.gitignore');
  // parser fixture：直接 import 純函式；留言物件只給 parser 真的會讀的欄位（id / body / createdAt / authorAssociation）
  const fixBad = [];
  let parseReply = null;
  try { ({ parseReply } = await import('../scripts/headless-reply.mjs')); } catch (e) { fixBad.push(`import 失敗：${e.message}`); }
  const mk = (id, body, extra = {}) => ({ id, body, createdAt: `2026-09-11T0${id}:00:00Z`, authorAssociation: 'OWNER', ...extra });
  const base = { optionCount: 3, askedAt: '2026-09-11T02:00:00Z', decisionId: 'x/y' };
  const ASK = '<!-- bstack-ask: x/y | 2026-09-11T02:00:00Z -->';
  const FIX19 = [
    ['root 正常', [mk(1, ASK), mk(3, '2')], base, { status: 'answered', option: 2, commentId: 3 }],
    ['1. 帶句點', [mk(3, '1.\n因為快')], base, { status: 'answered', option: 1, freeText: '因為快' }],
    ['#１ 全形加井號', [mk(3, '#１')], base, { status: 'answered', option: 1 }],
    ['（１） 全形括號', [mk(3, '（１）')], base, { status: 'answered', option: 1 }],
    ['選 0 帶文字', [mk(3, '0\n改用方案 C')], base, { status: 'answered', option: 0, freeText: '改用方案 C' }],
    ['裸 0 無內容 → 不合格', [mk(3, '0')], base, { status: 'unparseable', commentId: 3 }],
    ['出界編號 → 不合格', [mk(3, '9')], base, { status: 'unparseable', commentId: 3 }],
    ['作者不符 → 忽略', [mk(3, '2', { authorAssociation: 'NONE' })], base, { status: 'none' }],
    ['bot 自己的標記留言不算回覆', [mk(3, '<!-- bstack-progress -->\n進度')], base, { status: 'none' }],
    ['同帳號跑：人的回覆沒標記照收', [mk(3, '2', { viewerDidAuthor: true })], base, { status: 'answered', option: 2 }],
    ['提問前的舊留言 → none', [mk(1, '2')], base, { status: 'none' }],
    ['格式錯 → unparseable', [mk(3, '選 2 吧')], base, { status: 'unparseable', commentId: 3 }],
    ['答完編號再閒聊：仍取編號', [mk(3, '1'), mk(4, '順便問這會影響 CI 嗎')], base, { status: 'answered', option: 1, commentId: 3 }],
    ['舊提問的 reask 標記不算本題', [mk(1, '<!-- bstack-reask: x/y -->'), mk(3, '選 2 吧')], base, { status: 'unparseable', reasked: false }],
    ['別題的 reask 標記不算本題', [mk(3, '<!-- bstack-reask: a/b -->'), mk(4, '選 2 吧')], base, { status: 'unparseable', reasked: false }],
    ['本題已 reask / remind 過', [mk(3, '<!-- bstack-reask: x/y -->'), mk(4, '<!-- bstack-remind: x/y -->')], base, { status: 'none', reasked: true, reminded: true }],
    ['路人偽造標記不算自己的、也不算回覆', [mk(3, '<!-- bstack-reask: x/y -->', { authorAssociation: 'NONE' }), mk(4, '<!-- bstack-ask: x/y | t -->', { authorAssociation: 'NONE' })], base, { status: 'none', reasked: false }],
    ['snake_case 鍵也收', [mk(3, '2')], { option_count: 3, asked_at: '2026-09-11T02:00:00Z', decision_id: 'x/y' }, { status: 'answered', option: 2 }],
  ];
  const THROWS19 = [
    ['askedAt null → throw', [mk(3, '2')], { optionCount: 3, askedAt: null }],
    ['askedAt 本地時間 → throw', [mk(3, '2')], { optionCount: 3, askedAt: '2026-09-11T10:00:00+08:00' }],
    ['optionCount 缺 → throw', [mk(3, '2')], { askedAt: '2026-09-11T02:00:00Z' }],
  ];
  if (parseReply) {
    for (const [name, comments, opts, want] of FIX19) {
      let got; try { got = parseReply(comments, opts); } catch (e) { got = { threw: e.message }; }
      if (!Object.entries(want).every(([k, v]) => got[k] === v)) fixBad.push(`${name}: want ${JSON.stringify(want)} got ${JSON.stringify(got)}`);
    }
    for (const [name, comments, opts] of THROWS19) {
      let threw = false; try { parseReply(comments, opts); } catch { threw = true; }
      if (!threw) fixBad.push(`${name}: 沒有 throw`);
    }
    // CLI 冒煙（一次）：stdin JSON → stdout JSON；壞輸入 exit 2
    const cli = (payload) => spawnSync(process.execPath, [join(REPO, 'scripts/headless-reply.mjs')], { input: payload, encoding: 'utf8', cwd: REPO });
    const ok1 = cli(JSON.stringify({ comments: [mk(3, '2')], ...base }));
    let j1; try { j1 = JSON.parse(ok1.stdout); } catch { j1 = {}; }
    if (ok1.status !== 0 || j1.status !== 'answered' || j1.option !== 2) fixBad.push(`CLI 冒煙: rc=${ok1.status} out=${ok1.stdout.slice(0, 80)}`);
    const bad1 = cli('{"comments":[],"optionCount":3,"askedAt":null}');
    if (bad1.status !== 2) fixBad.push(`CLI 壞輸入應 exit 2，實際 ${bad1.status}`);
  }
  const p19 = {
    skillHeads: missHead19.length === 0,
    // 介面名：環境變數、parser 找提問用的標記、結束行、腳本檔名（改名兩端就斷）
    skillBody: ['BSTACK_HEADLESS', 'BSTACK_ISSUE', 'AUTOPILOT_LABEL', '<!-- bstack-ask:', '[bstack headless]', 'headless-reply.mjs'].every((s) => hm.includes(s)),
    // 判定表列序：subagent 列要先於 headless 列，否則被派的 subagent 會誤判自己是 headless 主流程
    hostsOrder: iHl > iSub && iSub >= 0,
    // 偵測用的環境變數名：headless-mode 定義、rules.md §決策點選單 與 hosts.md §Host 判定 實際拿來判斷，三處要一致
    envNames: ['BSTACK_HEADLESS', 'AUTOPILOT_LABEL'].every((v) => rulesDP.includes(v) && hostsHost.includes(v)),
    // merge 永不自動：分流表類別欄的固定值
    mergeNever: hmCls('finish-branch/merge') === '永不',
    phases: missPhase.length === 0 && needWire.length >= 19,
    decisionIds: badIds.length === 0 && tableIds.size >= 20,
    dispatchers: missDispatch.length === 0,
    crossTable: /^\| `headless-mode` \|/m.test(dwf),
    gitignore: /^docs\/snapshots\/$/m.test(gi),
    parser: fixBad.length === 0,
  };
  check(`P19 headless-mode 九節 + 介面名；偵測環境變數在 rules.md / hosts.md 一致；finish-branch/merge 類別=永不；hosts.md §Host 判定 subagent 列先於 headless 列；含 AskUserQuestion 的 ${needWire.length} 個 skill 各有分流；skill 引用的 decision_id 都在 §分流表（${tableIds.size} 列）；${DISPATCHERS.length} 個派工 skill 含約束句字面；dev-workflow 跨流程表有列；.gitignore 有 docs/snapshots/；回覆 parser ${FIX19.length} 個 fixture + ${THROWS19.length} 個 throw + CLI 冒煙`,
    Object.values(p19).every(Boolean),
    `${Object.entries(p19).filter(([, v]) => !v).map(([k]) => k).join(', ')} 不過；缺節=[${missHead19.join(', ')}] 缺分流=[${missPhase.join(', ')}] 壞 id=[${badIds.slice(0, 6).join(', ')}] 缺約束句=[${missDispatch.join(', ')}] parser=[${fixBad.slice(0, 3).join(' | ')}]（後果：無人模式跑到沒分流的決策點就白跑一輪、subagent 自己去 issue 留言、或回覆永遠讀不到；改處：skills/headless-mode/SKILL.md、skills/devwork/{rules,hosts}.md、缺分流 / 缺約束句的 skill、scripts/headless-reply.mjs）`);
}

// P20–P22（2026-11-09 瘦身：措辭交 code-review，只留結構）
// P20：多資料庫。headless 兩列類別；db-reviewer 不設 tools 白名單、靠 disallowedTools 禁寫檔、Codex TOML read-only；
//      db-access 被 rules.md / hosts.md 以 § 引用的兩個標題要存在。
{
  const bad = [];
  const hmL = rd('skills/headless-mode/SKILL.md').split('\n');
  const cls = (id) => ((hmL.find((l) => l.startsWith(`| \`${id}\``)) || '').split('|')[3] || '').trim();
  if (cls('db-access/tool-missing') !== 'A / B') bad.push(`分流表 db-access/tool-missing 類別應為「A / B」，實際「${cls('db-access/tool-missing')}」`);
  if (cls('db-access/db-mismatch') !== 'B') bad.push(`分流表 db-access/db-mismatch 類別應為「B」，實際「${cls('db-access/db-mismatch')}」`);
  const da = rd('skills/db-access/SKILL.md');
  // 安全不變式（逐值）：禁用的 DB CLI 在 rules.md / db-access / db-reviewer 三處同一組；rules.md 列為「算寫」的語句都要在 db-access §讀的界線 與 db-reviewer 出現
  const CLI = ['`mysql`', '`psql`', '`sqlcmd`', '`sqlite3`', '`sqlplus`'];
  const rulesDb = (rd('skills/devwork/rules.md').match(/^### §DB 操作[\s\S]*?(?=^### )/m) || [''])[0];
  const drBody = rd('agents/db-reviewer.md');
  const lineOf = (txt, re) => (txt.split('\n').find((l) => re.test(l)) || '');
  for (const [name, line] of [['rules.md §DB 操作', lineOf(rulesDb, /禁 bash/)], ['db-access', lineOf(da, /禁 bash/)], ['db-reviewer', lineOf(drBody, /bash `mysql`/)]])
    for (const c of CLI) if (!line.includes(c)) bad.push(`${name} 禁用 DB CLI 清單缺 ${c}`);
  const WRITES = ['EXPLAIN ANALYZE', 'WITH … DML', 'SELECT … INTO', 'FOR UPDATE', 'CALL'];
  const readBound = (da.match(/^## §讀的界線[\s\S]*?(?=^## )/m) || [''])[0];
  const rulesRead = lineOf(rulesDb, /^- \*\*讀\*\*/), drRead = lineOf(drBody, /只跑純查詢/);
  for (const w of WRITES) {
    if (!rulesRead.includes(w)) bad.push(`rules.md §DB 操作「讀」缺算寫語句 ${w}`);
    if (!drRead.includes(w)) bad.push(`db-reviewer 只跑純查詢 缺算寫語句 ${w}`);
  }
  // db-access §讀的界線 的「禁」清單是完整白名單的真相（rules.md 只列摘要），整份當安全不變式逐項守
  const DA_BANS = ['`EXPLAIN ANALYZE`', '`WITH … INSERT / UPDATE / DELETE`', '`SELECT … INTO 新表`', '`SELECT … INTO OUTFILE`', '`SELECT … FOR UPDATE`', '`CALL`', '`EXEC`', '`COPY`', '`xp_cmdshell`',
    '`nextval`', '`setval`', '`pg_terminate_backend`', '`pg_sleep`', '`SLEEP`', '`GET_LOCK`', '`lo_*`', '`DBMS_*`', '`journal_mode`', '`writable_schema`', '`user_version`'];
  for (const b of DA_BANS) if (!readBound.includes(b)) bad.push(`db-access §讀的界線 禁止清單缺 ${b}`);
  for (const h of ['## §工具不在', '## §讀的界線']) if (!new RegExp(`^${h}$`, 'm').test(da)) bad.push(`db-access 缺標題「${h}」（rules.md / hosts.md 以 § 引用）`);
  const drHead = frontmatter(rd('agents/db-reviewer.md'));
  if (/^tools:/m.test(drHead)) bad.push('db-reviewer 不得有 tools 白名單（會擋掉使用者自裝的 DB MCP）');
  const dis = (drHead.match(/^disallowedTools:.*$/m) || [''])[0];
  for (const t of ['Write', 'Edit', 'NotebookEdit']) if (!dis.includes(`"${t}"`)) bad.push(`db-reviewer disallowedTools 缺 ${t}`);
  if (!/^sandbox_mode = "read-only"$/m.test(rd('codex/agents/db-reviewer.toml'))) bad.push('codex/agents/db-reviewer.toml 不是 read-only');
  check('P20 多資料庫結構：headless db-access 兩列類別、db-access 兩個標題、db-reviewer 無 tools + disallowedTools 三項 + Codex read-only；安全不變式：禁用 DB CLI 三處同組、算寫語句 rules.md / db-reviewer 都列、db-access §讀的界線 禁止清單 20 項逐項在',
    bad.length === 0, bad.join('；'));
}

// P21：方案草圖。headless route-sketch 類別；brainstorm §方案草圖 標題與 spec 模板段；hand-off route_sketch 兩種形狀。
{
  const bad = [];
  const bs = rd('skills/brainstorm/SKILL.md');
  if (!/^## §方案草圖$/m.test(bs)) bad.push('brainstorm 缺標題「## §方案草圖」');
  if (!/^## 方案草圖$/m.test(bs)) bad.push('brainstorm spec 模板缺「## 方案草圖」段');
  for (const w of ['route_sketch: {skipped', 'route_sketch: {chosen, rejected']) if (!bs.includes(w)) bad.push(`brainstorm hand-off 缺 route_sketch 形狀「${w}」`);
  const row = rd('skills/headless-mode/SKILL.md').split('\n').find((l) => l.startsWith('| `brainstorm/route-sketch`')) || '';
  if ((row.split('|')[3] || '').trim() !== 'B') bad.push(`分流表 brainstorm/route-sketch 類別應為 B，實際「${(row.split('|')[3] || '').trim()}」`);
  check('P21 方案草圖結構：brainstorm §方案草圖 標題、spec 模板段、route_sketch 兩種形狀；headless route-sketch=B',
    bad.length === 0, bad.join('；'));
}

// P22：路線級退回。hand-off 兩端：review-plan 產 reject_to_route_sketch、receive-review 產 triggered_route_sketch 並有下一 phase 路由，
//      brainstorm 第 0 步消費兩者；headless review/route-level 類別、gate 列互指。
{
  const bad = [];
  const rp = rd('skills/review-plan/SKILL.md'), rr = rd('skills/receive-review/SKILL.md');
  if (!/review_user_action: <[^>]*reject_to_route_sketch/.test(rp)) bad.push('review-plan hand-off review_user_action 缺 reject_to_route_sketch');
  if (!rr.includes('triggered_route_sketch: bool')) bad.push('receive-review hand-off 缺 triggered_route_sketch: bool');
  if (!/下一 phase\*\*：`triggered_route_sketch`/.test(rr)) bad.push('receive-review 下一 phase 沒路由 triggered_route_sketch');
  const bsStep0 = (rd('skills/brainstorm/SKILL.md').match(/^0\. \*\*先分流\*\*.*$/m) || [''])[0];
  for (const id of ['reject_to_route_sketch', 'triggered_route_sketch']) if (!bsStep0.includes(id)) bad.push(`brainstorm 第 0 步沒消費 ${id}`);
  const hmL = rd('skills/headless-mode/SKILL.md').split('\n');
  const row = hmL.find((l) => l.startsWith('| `review/route-level`')) || '';
  if ((row.split('|')[3] || '').trim() !== 'B') bad.push(`分流表 review/route-level 類別應為 B，實際「${(row.split('|')[3] || '').trim()}」`);
  const gate = hmL.find((l) => l.startsWith('| `review-plan/gate`')) || '';
  if (!gate.includes('review/route-level')) bad.push('分流表 review-plan/gate 列沒指向 review/route-level（無 critical 時 gate 會 A 類自動 accept）');
  check('P22 路線級退回結構：reject_to_route_sketch / triggered_route_sketch 產消兩端與路由、headless review/route-level=B 且 gate 列互指',
    bad.length === 0, bad.join('；'));
}

// P23：docs 站樣板包在 <template> 裡（2026-11-09）。直接放在 <x-dc> 內，瀏覽器解析 HTML 時會把未填值的 SVG 佔位符
//      （transform="{{ … }}"）當真圖形建立而報 console error（flow.html 34 筆）；<template> 內容是惰性的、不報錯。
//      support.js 是 dc-runtime 產生的檔（檔頭 GENERATED、原始碼不在本 repo），重新產生會蓋掉下面兩處修改，這裡紅了就補回。
{
  const bad = [];
  const flow = rd('docs/flow.html');
  const dcInner = (flow.match(/<x-dc(?:\s[^>]*)?>([\s\S]*?)<\/x-dc>/) || ['', ''])[1];
  if (!dcInner) bad.push('docs/flow.html 找不到 <x-dc>');
  const OPEN = '<template data-dc-inert>';
  const iOpen = dcInner.indexOf(OPEN), iHelmetEnd = dcInner.indexOf('</helmet>');
  if (iOpen < 0) bad.push('docs/flow.html 的 <x-dc> 內沒有 <template data-dc-inert>');
  else {
    if (iHelmetEnd < 0 || iHelmetEnd > iOpen) bad.push('<helmet> 要在 <template data-dc-inert> 之前（裡面的 script 必須解析時就執行）');
    const inner = dcInner.slice(iOpen + OPEN.length);
    const iClose = inner.lastIndexOf('</template>');
    if (iClose < 0 || inner.slice(iClose + '</template>'.length).trim() !== '') bad.push('<template data-dc-inert> 要包到 </x-dc> 前為止');
    if (/<template[\s>]/.test(inner.slice(0, iClose))) bad.push('<template data-dc-inert> 內不得再有 <template>（runtime 以第一個 </template> 當結尾）');
  }
  const sup = rd('docs/support.js');
  const pdd = (sup.match(/function parseDcDocument\(doc\) \{[\s\S]*?\r?\n  \}/) || [''])[0];
  const pdt = (sup.match(/function parseDcText\(src\) \{[\s\S]*?\r?\n  \}/) || [''])[0];
  if (!/function inlineInertTemplates\(/.test(sup)) bad.push('support.js 缺 inlineInertTemplates()');
  if (!/inlineInertTemplates\(dc\.innerHTML\)/.test(pdd)) bad.push('support.js parseDcDocument 沒經 inlineInertTemplates');
  if (!/inlineInertTemplates\(src\.slice/.test(pdt)) bad.push('support.js parseDcText 沒經 inlineInertTemplates');
  check('P23 docs 站樣板包 <template data-dc-inert>：flow.html <helmet> 在外、畫面樣板在內、內無巢狀 template；support.js 兩條讀取路徑都經 inlineInertTemplates',
    bad.length === 0, bad.join('；') + '（後果：flow 頁回到 34 筆 console error、或 support.js 讀不到樣板整頁空白；改處：docs/flow.html、docs/support.js）');
}

// P24：設計規則文件（2026-12-04 第 1 批；2026-12-09 設計交給 user 的工具後改寫）。
// P24a 對齊清單項數：design-language §對齊檢查清單 的 `- [ ] **N` 項數，與各處寫的「N項」（中文數字）相等——
//      清單加項後沒同步，execute-plan / verify-done 照舊字樣只跑前幾項，新加的底線沒人跑。
// P24b 細則檔：design-language 對齊清單與 frontend-test 測試矩陣引用的細則檔都在 design-language/references/（跨 skill 用路徑讀，斷鏈不會報錯只會讀空）。
// P24c 借用來源：任何 skill / agent 檔「來源：」那一行寫的 `owner/repo @sha`，都要在 THIRD_PARTY_NOTICES.md 有同一個 repo 與 commit。
//      反向：NOTICES 出處表以完整路徑點名的 skills/ 底下檔案要有同 repo 與 commit 的「來源：」；程式檔前 15 行另要 SPDX、上游網址、MIT 的 Copyright 行（2026-12-07 補 huashu-design）。
// P24d hand-off：證據欄（每個 scenario 只記有沒有量測、有沒有開圖看）在 frontend-test 產、verify-done 抄、finish-branch PR 範本讀，三端一致。
{
  const bad = [];
  /** 1–99 轉中文數字（六、十、十二、二十三）；比對完整的數字詞，不是單一字元，項數到兩位數也對得上。 */
  const D = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const zh = (k) => (k < 10 ? D[k] : `${k >= 20 ? D[Math.floor(k / 10)] : ''}十${k % 10 ? D[k % 10] : ''}`);
  const dlList = section2(rd('skills/design-language/SKILL.md'), /^## §對齊檢查清單[^\n]*\n/m);
  const items = (dlList.match(/^- \[ \] \*\*/gm) || []).length;
  const word = items > 0 && items < 100 ? zh(items) : String(items);
  const Z = '([零一二三四五六七八九十]+)';
  const countSites = {
    'rules.md §設計語言對齊': [section(rulesMd, /^### §設計語言對齊[^\n]*\n/m), new RegExp(`${Z}項對齊檢查`, 'g')],
    'design-language 描述': [frontmatter(rd('skills/design-language/SKILL.md')), new RegExp(`${Z}項對齊檢查`, 'g')],
    'design-language N/A 出口': [dlList, new RegExp(`N/A 出口（${Z}項通用）`, 'g')],
    'execute-plan': [rd('skills/execute-plan/SKILL.md'), new RegExp(`對齊檢查清單\` ${Z}項`, 'g')],
    'verify-done': [rd('skills/verify-done/SKILL.md'), new RegExp(`對齊檢查清單\` ${Z}項對齊檢查`, 'g')],
    'brainstorm spec 範本': [rd('skills/brainstorm/SKILL.md'), new RegExp(`施工中追加：${Z}項對齊檢查`, 'g')],
    'docs/js/data.js': [rd('docs/js/data.js'), new RegExp(`${Z}項對齊`, 'g')],
  };
  // 自我檢查轉換函式：壞掉時所有比對一起偏，會假綠或全紅
  if (zh(6) !== '六' || zh(10) !== '十' || zh(12) !== '十二' || zh(20) !== '二十' || zh(23) !== '二十三') bad.push('P24 中文數字轉換函式壞了');
  const minHits = { 'execute-plan': 2, 'docs/js/data.js': 2 };
  for (const [k, [text, re]] of Object.entries(countSites)) {
    const got = [...text.matchAll(re)].map((m) => m[1]);
    if (got.length < (minHits[k] || 1)) bad.push(`${k} 找不到「N項對齊」字樣（期望 ${minHits[k] || 1} 處，實際 ${got.length}）`);
    const wrong = got.filter((w) => w !== word);
    if (wrong.length) bad.push(`${k} 寫「${wrong.join('、')}項」，清單實際 ${items} 項（${word}）`);
  }
  if (items < 5) bad.push(`design-language §對齊檢查清單 只有 ${items} 項（至少 5 項：含互動與無障礙底線）`);

  const refDir = 'skills/design-language/references';
  const onDisk = readdirSync(join(REPO, refDir)).filter((f) => f.endsWith('.md'));
  const ftMatrix = section(rd('skills/frontend-test/SKILL.md'), /^## §測試矩陣[^\n]*\n/m);
  for (const [k, seg] of [['design-language 對齊清單', dlList], ['frontend-test 測試矩陣', ftMatrix]]) {
    const refs = [...new Set([...seg.matchAll(/`(?:references\/)?([\w-]+\.md)`/g)].map((m) => m[1]))];
    if (!refs.length) bad.push(`${k} 沒引用任何 design-language 細則檔`);
    const gone = refs.filter((f) => !onDisk.includes(f) && f !== 'THIRD_PARTY_NOTICES.md');   // 來源註記指向 repo 根的聲明檔，不是細則檔
    if (gone.length) bad.push(`${k} 引用的細則檔不存在：${gone.join(', ')}`);
  }

  const notices = exists('THIRD_PARTY_NOTICES.md') ? rd('THIRD_PARTY_NOTICES.md') : '';
  if (!notices) bad.push('缺 THIRD_PARTY_NOTICES.md');
  // skill 附帶的程式（skills/<n>/ 底下遞迴，例 assets/、scripts/）也可能改自他人原始碼，檔頭「來源：」一起掃
  const CODE_EXT = /\.(jsx?|mjs|cjs|tsx?|css|html|py|ps1|sh)$/;
  /** 遞迴列出 rel 目錄底下的程式檔（相對 REPO、以 / 分隔）；跳過 node_modules 與點開頭的目錄或檔。 */
  const walkCode = (rel) => readdirSync(join(REPO, rel), { withFileTypes: true }).flatMap((d) => {
    if (d.name.startsWith('.') || d.name === 'node_modules') return [];
    const p = `${rel}/${d.name}`;
    return d.isDirectory() ? walkCode(p) : (CODE_EXT.test(d.name) ? [p] : []);
  });
  const skillCode = skillDirs.flatMap((n) => walkCode(`skills/${n}`));
  const srcFiles = [...skillDirs.map((s) => `skills/${s}/SKILL.md`), ...refDocs, ...agentFiles.map((f) => `agents/${f}`), ...skillCode];
  // 反向：NOTICES 出處表點名的 skills/ 底下檔案（寫完整路徑的才算），要找得到同 repo 與 commit 的「來源：」行——
  // 正向掃描只比對「有寫的來源行」，來源行被刪掉不會紅。
  // 程式檔另要在前 15 行自帶授權：`SPDX-License-Identifier: <該列授權>`、上游網址、MIT 列再加 Copyright ＋該列著作權人；
  // 不能只指向 NOTICES：design_canvas.jsx 會被整檔 inline 進展示 HTML，檔外的指引在那裡讀不到。
  // 只管 skills/ 底下：repo 根 scripts/ 的量測腳本是參考門檻自寫、不是改自原始碼，不要求檔頭。
  for (const row of notices.split(/\r?\n/).filter((l) => /^\| \[[\w.-]+\/[\w.-]+\]\(/.test(l))) {
    const cols = row.split('|').map((c) => c.trim());
    const repo = cols[1].match(/^\[([\w.-]+\/[\w.-]+)\]/)[1];
    const sha = (cols[2].match(/`([0-9a-f]{7,40})`/) || [])[1];
    const license = cols[3];
    const holders = cols[4].split('、').map((h) => (h.match(/©\s*\d{4}\s+(.+)/) || [])[1]).filter(Boolean);
    const files = [...new Set([...row.matchAll(/`(skills\/[\w./-]+\.(?:md|jsx?|mjs|cjs|tsx?|css|html|py|ps1|sh))`/g)].map((m) => m[1]))];
    if (!sha) { bad.push(`THIRD_PARTY_NOTICES.md ${repo} 列的 commit 欄沒有 sha（反向檢查無從比對）`); continue; }
    if (license === 'MIT' && !holders.length) bad.push(`THIRD_PARTY_NOTICES.md ${repo} 列是 MIT，著作權欄卻沒有「© 年份 著作權人」`);
    for (const f of files) {
      if (!exists(f)) { bad.push(`THIRD_PARTY_NOTICES.md 列的 ${f} 不存在`); continue; }
      const lines = rd(f).split(/\r?\n/);
      const isCode = CODE_EXT.test(f);
      const scope = isCode ? lines.slice(0, 15) : lines;
      if (!scope.some((l) => /來源：/.test(l) && l.includes(repo) && l.includes(`@${sha}`))) bad.push(`${f} ${isCode ? '檔頭（前 15 行）' : ''}沒有「來源：${repo} @${sha}」`);
      if (!isCode) continue;
      if (!scope.some((l) => l.includes(`SPDX-License-Identifier: ${license}`))) bad.push(`${f} 檔頭沒有 SPDX-License-Identifier: ${license}`);
      if (!scope.some((l) => l.includes(`https://github.com/${repo}`))) bad.push(`${f} 檔頭沒有上游網址 https://github.com/${repo}`);
      if (license === 'MIT') for (const h of holders) if (!scope.some((l) => /Copyright/.test(l) && l.includes(h))) bad.push(`${f} 檔頭沒有「Copyright … ${h}」`);
    }
  }
  let cited = 0;
  for (const p of srcFiles) {
    for (const line of rd(p).split(/\r?\n/).filter((l) => /來源：/.test(l))) {
      for (const m of line.matchAll(/([\w.-]+\/[\w.-]+)[ \t]*(?:tag v[\d.]+[^@\n]*?)?@([0-9a-f]{7,40})/g)) {
        cited++;
        const row = notices.split(/\r?\n/).find((l) => l.includes(`[${m[1]}]`));
        if (!row) bad.push(`${p} 引用 ${m[1]}，THIRD_PARTY_NOTICES.md 沒列`);
        else if (!row.includes(m[2])) bad.push(`${p} 引用 ${m[1]} @${m[2]}，THIRD_PARTY_NOTICES.md 寫的 commit 不同`);
      }
    }
  }
  if (cited === 0) bad.push('找不到任何「來源：owner/repo @sha」——檔頭格式變了，本檢查會恆綠');

  const EV = 'scenarios, measured, viewed, viewer, note';
  // frontend-test 的 hand-off 欄位表住在 references/hand-off-state.md（2026-12 瘦身），SKILL.md §hand-off state 只留指向
  const FT_STATE = 'skills/frontend-test/references/hand-off-state.md';
  const ftState = ((exists(FT_STATE) ? rd(FT_STATE) : '').match(/## §hand-off state[\s\S]*?```[\s\S]*?```/) || [''])[0];
  const ftSkill = rd('skills/frontend-test/SKILL.md');
  if (!/^## §hand-off state/m.test(ftSkill) || !ftSkill.includes('references/hand-off-state.md')) bad.push('frontend-test 缺「## §hand-off state」標題或沒指向 references/hand-off-state.md（verify-done 照抄這節）');
  const evBlock = (ftState.match(/^\s+evidence:[^\n]*\n((?:\s{6}[^\n]*\n)+)/m) || ['', ''])[1];
  const evKeys = [...evBlock.matchAll(/^\s+(\w+):/gm)].map((m) => m[1]).join(', ');
  if (evKeys !== EV) bad.push(`frontend-test §hand-off state 的 evidence 欄位是 [${evKeys}]，應為 [${EV}]`);
  if (!vdState.includes(`evidence: {${EV}}`)) bad.push(`verify-done §hand-off state 的 frontend_test 沒照抄 evidence: {${EV}}`);
  if (!/開圖看過 <viewed>\/<scenarios>/.test(fbMd) || !/量測 <measured>\/<scenarios>/.test(fbMd)) bad.push('finish-branch PR 範本的畫面證據沒寫「量測 <measured>/<scenarios>」與「開圖看過 <viewed>/<scenarios>」');
  if (!/沒開圖不准寫通過/.test(ftSkill)) bad.push('frontend-test §證據分級 沒寫「沒開圖不准寫通過」');

  check(`P24 設計規則：對齊清單 ${items} 項與各處「${word}項」一致、跨 skill 細則檔存在、借用來源 ${cited} 處與 THIRD_PARTY_NOTICES 一致、畫面證據欄三端一致`,
    bad.length === 0, bad.join('；') + '（後果：清單加項沒同步會只跑舊項數；細則檔斷鏈沒人讀；來源與聲明對不上違反授權義務；PR 把沒看過的畫面寫成看過；改處：design-language §對齊檢查清單 與各引用處、THIRD_PARTY_NOTICES.md、frontend-test / verify-done / finish-branch hand-off）');
}


// P25：瀏覽器檢查（2026-12-04，第 2 批）。
// P25a page-audit 檢查項 id：腳本 CHECK_IDS、腳本裡寫得出的 id、frontend-test references/page-audit-checks.md 表格（runner §頁面量測 指向它）、fixture expected.json 四處「清單」一致——
//      新增檢查沒寫進 runner 表，runner 不知道 FAIL / WARN 怎麼判；expected.json 沒列，fixture 就不會被要求埋這項缺陷。
//      本契約不開瀏覽器：每項是否真的抓到 broken.html 的缺陷、clean.html 是否零報，要跑 scripts/page-audit-selftest.mjs（需本機有 Playwright），這裡驗不到。
// P25b 注入形狀：兩支注入腳本整檔是「無參數 async 箭頭函式」（browser_evaluate 不能傳參數；改成有參數或改成陳述式，runner 貼上去就壞）。
// P25c 功能清單比對：diffInventory 對瀏覽器實際擷取的兩份 fixture JSON 跑，結果與 expected.json 相等（少連結、少欄位 FAIL；改名 WARN；新增 INFO）；
//      expected.json inventory_cases 的手寫小案例（同文字標題少一個、同名 radio 的 label）逐一相等。這段是純 node，真的有跑。
// P25f base 檔名：frontend-test 記 base、runner 找 base、execute-plan 指向的檔名都是 `<頁名>-<WxH>.json`——三處對不上，比對會一直找不到 base；
//      頁名規則要跳脫分隔字元（不同網址不撞名）；runner 自己的輸出檔名另帶 scenario（同頁同視口兩個 scenario 不互相覆蓋）。
// P25d hand-off：page_audit / inventory_diff 由 frontend-test 產、verify-done 抄、finish-branch 讀；ui_review 四值由 request-review 產、finish-branch 讀、receive-review 讀輪數。
// P25e 介面：rules.md §Tier 表 T2 / T3 review 欄、request-review §畫面審查 錨點；文件引用的三支腳本存在；腳本檔頭的參考來源都在 THIRD_PARTY_NOTICES.md。
{
  const bad = [];
  const FX = 'scripts/test-fixtures/page-audit/';
  const pa = exists('scripts/page-audit.js') ? rd('scripts/page-audit.js') : '';
  const pi = exists('scripts/page-inventory.js') ? rd('scripts/page-inventory.js') : '';
  let ids = [];
  try { ids = JSON.parse(((pa.match(/const CHECK_IDS = (\[[^\]]*\])/) || [])[1] || '[]').replace(/'/g, '"')); } catch (e) { bad.push(`page-audit.js CHECK_IDS 解析失敗：${e.message}`); }
  if (ids.length < 20) bad.push(`page-audit.js CHECK_IDS 只有 ${ids.length} 項（第 2 批起 21 項）`);
  const emitted = new Set([...pa.matchAll(/add\('([a-z0-9-]+)'/g)].map((m) => m[1]));
  const gated = new Set([...pa.matchAll(/on\('([a-z0-9-]+)'\)/g)].map((m) => m[1]));
  const stray = [...new Set([...emitted, ...gated])].filter((x) => !ids.includes(x));
  const dead = ids.filter((x) => !emitted.has(x));
  if (stray.length) bad.push(`page-audit.js 產出 / 開關了不在 CHECK_IDS 的 id：${stray.join(', ')}`);
  if (dead.length) bad.push(`CHECK_IDS 有 id 腳本從不產出：${dead.join(', ')}`);
  // 檢查項表住在 frontend-test/references/page-audit-checks.md（2026-12 瘦身），runner §頁面量測 要指向它
  const AUDIT_CHECKS = 'skills/frontend-test/references/page-audit-checks.md';
  const runnerSec = exists(AUDIT_CHECKS) ? rd(AUDIT_CHECKS) : '';
  if (!section(rd('agents/frontend-e2e-runner.md'), /^## §頁面量測[^\n]*\n/m).includes('references/page-audit-checks.md')) bad.push('runner §頁面量測 沒指向 references/page-audit-checks.md');
  const tableIds = [...runnerSec.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((m) => m[1]);
  const notInTable = ids.filter((x) => !tableIds.includes(x)), notInScript = tableIds.filter((x) => !ids.includes(x));
  if (notInTable.length || notInScript.length) bad.push(`${AUDIT_CHECKS} 表格與 CHECK_IDS 不一致：表缺 [${notInTable.join(', ')}] 表多 [${notInScript.join(', ')}]`);
  const fxFiles = ['broken.html', 'clean.html', 'inventory-before.html', 'inventory-after.html', 'inventory-before.json', 'inventory-after.json', 'expected.json', 'smooth-scroll.html', 'app-cards.html', 'app-shell.html', 'shift-before.html', 'shift-after.html'];
  const fxMissing = fxFiles.filter((f) => !exists(FX + f));
  if (fxMissing.length) bad.push(`缺 fixture：${fxMissing.join(', ')}`);
  let expected = null;
  try { expected = JSON.parse(rd(FX + 'expected.json')); } catch (e) { bad.push(`expected.json 讀不到：${e.message}`); }
  if (expected) {
    const b = [...expected.broken].sort().join(','), c = [...ids].sort().join(',');
    if (b !== c) bad.push(`expected.json broken 清單與 CHECK_IDS 不同（broken.html 要每項都埋一個缺陷）：${b} ≠ ${c}`);
    if (!Array.isArray(expected.clean) || expected.clean.length) bad.push('expected.json clean 應為空陣列（clean.html 零 FAIL 零 WARN）');
    for (const t of expected.broken_targets || []) if (!ids.includes(t.id) || !t.contains) bad.push(`expected.json broken_targets 有不合法項：${JSON.stringify(t)}`);
    // 回歸小頁：試跑踩到的漏量 / 誤報（平滑捲動、後台卡片、內部捲動容器）每頁都要有「照抓」的反面案例，id 要是真的檢查項
    const rp = expected.regress_pages || [];
    if (rp.length < 3) bad.push(`expected.json regress_pages 只有 ${rp.length} 頁（平滑捲動、後台卡片、內部捲動容器）`);
    for (const x of rp) {
      if (!exists(FX + x.page)) bad.push(`expected.json regress_pages 的 ${x.page} 不存在`);
      if (!(x.must || []).length) bad.push(`expected.json regress_pages ${x.page} 沒有 must（原本正確的行為要維持）`);
      for (const t of [...(x.must || []), ...(x.forbid || []), ...(x.skipped_forbid || [])]) if (!ids.includes(t.id) || !t.contains || !t.why) bad.push(`expected.json regress_pages ${x.page} 有不合法項：${JSON.stringify(t)}`);
    }
    for (const x of expected.baseline_pairs || []) if (!exists(FX + x.before) || !exists(FX + x.after)) bad.push(`expected.json baseline_pairs 的 ${x.before} / ${x.after} 不存在`);
  }

  for (const [name, src] of [['page-audit.js', pa], ['page-inventory.js', pi]]) {
    const body = src.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '');
    let fn = null;
    try { fn = new Function(`return (${src})`)(); } catch (e) { bad.push(`${name} 不是合法的函式運算式：${e.message}`); }
    if (fn && (fn.constructor.name !== 'AsyncFunction' || fn.length !== 0 || !/^async \(\) => \{/.test(body))) bad.push(`${name} 必須整檔是無參數 async 箭頭函式（檔頭註解之後緊接 async () => {）`);
  }

  if (expected && expected.inventory) {
    try {
      const { diffInventory, pageName, safeSlug } = await import('./page-inventory-diff.mjs');
      // 頁名 / 安全名：只含 a-z0-9 與 -；路徑分隔、查詢字串不同不撞名；結尾 / 等於 /index
      const names = ['/', '/index', '/products/list.html', '/products_list.html', '/search?cat=a', '/search?cat=b', '/index.html', '/docs/', '/docs/index.html', '/myindex.html', '/?x=1', '/index.html?x=1'].map((u) => pageName(`http://localhost:5173${u}`));
      // CLI 只收完整網址：Git Bash 改寫過的 Windows 路徑、只給路徑、不合法網址都要 exit 2（用法錯），不能算出錯的名字或變成代表「少了東西」的 1
      const { spawnSync: run25 } = await import('node:child_process');
      for (const [arg, want] of [['http://localhost:5173/products/list.html', 0], ['C:/Program Files/Git/products/list.html', 2], ['/products/list.html', 2], ['http://[bad', 2]]) {
        const rr = run25(process.execPath, [join(REPO, 'scripts/page-inventory-diff.mjs'), '--page-name', arg], { encoding: 'utf8' });
        if (rr.status !== want) bad.push(`page-inventory-diff.mjs --page-name ${arg} 應 exit ${want}，得到 ${rr.status}（${(rr.stdout + rr.stderr).trim().slice(0, 80)}）`);
      }
      if (!names.every((n) => /^[a-z0-9-]+$/.test(n)) || !/^[a-z0-9-]+$/.test(safeSlug('登入 / 錯誤 100%'))) bad.push(`頁名 / 安全名含 a-z0-9- 以外的字元：${names.join(' ')}`);
      if (names[0] !== names[1] || names[2] === names[3] || names[4] === names[5] || names[6] !== names[0] || names[7] !== names[8] || names[7] === names[0] || names[9] === names[0] || names[10] !== names[11] || names[10] === names[0]) bad.push(`pageName 正規化不對：/、/index、/index.html 要同名；/docs/ 要等於 /docs/index.html 但不等於 /；/myindex.html ≠ /；/?x=1 要等於 /index.html?x=1、不等於 /；/products/list.html ≠ /products_list.html、?cat=a ≠ ?cat=b（得到 ${names.join(' ')}）`);
      const r = diffInventory(JSON.parse(rd(FX + 'inventory-before.json')), JSON.parse(rd(FX + 'inventory-after.json')));
      for (const lvl of ['fail', 'warn', 'info']) {
        const got = r[lvl].map((x) => `${x.kind} ${x.key}`).sort().join(' / '), want = [...expected.inventory[lvl]].sort().join(' / ');
        if (got !== want) bad.push(`diffInventory ${lvl} 不符：得到 [${got}]，期望 [${want}]`);
      }
      const same = diffInventory(JSON.parse(rd(FX + 'inventory-before.json')), JSON.parse(rd(FX + 'inventory-before.json')));
      if (same.fail.length + same.warn.length + same.info.length) bad.push('diffInventory 同一份清單自比應為零差異');
      if (!(expected.inventory_cases || []).length) bad.push('expected.json 缺 inventory_cases（標題層級、同名欄位 label 的小案例）');
      for (const c of expected.inventory_cases || []) {
        const r2 = diffInventory(c.before, c.after);
        for (const lvl of ['fail', 'warn', 'info']) {
          const got = r2[lvl].map((x) => `${x.kind} ${x.key}`).sort().join(' / '), want = [...(c[lvl] || [])].sort().join(' / ');
          if (got !== want) bad.push(`diffInventory 案例「${c.name}」${lvl} 不符：得到 [${got}]，期望 [${want}]`);
        }
      }
    } catch (e) { bad.push(`page-inventory-diff.mjs 載入或執行失敗：${e.message}`); }
  }

  // P25g 基準比對：expected.json baseline_cases 逐案跑 compareBaseline（新 FAIL 擋、既有不擋、修好有回報、數值變了 key 不變、
  //      沒跑 / 被豁免不算修好、截斷與視口不同拒比），再挑三案從 CLI 跑、核對 exit code（0 / 1 / 2）。純 node，真的有跑。
  //      list_caps：page-audit.js 的 LIST_CAP 與 expected.json 一致（selftest 用 expected 驗瀏覽器結果，兩邊不同步就驗錯數字）。
  let baseCases = 0;
  if (expected) {
    const cases = expected.baseline_cases || [];
    baseCases = cases.length;
    if (cases.length < 10) bad.push(`expected.json baseline_cases 只有 ${cases.length} 案（新 / 既有 / 修好 / 數值變動 / 沒跑 / 豁免 / 截斷 / 視口，正反兩面都要）`);
    try {
      const { compareBaseline } = await import('./page-audit-baseline.mjs');
      const keys = (xs) => (xs || []).map((x) => `${x.id} | ${x.target}`).sort().join(' / ');
      for (const c of cases) {
        let r = null, err = null;
        try { r = compareBaseline(c.baseline, c.current); } catch (e) { err = e; }
        if (c.error) { if (!err || !err.message.includes(c.error)) bad.push(`基準比對案例「${c.name}」應拒比（訊息含「${c.error}」），得到 ${err ? err.message : '正常結果'}`); continue; }
        if (err) { bad.push(`基準比對案例「${c.name}」丟錯：${err.message}`); continue; }
        for (const k of ['new', 'existing', 'fixed', 'unchecked']) {
          const got = keys(r[k]), want = [...(c[k] || [])].sort().join(' / ');
          if (got !== want) bad.push(`基準比對案例「${c.name}」${k} 不符：得到 [${got}]，期望 [${want}]`);
        }
        const flagged = keys(r.fixed.filter((x) => x.maybe_unmeasured)), wantFlag = [...(c.fixed_maybe_unmeasured || [])].sort().join(' / ');
        if (flagged !== wantFlag) bad.push(`基準比對案例「${c.name}」修好但可能只是沒量到的附註不符：得到 [${flagged}]，期望 [${wantFlag}]`);
        // 警告（例：基準是舊版 page-audit 量的）：案例沒列就必須沒有，列了就要逐條含指定字串
        const warns = r.warnings || [], wantWarn = c.warnings || [];
        if (warns.length !== wantWarn.length || !wantWarn.every((w, i) => String(warns[i]).includes(w))) bad.push(`基準比對案例「${c.name}」warnings 不符：得到 [${warns.join(' / ')}]，期望含 [${wantWarn.join(' / ')}]`);
      }
      const { spawnSync: runG } = await import('node:child_process');
      const { mkdtempSync, writeFileSync: wG, rmSync } = await import('node:fs');
      const { tmpdir } = await import('node:os');
      const dir = mkdtempSync(join(tmpdir(), 'p25g-'));
      try {
        for (const c of cases.filter((x) => typeof x.exit === 'number')) {
          const bf = join(dir, 'b.json'), cf = join(dir, 'c.json');
          wG(bf, JSON.stringify(c.baseline)); wG(cf, JSON.stringify(c.current));
          const rr = runG(process.execPath, [join(REPO, 'scripts/page-audit-baseline.mjs'), bf, cf], { encoding: 'utf8' });
          if (rr.status !== c.exit) bad.push(`page-audit-baseline.mjs 案例「${c.name}」應 exit ${c.exit}，得到 ${rr.status}（${(rr.stdout + rr.stderr).trim().slice(-80)}）`);
          for (const w of c.warnings || []) if (!rr.stdout.includes(w)) bad.push(`page-audit-baseline.mjs 案例「${c.name}」的 CLI 輸出沒印警告「${w}」`);
        }
        const usage = runG(process.execPath, [join(REPO, 'scripts/page-audit-baseline.mjs'), join(dir, 'nope.json')], { encoding: 'utf8' });
        if (usage.status !== 2) bad.push(`page-audit-baseline.mjs 少給一個檔應 exit 2（用法錯），得到 ${usage.status}`);
        // 從連結路徑執行（Windows junction / 其他平台 symlink 指向 scripts/）：Node 把 import.meta.url 解成實體路徑、argv[1] 留連結路徑，
        // 進入判斷沒先 realpath 兩邊就對不上，main() 不跑、exit 0——基準比對會變成「沒有新 FAIL」
        const { symlinkSync } = await import('node:fs');
        const link = join(dir, 'linked-scripts');
        let linked = false; try { symlinkSync(join(REPO, 'scripts'), link, 'junction'); linked = true; } catch (e) { bad.push(`建不了指向 scripts/ 的連結，無法驗連結路徑執行：${e.message}`); }
        if (linked) {
          const nf = cases.find((x) => x.exit === 1);
          if (nf) {
            const bf = join(dir, 'b.json'), cf = join(dir, 'c.json');
            wG(bf, JSON.stringify(nf.baseline)); wG(cf, JSON.stringify(nf.current));
            const rl = runG(process.execPath, [join(link, 'page-audit-baseline.mjs'), bf, cf], { encoding: 'utf8' });
            if (rl.status !== 1 || !rl.stdout.includes('NEW')) bad.push(`從連結路徑執行 page-audit-baseline.mjs 案例「${nf.name}」應 exit 1 並列出 NEW，得到 exit ${rl.status}、輸出 ${rl.stdout.length} 字（CLI 沒跑等於回報沒有新 FAIL）`);
          }
          const ri = runG(process.execPath, [join(link, 'page-inventory-diff.mjs'), '--slug', 'abc'], { encoding: 'utf8' });
          if (ri.status !== 0 || !/^abc-[0-9a-f]{8}\s*$/.test(ri.stdout)) bad.push(`從連結路徑執行 page-inventory-diff.mjs --slug abc 應印出 abc-<8 碼>，得到 exit ${ri.status}、輸出「${ri.stdout.trim()}」`);
        }
      } finally { rmSync(dir, { recursive: true, force: true }); }
    } catch (e) { bad.push(`page-audit-baseline.mjs 載入或執行失敗：${e.message}`); }
    let caps = {};
    try { caps = JSON.parse(((pa.match(/const LIST_CAP = (\{[^}]*\})/) || [])[1] || '{}').replace(/'/g, '"')); } catch (e) { bad.push(`page-audit.js LIST_CAP 解析失敗：${e.message}`); }
    const wantCaps = Object.fromEntries(Object.entries(expected.list_caps || {}).map(([k, v]) => [k, v.cap]));
    if (JSON.stringify(caps) !== JSON.stringify(wantCaps)) bad.push(`page-audit.js LIST_CAP ${JSON.stringify(caps)} 與 expected.json list_caps ${JSON.stringify(wantCaps)} 不一致`);
  }

  const ftMd = rd('skills/frontend-test/SKILL.md'), rrMd2 = rd('skills/request-review/SKILL.md'), rvMd = rd('skills/receive-review/SKILL.md');
  const ftState2 = ((exists('skills/frontend-test/references/hand-off-state.md') ? rd('skills/frontend-test/references/hand-off-state.md') : '').match(/## §hand-off state[\s\S]*?```[\s\S]*?```/) || [''])[0];
  for (const k of ['page_audit:', 'inventory_diff:']) if (!ftState2.includes(k)) bad.push(`frontend-test §hand-off state 缺 ${k}`);
  for (const k of ['page_audit:', 'inventory_diff:']) if (!vdState.includes(k)) bad.push(`verify-done §hand-off state 沒抄 ${k}`);
  for (const k of ['state.frontend_test.page_audit', 'state.frontend_test.inventory_diff', 'state.ui_review']) if (!fbMd.includes(k)) bad.push(`finish-branch PR 範本沒讀 ${k}`);
  const VERDICT = 'ship | fix | rebuild | recapture';
  const rrState = (rrMd2.match(/## §hand-off state[\s\S]*?```[\s\S]*?```/) || [''])[0];
  if (!rrState.includes(`verdict: ${VERDICT}`)) bad.push(`request-review §hand-off state 沒有 ui_review.verdict: ${VERDICT}`);
  if (!fbMd.includes(VERDICT)) bad.push(`finish-branch PR 範本的畫面審查欄與 ${VERDICT} 不一致`);
  if (!rvMd.includes('state.ui_review.rounds')) bad.push('receive-review 沒讀 state.ui_review.rounds（修完只再評一輪的計數）');
  if (!/^## §畫面審查$/m.test(rrMd2)) bad.push('request-review 缺「## §畫面審查」標題（rules.md 與 receive-review 用這個錨點）');
  for (const [k, row] of [['T2', tierT2], ['T3', tierT3]]) if (!/UI 審查 subagent/.test(tierCol(row, 6))) bad.push(`rules.md §Tier 表 ${k} review 欄沒寫畫面改動的 UI 審查 subagent`);
  for (const [doc, text] of [['frontend-test', ftMd], ['frontend-e2e-runner', rd('agents/frontend-e2e-runner.md')], ['execute-plan', exMd]]) {
    for (const m of new Set([...text.matchAll(/scripts\/(page-[\w-]+\.m?js)/g)].map((x) => x[1]))) if (!exists(`scripts/${m}`)) bad.push(`${doc} 引用的 scripts/${m} 不存在`);
  }
  const BASE_NAME = '<頁名>-<WxH>.json';
  const runnerInv = section(rd('agents/frontend-e2e-runner.md'), /^## §功能清單[^\n]*\n/m);
  for (const [doc, text] of [['frontend-test §頁面量測與功能比對', section2(ftMd, /^## §頁面量測與功能比對[^\n]*\n/m)], ['frontend-e2e-runner §功能清單', runnerInv], ['execute-plan', exMd]]) {
    if (!text.includes(BASE_NAME)) bad.push(`${doc} 沒寫 base 檔名 ${BASE_NAME}（三處要同一個名字，runner 才找得到 base）`);
  }
  if (/同 scenario、同視口的 base/.test(runnerInv)) bad.push('runner §功能清單 仍用 scenario 找 base；base 是依 <頁名>-<WxH> 存的');
  // runner 自己的輸出放在共用的 output_dir：檔名要帶 scenario，同一頁同視口的兩個 scenario 才不會互相蓋掉證據
  for (const out of ['inventory-<scenario 安全名>-<頁名>-<WxH>.json', 'inventory-diff-<scenario 安全名>-<頁名>-<WxH>.txt']) if (!runnerInv.includes(out)) bad.push(`runner §功能清單 輸出檔名要是 ${out}（帶 scenario 安全名，避免互相覆蓋、檔名不含 / % 空白）`);
  const baseLine = runnerInv.split(/\r?\n/).find((l) => l.includes('<inventory_base_dir>/')) || '';
  if (!baseLine) bad.push('runner §功能清單 找不到寫 base 路徑（<inventory_base_dir>/…）的那一步');
  else if (/<scenario/.test(baseLine.slice(0, baseLine.indexOf('Bash') > 0 ? baseLine.indexOf('Bash') : undefined))) bad.push('runner 找 base 的路徑不可含 <scenario>：base 是依 <頁名>-<WxH> 記的，跟 scenario 無關');
  if (!/--page-name/.test(section2(ftMd, /^## §頁面量測與功能比對[^\n]*\n/m))) bad.push('frontend-test 頁名要用 page-inventory-diff.mjs --page-name 算（安全字元＋雜湊，不同網址不撞名）');
  // P25h 既有問題基準：位置（入版控的 docs/reference/）與檔名在記的人（frontend-test、execute-plan）和找的人（runner）一致；
  //      「更新只能由人明確要求」寫在「禁止為過關而改」那段；hand-off 新欄位 frontend-test 產、verify-done 抄、finish-branch 讀
  const BASELINE_DIR = 'docs/reference/page-audit-baseline/';
  const ftAudit = section2(ftMd, /^## §頁面量測與功能比對[^\n]*\n/m), runnerAudit = section(rd('agents/frontend-e2e-runner.md'), /^## §頁面量測[^\n]*\n/m);
  for (const [doc, text] of [['frontend-test §頁面量測與功能比對', ftAudit], ['execute-plan', exMd]]) {
    if (!text.includes(BASELINE_DIR + BASE_NAME)) bad.push(`${doc} 沒寫基準路徑 ${BASELINE_DIR}${BASE_NAME}（記的人與 runner 找的名字要一樣，且要在入版控的目錄）`);
  }
  if (!ftMd.includes(`audit_baseline_dir: <${BASELINE_DIR}`)) bad.push(`frontend-test §Dispatch 沒把 audit_baseline_dir 指向 ${BASELINE_DIR}`);
  if (!runnerAudit.includes('<audit_baseline_dir>/' + BASE_NAME) || !runnerAudit.includes('<baseline_script>')) bad.push(`runner §頁面量測 沒寫依 <audit_baseline_dir>/${BASE_NAME} 找基準、用 <baseline_script> 比對`);
  const noGaming = (ftMd.match(/^\*\*禁止為過關而改\*\*[^\n]*/m) || [''])[0];
  if (!/基準/.test(noGaming) || !/更新只能由人明確要求/.test(noGaming)) bad.push('frontend-test「禁止為過關而改」沒寫明自己動 page-audit 基準算造假、更新只能由人明確要求');
  for (const k of ['new_fail:', 'existing_fail:', 'fixed:', 'baseline_created:', 'baseline_update_request:']) if (!ftState2.includes(k)) bad.push(`frontend-test §hand-off state 的 page_audit 缺 ${k}`);
  if (!/page_audit: \{[^}]*new_fail, existing_fail, fixed, baseline_created, baseline_update_request\}/.test(vdState)) bad.push('verify-done §hand-off state 的 page_audit 沒抄 new_fail / existing_fail / fixed / baseline_created / baseline_update_request');
  if (!/頁面量測 FAIL <n>（新 <n> \/ 既有 <n>/.test(fbMd)) bad.push('finish-branch PR 範本的頁面量測沒分新 / 既有');
  // 派工前核對要含 working tree（沒 commit 的覆寫）與未追蹤的新檔，新增的要對 baseline_created 與量測版本（measured_at）
  // 既有問題基準、記 base、派工前核對的細則住在 references/page-baseline.md（2026-12 瘦身），SKILL.md §頁面量測與功能比對 要指向它
  const FT_BASE = 'skills/frontend-test/references/page-baseline.md';
  if (!ftAudit.includes('references/page-baseline.md')) bad.push('frontend-test §頁面量測與功能比對 沒指向 references/page-baseline.md');
  const ftBase = ((exists(FT_BASE) ? rd(FT_BASE) : '').match(/^\*\*既有問題的基準[\s\S]*?(?=^\*\*改版前記 base)/m) || [''])[0];
  if (!ftBase.includes(`git diff --name-status <base> -- ${BASELINE_DIR}`) || ftBase.includes(`<base>...HEAD -- ${BASELINE_DIR}`)) bad.push(`frontend-test 派工前核對基準要用 git diff --name-status <base> -- ${BASELINE_DIR}（含 working tree；<base>...HEAD 抓不到沒 commit 的覆寫）`);
  if (!ftBase.includes(`git ls-files --others --exclude-standard -- ${BASELINE_DIR}`)) bad.push('frontend-test 派工前核對沒查未追蹤的新基準檔（git diff 看不到 untracked）');
  if (!/baseline_created[\s\S]*measured_at/.test(ftBase) || !/baseline_created: \[\{[^}]*\bmeasured_at\b/.test(ftState2))bad.push('frontend-test 新增的基準檔要對 baseline_created 清單與 measured_at（量的是不是還沒改過畫面的版本），hand-off 要有 measured_at');
  // 建基準與 runner 同一種量法、視口寬高完全相同；maxPerCheck 有基準時一律蓋成 100000（專案 audit_config 自帶的也蓋掉）
  if (!/browser_resize/.test(ftBase) || !/寬高完全相同/.test(ftBase) || !/寬高完全相同/.test(runnerAudit)) bad.push('建基準要寫明用和 runner 相同的量法（Playwright MCP＋browser_resize），比對要求寬高完全相同（frontend-test 與 runner 都要寫）');
  for (const [doc, text] of [['runner §頁面量測', runnerAudit], ['frontend-test', ftMd], ['execute-plan', exMd]]) {
    if (!text.includes('maxPerCheck: 100000')) bad.push(`${doc} 沒把有基準時的 maxPerCheck 寫成 100000`);
    if (/maxPerCheck: 1000(?!0)/.test(text)) bad.push(`${doc} 還留著 maxPerCheck: 1000`);
  }
  if (!/蓋掉/.test(runnerAudit.split(/\r?\n/).find((l) => l.includes('maxPerCheck: 100000')) || '')) bad.push('runner §頁面量測 沒寫 maxPerCheck: 100000 會蓋掉 audit_config 自帶的值');
  if (!/^ \* 回傳 \{[^}]*\bchecks\b/m.test(pa)) bad.push('page-audit.js 檔頭的回傳形狀沒列 checks（基準比對靠它判斷這次有沒有跑該項）');
  const notices2 = exists('THIRD_PARTY_NOTICES.md') ? rd('THIRD_PARTY_NOTICES.md') : '';
  let cited2 = 0;
  for (const f of ['scripts/page-audit.js', 'scripts/page-inventory.js', 'scripts/page-inventory-diff.mjs']) {
    const head = ((exists(f) ? rd(f) : '').match(/^\/\*\*[\s\S]*?\*\//) || [''])[0];
    for (const m of head.matchAll(/([\w.-]+\/[\w.-]+) @([0-9a-f]{7,40})/g)) {
      cited2++;
      const row = notices2.split(/\r?\n/).find((l) => l.includes(`[${m[1]}]`));
      if (!row) bad.push(`${f} 參考 ${m[1]}，THIRD_PARTY_NOTICES.md 沒列`);
      else if (!row.includes(m[2])) bad.push(`${f} 參考 ${m[1]} @${m[2]}，THIRD_PARTY_NOTICES.md 的 commit 不同`);
      else if (!row.includes(f.replace('scripts/', ''))) bad.push(`THIRD_PARTY_NOTICES.md 的 ${m[1]} 列沒寫用在 ${f}`);
    }
  }
  if (cited2 === 0) bad.push('三支腳本檔頭找不到任何「owner/repo @sha」參考來源');

  check(`P25 瀏覽器檢查（只守結構，不開瀏覽器）：page-audit ${ids.length} 項 id 在腳本 / 檢查項表 / fixture 清單一致、兩支注入腳本為無參數 async 函式、功能清單比對對 fixture 與 ${(expected && expected.inventory_cases || []).length} 個小案例結果正確、基準比對 ${baseCases} 案與 CLI exit code 正確、base 與基準檔名一致、page_audit / inventory_diff / ui_review hand-off 三端一致、腳本參考來源 ${cited2} 處與聲明一致`,
    bad.length === 0, bad.join('；') + '（後果：runner 不知道新檢查怎麼判、fixture 沒要求埋的缺陷沒人驗、base 檔名不一致時比對永遠找不到 base、腳本形狀不對 runner 貼上就壞、比對少了東西卻報通過、PR 漏寫量測與審查結果、授權聲明漏列；改處：scripts/page-audit.js CHECK_IDS / LIST_CAP 與 skills/frontend-test/references/page-audit-checks.md、scripts/test-fixtures/page-audit/、scripts/page-inventory-diff.mjs、scripts/page-audit-baseline.mjs、frontend-test / verify-done / finish-branch / request-review / receive-review hand-off、rules.md §Tier 表、THIRD_PARTY_NOTICES.md）');
}


// P26：寫死值掃描（2026-12-04 第 3 批；2026-12-09 拿掉設計配方）。
// P26a 掃描器：spawn scripts/hardcoded-values-selftest.mjs（純 node ＋ git，在暫存 repo 跑 fixture 兩次 commit 與未追蹤檔），要 ALL PASS——
//      掃描器的畫面檔判斷直接呼叫 scripts/screen-file-detect.mjs 的 judge（P11 守的唯一實作）；selftest 守「沒有第二份規則」與逐檔判得一樣，
//      判定器規則改了，fixture 的「該報 / 不該報」會對不上。
// P26b 接線：design-language §對齊檢查清單、execute-plan §前端檔處理、verify-done §寫死值掃描 三處都寫得出腳本名；
//      verify-done 產 verify_results.hardcoded_values、finish-branch PR 模板讀——兩端欄位名對不上，PR 就漏寫留下了哪些寫死值。
//      沒有 token 來源的 no_token_source / record_only（2026-12-07）：腳本 JSON、verify-done hand-off、PR 模板三端同名。
//      「可以建立 token 檔」提醒整個 branch 轉告一次（#115 試跑）：design-language / execute-plan / verify-done 寫同一句與同一個去重記號。
// P26c §照設計稿施工 錨點在 design-language，execute-plan 指得到。
// P26d 來源：掃描器檔頭的參考來源都在 THIRD_PARTY_NOTICES.md、且那一列寫了用在 hardcoded-values.mjs。
{
  const bad = [];
  const hv = 'scripts/hardcoded-values.mjs';
  if (!exists(hv) || !exists('scripts/hardcoded-values-selftest.mjs')) bad.push('缺 scripts/hardcoded-values.mjs 或其 selftest');
  else {
    const st = spawnSync(process.execPath, [join(REPO, 'scripts/hardcoded-values-selftest.mjs')], { encoding: 'utf8', cwd: REPO, timeout: 120000 });
    if (st.status !== 0 || !/ALL PASS/.test(st.stdout || '')) {
      const fails = String(st.stdout || '').split(/\r?\n/).filter((l) => /^FAIL/.test(l)).slice(0, 3).join(' / ');
      bad.push(`hardcoded-values-selftest 沒過（exit ${st.status}）：${fails || String(st.stderr || '').split(/\r?\n/)[0]}`);
    }
  }
  const dlMd = rd('skills/design-language/SKILL.md');
  const exMd2 = rd('skills/execute-plan/SKILL.md'), vdMd = rd('skills/verify-done/SKILL.md'), fbMd = rd('skills/finish-branch/SKILL.md');
  // 2026-12-08 瘦身：命中處置搬到 verify-done/references/hardcoded-values.md；§寫死值掃描 要指得到它，接線與轉告句在「本節＋細則檔」裡找
  const VD_HV_REF = 'skills/verify-done/references/hardcoded-values.md', vdHvRef = exists(VD_HV_REF) ? rd(VD_HV_REF) : '';
  const vdHvSec = section2(vdMd, /^## §寫死值掃描[^\n]*\n/m);
  const wired = {
    'design-language §對齊檢查清單': section2(dlMd, /^## §對齊檢查清單[^\n]*\n/m),
    'execute-plan §前端檔處理': section2(exMd2, /^## §前端檔處理[^\n]*\n/m),
    'verify-done §寫死值掃描': vdHvSec && (vdHvSec.includes('references/hardcoded-values.md') ? vdHvSec + vdHvRef : vdHvSec),
  };
  for (const [k, text] of Object.entries(wired)) if (!text) bad.push(`找不到 ${k} 這節`); else if (!text.includes('hardcoded-values.mjs')) bad.push(`${k} 沒寫 hardcoded-values.mjs（接線斷了：這一關不會跑掃描）`);
  if (!/^\s+hardcoded_values: \{ran: /m.test(section2(vdMd, /^## §hand-off state[^\n]*\n/m))) bad.push('verify-done §hand-off state 缺 verify_results.hardcoded_values');
  if (!fbMd.includes('state.verify_results.hardcoded_values')) bad.push('finish-branch PR 模板沒讀 state.verify_results.hardcoded_values');
  // 讀不到的畫面檔：verify-done 寫進 hardcoded_values.unreadable_screen、PR 模板抄出來——一端改名，PR 就漏寫哪些檔沒掃
  if (!/^\s+hardcoded_values: \{[^\n]*unreadable_screen: \[/m.test(section2(vdMd, /^## §hand-off state[^\n]*\n/m))) bad.push('verify-done hardcoded_values 缺 unreadable_screen 欄位');
  if (!fbMd.includes('`unreadable_screen`')) bad.push('finish-branch PR 模板沒抄 hardcoded_values.unreadable_screen');
  // 沒有 token 來源、只記錄（2026-12-07 收假決定）：腳本 JSON 的 no_token_source / record_only → verify-done hand-off 同名欄位 → PR 模板抄 record_only。
  // 一端改名，PR 就把只記錄的命中寫成 0，或把「沒 token 只記錄」誤寫成掃完乾淨
  for (const f of ['no_token_source', 'record_only']) {
    if (!new RegExp(`^\\s+hardcoded_values: \\{[^\\n]*\\b${f}: `, 'm').test(section2(vdMd, /^## §hand-off state[^\n]*\n/m))) bad.push(`verify-done hardcoded_values 缺 ${f} 欄位`);
    if (!(exists(hv) && rd(hv).includes(`${f}:`))) bad.push(`${hv} 的 JSON 沒有 ${f}（verify-done 照同名欄位抄）`);
  }
  if (!fbMd.includes('`record_only`')) bad.push('finish-branch PR 模板沒抄 hardcoded_values.record_only');
  // verify-done 寫的「沒有畫面檔」那句要真的是腳本會印的字（第 3 批審查：文件寫一句、腳本印另一句，照文件判讀的人對不上）
  for (const phrase of ['寫死值掃描：沒有畫面檔', '個畫面檔讀不到、沒掃', '沒有 token 來源、只記錄']) {
    if (!(vdMd + vdHvRef).includes(phrase) || !(exists(hv) && rd(hv).includes(phrase))) bad.push(`verify-done 與 hardcoded-values.mjs 要寫同一句「${phrase}」`);
  }
  // 「可以建立 token 檔」的提醒：腳本每次執行都印，轉告 user 是整個 branch 一次（#115 試跑：每個 task 都轉告一次）。
  // 三處呼叫端寫同一句、同一個去重記號，一處改掉就會回到每次轉告
  // design-language 的處置細則 2026-12-08 搬到 references/no-token-source.md：§對齊檢查清單 留同一句並指向它，細則檔也要寫同一句與同一個記號
  const DL_NT = 'skills/design-language/references/no-token-source.md';
  if (!(wired['design-language §對齊檢查清單'] || '').includes('references/no-token-source.md')) bad.push('design-language §對齊檢查清單 沒指向 references/no-token-source.md（沒有 token 來源時的處置沒人讀）');
  for (const [k, text] of [['design-language §對齊檢查清單', wired['design-language §對齊檢查清單']], [DL_NT, exists(DL_NT) ? rd(DL_NT) : ''], ['execute-plan §前端檔處理', wired['execute-plan §前端檔處理']], ['verify-done §寫死值掃描', wired['verify-done §寫死值掃描']]]) {
    for (const phrase of ['整個 branch 只轉告 user 一次', '已轉告：可以建立 token 檔']) if (!(text || '').includes(phrase)) bad.push(`${k} 沒寫「${phrase}」（token 檔提醒會每個 task 轉告一次）`);
  }
  // P26c
  if (!/^## §照設計稿施工\s*$/m.test(dlMd)) bad.push('design-language 缺 ## §照設計稿施工');
  if (!/design-language` §照設計稿施工/.test(exMd2)) bad.push('execute-plan 沒指向 design-language §照設計稿施工');
  // P26d
  const notices3 = exists('THIRD_PARTY_NOTICES.md') ? rd('THIRD_PARTY_NOTICES.md') : '';
  const head3 = ((exists(hv) ? rd(hv) : '').match(/^\/\*\*[\s\S]*?\*\//) || [''])[0];
  let cited3 = 0;
  for (const m of head3.matchAll(/([\w.-]+\/[\w.-]+) @([0-9a-f]{7,40})/g)) {
    cited3++;
    const row = notices3.split(/\r?\n/).find((l) => l.includes(`[${m[1]}]`));
    if (!row) bad.push(`${hv} 參考 ${m[1]}，THIRD_PARTY_NOTICES.md 沒列`);
    else if (!row.includes(m[2])) bad.push(`${hv} 參考 ${m[1]} @${m[2]}，THIRD_PARTY_NOTICES.md 的 commit 不同`);
    else if (!row.includes('hardcoded-values.mjs')) bad.push(`THIRD_PARTY_NOTICES.md 的 ${m[1]} 列沒寫用在 ${hv}`);
  }
  if (cited3 === 0) bad.push(`${hv} 檔頭找不到「owner/repo @sha」參考來源`);

  check(`P26 寫死值掃描（只守結構）：掃描器 selftest 通過、三處接線與 hardcoded_values hand-off 兩端一致、§照設計稿施工 錨點、掃描器參考來源 ${cited3} 處與聲明一致`,
    bad.length === 0, bad.join('；') + '（後果：掃描器判錯沒人發現、某一關不跑掃描、PR 漏寫留下的寫死值、授權聲明漏列；改處：scripts/hardcoded-values.mjs 與 scripts/test-fixtures/hardcoded-values/、design-language §對齊檢查清單 / §照設計稿施工、execute-plan、verify-done、finish-branch、THIRD_PARTY_NOTICES.md）');
}

// P27：重用優先（2026-12-09）。只守結構：
// P27a 新增函式清單腳本：spawn scripts/new-functions-selftest.mjs（純 node ＋ git、暫存 repo），要 ALL PASS。
// P27b 規劃端：rules.md 有 §重用優先；brainstorm 的 spec 範本有 `## 既有可用` 段、0b 有填它的步驟；write-plan、tdd-cycle、request-review 都指得到這段標題。
// P27c 審查端：request-review 有 §新增函式比對 且寫得出腳本名；T1 self review、spec coverage 自檢、使用契約都指向它；receive-review 的處置列指向它。
// P27d 多 session：session-team「共用件先做」指向 brainstorm 0b 第 3a 點；§派工訊息 有「既有可用：」「共用函式：」兩行；merge 後要其他 worker 重跑 §新增函式比對。
//      改名或刪掉任一端，另一端的步驟就讀不到（spec 段名是 brainstorm 寫、其他 skill 讀；比對節名是 request-review 定義、receive-review 讀）。
{
  const bad = [];
  if (!exists('scripts/new-functions.mjs') || !exists('scripts/new-functions-selftest.mjs')) bad.push('缺 scripts/new-functions.mjs 或其 selftest');
  else {
    const st = spawnSync(process.execPath, [join(REPO, 'scripts/new-functions-selftest.mjs')], { encoding: 'utf8', cwd: REPO, timeout: 120000 });
    if (st.status !== 0 || !/ALL PASS/.test(st.stdout || '')) {
      const fails = (st.stdout || '').split(/\r?\n/).filter((l) => l.startsWith('FAIL')).slice(0, 3).join(' / ');
      bad.push(`new-functions-selftest 沒過（exit ${st.status}）：${fails || String(st.stderr || '').split(/\r?\n/)[0]}`);
    }
  }
  const SPEC_SEC = '## 既有可用', CMP_SEC = '## §新增函式比對';
  if (!/^### 重用優先$/m.test(rd('skills/devwork/rules.md'))) bad.push('rules.md 少了「### 重用優先」');
  const bs = rd('skills/brainstorm/SKILL.md');
  if (!new RegExp(`^${SPEC_SEC}$`, 'm').test(bs)) bad.push(`brainstorm 的 spec 範本少了「${SPEC_SEC}」段`);
  if (!/^3a\. \*\*既有可用\*\*/m.test(bs)) bad.push('brainstorm 0b 少了第 3a 點（填既有可用的步驟）');
  for (const f of ['skills/write-plan/SKILL.md', 'skills/tdd-cycle/SKILL.md', 'skills/request-review/SKILL.md']) if (!rd(f).includes(`\`${SPEC_SEC}\``)) bad.push(`${f} 沒指向 spec \`${SPEC_SEC}\``);
  const rr = rd('skills/request-review/SKILL.md').replace(/\r\n/g, '\n');
  const cmp = (rr.match(/^## §新增函式比對\n([\s\S]*?)(?=^## )/m) || [])[1] || '';
  if (!cmp) bad.push(`request-review 少了「${CMP_SEC}」這節`);
  else if (!cmp.includes('scripts/new-functions.mjs')) bad.push('request-review §新增函式比對 沒寫 scripts/new-functions.mjs（接線斷了）');
  const t1 = (rr.match(/^## §T1 self review\n([\s\S]*?)(?=^## )/m) || [])[1] || '';
  const sc = (rr.match(/^### §spec coverage 自檢\n([\s\S]*?)(?=^## §T3)/m) || [])[1] || '';
  const contract = (rr.match(/^## 使用契約（強制）\n([\s\S]*?)(?=^\*\*不帶的旗標)/m) || [])[1] || '';
  for (const [k, t] of Object.entries({ '§T1 self review': t1, '§spec coverage 自檢': sc, '使用契約': contract })) if (!t.includes('§新增函式比對')) bad.push(`request-review ${k} 沒指向 §新增函式比對`);
  if (!rd('skills/receive-review/SKILL.md').includes('§新增函式比對')) bad.push('receive-review 沒有處置 §新增函式比對 finding 的那一列');
  // P27d 多 session：session-team 的共用件盤點指向 brainstorm 3a、派工訊息帶既有可用、merge 後要其他 worker 重跑比對
  const stm = rd('skills/session-team/SKILL.md').replace(/\r\n/g, '\n');
  const dispatchMsg = (stm.match(/^## §派工訊息[^\n]*\n([\s\S]*?)(?=^## )/m) || [])[1] || '';
  if (!/\*\*共用件先做\*\*[^\n]*第 3a 點/.test(stm)) bad.push('session-team 少了「共用件先做」或沒指向 brainstorm 0b 第 3a 點');
  if (!/^既有可用：/m.test(dispatchMsg) || !/^共用函式：/m.test(dispatchMsg)) bad.push('session-team §派工訊息 少了「既有可用：」「共用函式：」兩行');
  if (!stm.includes('§新增函式比對')) bad.push('session-team merge 後沒要其他 worker 重跑 §新增函式比對');
  check('P27 重用優先（只守結構）：新增函式清單 selftest 通過、spec「既有可用」段與「新增函式比對」節兩端接線一致、session-team 共用件與派工接線',
    bad.length === 0, bad.join('；') + '（後果：重寫既有函式沒人比對、規劃列的既有可用施工與審查讀不到、多個 worker 各寫一份；改處：scripts/new-functions*.mjs、rules.md §重用優先、brainstorm、write-plan、tdd-cycle、request-review、receive-review、session-team）');
}


console.log(failed === 0 ? '\nALL PASS' : `\n${failed} FAIL`);
// 用 exitCode 而非 process.exit()：stdout 接 pipe 時 exit() 可能截掉最後幾行（含 ALL PASS 那行）
process.exitCode = failed === 0 ? 0 : 1;
}
