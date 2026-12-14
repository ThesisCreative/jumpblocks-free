/**
 * The approved prototype's layout engine, verbatim: Main.dc.html lines 633–905 of
 * https://claude.ai/artifact/W4Cswy5SLPwNuioAs7Qog2 (version 1795370299-000a, 2026-11-22).
 *
 * The reference `rules.js` is tested against (ADR-129 §4). Do not edit: re-copy it when the
 * prototype changes, and let the oracle test say what moved.
 */
/* eslint-disable */
const DEV = { desktop: { w: 1280, h: 720, label: 'Desktop' }, tablet: { w: 820, h: 980, label: 'Tablet' }, phone: { w: 390, h: 800, label: 'Phone' } };
const DEVS = ['desktop', 'tablet', 'phone'];
const PAGES = ['Home', 'Services', 'Industries', 'About', 'Insights', 'Contact', 'Careers', 'Form ADV', 'Client login', 'Privacy policy'];
const KIDS = { 'Services': true, 'Industries': true, 'Link one': true };
const MENUS = { 'Main menu': ['Services', 'Industries', 'About', 'Insights', 'Contact'], 'Footer menu': ['Careers', 'Form ADV', 'Privacy policy'] };
const PLACE = ['Link one', 'Link two', 'Link three', 'Link four'];
const PAL = {
  site: { page: '#ffffff', hero: '#ebe5d9', heroBar: '#d8cfbe', head: '#f7f5f0', line: '#e4ddcf', top: '#14233c', topBar: 'rgba(247,245,240,.45)', bar: '#c9c1b2', logo: '#a39a88', btn: '#14233c', btnBar: 'rgba(247,245,240,.62)', accent: '#b08d57', panel: '#ffffff', head2: '#b08d57', dark: '#14233c', darkBar: 'rgba(247,245,240,.42)', dim: 'rgba(20,35,60,.4)', text: '#14233c', topText: '#f7f5f0' },
  grey: { page: '#ffffff', hero: '#e2e3e4', heroBar: '#cfd0d2', head: '#ffffff', line: '#dcdcde', top: '#50575e', topBar: 'rgba(255,255,255,.42)', bar: '#c3c4c7', logo: '#a7aaad', btn: '#646970', btnBar: 'rgba(255,255,255,.6)', accent: '#8c8f94', panel: '#ffffff', head2: '#8c8f94', dark: '#3c434a', darkBar: 'rgba(255,255,255,.38)', dim: 'rgba(0,0,0,.36)', text: '#1e1e1e', topText: '#ffffff' }
};
const DIA = { safe: { accent: '#2271B1', tint: '#F0F6FC' }, editor: { accent: '#3858E9', tint: '#EEF1FD' } };
const DEFAULTS = {
  topRow: 'none', logoPos: 'left', menuAlign: 'logo', linksSource: 'pages',
  pageOrder: PAGES.slice(), pageChecked: { 'Services': true, 'Industries': true, 'About': true, 'Insights': true, 'Contact': true },
  menuName: 'Main menu', placeholders: false,
  cta: true, ctaLabel: 'Contact us', ctaLink: 'Contact', ctaStyle: 'solid', ctaPhone: 'menu',
  second: false, secondChecked: { 'Careers': true, 'Form ADV': true, 'Client login': true },
  fold: 'room', sticky: 'yes', shrink: true,
  panelType: 'side', panelSide: 'right', panelWidth: 400, panelUnit: 'px', panelPos: 'below', backdrop: 'dim',
  extraContact: true, extraSocial: false,
  mega: {}, cond: { home: 'same', landing: 'same', posts: 'same' }
};
const PRESETS = [
  { id: 'corporate', name: 'Corporate', desc: 'Contact strip, links on the right, a button, and a menu button for extra links.', a: { topRow: 'contact', menuAlign: 'right', ctaLabel: 'Book a consultation', second: true, mega: { 'Services': 'cards' } } },
  { id: 'classic', name: 'Classic', desc: 'Logo on the left, links on the right, one button.', a: { menuAlign: 'right' } },
  { id: 'boutique', name: 'Centered logo', desc: 'Announcement bar and a centered logo, with links on the left and a button on the right.', a: { topRow: 'announce', logoPos: 'center', ctaLabel: 'Book a consultation', fold: 'tablet', panelSide: 'left', panelWidth: 360, extraContact: false, extraSocial: true } },
  { id: 'minimal', name: 'Minimal', desc: 'Just the logo and a menu button. Everything else lives in the menu panel.', a: { cta: false, fold: 'always', panelType: 'full', panelPos: 'covers', backdrop: 'blur', extraSocial: true } },
  { id: 'retail', name: 'Two-row retail', desc: 'Contact and social row on top, links beside the logo, an outline button.', a: { topRow: 'contactSocial', ctaLabel: 'Shop now', ctaStyle: 'outline', ctaPhone: 'top', fold: 'tablet' } },
  { id: 'agency', name: 'Agency', desc: 'Centered links, an outline button, a full-screen menu panel on phones.', a: { menuAlign: 'center', ctaLabel: 'Start a project', ctaStyle: 'outline', ctaPhone: 'top', second: true, fold: 'phone', panelType: 'full', panelPos: 'covers' } },
  { id: 'scratch', name: 'Start from scratch', desc: 'Every answer starts at its default. Change what you like.', a: {} }
];
const LBL = {
  topRow: { none: 'None', contact: 'Contact strip', announce: 'Announcement', contactSocial: 'Contact + social' },
  logoPos: { left: 'Left', center: 'Center' },
  menuAlign: { logo: 'Next to the logo', center: 'Center', right: 'Right' },
  ctaPhone: { hide: 'Hides', top: 'Stays in the top bar', menu: 'Moves into the menu panel, pinned at the bottom' },
  fold: { room: 'When it runs out of room', tablet: 'On tablets and phones', phone: 'On phones only', always: 'Always' },
  sticky: { no: 'No', yes: 'Yes', up: 'Only when scrolling up' },
  mega: { none: 'Plain dropdown', cards: 'Cards with an offer', columns: 'Link columns', featured: 'Featured image' },
  cond: { same: 'Same header', transparent: 'Transparent, over the first section', minimal: 'Minimal: logo and button only' }
};
const COND_TYPES = [['home', 'Home page'], ['landing', 'Landing pages'], ['posts', 'Blog posts']];
const AUTO_MOBILE = 'Preview switched to Phone, because these questions are about phones and tablets.';
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen-Sans, Ubuntu, Cantarell, 'Helvetica Neue', sans-serif";
const SG = "'Space Grotesk', " + FONT;

