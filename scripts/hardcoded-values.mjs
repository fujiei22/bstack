/**
 * 寫死值掃描：只看 diff 的**新增行**、只看畫面檔，抓繞過 token 的寫死色值與幾個常見的版面陷阱。
 *
 * 抓什麼（每筆附「為什麼」與建議）：
 *   color-literal   hex / rgb() / hsl() / hwb() / lab() / lch() / oklab() / oklch() / color() 色值
 *   color-var-def   在 token 檔以外用色值定義變數（`--x: #fff`、`$x: #fff`）——等於私下新增 token
 *   font            寫死的 font-family（含 `font:` 簡寫、JS 的 fontFamily、Tailwind `font-[…]`）
 *   transition-all  `transition: all`、`transition-property: all`、Tailwind `transition-all`
 *   100vw           寬度用 100vw（有直向捲軸時多出橫捲）、Tailwind `w-screen`
 *   vh              hero 或滿版高度用 vh（手機網址列會遮住底部，建議 dvh）、Tailwind `h-screen`
 * 不報：token 檔本身、`var(--x, 後備值)` 的後備值、`<script>` 內容、註解、`currentColor` / `transparent` / `inherit` 這類關鍵字、
 *   px（原版連 px 都報，太吵）、非畫面檔、沒改到的舊行、`@font-face` 裡的 font-family（那是在定義字型）、
 *   同一個規則塊後面緊接 dvh / svh 覆寫的 vh（相容舊瀏覽器的寫法）。
 *
 * 畫面檔怎麼判：照 `skills/design-language/SKILL.md` §畫面檔判斷 三層。清單與數行 pattern **執行時從那份文件讀**，
 * 不在本檔重抄一份——那份是唯一真相，抄一份就會有兩份漂移（讀不到就 exit 2，不猜）。
 *
 * token 白名單從哪來：`<repo>/docs/reference/design-map.md`（或 `--map`）的「token 來源」欄，依「檔案範圍」選該區的 token 檔——
 * 不拿別區的 token 當建議（design-language 禁止跨區頂替）；`--tokens <檔>` 另外指定的 token 檔對所有檔都適用。
 * 值剛好等於某個 token 的寫死值**照報**，建議欄寫「同值」：要防的正是 token 改了這裡沒跟著變。
 *
 * 沒有 token 來源（只記錄、不擋）：同時符合下面三條的命中標 `record_only: true`——專案根本沒有 token 可換，擋了也改不成 token。
 *   1. 沒給 --tokens
 *   2. 設計地圖不存在，或地圖每個區塊的「token 來源」欄都沒列檔（列了但讀不到不算「沒有」：那是地圖過期，照常擋）
 *   3. 命中所在的檔自己也沒定義色值 / 字型變數（`--x` / `$x` / `@x`，parseTokens 抽得到的那種）
 *   1、2 是整個專案的事（summary.no_token_source），3 是逐檔的事：專案沒 token、但某頁自己在 :root 定義了色盤，那頁的命中照常擋。
 *   不從檔名猜 token 檔：實測一個 Laravel 專案有 16 個檔名像 token 檔（_variables.scss、theme.less），全在第三方套件目錄。
 *   這種輪次輸出會多一句「可以建立 token 檔」的提醒（一輪一次，不是每筆一次）；有 token 來源的專案輸出與離開碼完全不變。
 *
 * 用法（在被施工的專案裡跑）：
 *   node <plugin 根>/scripts/hardcoded-values.mjs [<range>] [選項]
 *     <range> 省略     → HEAD 到工作區（含未追蹤檔）：execute-plan 改完、還沒 commit 時用
 *     <base>           → base 到工作區（含未追蹤檔）：verify-done 用 branch 起點
 *     <a>..<b>         → 只看 commit 範圍，例 `abc123^..abc123`
 *     <a>...<b>        → 從 merge-base(a,b) 到 b
 *   選項：
 *     --tokens <檔>    額外的 token 檔（可重複）
 *     --map <檔>       設計地圖路徑（預設 docs/reference/design-map.md）
 *     --ignore <前綴>  略過這個路徑前綴（可重複；例 public/css/ 這類編譯產物）
 *     --no-untracked   不看未追蹤檔
 *     --diff <檔|->    不跑 git，直接讀一份 unified diff（`-` = stdin）；只知道 hunk 裡的行，判斷註解 / script 的範圍以 hunk 為準
 *     --files <檔…>    不看 diff，整檔都當新增行（給 design-direction 三版 demo 這類不進版控的檔）；收到下一個 -- 選項為止
 *     --json           輸出 JSON
 * exit code：0 = 沒有命中；1 = 有要處理的命中；2 = 用法錯誤（參數、range 不存在、不是 git repo、讀不到 design-language 清單、地圖或 diff 解析失敗）或沒掃完整（沒有命中、但有畫面檔讀不到內容）；
 *   3 = 有命中、但全部是「沒有 token 來源、只記錄」（不擋，但也不是乾淨：呼叫端照樣記下每筆，不能當 0）。
 *   優先序 1 > 3 > 2 > 0：有要處理的命中一律 1；只有只記錄的命中是 3；兩種情況都可能同時有畫面檔讀不到——讀不到的檔另外列在輸出（第一行與 unreadable_screen），
 *   呼叫端記進 hardcoded_values.unreadable_screen。
 * 判讀：命中不一定錯——每筆要改成 token，或附理由才能留（例「第三方元件要求的固定色」）；規則見呼叫它的 skill。
 *
 * 參考來源（只借檢查項目與思路，程式自行撰寫，沒有移植原始碼）：
 *   nextlevelbuilder/ui-ux-pro-max-skill @b37ebc7a（design-system/scripts/validate-tokens.cjs、html-token-validator.py：抓 hex / rgb / hsl 與寫死字型、略過 var() 後備值與 script）
 *   google-labs-code/stitch-skills @74b8bcf（react-components/scripts/validate.js：只掃 className 的 hex 的思路）
 *   Nutlope/hallmark @04977e1（sloplint.mjs 靜態段：transition: all、100vw、hero 用 vh）
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DL_PATH = join(HERE, '..', 'skills', 'design-language', 'SKILL.md');

// ───────────────────────────── 畫面檔判斷（清單從 design-language 讀） ─────────────────────────────

/** 取「標記文字」之後第一個 fenced block 的內容（與契約 P11 同一種切法；檔案可能是 CRLF、fence 可能縮排）。 */
function fenceAfter(seg, label) {
  const k = seg.indexOf(label);
  if (k < 0) return '';
  const m = seg.slice(k).match(/```[^\n]*\r?\n([\s\S]*?)\r?\n[ \t]*```/);
  return m ? m[1].trim() : '';
}

/**
 * 讀 design-language §畫面檔判斷，回傳三層判斷要用的清單與數行 pattern。
 * 任一項讀不到就丟錯——寧可 exit 2 也不要用空清單默默判成「沒有畫面檔、0 筆命中」。
 */
