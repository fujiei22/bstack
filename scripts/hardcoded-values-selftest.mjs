/**
 * hardcoded-values.mjs 的自測（零依賴；需要 git）。契約 P26 會跑它。
 *   node scripts/hardcoded-values-selftest.mjs
 *   HARDCODED_VALUES_SCRIPT=<別的版本> node scripts/hardcoded-values-selftest.mjs   # 突變測試：拿改壞的版本跑，確認會變紅
 * exit 0 = 全過；1 = 有不符。
 *
 * 兩面都要測（第 2 批的教訓：每次修正都補「原本正確的行為不能被改壞」的案例）：
 *   正面：hex / rgb / hsl / oklch、寫死字型（CSS / JS / Tailwind）、transition: all、100vw、hero 與滿版 vh、token 檔外定義色值變數、
 *         數行判到的後台 controller、地圖第 2 層學到的類型、未追蹤檔
 *   反面：token 檔、var() 後備值、<script> 內容、三種註解、currentColor / transparent / inherit、非畫面檔（文件 / 測試 / 純 API controller）、
 *         沒改到的舊行、錨點 href、issue 編號與 HTML 實體、選擇器裡的 #id、url(#id)、vh 後接 dvh 覆寫、@font-face、max-width: 100vw、
 *         vendor 壓縮檔、skill 定義目錄、不跨區拿別區 token 當建議
 *   沒有 token 來源（N1–N5 / P1–P4）：沒地圖、沒 --tokens、檔內沒變數 → 只記錄、exit 3、提醒一輪一次；
 *         有 token 來源（--tokens、地圖列檔、列了讀不到、給了空檔）與自己定義 :root 色盤的頁 → 照常處理、輸出不變
 *   #115 試跑回歸（T1、T2、T4；fixture history/）：檔名像 token 檔但沒登記的照掃；沒有 token 來源時色值標沿用幾次 / 新色碼；
 *         改到的舊行原本就有的值不算。反面：只定義變數的檔 0 筆、有 token 來源不標沿用 / 新色碼、舊行的值被換掉照報、--diff 沒有 base 不標
 * 做法：把 scripts/test-fixtures/hardcoded-values/ 的 base/ 與 head/ 依序 commit 進一個臨時 git repo，untracked/ 疊上去不 add，
 * 用四種模式（a..b、a...b、--diff、工作區）跑 CLI，結果與 expected.json 逐筆比對（不多不少）。
 */