function clone(x) { return JSON.parse(JSON.stringify(x)); }
function presetAnswers(id) { const p = PRESETS.find(x => x.id === id); return Object.assign(clone(DEFAULTS), clone(p ? p.a : {})); }
function presetName(id) { const p = PRESETS.find(x => x.id === id); return p ? p.name : 'Start from scratch'; }
function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-'); }
function linkW(l, phone) { return Math.round(l.length * (phone ? 8 : 7.2) + 12); }
function mainLinks(a, o) {
  if (a.linksSource === 'pages') return o.noPages ? (a.placeholders ? PLACE.slice() : []) : a.pageOrder.filter(p => a.pageChecked[p]);
  if (a.linksSource === 'menu') return (MENUS[a.menuName] || []).slice();
  return [];
}
function moreLinks(a, o) { if (!a.second || o.noPages) return []; return PAGES.filter(p => a.secondChecked[p]); }
function burger(P, s) { s = s || 44; const l = (s - 22) / 2; return [0, 1, 2].map(i => `position:absolute;left:${l}px;top:${s / 2 - 8 + i * 7}px;width:22px;height:2px;border-radius:1px;background:${P.dark}`); }
function xIcon(P, s) { s = s || 44; const l = (s - 22) / 2; return [45, -45].map(r => `position:absolute;left:${l}px;top:${s / 2 - 1}px;width:22px;height:2px;border-radius:1px;background:${P.dark};transform:rotate(${r}deg)`); }
function colInner(P, w) {
  const s = [`position:absolute;left:0;top:0;width:${Math.round(w * 0.45)}px;height:8px;border-radius:4px;background:${P.head2}`];
  [0.8, 0.6, 0.7, 0.5, 0.65].forEach((f, i) => s.push(`position:absolute;left:0;top:${28 + i * 30}px;width:${Math.round(w * f)}px;height:10px;border-radius:5px;background:${P.bar}`));
  return s;
}

