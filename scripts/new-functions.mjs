/**
 * 新增函式清單：列出這次改動**新定義**的函式，並附上專案裡名稱相近的既有函式，給 review 逐個比對「是不是重寫了現成的」。
 *
 * 為什麼不比對文字：AI 很少逐字複製，多半是換個寫法把同用途的函式再寫一次（superpowers-lab finding-duplicate-functions、
 * claude-bootstrap code-deduplication 都指出這點），逐行比對的工具（jscpd 這類）抓不到。判斷「用途是否相同」要靠 reviewer 讀；
 * 這支只做機械的部分：確保每個新函式都被列出來、名稱像的既有函式先找好。名稱不像的同用途函式，reviewer 要用用途關鍵字自己搜。
 *
 * 抓什麼：diff 新增行上的函式定義（js / ts / py / php / go / rs / rb / kt / swift / java / cs / c / cpp / sh / ps1 / sql，見 DEFS）。
 * 相近怎麼算（名稱拆成詞：camelCase、snake_case、kebab、Verb-Noun；小寫、去掉複數 s）：
 *   同名   名稱完全相同（大小寫不計）
 *   同詞   拆出的詞一樣、順序不同（formatDate / dateFormat）
 *   相近   共用至少 2 個詞，且共用詞佔兩邊詞聯集的一半以上（parseDate / parseDateStr）
 * 候選來源：專案所有追蹤檔與未追蹤檔（不含 .gitignore 掉的）裡的函式定義，**也包含這次新增的其他函式**——
 *   平行施工（dispatch-parallel、session-team）時兩邊各寫一份，就是在這裡對上。
 * 不看：測試檔（路徑有 test/ tests/ __tests__/ spec/ e2e/ 段，或檔名有 .test. .spec.）、vendor / 產物（與 hardcoded-values 同一套 excludeReason）、
 *   註解掉的定義（C 系語言用 maskContent 遮註解）、--ignore 前綴。常見生命週期名稱（COMMON）照列但不找候選，名稱撞了也不代表重複。
 *
 * 已知限制（記下、不改程式）：用正規表示式認定義，不是語法分析——多行簽名、巨集、動態指派（obj[name] = fn）認不到；
 *   java / cs / c 的方法認法較寬，偶有誤認（列多了不擋，reviewer 看一眼就略過）。
 *
 * 用法（在被施工的專案裡跑）：
 *   node <plugin 根>/scripts/new-functions.mjs [<base>] [--ignore <前綴>]… [--json]
 *     <base> 省略 → HEAD 到工作區（含未追蹤檔）；給了 → base 到工作區（review 用 branch 起點，例 origin/main）
 * exit code：0 = 跑完（不論有沒有新函式；這是清單，不是關卡）；2 = 沒跑成（不是 git repo、base 不存在）。
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { parseDiff, excludeReason, maskContent, gitIn, readMaybe } from './hardcoded-values.mjs';

// 函式定義的認法：副檔名 → 正規表示式清單（逐行比；名稱取最後一個具名群組 n）
const JS_KW = 'if|for|while|switch|catch|function|return|with|else';
const C_KW = 'if|for|while|switch|catch|return|new|else|throw|delete|sizeof|using|lock|foreach|await|yield';
const DEFS = [
  { ext: /\.(m?js|cjs|jsx?|tsx?|vue|svelte)$/i, mask: true, res: [
    /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(?<n>[A-Za-z_$][\w$]*)\s*[(<]/,
    /^\s*(?:export\s+)?(?:const|let|var)\s+(?<n>[A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*(?::[^=]+)?=>|[A-Za-z_$][\w$]*\s*=>)/,
    new RegExp(`^\\s*(?:(?:public|private|protected|static|async|override|readonly)\\s+)*(?!(?:${JS_KW})\\b)(?<n>[A-Za-z_$][\\w$]*)\\s*\\([^)]*\\)\\s*(?::\\s*[^{=]+)?\\{\\s*$`),
  ] },
  { ext: /\.py$/i, res: [/^\s*(?:async\s+)?def\s+(?<n>\w+)\s*\(/] },
  { ext: /\.php$/i, mask: true, res: [/^\s*(?:(?:public|private|protected|static|final|abstract)\s+)*function\s+&?(?<n>\w+)\s*\(/] },
  { ext: /\.go$/i, mask: true, res: [/^func\s+(?:\([^)]*\)\s*)?(?<n>\w+)\s*[[(]/] },
  { ext: /\.rs$/i, mask: true, res: [/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:const\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s+(?<n>\w+)/] },
  { ext: /\.rb$/i, res: [/^\s*def\s+(?:self\.)?(?<n>\w+[?!]?)/] },
  { ext: /\.kts?$/i, mask: true, res: [/\bfun\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?(?<n>\w+)\s*\(/] },
  { ext: /\.swift$/i, mask: true, res: [/\bfunc\s+(?<n>\w+)\s*[<(]/] },
  { ext: /\.(java|cs|c|h|cpp|cc|hpp)$/i, mask: true, res: [
    new RegExp(`^\\s*(?:(?:public|private|protected|internal|static|final|virtual|override|async|abstract|inline|extern|const|unsigned|synchronized|sealed|partial)\\s+)*[\\w<>\\[\\],.*&:?]+(?:\\s+[\\w<>\\[\\],.*&:?]+)*\\s+[*&]?(?!(?:${C_KW})\\b)(?<n>\\w+)\\s*\\([^;]*$`),
  ] },
  { ext: /\.(sh|bash)$/i, res: [/^\s*function\s+(?<n>[A-Za-z_][\w-]*)/, /^\s*(?<n>[A-Za-z_][\w-]*)\s*\(\)\s*\{?/] },
  { ext: /\.ps1$/i, res: [/^\s*function\s+(?<n>[\w-]+)/i] },
  { ext: /\.sql$/i, res: [/\bcreate\s+(?:or\s+replace\s+)?(?:function|procedure)\s+(?<n>[\w.`"]+)/i] },
];

// 撞名不代表重複的名稱：生命週期、框架慣例、CRUD 動詞本身（照列、不找候選）
export const COMMON = new Set(('constructor main init __init__ setup teardown setUp tearDown render run handle handler index show store update destroy create edit get set '
  + 'toString equals hashCode __str__ __repr__ __eq__ __call__ mounted created data default up down boot register invoke execute call apply build test').toLowerCase().split(/\s+/));

const TEST_PATH = /(^|\/)(tests?|__tests__|spec|e2e)\//i;
const TEST_NAME = /\.(test|spec)\.[^/]+$/i;
/** 是不是測試檔（測試裡的 helper 不算進重複比對：測試刻意自給自足）。 */
export const isTestPath = (p) => TEST_PATH.test(p) || TEST_NAME.test(p);

