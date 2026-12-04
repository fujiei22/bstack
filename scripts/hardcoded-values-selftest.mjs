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
 * 做法：把 scripts/test-fixtures/hardcoded-values/ 的 base/ 與 head/ 依序 commit 進一個臨時 git repo，untracked/ 疊上去不 add，
 * 用四種模式（a..b、a...b、--diff、工作區）跑 CLI，結果與 expected.json 逐筆比對（不多不少）。
 */
import { spawnSync, execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = process.env.HARDCODED_VALUES_SCRIPT || join(HERE, 'hardcoded-values.mjs');
const FX = join(HERE, 'test-fixtures', 'hardcoded-values');
const expected = JSON.parse(readFileSync(join(FX, 'expected.json'), 'utf8'));
const M = await import(pathToFileURL(SCRIPT).href);

let failed = 0;
/** 記一筆檢查結果；不過時印出細節。 */
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : `\n     ${detail}`}`);
}

/** 跑 CLI，回 {code, out, json}（加了 --json 時解析 stdout）。 */
function cli(args, cwd) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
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

  let threw = false;
  try { M.loadScreenRules('# x\n## §畫面檔判斷\n沒有清單\n'); } catch { threw = true; }
  const rules = M.loadScreenRules();
  check('loadScreenRules：從 design-language 讀得到六張清單與 pattern；格式壞掉時丟錯（不默默用空清單）',
    threw && rules.layer1.includes('.vue') && rules.code.includes('.php') && rules.codeThreshold >= 1 && rules.otherThreshold >= 1);

  const kinds = [['a.blade.php', true], ['list.tpl.php', true], ['b.service.ts', false], ['_base.pug', true], ['x.md', false], ['yarn.lock', false],
    ['logo.svg', false], ['app.js.map', false], ['Dockerfile', false], ['a.spec.ts', false], ['src/__tests__/a.vue', true], ['tests/a.php', false],
    ['.github/workflows/ci.yml', false], ['db/migrations/001.sql', false]];
  const kb = kinds.filter(([n, s]) => M.judgeScreen(n, { rules }).screen !== s).map(([n, s]) => `${n} 應為 ${s}`);
  const ctl = Array(5).fill(`$h .= '<div class="x">';`).join('\n');
  if (!M.judgeScreen('a/AdminController.php', { rules, content: ctl }).screen) kb.push('5 行帶 class 標籤的 .php 應判畫面檔');
  if (M.judgeScreen('a/AdminController.php', { rules, content: ctl.split('\n').slice(1).join('\n') }).screen) kb.push('4 行不應判畫面檔');
  if (!M.judgeScreen('a/x.mjml', { rules, mapTypes: ['.mjml'] }).screen) kb.push('地圖類型 .mjml 應判畫面檔');
  if (!M.judgeScreen('a/New.php', { rules, content: '', siblings: () => [ctl] }).screen) kb.push('空檔應看同目錄同類型的既有檔');
  check(`judgeScreen：${kinds.length + 4} 個檔名 / 內容的畫面檔判斷照 design-language 三層`, kb.length === 0, kb.join('；'));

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
  const art = [['index-BGVj11vq.css', null, true], ['index-Dzc_OtC-.js', null, true], ['main.3f2a9c1b.js', null, true], ['app.min.css', null, true], ['legacy.css', longOne, true],
    ['card-variant2.css', null, false], ['date-picker.css', null, false], ['index-Button12.js', null, false], ['Icon.vue', manyLines, false], ['deadbeef.css', null, false]];
  const ab = art.filter(([n, c, want]) => M.isBuiltArtifact(n, c) !== want).map(([n, , want]) => `${n} 應為 ${want}`);
  check(`isBuiltArtifact：${art.length} 個檔名 / 內容（5 個產物要略過、5 個正常檔不能誤殺）`, ab.length === 0, ab.join('；'));

  // font 簡寫只取字族；只有大小 / 行高 / inherit 的簡寫不算寫死字型
  const fsh = M.scanContent('a.css', ['.a{font:600 .85rem "JetBrains Mono",monospace}', '.b{font:700 .8em/1.2 Menlo, monospace}', '.c{font:inherit}', '.d{font:12px/1.5 var(--font-body)}'].join('\n'),
    new Set([1, 2, 3, 4]), { tokens: [] });
  check('font 簡寫：只取字族（去掉字重、大小、行高）；inherit 與 var() 不報', fsh.map((h) => h.value).join(' | ') === '"JetBrains Mono",monospace | Menlo, monospace', fsh.map((h) => h.value).join(' | '));

  // 同一行同一個值出現兩次只報一筆；不同值各報一筆
  const dd = M.scanContent('a.css', '.x { background-image: linear-gradient(#262223, #262223), linear-gradient(#3a8dff, #41b8b8); }\n', new Set([1]), { tokens: [] });
  check('同一行同種同值只報一筆、不同值各報', dd.length === 3, JSON.stringify(dd.map((h) => h.value)));
}

// ── 2. 臨時 git repo，四種模式 ─────────────────────────────────────────────
const tmp = mkdtempSync(join(tmpdir(), 'bstack-hv-'));
const repo = join(tmp, 'repo');
mkdirSync(repo);
try {
  const git = (...a) => execFileSync('git', ['-c', 'user.name=selftest', '-c', 'user.email=selftest@example.invalid', '-c', 'core.autocrlf=false', ...a], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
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

  const r8 = cli(['HEAD~1..HEAD'], repo);
  check('可讀輸出：每筆有 檔:行、為什麼、原文，結尾有判讀提醒', /src\/components\/Card\.vue:\d+ {2}\[/.test(r8.out) && r8.out.includes('為什麼：') && r8.out.includes('原文：') && r8.out.includes('命中不一定錯'), r8.out.slice(0, 400));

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
