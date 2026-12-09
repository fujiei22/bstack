/**
 * page-inventory.js：注入頁面的功能清單擷取腳本（純瀏覽器 JS、無依賴），給改版前後比對用。
 *
 * 用法（frontend-e2e-runner 或主 agent）：Read 本檔全文，整段當 browser_evaluate 的 function 參數；
 * 回傳的 JSON 存成檔，改版前後各一份，用 `node scripts/page-inventory-diff.mjs <before.json> <after.json>` 比對。
 * 會先捲到底觸發延遲載入的內容，結束時回到頂端。捲動期間 html / body 的 scroll-behavior 暫時強制成 auto
 * （頁面設了 smooth 時 scrollTo 會變成動畫，捲不到底、結束時也停在半路），捲完還原。
 *
 * 記錄的東西（只記「能用來辨認功能」的屬性，不記樣式）：
 *   links    每個 a[href] / area[href]：href（同源時去掉網域）＋可見名稱
 *   fields   表單欄位：tag、type、name、id、label
 *   buttons  按鈕：role ＋ 可見名稱
 *   testids  data-testid / data-test / data-cy 的值
 *   headings h1–h6：層級＋文字
 *   landmarks header / nav / main / aside / footer / form / [role] 區塊：role ＋ 名稱
 *   numbers  畫面上看得到、含兩位以上數字的字串（價格、統計、型號）
 * 看不到的（框架的事件處理器、shadow DOM 內部）不記；這是已知限制，改用 id / name / href / data-testid / role＋名稱代替。
 *
 * 參考來源（自己寫，沒有複製任何程式碼；授權見 THIRD_PARTY_NOTICES.md）：
 *   Nutlope/hallmark @04977e1（references/redesign.md、sloplint --before / --kept：記錄連結、欄位、測試掛勾、標題、數字）。
 */