export function loadScreenRules(text = readFileSync(DL_PATH, 'utf8')) {
  const start = text.search(/^## §畫面檔判斷/m);
  if (start < 0) throw new Error('design-language/SKILL.md 找不到「## §畫面檔判斷」');
  const rest = text.slice(start + 1);
  const end = rest.search(/^## /m);
  const sec = end < 0 ? rest : rest.slice(0, end);
  const l3 = sec.slice(sec.indexOf('### 第 3 層'));
  const words = (s) => s.split(/\s+/).filter(Boolean);
  const r = {
    layer1: words(fenceAfter(sec, '### 第 1 層')),
    tplInner: words(fenceAfter(l3, '內層段名稱')),
    named: words(fenceAfter(l3, '**樣式 / 樣板語言')),
    doc: words(fenceAfter(l3, '**文件 / 資料類型')),
    code: words(fenceAfter(l3, '**程式碼類型')),
    pattern: fenceAfter(l3, 'count 模式'),
    codeThreshold: Number((l3.match(/命中 (\d+) 行以上/) || [])[1]),
    otherThreshold: Number((l3.match(/命中 (\d+) 行就算/) || [])[1]),
  };
  const empty = Object.entries(r).filter(([, v]) => (Array.isArray(v) ? v.length === 0 : !v));
  if (empty.length) throw new Error(`design-language §畫面檔判斷 讀不到：${empty.map(([k]) => k).join(', ')}（文件格式改了？）`);
  r.re = new RegExp(r.pattern);
  return r;
}

/** 依 §畫面檔判斷 第 2 層的定義取「類型」段落：兩個以上的點且倒數第二段英文字母開頭 → 最後兩段，否則最後一段。 */
export function typeSegs(name) {
  const p = name.replace(/^\.+/, '').split('.');
  if (p.length < 2) return [];
  return p.length >= 3 && /^[A-Za-z]/.test(p.at(-2)) ? p.slice(-2) : p.slice(-1);
}

// 第 3 層第 1 條的排除（文字規則，不是清單，所以寫在這裡；契約 P26 用 fixture 守）
const BINARY = /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|svg|woff2?|ttf|otf|eot|mp4|webm|mov|m4v|mp3|wav|ogg|flac|zip|gz|tgz|tar|7z|rar|pdf|psd|ai|sketch|fig|xd)$/i;
const HARD_RULE = /(^|\/)(\.env(\..*)?|[^/]*\.key|[^/]*\.pem|credentials\.[^/]*|\.dockerignore|\.gitlab-ci\.yml|Dockerfile|docker-compose\.ya?ml|\.bashrc|\.zshrc|\.npmrc|\.gitconfig)$|(^|\/)\.github\/workflows\/|(^|\/)migrations\/|(^|\/)prisma\/migrations\/|(^|\/)alembic\/versions\/|(^|\/)terraform\/[^/]*\.tf$/i;
const TEST_FILE = /\.(test|spec)\.|(^|\/)(__tests__|tests|e2e)\//;
// 不是這個專案的介面：vendor 與產物（design-language §首次偵測 第 2 步）＋壓縮檔（§首次偵測 3a 也排除 .min.）
const VENDOR = /(^|\/)(node_modules|dist|build|vendor|design-demos)\//;
/**
 * 檔名是不是打包工具加的雜湊（path = 相對路徑或檔名，只看檔名、不看目錄）：
 * 最後一個 - 之後剛好 8 個字（英數或 _）、且大寫小寫數字都有（Vite：`index-BGVj11vq.css`、`vendor-C3xY9aQz.js`）。
 * 刻意只留這一條嚴格規則（第 3 批第三輪：依目錄判斷、webpack 十六進位等推測規則都會誤傷原本正確的情況，刪掉）。
 * 已知會錯的兩種：沒有數字的真雜湊（`index-BxQzKwLp.js`）會被掃；`Base-ButtonV2.js` 這種名字會被略過（列在 skipped，要重掃就用 --files 明列）。
 */
function hashedName(path) {
  const m = path.split('/').pop().match(/-([A-Za-z0-9_]{8})\.(js|mjs|cjs|css)$/);
  return !!m && /[A-Z]/.test(m[1]) && /[a-z]/.test(m[1]) && /[0-9]/.test(m[1]);
}

/**
 * 是不是壓縮過的產物（path = 相對路徑或檔名）：檔名帶 .min.、打包雜湊檔名（hashedName），
 * 或內容平均每行超過 500 字（超過 5000 字的檔才看，免得誤殺短檔）。
 * 實測一個 Vue 專案把另一個子專案的打包結果 commit 進 public/，40 個 commit 裡 641 筆命中全來自這種檔。
 */
export function isBuiltArtifact(path, content) {
  const name = path.split('/').pop();
  if (/\.min\./i.test(name) || hashedName(path)) return true;
  if (!content || content.length <= 5000) return false;
  return content.length / content.split(/\n/).length > 500;
}

/**
 * 判一個檔是不是畫面檔。content = 判斷用的檔案內容（可為 null）；siblings() 在新檔或空檔時回傳同目錄同類型既有檔的內容（最多 3 個）。
 * 回 {screen, how, why}：how = 'name'（看名稱判到）| 'count'（數行判到）| null。
 */
export function judgeScreen(path, { rules, mapTypes = [], content = null, siblings = () => [] }) {
  const name = path.split('/').pop();
  const lower = name.toLowerCase();
  if (rules.layer1.some((e) => lower.endsWith(e))) return { screen: true, how: 'name', why: '第 1 層內建副檔名' };
  if (mapTypes.some((t) => lower.endsWith(t.toLowerCase()))) return { screen: true, how: 'name', why: '第 2 層地圖類型' };
  const segs = typeSegs(name);
  const last = '.' + (segs.at(-1) || '').toLowerCase();
  if (!segs.length || BINARY.test(lower) || lower.endsWith('.map') || HARD_RULE.test(path) || /\.lock$|-lock\./i.test(lower) || TEST_FILE.test(path)) {
    return { screen: false, how: null, why: '第 3 層第 1 條排除' };
  }
  if (segs.length === 2 && rules.code.includes(last) && rules.tplInner.includes(segs[0].toLowerCase())) return { screen: true, how: 'name', why: '樣板複合類型' };
  if (rules.named.includes(last)) return { screen: true, how: 'name', why: '樣式 / 樣板語言' };
  if (rules.doc.includes(last)) return { screen: false, how: null, why: '文件 / 資料類型' };
  const th = rules.code.includes(last) ? rules.codeThreshold : rules.otherThreshold;
  const count = (t) => (t || '').split(/\r?\n/).filter((l) => rules.re.test(l)).length;
  const samples = content && content.trim() ? [content] : siblings();
  const hit = samples.some((t) => count(t) >= th);
  return hit ? { screen: true, how: 'count', why: `數行 ≥${th}` } : { screen: false, how: null, why: `數行未達 ${th}` };
}

// ───────────────────────────── 設計地圖與 token ─────────────────────────────

/** 反引號裡的內容；沒有反引號就回整格（去空白）。 */
const ticks = (cell) => { const m = [...cell.matchAll(/`([^`]+)`/g)].map((x) => x[1].trim()); return m.length ? m : [cell.trim()].filter((x) => x && x !== '—'); };

/**
 * glob（`**`、`*`、`{a,b}`、`?`）轉成整段比對的 RegExp。大括號可巢狀、各段走同一套轉換（`{src/**,app/*.vue}`）；
 * 沒有收尾的 `{` 當一般字元（地圖是人寫的，打錯一個括號不能讓掃描卡死或整支掛掉）。
 */
export function globToRe(glob) {
  /** 一般字元跳脫成 RegExp 字面（含大括號，沒收尾的 { 才不會被當成量詞）。 */
  const esc = (c) => c.replace(/[.+^$()|[\]\\{}]/g, '\\$&');
  /** 找與 i 位置 `{` 配對的 `}`，順便記錄頂層逗號；沒有配對回 null。 */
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
        // `**/` 可以是零層目錄（`src/**/a.vue` 要比得到 `src/a.vue`）
        if (g[i + 2] === '/') { s += '(?:.*/)?'; i += 2; } else { s += '.*'; i++; }
      } else if (c === '*') s += '[^/]*';
      else if (c === '?') s += '[^/]';
      else if (c === '{') {
        const m = close(g, i);
        if (!m) { s += esc(c); continue; }
        const cuts = [i, ...m.commas, m.end];
        const parts = [];
        for (let k = 0; k < cuts.length - 1; k++) parts.push(body(g.slice(cuts[k] + 1, cuts[k + 1])));
        s += '(?:' + parts.join('|') + ')';
        i = m.end;
      } else s += esc(c);
    }
    return s;
  };
  return new RegExp('^' + body(glob) + '$');
}

/** 解析 design-map.md：區塊表（區塊 / 檔案範圍 globs / token 來源）與「本專案畫面檔類型」段。 */
export function parseMap(text) {
  const regions = [], types = [];
  if (!text) return { regions, types };
  const lines = text.split(/\r?\n/);
  let inTypes = false, header = null;
  for (const line of lines) {
    if (/^## /.test(line)) { inTypes = /^## 本專案畫面檔類型/.test(line); header = null; continue; }
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
    if (inTypes) { if (/^類型$/.test(cells[0])) continue; const t = ticks(cells[0])[0]; if (t && t.startsWith('.')) types.push(t); continue; }
    if (!header) { header = cells; continue; }
    const col = (name) => cells[header.indexOf(name)] || '';
    if (!header.includes('token 來源')) continue;
    regions.push({ name: col('區塊'), globs: ticks(col('檔案範圍')).map(globToRe), tokenFiles: ticks(col('token 來源')) });
  }
  return { regions, types };
}

// token 檔的檔名慣例：這些檔改了是在「定義」token，不掃（design-language §首次偵測 第 1 步的具名檔）
const TOKEN_NAME = /^_?(tokens?|design-tokens|variables?|vars|colou?rs?|theme|palette)([.-][\w-]+)*\.(css|scss|sass|less|styl|ts|js|mjs|cjs|json)$/i;

/** 從 token 檔內容抽出 token：CSS 自訂屬性、Sass / Less 變數、JS / TS 物件屬性。回 [{name, ref, value, rgba|null, font|null}]。 */
export function parseTokens(text, file) {
  const out = [];
  const isJs = /\.(ts|js|mjs|cjs)$/.test(file);
  const push = (name, ref, value) => {
    // 去掉 Sass 行尾註解與旗標；整個值就是一個色值才算色彩 token——漸層、陰影裡夾的色值不算
    // （實測一個 Sass 專案的 `$linear: linear-gradient(90deg, #3A8DFF …)` 被拿去建議給實心 background-color，用途錯）
    value = value.replace(/\s+\/\/.*$/, '').trim().replace(/\s*!default$/, '').replace(/\s*!important$/, '');
    const rgba = parseColor(value);
    const looksFont = (/font|family|typeface/i.test(name) && !/size|weight|height|spacing|style|feature/i.test(name) && /[a-z]/i.test(value) && !/^\d/.test(value))
      || (/,/.test(value) && /(^|,)\s*(['"][^'"]+['"]|serif|sans-serif|monospace|system-ui|cursive)\s*(,|$)/i.test(value) && !/\(/.test(value));
    const font = looksFont ? normFont(value) : null;
    if (rgba || font) out.push({ name, ref, value, rgba, font, file });
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\/\*.*?\*\//g, '');
    for (const m of line.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) push(m[1], `var(${m[1]})`, m[2]);
    const sv = line.match(/^\s*(\$[\w-]+)\s*:\s*([^;]+)/); if (sv) push(sv[1], sv[1], sv[2]);
    const lv = line.match(/^\s*(@[\w-]+)\s*:\s*([^;]+)/); if (lv) push(lv[1], lv[1], lv[2]);
    if (isJs) for (const m of line.matchAll(/(?:^|[\s{,])['"]?([\w-]+)['"]?\s*:\s*(['"`])([^'"`]+)\2/g)) push(m[1], m[1], m[3]);
  }
  return out;
}

/**
 * 一個檔自己定義的色值 / 字型變數（--x / $x / @x），在它沒有任何外部 token 來源時當它的 token。
 * 只用 CSS 的抽法（假檔名 .css），不抽 JS 物件屬性：否則 `style={{ color: '#c5221f' }}` 會被當成名叫 color 的 token。
 * scanContent 拿來當建議、scanFiles 拿來判斷「這個檔是不是也沒有 token 來源」——兩處共用這一個，判斷才不會漂開。
 */
export function ownTokens(content) {
  return parseTokens(content, 'own.css');
}

// ───────────────────────────── 色值解析與距離 ─────────────────────────────

const HEX_RE = /(?<![\w&#$-])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const FN_RE = /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*([^()]*(?:\([^()]*\)[^()]*)*)\)/gi;

/** 一段值裡的第一個色值字串（hex 或色彩函式），沒有回 null。 */
function firstColor(v) {
  HEX_RE.lastIndex = 0; FN_RE.lastIndex = 0;
  const a = HEX_RE.exec(v), b = FN_RE.exec(v);
  HEX_RE.lastIndex = 0; FN_RE.lastIndex = 0;
  if (a && b) return a.index < b.index ? a[0] : b[0];
  return (a || b || [null])[0];
}

/** 色彩函式的參數是不是「寫死的數字」：第一個參數以數字開頭；含 var( / $ / @ 代表用了變數，不算寫死。 */
function literalArgs(fn, args) {
  if (/var\(|\$|@|calc\(|env\(/i.test(args)) return false;
  if (fn.toLowerCase() === 'color') return /^\s*(srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz|xyz-d50|xyz-d65)\s+[\d.]/i.test(args);
  return /^\s*[-+]?[\d.]/.test(args);
}

/** 把數字字串轉成 0–1：帶 % 的除以 100，否則除以 scale。 */
const unit = (s, scale) => (String(s).trim().endsWith('%') ? parseFloat(s) / 100 : parseFloat(s) / scale);
/** 角度字串轉成度：支援 deg / rad / grad / turn，沒單位當度。 */
const deg = (s) => { const v = parseFloat(s); return /rad$/.test(s) ? (v * 180) / Math.PI : /grad$/.test(s) ? v * 0.9 : /turn$/.test(s) ? v * 360 : v; };
/** 線性 sRGB 分量轉回 gamma 編碼的 sRGB（0–1，超出色域就夾住）。 */
const gam = (x) => Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));
/** gamma 編碼的 sRGB 分量（0–1）轉線性。 */
const lin = (x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));

/** OKLab → sRGB（0–1）。 */
function oklabToRgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}

/** sRGB（0–1）→ OKLab，用來算兩色的感知距離。 */
function rgbToOklab([r, g, b]) {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** HSL（h 度、s / l 0–1）→ sRGB（0–1）。 */
function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))));
}