import { spawnSync, execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = process.env.HARDCODED_VALUES_SCRIPT || join(HERE, 'hardcoded-values.mjs');
const FX = join(HERE, 'test-fixtures', 'hardcoded-values');
const expected = JSON.parse(readFileSync(join(FX, 'expected.json'), 'utf8'));
const M = await import(pathToFileURL(SCRIPT).href);
// 畫面檔判斷的唯一實作；掃描器必須和它判得一樣（#112 起規則只住在這支腳本）
const SFD = await import(pathToFileURL(join(HERE, 'screen-file-detect.mjs')).href);
/** 給 SFD.judge 的真檔案系統（Q3 拿判定器用磁碟判的結果當對照）。 */
const SFD_FS = { exists: existsSync, isFile: (p) => { try { return statSync(p).isFile(); } catch { return false; } }, read: (p) => readFileSync(p, 'utf8'), list: (d) => { try { return readdirSync(d); } catch { return []; } } };

let failed = 0;
/** 記一筆檢查結果；不過時印出細節。 */
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : `\n     ${detail}`}`);
}

/** 跑 CLI，回 {code, out, json}（加了 --json 時解析 stdout）。 */
function cli(args, cwd) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8', timeout: 60000 });
  let json = null;
  if (args.includes('--json')) { try { json = JSON.parse(r.stdout); } catch { /* 留 null，下面比對會紅 */ } }
  return { code: r.status, out: (r.stdout || '') + (r.stderr || ''), json };
}

/**
 * 命中清單與期望逐筆比：每筆期望要找到恰好一筆 file / kind / value 相同、原文含 at 的命中，且建議欄符合；
 * 多出來的命中也算錯（反面案例被誤報就是從這裡紅）。
 */
function sameHits(label, hits, want) {
  const left = [...(hits || [])], bad = [];
  for (const w of want) {
    const k = left.findIndex((h) => h.file === w.file && h.kind === w.kind && h.value === w.value && h.text.includes(w.at));
    if (k < 0) { bad.push(`少了 ${w.file} [${w.kind}] ${w.value}（行含「${w.at}」）`); continue; }
    const h = left.splice(k, 1)[0];
    if (w.suggest && !(h.suggest || '').includes(w.suggest)) bad.push(`${w.file} ${w.value} 建議應含「${w.suggest}」，得「${h.suggest}」`);
    if (w.not_suggest && (h.suggest || '').includes(w.not_suggest)) bad.push(`${w.file} ${w.value} 建議不得含「${w.not_suggest}」（跨區拿 token），得「${h.suggest}」`);
  }
  for (const h of left) bad.push(`多報 ${h.file}:${h.line} [${h.kind}] ${h.value}（${h.text}）`);
  check(`${label}：命中 ${want.length} 筆恰好相符`, bad.length === 0, bad.join('\n     '));
}

// ── 1. 純函式 ──────────────────────────────────────────────────────────────
{
  const near = (a, b) => Array.isArray(a) && a.every((x, i) => Math.abs(x - b[i]) < 0.01);
  const cases = [
    ['#fff', [1, 1, 1, 1]], ['#1a73e8', [26 / 255, 115 / 255, 232 / 255, 1]], ['#00000080', [0, 0, 0, 128 / 255]],
    ['rgb(255, 0, 0)', [1, 0, 0, 1]], ['rgb(0 0 0 / 12%)', [0, 0, 0, 0.12]], ['rgba(0,0,0,.5)', [0, 0, 0, 0.5]],
    ['hsl(0 100% 50%)', [1, 0, 0, 1]], ['hsl(120deg, 100%, 25%)', [0, 0.5, 0, 1]],
    ['oklch(62.8% 0.2577 29.23)', [1, 0, 0, 1]], ['oklch(0.5 0 0)', [0.389, 0.389, 0.389, 1]], ['hwb(0 0% 0%)', [1, 0, 0, 1]],
  ];
  const bad = cases.filter(([s, want]) => !near(M.parseColor(s), want)).map(([s]) => `${s} → ${JSON.stringify(M.parseColor(s))}`);
  if (M.parseColor('lab(50% 40 59)')?.unconvertible !== true) bad.push('lab() 應回 unconvertible');
  if (M.parseColor('#12') !== null || M.parseColor('red') !== null) bad.push('非色值應回 null');
  check('parseColor：hex 3/6/8 位、rgb 逗號與空白語法、hsl、oklch、hwb 換算正確；lab 標無法換算；非色值回 null', bad.length === 0, bad.join('；'));

  const fb = M.maskVarFallback('color: var(--a, rgb(1, 2, 3)); background: var(--b); border: var(--c, var(--d, #fff))');
  check('maskVarFallback：後備值（含巢狀函式與巢狀 var）遮掉、var 名稱留著', !/rgb|#fff/.test(fb) && fb.includes('var(--a,') && fb.includes('var(--b)'), fb);

  const g = M.globToRe('src/{pages,admin}/**/*.vue');
  check('globToRe：** 跨目錄、* 不跨目錄、{a,b} 選一', g.test('src/pages/a/b/c.vue') && g.test('src/admin/x.vue') && !g.test('src/other/x.vue') && !M.globToRe('src/*.css').test('src/a/b.css'));
  // 地圖 glob 轉換只有一份：掃描器 re-export screen-file-detect 的 globToRe，不留自己的複本（兩份會各修各的，失效檢查與掃描對同一個地圖判得不一樣）
  check('globToRe 只有一份：掃描器用的就是 screen-file-detect 匯出的那個函式，原始碼裡沒有自己的 function globToRe',
    M.globToRe === SFD.globToRe && !/function\s+globToRe\b/.test(readFileSync(SCRIPT, 'utf8')));

  // 畫面檔判斷交給 screen-file-detect.judge：掃描器只做檔案存取的轉接，不留自己的清單、門檻與 pattern。
  // 守兩件事：轉接後判得和判定器一樣（逐檔比 verdict / how），以及掃描器原始碼裡沒有第二份規則（舊版從 design-language 讀清單的 loadScreenRules 已刪）
  const src = readFileSync(SCRIPT, 'utf8');
  check('掃描器的畫面檔規則只有一套：import screen-file-detect.mjs 的 judge，原始碼裡沒有 loadScreenRules、門檻常數或數行 pattern',
    /from '\.\/screen-file-detect\.mjs'/.test(src) && /\bjudge\b/.test(src) && !/loadScreenRules|codeThreshold|otherThreshold|class\|className\|style/.test(src));

  const R = tmpdir();
  const kinds = [['a.blade.php', true], ['list.tpl.php', true], ['b.service.ts', false], ['_base.pug', true], ['x.md', false], ['yarn.lock', false],
    ['logo.svg', false], ['app.js.map', false], ['Dockerfile', false], ['a.spec.ts', false], ['src/__tests__/a.vue', false], ['tests/a.php', false],
    ['.github/workflows/ci.yml', false], ['db/migrations/001.sql', false]];
  const noFs = { exists: () => false, isFile: () => false, read: () => '', list: () => [] };
  const kb = kinds.filter(([n, s]) => M.judgeScreen(n, { root: R }).screen !== s).map(([n, s]) => `${n} 應為 ${s}`);
  // 與判定器逐檔比（同樣沒有檔案可讀）：verdict 與 how 都要一樣
  for (const [n] of kinds) {
    const a = M.judgeScreen(n, { root: R }), b = SFD.judge(n, { root: R, mapTypes: null, fs: noFs });
    if (a.screen !== (b.verdict === 'SCREEN') || a.how !== b.how) kb.push(`${n} 與 screen-file-detect 判得不同（${a.screen}/${a.how} vs ${b.verdict}/${b.how}）`);
  }
  // 門檻跟著判定器的 CODE_MIN 走（#112 把程式碼門檻從 5 改 3；這裡不寫死數字，改了也不用跟著改）
  const ctl = Array(SFD.CODE_MIN).fill(`$h .= '<div class="x">';`).join('\n');
  if (!M.judgeScreen('a/AdminController.php', { root: R, content: ctl }).screen) kb.push(`${SFD.CODE_MIN} 行帶 class 標籤的 .php 應判畫面檔`);
  if (M.judgeScreen('a/AdminController.php', { root: R, content: ctl.split('\n').slice(1).join('\n') }).screen) kb.push(`${SFD.CODE_MIN - 1} 行不應判畫面檔`);
  if (!M.judgeScreen('a/x.mjml', { root: R, mapTypes: ['.mjml'] }).screen) kb.push('地圖類型 .mjml 應判畫面檔');
  // 空檔看同目錄同類型的既有檔：listDir / readAt 是掃描器給判定器的轉接（range 模式讀的是那個 commit 的版本）
  const sib = { root: R, content: '', listDir: (d) => (d === 'a' ? ['New.php', 'Old.php'] : []), readAt: (p) => (p === 'a/Old.php' ? ctl : null) };
  if (!M.judgeScreen('a/New.php', sib).screen) kb.push('空檔應看同目錄同類型的既有檔（a/Old.php 達門檻）');
  if (M.judgeScreen('a/New.php', { ...sib, readAt: () => null }).screen) kb.push('同類型的檔讀不到時不應判畫面檔');
  check(`judgeScreen：${kinds.length} 個檔名與 screen-file-detect 判得一樣；門檻 ${SFD.CODE_MIN} 行邊界、地圖類型、空檔看同類（${kinds.length + 5} 項）`, kb.length === 0, kb.join('；'));

  // Svelte 的 {#if} 不能被當成 Twig 註解把整檔遮掉；Blade 註解要遮
  const sv = M.scanContent('a.svelte', '{#if ok}\n<div style="color: #ff0000">x</div>\n{/if}\n', new Set([2]), { tokens: [] });
  const bl = M.scanContent('a.blade.php', '{{-- <div style="color: #ff0000"> --}}\n<div style="color: #00ff00">x</div>\n', new Set([1, 2]), { tokens: [] });
  check('樣板註解只在對應樣板遮：Svelte {#if} 底下照掃、Blade {{-- --}} 裡不報', sv.length === 1 && bl.length === 1 && bl[0].value === '#00ff00',
    JSON.stringify({ sv: sv.map((h) => h.value), bl: bl.map((h) => h.value) }));

  const ts = M.parseTokens(':root{--c-a:#112233;--font-x:"A", serif;--size-x:12px}\n$s-b: rgb(1,2,3) !default;\n@l-c: #445566;\n', 't.scss');
  check('parseTokens：CSS 自訂屬性 / Sass / Less 變數的色值與字型都抽得到，尺寸不算', ts.length === 4 && ts.some((t) => t.ref === 'var(--font-x)' && t.font) && !ts.some((t) => t.name === '--size-x'),
    JSON.stringify(ts.map((t) => t.name)));

  const sug = M.suggestColor(M.parseColor('#1b74e9'), M.parseTokens(':root{--p:#1a73e8;--q:#ffffff}', 't.css'));
  check('suggestColor：差一點的色值建議最接近的 token 並標「幾乎同色」', /var\(--p\)`（幾乎同色/.test(sug || ''), sug);

  // 字型 token 不只看名稱：Sass 專案常把字型堆疊叫 $Basic；但陰影、間距清單不能被當成字型
  const ft = M.parseTokens("$Basic: 'Lato','Noto Sans TC', $JhengHei, sans-serif\n$shadow: 0 1px 2px rgba(0,0,0,.1), 0 0 1px #000\n$gaps: 4px, 8px\n", '_variable.sass');
  check('parseTokens：值像字型堆疊的變數（$Basic）算字型 token；陰影、尺寸清單不算', ft.some((t) => t.name === '$Basic' && t.font) && !ft.some((t) => t.name !== '$Basic' && t.font),
    JSON.stringify(ft.map((t) => [t.name, !!t.font])));
  const gt = M.parseTokens('$blue: #007CEF // CI/Blue\n$linear: linear-gradient(90deg, #3A8DFF -5%, #41B8B8 104.55%) // CI/Linear\n$shadow: 0 0 20px rgba(#000, .15)\n', '_variable.sass');
  check('parseTokens：整個值是色值才算色彩 token（行尾 // 註解去掉）；漸層與陰影裡夾的色值不算', gt.length === 1 && gt[0].name === '$blue' && Array.isArray(gt[0].rgba),
    JSON.stringify(gt.map((t) => t.name)));
  const fs1 = M.suggestFont("'Lato', 'Noto Sans TC', $JhengHei, sans-serif", ft);
  check('suggestFont：同一組堆疊（引號寫法不同）建議同值', /\$Basic`（同值/.test(fs1 || ''), fs1);

  // 打包產物：雜湊檔名、.min.、超長單行都略過；正常檔名與「有一行很長但行數多」的元件照掃
  const longOne = '.a{color:#fff}'.repeat(600);
  const manyLines = Array(200).fill('<p class="x">內容</p>').join('\n') + '\n<svg><path d="' + 'M0 0 '.repeat(1500) + '"/></svg>';
  // 第 3 批第三輪：雜湊只認「最後一個 - 之後 8 字、大寫小寫數字都有」，不看目錄。
  // 已知限制（刻意不補規則）：雜湊裡帶 - 的 index-Dzc_OtC-.js、webpack 十六進位 main.3f2a9c1b.js 會被掃；index-Button12.js 這種名字會被略過
  const art = [['public/assets/index-BGVj11vq.css', null, true], ['app.min.css', null, true], ['src/legacy.css', longOne, true],
    ['src/card-variant2.css', null, false], ['src/date-picker.css', null, false], ['src/Icon.vue', manyLines, false], ['public/css/deadbeef.css', null, false]];
  const ab = art.filter(([n, c, want]) => M.isBuiltArtifact(n, c) !== want).map(([n, , want]) => `${n} 應為 ${want}`);
  check(`isBuiltArtifact：${art.length} 個檔名 / 內容（3 個產物要略過、5 個正常檔不能誤殺）`, ab.length === 0, ab.join('；'));

  // font 簡寫只取字族；只有大小 / 行高 / inherit 的簡寫不算寫死字型
  const fsh = M.scanContent('a.css', ['.a{font:600 .85rem "JetBrains Mono",monospace}', '.b{font:700 .8em/1.2 Menlo, monospace}', '.c{font:inherit}', '.d{font:12px/1.5 var(--font-body)}'].join('\n'),
    new Set([1, 2, 3, 4]), { tokens: [] });
  check('font 簡寫：只取字族（去掉字重、大小、行高）；inherit 與 var() 不報', fsh.map((h) => h.value).join(' | ') === '"JetBrains Mono",monospace | Menlo, monospace', fsh.map((h) => h.value).join(' | '));

  // 同一行同一個值出現兩次只報一筆；不同值各報一筆
  const dd = M.scanContent('a.css', '.x { background-image: linear-gradient(#262223, #262223), linear-gradient(#3a8dff, #41b8b8); }\n', new Set([1]), { tokens: [] });
  check('同一行同種同值只報一筆、不同值各報', dd.length === 3, JSON.stringify(dd.map((h) => h.value)));

  // ── 第 3 批審查退回的回歸案例（每項正反兩面）──
  // R1 glob：沒收尾的 { 不能卡死（舊版 indexOf 回 -1 → 無限迴圈，要在子程序裡跑、設逾時）；大括號裡的 ** / * 照轉；可巢狀
  const hang = spawnSync(process.execPath, ['--input-type=module', '-e',
    `const M = await import(${JSON.stringify(pathToFileURL(SCRIPT).href)}); const r = M.globToRe('src/{a'); console.log(r.test('src/{a') ? 'ok' : 'nomatch');`], { encoding: 'utf8', timeout: 10000 });
  check('R1 globToRe：沒收尾的 { 當一般字元，10 秒內結束且比得到字面路徑', hang.status === 0 && /ok/.test(hang.stdout || ''), `status=${hang.status} signal=${hang.signal} ${String(hang.stderr || '').split('\n')[0]}`);
  let gb = [];
  try {
    const g1 = M.globToRe('{src/**,app/*.vue}');
    if (!g1.test('src/a/b.css') || !g1.test('app/x.vue') || g1.test('app/a/x.vue') || g1.test('lib/x.vue')) gb.push('{src/**,app/*.vue} 比對錯');
    const g2 = M.globToRe('{src,lib}/{a,b}/*.css');
    if (!g2.test('lib/b/x.css') || g2.test('lib/c/x.css') || g2.test('lib/b/c/x.css')) gb.push('巢狀相鄰大括號比對錯');
    const g3 = M.globToRe('src/**/*.vue');
    if (!g3.test('src/a.vue') || !g3.test('src/a/b/c.vue') || g3.test('srcx/a.vue') || g3.test('src/a.vuex')) gb.push('src/**/*.vue：零層與多層目錄都要比得到、別的目錄不行');
    const g4 = M.globToRe('a.{css,scss}');
    if (!g4.test('a.scss') || g4.test('aXcss')) gb.push('大括號裡的 . 要跳脫');
  } catch (e) { gb.push(`丟錯：${e.message}`); }
  check('R1 globToRe：大括號各段走同一套轉換（**、*、. 跳脫）、可巢狀；原本的 ** / * 行為不變', gb.length === 0, gb.join('；'));

  // R8 parseDiff：新增行內容以「++ 」開頭時變成「+++ 」，不能被當成新檔頭；不是 git 產的多檔 unified diff 照樣分得開
  const pd = M.parseDiff(['diff --git a/a.css b/a.css', '--- a/a.css', '+++ b/a.css', '@@ -0,0 +1,3 @@', '+.a{color:#ff0000}', '+++ 這行內容是 ++ 開頭', '+.b{color:#00ff00}', ''].join('\n'));
  const pdOk = pd.length === 1 && pd[0].path === 'a.css' && [...pd[0].added].join(',') === '1,2,3';
  const pd2 = M.parseDiff(['--- a/x.css', '+++ b/x.css', '@@ -1,2 +1,2 @@', ' .k{}', '--- 被刪的一行內容是 -- 開頭', '+.n{color:#123456}', '--- a/y.css', '+++ b/y.css', '@@ -0,0 +1 @@', '+.y{color:#654321}', ''].join('\n'));
  const pd2Ok = pd2.map((f) => `${f.path}:${[...f.added].join(',')}`).join(' ') === 'x.css:2 y.css:1';
  check('R8 parseDiff：hunk 裡的「+++ 」「--- 」是內容不是檔頭；沒有 diff --git 的多檔 diff 照樣分開', pdOk && pd2Ok, JSON.stringify({ pd: pd.map((f) => [f.path, [...f.added]]), pd2: pd2.map((f) => [f.path, [...f.added]]) }));

  // R3 Sass 插值 #{…}：配對的 } 不能把外層的 @font-face / hero 選擇器彈掉
  const si = M.scanContent('a.scss', ['@font-face {', '  font-family: "X#{$v}";', '  font-family: "Brand", serif;', '}', '.hero {', '  width: calc(#{$w} * 1px);', '  height: 60vh;', '}', '.plain {', '  margin: #{$m};', '  height: 60vh;', '  font-family: "Other", serif;', '}'].join('\n'),
    new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]), { tokens: [{ name: '--t', ref: 'var(--t)', value: '#000', rgba: [0, 0, 0, 1], font: null }] });
  const siKinds = si.map((h) => `${h.line}:${h.kind}`).join(' ');
  check('R3 Sass #{…}：@font-face 裡的字型不報、.hero 裡的 60vh 照報；非 hero 的 60vh 不報、一般規則的寫死字型照報', siKinds === '7:vh 12:font', siKinds);

  // R4 宣告值換行續寫：續行裡的色值照報；選擇器（含換行的 a:hover\n #id）不報；--x: 換行接色值算定義變數
  const tk1 = [{ name: '--t', ref: 'var(--t)', value: '#000', rgba: [0, 0, 0, 1], font: null }];
  const ml = M.scanContent('a.css', ['.card {', '  box-shadow: 0 1px 2px', '    #ff0000,', '    0 0 0 1px rgba(1, 2, 3, 0.5);', '  background: linear-gradient(', '    #00ff00,', '    #0000ff', '  );', '  --brand:', '    #123456;', '}', '#main {', '  color: var(--x);', '}', 'a:hover', '  #id { color: inherit; }', '.z { color: #abcdef }'].join('\n'),
    new Set(Array.from({ length: 17 }, (_, i) => i + 1)), { tokens: tk1 });
  const mlGot = ml.map((h) => `${h.line}:${h.kind}:${h.value}`).join(' ');
  const mlWant = '3:color-literal:#ff0000 4:color-literal:rgba(1, 2, 3, 0.5) 6:color-literal:#00ff00 7:color-literal:#0000ff 10:color-var-def:#123456 17:color-literal:#abcdef';
  check('R4 多行宣告值：box-shadow / gradient 續行與 --x: 換行的色值都報；#main、換行後的 #id 選擇器不報', mlGot === mlWant, mlGot);
  const sa = M.scanContent('a.sass', ['.a', '  color: #ff0000', '#nav', '  border: 1px solid #00ff00'].join('\n'), new Set([1, 2, 3, 4]), { tokens: tk1 });
  check('R4 縮排 Sass：每行各自是宣告，#nav 選擇器不報', sa.map((h) => h.value).join(' ') === '#ff0000 #00ff00', JSON.stringify(sa.map((h) => h.value)));
  const sty = M.scanContent('a.html', ['<style>', '.a {', '  box-shadow: 0 0 1px', '    #ff0000;', '}', '</style>', '<p>#00ff00 不是樣式</p>'].join('\n'), new Set([1, 2, 3, 4, 5, 6, 7]), { tokens: tk1 });
  check('R4 <style> 裡的續行照報；<style> 外的文字不算樣式', sty.map((h) => h.value).join(' ') === '#ff0000', JSON.stringify(sty.map((h) => h.value)));

  // R5 雜湊檔名：PascalCase 元件名不是 Vite 雜湊；真的雜湊照略過（上面 isBuiltArtifact 那組也還在）
  const hn = [['nav-MenuItem.js', false], ['app-HeroCard.css', false], ['use-DataGrid.js', false], ['public/assets/index-BGVj11vq.css', true], ['public/assets/vendor-C3xY9aQz.js', true]];
  const hb = hn.filter(([n, want]) => M.isBuiltArtifact(n, null) !== want).map(([n, want]) => `${n} 應為 ${want}`);
  check('R5 雜湊檔名：nav-MenuItem / app-HeroCard / use-DataGrid 照掃；index-BGVj11vq 等真雜湊照略過', hb.length === 0, hb.join('；'));

  // R6 style 屬性裡的 vh 只看屬性值本身：後面不相干的 dvh 規則不能豁免它；屬性值內自己有 dvh 覆寫照樣不報；<style> 塊內的覆寫照樣不報
  const sv6 = M.scanContent('a.html', ['<div style="min-height: 100vh">a</div>', '<div style="min-height: 100vh; min-height: 100dvh">b</div>', '<style>.x { min-height: 100vh; min-height: 100dvh; }</style>'].join('\n'), new Set([1, 2, 3]), { tokens: tk1 });
  check('R6 style 屬性的 vh：第 1 行照報；第 2 行屬性內覆寫、第 3 行規則塊內覆寫都不報', sv6.map((h) => `${h.line}:${h.kind}`).join(' ') === '1:vh', JSON.stringify(sv6.map((h) => [h.line, h.kind])));

  // ── 第 3 批第二輪審查 ──
  // Q1 字串裡的大括號 / 分號不是規則邊界（上一輪插值計數沒排除字串，造成退化）；同類：content: "}"、url("a{b")、url("x;y")
  /** 整段當新增行掃（tokens 給一個，避免走「用檔案自己的變數」那條），回「行:種類」。 */
  const q1 = (name, src) => M.scanContent(name, src.join('\n'), new Set(Array.from({ length: src.length }, (_, i) => i + 1)), { tokens: tk1 }).map((h) => `${h.line}:${h.kind}`).join(' ');
  const q1a = q1('a.css', ['@font-face { font-family: X; src: url("#{"); }', '.a { font-family: "Brand", serif; }']);
  const q1b = q1('a.scss', ['@font-face { font-family: X; src: url("a{b.woff"); }', '.a { font-family: "Brand", serif; }']);
  const q1c = q1('a.css', ['.hero { content: "}"; height: 60vh; }', '.p { height: 60vh; }']);
  const q1d = q1('a.css', ['.a { background: url("x;y") #ff0000; }', '.b { background: #00ff00 url("a{b.png"); }']);
  const q1e = q1('a.scss', ['@font-face {', '  font-family: "X#{$v}";', '  font-family: "Brand", serif;', '}', '.b { font-family: "Y", serif; }']);
  check('Q1 字串裡的 #{ / { / } / ; 不影響規則判斷：@font-face 後的 .a 照報、.hero 的 vh 照報、url() 前後的色值照報；真的 #{…} 插值仍不彈掉 @font-face',
    q1a === '2:font' && q1b === '2:font' && q1c === '1:vh' && q1d === '1:color-literal 2:color-literal' && q1e === '5:font',
    JSON.stringify({ q1a, q1b, q1c, q1d, q1e }));

  // Q2 hunk 行數對不上（手改、截斷）：遇到 diff --git、@@ 就離開 hunk，下一個檔不被吞
  // 第 3 批第三輪刪掉 q2b（沒有 diff --git、行數又錯的 patch）：要靠推測規則才分得出，改記已知限制
  /** 跑 parseDiff 並整理成「路徑:新增行號」；丟錯時回錯誤訊息（讓後面的案例照跑，突變測試才看得到每一項）。 */
  const fl = (d) => { try { return M.parseDiff(d.join('\n')).map((f) => `${f.path}:${[...f.added].join(',')}`).join(' '); } catch (e) { return `丟錯：${e.message}`; } };
  const q2a = fl(['diff --git a/a.css b/a.css', '--- a/a.css', '+++ b/a.css', '@@ -0,0 +1,5 @@', '+.a{color:#ff0000}', '+.b{}', 'diff --git a/b.css b/b.css', 'new file mode 100644', '--- /dev/null', '+++ b/b.css', '@@ -0,0 +1 @@', '+.c{color:#00ff00}', '']);
  const q2c = fl(['diff --git a/a.css b/a.css', '--- a/a.css', '+++ b/a.css', '@@ -1,3 +1,3 @@', ' .k{}', '', '-.o{}', '+.n{color:#123456}', '']);
  const q2d = fl(['diff --git a/a.css b/a.css', '--- a/a.css', '+++ b/a.css', '@@ -1,2 +1,3 @@', ' .k{}', '--- 內容', '+++ 內容二', '+.n{}', ' .z{}', '']);
  const q2e = fl(['diff --git a/a.css b/a.css', '--- a/a.css', '+++ b/a.css', '@@ -0,0 +1,2 @@', '+.a{}', '@@ -9,0 +10,1 @@', '+.b{}', '']);
  check('Q2 hunk 行數對不上不吞下一個檔；行尾空白被去掉的空行算上下文；hunk 內「--- / +++ 」後面不是 @@ 時仍是內容；行數不夠就遇到 @@ 當新 hunk',
    q2a === 'a.css:1,2 b.css:1' && q2c === 'a.css:3' && q2d === 'a.css:2,3' && q2e === 'a.css:1,10',
    JSON.stringify({ q2a, q2c, q2d, q2e }));

  // Q3 引號路徑：git 預設 quotePath 把中文輸出成八進位跳脫；C 風格跳脫要自己解（JSON.parse 解不了 \351）
  const q3 = fl(['diff --git "a/src/\\351\\240\\201\\351\\235\\242.css" "b/src/\\351\\240\\201\\351\\235\\242.css"', 'new file mode 100644', '--- /dev/null', '+++ "b/src/\\351\\240\\201\\351\\235\\242.css"', '@@ -0,0 +1 @@', '+.a{color:#ff0000}',
    'diff --git "a/src/q\\"t\\\\x.css" "b/src/q\\"t\\\\x.css"', '--- /dev/null', '+++ "b/src/q\\"t\\\\x.css"', '@@ -0,0 +1 @@', '+.b{}', '']);
  check('Q3 parseDiff 解 C 風格引號路徑（八進位 UTF-8、\\" 與 \\\\）', q3 === 'src/頁面.css:1 src/q"t\\x.css:1', q3);

  // Q6 --diff 的前綴從 diff --git 那行推：a/ b/、mnemonic（c/ w/ i/ o/）、noprefix；真的叫 b/ 的目錄不能被剝
  /** 用指定的舊 / 新路徑組一個新增一行的 patch，回 parseDiff 整理後的「路徑:行號」。 */
  const pre = (a, b, head = true) => fl([...(head ? [`diff --git ${a} ${b}`] : []), '--- ' + (a === '/dev/null' ? a : a), '+++ ' + b, '@@ -0,0 +1 @@', '+.x{}', '']);
  const q6 = [pre('a/src/x.css', 'b/src/x.css'), pre('c/src/x.css', 'w/src/x.css'), pre('i/src/x.css', 'w/src/x.css'), pre('o/src/x.css', 'w/src/x.css'), pre('src/x.css', 'src/x.css'), pre('b/x.css', 'b/x.css'), pre('a/b/x.css', 'b/b/x.css'), pre('a/old.css', 'b/src/new.css')];
  check('Q6 前綴依 diff --git 推：a/b、c/w、i/w、o/w、noprefix、目錄真叫 b/（noprefix 與預設各一）、改名',
    q6.join(' ') === 'src/x.css:1 src/x.css:1 src/x.css:1 src/x.css:1 src/x.css:1 b/x.css:1 b/x.css:1 src/new.css:1', q6.join(' '));

  // Q4/Q5 改寫（第 3 批第三輪）：不看目錄；Base-ButtonV2 被略過、沒有數字的 index-BxQzKwLp 被掃，都是已知限制
  const hp = [['src/components/icon-Arrow-Up.js', false], ['src/components/Base-ButtonV2.js', true], ['src/components/nav-MenuItem.js', false], ['resources/js/app-HeroCard.js', false],
    ['public/build/assets/index-BxQzKwLp.js', false], ['frontend/public/app/assets/index-BGVj11vq.css', true], ['public/js/main.3f2a9c1b.js', false], ['static/js/vendor-C3xY9aQz.js', true],
    ['public/assets/index-carousel.js', false], ['src/x/card.3f2a9c1b.css', false], ['assets/app.min.css', true], ['src/app.min.css', true]];
  const hpb = hp.filter(([p, want]) => M.isBuiltArtifact(p, null) !== want).map(([p, want]) => `${p} 應為 ${want}`);
  check(`Q4/Q5 雜湊檔名不看目錄、只看檔名一條規則（含已知限制的實際行為）：${hp.length} 個路徑`, hpb.length === 0, hpb.join('；'));

  // ── 第 3 批第三輪審查（刪推測規則；每項的反面案例都是更早的版本本來就對的行為）──
  // W3/W4 雜湊檔名：一條不看目錄的嚴格規則（最後一個 - 之後剛好 8 字、大寫小寫數字都有）
  const wh = [['public/js/menu-Dropdown.js', false], ['list2024.css', false], ['src/components/nav-MenuItem.js', false], ['src/components/icon-Arrow-Up.js', false],
    ['index-BGVj11vq.css', true], ['src/main/resources/static/assets/vendor-C3xY9aQz.js', true], ['public/assets/index-carousel.js', false], ['app.min.css', true]];
  const whb = wh.filter(([p, want]) => M.isBuiltArtifact(p, null) !== want).map(([p, want]) => `${p} 應為 ${want}`);
  check(`W3/W4 雜湊檔名不看目錄：menu-Dropdown / list2024 照掃；index-BGVj11vq 與 Spring resources/static 底下的 vendor-C3xY9aQz 略過（${wh.length} 例）`, whb.length === 0, whb.join('；'));

  // W5 hunk 只有 diff --git 與 @@ 會強制離開：行數正確時，結尾的「-- x」「++ y」緊接下一個 @@ 都是內容
  const w5 = fl(['diff --git a/a.css b/a.css', '--- a/a.css', '+++ b/a.css', '@@ -1,2 +1,2 @@', ' .k{}', '--- x', '+++ y', '@@ -9,0 +10 @@', '+.z{color:#123456}', '']);
  check('W5 hunk 結尾「--- x」「+++ y」接 @@（行數正確）：是內容，不是下一個檔', w5 === 'a.css:2,10', w5);

  // W6 改名且沒有前綴（--no-prefix）：第一層不是單一字元就不剝
  const w6 = [pre('lib/x.css', 'src/x.css'), pre('a/x.css', 'b/x.css'), pre('c/src/x.css', 'w/src/x.css')];
  check('W6 前綴只在兩邊第一層都是單一字元時剝：lib/x.css → src/x.css 保留 src/', w6.join(' ') === 'src/x.css:1 x.css:1 src/x.css:1', w6.join(' '));

  // ── 第 3 批收尾（審查指定修法 A–G）──
  // X-A hunk 裡沒有前綴的非空行（不是 + - 空白 \ 開頭）一定不是內容：行數寫多時，夾在中間的 diff -ru 行要讓下一個檔獨立出來（2e9ee30 原本就對）
  const xa = fl(['diff -ru a/x.css b/x.css', '--- a/x.css', '+++ b/x.css', '@@ -0,0 +1,3 @@', '+.x{}', 'diff -ru a/y.css b/y.css', '--- a/y.css', '+++ b/y.css', '@@ -0,0 +1 @@', '+.y{color:#123456}', '']);
  check('X-A 行數寫多的 hunk 後面接 diff -ru 行：y.css 獨立成一個檔（W5 照樣通過）', xa === 'x.css:1 y.css:1', xa);

  // X-E 非 git 格式（整份沒有 diff --git）：兩邊去掉第一層後相同就剝，多字元前綴也剝；git 格式維持單字元規則（W6）
  const xe = [
    fl(['diff -ruN app.orig/src/x.css app/src/x.css', '--- app.orig/src/x.css\t2024-01-01 00:00:00', '+++ app/src/x.css\t2024-01-01 00:00:00', '@@ -0,0 +1 @@', '+.x{color:#123456}', '']),
    pre('app.orig/src/x.css', 'app/src/x.css', false),
    pre('lib/x.css', 'src/x.css'),
  ];
  check('X-E diff -ruN app.orig/ app/ 得到 src/x.css；git 格式的 lib/x.css → src/x.css 仍保留 src/', xe.join(' ') === 'src/x.css:1 src/x.css:1 src/x.css:1', xe.join(' '));
}

// ── 2. 臨時 git repo，四種模式 ─────────────────────────────────────────────
const tmp = mkdtempSync(join(tmpdir(), 'bstack-hv-'));
const repo = join(tmp, 'repo');
mkdirSync(repo);
// 臨時 repo 的 git 一律關掉簽章與 hooks：貢獻者全域設了 commit.gpgsign 或 core.hooksPath 時，commit 會要密碼或被 hook 擋，selftest 與契約 P26 跟著變紅
const NO_HOOKS = join(tmp, 'no-hooks');
mkdirSync(NO_HOOKS);
/** 在 cwd 跑 git（關簽章、關 hooks、固定作者與換行）；env 可覆寫（測惡意全域設定用）。 */
const gitAt = (cwd, env) => (...a) => execFileSync('git', ['-c', 'user.name=selftest', '-c', 'user.email=selftest@example.invalid', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', `core.hooksPath=${NO_HOOKS}`, ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: env || process.env });
try {
  // R7：全域設定要求簽章、hooksPath 指到一定失敗的 pre-commit，包裝過的 git 照樣 commit 得了
  {
    const hostile = join(tmp, 'hostile');
    mkdirSync(join(hostile, 'hooks'), { recursive: true });
    writeFileSync(join(hostile, 'hooks', 'pre-commit'), '#!/bin/sh\necho blocked-by-hook >&2\nexit 1\n', { mode: 0o755 });
    writeFileSync(join(hostile, 'gitconfig'), `[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = ${join(hostile, 'no-such-gpg').replace(/\\/g, '/')}\n[core]\n\thooksPath = ${join(hostile, 'hooks').replace(/\\/g, '/')}\n`);
    const r7dir = join(tmp, 'r7');
    mkdirSync(r7dir);
    const g7 = gitAt(r7dir, { ...process.env, GIT_CONFIG_GLOBAL: join(hostile, 'gitconfig') });
    let r7 = 'ok';
    try { g7('init', '-q'); writeFileSync(join(r7dir, 'a.css'), '.a{}\n'); g7('add', '-A'); g7('commit', '-q', '-m', 'x'); } catch (e) { r7 = String(e.stderr || e.message).split('\n')[0]; }
    check('R7 臨時 repo 的 commit 不受全域 commit.gpgsign / core.hooksPath 影響', r7 === 'ok', r7);
  }
  const git = gitAt(repo);
  git('init', '-q');
  git('config', 'core.autocrlf', 'false');
  cpSync(join(FX, 'base'), repo, { recursive: true });
  git('add', '-A'); git('commit', '-q', '-m', 'base');
  cpSync(join(FX, 'head'), repo, { recursive: true });
  git('add', '-A'); git('commit', '-q', '-m', 'head');
  cpSync(join(FX, 'untracked'), repo, { recursive: true });

  const r1 = cli(['HEAD~1..HEAD', '--json'], repo);
  check('a..b 模式 exit 1（有命中）', r1.code === 1, r1.out.slice(0, 300));
  sameHits('a..b 模式', r1.json?.hits, expected.range_hits);
  const sk = r1.json?.skipped || [];
  const skBad = Object.entries(expected.range_skipped).filter(([f, why]) => !sk.some((s) => s.file === f && s.why.includes(why))).map(([f, why]) => `${f} 應略過（${why}），得 ${JSON.stringify(sk.find((s) => s.file === f) || null)}`);
  check(`a..b 模式：${Object.keys(expected.range_skipped).length} 個不該掃的檔都略過且理由正確（token 檔 / 文件 / 測試 / 純 API controller / vendor / skill 目錄）`, skBad.length === 0, skBad.join('；'));
  const sc = r1.json?.scanned || [];
  const howBad = Object.entries(expected.range_scanned_how).filter(([f, how]) => !sc.some((s) => s.file === f && s.how === how)).map(([f, how]) => `${f} 應 how=${how}`);
  check('a..b 模式：數行判到的 controller 標 count、地圖類型與 .vue 標 name', howBad.length === 0, howBad.join('；'));
  check('a..b 模式：未追蹤檔不算（只看 commit 範圍）', !(r1.json?.hits || []).some((h) => h.file.includes('New.vue')));

  const r2 = cli(['HEAD~1...HEAD', '--json'], repo);
  sameHits('a...b 模式（merge-base）', r2.json?.hits, expected.range_hits);

  writeFileSync(join(tmp, 'full.patch'), git('diff', '-U100000', 'HEAD~1', 'HEAD'));
  const r3 = cli(['--diff', join(tmp, 'full.patch'), '--json'], repo);
  sameHits('--diff 模式（全文脈 diff，結果應與 a..b 相同）', r3.json?.hits, expected.range_hits);

  const r4 = cli(['--json'], repo);
  sameHits('工作區模式（省略 range = HEAD 到工作區，含未追蹤檔）', r4.json?.hits, expected.untracked_hits);
  const r5 = cli(['--no-untracked'], repo);
  check('工作區模式 --no-untracked：沒有改動 → exit 0', r5.code === 0, r5.out.slice(0, 300));
  const r6 = cli(['HEAD~1', '--json'], repo);
  sameHits('<base> 模式（commit 範圍＋未追蹤檔）', r6.json?.hits, [...expected.range_hits, ...expected.untracked_hits]);

  const cardWant = expected.range_hits.filter((h) => h.file === 'src/components/Card.vue').map((h) => ({ ...h }));
  const r7 = cli(['--files', 'src/components/Card.vue', '--tokens', 'src/styles/tokens.css', '--json'], repo);
  sameHits('--files 模式（整檔當新增行，選項可接在檔名後）', r7.json?.hits, cardWant);

  // design-direction 的三版 demo 在 design-demos/ 底下且被 gitignore：--files 明列就要照掃；版內 :root 的變數在有 --tokens 時報 color-var-def
  const demoDir = join(repo, 'docs', 'work', 'feat', 'x', 'design-demos');
  mkdirSync(demoDir, { recursive: true });
  writeFileSync(join(demoDir, 'table-first.html'), '<style>\n:root { --c-primary: #1a73e8; --c-new: #ff3366; }\n.btn { background: var(--c-primary); color: #ffffff; }\n</style>\n<button class="btn">送出</button>\n');
  const r9 = cli(['--files', 'docs/work/feat/x/design-demos/table-first.html', '--tokens', 'src/styles/tokens.css', '--json'], repo);
  sameHits('--files 明列 design-demos/ 底下的 demo 照掃（同值 / 新色 / 寫死各一）', r9.json?.hits, [
    { file: 'docs/work/feat/x/design-demos/table-first.html', kind: 'color-var-def', value: '#1a73e8', at: ':root', suggest: '（同值' },
    { file: 'docs/work/feat/x/design-demos/table-first.html', kind: 'color-var-def', value: '#ff3366', at: ':root', suggest: '沒有接近的 token' },
    { file: 'docs/work/feat/x/design-demos/table-first.html', kind: 'color-literal', value: '#ffffff', at: '.btn', suggest: 'var(--c-surface)`（同值' },
  ]);
  const r10 = cli(['--files', 'docs/work/feat/x/design-demos/table-first.html', '--json'], repo);
  sameHits('--files 沒給 token 檔（precedent=false）：版內 :root 就是它的 token，只報沒經過變數的色值', r10.json?.hits, [
    { file: 'docs/work/feat/x/design-demos/table-first.html', kind: 'color-literal', value: '#ffffff', at: '.btn' },
  ]);

  // R2：使用者設了 diff.mnemonicPrefix / diff.noprefix，路徑前綴不同，結果要跟預設一樣
  for (const [k, v] of [['diff.mnemonicPrefix', 'true'], ['diff.noprefix', 'true']]) {
    git('config', k, v);
    sameHits(`R2 ${k}=${v}：a..b 結果與預設相同`, cli(['HEAD~1..HEAD', '--json'], repo).json?.hits, expected.range_hits);
    sameHits(`R2 ${k}=${v}：<base> 模式（含未追蹤檔）結果與預設相同`, cli(['HEAD~1', '--json'], repo).json?.hits, [...expected.range_hits, ...expected.untracked_hits]);
    git('config', '--unset', k);
  }

  // R1（CLI）：地圖的檔案範圍寫成 {a/**,b/**} 或有打錯的大括號，掃描照常結束、區塊對得上，不 exit 1 冒充命中
  {
    const r1dir = join(tmp, 'r1');
    mkdirSync(join(r1dir, 'docs', 'reference'), { recursive: true });
    mkdirSync(join(r1dir, 'src'), { recursive: true });
    const g1 = gitAt(r1dir);
    g1('init', '-q');
    writeFileSync(join(r1dir, 'src', 'tokens.css'), ':root { --c-red: #ff0000; }\n');
    writeFileSync(join(r1dir, 'docs', 'reference', 'design-map.md'), '# 設計語言區塊地圖\n\n| 區塊 | 檔案範圍 | 選擇器範圍 | token 來源 | dark 機制 | 框架 | CSS 方案 |\n|---|---|---|---|---|---|---|\n| 前台 | `{src/**,web/**}` | — | `src/tokens.css` | 無 | 無 | 純 CSS |\n| 壞的 | `old/{a` | — | `src/tokens.css` | 無 | 無 | 純 CSS |\n');
    g1('add', '-A'); g1('commit', '-q', '-m', 'base');
    writeFileSync(join(r1dir, 'src', 'a.css'), '.a { color: #ff0000; }\n');
    const rr = cli(['--json'], r1dir);
    const h = rr.json?.hits || [];
    check('R1 CLI：地圖用 {src/**,web/**} 與打錯的 {，照常掃完、exit 1 且建議取到該區 token', rr.code === 1 && h.length === 1 && /var\(--c-red\)/.test(h[0].suggest || '') && (rr.json?.scanned || [])[0]?.region === '前台',
      `code=${rr.code} ${rr.out.slice(0, 300)}`);
  }

  // R2：diff 裡有、卻讀不到內容的檔（例：gitlink）要列進略過並說明，不能靜默消失
  {
    const sha = git('rev-parse', 'HEAD').trim();
    git('update-index', '--add', '--cacheinfo', `160000,${sha},src/sub.css`);
    git('commit', '-q', '-m', 'gitlink');
    const rg = cli(['HEAD~1..HEAD', '--json'], repo);
    const sk = (rg.json?.skipped || []).find((x) => x.file === 'src/sub.css');
    check('R2 讀不到內容的檔列進 skipped（原因含「讀不到」），並在注意事項提一筆', !!sk && /讀不到/.test(sk.why) && (rg.json?.notes || []).some((n) => /讀不到/.test(n)), JSON.stringify({ sk, notes: rg.json?.notes }));
    // Q7：讀不到的是畫面檔 → 不能說「沒有畫面檔」、不能 exit 0（verify-done 會記成已掃 0 命中）
    const rq = cli(['HEAD~1..HEAD'], repo);
    check('Q7 有畫面檔讀不到：exit 2、第一行寫「畫面檔讀不到」，不寫「沒有畫面檔」', rq.code === 2 && /有 1 個畫面檔讀不到/.test(rq.out.split('\n')[0]) && !rq.out.includes('沒有畫面檔'), rq.out.slice(0, 200));

    // W1：有命中就是 exit 1（不被讀不到的檔蓋成 2）；讀不到的檔照樣列出
    writeFileSync(join(repo, 'src', 'w1.css'), '.w { color: #a1b2c3; }\n');
    git('add', 'src/w1.css');
    git('update-index', '--add', '--cacheinfo', `160000,${sha},src/sub2.css`);
    git('commit', '-q', '-m', 'w1');
    const w1 = cli(['HEAD~1..HEAD', '--json'], repo);
    const w1t = cli(['HEAD~1..HEAD'], repo);
    check('W1 有命中又有畫面檔讀不到：exit 1，讀不到的檔列在 unreadable_screen 與可讀輸出',
      w1.code === 1 && (w1.json?.hits || []).length === 1 && (w1.json?.unreadable_screen || []).includes('src/sub2.css') && /1 個畫面檔讀不到、沒掃/.test(w1t.out),
      `code=${w1.code} ${w1t.out.slice(0, 200)}`);

    // W2：讀不到的檔先過同一組排除（vendor 目錄、linguist 標記、--ignore）；被排除的不算「讀不到的畫面檔」，但列在 skipped
    git('update-index', '--add', '--cacheinfo', `160000,${sha},public/vendor/sub.css`);
    git('update-index', '--add', '--cacheinfo', `160000,${sha},lib/sub.css`);
    git('update-index', '--add', '--cacheinfo', `160000,${sha},gen/sub.css`);
    writeFileSync(join(repo, '.gitattributes'), 'gen/** linguist-generated\n');
    git('add', '.gitattributes');
    git('commit', '-q', '-m', 'w2');
    const w2 = cli(['HEAD~1..HEAD', '--ignore', 'lib/', '--json'], repo);
    const w2sk = (w2.json?.skipped || []).map((x) => `${x.file}:${x.why}`).join(' | ');
    check('W2 vendor 目錄、linguist-generated、--ignore 底下讀不到的檔不算數：exit 0、skipped 寫排除原因',
      w2.code === 0 && (w2.json?.unreadable_screen || []).length === 0 && /public\/vendor\/sub\.css:vendor/.test(w2sk) && /lib\/sub\.css:--ignore/.test(w2sk) && /gen\/sub\.css:vendor：\.gitattributes/.test(w2sk),
      `code=${w2.code} ${w2sk}`);

    // X-G 第一行字樣：沒掃到任何畫面檔時寫「其餘沒有可掃的畫面檔」；有命中又有讀不到時第一行也帶讀不到的數量
    check('X-G 只有讀不到的畫面檔：第一行寫「其餘沒有可掃的畫面檔」', /其餘沒有可掃的畫面檔/.test(rq.out.split('\n')[0]), rq.out.split('\n')[0]);
    check('X-G 有命中又有讀不到：第一行同時帶命中數與「1 個畫面檔讀不到、沒掃」', /1 筆命中/.test(w1t.out.split('\n')[0]) && /1 個畫面檔讀不到、沒掃/.test(w1t.out.split('\n')[0]), w1t.out.split('\n')[0]);

    // X-C 讀不到的檔不套檔名雜湊規則：像雜湊的畫面檔變成子模組時要算進 unreadable_screen（exit 2）。
    // 用 menu-Dark2024.css：審查指定的 theme-Dark2024.css 檔名開頭是 theme，會先被 token 檔名規則排除，測不到雜湊規則
    git('update-index', '--add', '--cacheinfo', `160000,${sha},src/menu-Dark2024.css`);
    git('commit', '-q', '-m', 'xc');
    const xc = cli(['HEAD~1..HEAD', '--json'], repo);
    check('X-C 子模組 src/menu-Dark2024.css：算進 unreadable_screen、exit 2', xc.code === 2 && (xc.json?.unreadable_screen || []).includes('src/menu-Dark2024.css'), `code=${xc.code} ${JSON.stringify(xc.json?.unreadable_screen)}`);

    // X-D 被檔名雜湊規則略過的檔，檔名要出現在輸出（第一行或注意事項），不能只留在 skipped
    writeFileSync(join(repo, 'src', 'theme-Dark2024.css'), '.t { color: #a1b2c3; }\n');
    git('add', 'src/theme-Dark2024.css');
    git('commit', '-q', '-m', 'xd');
    const xd = cli(['HEAD~1..HEAD'], repo);
    const xdj = cli(['HEAD~1..HEAD', '--json'], repo);
    check('X-D src/theme-Dark2024.css 有寫死值但檔名像產物被略過：可讀輸出與 notes 都看得到檔名',
      xd.out.includes('theme-Dark2024.css') && (xdj.json?.notes || []).some((n) => n.includes('theme-Dark2024.css')), xd.out.slice(0, 300));
    git('reset', '-q', '--hard', 'HEAD~5');
  }

  // Q3：中文檔名。range 模式在使用者 core.quotePath=true（git 預設）時照讀；--diff 吃 git 預設產的八進位引號 patch 照讀
  {
    git('config', 'core.quotePath', 'true');
    writeFileSync(join(repo, 'src', '頁面.css'), '.p { color: #fedcba; }\n');
    git('add', 'src/頁面.css'); git('commit', '-q', '-m', 'zh');
    const want = [{ file: 'src/頁面.css', kind: 'color-literal', value: '#fedcba', at: '.p' }];
    sameHits('Q3 range 模式：中文檔名', cli(['HEAD~1..HEAD', '--json'], repo).json?.hits, want);
    writeFileSync(join(tmp, 'zh.patch'), git('diff', 'HEAD~1', 'HEAD'));
    const zr = cli(['--diff', join(tmp, 'zh.patch'), '--json'], repo);
    check('Q3 --diff 的 patch 是八進位引號路徑', /"b\/src\/\\/.test(readFileSync(join(tmp, 'zh.patch'), 'utf8')), readFileSync(join(tmp, 'zh.patch'), 'utf8').split('\n')[0]);
    sameHits('Q3 --diff 模式：引號路徑解回中文', zr.json?.hits, want);
    git('reset', '-q', '--hard', 'HEAD~1');
    git('config', '--unset', 'core.quotePath');
  }

  // Q6：--diff 讀使用者用各種前綴產的 patch（noprefix、mnemonic 的 c/ w/ 與 c/ i/），結果與 a..b 相同
  {
    const patches = [['--no-prefix', ['-c', 'core.quotePath=false', 'diff', '--no-prefix', '-U100000', 'HEAD~1', 'HEAD']],
      ['mnemonic c/ w/', ['-c', 'diff.mnemonicPrefix=true', 'diff', '-U100000', 'HEAD~1']],
      ['mnemonic c/ i/', ['-c', 'diff.mnemonicPrefix=true', 'diff', '--cached', '-U100000', 'HEAD~1']]];
    for (const [label, args] of patches) {
      const t = git(...args);
      writeFileSync(join(tmp, 'p.patch'), t);
      sameHits(`Q6 --diff 吃 ${label} 的 patch（${t.split('\n')[0].slice(0, 40)}）`, cli(['--diff', join(tmp, 'p.patch'), '--json'], repo).json?.hits, expected.range_hits);
    }
  }

  // R9：沒有畫面檔可掃時，可讀輸出明說「沒有畫面檔」（verify-done 照這句寫）；有畫面檔時不出現
  const r9a = cli(['--files', 'README.md'], repo);
  const r9b = cli(['--files', 'src/components/Card.vue'], repo);
  check('R9 掃了 0 個畫面檔時輸出含「沒有畫面檔」、exit 0；有畫面檔時不含', r9a.code === 0 && r9a.out.includes('沒有畫面檔') && !r9b.out.includes('沒有畫面檔'), r9a.out.slice(0, 200));

  const r8 = cli(['HEAD~1..HEAD'], repo);
  check('可讀輸出：每筆有 檔:行、為什麼、原文，結尾有判讀提醒', /src\/components\/Card\.vue:\d+ {2}\[/.test(r8.out) && r8.out.includes('為什麼：') && r8.out.includes('原文：') && r8.out.includes('命中不一定錯'), r8.out.slice(0, 400));

  // ── 收假決定（2026-12-07）：專案完全沒有 token 來源時，命中只記錄、不擋 ──
  // 定義（掃描器檔頭）：沒給 --tokens、地圖不存在或沒列任何 token 檔、命中所在的檔自己也沒定義色值 / 字型變數。
  // 正面：只記錄的輪次 exit 3、JSON 帶 no_token_source / record_only / token_reminder、第一行標「沒有 token 來源、只記錄」、提醒一輪一次。
  // 反面：有 token 來源（--tokens、地圖列了檔、地圖列了但讀不到、--tokens 給的檔抽不到 token）時輸出與離開碼不變；
  //       沒有 token 來源但頁面自己在 :root 定義色盤，那頁的命中照常處理（exit 1）。
  {
    const nt = join(tmp, 'no-token');
    mkdirSync(join(nt, 'src'), { recursive: true });
    const gn = gitAt(nt);
    gn('init', '-q');
    writeFileSync(join(nt, 'src', 'a.css'), '.x { margin: 0; }\n');
    writeFileSync(join(nt, 'src', 'tok.css'), ':root { --c-red: #ff0000; }\n');
    writeFileSync(join(nt, 'src', 'empty-tok.css'), '/* 還沒有變數 */\n');
    gn('add', '-A'); gn('commit', '-q', '-m', 'base');
    // 沒有變數的樣式檔：兩筆命中（色值、字型）
    writeFileSync(join(nt, 'src', 'plain.css'), '.a { color: #ff0000; font-family: "Brand", serif; }\n');
    gn('add', '-A'); gn('commit', '-q', '-m', 'plain');
    const REMIND = '可以建立 token 檔';
    const count = (s, sub) => s.split(sub).length - 1;

    const n1 = cli(['HEAD~1..HEAD', '--json'], nt);
    const n1t = cli(['HEAD~1..HEAD'], nt);
    const n1h = n1.json?.hits || [];
    check('N1 沒有 token 來源（沒地圖、沒 --tokens、檔內沒變數）：exit 3、JSON no_token_source=true、record_only=2、每筆 record_only、ok=false、有 token_reminder',
      n1.code === 3 && n1.json?.no_token_source === true && n1.json?.record_only === 2 && n1h.length === 2 && n1h.every((h) => h.record_only === true) && n1.json?.ok === false && (n1.json?.token_reminder || '').includes(REMIND),
      `code=${n1.code} ${JSON.stringify({ nts: n1.json?.no_token_source, ro: n1.json?.record_only, hits: n1h.length, rem: n1.json?.token_reminder })}`);
    check('N1 可讀輸出：exit 3、第一行標「沒有 token 來源、只記錄」、提醒整輪只出現一次（不是每筆一次）、沒有「照常處理」的判讀句',
      n1t.code === 3 && /沒有 token 來源、只記錄/.test(n1t.out.split('\n')[0]) && count(n1t.out, REMIND) === 1 && !n1t.out.includes('命中不一定錯'),
      `code=${n1t.code} 提醒 ${count(n1t.out, REMIND)} 次\n     ${n1t.out.slice(0, 300)}`);

    // N2 混合：同一輪另有一頁自己在 :root 定義了色盤 → 那頁的寫死值照常處理（exit 1），只記錄的兩筆逐筆標出
    writeFileSync(join(nt, 'src', 'page.html'), '<style>\n:root { --c-brand: #112233; }\n.b { color: #445566; }\n</style>\n<p class="b">x</p>\n');
    writeFileSync(join(nt, 'src', 'plain2.css'), '.c { color: #00ff00; }\n');
    gn('add', '-A'); gn('commit', '-q', '-m', 'mixed');
    const n2 = cli(['HEAD~1..HEAD', '--json'], nt);
    const n2t = cli(['HEAD~1..HEAD'], nt);
    const n2h = n2.json?.hits || [];
    const pageHit = n2h.find((h) => h.file === 'src/page.html');
    check('N2 沒有 token 來源、但 page.html 自己定義了 :root 變數：那頁的 #445566 照常處理（沒有 record_only）、:root 定義不報；plain2.css 只記錄；exit 1',
      n2.code === 1 && n2h.length === 2 && pageHit?.value === '#445566' && !('record_only' in (pageHit || {})) && n2.json?.record_only === 1 && n2.json?.no_token_source === true,
      `code=${n2.code} ${JSON.stringify(n2h.map((h) => [h.file, h.value, h.record_only]))}`);
    check('N2 可讀輸出：只記錄的那筆標「・只記錄」、照常處理的不標；提醒一次；照常處理的判讀句還在',
      count(n2t.out, '・只記錄') === 1 && /src\/plain2\.css:1 {2}\[color-literal・只記錄・新色碼\]/.test(n2t.out) && /src\/page\.html:3 {2}\[color-literal\]/.test(n2t.out) && count(n2t.out, REMIND) === 1 && n2t.out.includes('命中不一定錯'),
      n2t.out.slice(0, 400));

    // N3 地圖在、但每個區塊的 token 來源都是「—」：仍算沒有 token 來源
    writeFileSync(join(tmp, 'map-no-token.md'), '# 設計語言區塊地圖\n\n| 區塊 | 檔案範圍 | 選擇器範圍 | token 來源 | dark 機制 | 框架 | CSS 方案 |\n|---|---|---|---|---|---|---|\n| 全站 | `src/**` | — | — | 無 | 無 | 純 CSS |\n');
    const n3 = cli(['HEAD~2..HEAD~1', '--map', join(tmp, 'map-no-token.md'), '--json'], nt);
    check('N3 地圖存在但沒列任何 token 檔：仍是沒有 token 來源、exit 3', n3.code === 3 && n3.json?.no_token_source === true && n3.json?.record_only === 2, `code=${n3.code} ${JSON.stringify({ nts: n3.json?.no_token_source, ro: n3.json?.record_only })}`);

    // N4 沒有 token 來源、0 筆命中：exit 0（真的乾淨），提醒照樣出現一次
    const n4 = cli(['--files', 'src/a.css'], nt);
    const n4j = cli(['--files', 'src/a.css', '--json'], nt);
    check('N4 沒有 token 來源、0 筆命中：exit 0、提醒照樣一次、JSON no_token_source=true record_only=0',
      n4.code === 0 && count(n4.out, REMIND) === 1 && n4j.json?.no_token_source === true && n4j.json?.record_only === 0, `code=${n4.code} ${n4.out.slice(0, 200)}`);

    // N5 只記錄的命中＋畫面檔讀不到：exit 3（有命中優先於沒掃完整），讀不到的檔照樣列出
    const sha = gn('rev-parse', 'HEAD').trim();
    writeFileSync(join(nt, 'src', 'plain3.css'), '.d { color: #0000ff; }\n');
    gn('add', 'src/plain3.css');
    gn('update-index', '--add', '--cacheinfo', `160000,${sha},src/sub.css`);
    gn('commit', '-q', '-m', 'n5');
    const n5 = cli(['HEAD~1..HEAD', '--json'], nt);
    const n5t = cli(['HEAD~1..HEAD'], nt);
    check('N5 只記錄的命中＋畫面檔讀不到：exit 3、unreadable_screen 列出 src/sub.css、可讀輸出不寫「exit 1」',
      n5.code === 3 && (n5.json?.unreadable_screen || []).includes('src/sub.css') && n5.json?.record_only === 1 && /1 個畫面檔讀不到、沒掃/.test(n5t.out) && !n5t.out.includes('exit 1'),
      `code=${n5.code} ${n5t.out.slice(0, 300)}`);

    // 反面 P1–P3：有 token 來源 → 與原本相同。每例分兩條：行為不變（舊版也該綠）、新欄位的值（false / 0 / null）
    /** 有 token 來源的輪次不能出現任何「只記錄」痕跡。 */
    const unchanged = (label, args) => {
      const j = cli([...args, '--json'], nt), t = cli(args, nt);
      const hs = j.json?.hits || [];
      check(`${label}：行為不變——exit 1、2 筆命中、命中物件沒有 record_only 欄、可讀輸出沒有「只記錄」與提醒、照常處理的判讀句還在`,
        j.code === 1 && t.code === 1 && hs.length === 2 && hs.every((h) => !('record_only' in h)) && !t.out.includes('只記錄') && !t.out.includes(REMIND) && t.out.includes('命中不一定錯'),
        `code=${j.code}/${t.code}\n     ${t.out.slice(0, 300)}`);
      check(`${label}：新欄位 no_token_source=false、record_only=0、token_reminder=null`,
        j.json?.no_token_source === false && j.json?.record_only === 0 && j.json?.token_reminder === null,
        JSON.stringify({ nts: j.json?.no_token_source, ro: j.json?.record_only, rem: j.json?.token_reminder }));
    };
    unchanged('P1 有 --tokens', ['HEAD~3..HEAD~2', '--tokens', 'src/tok.css']);
    writeFileSync(join(tmp, 'map-stale.md'), '# 設計語言區塊地圖\n\n| 區塊 | 檔案範圍 | 選擇器範圍 | token 來源 | dark 機制 | 框架 | CSS 方案 |\n|---|---|---|---|---|---|---|\n| 全站 | `src/**` | — | `src/gone.css` | 無 | 無 | 純 CSS |\n');
    unchanged('P2 地圖列了 token 檔但讀不到（地圖過期，不算沒有）', ['HEAD~3..HEAD~2', '--map', join(tmp, 'map-stale.md')]);
    unchanged('P3 --tokens 給的檔抽不到任何 token（給了就算有來源）', ['HEAD~3..HEAD~2', '--tokens', 'src/empty-tok.css']);
  }

  // 反面 P4：主 fixture（地圖列了 token 檔）——JSON 新欄位是 false / 0 / null、命中物件沒有 record_only、可讀輸出沒有只記錄與提醒
  {
    const p4 = cli(['HEAD~1..HEAD', '--json'], repo);
    const p4t = cli(['HEAD~1..HEAD'], repo);
    check('P4 主 fixture（有地圖 token）：行為不變——exit 1、命中沒有 record_only、可讀輸出沒有「只記錄」與提醒',
      p4.code === 1 && p4t.code === 1 && (p4.json?.hits || []).every((h) => !('record_only' in h)) && !p4t.out.includes('只記錄') && !p4t.out.includes('可以建立 token 檔'),
      `code=${p4.code}/${p4t.code}`);
    check('P4 主 fixture：新欄位 no_token_source=false、record_only=0、token_reminder=null',
      p4.json?.no_token_source === false && p4.json?.record_only === 0 && p4.json?.token_reminder === null,
      JSON.stringify({ nts: p4.json?.no_token_source, ro: p4.json?.record_only, rem: p4.json?.token_reminder }));
  }

  // ── #115 審查退回的回歸案例（RV1–RV5）：每條修正前紅、修正後綠，各附反面 ──
  {
    const rv = join(tmp, 'review');
    mkdirSync(join(rv, 'src'), { recursive: true });
    const gr = gitAt(rv);
    gr('init', '-q');
    writeFileSync(join(rv, 'src', 'a.css'), '.x { margin: 0; }\n');
    writeFileSync(join(rv, 'src', 'tok.css'), ':root { --c-red: #ff0000; }\n');
    // page.html 開頭自己定義色盤；後面 30 行樣式，檔尾的改動落在 hunk 看不到 :root 的地方
    const pageBase = ['<style>', ':root { --c-brand: #112233; }', ...Array.from({ length: 30 }, (_, i) => `.r${i} { margin: 0; }`), '</style>', '<p class="r1">x</p>'];
    writeFileSync(join(rv, 'src', 'page.html'), pageBase.join('\n') + '\n');
    gr('add', '-A'); gr('commit', '-q', '-m', 'base');
    writeFileSync(join(rv, 'src', 'plain.css'), '.a { color: #ff0000; font-family: "Brand", serif; }\n');
    gr('add', '-A'); gr('commit', '-q', '-m', 'plain');                       // HEAD~1..HEAD = 新檔 plain.css，2 筆
    const pageNew = [...pageBase, '<p style="color: #445566">late</p>'];   // 加在檔尾：-U0 的 hunk 只有這一行，看不到開頭的 :root
    writeFileSync(join(rv, 'src', 'page.html'), pageNew.join('\n') + '\n');
    writeFileSync(join(rv, 'src', 'a.css'), '.x { margin: 0; }\n.y { color: #00ff00; }\n');
    gr('add', '-A'); gr('commit', '-q', '-m', 'late');                        // 第 3 個 commit：page.html 檔尾一行、a.css 第 2 行
    const REMIND = '可以建立 token 檔';
    const mapAt = (name, body) => { const f = join(tmp, name); writeFileSync(f, body); return f; };
    const HEAD_OK = '| 區塊 | 檔案範圍 | 選擇器範圍 | token 來源 | dark 機制 | 框架 | CSS 方案 |\n|---|---|---|---|---|---|---|\n';
    const row = (tok) => `| 全站 | \`src/**\` | — | ${tok} | 無 | 無 | 純 CSS |\n`;
    const sig = (r) => `code=${r.code} ${JSON.stringify({ nts: r.json?.no_token_source, ro: r.json?.record_only, hits: (r.json?.hits || []).length, notes: r.json?.notes })}`;

    // RV1 地圖在、但區塊表認不出來（欄名寫成「Token 來源」、整張表不見、表頭對但沒有任何區塊）：不能當「沒有 token 來源」，照常擋並提示
    const q1 = [
      ['欄名寫成「Token 來源」', mapAt('q1-case.md', '# 地圖\n\n| 區塊 | 檔案範圍 | 選擇器範圍 | Token 來源 | dark 機制 | 框架 | CSS 方案 |\n|---|---|---|---|---|---|---|\n' + row('`src/tok.css`'))],
      ['整張表不見', mapAt('q1-none.md', '# 地圖\n\n（表格還沒畫）\n')],
      ['表頭對、沒有任何區塊', mapAt('q1-empty.md', '# 地圖\n\n' + HEAD_OK)],
    ];
    for (const [label, f] of q1) {
      const r = cli(['HEAD~2..HEAD~1', '--map', f, '--json'], rv);
      check(`RV1 地圖存在但${label}：不算沒有 token 來源——exit 1、no_token_source=false、命中沒有 record_only、notes 說區塊表認不出來 / 沒有區塊`,
        r.code === 1 && r.json?.no_token_source === false && (r.json?.hits || []).length === 2 && (r.json?.hits || []).every((h) => !('record_only' in h))
          && (r.json?.notes || []).some((n) => /區塊表/.test(n)) && r.json?.token_reminder === null, sig(r));
    }
    // 反面：沒有地圖、或表頭對且每區都是「—」→ 仍是沒有 token 來源（exit 3、notes 不多一句區塊表）
    const q1n = [['沒有地圖', ['HEAD~2..HEAD~1', '--json']], ['表頭對、token 來源都是「—」', ['HEAD~2..HEAD~1', '--map', mapAt('q1-dash.md', '# 地圖\n\n' + HEAD_OK + row('—')), '--json']]];
    for (const [label, args] of q1n) {
      const r = cli(args, rv);
      check(`RV1 反面 ${label}：仍是沒有 token 來源、exit 3、notes 沒有區塊表的提示`,
        r.code === 3 && r.json?.no_token_source === true && r.json?.record_only === 2 && !(r.json?.notes || []).some((n) => /區塊表/.test(n)), sig(r));
    }

    // RV4 token 來源欄只認像路徑的值：「無」「-」「N/A」（有沒有反引號都一樣）算空；反面：列了不存在的路徑仍照常擋（地圖過期）
    for (const tok of ['無', '-', 'N/A', '`N/A`', '`無`', '`:root`']) {
      const r = cli(['HEAD~2..HEAD~1', '--map', mapAt('q4.md', '# 地圖\n\n' + HEAD_OK + row(tok)), '--json'], rv);
      check(`RV4 token 來源寫「${tok}」：算空——沒有 token 來源、exit 3、不提示讀不到`,
        r.code === 3 && r.json?.no_token_source === true && !(r.json?.notes || []).some((n) => /讀不到/.test(n)) && (r.json?.tokens?.files || []).length === 0, sig(r));
    }
    {
      const r = cli(['HEAD~2..HEAD~1', '--map', mapAt('q4-gone.md', '# 地圖\n\n' + HEAD_OK + row('`src/gone.css` 的 `:root`')), '--json'], rv);
      check('RV4 反面 token 來源列了不存在的 `src/gone.css`（同格另寫 `:root`）：只取路徑那個、照常擋、提示讀不到',
        r.code === 1 && r.json?.no_token_source === false && JSON.stringify(r.json?.tokens?.files) === '["src/gone.css"]' && (r.json?.notes || []).some((n) => /src\/gone\.css 讀不到/.test(n)), sig(r));
    }
    // 像不像路徑和 screen-file-detect 的失效檢查第 1 條同一套（佔位字除外）：同一批反引號值，失效檢查報「不存在」的 = 掃描器當成 token 檔的 + 佔位字
    {
      const vals = ['src/tokens.css', 'tokens.scss', ':root', 'theme', '無', '-', 'N/A', 'a/b'];
      const mapText = '# 地圖\n\n' + HEAD_OK + vals.map((v) => row(`\`${v}\``)).join('');
      const fsNone = { exists: () => false, isFile: (p) => /q4-same\.md$/.test(p.replace(/\\/g, '/')), read: () => mapText, list: () => [] };
      const cm = SFD.checkMap({ root: tmp, mapPath: 'q4-same.md', fs: fsNone });
      const sfdPaths = cm.stale.filter((s) => s.rule === 1).map((s) => s.msg.replace(/^.*-> /, '')).sort();
      const ours = M.parseMap(mapText).regions.flatMap((r) => r.tokenFiles).sort();
      const PLACE = ['N/A'];
      check('RV4 像路徑的判斷與 checkMap 第 1 條一致（佔位字 N/A 除外）', JSON.stringify(ours) === JSON.stringify(sfdPaths.filter((p) => !PLACE.includes(p))),
        `掃描器 ${JSON.stringify(ours)}；checkMap ${JSON.stringify(sfdPaths)}`);
    }

    // RV2 --diff 模式只有 hunk：看不到檔案開頭的 :root 時，不能比 range 模式寬鬆
    {
      const patch = join(tmp, 'q2.patch');
      writeFileSync(patch, gr('diff', '-U0', '--no-color', 'HEAD~1', 'HEAD'));
      const range = cli(['HEAD~1..HEAD', '--json'], rv), diff = cli(['--diff', patch, '--json'], rv);
      const pick = (r, f) => (r.json?.hits || []).filter((h) => h.file === f);
      const rk = (r, f) => pick(r, f).map((h) => (h.record_only ? 'ro' : 'block')).join(',');
      check('RV2 同一個改動：page.html 自己有 :root，range 模式照常擋；--diff 模式也照常擋（不判成只記錄）',
        rk(range, 'src/page.html') === 'block' && rk(diff, 'src/page.html') === 'block', `range=${rk(range, 'src/page.html')} diff=${rk(diff, 'src/page.html')}`);
      // 不比 range 寬鬆：range 擋的每一筆 --diff 也擋；整體離開碼 --diff 不得比 range 鬆（1 最嚴）
      const loose = (range.json?.hits || []).filter((h) => !h.record_only).filter((h) => pick(diff, h.file).some((d) => d.line === h.line && d.record_only));
      check('RV2 --diff 不比 range 寬鬆：range 照常擋的命中 --diff 沒有一筆變成只記錄、離開碼一樣是 1',
        loose.length === 0 && range.code === 1 && diff.code === 1, `loose=${JSON.stringify(loose.map((h) => `${h.file}:${h.line}`))} codes ${range.code}/${diff.code}`);
      // 反面：--diff 裡的新檔（@@ -0,0 +1,N @@ 單一 hunk）內容完整，與 range 一樣只記錄
      const patchNew = join(tmp, 'q2-new.patch');
      writeFileSync(patchNew, gr('diff', '-U0', '--no-color', 'HEAD~2', 'HEAD~1'));
      const rn = cli(['HEAD~2..HEAD~1', '--json'], rv), dn = cli(['--diff', patchNew, '--json'], rv);
      check('RV2 反面 --diff 的新檔（整檔都在 hunk 裡）：與 range 相同，2 筆只記錄、exit 3',
        rn.code === 3 && dn.code === 3 && dn.json?.record_only === 2, `range ${sig(rn)} / diff ${sig(dn)}`);
      // 反面：--files 是完整內容，自己沒變數的檔照舊只記錄
      const fl = cli(['--files', 'src/plain.css', '--json'], rv);
      check('RV2 反面 --files（完整內容）：自己沒變數的檔照舊只記錄、exit 3', fl.code === 3 && fl.json?.record_only === 2, sig(fl));
    }

    // RV5 提醒只在至少掃了一個畫面檔時出現；反面：掃了畫面檔、0 筆命中仍提醒（N4）
    {
      writeFileSync(join(rv, 'notes.md'), '# 筆記\n');
      const j = cli(['--files', 'notes.md', '--json'], rv), t = cli(['--files', 'notes.md'], rv);
      check('RV5 沒有掃到任何畫面檔：不印「可以建立 token 檔」、token_reminder=null（no_token_source 照實是 true）、exit 0',
        j.code === 0 && j.json?.token_reminder === null && j.json?.no_token_source === true && (j.json?.scanned || []).length === 0 && !t.out.includes(REMIND),
        `code=${j.code} rem=${j.json?.token_reminder} ${t.out.slice(0, 200)}`);
      writeFileSync(join(rv, 'src', 'clean.css'), '.z { margin: 0; }\n');
      const s = cli(['--files', 'src/clean.css', '--json'], rv);
      check('RV5 反面 掃了一個畫面檔、沒有命中：token_reminder 照給', s.code === 0 && (s.json?.token_reminder || '').includes(REMIND), sig(s));
    }
  }

  // RV3 新檔 / 空檔看同類：同目錄同類型的檔再多，讀檔次數也不超過 3 ＋ 被判的檔本身；判定與 screen-file-detect 用真檔案系統判的一樣
  {
    const dir = join(tmp, 'many', 'app');
    mkdirSync(dir, { recursive: true });
    const names = Array.from({ length: 20 }, (_, i) => `s${String(i).padStart(2, '0')}.php`);
    // 只有排序第 2 個達門檻：判定器看前 3 個，要判成畫面檔
    names.forEach((n, i) => writeFileSync(join(dir, n), i === 1 ? `<?php\n$a = '<div class="x">';\n$b = '<span class="y">';\n$c = '<p class="z">';\n` : '<?php\nreturn 1;\n'));
    writeFileSync(join(dir, 'new.php'), '');
    const root = join(tmp, 'many');
    let reads = 0;
    const readAt = (p) => { reads++; try { return readFileSync(join(root, p), 'utf8'); } catch { return null; } };
    const listDir = (d) => (d === 'app' ? [...names, 'new.php'] : []);
    for (const [label, content] of [['空檔', ''], ['新檔', null]]) {
      reads = 0;
      const j = M.judgeScreen('app/new.php', { root, content, readAt, listDir });
      const ref = SFD.judge('app/new.php', { root, fs: content == null ? { ...SFD_FS, isFile: (p) => !/new\.php$/.test(p) && SFD_FS.isFile(p) } : SFD_FS });
      check(`RV3 ${label}、同目錄 20 個同類型檔：讀檔 ${reads} 次（上限 4）、判定與 screen-file-detect 相同（${ref.verdict}）`,
        reads <= 4 && j.screen === (ref.verdict === 'SCREEN') && j.how === ref.how, `reads=${reads} 掃描器 ${j.screen}/${j.how} 判定器 ${ref.verdict}/${ref.how}`);
    }
    // 同一輪多個新檔在同一個目錄：共用快取，同類檔只讀一次
    reads = 0;
    const cache = {};
    const only = (d) => (d === 'app' ? names : []);   // 兩次看的是同一組同類檔（不含彼此）
    M.judgeScreen('app/new.php', { root, content: '', readAt, listDir: only, cache });
    M.judgeScreen('app/new2.php', { root, content: '', readAt, listDir: only, cache });
    check('RV3 同一輪兩個新檔在同一目錄：共用快取，同類檔總共只讀 3 次以內', reads <= 3, `reads=${reads}`);
    // 反面：listDir 列到的子目錄不能被當成同類檔（range 模式的 ls-tree 會列出 tree）
    reads = 0;
    const j2 = M.judgeScreen('app/new.php', { root, content: '', readAt: (p) => (p === 'app/s01.php' ? null : readAt(p)), listDir: () => ['s01.php', 's02.php'] });
    check('RV3 反面 列到的名稱讀不到內容（例如其實是目錄）：當成空內容、不達門檻、判 NOT', j2.screen === false, JSON.stringify(j2));
  }

  // ── #115 試跑回歸（T1、T2、T4；T3 提醒轉告次數在文件，契約 P26 守）：fixture history/，每條修正前紅、修正後綠，各附反面 ──
  {
    const hx = join(tmp, 'history');
    mkdirSync(hx);
    const gh = gitAt(hx);
    gh('init', '-q');
    cpSync(join(FX, 'history', 'base'), hx, { recursive: true });
    gh('add', '-A'); gh('commit', '-q', '-m', 'base');
    cpSync(join(FX, 'history', 'head'), hx, { recursive: true });
    gh('add', '-A'); gh('commit', '-q', '-m', 'head');
    const H = expected.history;
    const S = 'assets/site.css';
    const sig = (r) => `code=${r.code} ${JSON.stringify({ nts: r.json?.no_token_source, ro: r.json?.record_only, hits: (r.json?.hits || []).map((h) => `${h.file}:${h.line} ${h.value}`), notes: r.json?.notes })}`;
    /** 命中逐筆比之外，再比 base_seen（期望有寫才比；期望沒寫的命中不得帶 base_seen）。 */
    const seenBad = (hits, want) => want.flatMap((w) => {
      const h = (hits || []).find((x) => x.file === w.file && x.kind === w.kind && x.value === w.value && x.text.includes(w.at));
      if (!h) return [];
      if ('base_seen' in w) return h.base_seen === w.base_seen ? [] : [`${w.file} ${w.value} base_seen 應 ${w.base_seen} 得 ${h.base_seen}`];
      return 'base_seen' in h ? [`${w.file} ${w.value} 不該有 base_seen（有 token 來源）`] : [];
    });

    const nt = cli(['HEAD~1..HEAD', '--json'], hx), ntt = cli(['HEAD~1..HEAD'], hx);
    const ntHits = nt.json?.hits || [];
    // T1 token 檔不從檔名猜：地圖沒列、也沒給 --tokens 的 theme.css / tokens.css 照掃
    check('T1 檔名像 token 檔（theme.css、tokens.css）但地圖與 --tokens 都沒列：照掃，不以「token 檔」略過；theme.css 的寫死色值照報',
      ['assets/theme.css', 'assets/tokens.css'].every((f) => (nt.json?.scanned || []).some((s) => s.file === f)) && !(nt.json?.skipped || []).some((s) => /token 檔/.test(s.why))
        && ntHits.some((h) => h.file === 'assets/theme.css' && h.value === '#445566'),
      JSON.stringify({ skipped: (nt.json?.skipped || []).map((s) => `${s.file}:${s.why}`), scanned: (nt.json?.scanned || []).map((s) => s.file) }));
    check('T1 反面 只定義變數的 tokens.css（沒有 token 來源）：照掃、0 筆——自己的變數定義就是它的 token，不報',
      !ntHits.some((h) => h.file === 'assets/tokens.css'), JSON.stringify(ntHits.filter((h) => h.file === 'assets/tokens.css')));
    // T2＋T4：沒有 token 來源。舊行只加 white-space 不算；其餘逐筆比，並比 base_seen（沿用幾次 / 0 = 新色碼）
    check('T2/T4 沒有 token 來源：exit 3、全部只記錄', nt.code === 3 && ntHits.length > 0 && ntHits.every((h) => h.record_only === true), sig(nt));
    sameHits('T2/T4 沒有 token 來源（HEAD~1..HEAD）', ntHits, H.no_token_hits);
    const sb = seenBad(ntHits, H.no_token_hits);
    check('T2 沒有 token 來源：每筆色值標 base 版本畫面檔裡出現幾次（Markdown 與 dist/ 產物裡的不算；大小寫、rgba 寫法不同算同色）', sb.length === 0, sb.join('；'));
    check('T2 可讀輸出：新色碼標「・新色碼」、沿用的標「・沿用」，摘要一行分開計數，判讀提到新色碼要交代來由',
      /assets\/site\.css:3 {2}\[color-literal・新色碼\] {2}#222222/.test(ntt.out) && /assets\/site\.css:7 {2}\[color-literal・沿用 1 次\] {2}#8B5E3C/.test(ntt.out)
        && /沿用 4 筆、新色碼 3 筆/.test(ntt.out) && /新色碼/.test(ntt.out.split('\n').filter((l) => l.startsWith('判讀')).join('')),
      ntt.out.slice(0, 600));
    check('T4 舊行只多加一個屬性：那行原本就有的 #6d4528 不算命中；同一段新增的 .price-sale 照報；JSON carried_over=1',
      !ntHits.some((h) => h.file === S && h.text.startsWith('.price {')) && ntHits.some((h) => h.text.startsWith('.price-sale')) && nt.json?.carried_over === 1,
      JSON.stringify({ carried: nt.json?.carried_over, price: ntHits.filter((h) => h.text.startsWith('.price')).map((h) => h.text) }));
    check('T4 反面 舊行的值被換掉（.tag #111111 → #222222）：新值照報', ntHits.some((h) => h.value === '#222222'), '');

    // <base> 模式（base 到工作區）：與 a..b 相同
    const wb = cli(['HEAD~1', '--json'], hx);
    sameHits('T2/T4 <base> 模式（HEAD~1 到工作區）', wb.json?.hits, H.no_token_hits);
    const wsb = seenBad(wb.json?.hits, H.no_token_hits);
    check('T2 <base> 模式：base_seen 與 a..b 相同', wsb.length === 0, wsb.join('；'));

    // 有 token 來源：舊行規則照樣適用（不逼人改這次沒碰的顏色）；沒有沿用 / 新色碼標記（建議欄已經說了接不接近）
    const tk = cli(['HEAD~1..HEAD', '--tokens', 'assets/brand-tokens.css', '--json'], hx), tkt = cli(['HEAD~1..HEAD', '--tokens', 'assets/brand-tokens.css'], hx);
    check('T4 有 token 來源：exit 1、命中都沒有 record_only', tk.code === 1 && (tk.json?.hits || []).every((h) => !('record_only' in h)), sig(tk));
    sameHits('T4 有 token 來源（--tokens）', tk.json?.hits, H.token_hits);
    const tsb = seenBad(tk.json?.hits, H.token_hits);
    check('T2 反面 有 token 來源：命中不帶 base_seen、可讀輸出沒有「新色碼」「沿用」', tsb.length === 0 && !/新色碼|・沿用/.test(tkt.out), tsb.join('；') + tkt.out.slice(0, 300));

    // --diff（-U0）：舊側只有 hunk 裡的刪除行，照樣認得出舊行原本的值；沒有 base 版本可比，不標 base_seen、注意事項明說
    const patch = join(tmp, 'history.patch');
    writeFileSync(patch, gh('diff', '-U0', '--no-color', 'HEAD~1', 'HEAD'));
    const dp = cli(['--diff', patch, '--json'], hx);
    const dpWant = H.no_token_hits.map(({ base_seen, ...w }) => w);
    sameHits('T4 --diff（-U0 patch）：舊行原本的值同樣不算', dp.json?.hits, dpWant);
    check('T2 --diff 沒有 base 版本可比：命中不帶 base_seen、notes 說分不出沿用與新色碼',
      (dp.json?.hits || []).every((h) => !('base_seen' in h)) && (dp.json?.notes || []).some((n) => /分不出沿用/.test(n)), sig(dp));
  }

  // 離開碼優先序（純函式）：有要處理的命中 1 > 只記錄 3 > 讀不到 2 > 0
  {
    const ec = typeof M.exitCode === 'function' ? M.exitCode : null;
    const cases = [[[1, 0, 0], 1], [[1, 5, 1], 1], [[0, 2, 0], 3], [[0, 2, 1], 3], [[0, 0, 1], 2], [[0, 0, 0], 0]];
    const bad = ec ? cases.filter(([a, want]) => ec(...a) !== want).map(([a, want]) => `${a} 應 ${want} 得 ${ec(...a)}`) : ['沒有 exitCode 函式'];
    check('exitCode：要處理的命中 1 > 只記錄 3 > 讀不到 2 > 乾淨 0（6 例）', bad.length === 0, bad.join('；'));
  }

  // exit code 0 / 2
  const codes = [
    ['HEAD..HEAD（沒有改動）', ['HEAD..HEAD'], repo, 0],
    ['range 裡的 commit 不存在', ['nope..HEAD'], repo, 2],
    ['單一 base 不存在', ['no-such-branch'], repo, 2],
    ['不認得的選項', ['--bogus'], repo, 2],
    ['兩個 range', ['HEAD~1', 'HEAD'], repo, 2],
    ['--files 讀不到', ['--files', 'missing.vue'], repo, 2],
    ['--tokens 讀不到', ['--tokens', 'missing.css'], repo, 2],
    ['--map 讀不到', ['--map', 'missing.md'], repo, 2],
    ['不是 git repo', [], tmp, 2],
  ];
  const cb = codes.map(([n, a, cwd, want]) => [n, cli(a, cwd).code, want]).filter(([, got, want]) => got !== want).map(([n, got, want]) => `${n}：應 ${want} 得 ${got}`);
  check(`exit code：${codes.length} 種情境（沒命中 0、用法錯誤 2）`, cb.length === 0, cb.join('；'));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failed === 0 ? '\nALL PASS' : `\n${failed} FAIL`);
process.exitCode = failed === 0 ? 0 : 1;
