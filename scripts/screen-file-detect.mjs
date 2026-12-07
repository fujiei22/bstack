/**
 * 畫面檔判定器——design-language §畫面檔判斷 的三層規則唯一實作（零依賴，只用 node 內建模組）。
 *
 * 為什麼是腳本不是文字：三層規則有十幾條清單與兩個門檻，原本寫成文字讓 brainstorm 與 design-language 各抄一份、
 * 由 AI 照文字跑 Grep；條件一多，照做出錯的機會變大，兩份也會漂。規則改住在這裡，skill 只寫怎麼讀輸出。
 *
 * 三層（任一層命中就算畫面檔，後面不看）：
 *   第 1 層 內建副檔名（LAYER1）——不讀檔
 *   第 2 層 專案地圖 `## 本專案畫面檔類型` 段學到的類型——只讀地圖那一段
 *   第 3 層 依類型分流：排除（二進位 / 圖 / 產物 / 無副檔名 / File-type 硬規則 / 鎖檔 / 測試）→ 樣板複合類型 → 樣式 / 樣板語言
 *          → 文件 / 資料不算 → 程式碼數帶 class / style 的標籤 CODE_MIN 行以上 → 其他類型 OTHER_MIN 行以上；
 *          新檔或空檔看同目錄同類型既有檔最多 3 個
 * 判定前先剔除 skill 定義目錄（路徑含 `skills/<name>/` 且該目錄有 SKILL.md）底下的檔——那是工具範本，不是專案介面。
 *
 * 用法（在被施工的專案根目錄跑；plugin 根 = 呼叫端 skill 的 Base directory 往上兩層）：
 *   node <plugin 根>/scripts/screen-file-detect.mjs [--root <專案根>] [--map <地圖路徑|none>] <改動檔>...
 *     每檔一行「SCREEN|NOT|EXCLUDED <tab> name|count|- <tab> 路徑 <tab> 依據」，最後一行 involved=true|false
 *   node <plugin 根>/scripts/screen-file-detect.mjs --check-map [--root <專案根>] [--map <地圖路徑>] [<改動檔>...]
 *     design-language §失效檢查 第 1、2、4、5 條；每條命中印「STALE <條號> <tab> 說明」，最後一行 map=ok|stale|absent
 *   node <plugin 根>/scripts/screen-file-detect.mjs --selftest
 *     跑 tests/fixtures/screen-file-detect/ 的 fixture；契約 P11 也 import selftest() 跑同一批
 * 被 import 時不跑 CLI，只匯出常數與函式。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 第 1 層：內建副檔名。rules.md §設計語言對齊 與四處觸發用引用重列這張，契約 P11 守逐值相等。 */
export const LAYER1 = ['.css', '.scss', '.tsx', '.jsx', '.vue', '.svelte', '.html'];
/** 第 2 層讀的地圖段標題；design-language §`design-map.md` 格式 與 §失效檢查 用同一個字串。 */
export const MAP_HEAD = '## 本專案畫面檔類型';
/** 第 3 層第 2 條：樣板複合類型的內層段（`.blade.php` 的 blade）——標記語言或樣板引擎名稱。 */
export const TPL_INNER = 'html xml svg blade twig erb jinja jinja2 j2 tpl phtml haml slim hbs handlebars mustache ejs liquid njk'.split(' ');
/** 第 3 層第 3 條：樣式 / 樣板語言，看名稱就算。冷啟動（專案還沒有地圖）時的備援；主力是第 2 層學到的類型。 */
export const NAMED = ('.sass .less .styl .stylus .pcss .postcss .pug .jade .haml .slim .twig .erb .hbs .handlebars .mustache .ejs .liquid ' +
  '.njk .jinja .jinja2 .j2 .tpl .phtml .htm .xhtml .astro .cshtml .razor .jsp .aspx .gohtml .marko').split(' ');
