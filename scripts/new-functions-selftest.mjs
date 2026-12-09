/**
 * new-functions.mjs 的自測（零依賴；需要 git）。契約 P27 會跑它。
 *   node scripts/new-functions-selftest.mjs
 *   NEW_FUNCTIONS_SCRIPT=<別的版本> node scripts/new-functions-selftest.mjs   # 突變測試：拿改壞的版本跑，確認會變紅
 * exit 0 = 全過；1 = 有不符。
 *
 * 兩面都要測：
 *   正面：同名（跨語言寫法：箭頭函式）、同詞（formatDate / dateFormat）、相近（parse_date_str / parseDate，跨語言）、
 *         複數（getUserNames / getUserName）、這次新增的兩個檔互相對上（平行施工各寫一份）、未追蹤檔算新增
 *   反面：沒改到的既有定義不列、註解掉的定義不列、測試檔與 vendor 不列也不當候選、常見名稱不找候選、毫不相干的名稱沒有候選、
 *         base 不存在與不是 git repo → exit 2
 * 做法：在臨時目錄建 git repo，base 一個 commit、head 一個 commit、再疊未追蹤檔，用 CLI 的 --json 比對。
 */
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = process.env.NEW_FUNCTIONS_SCRIPT || join(HERE, 'new-functions.mjs');
const M = await import(pathToFileURL(SCRIPT).href);

