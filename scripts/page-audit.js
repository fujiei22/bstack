/**
 * page-audit.js：注入頁面的量測腳本（純瀏覽器 JS、無依賴）。
 *
 * 用法（frontend-e2e-runner）：
 *   1. 可選：browser_evaluate `() => { window.__PAGE_AUDIT__ = { allow: [...], maxPerCheck: 10 } }`
 *   2. Read 本檔全文，整段當 browser_evaluate 的 function 參數（本檔就是一個 async 箭頭函式）。
 *   3. 同一頁換視口不必重注入：browser_resize 後 browser_evaluate `() => window.__pageAudit()`。
 * 回傳 { version, url, viewport, checks[], summary, results[], waived[], skipped[], config_errors[] }；checks 是這次實際跑的檢查項 id；
 * results 每筆 { id, level: FAIL|WARN, target, measured, threshold, fix_hint }；每項最多 maxPerCheck 筆，
 * img-size 固定只列前 5 筆（LIST_CAP），總數一律看 summary.by_check。
 * 跑完頁面停在頂端、已捲到底過一次、字型與圖片已等完——要拍全頁截圖就在這之後拍。
 * 量測期間 html / body 的 scroll-behavior 暫時強制成 auto（頁面設了 smooth 時 scrollTo 會變成動畫、量的時候還沒捲到），跑完還原；
 * 內部捲動容器（app shell 的內容區、橫捲表格）捲過去量完也捲回原位。
 * 改本檔後跑 `node scripts/page-audit-selftest.mjs`（要本機有 Playwright）：fixture 各頁 × 兩視口原文注入核對 expected.json。
 * 已知限制（看到了，不在腳本裡硬修）：
 *   - 點擊區取樣點被固定 / 黏性元素蓋住、或門檻方框超出視窗（元件貼著視窗左右緣）時算沒打到，偽元素擴大的點擊區會照報。
 *   - 焦點框對比只在左上角外緣取一點；圓形按鈕配負的 outline-offset 時，這一點可能落在圓外、量到的是外面的底色。
 *   - 停用元件只在 contrast-text 不量；停用欄位的邊界（contrast-nontext）照量。
 *   - 內部捲動容器只捲 overflow auto / scroll 的；overflow hidden 的（輪播、收合區）裡被藏起來的字照樣列進 skipped「被容器裁掉」。
 *     重要欄位要橫捲才看得到（表格在平板寬度被擠出去）不算缺陷、不報，要看截圖判斷。
 *   - 沒有 class 可分的同層兄弟（清單的 li、沒 class 的 section）選擇器照帶 nth-of-type，前面多一個時基準比對會算成新 FAIL（見 page-audit-baseline.mjs）。
 *
 * 參考來源（自己寫，沒有複製任何程式碼；授權見 THIRD_PARTY_NOTICES.md）：
 *   tt-a1i/archify @3dccf81（browser-check：橫向溢出、焦點巡覽、錨點、字級）、
 *   Nutlope/hallmark @04977e1（sloplint-render：多寬度溢出、字級）、
 *   nextlevelbuilder/ui-ux-pro-max-skill @b37ebc7a（design-audit.mjs：圖片、按鈕名稱、h1、viewport / lang、autoScroll）、
 *   cathrynlavery/diagram-design @8a6398c（重疊幾何、對比契約、document.fonts.check）、
 *   Leonxlnx/taste-skill @952435f（點擊目標門檻與間距）。
 */