/** 第 3 層第 4 條：文件 / 資料類型，不算。= request-review §副檔名分流 純文件列 − 第 1 層（契約 P11 守）。 */
export const DOC = '.md .txt .json .yml .yaml .toml .csv'.split(' ');
/** 第 3 層第 5 條：程式碼類型，數行。= request-review §副檔名分流 程式碼列 − 第 1 層（契約 P11 守）。 */
export const CODE = '.js .mjs .cjs .ts .py .go .rs .sql .java .cs .cpp .c .h .rb .php .kt .swift .sh .ps1'.split(' ');
/** 程式碼類型的門檻：帶 class / style 的標籤命中幾行以上才算（2026-12-07 由 5 改 3，比較見施工紀錄）。 */
export const CODE_MIN = 3;
/** 其他類型的門檻：不是程式語言，出現一行帶 class 的標籤就是在寫標記。 */
export const OTHER_MIN = 1;
/**
 * 「同一行有帶 class / className / style 屬性的標籤」。只看「有沒有 class=」會把字串、註解、i18n 的 {{name}} 算進來。
 * 屬性名前面必須是空白：`data-class=` `data-style=` 是資料屬性不是樣式（\b 會把 `-` 後面也當成字界）。
 */
export const CLASS_TAG = /<[a-zA-Z][a-zA-Z0-9-]*\s[^<>]*(?<=\s)(class|className|style)=["'{]/;

// 第 3 層第 1 條：二進位檔與圖片（含 .svg）、建置產物 .map
const BINARY = new Set(('.png .jpg .jpeg .gif .webp .avif .bmp .ico .tif .tiff .svg .woff .woff2 .ttf .otf .eot .mp4 .webm .mov .avi ' +
  '.mp3 .wav .ogg .flac .zip .gz .tgz .rar .7z .tar .pdf .psd .ai .sketch .fig .xd .exe .dll .so .dylib .class .jar .map').split(' '));
// 第 3 層第 1 條：rules.md §File-type 硬規則 表列的密鑰、CI / CD、Infra、Shell config 類型
const FILE_TYPE = [/(^|\/)\.env(\.[^/]+)?$/, /\.key$/, /\.pem$/, /(^|\/)credentials\.[^/]+$/, /(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/,
  /(^|\/)\.gitlab-ci\.ya?ml$/, /(^|\/)dockerfile[^/]*$/i, /(^|\/)docker-compose[^/]*\.ya?ml$/, /\.tf$/, /(^|\/)\.(bashrc|zshrc|npmrc|gitconfig)$/];

/** 測試目錄：路徑任一段是 __tests__ / tests / e2e。 */
const TEST_DIR = /(^|\/)(__tests__|tests|e2e)\//;

const fwd = (p) => p.replace(/\\/g, '/');
const baseName = (p) => fwd(p).split('/').at(-1);

/**
 * 取檔名的「類型」：去掉開頭的點後，有兩個以上的點、且倒數第二段以英文字母開頭 → 最後兩段，否則最後一段；沒有點回空字串。
 * 例 `user.profile.blade.php` → `.blade.php`、`jquery-3.2.1.js` → `.js`、`.gitignore` → ``。
 */
export function typeOf(name) {
  const p = baseName(name).replace(/^\.+/, '').split('.');
  if (p.length < 2) return '';
  return '.' + (p.length >= 3 && /^[A-Za-z]/.test(p.at(-2)) ? p.slice(-2) : p.slice(-1)).join('.');
}

/** 依第 3 層第 2–6 條「不讀檔」的部分把檔名分類：tpl（樣板複合）/ named（樣式樣板語言）/ doc / code / other。 */
export function kindOf(name) {
  const segs = typeOf(name).slice(1).split('.'), last = '.' + segs.at(-1).toLowerCase();
  if (segs.length === 2 && CODE.includes(last) && TPL_INNER.includes(segs[0].toLowerCase())) return 'tpl';
  if (NAMED.includes(last)) return 'named';
  if (DOC.includes(last)) return 'doc';
  return CODE.includes(last) ? 'code' : 'other';
}

/** 數一段文字有幾行命中 CLASS_TAG（等同 Grep count 模式）。 */
export function countClassTags(text) {
  return text.split('\n').filter((l) => CLASS_TAG.test(l)).length;
}

/** 切出 markdown 的一個 `## ` 段（不含標題行），到下一個 `## ` 為止；找不到回 null。 */
function sectionOf(md, head) {
  const lines = md.split(/\r?\n/);
  const i = lines.findIndex((l) => l.trim() === head);
  if (i < 0) return null;
  const rest = lines.slice(i + 1);
  const j = rest.findIndex((l) => /^## /.test(l));
  return (j < 0 ? rest : rest.slice(0, j));
}

/** 把一列 markdown 表格切成儲存格（去掉頭尾的 |）。 */
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
/** 取一格裡所有反引號包住的字串。 */
const ticks = (cell) => [...(cell || '').matchAll(/`([^`]+)`/g)].map((m) => m[1]);

/**
 * 讀地圖的 `## 本專案畫面檔類型` 段，回第一欄的類型陣列；段不在回 null（「還沒學過」，與「學過、沒有」= 空陣列區分）。
 * 只吃表格列，第一欄是 `—` 的空列跳過。
 */
export function parseMapTypes(mapText) {
  const sec = sectionOf(mapText, MAP_HEAD);
  if (!sec) return null;
  return sec.filter((l) => /^\|/.test(l.trim())).map((l) => ticks(cells(l)[0])[0]).filter((t) => t && t.startsWith('.'));
}

/** 預設的檔案系統存取（selftest 也用真檔案，只是 root 指到 fixture 目錄）。 */
const realFs = {
  exists: (p) => existsSync(p),
  isFile: (p) => { try { return statSync(p).isFile(); } catch { return false; } },
  read: (p) => readFileSync(p, 'utf8'),
  list: (d) => { try { return readdirSync(d); } catch { return []; } },
};

/** 路徑轉成「相對專案根、用 / 分隔」；在專案根外的絕對路徑原樣保留（規則只看檔名與片段，不受影響）。 */
function relOf(p, root) {
  const abs = isAbsolute(p) ? p : resolve(root, p);
  const r = fwd(relative(root, abs));
  return r.startsWith('../') || isAbsolute(r) ? fwd(abs) : r;
}

/**
 * skill 定義目錄排除：路徑某段是 `skills`、下一段是 skill 名、且 `<…>/skills/<name>/SKILL.md` 存在 → 回該 SKILL.md 路徑。
 * 不用裸 `skills/` 比對：有些專案有叫 skills 的產品目錄，裸比對會把真實介面靜默排除。
 */
function skillDefDir(rel, root, fs) {
  const segs = rel.split('/');
  for (let i = 0; i + 2 < segs.length; i++) {
    if (segs[i] !== 'skills') continue;
    const skillMd = [...segs.slice(0, i + 2), 'SKILL.md'].join('/');
    const abs = isAbsolute(skillMd) || /^[A-Za-z]:\//.test(skillMd) ? skillMd : join(root, skillMd);
    if (fs.exists(abs)) return skillMd;
  }
  return null;
}

/**
 * 判一個改動檔。回 { path, verdict: SCREEN|NOT|EXCLUDED, how: name|count|null, reason }。
 * how：name = 看名稱判到（第 1、2 層、第 3 層第 2、3 條）；count = 數行判到（第 3 層第 5、6 條），verify-done 依此決定 e2e。
 * ctx：{ root, mapTypes（parseMapTypes 的結果，可為 null）, fs }。
 */
export function judge(path, ctx) {
  const { root, mapTypes = null, fs = realFs } = ctx;
  const rel = relOf(path, root), name = baseName(rel), low = name.toLowerCase();
  const out = (verdict, how, reason) => ({ path: rel, verdict, how, reason });
  const skillMd = skillDefDir(rel, root, fs);
  if (skillMd) return out('EXCLUDED', null, `skill 定義目錄（${skillMd}）`);
  // 測試目錄排在第 1、2 層之前：測試與 fixture 裡的 .vue / .html / .scss 是比對樣本，不是專案介面（bstack 自己的 fixture 樹就在 tests/ 底下）。
  // 檔名帶 .test. / .spec. 的仍留在第 3 層第 1 條，第 1 層副檔名照舊先判。
  if (TEST_DIR.test(rel)) return out('NOT', null, '測試目錄（__tests__/ tests/ e2e/ 底下）');
  const l1 = LAYER1.find((e) => low.endsWith(e));
  if (l1) return out('SCREEN', 'name', `第 1 層 內建副檔名 ${l1}`);
  const l2 = (mapTypes || []).find((t) => low.endsWith(t.toLowerCase()));
  if (l2) return out('SCREEN', 'name', `第 2 層 地圖類型 ${l2}`);
  // 第 3 層第 1 條：不看、不算
  const type = typeOf(name), last = type ? '.' + type.split('.').at(-1).toLowerCase() : '';
  if (!type) return out('NOT', null, '第 3 層① 沒有副檔名');
  if (BINARY.has(last)) return out('NOT', null, `第 3 層① 二進位 / 圖片 / 產物 ${last}`);
  if (FILE_TYPE.some((re) => re.test(rel))) return out('NOT', null, '第 3 層① rules.md §File-type 硬規則 類型');
  if (last === '.lock' || low.includes('-lock.')) return out('NOT', null, '第 3 層① 鎖檔');
  if (/\.(test|spec)\./i.test(name)) return out('NOT', null, '第 3 層① 測試檔');
  const kind = kindOf(name);
  if (kind === 'tpl') return out('SCREEN', 'name', `第 3 層② 樣板複合類型 ${type}`);
  if (kind === 'named') return out('SCREEN', 'name', `第 3 層③ 樣式 / 樣板語言 ${last}`);
  if (kind === 'doc') return out('NOT', null, `第 3 層④ 文件 / 資料 ${last}`);
  const min = kind === 'code' ? CODE_MIN : OTHER_MIN, label = kind === 'code' ? `第 3 層⑤ 程式碼 ${last}` : `第 3 層⑥ 其他類型 ${type}`;
  const abs = isAbsolute(rel) || /^[A-Za-z]:\//.test(rel) ? rel : join(root, rel);
  const text = fs.isFile(abs) ? fs.read(abs) : null;
  if (text != null && text.includes('\0')) return out('NOT', null, '第 3 層① 二進位內容');
  if (text != null && text.trim() !== '') {
    const n = countClassTags(text);
    return n >= min ? out('SCREEN', 'count', `${label}，帶 class / style 的標籤 ${n} 行（門檻 ${min}）`)
      : out('NOT', null, `${label}，帶 class / style 的標籤 ${n} 行（門檻 ${min}）`);
  }
  // 新檔或空檔：同目錄同類型的既有檔最多 3 個，任一達標就算；沒有同類 → 不算（新的 Service 不該因為沒前例就變畫面）
  const dir = dirname(abs);
  const sibs = fs.list(dir).filter((f) => f !== name && typeOf(f).toLowerCase() === type.toLowerCase() && fs.isFile(join(dir, f))).sort().slice(0, 3);
  const why = text == null ? '新檔' : '空檔';
  if (!sibs.length) return out('NOT', null, `${label}，${why}且同目錄沒有同類型的檔`);
  const hit = sibs.map((f) => [f, countClassTags(fs.read(join(dir, f)))]).find(([, n]) => n >= min);
  return hit ? out('SCREEN', 'count', `${label}，${why}，看同類 ${hit[0]} 有 ${hit[1]} 行（門檻 ${min}）`)
    : out('NOT', null, `${label}，${why}，同類 ${sibs.join('、')} 都未達門檻 ${min}`);
}

/** 讀地圖（不存在回 null）。mapPath 為 'none' 時當作沒有地圖。 */
function readMap(root, mapPath, fs) {
  if (mapPath === 'none') return null;
  const p = mapPath ? (isAbsolute(mapPath) ? mapPath : join(root, mapPath)) : join(root, 'docs/reference/design-map.md');
  return fs.isFile(p) ? fs.read(p) : null;
}

/** 判一批改動檔：回 { involved, results }。opts：{ root, mapPath, fs }。 */
export function detect(paths, opts = {}) {
  const root = resolve(opts.root || process.cwd()), fs = opts.fs || realFs;
  const map = readMap(root, opts.mapPath, fs);
  const mapTypes = map == null ? null : parseMapTypes(map);
  const results = paths.map((p) => judge(p, { root, mapTypes, fs }));
  return { involved: results.some((r) => r.verdict === 'SCREEN'), results };
}

/**
 * glob → RegExp：`**` 跨目錄（`**\/` 可以是零層）、`*` 不跨 `/`、`?` 一個字元、`{a,b}` 任選一段（可巢狀，各段走同一套轉換），
 * 其他字元照字面。`src/**\/*.{vue,ts}` 吃 `src/a/b.vue`；沒有收尾的 `{` 當一般字元——地圖是人寫的，少打一個括號不能讓整支掛掉。
 * 已知限制：`[abc]` 字元集合不支援，照字面比對。
 */
export function globToRe(glob) {
  /** 一般字元跳脫成 RegExp 字面（含大括號：沒收尾的 { 才不會被當成量詞）。 */
  const esc = (c) => c.replace(/[.+^$()|[\]\\{}]/g, '\\$&');
  /** 找與 i 位置 `{` 配對的 `}`，順便記下這一層的逗號位置；沒有配對回 null。 */
  const close = (g, i) => {
    let depth = 0; const commas = [];
    for (let k = i; k < g.length; k++) {
      if (g[k] === '{') depth++;
      else if (g[k] === '}') { depth--; if (depth === 0) return { end: k, commas }; }
      else if (g[k] === ',' && depth === 1) commas.push(k);
    }
    return null;
  };
  /** 把一段 glob 轉成 RegExp 原始碼；大括號裡的每一段遞迴走同一套轉換。 */
  const body = (g) => {
    let s = '';
    for (let i = 0; i < g.length; i++) {
      const c = g[i];
      if (c === '*' && g[i + 1] === '*') {
        if (g[i + 2] === '/') { s += '(?:.*/)?'; i += 2; } else { s += '.*'; i++; }
      } else if (c === '*') s += '[^/]*';
      else if (c === '?') s += '[^/]';
      else if (c === '{') {
        const m = close(g, i);
        if (!m) { s += esc(c); continue; }
        const cuts = [i, ...m.commas, m.end], parts = [];
        for (let k = 0; k < cuts.length - 1; k++) parts.push(body(g.slice(cuts[k] + 1, cuts[k + 1])));
        s += '(?:' + parts.join('|') + ')';
        i = m.end;
      } else s += esc(c);
    }
    return s;
  };
  return new RegExp('^' + body(glob) + '$');
}

/**
 * design-language §失效檢查 的機械部分。回 { status: ok|stale|absent, stale: [{ rule, msg }] }。
 *   表頭：找不到含「檔案範圍」與「token 來源」兩欄的表頭 → 只報這一筆，第 1、2 條不跑
 *   第 1 條：區塊表「token 來源」欄的路徑不存在——只看這一欄、只看像路徑的內容（含 / 或副檔名），表格外的備註與其他欄的檔名不算
 *   第 2 條：判為畫面檔的改動檔，不落在任何區塊「檔案範圍」欄的 glob 裡（一格可以有多個 glob）
 *   第 4 條：沒有 `## 本專案畫面檔類型` 段
 *   第 5 條：類型段「依據」欄 `→` 左邊的引用端不存在
 * 第 3 條（改動檔實際 import 的 token 檔與地圖那列對不上）要讀 import，不在這裡。
 */
export function checkMap(opts = {}) {
  const root = resolve(opts.root || process.cwd()), fs = opts.fs || realFs;
  const map = readMap(root, opts.mapPath, fs);
  if (map == null) return { status: 'absent', stale: [] };
  const stale = [];
  const lines = map.split(/\r?\n/);
  const hi = lines.findIndex((l) => /^\|/.test(l.trim()) && cells(l).includes('檔案範圍') && cells(l).includes('token 來源'));
  const rows = [];
  if (hi >= 0) for (let i = hi + 2; i < lines.length && /^\|/.test(lines[i].trim()); i++) rows.push(cells(lines[i]));
  const head = hi >= 0 ? cells(lines[hi]) : [];
  const cRange = head.indexOf('檔案範圍'), cToken = head.indexOf('token 來源');
  const at = (p) => (isAbsolute(p) ? p : join(root, p));
  // 表頭認不出來（欄名被改成「範圍」「Token 來源」、或整張表不見）：第 1 條會沒東西可查而靜默通過、第 2 條會把每個畫面檔都報成區外，
  // 兩種都是錯的結論——改成明說「表頭認不出來」，第 1、2 條不跑
  if (hi < 0) stale.push({ rule: '表頭', msg: '區塊表表頭認不出來（找不到「檔案範圍」與「token 來源」兩欄）' });
  // 第 1 條只吃看起來像路徑的反引號內容（含 / 或以副檔名結尾）；同格的 `:root` 這類選擇器不是檔案
  const pathLike = (t) => t.includes('/') || /\.[A-Za-z0-9]+$/.test(t);
  for (const r of rows) for (const t of ticks(r[cToken]).filter(pathLike)) if (!fs.exists(at(t))) stale.push({ rule: 1, msg: `token 來源不存在 -> ${t}` });
  if (hi >= 0 && opts.changed?.length) {
    const globs = rows.flatMap((r) => ticks(r[cRange])).map(globToRe);
    const mapTypes = parseMapTypes(map);
    for (const p of opts.changed) {
      const j = judge(p, { root, mapTypes, fs });
      if (j.verdict === 'SCREEN' && !globs.some((re) => re.test(j.path))) stale.push({ rule: 2, msg: `畫面檔不在任何區塊的檔案範圍 -> ${j.path}` });
    }
  }
  const sec = sectionOf(map, MAP_HEAD);
  if (!sec) stale.push({ rule: 4, msg: `缺 ${MAP_HEAD.slice(3)} 段` });
  else for (const l of sec.filter((x) => /^\|/.test(x.trim()))) {
    const basis = cells(l)[1] || '';
    if (!basis.includes('→')) continue;
    for (const t of ticks(basis.split('→')[0])) if (!fs.exists(at(t))) stale.push({ rule: 5, msg: `類型依據檔不存在 -> ${t}` });
  }
  return { status: stale.length ? 'stale' : 'ok', stale };
}

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', 'tests', 'fixtures', 'screen-file-detect');

/**
 * 跑 fixture（tests/fixtures/screen-file-detect/cases.json，專案樹在同目錄 tree/）。回 { ok, lines }。
 * 每個案例都是「修這條規則時最可能改壞的地方」：類型定義、分類、pattern 正反樣本、門檻邊界、三層與排除、新檔看同類、失效檢查各條。
 */
export function selftest(dir = FIXTURE) {
  const lines = [];
  const ok = (name, pass, detail = '') => { lines.push(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass ? '' : `\n      ${detail}`}`); return pass; };
  let cases;
  try { cases = JSON.parse(readFileSync(join(dir, 'cases.json'), 'utf8')); } catch (e) { return { ok: false, lines: [`FAIL  讀不到 fixture：${e.message}`] }; }
  const tree = join(dir, 'tree');
  let all = true;
  for (const [n, t] of cases.types) all = ok(`類型 ${n} → ${t}`, typeOf(n) === t, `得 ${typeOf(n)}`) && all;
  for (const [n, k] of cases.kinds) all = ok(`分類 ${n} → ${k}`, kindOf(n) === k, `得 ${kindOf(n)}`) && all;
  for (const s of cases.pattern.pos) all = ok(`pattern 正樣本 ${s}`, CLASS_TAG.test(s), '沒命中') && all;
  for (const s of cases.pattern.neg) all = ok(`pattern 反樣本 ${s}`, !CLASS_TAG.test(s), '誤命中') && all;
  // 門檻邊界：少一行不到、剛好到、加反樣本不影響
  const P = cases.pattern.pos[0], N = cases.pattern.neg;
  all = ok(`程式碼門檻 ${CODE_MIN}：${CODE_MIN - 1} 行不到`, countClassTags(Array(CODE_MIN - 1).fill(P).join('\n')) < CODE_MIN) && all;
  all = ok(`程式碼門檻 ${CODE_MIN}：${CODE_MIN} 行加反樣本剛好到`, countClassTags([...Array(CODE_MIN).fill(P), ...N].join('\n')) === CODE_MIN) && all;
  const overlap = NAMED.filter((e) => [LAYER1, DOC, CODE].some((l) => l.includes(e)));
  all = ok('樣式 / 樣板語言清單不與第 1 層、文件、程式碼清單重疊', overlap.length === 0, overlap.join(' ')) && all;
  for (const c of cases.detect) {
    const r = detect([c.path], { root: tree, mapPath: c.map || 'none' }).results[0];
    const pass = r.verdict === c.verdict && (c.how === undefined || r.how === c.how);
    all = ok(`判定 ${c.path}${c.map ? '（有地圖）' : ''} → ${c.verdict}${c.how ? ' / ' + c.how : ''}：${c.why}`, pass, `得 ${r.verdict} / ${r.how}：${r.reason}`) && all;
  }
  // 用 bstack 自己的路徑判：fixture 樹在 tests/ 底下，不得因為是 .vue / .html / .scss 就被判成畫面檔
  const repo = resolve(dir, '..', '..', '..');
  for (const c of cases.repoDetect || []) {
    const r = detect([c.path], { root: repo }).results[0];
    const pass = r.verdict === c.verdict && (c.how === undefined || r.how === c.how);
    all = ok(`判定（bstack 本身）${c.path} → ${c.verdict}：${c.why}`, pass, `得 ${r.verdict} / ${r.how}：${r.reason}`) && all;
  }
  for (const [g, p, want] of cases.globs || []) {
    let got; try { got = globToRe(g).test(p); } catch (e) { got = `例外 ${e.message}`; }
    all = ok(`glob ${g} ${want ? '吃' : '不吃'} ${p}`, got === want, `得 ${got}`) && all;
  }
  // CLI：路徑參數怎麼解析（--root 只決定專案根，不改變相對路徑的基準）
  for (const c of cases.cli || []) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...c.args], { cwd: c.cwd === 'repo' ? repo : tree, encoding: 'utf8' });
    const got = (r.stdout || '').split(/\r?\n/).find((l) => l.startsWith(c.expect.split('\t')[0] + '\t') || l.startsWith('NOT\t')) || r.stderr;
    all = ok(`CLI（cwd=${c.cwd}）${c.args.join(' ')}：${c.why}`, (r.stdout || '').split(/\r?\n/).some((l) => l.startsWith(c.expect)), `得 ${got}`) && all;
  }
  for (const c of cases.mapCheck) {
    const r = checkMap({ root: tree, mapPath: c.map, changed: c.changed || [] });
    const got = r.stale.map((s) => `${s.rule} ${s.msg}`).sort(), want = [...c.stale].sort();
    const pass = r.status === c.status && JSON.stringify(got) === JSON.stringify(want);
    all = ok(`失效檢查 ${c.map}：${c.why}`, pass, `得 ${r.status} [${got.join(' | ')}]，應為 ${c.status} [${want.join(' | ')}]`) && all;
  }
  return { ok: all, lines };
}

// 直接執行才跑 CLI；被 import（契約 P11）時只匯出
if (process.argv[1] && /screen-file-detect\.mjs$/.test(fwd(process.argv[1]))) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  // 檔案參數的相對路徑一律以目前目錄為準（跟 shell 的習慣一樣）；--root 只決定專案根，不改變參數的基準。
  // 轉成絕對路徑後交給 detect / checkMap，它們再換算成相對專案根的路徑去比規則
  const files = args.filter((a, i) => !a.startsWith('--') && !['--root', '--map'].includes(args[i - 1])).map((f) => resolve(process.cwd(), f));
  const root = opt('--root'), mapPath = opt('--map');
  if (args.includes('--selftest')) {
    const r = selftest();
    console.log(r.lines.join('\n') + (r.ok ? '\n\nSELFTEST PASS' : '\n\nSELFTEST FAIL'));
    process.exitCode = r.ok ? 0 : 1;
  } else if (args.includes('--check-map')) {
    const r = checkMap({ root, mapPath, changed: files });
    for (const s of r.stale) console.log(`STALE ${s.rule}\t${s.msg}`);
    console.log(`map=${r.status}`);
  } else if (!files.length) {
    console.error('用法：node screen-file-detect.mjs [--root <專案根>] [--map <地圖|none>] <改動檔>...（或 --check-map / --selftest）');
    process.exitCode = 2;
  } else {
    const r = detect(files, { root, mapPath });
    for (const x of r.results) console.log(`${x.verdict}\t${x.how || '-'}\t${x.path}\t${x.reason}`);
    console.log(`involved=${r.involved}`);
  }
}