/** 這個路徑用哪組定義認法；不是程式碼回 null。 */
export const defsFor = (p) => DEFS.find((d) => d.ext.test(p)) || null;

/**
 * 從內容抽出函式定義，回 [{name, line, sig}]（line 從 1 起；sig = 該行去頭尾空白、截 120 字）。
 * C 系語言先遮註解，註解掉的定義不算。
 */
export function extractDefs(path, content) {
  const d = defsFor(path);
  if (!d) return [];
  const src = content.replace(/\r\n?/g, '\n');
  const text = d.mask ? maskContent(src, { mode: 'js' }).text : src;
  const raw = src.split('\n'), lines = text.split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    for (const re of d.res) {
      const m = lines[i].match(re);
      if (m && m.groups.n) { out.push({ name: m.groups.n.replace(/[`"]/g, ''), line: i + 1, sig: raw[i].trim().slice(0, 120) }); break; }
    }
  }
  return out;
}

/** 名稱拆成詞：camelCase / PascalCase / snake / kebab / 點；小寫；長度 >3 的詞去掉結尾 s（user / users 視為同詞）。 */
export function words(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.toLowerCase()).map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w));
}

/** 兩個名稱有多像：'同名' | '同詞' | '相近' | null（定義見檔頭）。 */
export function similarity(a, b) {
  if (a.toLowerCase() === b.toLowerCase()) return '同名';
  const wa = words(a), wb = words(b);
  const sa = new Set(wa), sb = new Set(wb);
  if (sa.size === sb.size && [...sa].every((w) => sb.has(w))) return '同詞';
  const shared = [...sa].filter((w) => sb.has(w)).length;
  const union = new Set([...sa, ...sb]).size;
  return shared >= 2 && shared * 2 >= union ? '相近' : null;
}

const RANK = { 同名: 0, 同詞: 1, 相近: 2 };
const MAX_CANDIDATES = 5;

/**
 * 核心：新定義 × 全部定義 → 每個新定義附候選。
 *   added  [{file, name, line, sig}] 這次新增的定義
 *   all    [{file, name, line, sig}] 專案裡全部定義（含 added 本身；比對時跳過自己）
 * 回 [{file, line, name, sig, common, candidates: [{file, line, name, sig, kind, also_new}]}]
 */
export function match(added, all) {
  const newKey = new Set(added.map((d) => `${d.file}:${d.line}`));
  return added.map((d) => {
    const common = COMMON.has(d.name.toLowerCase()) || d.name.length < 3;
    const candidates = common ? [] : all
      .filter((e) => !(e.file === d.file && e.line === d.line))
      .map((e) => ({ ...e, kind: similarity(d.name, e.name), also_new: newKey.has(`${e.file}:${e.line}`) }))
      .filter((e) => e.kind)
      .sort((x, y) => RANK[x.kind] - RANK[y.kind] || x.file.localeCompare(y.file) || x.line - y.line)
      .slice(0, MAX_CANDIDATES);
    return { ...d, common, candidates };
  });
}

/** 跑一次：回 {code, out}。 */
export function run(argv, { cwd = process.cwd() } = {}) {
  const o = { base: null, ignore: [], json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') o.json = true;
    else if (a === '--ignore') { if (!argv[i + 1]) return { code: 2, out: `用法錯誤：--ignore 要接路徑前綴\n\n${USAGE}` }; o.ignore.push(argv[++i]); }
    else if (a === '-h' || a === '--help') return { code: 0, out: USAGE };
    else if (a.startsWith('--')) return { code: 2, out: `用法錯誤：不認得 ${a}\n\n${USAGE}` };
    else if (o.base) return { code: 2, out: `用法錯誤：只能給一個 base\n\n${USAGE}` };
    else o.base = a;
  }
  let root;
  try { root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return { code: 2, out: '不是 git repo（或 git 不在 PATH）' }; }
  const git = gitIn(root);
  const base = o.base || 'HEAD';
  try { git('rev-parse', '--verify', '--quiet', `${base}^{commit}`); } catch { return { code: 2, out: `「${base}」不是存在的 commit / branch` }; }

  // 這次新增的行：tracked 的改動走 diff，未追蹤檔整檔都算新增
  const addedLines = new Map();
  for (const f of parseDiff(git('diff', '-U0', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', '--diff-filter=AMR', '-M', base, '--'))) addedLines.set(f.path, f.added);
  const untracked = new Set(git('ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean));
  const tracked = git('ls-files', '-z').split('\0').filter(Boolean);

  const all = [], added = [];
  for (const p of new Set([...tracked, ...untracked])) {
    if (isTestPath(p) || !defsFor(p)) continue;
    const content = readMaybe(join(root, p));
    if (content == null || content.includes('\0') || excludeReason(p, content, { ignore: o.ignore }) != null) continue;
    const isUntracked = untracked.has(p), addedSet = addedLines.get(p);
    for (const d of extractDefs(p, content)) {
      const def = { file: p, ...d };
      all.push(def);
      if (isUntracked || (addedSet && addedSet.has(d.line))) added.push(def);
    }
  }
  const result = match(added, all);
  if (o.json) return { code: 0, out: JSON.stringify({ base, new_functions: result }, null, 2) };
  return { code: 0, out: format(base, result) };
}

/** 給人讀的輸出：第一行是結論，之後每個新函式一段。 */
function format(base, result) {
  if (!result.length) return `新增函式：0 個（${base} 之後沒有新定義的函式）`;
  const hit = result.filter((r) => r.candidates.length).length;
  const L = [`新增函式：${result.length} 個，其中 ${hit} 個有名稱相近的既有函式（${base} 之後）。`,
    '每個都要確認專案裡沒有同用途的現成函式：名稱相近的列在下面；名稱不像的同用途函式要用用途關鍵字自己搜。', ''];
  for (const r of result) {
    L.push(`- ${r.file}:${r.line} ${r.name}${r.common ? '（名稱太短或太常見，不找候選）' : ''}`);
    for (const c of r.candidates) L.push(`    ${c.kind}：${c.file}:${c.line} ${c.name}${c.also_new ? '（也是這次新增）' : ''}`);
  }
  return L.join('\n');
}

const USAGE = `node new-functions.mjs [<base>] [--ignore <前綴>]… [--json]
  <base> 省略 = HEAD 到工作區（含未追蹤檔）；review 時給 branch 起點，例 origin/main
  exit 0 = 跑完；2 = 沒跑成`;

if (process.argv[1] && /new-functions\.mjs$/.test(process.argv[1].replace(/\\/g, '/'))) {
  const r = run(process.argv.slice(2));
  console.log(r.out);
  process.exit(r.code);
}