/**
 * 解析一個色值字串成 [r, g, b, a]（皆 0–1）；hex / rgb / hsl / hwb / oklab / oklch 可換算，lab / lch / color() 回 {unconvertible:true}。
 * 不是色值回 null。
 */
export function parseColor(str) {
  if (!str) return null;
  const s = str.trim();
  const hex = s.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
    return [n(0), n(2), n(4), h.length === 8 ? n(6) : 1];
  }
  const fn = s.match(/^([a-z]+)\(\s*(.*)\)$/i);
  if (!fn) return null;
  const name = fn[1].toLowerCase();
  const parts = fn[2].replace(/\s*\/\s*/, ' / ').split(/\s*,\s*|\s+/).filter(Boolean);
  const slash = parts.indexOf('/');
  const alphaStr = slash >= 0 ? parts[slash + 1] : parts.length === 4 ? parts[3] : null;
  const p = slash >= 0 ? parts.slice(0, slash) : parts.slice(0, 3);
  const alpha = alphaStr == null ? 1 : unit(alphaStr, 1);
  if (p.length < 3 || p.some((x) => x === 'none')) return null;
  if (name === 'rgb' || name === 'rgba') return [unit(p[0], 255), unit(p[1], 255), unit(p[2], 255), alpha];
  if (name === 'hsl' || name === 'hsla') return [...hslToRgb(deg(p[0]), unit(p[1], 100), unit(p[2], 100)), alpha];
  if (name === 'hwb') { const w = unit(p[1], 100), b = unit(p[2], 100); const rgb = hslToRgb(deg(p[0]), 1, 0.5); return [...rgb.map((c) => c * (1 - w - b) + w), alpha]; }
  if (name === 'oklab') return [...oklabToRgb(unit(p[0], 1), parseFloat(p[1]) * (p[1].endsWith('%') ? 0.004 : 1), parseFloat(p[2]) * (p[2].endsWith('%') ? 0.004 : 1)), alpha];
  if (name === 'oklch') { const L = unit(p[0], 1), C = p[1].endsWith('%') ? parseFloat(p[1]) * 0.004 : parseFloat(p[1]), H = (deg(p[2]) * Math.PI) / 180; return [...oklabToRgb(L, C * Math.cos(H), C * Math.sin(H)), alpha]; }
  return { unconvertible: true };
}

/** 兩色的 OKLab 歐氏距離（含透明度差）；約 0.02 是人眼剛好分得出的差距。 */
export function colorDist(a, b) {
  const [x, y] = [rgbToOklab(a), rgbToOklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2], (a[3] - b[3]) * 0.5);
}

/** 在 token 清單裡找最接近的色值 token，回一句建議。tokens 為空回 null。 */
export function suggestColor(rgba, tokens) {
  const colors = tokens.filter((t) => Array.isArray(t.rgba));
  if (!colors.length) return null;
  if (!Array.isArray(rgba)) return `無法換算這種色彩空間；該區 token 有 ${colors.length} 個色值，請人工對照`;
  let best = null;
  for (const t of colors) { const d = colorDist(rgba, t.rgba); if (!best || d < best.d) best = { t, d }; }
  const ref = `\`${best.t.ref}\``;
  if (best.d < 1e-4) return `${ref}（同值，用途要對得上）`;
  if (best.d < 0.02) return `${ref}（幾乎同色，差 ${best.d.toFixed(3)}）`;
  if (best.d < 0.08) return `${ref}（最接近，差 ${best.d.toFixed(3)}；色階不同要先問）`;
  return `沒有接近的 token（最接近 ${ref}，差 ${best.d.toFixed(3)}）：可能是新顏色，先問要不要新增 token`;
}

/** 字型堆疊正規化：去引號、去空白、小寫，用來比對兩個 font-family 是不是同一組。 */
const normFont = (v) => v.split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '').toLowerCase()).filter(Boolean).join(',');
const GENERIC_FONT = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|fangsong|inherit|initial|unset|revert|revert-layer)$/;