async () => {
  // 第 2 版：選擇器只在同層有同 tag.class 的兄弟時才帶 nth-of-type；內部捲動容器、停用元件、偽元素點擊區、外層焦點框的判法改了
  const VERSION = 2;
  // 檢查項 id 是對外介面：frontend-test / frontend-e2e-runner 文件、fixture 的 expected 清單都用這組字面（契約 P25 守）
  const CHECK_IDS = ['overflow-x', 'text-clipped', 'text-overlap', 'contrast-text', 'contrast-nontext', 'target-size',
    'focus-visible', 'focus-unreachable', 'font-size', 'font-loaded', 'hidden-content', 'motion-reduce',
    'img-broken', 'img-alt', 'img-size', 'name-missing', 'h1-count', 'meta-viewport', 'html-lang',
    'anchor-broken', 'id-duplicate'];
  // 明細固定只列前幾筆的檢查（不論 maxPerCheck 設多大）：量大、全是同一類事實，全列會淹掉其他發現；總數仍在 summary.by_check
  const LIST_CAP = { 'img-size': 5 };

  /** 量測期間改過的樣式，跑完依相反順序還原。 */
  const undo = [];
  /**
   * 暫時把 el 的 scroll-behavior 強制成 auto（!important 蓋過樣式表）：頁面設了 smooth 時，scrollTo / scrollTop 會變成動畫，
   * 下一個畫格量的時候頁面還沒捲到（實測一頁 23–55 段文字沒量到、跑完也停在半路）。還原函式收進 undo。
   */
  const instant = (el) => {
    const st = el.style, had = el.hasAttribute('style'), v = st.getPropertyValue('scroll-behavior'), p = st.getPropertyPriority('scroll-behavior');
    st.setProperty('scroll-behavior', 'auto', 'important');
    undo.push(() => { if (v) st.setProperty('scroll-behavior', v, p); else st.removeProperty('scroll-behavior'); if (!had && !el.getAttribute('style')) el.removeAttribute('style'); });
  };

  /** 主流程；掛到 window 讓換視口後可以直接再呼叫。 */
  const audit = async (userCfg) => {
    const cfg = Object.assign({
      maxPerCheck: 10,          // 每項最多回幾筆明細（summary 仍是全數）
      prepare: true,            // 捲到底觸發延遲載入、等字型與圖片
      only: null,               // 只跑這些 id
      skip: [],                 // 不跑這些 id
      allow: [],                // [{ check: id | '*', selector, reason（≥12 字） }]：豁免，命中的移到 waived
      builtin: { scrollContainers: true, srOnly: true, sticky: true, ellipsis: true, decorative: true },
      minFontPx: 12, targetFailPx: 24, targetWarnPx: 44,
      touch: undefined,         // 是否以觸控標準（44px）量點擊目標；不給就看 pointer: coarse 或視口 ≤ 820px
    }, userCfg || {});
    cfg.builtin = Object.assign({ scrollContainers: true, srOnly: true, sticky: true, ellipsis: true, decorative: true }, (userCfg || {}).builtin || {});
    const on = (id) => (!cfg.only || cfg.only.includes(id)) && !cfg.skip.includes(id);
    const raw = [];
    const skipped = [];
    const configErrors = [];
    const docEl = document.documentElement;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const cs = (el) => getComputedStyle(el);
    /** 記一筆結果；el 可以是元素或現成的 selector 字串（文件層級的檢查用 'html'、'head'）。 */
    const add = (id, level, el, measured, threshold, fix_hint) =>
      raw.push({ id, level, el, target: typeof el === 'string' ? el : sel(el), measured, threshold, fix_hint });

    /**
     * 產生可讀的 CSS selector：唯一 id 優先，否則往上加 tag.class，直到整頁唯一（最多 10 層）。
     * nth-of-type 只在同層有別的兄弟也對得到同一個 tag.class 時才加：舊站全是 <div>，頁首下插一條 div 就讓後面每一層的序號 +1，
     * 基準比對會把舊問題算成新 FAIL。沒有 class 可分的（清單的 li、表格的 td）照樣要序號。
     */
    function sel(el) {
      if (!el || el.nodeType !== 1) return String(el);
      const parts = [];
      let e = el;
      while (e && e.nodeType === 1 && e !== docEl && parts.length < 10) {
        if (parts.length >= 3) { try { if (document.querySelectorAll(parts.join(' > ')).length === 1) break; } catch { /* 不合法就繼續加層 */ } }
        if (e.id && document.querySelectorAll('#' + CSS.escape(e.id)).length === 1) { parts.unshift('#' + CSS.escape(e.id)); break; }
        let p = e.tagName.toLowerCase();
        const cls = [...e.classList].slice(0, 2);
        if (cls.length) p += '.' + cls.map((c) => CSS.escape(c)).join('.');
        const parent = e.parentElement;
        if (parent) {
          const same = [...parent.children].filter((c) => c.tagName === e.tagName);
          if (same.length > 1 && same.filter((c) => { try { return c.matches(p); } catch { return true; } }).length > 1) p += `:nth-of-type(${same.indexOf(e) + 1})`;
        }
        parts.unshift(p);
        e = parent;
      }
      return parts.join(' > ');
    }

    // ── 顏色：任何 CSS 顏色字串（含 oklch / color()）畫到 1×1 canvas 讀回 sRGB，避免自己解析各種語法 ──
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const colorCache = new Map();
    /**
     * CSS 顏色字串 → [r, g, b, a]（r/g/b 0–255、a 0–1，未預乘）。
     * 計算後樣式多半是 rgb() / rgba()，直接解析保留精度；其他語法才畫到 canvas 讀回。
     * getImageData 回的已經是「未預乘」值，不能再除以 alpha（否則半透明色會被算成亮一倍）。
     */
    function rgba(str) {
      if (!str || str === 'transparent') return [0, 0, 0, 0];
      if (colorCache.has(str)) return colorCache.get(str);
      let v;
      const m = str.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/);
      if (m) v = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : (m[5] ? +m[4] / 100 : +m[4])];
      else {
        ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = str; ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        v = d[3] === 0 ? [0, 0, 0, 0] : [d[0], d[1], d[2], d[3] / 255];
      }
      colorCache.set(str, v);
      return v;
    }
    /** 把半透明的 top 疊在 bottom 上（source-over），回傳疊完的顏色。 */
    const over = (top, bottom) => { const a = top[3] + bottom[3] * (1 - top[3]); return a === 0 ? [0, 0, 0, 0] : [0, 1, 2].map((i) => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / a).concat(a); };
    /** WCAG 相對亮度（sRGB 線性化後加權）。 */
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    /** WCAG 對比值 (L1 + 0.05) / (L2 + 0.05)，兩色順序不拘。 */
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    /** [r, g, b, a] → #rrggbb，只給報告顯示用。 */
    const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

    // ── 可見性與白名單判斷 ──
    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'OPTGROUP', 'TITLE', 'HEAD', 'META', 'LINK']);
    /** 看得到：有面積，且自己與祖先都不是 display:none / visibility:hidden / opacity:0。 */
    function shown(el) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      if (el.checkVisibility) return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      const s = cs(el); return s.visibility === 'visible' && s.display !== 'none' && Number(s.opacity) > 0;
    }
    /**
     * 在無障礙樹裡：自己與祖先都沒有 display:none / visibility:hidden。
     * 不看尺寸與 opacity——sr-only 標題、opacity 0 的自訂勾選框仍會被螢幕閱讀器讀到。
     * 用 checkVisibility（也會排除 content-visibility:hidden，例 hidden="until-found"）；
     * 只有 display:contents 例外：它沒有框，checkVisibility 會回 false，但元素仍在無障礙樹裡，改用最近有框的祖先判斷。
     */
    function rendered(el) {
      if (cs(el).visibility !== 'visible') return false;
      let box = el;
      while (box && box !== docEl && cs(box).display === 'contents') box = box.parentElement;
      if (!box || box === docEl) return true;
      // 祖先只看有沒有框、有沒有被 content-visibility 收起；visibility 不看——子元素可用 visibility:visible 蓋掉祖先的 hidden，自己的已在上面檢查
      if (box.checkVisibility) return box.checkVisibility({ contentVisibilityAuto: false });
      for (let e = box; e && e !== docEl; e = e.parentElement) if (cs(e).display === 'none') return false;
      return true;
    }
    /** sr-only：刻意只給螢幕閱讀器的文字（1px 方塊、clip、clip-path inset 50%）。 */
    function srOnly(el) {
      if (!cfg.builtin.srOnly) return false;
      for (let e = el, i = 0; e && e !== document.body && i < 4; e = e.parentElement, i++) {
        const s = cs(e), r = e.getBoundingClientRect();
        if (s.position === 'absolute' && (r.width <= 1 || r.height <= 1)) return true;
        if (/rect\(0(px)?,? ?0(px)?,? ?0(px)?,? ?0(px)?\)/.test(s.clip) || /inset\(50%\)/.test(s.clipPath)) return true;
      }
      return false;
    }
    /** 真的畫在畫面上（opacity 0 / visibility hidden 的元素仍會被 elementsFromPoint 打到，要排除）。 */
    const painted = (el) => !el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    /** 被 aria-hidden / inert / 未開啟的 dialog、details 收起來：使用者碰不到，不量。 */
    const inertish = (el) => !!el.closest('[aria-hidden="true"], [inert], dialog:not([open]), details:not([open]) > :not(summary)');
    /** 自己或祖先是 fixed / sticky：位置隨捲動改變，和一般流元素比位置沒有意義。 */
    function stickyish(el) {
      if (!cfg.builtin.sticky) return false;
      for (let e = el; e && e !== docEl; e = e.parentElement) { const p = cs(e).position; if (p === 'fixed' || p === 'sticky') return true; }
      return false;
    }

    /** body 內所有會渲染的元素（排除 script / style 等與 svg 內部）。 */
    const allEls = () => [...document.body.querySelectorAll('*')].filter((el) => !SKIP_TAGS.has(el.tagName) && !el.closest('svg *, template'));
    /** 有自己文字節點的元素，連同那些文字節點。 */
    function textEls() {
      const out = [];
      for (const el of allEls()) {
        const nodes = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
        if (nodes.length) out.push({ el, nodes });
      }
      return out;
    }
    /** 文字實際墨水框（Range 的 client rects），比元素框準：區塊元素常比字寬很多。 */
    function textRects(nodes) {
      const rects = [];
      for (const n of nodes) { const rg = document.createRange(); rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.width > 0.5 && r.height > 0.5) rects.push(r); }
      return rects;
    }
    /** 多個矩形的外接框；空陣列回 null。 */
    const union = (rs) => rs.reduce((u, r) => (u ? { left: Math.min(u.left, r.left), top: Math.min(u.top, r.top), right: Math.max(u.right, r.right), bottom: Math.max(u.bottom, r.bottom) } : { left: r.left, top: r.top, right: r.right, bottom: r.bottom }), null);

    // ── 內部捲動容器：只捲視窗量不到 app shell 的內容區（頁面高度 = 視窗、清單自己捲）與橫捲表格被捲走的部分 ──
    /** 使用者捲得到的容器：overflow auto / scroll、內容真的超出、本身有大小。hidden / clip 不算（輪播、收合是刻意藏起來）。 */
    const userScroller = (e) => {
      if (e.clientWidth < 1 || e.clientHeight < 1) return false;
      const s = cs(e);
      return (/^(auto|scroll)$/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) || (/^(auto|scroll)$/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1);
    };
    /** 有沒有落在使用者捲得到的容器裡。 */
    const inScroller = (el) => { for (let e = el.parentElement; e && e !== docEl; e = e.parentElement) if (userScroller(e)) return true; return false; };
    const scrolled = new Map();   // 捲過的容器 → 原本的 [scrollLeft, scrollTop]
    /**
     * 把 rectOf() 那塊捲到看得見：由內往外把每個使用者捲得到的祖先容器捲到它置中，最後捲視窗。
     * 容器原位置記在 scrolled，restoreScroll 還原；捲動前先強制瞬間到位（容器自己也可能設 smooth）。
     */
    function bringIntoView(el, rectOf) {
      for (let e = el.parentElement; e && e !== docEl; e = e.parentElement) {
        if (!userScroller(e)) continue;
        if (!scrolled.has(e)) { scrolled.set(e, [e.scrollLeft, e.scrollTop]); instant(e); }
        const r = rectOf(), b = e.getBoundingClientRect();
        e.scrollLeft += r.left + Math.min(r.width, e.clientWidth) / 2 - (b.left + e.clientLeft + e.clientWidth / 2);
        e.scrollTop += r.top + Math.min(r.height, e.clientHeight) / 2 - (b.top + e.clientTop + e.clientHeight / 2);
      }
      const r = rectOf();
      scrollTo(scrollX, scrollY + r.top + r.height / 2 - innerHeight / 2);
    }
    /** 捲過的容器捲回原位、視窗回頂端。 */
    function restoreScroll() {
      for (const [e, [l, t]] of scrolled) { e.scrollLeft = l; e.scrollTop = t; }
      scrolled.clear();
      scrollTo(0, 0);
    }

    /** 準備：捲到底觸發延遲載入與進場動畫、等字型、等圖片（最多 3 秒），再回頂端。 */
    async function prepare() {
      const step = Math.max(200, Math.floor(innerHeight * 0.8));
      for (let y = 0, i = 0; y < docEl.scrollHeight && i < 80; y += step, i++) { scrollTo(0, y); await sleep(60); }
      scrollTo(0, docEl.scrollHeight); await sleep(200);
      await document.fonts.ready;
      const imgs = [...document.images].filter((im) => !im.complete);
      await Promise.race([Promise.all(imgs.map((im) => (im.decode ? im.decode().catch(() => {}) : null))), sleep(3000)]);
      scrollTo(0, 0); await frame();
    }
    if (cfg.prepare) await prepare();

    // ── 文件層級：viewport / lang / h1 / id / 錨點 ──
    if (on('meta-viewport')) {
      const m = document.querySelector('meta[name="viewport"]');
      if (!m) add('meta-viewport', 'FAIL', 'head', '沒有 <meta name="viewport">', '要有 width=device-width', '加 <meta name="viewport" content="width=device-width, initial-scale=1">；沒有它手機會用 980px 寬縮小顯示');
      else if (/maximum-scale\s*=\s*1(\.0)?\b|user-scalable\s*=\s*(no|0)/i.test(m.content)) add('meta-viewport', 'WARN', 'meta[name="viewport"]', m.content, '不得禁止縮放', '拿掉 maximum-scale=1 / user-scalable=no（WCAG 1.4.4）');
    }
    if (on('html-lang') && !(docEl.getAttribute('lang') || '').trim()) add('html-lang', 'FAIL', 'html', '沒有 lang', '<html lang="…">', '加 lang（例 zh-Hant-TW）；螢幕閱讀器靠它選發音、瀏覽器靠它選字型');
    if (on('h1-count')) {
      const h1 = [...document.querySelectorAll('h1, [role="heading"][aria-level="1"]')].filter((h) => !inertish(h) && rendered(h));
      if (h1.length !== 1) add('h1-count', 'WARN', h1[1] || 'body', `${h1.length} 個 h1`, '恰 1 個', h1.length ? '只留一個 h1，其餘降為 h2' : '頁面主標題用 h1');
    }
    const idCount = new Map();
    for (const el of document.querySelectorAll('[id]')) if (el.id) idCount.set(el.id, (idCount.get(el.id) || 0) + 1);
    if (on('id-duplicate')) {
      const refd = new Set();
      for (const el of document.querySelectorAll('label[for], [aria-labelledby], [aria-describedby], [aria-controls], a[href^="#"]')) {
        for (const a of ['for', 'aria-labelledby', 'aria-describedby', 'aria-controls']) (el.getAttribute(a) || '').split(/\s+/).forEach((v) => v && refd.add(v));
        const h = el.getAttribute('href');
        if (h && h.startsWith('#')) { let t; try { t = decodeURIComponent(h.slice(1)); } catch { t = h.slice(1); } refd.add(t); }   // `#100%` 這種不合法編碼不能讓整支停掉
      }
      for (const [id, n] of idCount) if (n > 1) add('id-duplicate', refd.has(id) ? 'FAIL' : 'WARN', `#${CSS.escape(id)}`, `id 出現 ${n} 次${refd.has(id) ? '，且被 label / aria / 錨點引用' : ''}`, 'id 唯一', '改成唯一 id；被引用的重複 id 會讓標籤或錨點指錯元素');
    }
    if (on('anchor-broken')) {
      for (const a of document.querySelectorAll('a[href^="#"]')) {
        const h = a.getAttribute('href');
        if (h === '#' || /^#[!/]/.test(h)) continue;      // 空錨點與 hash 路由不算
        let t; try { t = decodeURIComponent(h.slice(1)); } catch { t = h.slice(1); }
        if (t.toLowerCase() === 'top') continue;           // HTML 規範：#top 捲到頂
        if (!document.getElementById(t) && !document.getElementsByName(t).length) add('anchor-broken', 'FAIL', a, `指向 ${h}，頁面沒有這個 id`, '錨點目標存在', '補上目標 id，或改連結');
      }
    }

    // ── 圖片 ──
    for (const img of document.images) {
      if (inertish(img)) continue;
      const role = img.getAttribute('role');
      if (on('img-alt') && !img.hasAttribute('alt') && role !== 'presentation' && role !== 'none') add('img-alt', 'FAIL', img, '沒有 alt 屬性', '有 alt（裝飾圖用 alt=""）', '內容圖寫說明文字；裝飾圖寫 alt=""');
      const src = img.currentSrc || img.getAttribute('src');
      if (on('img-broken') && src && img.complete && img.naturalWidth === 0) add('img-broken', 'FAIL', img, `載入失敗：${src.slice(0, 120)}`, 'naturalWidth > 0', '修正路徑或檔案；看 network 面板的 4xx');
      if (on('img-size') && !(img.hasAttribute('width') && img.hasAttribute('height')) && cs(img).aspectRatio === 'auto') add('img-size', 'WARN', img, '沒有 width / height 屬性、也沒有 CSS aspect-ratio', '保留版面空間', '加 width / height 屬性（或 aspect-ratio），避免載入時版面跳動');
    }

    // ── 可存取名稱（近似 accname：aria-labelledby → aria-label → label → 內容 / alt → title → placeholder）──
    /** 由內容算名稱：文字、子元素的 aria-label、img alt、svg title；跳過 aria-hidden 與 display:none 的子元素。 */
    function contentName(el) {
      let s = '';
      for (const n of el.childNodes) {
        if (n.nodeType === 3) s += n.textContent;
        else if (n.nodeType === 1) {
          if (n.getAttribute('aria-hidden') === 'true') continue;
          if (n.hasAttribute('aria-label')) s += ' ' + n.getAttribute('aria-label');
          else if (n.tagName === 'IMG') s += ' ' + (n.getAttribute('alt') || '');
          else if (n.tagName.toLowerCase() === 'svg') s += ' ' + ((n.querySelector('title') || {}).textContent || '');
          else if (cs(n).display !== 'none') s += ' ' + contentName(n);
        }
      }
      return s.replace(/\s+/g, ' ').trim();
    }
    /** 近似可存取名稱；空字串表示螢幕閱讀器念不出這個控制項是什麼。 */
    function accName(el) {
      const lb = el.getAttribute('aria-labelledby');
      if (lb) { const t = lb.split(/\s+/).map((id) => (document.getElementById(id) || {}).textContent || '').join(' ').trim(); if (t) return t; }
      const al = (el.getAttribute('aria-label') || '').trim(); if (al) return al;
      if (el.labels && el.labels.length) { const t = [...el.labels].map((l) => contentName(l)).join(' ').trim(); if (t) return t; }
      if (el.tagName === 'INPUT') {
        const ty = (el.type || '').toLowerCase();
        if (ty === 'submit' || ty === 'reset') return el.value || ty;
        if (ty === 'button') return (el.value || '').trim();
        if (ty === 'image') return (el.alt || '').trim();
      }
      if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) { const t = contentName(el); if (t) return t; }
      return (el.getAttribute('title') || el.getAttribute('placeholder') || '').trim();
    }
    const CONTROL_SEL = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="tab"], [role="menuitem"], [role="switch"]';
    if (on('name-missing')) {
      for (const el of document.querySelectorAll(CONTROL_SEL)) {
        if (inertish(el) || !rendered(el) || el.closest('template')) continue;   // 祖先藏起來（只在手機顯示的標頭）也不算
        if (!accName(el)) add('name-missing', 'FAIL', el, `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''} 沒有可存取名稱`, '有名稱', '圖示按鈕加 aria-label；欄位用 <label for> 或 aria-label；連結要有文字');
      }
    }

    // ── 橫向溢出：頁面捲得動 → 列出沒被祖先裁掉、伸出視窗的最外層元素 ──
    if (on('overflow-x')) {
      const W = docEl.clientWidth;
      const pageOver = docEl.scrollWidth > W + 1;
      /** 有祖先會裁切或自己捲動（或是 fixed）：伸出去的部分不會撐寬頁面。 */
      const contained = (el) => {
        for (let e = el.parentElement; e && e !== document.body && e !== docEl; e = e.parentElement) {
          const s = cs(e);
          if (s.position === 'fixed') return true;
          if (s.overflowX !== 'visible' && (cfg.builtin.scrollContainers || s.overflowX === 'hidden' || s.overflowX === 'clip')) return true;
        }
        return false;
      };
      const cands = allEls().filter((el) => {
        if (cs(el).position === 'fixed') return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.right > W + 1 || r.left < -1) && !contained(el);
      });
      const outer = cands.filter((el) => !cands.includes(el.parentElement));
      // overflow 傳到視窗：html 不是 visible 就看 html，否則看 body（CSS 的 overflow 傳遞規則）；藏起來時使用者捲不到，算「藏溢出」
      const htmlOx = cs(docEl).overflowX;
      const bodyHides = /hidden|clip/.test(htmlOx) || (htmlOx === 'visible' && /hidden|clip/.test(cs(document.body).overflowX));
      if (pageOver && !bodyHides) {
        if (!outer.length) add('overflow-x', 'FAIL', 'html', `scrollWidth ${docEl.scrollWidth} > 視窗 ${W}`, `≤ ${W}px`, '找不到單一肇事元素：檢查 100vw、負 margin、絕對定位');
        for (const el of outer) { const r = el.getBoundingClientRect(); add('overflow-x', 'FAIL', el, `伸出視窗：left ${Math.round(r.left)}、right ${Math.round(r.right)}、寬 ${Math.round(r.width)}（視窗 ${W}、頁面 scrollWidth ${docEl.scrollWidth}）`, `元素在 0–${W}px 內`, '改結構：max-width:100%、允許換行、或讓該元件自己捲（overflow-x:auto）；不要在 body 加 overflow:hidden 蓋掉'); }
      } else if (bodyHides && (outer.length || pageOver)) {
        if (!outer.length) add('overflow-x', 'WARN', 'html', `scrollWidth ${docEl.scrollWidth} > 視窗 ${W}，被 html / body 的 overflow 藏起來`, `≤ ${W}px`, '藏溢出不算修好：找出撐寬的元素（常見是 width:100vw）改掉');
        for (const el of outer) { const r = el.getBoundingClientRect(); add('overflow-x', 'WARN', el, `伸出視窗 ${Math.round(Math.max(r.right - W, -r.left))}px，被 html / body 的 overflow 藏起來`, `元素在 0–${W}px 內`, '藏溢出不算修好：伸出去的內容使用者看不到；改元素本身的寬度'); }
      }
    }

    // ── 文字逐項：字級、被裁、隱藏 ──
    const texts = textEls().filter(({ el }) => !inertish(el));
    const shownTexts = texts.filter(({ el }) => shown(el) && !srOnly(el));
    if (on('font-size')) {
      for (const { el } of shownTexts) {
        const px = parseFloat(cs(el).fontSize);
        if (px < cfg.minFontPx) add('font-size', 'WARN', el, `${px}px`, `≥ ${cfg.minFontPx}px`, '正文至少 14px、行動端 16px；輔助文字也不低於 12px');
      }
    }
    if (on('text-clipped')) {
      for (const { el, nodes } of shownTexts) {
        const u = union(textRects(nodes)); if (!u) continue;
        for (let e = el; e && e !== document.body; e = e.parentElement) {
          const s = cs(e);
          const clipX = /hidden|clip/.test(s.overflowX), clipY = /hidden|clip/.test(s.overflowY);
          if (!clipX && !clipY) continue;
          if (cfg.builtin.ellipsis && (s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none'))) break;
          const b = e.getBoundingClientRect();
          const bl = b.left + e.clientLeft, bt = b.top + e.clientTop, br = bl + e.clientWidth, bb = bt + e.clientHeight;
          const visW = Math.min(u.right, br) - Math.max(u.left, bl), visH = Math.min(u.bottom, bb) - Math.max(u.top, bt);
          if (visW <= 0 || visH <= 0) break;   // 整段在框外：輪播的下一張、收合的段落，屬刻意隱藏，不算被裁
          const cutX = clipX ? Math.max(0, bl - u.left) + Math.max(0, u.right - br) : 0;
          const cutY = clipY ? Math.max(0, bt - u.top) + Math.max(0, u.bottom - bb) : 0;
          if (cutX > 1 || cutY > 1) { add('text-clipped', 'WARN', el, `文字被 ${e === el ? '自己' : sel(e)} 的 overflow 裁掉 ${Math.round(Math.max(cutX, cutY))}px`, '文字完整可見，或用 text-overflow / line-clamp 明示截斷', '讓容器長高或換行；刻意截斷就加 text-overflow:ellipsis 並提供看全文的方式'); break; }
          break;
        }
      }
    }
    if (on('hidden-content')) {
      for (const { el } of texts) {
        if (srOnly(el)) continue;
        const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
        if (!el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        // 收合選單常是絕對 / 固定定位又藏著；只算「佔著版面卻看不見」的一般流內容（進場動畫卡住的典型樣子）
        let floating = false;
        for (let e = el; e && e !== document.body; e = e.parentElement) { const p = cs(e).position; if (p === 'absolute' || p === 'fixed') { floating = true; break; } }
        if (floating) continue;
        if (el.textContent.trim().length < 2) continue;
        // 「多選一」：藏起來的那層有同類兄弟正在顯示（輪播的其他張、分頁籤的其他頁）→ 刻意的，不算卡住
        let hider = null;
        // 一路看到 body 與 html：body{opacity:0} 等 JS 淡入、JS 沒跑就整頁空白，這正是要抓的
        for (let e = el; e; e = e.parentElement) { const s = cs(e); if (Number(s.opacity) === 0 || s.visibility !== 'visible') hider = e; }
        if (!hider) {
          // 只有確認是 content-visibility:hidden（hidden="until-found"）收起來的才放過：刻意收起，不是動畫卡住
          let collapsed = false;
          for (let e = el.parentElement; e; e = e.parentElement) if (cs(e).contentVisibility === 'hidden') { collapsed = true; break; }
          if (collapsed) continue;
        }
        if (hider && hider.parentElement && [...hider.parentElement.children].some((sib) => sib !== hider && sib.tagName === hider.tagName &&
          (sib.classList[0] || '') === (hider.classList[0] || '') && painted(sib))) continue;
        add('hidden-content', 'WARN', el, '捲過整頁、等完載入後仍是 opacity:0 / visibility:hidden，但佔著版面', '載入後內容可見', '進場動畫要有終點；JS 沒跑或減少動態時直接顯示完成狀態');
      }
    }

    // ── 逐段捲動量：對比（用實際疊在字底下的元素算）與重疊 ──
    /**
     * 算某一點實際的底色：stack 是 elementsFromPoint 的結果（由上到下），從 startIdx 那層往下疊底色，遇到不透明就停。
     * 回傳 { bg, complex }；complex 不為 null 表示底下有背景圖 / 漸層 / 替換元素，bg 只是它上面那幾層。
     */
    function bgUnder(stack, startIdx) {
      const layers = []; let complex = null;
      for (let i = startIdx; i < stack.length; i++) {
        if (!painted(stack[i])) continue;
        // 字底下是 <img> / <video> / <canvas> 這類替換元素：跟背景圖一樣，像素看不到，不能拿底色算
        if (/^(IMG|VIDEO|CANVAS|IFRAME|OBJECT|EMBED|PICTURE)$/i.test(stack[i].tagName) || stack[i].tagName.toLowerCase() === 'svg') { complex = { el: stack[i], image: 'replaced' }; break; }
        const s = cs(stack[i]);
        const c = rgba(s.backgroundColor);
        if (s.backgroundImage && s.backgroundImage !== 'none') { complex = { el: stack[i], image: s.backgroundImage, base: c }; break; }
        if (c[3] > 0) { layers.push(c); if (c[3] >= 0.999) break; }
      }
      let bg = [255, 255, 255, 1];
      for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
      return { bg, complex };
    }
    /** 從 background-image 字串抓出漸層各色標的顏色。 */
    const gradStops = (img) => (img.match(/(rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)|#[0-9a-f]{3,8}\b/gi) || []).map(rgba);
    /** 自己與所有祖先 opacity 相乘：半透明容器裡的字實際被畫得多淡。 */
    function opacityChain(el) { let o = 1; for (let e = el; e && e !== docEl; e = e.parentElement) o *= Number(cs(e).opacity); return o; }
    /** WCAG 大字：≥ 24px，或 ≥ 18.66px 且粗體；門檻降為 3:1。 */
    const isLarge = (s) => { const px = parseFloat(s.fontSize), w = Number(s.fontWeight) || 400; return px >= 24 || (px >= 18.66 && w >= 700); };
    /** 這個元素會在畫面上畫出東西（底色、背景圖、圖片類、或自己的文字）：透明的包裝層蓋在字上不算遮住。 */
    const paints = (el) => {
      const s = cs(el);
      return rgba(s.backgroundColor)[3] > 0.1 || s.backgroundImage !== 'none' || /^(IMG|SVG|VIDEO|CANVAS|IFRAME)$/i.test(el.tagName) ||
        [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    };
    /**
     * ::before / ::after 有畫東西（底色、背景圖、或 content 有字）。整列可點的寫法用透明的 ::after { inset: 0 } 撐滿卡片，
     * elementsFromPoint 會把偽元素算在按鈕身上——量測點不在按鈕自己的框裡時，命中的是偽元素，要看偽元素畫不畫東西。
     */
    const pseudoPaints = (el) => ['::before', '::after'].some((p) => {
      const s = getComputedStyle(el, p);
      if (s.content === 'none' || s.content === 'normal') return false;
      return rgba(s.backgroundColor)[3] > 0.1 || s.backgroundImage !== 'none' || s.content.replace(/^"(.*)"$/, '$1').trim().length > 0;
    });
    /** 點 (x, y) 在元素自己的框裡。 */
    const inBox = (el, x, y) => { const b = el.getBoundingClientRect(); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; };
    const needScan = on('contrast-text') || on('text-overlap') || on('contrast-nontext');
    if (needScan) {
      const pendingText = new Set(shownTexts);
      const controls = on('contrast-nontext') ? new Set([...document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), select, textarea')].filter((el) => shown(el) && !inertish(el))) : new Set();
      const unmeasuredBg = [];
      let noHit = 0, clipText = 0;   // 量測點打不到文字本身（pointer-events:none、被別的層完全蓋住）／量測點在裁切容器外
      const ctrlNoHit = [], ctrlClip = [], ctrlOffX = [];   // 欄位版：打不到／被容器裁掉／橫向在視窗外
      /** 量測點落在某個會裁切的祖先框外：元素被容器裁掉（輪播的其他張、收合區、橫捲區塊的視窗外部分），不是打不到。 */
      const clippedAt = (el, x, y) => {
        for (let e = el.parentElement; e && e !== docEl; e = e.parentElement) {
          const st = cs(e); if (st.overflowX === 'visible' && st.overflowY === 'visible') continue;
          const b = e.getBoundingClientRect(); if (x < b.left || x > b.right || y < b.top || y > b.bottom) return true;
        }
        return false;
      };
      /**
       * 在目前的捲動位置量一段文字（對比與重疊）。回傳 'out'（不在視窗內、或被固定 / 黏性元素擋住，換個位置再量）、
       * 'clip'（量測點落在會裁切的容器框外）、'nohit'（量測點打不到字本身）、'done'（量完，結果已記下）。
       */
      const measureText = (item) => {
        const { el, nodes } = item;
        const rects = textRects(nodes); if (!rects.length) return 'done';
        const r = rects[0];
        const x = Math.min(Math.max(r.left + Math.min(r.width / 2, 8), 0), innerWidth - 1), yy = r.top + r.height / 2;
        if (yy < 0 || yy >= innerHeight || r.left > innerWidth || r.right < 0) return 'out';
        const stack = document.elementsFromPoint(x, yy);
        if (!stack.length) return 'out';   // 落在視窗最下緣的小數像素：瀏覽器當成視窗外，換個位置再量
        const idx = stack.findIndex((e) => e === el || el.contains(e));
        const top = stack[0];
        const coveredBySticky = top && idx > 0 && stickyish(top) && !stickyish(el);
        if (coveredBySticky) return 'out';   // 被固定標頭擋住：換下一個捲動位置再量
        if (idx < 0) return clippedAt(el, x, yy) ? 'clip' : 'nohit';
        if (on('text-overlap') && idx > 0) {
          // 量測點不在遮擋元素自己的框裡 → 打到的是它的 ::before / ::after，偽元素沒畫東西（透明的整列點擊層）就不算蓋住
          const cover = stack.slice(0, idx).find((e) => !el.contains(e) && !e.contains(el) && painted(e) && (inBox(e, x, yy) ? paints(e) : pseudoPaints(e)) && !(cfg.builtin.decorative && e.closest('[aria-hidden="true"], [role="presentation"]')) && !stickyish(e));
          if (cover) {
            const u = union(rects), b = cover.getBoundingClientRect();
            const w = Math.round(Math.min(u.right, b.right) - Math.max(u.left, b.left)), h = Math.round(Math.min(u.bottom, b.bottom) - Math.max(u.top, b.top));
            add('text-overlap', 'WARN', el, inBox(cover, x, yy) ? `被 ${sel(cover)} 蓋住約 ${w}×${h}px` : `被 ${sel(cover)} 的 ::before / ::after 蓋住`, '文字不被其他元素覆蓋', '先改結構（讓兩者在版面流裡排開），不要靠 z-index 或位移硬推');
          }
        }
        // WCAG 1.4.3 例外：停用元件（disabled、aria-disabled="true"）上的字不要求對比
        if (on('contrast-text') && !el.closest(':disabled, [aria-disabled="true"]')) {
          const s = cs(el);
          const fg0 = rgba(s.color); const fg = [fg0[0], fg0[1], fg0[2], fg0[3] * opacityChain(el)];
          const { bg, complex } = bgUnder(stack, idx);
          const need = isLarge(s) ? 3 : 4.5;
          if (complex) {
            const stops = /gradient/.test(complex.image) ? gradStops(complex.image) : [];
            // 漸層有半透明段（常見的「圖上壓一層漸層」）：底下是什麼看不到，跟背景圖一樣交給目視
            if (!stops.length || stops.some((st) => st[3] < 0.999) || /url\(/.test(complex.image)) { unmeasuredBg.push(sel(el)); return 'done'; }
            const worst = Math.min(...stops.map((st) => ratio(over(fg, over(st, bg)), over(st, bg))));
            if (worst < need) add('contrast-text', 'WARN', el, `漸層背景最差處 ${worst.toFixed(2)}:1（字 ${hex(fg)}）`, `≥ ${need}:1`, '加深字色或在字底下加實色底；漸層量測是估算');
            return 'done';
          }
          const r2 = ratio(over(fg, bg), bg);
          if (r2 < need) add('contrast-text', 'FAIL', el, `${r2.toFixed(2)}:1（字 ${hex(over(fg, bg))} / 底 ${hex(bg)}，${parseFloat(s.fontSize)}px）`, `≥ ${need}:1${need === 3 ? '（大字）' : ''}`, '調字色或底色到門檻以上；半透明字已疊底色計算');
        }
        return 'done';
      };
      const retry = [];   // 被使用者捲得到的內部容器裁掉 / 捲走的文字：視窗捲完後把容器捲過去再量
      const step = Math.max(200, Math.floor(innerHeight * 0.8));
      for (let y = 0, i = 0; i < 80 && (pendingText.size || controls.size); y += step, i++) {
        scrollTo(0, y); await frame();
        for (const item of [...pendingText]) {
          const st = measureText(item);
          if (st === 'out') continue;
          pendingText.delete(item);
          if (st === 'clip') { if (inScroller(item.el)) retry.push(item); else clipText++; }
          else if (st === 'nohit') noHit++;
        }
        for (const el of [...controls]) {
          const b = el.getBoundingClientRect(); const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
          if (cy < 0 || cy >= innerHeight) continue;
          controls.delete(el);
          if (b.right <= 0 || b.left >= innerWidth) { ctrlOffX.push(el); continue; }   // 橫向在視窗外：垂直捲動永遠量不到
          // 被固定 / 黏性元素蓋住不必重試：elementsFromPoint 會回傳該點所有元素，被蓋住的欄位仍在 stack 裡、照常量
          const px = Math.max(0, Math.min(cx, innerWidth - 1));
          const stack = document.elementsFromPoint(px, cy);
          const idx = stack.indexOf(el); if (idx < 0) { (clippedAt(el, px, cy) ? ctrlClip : ctrlNoHit).push(el); continue; }
          // 欄位的邊界可能畫在自己身上，也可能畫在緊包著它的外框（label / wrapper）上：往上看兩層、只看高度不超過欄位 2.5 倍的外框
          let best = 0, desc = '', shadow = false;
          for (let e = el, k = 0; e && k < 3; e = e.parentElement, k++) {
            if (e !== el && e.getBoundingClientRect().height > b.height * 2.5 + 24) break;
            const i2 = stack.indexOf(e); if (i2 < 0) continue;
            const behind = bgUnder(stack, i2 + 1).bg;
            const s = cs(e);
            if (s.boxShadow && s.boxShadow !== 'none') shadow = true;
            const own = over(rgba(s.backgroundColor), behind);
            const sides = ['Top', 'Bottom', 'Left', 'Right'].filter((d) => parseFloat(s[`border${d}Width`]) >= 1 && s[`border${d}Style`] !== 'none');
            const r = Math.max(ratio(own, behind), ...sides.map((d) => ratio(over(rgba(s[`border${d}Color`]), behind), behind)));
            if (r > best) { best = r; desc = `${e === el ? '欄位本身' : sel(e)}：框 ${sides.length ? hex(over(rgba(s[`border${sides[0]}Color`]), behind)) : '無'} / 底 ${hex(own)} / 外面 ${hex(behind)}`; }
          }
          if (best < 3 && !shadow) add('contrast-nontext', 'WARN', el, `欄位邊界對比 ${best.toFixed(2)}:1（${desc}）`, '≥ 3:1', '加深邊框，或讓欄位底色與外面差到 3:1');
        }
      }
      // 視窗捲完仍不在視窗內、又在內部捲動容器裡的（app shell 內容區的下半部、橫捲表格的右側）：把容器捲到那段字再量
      for (const item of [...pendingText]) if (inScroller(item.el)) { pendingText.delete(item); retry.push(item); }
      const waiting = new Set(retry);
      for (const item of retry) {
        if (!waiting.has(item)) continue;   // 替前面幾段捲動時已經順便量到
        bringIntoView(item.el, () => textRects(item.nodes)[0] || item.el.getBoundingClientRect());
        await frame();
        for (const it of [...waiting]) {
          const st = measureText(it);
          if (st === 'done') { waiting.delete(it); continue; }
          if (it !== item) continue;   // 別段在這個位置看不到不算數，等輪到它自己
          waiting.delete(it);
          if (st === 'out') pendingText.add(it); else if (st === 'clip') clipText++; else noHit++;
        }
      }
      restoreScroll(); await frame();
      if (unmeasuredBg.length) skipped.push({ id: 'contrast-text', reason: `${unmeasuredBg.length} 處文字疊在圖片背景上，腳本量不到，要目視（例 ${unmeasuredBg.slice(0, 3).join('、')}）` });
      // 沒量到的文字照實列出：橫向在視窗外（輪播的其他張）、量測點打不到字、頁面太長超過 80 段捲動
      const left = [...pendingText];
      if (left.length || noHit || clipText) {
        const ids = ['contrast-text', 'text-overlap'].filter(on);
        const why = [left.length && `${left.length} 段文字一直不在視窗內（橫向在畫面外、一直被固定 / 黏性元素擋住、內部捲動容器捲過去仍看不到、或頁面超過 80 段捲動），例 ${left.slice(0, 3).map((t) => sel(t.el)).join('、')}`,
          clipText && `${clipText} 段文字被容器裁掉（輪播的其他張、收合區這類 overflow hidden 的容器）`,
          noHit && `${noHit} 段文字的量測點打不到字本身（pointer-events:none 或被別的層完全蓋住）`].filter(Boolean).join('；');
        for (const id of ids) skipped.push({ id, reason: `${why}；這些沒量到對比與重疊` });
      }
      // 沒量到的欄位同樣照實列出，不能當成邊界對比及格
      const ctrlLeft = [...controls];
      if (on('contrast-nontext') && (ctrlLeft.length || ctrlNoHit.length || ctrlClip.length || ctrlOffX.length)) {
        skipped.push({ id: 'contrast-nontext', reason: [ctrlLeft.length && `${ctrlLeft.length} 個欄位一直不在視窗內（頁面超過 80 段捲動，或在內部捲動容器裡），例 ${ctrlLeft.slice(0, 3).map(sel).join('、')}`,
          ctrlOffX.length && `${ctrlOffX.length} 個欄位橫向在視窗外，例 ${ctrlOffX.slice(0, 3).map(sel).join('、')}`,
          ctrlClip.length && `${ctrlClip.length} 個欄位被容器裁掉（輪播的其他張、收合區），例 ${ctrlClip.slice(0, 3).map(sel).join('、')}`,
          ctrlNoHit.length && `${ctrlNoHit.length} 個欄位的中心點打不到欄位本身（pointer-events:none 或被別的層蓋住），例 ${ctrlNoHit.slice(0, 3).map(sel).join('、')}`].filter(Boolean).join('；') + '；這些沒量到邊界對比' });
      }
    }

    // ── 點擊目標 ──
    if (on('target-size')) {
      // 44px 是觸控底線：只在觸控指標或窄視口（≤ 820px，手機 / 平板直式）報；桌面只擋 < 24 且擠在一起的
      const touch = cfg.touch !== undefined ? !!cfg.touch : (matchMedia('(pointer: coarse)').matches || innerWidth <= 820);
      /**
       * 被收合的祖先（max-height 0 + overflow hidden 的下拉選單）整個裁掉、看不到也點不到。
       * 使用者捲得到的容器（內容區、橫捲表格）不算：捲過去就點得到，照樣要量。
       */
      const clippedAway = (el) => {
        const r = el.getBoundingClientRect();
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
          const s = cs(e); if ((s.overflowX === 'visible' && s.overflowY === 'visible') || userScroller(e)) continue;
          const b = e.getBoundingClientRect();
          if (Math.min(r.right, b.right) - Math.max(r.left, b.left) <= 0 || Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) <= 0) return true;
        }
        return false;
      };
      /**
       * 只為了讓鍵盤能捲動而加 tabindex 的捲動區（寬表格外框、role="region"）不是點擊目標。
       * 保守：原生控制項、有互動 role、有 onclick、可編輯、或內容沒有溢出要捲的，都照樣量。
       */
      const scrollOnly = (el) => {
        if (el.matches(CONTROL_SEL) || el.hasAttribute('onclick') || el.isContentEditable) return false;
        const role = (el.getAttribute('role') || '').trim().toLowerCase();
        if (role && !/^(region|group|none|presentation|document)$/.test(role)) return false;
        const s = cs(el);
        return (/^(auto|scroll)$/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) || (/^(auto|scroll)$/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1);
      };
      const targets = [...document.querySelectorAll(CONTROL_SEL + ', [tabindex]:not([tabindex="-1"]), [onclick]')].filter((el) => shown(el) && !inertish(el) && !srOnly(el) && !clippedAway(el) && !scrollOnly(el));
      /** 點擊區：欄位被 <label> 包著時，點 label 任何地方都會作用到欄位，以兩者中較大的框為準。 */
      const hitBox = (el) => { const lb = el.labels && [...el.labels].find((l) => l.contains(el)); const a = el.getBoundingClientRect(); if (!lb) return a; const b = lb.getBoundingClientRect(); return b.width * b.height > a.width * a.height ? b : a; };
      const boxes = targets.map((el) => [el, hitBox(el)]);
      /**
       * 實際點得到的範圍有沒有 size × size：把元件捲到看得見，在以它為中心、邊長 size 的方框四角與四邊中點用 elementFromPoint 取樣，
       * 全部打到它（或它裡面的元素）才算。偽元素擴大的點擊區（::after { inset: -12px }、整列可點的 inset: 0）getBoundingClientRect 量不到，
       * 但點擊事件算在元件身上。被固定 / 黏性元素蓋住、或方框超出視窗的取樣點算沒打到（寧可照報）。
       */
      const reaches = (el, size) => {
        bringIntoView(el, () => el.getBoundingClientRect());
        const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, h = size / 2 - 0.25;   // 取樣點貼著門檻方框的邊：差 1px 的元件（43.1px）不能因為取樣點落在自己框裡而過關
        return [[-h, -h], [0, -h], [h, -h], [-h, 0], [h, 0], [-h, h], [0, h], [h, h]].every(([dx, dy]) => {
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
          const t = document.elementFromPoint(x, y);
          return !!t && (t === el || el.contains(t));
        });
      };
      for (const [el, r] of boxes) {
        const s = cs(el);
        // WCAG 2.5.8 例外：句子裡的行內連結；尺寸由瀏覽器決定的原生勾選框（有 label 可點）
        if (el.tagName === 'A' && s.display === 'inline' && [...el.parentElement.childNodes].some((n) => n !== el && n.nodeType === 3 && n.textContent.trim())) continue;
        if (/^(checkbox|radio)$/.test(el.type) && s.appearance !== 'none' && el.labels && el.labels.length) continue;
        if (el.closest('a, button') !== el && el.closest('a, button')) continue;   // 包在連結 / 按鈕內的子元素以外層為準
        const w = r.width, h = r.height; let m = Math.min(w, h);
        if (m >= cfg.targetWarnPx || (!touch && m >= cfg.targetFailPx)) continue;
        // 框不夠大，但偽元素把點擊區擴大到門檻（interaction-floor 推薦的寫法）：以實際點得到的範圍為準
        if (reaches(el, touch ? cfg.targetWarnPx : cfg.targetFailPx)) continue;
        const grown = m < cfg.targetFailPx && reaches(el, cfg.targetFailPx);
        if (grown) m = cfg.targetFailPx;
        // 無條件捨去到小數一位：43.6px 不會顯示成 44 而看起來像已達標
        const fl = (v) => Math.floor(v * 10) / 10;
        const dims = `${fl(w)}×${fl(h)}px${grown ? '（偽元素擴大後點擊區 ≥ ' + cfg.targetFailPx + 'px）' : ''}`;
        if (m < cfg.targetFailPx) {
          const cx = r.left + w / 2, cy = r.top + h / 2, hf = cfg.targetFailPx / 2;
          // 固定 / 黏性元素（cookie 列、浮動按鈕）的位置隨捲動變，與一般流元素比距離沒有意義
          const fixedEl = stickyish(el);
          // WCAG 間距例外：以 24px 為直徑的圈不碰到別的目標；對方也偏小時，碰到對方的圈也不行（這裡用正方形近似圓，略嚴）
          /** 對方的「佔用區」：對方也小於 24px 時是以它中心為圓心的 24px 圈，否則就是它的框。 */
          const zone = (ob) => (Math.min(ob.width, ob.height) < cfg.targetFailPx
            ? { left: ob.left + ob.width / 2 - hf, right: ob.left + ob.width / 2 + hf, top: ob.top + ob.height / 2 - hf, bottom: ob.top + ob.height / 2 + hf } : ob);
          const crowd = boxes.find(([o, ob]) => { if (o === el || o.contains(el) || el.contains(o) || stickyish(o) !== fixedEl) return false;
            const z = zone(ob); return z.left < cx + hf && z.right > cx - hf && z.top < cy + hf && z.bottom > cy - hf; });
          if (crowd) add('target-size', 'FAIL', el, `${dims}，${cfg.targetFailPx}px 範圍內緊鄰 ${sel(crowd[0])}`, `≥ ${cfg.targetFailPx}×${cfg.targetFailPx}px（WCAG 2.5.8）`, '用 padding 或偽元素把點擊區擴大到 24px 以上（觸控 44px）');
          else if (touch) add('target-size', 'WARN', el, `${dims}（周圍有 ${cfg.targetFailPx}px 空間，符合 WCAG 間距例外）`, `觸控 ≥ ${cfg.targetWarnPx}px`, '觸控畫面擴大到 44px');
        } else add('target-size', 'WARN', el, dims, `觸控 ≥ ${cfg.targetWarnPx}×${cfg.targetWarnPx}px`, '觸控為主的畫面用 padding 擴大到 44px');
      }
      restoreScroll();
    }

    // ── 焦點：逐一 focus()，比對樣式有沒有變；走不到的自訂控制項 ──
    if (on('focus-visible')) {
      const KEYS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'borderTopColor', 'borderBottomColor', 'borderBottomWidth', 'backgroundColor', 'color', 'textDecorationLine'];
      /** 拍下焦點相關樣式，focus 前後比對用。 */
      const snap = (el) => { const s = cs(el); const o = {}; for (const k of KEYS) o[k] = s[k]; return o; };
      const focusables = [...document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]')]
        .filter((el) => el.tabIndex >= 0 && !el.disabled && shown(el) && !inertish(el));
      const prev = document.activeElement;
      let noFv = 0, ringOff = 0;
      for (const el of focusables) {
        // 焦點樣式也可能畫在外層（整列、整張卡片：tr:has(.btn:focus-visible)）：往上看 3 層祖先
        const anc = []; for (let e = el.parentElement; e && e !== docEl && anc.length < 3; e = e.parentElement) anc.push(e);
        const b = snap(el), ba = anc.map(snap);
        el.focus({ preventScroll: true, focusVisible: true });
        if (document.activeElement !== el) continue;
        if (!el.matches(':focus-visible')) { noFv++; el.blur(); continue; }
        el.getAnimations({ subtree: true }).forEach((a) => { try { a.finish(); } catch { /* 無限動畫不能 finish */ } });
        const a = snap(el), aa = anc.map(snap);
        const changed = KEYS.filter((k) => a[k] !== b[k]);
        const ancChanged = anc.some((e, i) => KEYS.some((k) => aa[i][k] !== ba[i][k]));
        const outlineOn = a.outlineStyle !== 'none' && parseFloat(a.outlineWidth) > 0 && rgba(a.outlineColor)[3] > 0;
        const meaningful = changed.filter((k) => !/^outline/.test(k) || outlineOn);
        // 焦點框對比：還在焦點狀態時量（只在 :focus 時才移進畫面的跳過連結，失焦後就量不到位置）。
        // 取樣點在焦點框外緣再往外 1px：邊界往外 outline-offset ＋ 線寬 ＋ 1；offset 是負的、框畫在元件裡面時，取樣點就在元件裡
        let ringCr = null;
        if (outlineOn && changed.some((k) => /^outline/.test(k))) {
          const d = (parseFloat(cs(el).outlineOffset) || 0) + parseFloat(a.outlineWidth) + 1;
          let r = el.getBoundingClientRect();
          if (r.top < 0 || r.top >= innerHeight) { bringIntoView(el, () => el.getBoundingClientRect()); r = el.getBoundingClientRect(); }
          if (r.top < 0 || r.top >= innerHeight) ringOff++;
          else {
            const stack = document.elementsFromPoint(Math.min(Math.max(0, r.left - d), innerWidth - 1), Math.min(Math.max(0, r.top - d), innerHeight - 1));
            if (stack.length) { const behind = bgUnder(stack, 0).bg; ringCr = ratio(over(rgba(a.outlineColor), behind), behind); }
          }
        }
        el.blur();
        if (!meaningful.length && !ancChanged) { add('focus-visible', 'FAIL', el, '取得焦點前後樣式沒有可見差異', '焦點要看得見', '加 :focus-visible 樣式（outline 或 box-shadow），對比 ≥3:1；拿掉 outline 必須給替代'); continue; }
        if (ringCr !== null && ringCr < 3) add('focus-visible', 'WARN', el, `焦點框對比 ${ringCr.toFixed(2)}:1`, '≥ 3:1', '焦點框換成與背景差到 3:1 的顏色');
      }
      restoreScroll();
      if (prev && prev.focus) prev.focus({ preventScroll: true });
      if (ringOff) skipped.push({ id: 'focus-visible', reason: `${ringOff} 個元素捲過去仍不在視窗內，焦點框對比沒量` });
      if (noFv) skipped.push({ id: 'focus-visible', reason: `${noFv} 個元素用 focus() 沒有觸發 :focus-visible（先前有滑鼠操作時瀏覽器會這樣），這些沒量；要確認就用 browser_press_key Tab 逐一看` });
    }
    if (on('focus-unreachable')) {
      const NATIVE = /^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/;
      for (const el of document.querySelectorAll('[onclick], [role="button"], [role="link"], [role="checkbox"], [role="tab"], [role="menuitem"], [role="switch"], [role="radio"]')) {
        if (!shown(el) || inertish(el)) continue;
        const nativeOk = NATIVE.test(el.tagName) && !(el.tagName === 'A' && !el.hasAttribute('href'));
        if (nativeOk || el.tabIndex >= 0) continue;
        if (el.closest('a[href], button') && el.closest('a[href], button') !== el) continue;
        if (el.querySelector('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')) continue;
        add('focus-unreachable', 'FAIL', el, `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : '[onclick]'} 鍵盤走不到`, 'Tab 能到達', '改用 <button> / <a href>；非用不可就加 tabindex="0" 與 Enter / Space 處理');
      }
    }

    // ── 字型：宣告了卻沒載到、或沒宣告也沒裝（實際用後備字型）──
    if (on('font-loaded')) {
      const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|fangsong|-apple-system|blinkmacsystemfont|inherit|initial)$/i;
      const used = new Map();
      for (const { el, nodes } of shownTexts) {
        const s = cs(el); const fam = s.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
        if (!fam || GENERIC.test(fam)) continue;
        if (!used.has(fam)) used.set(fam, { el, s, sample: nodes.map((n) => n.textContent.trim()).join(' ').slice(0, 30) });
      }
      const faces = [...document.fonts];
      /** 用 canvas 量一串測試字的寬度；指定字型沒裝時會和後備字型等寬。 */
      const measure = (f) => { ctx.font = f; return ctx.measureText('mmmmmmwwwwwlli 字型測試 0123').width; };
      for (const [fam, { el, s, sample }] of used) {
        const declared = faces.filter((f) => f.family.replace(/^["']|["']$/g, '').toLowerCase() === fam.toLowerCase());   // CSS 字型名稱比對不分大小寫
        const spec = `${s.fontStyle} ${s.fontWeight} 16px "${fam}"`;
        if (declared.length) {
          if (!document.fonts.check(spec, sample)) add('font-loaded', 'WARN', el, `「${fam}」有 @font-face 但沒載入（狀態：${[...new Set(declared.map((f) => f.status))].join('/')}）`, 'document.fonts.check 為 true', '檢查字型檔路徑與 network 4xx；用後備字型拍到的截圖不能拿來比較');
        } else {
          const installed = ['monospace', 'serif'].some((fb) => measure(`16px "${fam}", ${fb}`) !== measure(`16px ${fb}`));
          if (!installed) add('font-loaded', 'WARN', el, `「${fam}」沒有 @font-face，本機也沒裝，實際顯示的是後備字型`, '指定的字型實際可用', '補 @font-face，或把它從 font-family 第一順位拿掉');
        }
      }
    }

    // ── 動態：無限動畫在減少動態時有沒有退路 ──
    if (on('motion-reduce')) {
      const reduceNow = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const anims = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations === Infinity && a.effect.target);
      const reduceSel = [], noPrefSel = []; let blocked = 0;
      /** 走遍樣式表規則，把 reduce / no-preference 媒體查詢裡有 animation / transition 的 selector 收起來。 */
      const walk = (rules, ctxMedia) => {
        for (const r of rules) {
          if (r.cssRules && r.conditionText !== undefined) {
            const c = r.conditionText || '';
            walk(r.cssRules, /prefers-reduced-motion\s*:\s*reduce/.test(c) ? 'reduce' : /prefers-reduced-motion\s*:\s*no-preference/.test(c) ? 'nopref' : ctxMedia);
          } else if (r.selectorText && ctxMedia && /animation|transition/.test(r.style.cssText)) (ctxMedia === 'reduce' ? reduceSel : noPrefSel).push(r.selectorText);
          else if (r.cssRules) walk(r.cssRules, ctxMedia);
        }
      };
      for (const sh of document.styleSheets) { try { walk(sh.cssRules, null); } catch { blocked++; } }
      /** 元素（含 ::before / ::after 所屬元素）符合清單中任一 selector。 */
      const matchAny = (el, list) => list.some((sx) => { try { return el.matches(sx) || el.matches(sx.replace(/::?(before|after)\b/g, '')); } catch { return false; } });
      const seen = new Set();
      for (const a of anims) {
        const el = a.effect.target; if (seen.has(el)) continue; seen.add(el);
        const name = a.animationName || '（JS 動畫）';
        if (reduceNow) add('motion-reduce', 'FAIL', el, `減少動態開啟時仍在無限播放：${name}`, '減少動態時停止或不播', '在 @media (prefers-reduced-motion: reduce) 停掉，或改包在 no-preference 裡');
        else if (!matchAny(el, reduceSel) && !matchAny(el, noPrefSel)) add('motion-reduce', 'WARN', el, `無限動畫 ${name} 沒有任何 prefers-reduced-motion 規則涵蓋`, '減少動態時有退路', '加 @media (prefers-reduced-motion: reduce) 停掉它；超過 5 秒的循環也要能暫停');
      }
      if (blocked) skipped.push({ id: 'motion-reduce', reason: `${blocked} 個跨網域樣式表讀不到規則，其中的減少動態退路沒算進去` });
      skipped.push({ id: 'motion-reduce', reason: 'requestAnimationFrame / 影片這類 JS 驅動的動畫量不到；減少動態的實際切換仍要手動驗' });
    }

    // ── 豁免與截斷 ──
    const waived = [];
    const used = new Set();
    for (const [i, a] of (cfg.allow || []).entries()) {
      if (!a || !a.selector || !a.check) { configErrors.push(`allow[${i}] 缺 check 或 selector`); continue; }
      if (!a.reason || [...a.reason.trim()].length < 12) configErrors.push(`allow[${i}]（${a.selector}）reason 不足 12 字，說明為什麼不適用`);
    }
    const kept = raw.filter((r) => {
      const hit = (cfg.allow || []).find((a, i) => a && a.selector && (a.check === '*' || a.check === r.id) && a.reason && [...a.reason.trim()].length >= 12 &&
        (() => { try { return r.el && r.el.nodeType === 1 ? !!r.el.closest(a.selector) : r.target === a.selector; } catch { configErrors.push(`allow[${i}] selector 不合法：${a.selector}`); return false; } })() && (used.add(i), true));
      if (hit) { waived.push({ id: r.id, target: r.target, reason: hit.reason }); return false; }
      return true;
    });
    const byCheck = {};
    for (const r of kept) { byCheck[r.id] = byCheck[r.id] || { FAIL: 0, WARN: 0 }; byCheck[r.id][r.level]++; }
    const perCheck = {};
    const results = kept.sort((a, b) => (a.level === b.level ? 0 : a.level === 'FAIL' ? -1 : 1))
      .filter((r) => (perCheck[r.id] = (perCheck[r.id] || 0) + 1) <= Math.min(cfg.maxPerCheck, LIST_CAP[r.id] || Infinity))
      .map(({ id, level, target, measured, threshold, fix_hint }) => ({ id, level, target, measured, threshold, fix_hint }));
    // 同一個 id 可能從不同原因各記一筆（例：圖片背景＋視窗外的文字）：合成一筆，runner 才不會把一項算成兩項
    const skippedById = new Map();
    for (const k of skipped) skippedById.set(k.id, skippedById.has(k.id) ? `${skippedById.get(k.id)}；${k.reason}` : k.reason);
    const skippedMerged = [...skippedById].map(([id, reason]) => ({ id, reason }));
    return {
      version: VERSION, url: location.href, viewport: { width: innerWidth, height: innerHeight },
      checks: CHECK_IDS.filter(on),
      summary: { fail: kept.filter((r) => r.level === 'FAIL').length, warn: kept.filter((r) => r.level === 'WARN').length, waivers_used: used.size, by_check: byCheck, truncated: kept.length > results.length },
      results, waived, skipped: skippedMerged, config_errors: configErrors,
    };
  };
  window.__pageAudit = async (c) => {
    instant(document.documentElement); instant(document.body);
    try { return await audit(c || window.__PAGE_AUDIT__); } finally { while (undo.length) undo.pop()(); }
  };
  return window.__pageAudit();
}