function layout(a, dev, open, o) {
  o = o || {};
  const P = PAL[o.tint] || PAL.site; const WD = !!o.words;
  const D = DEV[dev]; const W = D.w, H = D.h;
  const phone = dev === 'phone', tab = dev === 'tablet';
  const pad = phone ? 16 : (tab ? 28 : 40);
  const variant = o.variant || 'same';
  let links = mainLinks(a, o), more = moreLinks(a, o), topRow = a.topRow;
  if (variant === 'minimal') { links = []; more = []; topRow = 'none'; }
  const trans = variant === 'transparent';
  const showTop = topRow !== 'none' && (!phone || topRow === 'announce');
  const topH = showTop ? (phone ? 30 : 36) : 0;
  const barH = phone ? 60 : (tab ? 68 : 80);
  const headH = topH + barH;
  const logoW = WD ? (phone ? 150 : 196) : (phone ? 104 : 144), logoH = phone ? 24 : 32;
  const ctaOn = !!a.cta;
  const ctaFull = ctaOn ? Math.round(Math.max(4, (a.ctaLabel || '').trim().length) * 7.4 + 44) : 0;
  const ctaInBar = ctaOn && (!phone || a.ctaPhone === 'top');
  const ctaW = phone ? Math.min(ctaFull, 124) : ctaFull, ctaH = phone ? 36 : 40;
  const lws = links.map(l => linkW(l, phone));
  const linksW = lws.reduce((s, x) => s + x, 0) + Math.max(0, links.length - 1) * 28;
  // As the 2 Dec 2026 prototype (docs/handoff): the switch alone draws the menu button.
  const secondBtn = !!a.second && variant !== 'minimal';
  const rightW = (ctaInBar ? ctaW + 24 : 0) + (secondBtn ? 60 : 0);
  const need = a.logoPos === 'left' ? pad * 2 + logoW + 48 + linksW + rightW : pad * 2 + logoW + 96 + 2 * Math.max(linksW, rightW);
  const fits = need <= W;
  const fold = links.length > 0 && (a.fold === 'always' || (a.fold === 'phone' && phone) || (a.fold === 'tablet' && dev !== 'desktop') || (a.fold === 'room' && !fits));
  const hasBtn = fold || secondBtn;
  const overflow = !fold && links.length > 0 && !fits;
  const ctaLoc = !ctaOn ? 'none' : (ctaInBar ? 'bar' : (phone && a.ctaPhone === 'menu' && hasBtn ? 'panel' : 'hidden'));
  const stranded = ctaOn && phone && a.ctaPhone === 'menu' && !hasBtn;
  const panelOpen = !!open && hasBtn;
  const full = a.panelType === 'full' || phone;
  const pW = full ? W : Math.max(200, Math.min(W, a.panelUnit === '%' ? Math.round(W * (Number(a.panelWidth) || 0) / 100) : (Number(a.panelWidth) || 400)));
  const covers = a.panelPos === 'covers';
  const pTop = covers ? 0 : headH; const pH = H - pTop;
  const pX = full ? 0 : (a.panelSide === 'right' ? W - pW : 0);
  const pXc = a.panelType === 'full' ? 0 : (a.panelSide === 'left' ? -pW : W);
  const T = o.noAnim ? 'none' : 'left .45s ease, top .45s ease, width .45s ease, height .45s ease, opacity .3s ease, visibility .3s, box-shadow .3s ease';
  const els = [];
  const add = (k, x, y, w, h, css, ex) => { const e = Object.assign({ k, x: Math.round(x), y: Math.round(y), w: Math.max(0, Math.round(w)), h: Math.max(0, Math.round(h)), css: css || '', vis: true, loc: 'bar', z: 2, inner: [] }, ex || {}); els.push(e); return e; };
  const pg = { z: 0, loc: 'page' };
  add('pg:bg', 0, 0, W, H, `background:${P.page}`, pg);
  const heroY = trans ? 0 : headH + (phone ? 16 : 28);
  const heroX = trans ? 0 : pad, heroW = trans ? W : W - 2 * pad, heroH = (phone ? 280 : (tab ? 360 : 340)) + (trans ? headH : 0);
  add('pg:hero', heroX, heroY, heroW, heroH, `background:${P.hero};border-radius:${trans ? 0 : 6}px`, pg);
  const tx = heroX + (phone ? 20 : 56), ty = heroY + (trans ? headH : 0) + (phone ? 56 : 92);
  add('pg:t1', tx, ty, phone ? 250 : Math.min(560, heroW * 0.55), phone ? 18 : 28, `background:${P.heroBar};border-radius:6px`, pg);
  add('pg:t2', tx, ty + (phone ? 28 : 42), phone ? 180 : Math.min(400, heroW * 0.4), phone ? 18 : 28, `background:${P.heroBar};border-radius:6px`, pg);
  add('pg:t3', tx, ty + (phone ? 70 : 100), phone ? 220 : 340, 10, `background:${P.heroBar};border-radius:5px`, pg);
  add('pg:b', tx, ty + (phone ? 100 : 136), phone ? 130 : 160, phone ? 36 : 44, `border:2px solid ${P.heroBar};border-radius:4px`, pg);
  const by0 = heroY + heroH + (phone ? 28 : 40);
  [0, 1, 2].forEach(i => add('pg:l' + i, pad, by0 + i * 24, (W - 2 * pad) * (i === 2 ? 0.5 : 0.85), 10, `background:${P.hero};border-radius:5px`, pg));

  add('topbg', 0, 0, W, topH, `background:${P.top}`, { z: 1, loc: 'chrome', vis: showTop });
  add('headbg', 0, topH, W, barH, trans ? 'background:transparent' : `background:${P.head};border-bottom:1px solid ${P.line}`, { z: 1, loc: 'chrome' });
  add('backdrop', 0, pTop, W, H - pTop, a.backdrop === 'blur' ? 'background:rgba(255,255,255,.2);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)' : `background:${P.dim}`, { z: 3, loc: 'chrome', vis: panelOpen });
  add('panel', panelOpen ? pX : pXc, pTop, pW, pH, `background:${P.panel};box-shadow:0 0 28px rgba(0,0,0,.18)`, { z: 4, loc: 'chrome', vis: panelOpen });

  const logoX = a.logoPos === 'left' ? pad : (W - logoW) / 2;
  const logoInner = WD ? [
    `position:absolute;left:0;top:0;width:${logoH}px;height:${logoH}px;border-radius:3px;background:${P.dark}`,
    `position:absolute;left:${Math.round(logoH * 0.25)}px;top:${Math.round(logoH * 0.3)}px;width:${Math.round(logoH * 0.5)}px;height:${Math.round(logoH * 0.42)}px;background:${P.accent};clip-path:polygon(50% 0,100% 100%,0 100%)`,
    { s: `position:absolute;left:${logoH + 10}px;top:-3px;font-family:Georgia,'Times New Roman',serif;font-size:${phone ? 17 : 21}px;line-height:1.15;color:${P.text};white-space:nowrap`, t: 'Ostrander Bell' },
    { s: `position:absolute;left:${logoH + 11}px;top:${phone ? 18 : 23}px;font-size:${phone ? 7 : 8}px;line-height:1;font-weight:600;letter-spacing:.22em;color:${P.accent};white-space:nowrap`, t: 'ADVISORY' }
  ] : [`position:absolute;left:0;top:0;width:${logoH}px;height:${logoH}px;border-radius:50%;background:${P.logo}`, `position:absolute;left:${logoH + 8}px;top:${logoH / 2 - 6}px;width:${logoW - logoH - 8}px;height:12px;border-radius:6px;background:${P.logo}`];
  add('logo', logoX, topH + (barH - logoH) / 2, logoW, logoH, '', { inner: logoInner });

  let r = W - pad; let btnX = W - pad - 44;
  if (hasBtn) { if (a.logoPos === 'center' && fold) btnX = pad; else r -= 44 + 16; }
  const btnY = topH + (barH - 44) / 2;
  const ctaX = r - ctaW, ctaY = topH + (barH - ctaH) / 2; if (ctaInBar) r -= ctaW + 24;

  const ipad = phone ? 20 : 28; const px = pX + ipad; const innerW = pW - 2 * ipad;
  let py = pTop + (covers ? 72 : ipad);
  const hMainY = py; if (fold) py += 26;
  const pLinkY = links.map((l, i) => py + i * 40); if (fold) py += links.length * 40 + 14;
  const hMoreY = py; if (more.length) py += 26;
  const pMoreY = more.map((l, i) => py + i * 36); if (more.length) py += more.length * 36 + 14;
  const socY = py;
  const bot = pTop + pH - ipad;
  const ct2Y = bot - 10, ct1Y = ct2Y - 26, hCtY = ct1Y - 26;
  const grpTop = a.extraContact ? hCtY - 24 : bot;
  const ctaPY = grpTop - 44;

  const solid = a.ctaStyle !== 'outline';
  const cp = ctaLoc === 'panel' ? { x: px, y: ctaPY, w: innerW, h: 44 } : { x: ctaX, y: ctaY, w: ctaW, h: ctaH };
  const cbw = Math.max(20, Math.min(cp.w - 28, ctaFull - 40));
  const ctaInner = WD ? [{ s: `position:absolute;left:0;right:0;top:0;bottom:0;display:flex;align-items:center;justify-content:center;font-size:${phone ? 13 : 15}px;font-weight:600;color:${solid ? '#ffffff' : P.btn};white-space:nowrap;overflow:hidden`, t: a.ctaLabel }] : [`position:absolute;left:50%;top:50%;width:${cbw}px;height:8px;margin-left:-${Math.round(cbw / 2)}px;margin-top:-4px;border-radius:4px;background:${solid ? P.btnBar : P.bar}`];
  add('cta', cp.x, cp.y, cp.w, cp.h, solid ? `background:${P.btn};border-radius:4px` : `border:2px solid ${P.btn};border-radius:4px`, { loc: ctaLoc, vis: ctaLoc === 'bar' || (ctaLoc === 'panel' && panelOpen), z: ctaLoc === 'panel' ? 5 : 2, inner: ctaInner });
  add('btn', btnX, btnY, 44, 44, WD ? '' : `border:1.5px solid ${P.bar};border-radius:6px;background:${trans ? 'rgba(255,255,255,.7)' : 'transparent'}`, { vis: hasBtn, inner: (panelOpen && !covers) ? xIcon(P) : burger(P) });
  add('pclose', pX + pW - ipad - 40, pTop + 16, 40, 40, `border:1.5px solid ${P.bar};border-radius:6px`, { z: 5, loc: 'panel', vis: panelOpen && covers, inner: xIcon(P, 40) });

  let sx;
  if (a.logoPos === 'left') { const minX = pad + logoW + 48; sx = a.menuAlign === 'right' ? r - linksW : (a.menuAlign === 'center' ? (W - linksW) / 2 : minX); sx = Math.max(sx, minX); }
  else sx = pad;
  const linkPos = []; let cx = sx; links.forEach((l, i) => { linkPos.push(cx); cx += lws[i] + 28; });
  const hasDrop = l => KIDS[l] || (o.proMega && a.mega && a.mega[l] && a.mega[l] !== 'none');
  const kidIdx = links.findIndex(hasDrop);
  add('caret', kidIdx >= 0 && !fold ? linkPos[kidIdx] + lws[kidIdx] + (WD ? 2 : 6) : 0, topH + barH / 2 - 6, 7, 7, `border-right:2px solid ${WD ? P.text : P.bar};border-bottom:2px solid ${WD ? P.text : P.bar};transform:rotate(45deg) scale(.8)`, { vis: kidIdx >= 0 && !fold && !phone });

  const hs = `border-radius:4px;background:${P.head2}`; const pe = { z: 5, loc: 'panel' };
  add('h:main', px, hMainY, 72, 8, hs, Object.assign({ vis: panelOpen && fold }, pe));
  add('h:more', px, hMoreY, 56, 8, hs, Object.assign({ vis: panelOpen && more.length > 0 }, pe));
  add('h:contact', px, hCtY, 96, 8, hs, Object.assign({ vis: panelOpen && a.extraContact }, pe));
  add('ct:1', px, ct1Y, 136, 10, `background:${P.bar};border-radius:5px`, Object.assign({ vis: panelOpen && a.extraContact }, pe));
  add('ct:2', px, ct2Y, 196, 10, `background:${P.bar};border-radius:5px`, Object.assign({ vis: panelOpen && a.extraContact }, pe));
  [0, 1, 2, 3].forEach(i => add('soc:' + i, px + i * 36, socY, 26, 26, `background:${P.bar};border-radius:50%`, Object.assign({ vis: panelOpen && a.extraSocial }, pe)));

  const linkInner = (l, bh) => WD ? [{ s: `position:absolute;left:0;top:0;line-height:24px;font-size:15px;font-weight:500;color:${P.text};white-space:nowrap`, t: l }] : [`position:absolute;left:0;top:${12 - bh / 2}px;width:100%;height:${bh}px;border-radius:${bh / 2}px;background:${P.bar}`];
  links.forEach((l, i) => {
    const inBar = !fold; const w = inBar ? lws[i] : Math.min(innerW, Math.round(lws[i] * 1.3)); const bh = inBar ? 10 : 12;
    const e = add('link:' + l, inBar ? linkPos[i] : px, inBar ? topH + barH / 2 - 12 : pLinkY[i], w, 24, '', { loc: inBar ? 'bar' : 'panel', vis: inBar || panelOpen, z: inBar ? 2 : 5, inner: linkInner(l, bh) });
    if (inBar && !phone && o.onHover && hasDrop(l)) { e.enter = () => o.onHover(l); e.leave = () => o.onHover(null); e.css = 'cursor:pointer'; }
  });
  more.forEach((l, i) => add('more:' + l, px, pMoreY[i], Math.min(innerW, Math.round(linkW(l, phone) * 1.15)), 24, '', Object.assign({ vis: panelOpen, inner: linkInner(l, 10) }, pe)));

  const tb = `background:${P.topBar};border-radius:4px`; const tp = { loc: 'top', vis: showTop };
  const tt = t => [{ s: `position:absolute;left:0;top:-4px;font-size:12px;line-height:16px;font-weight:500;color:${P.topText};white-space:nowrap`, t }];
  if (showTop && (topRow === 'contact' || topRow === 'contactSocial')) {
    add('top:dot', pad, topH / 2 - 4, 8, 8, `background:${P.accent};border-radius:50%`, tp);
    if (WD) add('top:t1', pad + 16, topH / 2 - 4, 260, 8, '', Object.assign({ inner: tt('(303) 555-0142 · Mon–Fri, 8–5 MT') }, tp));
    else { add('top:t1', pad + 16, topH / 2 - 4, 118, 8, tb, tp); add('top:t2', pad + 152, topH / 2 - 4, 100, 8, tb, tp); }
    if (topRow === 'contact') { add('top:lock', W - pad - 88, topH / 2 - 5, 10, 10, `border:2px solid ${P.accent};border-radius:2px`, tp); add('top:login', W - pad - 70, topH / 2 - 4, 70, 8, WD ? '' : tb, Object.assign({ inner: WD ? tt('Client login') : [] }, tp)); }
    else [0, 1, 2, 3].forEach(i => add('top:s' + i, W - pad - 14 - (3 - i) * 24, topH / 2 - 7, 14, 14, `background:${P.topBar};border-radius:50%`, tp));
  }
  if (showTop && topRow === 'announce') {
    const aw = WD ? (phone ? 200 : 240) : (phone ? 170 : 300), lw2 = phone ? 48 : 70; const s0 = (W - aw - 12 - lw2) / 2;
    add('top:ann', s0, topH / 2 - 4, aw, 8, WD ? '' : tb, Object.assign({ inner: WD ? tt('Free 30-minute cash-flow check-up') : [] }, tp));
    add('top:annl', s0 + aw + 12, topH / 2 - 4, lw2, 8, WD ? '' : `background:${P.accent};border-radius:4px`, Object.assign({ inner: WD ? [{ s: `position:absolute;left:0;top:-4px;font-size:12px;line-height:16px;font-weight:600;color:${P.accent};text-decoration:underline;white-space:nowrap`, t: 'Book a time' }] : [] }, tp));
  }

  const hv = o.hover && !fold && !phone ? links.indexOf(o.hover) : -1;
  if (hv >= 0) {
    const l = links[hv]; const mt = o.proMega ? ((a.mega && a.mega[l]) || 'none') : 'none';
    const keep = o.onHover ? { enter: () => o.onHover(l), leave: () => o.onHover(null) } : {};
    if (mt === 'none' && KIDS[l]) {
      const ddx = linkPos[hv] - 16, ddy = headH;
      add('dd:bg', ddx, ddy, 220, 4 * 34 + 20, `background:${P.panel};border:1px solid ${P.line};border-radius:0 0 6px 6px;box-shadow:0 10px 24px rgba(0,0,0,.12)`, Object.assign({ z: 6, loc: 'dd' }, keep));
      [120, 150, 96, 132].forEach((w, i) => add('dd:' + i, ddx + 18, ddy + 22 + i * 34, w, 10, `background:${P.bar};border-radius:5px`, { z: 7, loc: 'dd' }));
    } else if (mt !== 'none') {
      const mh = tab ? 320 : 300;
      add('mg:bg', 0, headH, W, mh, `background:${P.panel};border-top:1px solid ${P.line};box-shadow:0 14px 28px rgba(0,0,0,.14)`, Object.assign({ z: 6, loc: 'dd' }, keep));
      const sideW = mt === 'cards' ? (tab ? 200 : 260) : 0; const ax = pad, aw = W - 2 * pad - (sideW ? sideW + 24 : 0), y0 = headH + 28, ih = mh - 56; const dz = { z: 7, loc: 'dd' };
      if (mt === 'cards') {
        const c4 = (aw - 3 * 16) / 4;
        [0, 1, 2, 3].forEach(i => add('mg:c' + i, ax + i * (c4 + 16), y0, c4, ih, `border:1px solid ${P.line};border-radius:6px;background:${P.head}`, Object.assign({ inner: [`position:absolute;left:16px;top:16px;width:32px;height:32px;border-radius:6px;background:${P.accent}`, `position:absolute;left:16px;top:66px;width:${Math.round(c4 * 0.6)}px;height:12px;border-radius:6px;background:${P.logo}`, `position:absolute;left:16px;top:90px;width:${Math.round(c4 * 0.75)}px;height:8px;border-radius:4px;background:${P.bar}`, `position:absolute;left:16px;top:106px;width:${Math.round(c4 * 0.5)}px;height:8px;border-radius:4px;background:${P.bar}`] }, dz)));
        add('mg:side', W - pad - sideW, y0, sideW, ih, `background:${P.dark};border-radius:6px`, Object.assign({ inner: [`position:absolute;left:20px;top:22px;width:${Math.round(sideW * 0.55)}px;height:12px;border-radius:6px;background:${P.accent}`, `position:absolute;left:20px;top:50px;width:${Math.round(sideW * 0.75)}px;height:8px;border-radius:4px;background:${P.darkBar}`, `position:absolute;left:20px;top:66px;width:${Math.round(sideW * 0.6)}px;height:8px;border-radius:4px;background:${P.darkBar}`, `position:absolute;left:20px;bottom:22px;width:${Math.round(sideW * 0.5)}px;height:32px;border-radius:4px;border:2px solid ${P.accent};box-sizing:border-box`] }, dz));
      } else if (mt === 'columns') {
        const c4 = (aw - 3 * 24) / 4;
        [0, 1, 2, 3].forEach(i => add('mg:k' + i, ax + i * (c4 + 24), y0, c4, ih, '', Object.assign({ inner: colInner(P, c4) }, dz)));
      } else {
        const iw = Math.round(aw * 0.38); add('mg:img', ax, y0, iw, ih, `background:${P.hero};border-radius:6px`, dz);
        const c2 = (aw - iw - 24 - 24) / 2;
        [0, 1].forEach(i => add('mg:k' + i, ax + iw + 24 + i * (c2 + 24), y0, c2, ih, '', Object.assign({ inner: colInner(P, c2) }, dz)));
      }
    }
  }

  const barList = ['Logo'];
  if (!fold && links.length) barList.push(links.length + ' menu link' + (links.length > 1 ? 's' : ''));
  if (ctaLoc === 'bar') barList.push('Button');
  if (hasBtn) barList.push('Menu button');
  const panelList = [];
  if (hasBtn) {
    if (fold) panelList.push('Main menu (' + links.length + ')');
    if (more.length) panelList.push('Second menu (' + more.length + ')');
    if (a.extraSocial) panelList.push('Social icons');
    if (ctaLoc === 'panel') panelList.push('Button, pinned at the bottom');
    if (a.extraContact) panelList.push('Contact details at the bottom');
  }
  let above = '';
  if (showTop) above = LBL.topRow[topRow] + ' row above';
  else if (topRow !== 'none' && phone) above = LBL.topRow[topRow] + ' row hidden';

  const ring = Math.max(3, Math.round(3 / (o.scale || 1)));
  els.forEach(e => {
    const fl = o.flash && o.flash[e.k] && e.vis;
    e.style = `position:absolute;display:block;left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px;box-sizing:border-box;${e.css};opacity:${e.vis ? 1 : 0};visibility:${e.vis ? 'visible' : 'hidden'};z-index:${e.z};transition:${T}` + (fl ? `;box-shadow:0 0 0 ${ring}px #ffffff,0 0 0 ${ring * 2}px #2271b1` : '');
    e.innerS = e.inner.map(x => typeof x === 'string' ? { s: 'display:block;' + x, t: '' } : { s: 'display:block;' + x.s, t: x.t });
  });
  return { W, H, els, headH, fold, hasBtn, fits, overflow, stranded, ctaLoc, barList, panelList, above, label: D.label, nLinks: links.length };
}