async () => {
  const VERSION = 1;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const docEl = document.documentElement;
  const step = Math.max(200, Math.floor(innerHeight * 0.8));
  /** 暫時把 el 的 scroll-behavior 強制成 auto，回傳還原函式（原本沒有 style 屬性的不留下空的 style=""）。 */
  const instant = (el) => {
    const st = el.style, had = el.hasAttribute('style'), v = st.getPropertyValue('scroll-behavior'), p = st.getPropertyPriority('scroll-behavior');
    st.setProperty('scroll-behavior', 'auto', 'important');
    return () => { if (v) st.setProperty('scroll-behavior', v, p); else st.removeProperty('scroll-behavior'); if (!had && !el.getAttribute('style')) el.removeAttribute('style'); };
  };
  const undo = [instant(docEl), instant(document.body)];
  try {
    for (let y = 0, i = 0; y < docEl.scrollHeight && i < 80; y += step, i++) { scrollTo(0, y); await sleep(60); }
    scrollTo(0, docEl.scrollHeight); await sleep(200);
    await document.fonts.ready;
    scrollTo(0, 0);
  } finally { undo.reverse().forEach((u) => u()); }

  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const cs = (el) => getComputedStyle(el);
  /** 由內容算名稱：文字、子元素的 aria-label、img alt、svg title；跳過 aria-hidden 與 script / style。 */
  function contentName(el) {
    let s = '';
    for (const n of el.childNodes) {
      if (n.nodeType === 3) s += n.textContent;
      else if (n.nodeType === 1) {
        if (n.getAttribute('aria-hidden') === 'true') continue;
        if (n.hasAttribute('aria-label')) s += ' ' + n.getAttribute('aria-label');
        else if (n.tagName === 'IMG') s += ' ' + (n.getAttribute('alt') || '');
        else if (n.tagName.toLowerCase() === 'svg') s += ' ' + ((n.querySelector('title') || {}).textContent || '');
        else if (!/^(SCRIPT|STYLE|TEMPLATE)$/.test(n.tagName)) s += ' ' + contentName(n);
      }
    }
    return norm(s);
  }
  /** 近似可存取名稱：aria-labelledby → aria-label → label → 內容（含 img alt、svg title）→ title → placeholder。 */
  function name(el) {
    const lb = el.getAttribute('aria-labelledby');
    if (lb) { const t = norm(lb.split(/\s+/).map((id) => (document.getElementById(id) || {}).textContent || '').join(' ')); if (t) return t; }
    const al = norm(el.getAttribute('aria-label')); if (al) return al;
    if (el.labels && el.labels.length) { const t = norm([...el.labels].map(contentName).join(' ')); if (t) return t; }
    if (el.tagName === 'INPUT' && /^(submit|reset|button)$/i.test(el.type)) return norm(el.value) || el.type;
    if (el.tagName === 'INPUT' && el.type === 'image') return norm(el.alt);
    if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) { const t = contentName(el); if (t) return t; }
    return norm(el.getAttribute('title') || el.getAttribute('placeholder'));
  }
  /** 看得到：有面積，且自己與祖先都不是 display:none / visibility:hidden / opacity:0。 */
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true })); };
  /** href 正規化：同源去掉網域（換網域部署也比得起來），其他保留完整網址。 */
  const href = (el) => {
    const raw = el.getAttribute('href');
    if (/^\s*(javascript:|#\s*$)/i.test(raw)) return raw.trim();
    try { const u = new URL(el.href, location.href); return u.origin === location.origin ? u.pathname + u.search + u.hash : u.href; } catch { return raw; }
  };

  const links = [...document.querySelectorAll('a[href], area[href]')].map((a) => ({ href: href(a), name: name(a), visible: visible(a) }));
  const fields = [...document.querySelectorAll('input, select, textarea')].filter((f) => !/^(submit|reset|button|image)$/i.test(f.type))
    .map((f) => ({ tag: f.tagName.toLowerCase(), type: (f.type || '').toLowerCase(), name: f.getAttribute('name') || '', id: f.id || '', label: f.type === 'hidden' ? '' : name(f), visible: visible(f) }));
  const buttons = [...document.querySelectorAll('button, input[type="submit"], input[type="reset"], input[type="button"], input[type="image"], [role="button"], summary')]
    .map((b) => ({ role: b.getAttribute('role') || (b.tagName === 'SUMMARY' ? 'summary' : 'button'), name: name(b), visible: visible(b) }));
  const testids = [...document.querySelectorAll('[data-testid], [data-test], [data-cy]')].map((e) => e.getAttribute('data-testid') || e.getAttribute('data-test') || e.getAttribute('data-cy'));
  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')]
    .map((h) => ({ level: Number(h.getAttribute('aria-level')) || Number(h.tagName[1]) || 2, text: contentName(h) }));
  const LANDMARK = { HEADER: 'banner', NAV: 'navigation', MAIN: 'main', ASIDE: 'complementary', FOOTER: 'contentinfo', FORM: 'form' };
  const landmarks = [...document.querySelectorAll('header, nav, main, aside, footer, form, [role="banner"], [role="navigation"], [role="main"], [role="complementary"], [role="contentinfo"], [role="search"], [role="region"], [role="dialog"]')]
    .map((e) => ({ role: e.getAttribute('role') || LANDMARK[e.tagName], name: norm(e.getAttribute('aria-label')) || (e.tagName === 'FORM' ? norm(e.getAttribute('action') || e.id || e.getAttribute('name')) : '') }));
  const numbers = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const p = n.parentElement;
    if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName) || !visible(p) || cs(p).visibility !== 'visible') continue;
    for (const m of n.textContent.matchAll(/\d[\d,.:/%-]*\d%?/g)) if (/\d.*\d/.test(m[0])) numbers.push(m[0]);
  }
  return {
    version: VERSION, url: location.href, title: document.title, viewport: { width: innerWidth, height: innerHeight },
    captured_at: new Date().toISOString(),
    counts: { links: links.length, fields: fields.length, buttons: buttons.length, testids: testids.length, headings: headings.length, landmarks: landmarks.length, numbers: numbers.length },
    links, fields, buttons, testids, headings, landmarks, numbers,
  };
}