let failed = 0;
/** 記一筆檢查結果；不過時印出細節。 */
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : `\n     ${detail}`}`);
}

/** 跑 CLI，回 {code, out, json}。 */
function cli(args, cwd) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8', timeout: 60000 });
  let json = null;
  if (args.includes('--json')) { try { json = JSON.parse(r.stdout); } catch { /* 留 null，下面比對會紅 */ } }
  return { code: r.status, out: (r.stdout || '') + (r.stderr || ''), json };
}

/** 寫一批檔（路徑 → 內容），自動建目錄。 */
function put(root, files) {
  for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), t); }
}

// ── 1. 名稱拆詞與相近度（純函式）
check('words：camelCase / snake / Verb-Noun / 連續大寫 / 複數',
  JSON.stringify([M.words('formatDate'), M.words('parse_date_str'), M.words('Get-UserNames'), M.words('XMLHttpRequest')])
  === JSON.stringify([['format', 'date'], ['parse', 'date', 'str'], ['get', 'user', 'name'], ['xml', 'http', 'request']]));
check('similarity：同名 / 同詞 / 相近 / 無',
  [M.similarity('formatDate', 'FormatDate'), M.similarity('formatDate', 'dateFormat'), M.similarity('parse_date_str', 'parseDate'), M.similarity('buildReport', 'formatDate'), M.similarity('getUser', 'getOrder')].join(',')
  === '同名,同詞,相近,,');

// ── 2. 端到端：臨時 repo
const root = mkdtempSync(join(tmpdir(), 'new-functions-'));
const g = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
try {
  g('init', '-q'); g('config', 'user.email', 'selftest@example.com'); g('config', 'user.name', 'selftest'); g('config', 'core.autocrlf', 'false');
  put(root, {
    'src/utils/date.js': 'export function formatDate(d) {\n  return d.toISOString();\n}\nexport const parseDate = (s) => new Date(s);\n',
    'app/Helpers.php': '<?php\nclass Helpers {\n  public static function getUserName($id) { return "x"; }\n}\n',
    'node_modules/lib/index.js': 'function buildMonthlyReport() {}\n',
    'tests/helpers.js': 'function normalizePhone(p) { return p; }\n',
  });
  g('add', '-A'); g('commit', '-qm', 'base');
  const base = g('rev-parse', 'HEAD').trim();
  put(root, {
    'src/report.js': [
      'const formatDate = (d) => d.toString();',
      'function dateFormat(x) {',
      '  return x;',
      '}',
      '// function oldThing() {',
      'function render() {',
      '}',
      'function buildMonthlyReport(rows) {',
      '  return rows;',
      '}',
      '',
    ].join('\n'),
    'lib/text.py': 'def parse_date_str(s):\n    return s\n',
    'src/a.js': 'export function normalizePhone(p) { return p; }\n',
    'src/b.js': 'export function normalizePhone(p) { return p.trim(); }\n',
  });
  g('add', '-A'); g('commit', '-qm', 'head');
  put(root, { 'src/extra.js': 'export function getUserNames(ids) {\n  return ids;\n}\n', 'tests/new.test.js': 'function getUserNames() {}\n' });

  const r = cli([base, '--json'], root);
  check('base 模式 exit 0 且輸出 JSON', r.code === 0 && r.json, r.out.slice(0, 300));
  const nf = (r.json && r.json.new_functions) || [];
  const by = (file, name) => nf.find((x) => x.file === file && x.name === name);
  const kinds = (x) => (x ? x.candidates.map((c) => `${c.kind}:${c.file}:${c.name}${c.also_new ? '*' : ''}`).sort().join(' | ') : 'MISSING');

  const listed = nf.map((x) => `${x.file}:${x.name}`).sort().join(' ');
  const want = ['lib/text.py:parse_date_str', 'src/a.js:normalizePhone', 'src/b.js:normalizePhone', 'src/extra.js:getUserNames',
    'src/report.js:buildMonthlyReport', 'src/report.js:dateFormat', 'src/report.js:formatDate', 'src/report.js:render'].sort().join(' ');
  check('只列這次新增的定義（既有、註解掉、測試檔、vendor 都不列）', listed === want, `實際：${listed}`);
  check('同名：箭頭函式 formatDate 對上既有 function formatDate；同檔的 dateFormat 也對上（同詞、也是這次新增）',
    kinds(by('src/report.js', 'formatDate')) === '同名:src/utils/date.js:formatDate | 同詞:src/report.js:dateFormat*', kinds(by('src/report.js', 'formatDate')));
  check('同詞：dateFormat 對上 formatDate（既有與這次新增各一）',
    kinds(by('src/report.js', 'dateFormat')) === '同詞:src/report.js:formatDate* | 同詞:src/utils/date.js:formatDate', kinds(by('src/report.js', 'dateFormat')));
  check('相近、跨語言：parse_date_str（py）對上 parseDate（js）', kinds(by('lib/text.py', 'parse_date_str')) === '相近:src/utils/date.js:parseDate', kinds(by('lib/text.py', 'parse_date_str')));
  check('複數視為同詞、未追蹤檔算新增：getUserNames 對上 PHP getUserName；測試檔的同名不當候選',
    kinds(by('src/extra.js', 'getUserNames')) === '同詞:app/Helpers.php:getUserName', kinds(by('src/extra.js', 'getUserNames')));
  check('平行施工各寫一份：a.js 與 b.js 的 normalizePhone 互相對上、標也是這次新增（測試檔那份不算）',
    kinds(by('src/a.js', 'normalizePhone')) === '同名:src/b.js:normalizePhone*' && kinds(by('src/b.js', 'normalizePhone')) === '同名:src/a.js:normalizePhone*',
    `${kinds(by('src/a.js', 'normalizePhone'))} / ${kinds(by('src/b.js', 'normalizePhone'))}`);
  const rd = by('src/report.js', 'render');
  check('常見名稱照列、不找候選', rd && rd.common === true && rd.candidates.length === 0);
  check('毫不相干的名稱沒有候選（vendor 的同名不算）', kinds(by('src/report.js', 'buildMonthlyReport')) === '', kinds(by('src/report.js', 'buildMonthlyReport')));

  const w = cli(['--json'], root);
  const wl = ((w.json && w.json.new_functions) || []).map((x) => `${x.file}:${x.name}`).join(' ');
  check('省略 base = HEAD 到工作區：只剩未追蹤的 getUserNames', w.code === 0 && wl === 'src/extra.js:getUserNames', `exit ${w.code}：${wl}`);
  const t = cli([base], root);
  check('文字輸出第一行是結論', /^新增函式：8 個，其中 \d+ 個有名稱相近的既有函式/.test(t.out), t.out.split('\n')[0]);

  check('base 不存在 → exit 2', cli(['no-such-ref'], root).code === 2);
} finally {
  rmSync(root, { recursive: true, force: true });
}
const outside = mkdtempSync(join(tmpdir(), 'new-functions-nogit-'));
try { check('不是 git repo → exit 2', cli([], outside).code === 2); } finally { rmSync(outside, { recursive: true, force: true }); }

console.log(failed ? `\n${failed} FAIL` : '\nALL PASS');
process.exit(failed ? 1 : 0);