function diffLayouts(A, B) {
  const m = {}; A.els.forEach(e => { if (e.loc !== 'page' && e.loc !== 'dd') m[e.k] = e; });
  const keys = {}; let any = false, intoPanel = false; const moves = [];
  B.els.forEach(e => {
    if (e.loc === 'page' || e.loc === 'dd') return;
    const p = m[e.k]; let ch = false;
    if (!p) ch = e.vis || e.loc === 'panel';
    else if (p.loc !== e.loc) ch = true;
    else if (p.vis || e.vis) ch = p.vis !== e.vis || Math.abs(p.x - e.x) > 1 || Math.abs(p.y - e.y) > 1 || Math.abs(p.w - e.w) > 1 || Math.abs(p.h - e.h) > 1 || p.css !== e.css;
    if (ch) { keys[e.k] = true; any = true; moves.push({ k: e.k, from: p ? p.loc : 'none', to: e.loc }); if (e.loc === 'panel' && (!p || p.loc !== 'panel')) intoPanel = true; }
    if (p) delete m[e.k];
  });
  if (Object.keys(m).length) any = true;
  let msg = 'Preview updated.';
  const cm = moves.find(x => x.k === 'cta' && x.from !== x.to);
  if (cm) msg = cm.to === 'panel' ? 'The button moved into the menu panel.' : (cm.to === 'bar' ? 'The button is back in the top bar.' : 'The button is hidden at this size.');
  else if (A.fold !== B.fold) msg = B.fold ? 'The main menu moved into the menu panel.' : 'The main menu is back in the top bar.';
  else if (A.hasBtn !== B.hasBtn) msg = B.hasBtn ? 'A menu button was added.' : 'The menu button was removed.';
  else if (moves.some(x => x.k.indexOf('more:') === 0)) msg = 'The second menu changed.';
  else if (moves.some(x => x.k.indexOf('top') === 0)) msg = 'The row above the main bar changed.';
  else if (moves.some(x => x.k === 'logo')) msg = 'The logo moved.';
  else if (moves.some(x => x.k.indexOf('link:') === 0)) msg = 'The menu links changed.';
  else if (moves.some(x => x.k === 'panel' || x.k === 'backdrop' || x.to === 'panel')) msg = 'The menu panel changed.';
  return { keys, any, intoPanel, msg };
}

export { layout, diffLayouts, DEFAULTS, PRESETS, PAGES, LBL };