/** 字型的建議：同一組堆疊 → 同值；主字型相同 → 同主字型；否則列出該區的字型 token。 */
export function suggestFont(value, tokens) {
  const fonts = tokens.filter((t) => t.font);
  if (!fonts.length) return null;
  const n = normFont(value);
  const same = fonts.find((t) => t.font === n);
  if (same) return `\`${same.ref}\`（同值，用途要對得上）`;
  const head = fonts.find((t) => t.font.split(',')[0] === n.split(',')[0]);
  if (head) return `\`${head.ref}\`（主字型相同）`;
  return `該區字型 token：${fonts.slice(0, 3).map((t) => `\`${t.ref}\``).join('、')}`;
}

// ───────────────────────────── 內容遮罩（註解 / script / 樣式範圍） ─────────────────────────────

/** 依副檔名決定掃描模式：css（整檔都是樣式）/ markup（標籤＋<style>＋style 屬性）/ js（程式，色值要在字串裡才算）。 */
export function langOf(path, mapTypes = []) {
  const n = path.toLowerCase();
  const tpl = /\.blade\.php$/.test(n) ? 'blade' : /\.(erb|ejs)$/.test(n) ? 'erb' : /\.(twig|njk|jinja2?|j2)$/.test(n) ? 'twig' : null;
  if (tpl) return { mode: 'markup', tpl };
  if (/\.(css|pcss|postcss)$/.test(n)) return { mode: 'css', line: false };
  if (/\.(scss|less|styl|stylus)$/.test(n)) return { mode: 'css', line: true };
  if (/\.sass$/.test(n)) return { mode: 'css', line: true, indented: true };
  if (/\.(tsx|jsx|js|mjs|cjs|ts)$/.test(n)) return { mode: 'js' };
  if (/\.(pug|jade)$/.test(n)) return { mode: 'markup', lineComment: true };
  if (/\.(html?|xhtml|vue|svelte|astro)$/.test(n) || mapTypes.some((t) => n.endsWith(t.toLowerCase()))) return { mode: 'markup' };
  const segs = typeSegs(n);
  if (segs.length === 2 || /\.(twig|erb|hbs|handlebars|mustache|ejs|liquid|njk|jinja2?|j2|tpl|phtml|haml|slim|cshtml|razor|jsp|aspx|gohtml|marko)$/.test(n)) return { mode: 'markup' };
  return { mode: 'js' };
}

/**
 * 把內容裡「不該掃」的部分換成空白（保留換行與欄位位置），並標出哪些字元在樣式脈絡裡。
 * 回 {text, css}：css[i]=1 代表第 i 個字元在樣式裡（css 檔、<style> 內、style="…" 值）。
 * 遮掉：所有註解、markup 的 <script>…</script>、Blade {{-- --}}、ERB <%# %>、Twig {# #}。
 */
export function maskContent(content, lang) {
  const src = content.replace(/\r\n?/g, '\n');
  const out = src.split('');
  const css = new Uint8Array(src.length);
  const blank = (a, b) => { for (let i = a; i < b && i < out.length; i++) if (out[i] !== '\n') out[i] = ' '; };
  const setCss = (a, b) => { for (let i = a; i < b; i++) css[i] = 1; };

  /** 在 [a,b) 範圍內遮掉樣式註解；lineComments=true 時 // 也算（前一字元是行首、空白或 ; { } , 才算，避開 https://）。 */
  const maskCss = (a, b, lineComments) => {
    let i = a, q = null;
    while (i < b) {
      const c = src[i];
      if (q) { if (c === '\\') { i += 2; continue; } if (c === q || c === '\n') q = null; i++; continue; }
      if (c === '"' || c === "'") { q = c; i++; continue; }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 || e >= b ? b : e + 2; blank(i, end); i = end; continue; }
      if (lineComments && c === '/' && src[i + 1] === '/' && (i === a || /[\s;{},]/.test(src[i - 1]))) { const e = src.indexOf('\n', i); const end = e < 0 || e > b ? b : e; blank(i, end); i = end; continue; }
      i++;
    }
  };
  /** 在 [a,b) 範圍內遮掉程式註解（/* *\/ 與 //），跳過字串與樣板字串內容。 */
  const maskJs = (a, b) => {
    let i = a, q = null;
    while (i < b) {
      const c = src[i];
      if (q) { if (c === '\\') { i += 2; continue; } if (c === q || (c === '\n' && q !== '`')) q = null; i++; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; i++; continue; }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 || e >= b ? b : e + 2; blank(i, end); i = end; continue; }
      if (c === '/' && src[i + 1] === '/' && (i === a || /[\s;{}(),]/.test(src[i - 1]))) { const e = src.indexOf('\n', i); const end = e < 0 || e > b ? b : e; blank(i, end); i = end; continue; }
      i++;
    }
  };

  if (lang.mode === 'css') { setCss(0, src.length); maskCss(0, src.length, lang.line); return { text: out.join(''), css }; }
  if (lang.mode === 'js') { maskJs(0, src.length); return { text: out.join(''), css }; }

  // markup：先遮樣板註解，再處理 <script> / <style>，最後標 style 屬性。
  // 樣板註解只在對應的樣板語言才遮：Svelte 的 `{#if}` 長得像 Twig 註解開頭，全部套用會把整個檔遮掉
  const commentRes = [/<!--[\s\S]*?(-->|$)/g];
  if (lang.tpl === 'blade') commentRes.push(/\{\{--[\s\S]*?(--\}\}|$)/g);
  if (lang.tpl === 'erb') commentRes.push(/<%#[\s\S]*?(%>|$)/g);
  if (lang.tpl === 'twig') commentRes.push(/\{#[\s\S]*?(#\}|$)/g);
  for (const re of commentRes) {
    for (const m of src.matchAll(re)) blank(m.index, m.index + m[0].length);
  }
  if (lang.lineComment) for (const m of src.matchAll(/^[ \t]*\/\/.*$/gm)) blank(m.index, m.index + m[0].length);
  const masked0 = out.join('');
  for (const m of masked0.matchAll(/<script\b[^>]*>[\s\S]*?(<\/script\s*>|$)/gi)) blank(m.index, m.index + m[0].length);
  for (const m of masked0.matchAll(/<style\b([^>]*)>([\s\S]*?)(<\/style\s*>|$)/gi)) {
    const a = m.index + m[0].indexOf('>') + 1, b = a + m[2].length;
    setCss(a, b);
    maskCss(a, b, /lang=["']?(scss|less|sass|stylus)/i.test(m[1]));
  }
  const masked1 = out.join('');
  for (const m of masked1.matchAll(/(?<![\w:-])style\s*=\s*(["'])([\s\S]*?)\1/gi)) {
    const a = m.index + m[0].indexOf(m[1]) + 1;
    setCss(a, a + m[2].length);
  }
  return { text: out.join(''), css };
}

/** 把一行裡 var(--x, 後備值) 的後備值換成空白（括號配對，後備值裡可以再有函式）。 */
export function maskVarFallback(line) {
  const out = line.split('');
  let i = 0;
  while ((i = line.indexOf('var(', i)) >= 0) {
    let depth = 0, comma = -1, j = i + 3;
    for (; j < line.length; j++) {
      if (line[j] === '(') depth++;
      else if (line[j] === ')') { depth--; if (depth === 0) break; }
      else if (line[j] === ',' && depth === 1 && comma < 0) comma = j;
    }
    if (comma >= 0) for (let k = comma + 1; k < j; k++) out[k] = ' ';
    i = j > i ? j : i + 4;
  }
  return out.join('');
}

// ───────────────────────────── 規則 ─────────────────────────────

const HERO_SEL = /hero|banner|masthead|splash|jumbotron|cover|landing|key-?visual|\bkv\b/i;
// 這些屬性的值是網址或 id，裡面的 #abc 是錨點不是顏色
const URLISH_ATTR = /(?:^|[\s(,{])(?:[:@]|v-bind:)?(href|src|srcset|id|for|action|formaction|xlink:href|to|target|name|aria-[\w-]+|data-[\w-]*(?:target|href|toggle|parent|id))\s*=\s*\{?\s*(["'`])[^"'`]*$/i;

/** 一行（已遮罩）裡 pos 位置之前是不是在 url( 裡（`url(#id)`、`url(a.svg#x)` 的 # 不是顏色）。 */
const inUrl = (line, pos) => /url\(\s*['"]?[^)]*$/i.test(line.slice(0, pos));

/** 非樣式脈絡（markup 屬性、程式字串）裡的 hex 算不算顏色：整個引號字串就是色值、引號字串裡像 CSS（`color:#fff`）、Tailwind `[#fff]`。 */
function hexInCode(line, pos, len) {
  const before = line.slice(0, pos), after = line.slice(pos + len);
  if (URLISH_ATTR.test(before)) return false;
  const q = before.at(-1);
  if ((q === '"' || q === "'" || q === '`') && after[0] === q) return true;
  if (/\[$/.test(before) && after[0] === ']') return true;
  if (/[\w-]\s*:\s*$/.test(before) && /["'`][^"'`]*$/.test(before)) return true;
  return false;
}

/** 這一段 value（CSS 宣告值）是不是寫死的字型堆疊。 */
function hardFont(value) {
  const v = value.trim().replace(/\s*!important$/, '');
  if (!v || /var\(|\$|@|theme\(|#\{/.test(v)) return false;
  const fams = normFont(v).split(',');
  return !fams.every((f) => GENERIC_FONT.test(f));
}

/**
 * 掃一個檔：content = 完整內容（或從 hunk 重建的內容），added = 新增行行號（1 起算）的 Set。
 * ctx = {tokens, lang}；回傳命中陣列。
 */
export function scanContent(path, content, added, ctx) {
  const lang = ctx.lang || langOf(path, ctx.mapTypes);
  const { text, css } = maskContent(content, lang);
  const lines = text.split('\n');
  const hits = [];
  const offsets = []; let off = 0;
  for (const l of lines) { offsets.push(off); off += l.length + 1; }
  const rawLines = content.replace(/\r\n?/g, '\n').split('\n');
  /** 全文位置 k 在不在樣式脈絡裡（樣式檔全檔；markup 是 <style> 內與 style="…" 值）。 */
  const inStyle = (k) => lang.mode === 'css' || css[k] === 1;
  // 樣式脈絡裡的字串（含引號本身）：裡面的 { } ; : 都不是結構（`src: url("#{")`、`content: "}"`、`url("x;y")`）。
  // CSS 字串不能跨行，換行或離開樣式脈絡就結束；\ 跳脫下一個字元
  const str = new Uint8Array(text.length);
  {
    let q = null;
    for (let k = 0; k < text.length; k++) {
      const c = text[k];
      if (!inStyle(k) || c === '\n') { q = null; continue; }
      if (q) { str[k] = 1; if (c === '\\') { if (k + 1 < text.length && text[k + 1] !== '\n') str[++k] = 1; } else if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; str[k] = 1; }
    }
  }
  // 每行開頭的「目前選擇器」與 @font-face 深度：逐字走一遍樣式脈絡的大括號（字串裡的不算）。
  // Sass 插值 `#{…}` 的大括號不是規則塊：記深度、配對的 } 跳過（不然會把外層的 @font-face / hero 選擇器彈掉）
  const selAt = [], fontFaceAt = [];
  {
    const stack = []; let buf = '', interp = 0;
    for (let li = 0; li < lines.length; li++) {
      selAt.push(stack.length ? stack[stack.length - 1] : '');
      fontFaceAt.push(stack.some((s) => /@font-face/i.test(s)));
      const l = lines[li], base = offsets[li];
      for (let i = 0; i < l.length; i++) {
        if (!inStyle(base + i)) continue;
        const c = l[i];
        if (str[base + i]) { buf += c; continue; }
        if (c === '{' && (l[i - 1] === '#' || interp)) { interp++; buf += c; }
        else if (c === '}' && interp) { interp--; buf += c; }
        else if (c === '{') { stack.push(buf.trim()); buf = ''; }
        else if (c === '}') { stack.pop(); buf = ''; }
        else if (c === ';') buf = '';
        else buf += c;
      }
      buf += ' ';
    }
  }
  /** 從全文位置 g 起連續樣式脈絡的結尾：style="…" 是屬性值結尾、<style> 是塊結尾、樣式檔是檔尾。 */
  const styleEnd = (g) => { if (lang.mode === 'css') return text.length; let k = g; while (k < text.length && css[k] === 1) k++; return k; };
  // 宣告的邊界字元；縮排 Sass 沒有 ; 與大括號，換行就是邊界
  const stops = lang.indented ? ';{}\n' : ';{}';
  /**
   * 全文位置 g 是不是在 CSS 宣告的「值」裡（跨行判斷：`box-shadow:` 換行續寫、`--x:` 換行接色值）。
   * 往回找到上一個 ; { }（不跨出樣式脈絡、跳過字串與 #{…} 插值），中間要有字串外的冒號；
   * 往後到下一個 ; } 之前不能先遇到規則的 {（那是選擇器，`a:hover #id {`）。
   * 回 {seg} 或 null；seg = 宣告開頭到 g 的文字（判斷是不是在定義變數用）。
   */
  const declAt = (g) => {
    let a = g - 1, colon = false;
    for (; a >= 0 && inStyle(a); a--) {
      if (str[a]) continue;
      const c = text[a];
      if (c === '}') {
        // 往回找配對的 {，前面是 # 就是插值，整段跳過
        let d = 0, b = a;
        for (; b >= 0; b--) { if (str[b]) continue; if (text[b] === '}') d++; else if (text[b] === '{' && --d === 0) break; }
        if (b > 0 && text[b - 1] === '#') { a = b - 1; continue; }
        break;
      }
      if (stops.includes(c)) break;
      if (c === ':') colon = true;
    }
    if (!colon) return null;
    const seg = text.slice(a + 1, g);
    let interp = 0;
    for (let k = g; k < text.length && inStyle(k); k++) {
      if (str[k]) continue;
      const c = text[k];
      if (c === '{') { if (text[k - 1] === '#' || interp) { interp++; continue; } return null; }
      if (c === '}' && interp) { interp--; continue; }
      if (c === ';' || c === '}' || (lang.indented && c === '\n')) break;
    }
    return { seg };
  };
  // 這個檔沒有任何 token 來源（地圖沒涵蓋、也沒給 --tokens）：檔內自己用 --x / $x / @x 定義的變數就是它的 token——
  // 不報這些定義，並拿來當建議。實測一個 Laravel 專案的獨立文件頁與後台 Blade 頁各自在 :root 定義整套色票，
  // 照「token 檔以外定義變數」報會有 114 筆，全是該頁自己的 token。抽法見 ownTokens。
  const own = ctx.tokens.length ? null : ownTokens(content);
  const tokens = own || ctx.tokens;
  const seen = new Set();
  const add = (li, col, kind, value, reason, suggest) => !seen.has(`${li}|${kind}|${value}`) && seen.add(`${li}|${kind}|${value}`) && hits.push({ file: path, line: li + 1, col: col + 1, kind, value, reason, suggest: suggest || null, text: rawLines[li].trim().slice(0, 160) });

  for (const li0 of [...added].sort((a, b) => a - b)) {
    const li = li0 - 1;
    if (li < 0 || li >= lines.length) continue;
    const line = maskVarFallback(lines[li]);
    if (!line.trim()) continue;
    const isCss = (i) => lang.mode === 'css' || css[offsets[li] + i] === 1;
    const selector = (i) => { const b = line.slice(0, i); const k = b.lastIndexOf('{'); return k >= 0 ? b.slice(0, k).split(/[;}]/).pop().trim() : selAt[li]; };
    // 這個值是在定義變數嗎：同一個宣告裡，冒號左邊是 --x / $x / @x
    const varDef = (i) => { const d = declAt(offsets[li] + i); return !!d && /(?:^|[;{\s])(--[\w-]+|\$[\w-]+|@[\w-]+)\s*:[^;:{}]*$/.test(' ' + d.seg); };
    /** 這一行第 i 字是不是在 CSS 宣告值裡（跨行判斷交給 declAt），且不在 url( ) 裡。 */
    const inCssValue = (_line, i) => !!declAt(offsets[li] + i) && !inUrl(line, i);

    // 色值
    const colorHit = (i, value, rgba) => {
      const def = isCss(i) && varDef(i);
      if (def && own) return;
      add(li, i, def ? 'color-var-def' : 'color-literal', value,
        def ? '在 token 檔以外用色值定義變數（等於私下新增 token）' : '寫死色值，沒經過 token（換主題 / dark mode 時這裡不會跟著變）',
        suggestColor(rgba, tokens));
    };
    for (const m of line.matchAll(HEX_RE)) {
      const ok = isCss(m.index) ? inCssValue(line, m.index) : hexInCode(line, m.index, m[0].length);
      if (ok) colorHit(m.index, m[0], parseColor(m[0]));
    }
    for (const m of line.matchAll(FN_RE)) {
      if (!literalArgs(m[1], m[2])) continue;
      if (isCss(m.index) ? !inCssValue(line, m.index) : !/["'`][^"'`]*$/.test(line.slice(0, m.index))) continue;
      colorHit(m.index, m[0], parseColor(m[0]));
    }

    // 字型
    for (const m of line.matchAll(/(?<![\w-])(font-family|font)\s*:\s*([^;{}]+)/gi)) {
      if (!isCss(m.index) || fontFaceAt[li] || /@font-face/i.test(line.slice(0, m.index))) continue;
      let v = m[2];
      if (m[1].toLowerCase() === 'font') {
        // font 簡寫（`700 .8rem/1.2 "JetBrains Mono", monospace`）：字族從第一個引號開始；
        // 沒有引號時是第一個逗號前的最後一個字（`12px Arial, sans-serif` → Arial）。都沒有就不是在寫字族
        if (!/["',]/.test(v)) continue;
        const q = v.search(/["']/);
        if (q >= 0) v = v.slice(q);
        else { const c = v.indexOf(','), head = v.slice(0, c).trim(); v = head.slice(head.lastIndexOf(' ') + 1) + v.slice(c); }
      }
      if (hardFont(v)) add(li, m.index, 'font', v.trim(), '寫死字型，沒經過字型 token', suggestFont(v, tokens));
    }
    for (const m of line.matchAll(/\bfontFamily\s*:\s*(["'`])([^"'`]+)\1/g)) if (!isCss(m.index) && hardFont(m[2])) add(li, m.index, 'font', m[2], '寫死字型，沒經過字型 token', suggestFont(m[2], tokens));
    for (const m of line.matchAll(/(?<![\w-])font-\[(['"]?)([^\]]+?)\1\]/g)) if (hardFont(m[2].replace(/_/g, ' '))) add(li, m.index, 'font', m[0], '寫死字型，沒經過字型 token', suggestFont(m[2].replace(/_/g, ' '), tokens));

    // transition: all
    for (const m of line.matchAll(/(?<![\w-])transition(-property)?\s*:\s*(["'`]?)([^;{}"'`]+)/gi)) {
      if (!isCss(m.index) && !m[2]) continue;
      if (/(^|,)\s*all(\s|,|$)/i.test(m[3])) add(li, m.index, 'transition-all', `transition${m[1] || ''}: ${m[3].trim()}`, 'transition: all 會連帶過渡到沒想到的屬性（版面、顏色），也比較耗效能', '列出要過渡的屬性，例 `transition: color .15s, background-color .15s`');
    }
    for (const m of line.matchAll(/(?<![\w-])transition-all(?![\w-])/g)) if (!isCss(m.index)) add(li, m.index, 'transition-all', m[0], 'transition-all 會連帶過渡到沒想到的屬性', '改 `transition-colors` / `transition-opacity` / `transition-transform`');

    // 100vw
    for (const m of line.matchAll(/(?<![\w-])(min-)?width\s*:\s*(["'`]?)([^;{}"'`]*\b100vw\b[^;{}"'`]*)/gi)) {
      if (!isCss(m.index) && !m[2]) continue;
      add(li, m.index, '100vw', `${m[1] || ''}width: ${m[3].trim()}`, '100vw 含捲軸寬度，有直向捲軸時會多出橫捲', '`width: 100%`（左右留白交給容器 padding）');
    }
    for (const m of line.matchAll(/(?<![\w-])(min-)?w-(screen|\[100vw\])(?![\w-])/g)) if (!isCss(m.index)) add(li, m.index, '100vw', m[0], 'w-screen = 100vw，有直向捲軸時會多出橫捲', '`w-full`');

    // vh
    for (const m of line.matchAll(/(?<![\w-])(min-)?height\s*:\s*(["'`]?)([^;{}"'`]*?(\d+(?:\.\d+)?)vh\b[^;{}"'`]*)/gi)) {
      if (!isCss(m.index) && !m[2]) continue;
      const n = parseFloat(m[4]), sel = selector(m.index), hero = HERO_SEL.test(sel);
      if (!hero && n < 90) continue;
      if (isCss(m.index) && overriddenByDvh(text, offsets[li] + m.index, `${m[1] || ''}height`, styleEnd(offsets[li] + m.index))) continue;
      add(li, m.index, 'vh', `${m[1] || ''}height: ${m[3].trim()}`,
        hero ? `hero（${sel.slice(0, 40)}）用 vh：手機網址列伸縮時底部會被遮住或跳動` : '滿版高度用 vh：手機網址列會遮住底部',
        '改 `100dvh`（要相容舊瀏覽器就先寫 vh、下一行再寫 dvh 蓋過）');
    }
    for (const m of line.matchAll(/(?<![\w-])(min-)?h-(screen|\[100vh\])(?![\w-])/g)) if (!isCss(m.index)) add(li, m.index, 'vh', m[0], 'h-screen = 100vh：手機網址列會遮住底部', `\`${m[1] || ''}h-dvh\``);
  }
  return hits;
}

/** vh 宣告之後、同一個規則塊結束前，有沒有同屬性改用 dvh / svh / lvh 覆寫（相容舊瀏覽器的寫法，不報）。 */
function overriddenByDvh(text, pos, prop, limit = text.length) {
  let depth = 0, end = limit;
  for (let i = pos; i < limit; i++) { if (text[i] === '{') depth++; else if (text[i] === '}') { if (depth === 0) { end = i; break; } depth--; } }
  const re = new RegExp(`(^|[;{\\s])${prop}\\s*:\\s*[^;}]*\\d[ds]vh\\b|(^|[;{\\s])${prop}\\s*:\\s*[^;}]*\\dlvh\\b`, 'i');
  const rest = text.slice(pos, end);
  const first = rest.indexOf(';');
  return first >= 0 && re.test(rest.slice(first + 1));
}

// ───────────────────────────── diff 取得 ─────────────────────────────

/**
 * 解 git 的 C 風格引號路徑：`"b/src/\351\240\201.css"`（core.quotePath 預設把非 ASCII 輸出成八進位 UTF-8 位元組）、
 * `\"`、`\\`、`\t` 等。不是引號開頭就原樣回。JSON.parse 解不了八進位，中文檔名會讓整支掛掉。
 */
export function unquotePath(p) {
  if (!p.startsWith('"')) return p;
  const bytes = [];
  const ESC = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13 };
  for (let i = 1; i < p.length; i++) {
    const c = p[i];
    if (c === '"') break;
    if (c !== '\\') {
      const cp = p.codePointAt(i);
      const ch = String.fromCodePoint(cp);
      for (const b of Buffer.from(ch, 'utf8')) bytes.push(b);
      i += ch.length - 1;
      continue;
    }
    const n = p[++i];
    if (/[0-7]/.test(n)) {
      const m = p.slice(i).match(/^[0-7]{1,3}/)[0];
      bytes.push(parseInt(m, 8) & 0xff);
      i += m.length - 1;
    } else bytes.push(ESC[n] ?? n.charCodeAt(0));
  }
  return Buffer.from(bytes).toString('utf8');
}

/** 把 `diff --git` 後面那段拆成舊、新兩個路徑（可能帶引號）；拆不出來（不帶引號、路徑含空白又改名）回 null。 */
function splitGitHeader(rest) {
  /** 從字串開頭取一個引號路徑，回 [原文, 剩下的]。 */
  const takeQuoted = (s) => {
    let i = 1;
    for (; i < s.length; i++) { if (s[i] === '\\') { i++; continue; } if (s[i] === '"') break; }
    return [s.slice(0, i + 1), s.slice(i + 2)];
  };
  if (rest.startsWith('"')) { const [a, r] = takeQuoted(rest); return [unquotePath(a), unquotePath(r)]; }
  const q = rest.indexOf(' "');
  if (q >= 0 && rest.endsWith('"')) return [rest.slice(0, q), unquotePath(rest.slice(q + 1))];
  const parts = rest.split(' ');
  if (parts.length === 2) return parts;
  // 路徑含空白：沒改名時兩半等長（a/x y.css b/x y.css）
  const mid = (rest.length - 1) / 2;
  if (Number.isInteger(mid) && rest[mid] === ' ') return [rest.slice(0, mid), rest.slice(mid + 1)];
  return null;
}

/**
 * 從舊路徑（diff --git 第一個、或 --- 那行）與 +++ 的新路徑推出實際前綴，剝掉後回 repo 相對路徑。
 * git 格式（gitFormat = 整份有 diff --git 行）：只認兩邊第一層都是「單一字元且不同」的前綴（預設 a/ b/、mnemonicPrefix 的 c/ w/ i/ o/）；
 *   兩邊相同 = --no-prefix；其他一律不剝（「去掉第一層後相同就剝」會把 --no-prefix 的改名 lib/x.css → src/x.css 剝成 x.css）。
 * 非 git 格式（diff -ruN 等，檔頭只有 --- / +++）：沒有改名，兩邊去掉第一層後相同就剝（app.orig/src/x.css、app/src/x.css → src/x.css）。
 * git 格式的多字元自訂前綴（--src-prefix=old/）不剝，記為已知限制。
 */
function stripPrefix(oldPath, newPath, gitFormat = true) {
  if (oldPath == null) return newPath.replace(/^b\//, '');   // 沒有任何舊路徑可對照：照 git 預設
  if (oldPath === newPath) return newPath;                     // 兩邊一樣：沒有前綴（--no-prefix）
  const so = oldPath.indexOf('/'), sn = newPath.indexOf('/');
  if (so === 1 && sn === 1 && oldPath[0] !== newPath[0]) return newPath.slice(2);
  if (!gitFormat && so > 0 && sn > 0 && oldPath.slice(so) === newPath.slice(sn)) return newPath.slice(sn + 1);
  return newPath;
}

/**
 * 解析 unified diff：回 [{path, added:Set<行號>, lines:Map<行號, 內容>}]（lines 只有 hunk 裡看得到的新側行）。
 * hunk 裡的行以 + - 空白 開頭，內容本身可能是「++ x」「-- x」，加上前綴就長得跟檔頭一樣；所以照 @@ 標的行數數完才回檔頭狀態。
 * 行數對不上（手改、截斷）時，遇到這三種行強制離開 hunk——都不可能是內容行（內容行一定帶 + - 空白 \ 前綴）：
 * `diff --git `、`@@ -`、沒有前綴的非空行（例：diff -ru 夾在兩個檔之間的那行）。
 * 不認「--- 接 +++ 接 @@」當檔頭（第 3 批第三輪刪掉：行數正確的 hunk 裡「-- x」「++ y」會被誤當成下一個檔）；
 * 所以沒有 diff --git、行數又寫錯的 patch 會吞掉下一個檔（已知限制）。行尾空白被去掉的空行當上下文。
 */
export function parseDiff(diffText) {
  const files = [];
  const L = diffText.split(/\r?\n/);
  const gitFormat = L.some((l) => l.startsWith('diff --git '));
  let cur = null, newLine = 0, oldLeft = 0, newLeft = 0, inHunk = false;
  let headerOld = null, minusOld = null;
  /** --- / +++ 後面的路徑：引號路徑解跳脫，不帶引號的去掉 tab 後的時間戳。 */
  const pathOf = (s) => (s.startsWith('"') ? unquotePath(s) : s.replace(/\t.*$/, ''));
  for (let li = 0; li < L.length; li++) {
    const raw = L[li];
    if (inHunk) {
      const leave = raw.startsWith('diff --git ') || /^@@ -\d/.test(raw) || (raw !== '' && !/^[ +\-\\]/.test(raw));
      if (!leave) {
        if (raw.startsWith('\\')) continue;   // \ No newline at end of file
        if (raw.startsWith('+')) { cur.added.add(newLine); cur.lines.set(newLine, raw.slice(1)); newLine++; newLeft--; }
        else if (raw.startsWith('-')) oldLeft--;
        else { cur.lines.set(newLine, raw.slice(1)); newLine++; newLeft--; oldLeft--; }
        if (oldLeft <= 0 && newLeft <= 0) inHunk = false;
        continue;
      }
      inHunk = false;
    }
    if (raw.startsWith('diff --git ')) {
      cur = null; minusOld = null;
      const two = splitGitHeader(raw.slice(11));
      headerOld = two ? two[0] : null;
      continue;
    }
    if (raw.startsWith('--- ')) { const p = pathOf(raw.slice(4)); minusOld = p === '/dev/null' ? null : p; continue; }
    if (raw.startsWith('+++ ')) {
      const p = pathOf(raw.slice(4));
      cur = p === '/dev/null' ? null : { path: stripPrefix(headerOld ?? minusOld, p, gitFormat), added: new Set(), lines: new Map() };
      if (cur) files.push(cur);
      headerOld = null; minusOld = null;
      continue;
    }
    const h = raw.match(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (h && cur) {
      oldLeft = h[1] == null ? 1 : Number(h[1]); newLine = Number(h[2]); newLeft = h[3] == null ? 1 : Number(h[3]);
      inHunk = oldLeft > 0 || newLeft > 0;
    }
  }
  return files.filter((f) => f.added.size);
}

/** 用 hunk 看得到的新側行重建內容（看不到的行留空）。 */
const rebuild = (f) => { const max = Math.max(0, ...f.lines.keys()); const arr = []; for (let i = 1; i <= max; i++) arr.push(f.lines.get(i) ?? ''); return arr.join('\n'); };

/** 執行 git（cwd = repo 根），回 stdout 字串；失敗丟錯。 */
function gitIn(root) {
  return (...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

// ───────────────────────────── 主流程 ─────────────────────────────

// 被檔名雜湊規則略過時的原因字串；run 靠它把這些檔名另外寫進注意事項（不能只留在 skipped）
export const HASHED_WHY = 'vendor / 產物 / 壓縮檔（檔名像打包產物：最後一段 8 字雜湊）';

/**
 * 這個檔該不該排除、為什麼（回原因字串；不排除回 null）。掃得到內容的檔（scanFiles）與讀不到內容的檔（run 裡的 unreadable）
 * 共用這一組條件，讀不到的 vendor / --ignore 檔才不會被算成「有畫面檔沒掃」。
 * content 是 null（讀不到）時只用 --ignore、skill 目錄、linguist 標記、vendor 路徑、token 檔，不套產物規則（isBuiltArtifact）。
 */
export function excludeReason(p, content, opts) {
  const name = p.split('/').pop();
  if ((opts.ignore || []).some((x) => p.startsWith(x))) return '--ignore';
  if (opts.skillDir && opts.skillDir(p)) return 'skill 定義目錄（工具範本，不是專案介面）';
  if (opts.vendored && opts.vendored.has(p)) return 'vendor：.gitattributes 標了 linguist-vendored / linguist-generated';
  // --files 明列的檔照掃：design-direction 的三版 demo 就放在 design-demos/ 底下，路徑規則會把它當產物
  if (!opts.explicit && VENDOR.test(p)) return 'vendor / 產物 / 壓縮檔';
  // 讀不到內容（content == null）的檔不套產物規則：src/theme-Dark2024.css 變成子模組時，檔名規則不能把它從「讀不到的畫面檔」裡拿掉
  if (!opts.explicit && content != null && isBuiltArtifact(p, content)) {
    return hashedName(p) && !/\.min\./i.test(name) ? HASHED_WHY : 'vendor / 產物 / 壓縮檔';
  }
  if ((opts.tokenPathList || []).includes(p) || (!opts.explicit && TOKEN_NAME.test(name))) return 'token 檔（在這裡定義 token 是正常的）';
  return null;
}

/**
 * 掃一組 {path, content, added}：先用 excludeReason 剔除 skill 定義目錄、vendor、壓縮檔、--ignore、token 檔，再判畫面檔，最後套規則。
 * opts = {rules, map, tokenFiles: {path → tokens[]}, extraTokens[], ignore[], skillDir(path)→bool, siblings(path)→string[], noTokenSource}
 * noTokenSource = 整個專案沒有 token 來源（檔頭「沒有 token 來源」第 1、2 條）：此時自己也沒定義變數的檔，命中加 `record_only: true`；
 * 其餘情況命中物件與原本完全相同（不加這個欄位）。
 * 回 {hits, scanned[], skipped[]}。
 */
export function scanFiles(items, opts) {
  const { rules, map = { regions: [], types: [] }, extraTokens = [] } = opts;
  const hits = [], scanned = [], skipped = [];
  for (const it of items) {
    const p = it.path;
    const skip = (why) => skipped.push({ file: p, why });
    const ex = excludeReason(p, it.content, opts);
    if (ex) { skip(ex); continue; }
    const j = judgeScreen(p, { rules, mapTypes: map.types, content: it.content, siblings: () => (opts.siblings ? opts.siblings(p) : []) });
    if (!j.screen) { skip(`不是畫面檔（${j.why}）`); continue; }
    const region = map.regions.find((r) => r.globs.some((g) => g.test(p)));
    const tokens = [...extraTokens, ...(region ? region.tokenFiles.flatMap((f) => (opts.tokenFiles && opts.tokenFiles[f]) || []) : [])];
    scanned.push({ file: p, how: j.how, region: region ? region.name : null, tokens: tokens.length });
    const found = scanContent(p, it.content, it.added, { tokens, mapTypes: map.types });
    // 第 3 條：專案沒有 token 來源、這個檔也沒自己定義變數 → 只記錄
    if (opts.noTokenSource && !tokens.length && !ownTokens(it.content).length) for (const h of found) h.record_only = true;
    hits.push(...found);
  }
  return { hits, scanned, skipped };
}

/** 解析命令列參數；格式不對丟 {usage} 錯。 */
export function parseArgs(argv) {
  const o = { range: null, tokens: [], map: null, ignore: [], untracked: true, diff: null, files: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const need = () => { if (i + 1 >= argv.length || (argv[i + 1].startsWith('--') && argv[i + 1] !== '-')) throw Object.assign(new Error(`${a} 後面要接值`), { usage: true }); return argv[++i]; };
    if (a === '--tokens') o.tokens.push(need());
    else if (a === '--map') o.map = need();
    else if (a === '--ignore') o.ignore.push(need());
    else if (a === '--no-untracked') o.untracked = false;
    else if (a === '--diff') o.diff = need();
    else if (a === '--json') o.json = true;
    else if (a === '--files') {
      // 收到下一個 -- 選項為止，後面還可以接 --tokens / --json
      o.files = [];
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) o.files.push(argv[++i]);
      if (!o.files.length) throw Object.assign(new Error('--files 後面要接檔名'), { usage: true });
    }
    else if (a === '-h' || a === '--help') throw Object.assign(new Error('help'), { usage: true, help: true });
    else if (a.startsWith('--')) throw Object.assign(new Error(`不認得的選項 ${a}`), { usage: true });
    else if (o.range) throw Object.assign(new Error(`只能給一個 range，多了「${a}」`), { usage: true });
    else o.range = a;
  }
  if ([o.diff, o.files, o.range].filter((x) => x != null).length > 1) throw Object.assign(new Error('<range>、--diff、--files 只能擇一'), { usage: true });
  return o;
}

/** 讀檔（相對 cwd 或絕對）；不存在回 null。 */
const readMaybe = (p) => { try { return statSync(p).isFile() ? readFileSync(p, 'utf8') : null; } catch { return null; } };

/** 整個 CLI 流程（可被測試直接呼叫）：回 {code, out}。 */
export function run(argv, { cwd = process.cwd(), stdin = '' } = {}) {
  let o;
  try { o = parseArgs(argv); } catch (e) { return { code: 2, out: e.help ? USAGE : `用法錯誤：${e.message}\n\n${USAGE}` }; }
  let rules;
  try { rules = loadScreenRules(); } catch (e) { return { code: 2, out: `讀不到畫面檔判斷規則：${e.message}` }; }

  let root = cwd, git = null, headRef = null, items = [];
  const notes = [], unreadable = [];
  if (!o.files && !o.diff) {
    try { root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
    catch { return { code: 2, out: '不是 git repo（或 git 不在 PATH）；不在 repo 裡請用 --diff 或 --files' }; }
    git = gitIn(root);
  }
  // 用 cat-file blob 不用 show：show 遇到子模組（gitlink）會印出那個 commit，被當成檔案內容掃
  const readAt = (p) => (headRef && git ? (() => { try { return git('cat-file', 'blob', `${headRef}:${p}`); } catch { return null; } })() : readMaybe(join(root, p)));

  // 地圖與 token 檔（range 模式從 head 讀，跟被掃的內容同一個版本）
  try {
    if (git && o.range && /\.\./.test(o.range)) {
      const m = o.range.match(/^(.+?)(\.\.\.?)(.*)$/);
      headRef = m[3] || 'HEAD';
      git('rev-parse', '--verify', '--quiet', `${headRef}^{commit}`);
      git('rev-parse', '--verify', '--quiet', `${m[1]}^{commit}`);
    }
  } catch { return { code: 2, out: `range「${o.range}」裡的 commit 不存在` }; }
  const mapRel = o.map || 'docs/reference/design-map.md';
  const mapText = o.map ? readMaybe(join(root, o.map)) ?? readMaybe(o.map) : readAt(mapRel);
  if (o.map && mapText == null) return { code: 2, out: `--map 指定的 ${o.map} 讀不到` };
  let map;
  try { map = parseMap(mapText); } catch (e) { return { code: 2, out: `設計地圖 ${mapRel} 解析失敗：${e.message}` }; }
  const tokenFiles = {};
  for (const r of map.regions) for (const f of r.tokenFiles) {
    const t = readAt(f);
    tokenFiles[f] = t == null ? [] : parseTokens(t, f);
    if (t == null) notes.push(`地圖的 token 來源 ${f} 讀不到（地圖可能過期，見 design-language §失效檢查）`);
  }
  const extraTokens = [];
  for (const f of o.tokens) {
    const t = readMaybe(join(root, f)) ?? readMaybe(f);
    if (t == null) return { code: 2, out: `--tokens 指定的 ${f} 讀不到` };
    extraTokens.push(...parseTokens(t, f));
  }
  const tokenPathList = [...map.regions.flatMap((r) => r.tokenFiles), ...o.tokens.map((f) => f.replace(/\\/g, '/').replace(/^\.\//, ''))];
  // 沒有 token 來源（檔頭第 1、2 條）：沒給 --tokens、地圖不存在或沒有任何區塊列 token 檔。列了但讀不到不算（地圖過期，照常擋）
  const noTokenSource = o.tokens.length === 0 && map.regions.every((r) => r.tokenFiles.length === 0);

  // 要掃的內容
  if (o.files) {
    for (const f of o.files) {
      const t = readMaybe(join(root, f)) ?? readMaybe(f);
      if (t == null) return { code: 2, out: `--files 的 ${f} 讀不到` };
      const n = t.replace(/\r\n?/g, '\n').split('\n').length;
      items.push({ path: f.replace(/\\/g, '/'), content: t, added: new Set(Array.from({ length: n }, (_, i) => i + 1)) });
    }
  } else if (o.diff) {
    const t = o.diff === '-' ? stdin : readMaybe(join(root, o.diff)) ?? readMaybe(o.diff);
    if (t == null) return { code: 2, out: `--diff 的 ${o.diff} 讀不到` };
    let parsed;
    try { parsed = parseDiff(t); } catch (e) { return { code: 2, out: `--diff 的內容解析失敗：${e.message}` }; }
    items = parsed.map((f) => ({ path: f.path, content: rebuild(f), added: f.added }));
  } else {
    let args;
    if (!o.range) args = ['HEAD'];
    else if (headRef) {
      const m = o.range.match(/^(.+?)(\.\.\.?)(.*)$/);
      const base = m[2] === '...' ? git('merge-base', m[1], headRef).trim() : m[1];
      args = [base, headRef];
    } else {
      try { git('rev-parse', '--verify', '--quiet', `${o.range}^{commit}`); } catch { return { code: 2, out: `「${o.range}」不是存在的 commit / branch` }; }
      args = [o.range];
    }
    let diff;
    // 前綴寫死：使用者設了 diff.mnemonicPrefix（w/ i/ c/）或 diff.noprefix 時，parseDiff 剝 b/ 會剝錯、讀不到檔
    try { diff = git('diff', '-U0', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', '--diff-filter=AMR', '-M', ...args, '--'); }
    catch (e) { return { code: 2, out: `git diff 失敗：${(e.stderr || e.message || '').toString().split('\n')[0]}` }; }
    let parsed;
    try { parsed = parseDiff(diff); } catch (e) { return { code: 2, out: `git diff 輸出解析失敗：${e.message}` }; }
    for (const f of parsed) {
      const content = readAt(f.path);
      if (content == null) { unreadable.push(f.path); continue; }
      items.push({ path: f.path, content, added: f.added });
    }
    if (!headRef && o.untracked) {
      for (const p of git('ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean)) {
        const t = readMaybe(join(root, p));
        if (t == null || t.includes('\0')) continue;
        const n = t.replace(/\r\n?/g, '\n').split('\n').length;
        items.push({ path: p, content: t, added: new Set(Array.from({ length: n }, (_, i) => i + 1)) });
      }
    }
  }

  // skill 定義目錄：路徑裡有 skills/<name>/，且那一層有 SKILL.md
  const skillDir = (p) => {
    const m = p.match(/^(.*?(?:^|\/)skills\/[^/]+\/)/);
    if (!m) return false;
    return existsSync(join(root, m[1], 'SKILL.md')) || (git && headRef ? (() => { try { git('cat-file', '-e', `${headRef}:${m[1]}SKILL.md`); return true; } catch { return false; } })() : false);
  };
  // 新檔 / 空檔數行時找同目錄同類型既有檔（最多 3 個）
  const siblings = (p) => {
    if (!git) return [];
    const dir = posix.dirname(p), segs = typeSegs(p.split('/').pop()).join('.');
    let list = [];
    try { list = (headRef ? git('ls-tree', '--name-only', headRef, dir === '.' ? '' : dir + '/') : git('ls-files', '--', dir === '.' ? '.' : dir)).split('\n').filter(Boolean); } catch { return []; }
    return list.filter((x) => x !== p && posix.dirname(x) === dir && typeSegs(x.split('/').pop()).join('.') === segs).slice(0, 3).map((x) => readAt(x) || '');
  };

  // 專案用 .gitattributes 標成第三方 / 產生的檔（GitHub linguist 慣例）：照標記略過。讀的是工作區的 .gitattributes
  const vendored = new Set();
  const attrPaths = [...items.map((i) => i.path), ...unreadable];   // 讀不到內容的檔也要過同一組排除，一起查
  if (attrPaths.length) {   // --diff / --files 模式只要 cwd 在 repo 裡也照樣讀
    try {
      const out = execFileSync('git', ['check-attr', '--stdin', 'linguist-vendored', 'linguist-generated'], { cwd: root, input: attrPaths.join('\n'), encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
      for (const l of out.split(/\r?\n/)) { const m = l.match(/^(.*): linguist-(?:vendored|generated): (?:set|true)$/); if (m) vendored.add(m[1]); }
    } catch { /* 舊版 git 沒有 --stdin 時不略過，寧可多報 */ }
  }
  const res = scanFiles(items, { rules, map, tokenFiles, extraTokens, ignore: o.ignore, tokenPathList, skillDir, siblings, vendored, explicit: !!o.files, noTokenSource });
  // 讀不到內容的檔：先過與 scanFiles 同一組排除（vendor、--ignore 等不算數），剩下看名稱判得出是畫面檔的，才是「沒掃完整」
  const unreadableScreen = [];
  let unreadCount = 0;
  for (const x of unreadable) {
    const ex = excludeReason(x, null, { ignore: o.ignore, tokenPathList, skillDir, vendored, explicit: !!o.files });
    if (ex) { res.skipped.push({ file: x, why: ex }); continue; }
    unreadCount++;
    res.skipped.push({ file: x, why: '讀不到檔案內容（子模組 / 型別改變 / 路徑對不上），沒有掃' });
    if (judgeScreen(x, { rules, mapTypes: map.types }).screen) unreadableScreen.push(x);
  }
  if (unreadCount) notes.push(`diff 裡有 ${unreadCount} 個檔讀不到內容、沒有掃（子模組、型別改變或路徑對不上；見 skipped）`);
  // 被檔名雜湊規則略過的檔：規則會誤判手寫檔（Base-ButtonV2.js、theme-Dark2024.css），檔名要讓人看得到，不能只留在 skipped
  const hashed = res.skipped.filter((x) => x.why === HASHED_WHY).map((x) => x.file);
  if (hashed.length) notes.push(`另有 ${hashed.length} 個檔名像打包產物、已略過：${hashed.slice(0, 5).join('、')}${hashed.length > 5 ? '…' : ''}（是手寫檔就用 --files 明列重掃）`);
  const allTokens = [...extraTokens, ...Object.values(tokenFiles).flat()];
  const recordOnly = res.hits.filter((h) => h.record_only).length;
  const summary = {
    ok: res.hits.length === 0 && unreadableScreen.length === 0,
    hits: res.hits,
    scanned: res.scanned,
    skipped: res.skipped,
    tokens: { map: mapText != null ? mapRel : null, files: [...new Set(tokenPathList)], colors: allTokens.filter((t) => Array.isArray(t.rgba)).length, fonts: allTokens.filter((t) => t.font).length },
    notes,
    unreadable_screen: unreadableScreen,
    // 沒有 token 來源：呼叫端靠這三欄分辨「只記錄」與「掃完乾淨」（ok 照樣是 false）
    no_token_source: noTokenSource,
    record_only: recordOnly,
    token_reminder: noTokenSource ? TOKEN_REMINDER : null,
  };
  return { result: true, code: exitCode(res.hits.length - recordOnly, recordOnly, unreadableScreen.length), out: o.json ? JSON.stringify(summary, null, 2) : format(summary) };
}

/** 沒有 token 來源時一輪提醒一次的那句（--json 的 token_reminder 與可讀輸出共用）。 */
const TOKEN_REMINDER = '這個專案沒有 token 來源，命中只記錄、不擋。可以建立 token 檔（把重複出現的色值、字型收成變數），登記到設計地圖的「token 來源」欄，或用 --tokens 指定既有的 token 檔；之後的命中才有建議、也照常要處理。';

/**
 * 離開碼優先序：有要處理的命中 = 1；只有「沒有 token 來源、只記錄」的命中 = 3；沒有命中、但有畫面檔讀不到 = 2（沒掃完整）；都沒有 = 0。
 * 3 排在 2 前面，理由同 1：有命中就照命中的方式交代，讀不到的檔另外列在輸出（unreadable_screen）。
 */
export function exitCode(blocking, recordOnly, unreadable) {
  return blocking ? 1 : recordOnly ? 3 : unreadable ? 2 : 0;
}

/**
 * 給人看的輸出：一行摘要、每筆命中一段、最後一行判讀提醒。
 * 有 token 來源時（no_token_source=false）輸出與加入「只記錄」之前逐字相同；沒有時第一行標「沒有 token 來源、只記錄」、
 * 加一句 token_reminder（一輪一次），只記錄與照常處理的命中混在一起時每筆只記錄的命中標「・只記錄」。
 */
function format(s) {
  const L = [];
  const ro = s.record_only || 0, blocking = s.hits.length - ro;
  const tk = s.tokens.files.length ? `token 檔 ${s.tokens.files.join('、')}（色值 ${s.tokens.colors} 個、字型 ${s.tokens.fonts} 個）` : '沒有 token 來源（沒給 --tokens、設計地圖沒列 token 檔）';
  const roTag = !ro ? '' : !blocking ? '（沒有 token 來源、只記錄，不擋）' : `（其中 ${ro} 筆沒有 token 來源、只記錄；${blocking} 筆在自己定義了變數的檔裡，照常處理）`;
  const unread = s.unreadable_screen.length
    ? `有 ${s.unreadable_screen.length} 個畫面檔讀不到、沒掃（${s.unreadable_screen.slice(0, 3).join('、')}${s.unreadable_screen.length > 3 ? '…' : ''}）`
    : '';
  L.push(unread && !s.hits.length
    ? `寫死值掃描：${unread}；${s.scanned.length ? `其餘掃了 ${s.scanned.length} 個畫面檔，0 筆命中` : '其餘沒有可掃的畫面檔'}`
    : s.scanned.length
    ? `寫死值掃描：${s.hits.length} 筆命中${roTag}；掃了 ${s.scanned.length} 個畫面檔的新增行${unread ? `；另${unread}` : ''}；${tk}`
    : `寫死值掃描：沒有畫面檔（改動的 ${s.skipped.length} 個檔都不是畫面檔或被略過），0 筆命中`);
  if (unread && blocking) L.push('  注意：這輪仍以命中處理（exit 1）；讀不到的畫面檔要和命中一起寫進報告（hardcoded_values.unreadable_screen）');
  else if (unread && ro) L.push('  注意：讀不到的畫面檔要和只記錄的命中一起寫進報告（exit 3；hardcoded_values.unreadable_screen）');
  if (s.token_reminder) L.push(`  提醒：${s.token_reminder}`);
  if (s.hits.length) {
    // 命中多時先看分布：同一個值重複出現幾十次，通常是同一個決定（該補 token 或該區慣例），不是幾十個問題
    const byKind = {};
    for (const h of s.hits) byKind[h.kind] = (byKind[h.kind] || 0) + 1;
    const distinct = new Set(s.hits.map((h) => `${h.kind}|${h.value.toLowerCase()}`)).size;
    L.push(`  分布：${Object.entries(byKind).map(([k, n]) => `${k} ${n}`).join('、')}；不同的值 ${distinct} 個`);
  }
  for (const n of s.notes) L.push(`  注意：${n}`);
  for (const h of s.hits) {
    // 只記錄與照常處理混在一起時才逐筆標；全部只記錄時第一行已經講了
    L.push(`${h.file}:${h.line}  [${h.kind}${h.record_only && blocking ? '・只記錄' : ''}]  ${h.value}`);
    L.push(`    為什麼：${h.reason}`);
    if (h.suggest) L.push(`    建議：${h.suggest}`);
    L.push(`    原文：${h.text}`);
  }
  if (blocking) L.push('判讀：命中不一定錯。每筆改成 token，或在施工紀錄 / verify 結果寫一句理由才能留（例：第三方元件指定色、該區刻意且一致的慣例）。');
  if (ro) L.push(`判讀：${blocking ? `標「只記錄」的 ${ro} 筆` : '這輪的命中'}沒有 token 可換，不用改、也不擋；照樣寫進報告（hardcoded_values.record_only）。`);
  return L.join('\n');
}

const USAGE = `node hardcoded-values.mjs [<range>] [--tokens <檔>]… [--map <檔>] [--ignore <前綴>]… [--no-untracked] [--json]
node hardcoded-values.mjs --diff <檔|-> [--tokens <檔>]… [--json]
node hardcoded-values.mjs --files <檔>… [--tokens <檔>]… [--json]
  <range>：省略 = HEAD 到工作區；<base> = base 到工作區；<a>..<b> / <a>...<b> = commit 範圍
exit：0 沒有命中、1 有要處理的命中（另有畫面檔讀不到時也是 1，讀不到的檔列在輸出裡）、2 用法錯誤 / 沒跑成 / 沒有命中但有畫面檔讀不到（沒掃完整）、
      3 有命中但全部是「沒有 token 來源、只記錄」（不擋，但不是乾淨）`;

// 直接執行才跑 CLI；被 import（自測、契約 P26）時只匯出函式
if (process.argv[1] && /hardcoded-values\.mjs$/.test(process.argv[1].replace(/\\/g, '/'))) {
  const argv = process.argv.slice(2);
  const stdin = argv.includes('-') ? readFileSync(0, 'utf8') : '';
  const r = run(argv, { stdin });
  // 掃描結果（含「有畫面檔讀不到」的 exit 2）走 stdout，--json 才接得到；用法錯誤走 stderr
  if (r.out) (r.code === 2 && !r.result ? console.error : console.log)(r.out);
  process.exitCode = r.code;
}
