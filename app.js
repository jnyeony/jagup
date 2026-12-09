import { WD, pad, ymd, parts, dow, today, dayLabel, md, fmt, toNum, diffH, uid, esc, hangul, rangeDays } from './util.js';
import { drawDoc, pagesToPdf } from './docs.js';
import * as sync from './sync.js';

/* ============ 저장소 ============ */
const KEY = 'jagup:v1';
const DEFAULT_FOOTER = {
  name: '', tel: '', formNote: '※ 이 서식은 경상남도 건설기계공용 작업일보임.',
  notes: [
    '1. 위 장비 작업시간은 1일 8시간 기준 현금결제(어음은 법정기일)이며 부가세 별도임.',
    '2. 위 장비는 작업 전, 후 주행시간은 함안군을 제외한 시외지역은 작업시간에 포함임.',
    '3. 위 확인서는 건·산·법 제1조, 제2조 13항 제34조, 제35조에 따라 작성됨을 상호 인정함.',
    '4. 궤도장비 운반시 별도임. 야간작업은 150% 가산됨.'
  ],
  guide: ['', '', '', '']
};
function fresh() {
  return {
    v: 1, updatedAt: 0, started: false, setupDone: false,
    supplier: { reg: '', name: '', owner: '', addr: '', biz: '', item: '' },
    stamp: null, footer: JSON.parse(JSON.stringify(DEFAULT_FOOTER)),
    equips: [{ id: uid(), name: '굴삭기', spec: '06', no: '', price: 0 }],
    drivers: [], clients: [], docs: [], seq: { stmt: 0, tax: 0, dep: 0 }, prefs: { font: 'large' }
  };
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v) return Object.assign(fresh(), s); } catch (e) { /* 무시 */ }
  return fresh();
}
let S = load();
const dirty = { settings: false, docs: new Set() };
function save(docIds) {
  S.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('저장 공간이 부족해요. 설정에서 백업 후 오래된 서류를 정리해 주세요'); }
  if (docIds) docIds.forEach((id) => dirty.docs.add(id)); else dirty.settings = true;
  sync.queue(S, dirty);
}

/* ============ 화면 상태 ============ */
const U = {
  screen: S.started ? (S.setupDone ? 'tabs' : 'setup') : 'start', tab: 'home', y: 0, m: 0, sel: null,
  draft: null, kind: null, editId: null, supEdit: false, sheet: null, pv: null,
  hist: 'list', hy: 0, hm: 0, hsel: null, filter: 'all', sub: null, clientId: null,
  user: null, syncState: '', toast: '', newClient: '', newDriver: '', installEvt: null
};
{ const t = parts(today()); U.y = U.hy = t.y; U.m = U.hm = t.m; U.hsel = today(); }

const root = document.getElementById('app');
let lastScreenKey = '';
const screenKey = () => [U.screen, U.tab, U.sub, U.kind].join('|');

function render() {
  const a = document.activeElement;
  const k = a && a.dataset ? a.dataset.k : null;
  let sel = null; try { sel = [a.selectionStart, a.selectionEnd]; } catch (e) { /* 무시 */ }
  const key = screenKey();
  const sc = root.querySelector('.scroll');
  const top = sc && key === lastScreenKey ? sc.scrollTop : 0;
  root.innerHTML = view();
  const sc2 = root.querySelector('.scroll');
  if (sc2) sc2.scrollTop = top;
  lastScreenKey = key;
  if (k) { const el = root.querySelector(`[data-k="${k}"]`); if (el) { el.focus({ preventScroll: true }); try { if (sel && sel[0] != null) el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* 무시 */ } } }
  after();
}
function set(p) { Object.assign(U, p); render(); }
let toastT;
function toast(msg) { U.toast = msg; render(); clearTimeout(toastT); toastT = setTimeout(() => { U.toast = ''; render(); }, 2600); }

/* 안드로이드 뒤로가기 */
function push(p) { history.pushState({ app: 1 }, ''); set(p); }
window.addEventListener('popstate', () => back());
function back() {
  if (U.sheet) return set({ sheet: null });
  if (U.screen === 'sign') return set({ screen: 'form' });
  if (U.screen === 'preview') return set(U.pv && U.pv.docId ? { screen: U.pv.from || 'history', pv: null } : { screen: 'form' });
  if (U.screen === 'form' || U.screen === 'history') return set({ screen: 'tabs', draft: null, editId: null });
  if (U.screen === 'tabs' && U.sub) return set({ sub: U.sub === 'client' ? 'clients' : null });
  if (U.screen === 'tabs' && U.tab !== 'home') return set({ tab: 'home' });
}
const goBack = () => history.back();

/* ============ 아이콘 ============ */
const I = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16M6 16l9.5-9.5 3 3L9 19H6z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  hist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3M8 17h6"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5L12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></svg>',
  set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
};
const LOGO = '<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><rect width="28" height="28" rx="8" fill="#D9733A"/><rect x="3.5" y="19" width="14" height="5" rx="2.5" fill="#fff"/><rect x="5" y="11" width="9" height="8" rx="1.8" fill="#fff"/><path d="M13 14 L19 8 L22.5 15" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M20.5 15 L25 16 L23 20 Z" fill="#fff"/></svg>';
const EXCAVATOR = '<svg viewBox="0 0 240 152" role="img" aria-label="포크레인"><ellipse cx="118" cy="142" rx="104" ry="6" fill="#EEF0F2"/><path d="M172 141 Q198 108 232 141 Z" fill="#EAD9C9"/><rect x="22" y="112" width="122" height="28" rx="14" fill="#3A3F47"/><circle cx="38" cy="126" r="6.5" fill="#6B7079"/><circle cx="61" cy="126" r="6.5" fill="#6B7079"/><circle cx="84" cy="126" r="6.5" fill="#6B7079"/><circle cx="107" cy="126" r="6.5" fill="#6B7079"/><circle cx="128" cy="126" r="6.5" fill="#6B7079"/><rect x="44" y="102" width="82" height="12" rx="3" fill="#2F343B"/><rect x="24" y="70" width="18" height="34" rx="6" fill="#B95C27"/><rect x="30" y="64" width="104" height="42" rx="9" fill="#D9733A"/><rect x="30" y="90" width="104" height="5" fill="#C9672F"/><rect x="40" y="34" width="50" height="38" rx="8" fill="#D9733A"/><rect x="47" y="41" width="36" height="24" rx="4" fill="#DCE9F3"/><path d="M53 60 L65 45" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/><path d="M112 78 L168 30" stroke="#C9672F" stroke-width="13" stroke-linecap="round"/><path d="M122 92 L156 54" stroke="#8A9099" stroke-width="4" stroke-linecap="round"/><path d="M168 30 L196 96" stroke="#C9672F" stroke-width="9" stroke-linecap="round"/><circle cx="168" cy="30" r="5.5" fill="#3A3F47"/><circle cx="112" cy="78" r="5" fill="#3A3F47"/><path d="M187 91 L214 100 L206 122 Q193 128 181 113 Z" fill="#3A3F47"/></svg>';
const TYPE = {
  '거래명세표': { bg: '#FDF1E8', fg: '#B95C27', key: 'stmt' }, '세금계산서': { bg: '#E4ECF8', fg: '#2D5A99', key: 'tax' },
  '입금표': { bg: '#DFF1E9', fg: '#2A6F58', key: 'dep' }, '확인서': { bg: '#EAE2F6', fg: '#5B3F94', key: 'conf' }
};
const KIND_OF = { stmt: '거래명세표', tax: '세금계산서', dep: '입금표', conf: '확인서' };
const TITLE_OF = { stmt: '거래명세표', tax: '세금계산서', dep: '입금표', conf: '임대사용 확인서' };
const PAL = [
  { bg: '#FBE3D2', fg: '#93461A', dot: '#D9733A' }, { bg: '#DCE7F7', fg: '#2D5A99', dot: '#4C7FD9' },
  { bg: '#D9EFE6', fg: '#2A6F58', dot: '#3E9E80' }, { bg: '#EAE2F6', fg: '#5B3F94', dot: '#8A6FD1' },
  { bg: '#F6E3EA', fg: '#8E3557', dot: '#C25B83' }, { bg: '#E9EEDA', fg: '#4F6224', dot: '#7E9A3E' }
];
const KIND_T = { '오전': ['08:00', '12:00'], '오후': ['13:00', '17:00'], '야간': ['18:00', '22:00'] };

/* ============ 데이터 헬퍼 ============ */
const liveDocs = () => S.docs.filter((d) => !d.deleted);
const clientBy = (name) => S.clients.find((c) => c.name === name);
const colorOf = (name) => { const c = clientBy(name); return PAL[(c ? c.ci : 0) % PAL.length]; };
const equipBy = (id) => S.equips.find((e) => e.id === id) || S.equips[0] || { name: '', spec: '', no: '', price: 0 };
function recentClients() {
  const last = {};
  liveDocs().forEach((d) => { if (!last[d.client] || last[d.client] < d.date) last[d.client] = d.date; });
  return S.clients.slice().sort((a, b) => ((last[b.name] || '') > (last[a.name] || '') ? 1 : (last[b.name] || '') < (last[a.name] || '') ? -1 : 0));
}
function ensureClient(name) {
  name = (name || '').trim();
  if (!name) return null;
  let c = clientBy(name);
  if (!c) { c = { id: uid(), name, phone: '', reg: '', owner: '', addr: '', biz: '', item: '', sites: [], ci: S.clients.length }; S.clients.push(c); }
  return c;
}
const hoursOf = (times) => (times || []).reduce((a, t) => a + diffH(t.start, t.end), 0);
const dayH = (times) => (times || []).filter((t) => t.kind !== '야간').reduce((a, t) => a + diffH(t.start, t.end), 0);
const nightH = (times) => (times || []).filter((t) => t.kind === '야간').reduce((a, t) => a + diffH(t.start, t.end), 0);
function workAmount(f) { const p = f.price || 0; return Math.min(dayH(f.times), 8) / 8 * p + nightH(f.times) / 8 * p * 1.5; }
// 달력에 올라가는 작업: 확인서 + (직접 작성한 명세표 중 '달력에 표시')
function workItems() {
  const out = [];
  liveDocs().forEach((d) => {
    if (d.type === '확인서') out.push({ date: d.date, client: d.client, site: d.form.site, times: d.form.times, price: d.form.price, signed: !!(d.form.sig && d.form.sig.length), doc: d });
    if (d.type === '거래명세표' && d.form.mode === 'direct' && d.form.cal) {
      const y = parts(d.date).y;
      d.form.rows.forEach((r) => {
        const a = String(r.md || '').split('/').map(Number);
        if (a.length === 2 && a[0] >= 1 && a[0] <= 12 && a[1] >= 1 && a[1] <= 31) out.push({ date: ymd(y, a[0], a[1]), client: d.client, site: '명세표', manual: true, times: [], doc: d });
      });
    }
  });
  return out;
}
const unpaidOf = (client, exceptId) => liveDocs().filter((d) => d.type === '거래명세표' && d.unpaid && d.client === client && d.id !== exceptId).reduce((a, d) => a + d.amount, 0);
function stmtRows(f) {
  let rows = [];
  if (f.mode === 'import') {
    liveDocs().filter((d) => d.type === '확인서' && d.client === f.client && d.date >= f.from && d.date <= f.to)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .forEach((d) => {
        const dh = Math.min(dayH(d.form.times), 8), nh = nightH(d.form.times), p = d.form.price || 0;
        const e = d.form.equipSpec || '';
        if (dh) rows.push({ id: d.id + 'd', md: md(d.date), item: (d.form.equip || '장비') + ' 임대', spec: e, qty: dh / 8, price: p });
        if (nh) rows.push({ id: d.id + 'n', md: md(d.date), item: (d.form.equip || '장비') + ' 임대(야간)', spec: e, qty: 1, price: Math.round(nh / 8 * p * 1.5) });
      });
    rows = rows.filter((r) => !(f.removed || []).includes(r.id));
  }
  return rows.concat(f.rows || []).map((r) => { const amt = r.manual?.amt ?? Math.round(r.qty * r.price); return Object.assign({}, r, { amt, tax: r.manual?.tax ?? Math.floor(amt * 0.1) }); });
}
function stmtTotals(f, rows) {
  const m = f.manual || {};
  const supply = m.supply ?? rows.reduce((a,r)=>a+r.amt,0);
  const tax = m.tax ?? rows.reduce((a,r)=>a+r.tax,0);
  const total = m.total ?? supply + tax;
  const balance = m.balance ?? toNum(f.prev) + total - toNum(f.paid);
  return { supply, tax, total, balance };
}
const withTax = (r) => { const amt = Math.round(r.qty * r.price); return Object.assign({}, r, { amt, tax: Math.floor(amt * 0.1) }); };
function depSplit(f) { const t = toNum(f.amount); const s = f.vat ? Math.round(t / 1.1) : t; return { total: t, supply: s, tax: t - s }; }

/* ============ 공통 조각 ============ */
const hdr = (title, sub = '', right = '') => `<div class="hdr"><button class="icon-btn" aria-label="뒤로" data-a="back">${I.back}</button><h1>${esc(title)}</h1>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}<span style="flex:1"></span>${right}</div>`;
const chip = (label, on, action, data = '', cls = '') => `<button class="chip ${cls} ${on ? 'on' : ''}" data-a="${action}" ${data}>${esc(label)}</button>`;
const sw = (on) => `<span class="switch ${on ? 'on' : ''}"></span>`;
const field = (label, path, val, o = {}) => `<label class="label" ${o.span ? 'style="grid-column:span 2"' : ''}>${esc(label)}${o.opt ? ' <span class="opt">(선택)</span>' : ''}<input class="input ${o.cls || ''}" data-k="${esc(path)}" data-f="${esc(path)}" ${o.live ? 'data-live="1"' : ''} ${o.save ? 'data-save="1"' : ''} ${o.money ? 'data-money="1" inputmode="numeric"' : ''} ${o.type ? `type="${o.type}"` : ''} ${o.mode ? `inputmode="${o.mode}"` : ''} placeholder="${esc(o.ph || '')}" value="${esc(val == null ? '' : val)}"></label>`;
const tile = (type, icon = I.doc) => `<span class="tile" style="background:${TYPE[type].bg};color:${TYPE[type].fg}">${icon}</span>`;
function clientPicker(path, current) {
  return `<div class="chips">${recentClients().map((c) => chip(c.name, current === c.name, 'pickClient', `data-p="${path}" data-v="${esc(c.name)}"`)).join('')}</div>
  <div class="row" style="margin-top:0.55rem"><input class="input" style="margin:0" data-k="newClient" data-f="U.newClient" placeholder="새 거래처 이름" value="${esc(U.newClient)}"><button class="btn sub sm" style="height:2.8rem;flex:none" data-a="addClient" data-p="${path}">추가</button></div>`;
}
function supplierCard() {
  const s = S.supplier;
  if (U.supEdit) {
    return `<div class="card sup"><div class="between"><span class="row"><span class="label" style="display:inline">공급자</span><span class="tag-auto">자동 입력</span></span><button class="btn line sm" data-a="supToggle">완료</button></div>
    <div class="grid2" style="margin-top:0.3rem">${[['reg', '등록번호', 1], ['name', '상호'], ['owner', '성명'], ['addr', '사업장 주소', 1], ['biz', '업태'], ['item', '종목']].map(([k, l, sp]) => field(l, 'S.supplier.' + k, s[k], { save: 1, span: sp })).join('')}</div>
    <p class="help">고친 내용은 모든 서류에 같이 적용돼요</p></div>`;
  }
  return `<div class="card sup"><div class="between"><span class="row"><span class="label" style="display:inline">공급자</span><span class="tag-auto">자동 입력</span></span><button class="btn line sm" data-a="supToggle">수정</button></div>
  <div class="name">${esc(s.name || '[상호]')}<span>${esc(s.owner || '[성명]')}</span>${S.stamp ? '' : ' <span class="badge b-unpaid">도장 미등록</span>'}</div>
  <div class="kv"><span>등록번호</span><span>${esc(s.reg)}</span></div><div class="kv"><span>주소</span><span>${esc(s.addr)}</span></div>
  <div class="kv"><span>업태</span><span>${esc(s.biz)}</span></div><div class="kv"><span>종목</span><span>${esc(s.item)}</span></div></div>`;
}

/* ============ 화면들 ============ */
function view() {
  let html = '';
  switch (U.screen) {
    case 'start': html = vStart(); break;
    case 'setup': html = vSetup(); break;
    case 'tabs': html = vTabs(); break;
    case 'form': html = vForm(); break;
    case 'sign': html = vSign(); break;
    case 'preview': html = vPreview(); break;
    case 'history': html = vHistory(); break;
  }
  if (U.sheet) html += vSheet();
  if (U.toast) html += `<div class="toast" role="status">${esc(U.toast)}</div>`;
  return html;
}

function vStart() {
  return `<div class="screen start"><div class="brand">${LOGO}작업장부</div>
  <h1>매번 쓰던 서류,<br>바뀌는 칸만 채우세요</h1>
  <p>거래명세표, 세금계산서, 입금표, 임대사용 확인서를 쓰고 바로 PDF로 보내요.</p>
  <div class="art">${EXCAVATOR}</div>
  <button class="btn pri" data-a="startGuest">바로 시작하기</button>
  <button class="btn line" style="margin-top:0.55rem" data-a="startGoogle">구글 계정으로 시작하기</button>
  <p style="text-align:center;font-size:0.8rem;margin-top:0.8rem">게스트로 시작해도 나중에 설정에서 계정을 연결할 수 있어요</p></div>`;
}

function vSetup() {
  const s = S.supplier;
  return `<div class="screen"><div class="hdr"><h1 style="padding-left:0.6rem">처음 설정</h1></div><div class="scroll"><div class="pad">
  <div class="card"><b style="font-size:1.05rem">설정 파일이 있으면 한 번에 끝나요</b><p class="help">받은 '작업장부 설정' 파일(.json)을 고르면 사업자 정보, 도장, 확인서 하단 문구가 모두 들어가요.</p>
  <label class="btn line" style="margin-top:0.7rem">설정 파일 불러오기<input type="file" accept=".json,application/json" data-file="backup" hidden></label></div>
  <div class="card"><b style="font-size:1.05rem">직접 입력하기</b><p class="help">모든 서류의 공급자 칸에 자동으로 들어가요. 나중에 언제든 고칠 수 있어요.</p>
  <div class="grid2" style="margin-top:0.4rem">${[['reg', '등록번호', 1], ['name', '상호'], ['owner', '성명'], ['addr', '사업장 주소', 1], ['biz', '업태'], ['item', '종목']].map(([k, l, sp]) => field(l, 'S.supplier.' + k, s[k], { save: 1, span: sp })).join('')}</div>
  <div class="label" style="margin-top:0.9rem">도장</div>
  ${S.stamp ? `<img class="stamp-prev" src="${S.stamp}" alt="등록한 도장">` : '<p class="help">흰 종이에 찍은 도장 사진이나 PNG 파일을 고르면 배경을 지우고 서류마다 자동으로 찍어요.</p>'}
  <label class="btn line" style="margin-top:0.5rem">${S.stamp ? '도장 바꾸기' : '도장 이미지 고르기'}<input type="file" accept="image/*" data-file="stamp" hidden></label></div>
  </div></div><div class="cta"><button class="btn pri" data-a="setupDone">시작하기</button></div></div>`;
}

function vTabs() {
  let body = '';
  if (U.tab === 'home') body = vHome();
  else if (U.tab === 'settle') body = vSettle();
  else body = U.sub ? vSettingSub() : vSettings();
  const t = (k, label, icon) => `<button class="${U.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}">${icon}${label}</button>`;
  return `<div class="screen">${U.sub ? '' : ''}<div class="scroll">${body}</div>
  <nav class="tabbar">${t('home', '홈', I.home)}${t('settle', '달력·정산', I.cal)}${t('settings', '설정', I.set)}</nav></div>${U.sel && U.tab === 'settle' ? vDaySheet() : ''}`;
}

function vHome() {
  const s = S.supplier;
  const ym = today().slice(0, 7);
  const cnt = liveDocs().filter((d) => d.date.startsWith(ym)).length;
  const btn = (key, name, desc, icon) => `<button class="doc-btn" data-a="openForm" data-v="${key}">${tile(KIND_OF[key], icon)}<span><b>${name}</b><small>${desc}</small></span></button>`;
  return `<div class="pad tab"><div class="brand">${LOGO}작업장부</div>
  <div class="card hello"><div style="flex:1"><div class="who">${esc(s.name || '사업자 정보를 넣어주세요')}</div><div class="nm">${esc(s.owner ? s.owner + ' 사장님' : '안녕하세요')}</div><div class="cnt">이번 달 보낸 서류 <b style="color:var(--pri-d)">${cnt}건</b></div></div><span style="width:6.2rem;flex:none">${EXCAVATOR}</span></div>
  <h2 class="title" style="font-size:1.25rem;margin-top:0.8rem">어떤 서류를 쓸까요?</h2>
  <div class="grid2">${btn('stmt', '거래명세표', '작업을 모아 한 번에 청구')}${btn('tax', '세금계산서', '공급가액·세액 자동 계산')}${btn('dep', '입금표', '돈 받은 날 바로 발행')}${btn('conf', '임대사용 확인서', '여러 날을 한 번에, 서명까지', I.pen)}</div>
  <button class="wide-btn" data-a="openHistory"><span class="tile" style="background:#F1F2F4;color:#4A5058">${I.hist}</span><span style="flex:1"><b>서류 내역</b><small>보낸 서류를 날짜별 · 달력으로 찾아요</small></span><span class="chev">${I.next}</span></button>
  ${U.installEvt ? `<button class="btn line" data-a="install">이 폰에 앱으로 설치하기</button>` : ''}</div>`;
}

/* ---- 달력·정산 ---- */
function vSettle() {
  const y = U.y, m = U.m, mk = `${y}-${pad(m)}`, td = today();
  const first = new Date(y, m - 1, 1).getDay(), dim = new Date(y, m, 0).getDate();
  const items = workItems();
  const mItems = items.filter((w) => w.date.startsWith(mk));
  const byDate = {};
  mItems.forEach((w) => { (byDate[w.date] = byDate[w.date] || []).push(w); });
  const ci = (n) => { const c = clientBy(n); return c ? c.ci : 99; };
  Object.values(byDate).forEach((l) => l.sort((a, b) => ci(a.client) - ci(b.client) || (a.site < b.site ? -1 : 1)));
  const same = (d, w) => !w.manual && (byDate[d] || []).some((o) => !o.manual && o.client === w.client && o.site === w.site);
  let weeks = '';
  for (let w = 0; w < Math.ceil((first + dim) / 7); w++) {
    let row = '';
    for (let k = 0; k < 7; k++) {
      const dn = w * 7 + k - first + 1;
      if (dn < 1 || dn > dim) { row += '<div class="cal-day"></div>'; continue; }
      const ds = ymd(y, m, dn), list = byDate[ds] || [];
      const vis = list.length > 3 ? list.slice(0, 2) : list;
      let chips = vis.map((it) => {
        const c = colorOf(it.client);
        const hp = k !== 0 && dn > 1 && same(ymd(y, m, dn - 1), it), hn = k !== 6 && dn < dim && same(ymd(y, m, dn + 1), it);
        const dh = dayH(it.times), nh = nightH(it.times);
        const tag = it.manual ? '' : (dh > 0 && dh <= 4 && !nh) ? '반·' : (!dh && nh) ? '야·' : '';
        const label = it.manual ? '명세표' : hp ? (tag ? tag[0] : '&nbsp;') : esc(tag + it.site);
        const st = it.manual ? `background:#fff;color:${c.fg};border:1px dashed ${c.dot};border-radius:4px;margin:0 2px` :
          `background:${c.bg};color:${c.fg};border-radius:${hp ? 0 : 4}px ${hn ? 0 : 4}px ${hn ? 0 : 4}px ${hp ? 0 : 4}px;margin:0 ${hn ? 0 : 2}px 0 ${hp ? 0 : 2}px`;
        return `<span class="cal-chip" style="${st}">${label}</span>`;
      }).join('');
      if (list.length > 3) chips += `<span class="cal-chip" style="background:#EEF0F2;color:#4A5058;border-radius:4px;margin:0 2px">+${list.length - 2}</span>`;
      row += `<button class="cal-day ${U.sel === ds ? 'sel' : ''}" data-a="selDay" data-v="${ds}" aria-label="${dayLabel(ds)} 작업 ${list.length}건"><span class="cal-num ${ds === td ? 'today' : k === 0 ? 'sun' : ''}">${dn}</span>${chips}</button>`;
    }
    weeks += `<div class="cal-week">${row}</div>`;
  }
  const workDates = [...new Set(mItems.map((w) => w.date))];
  const half = workDates.filter((d) => { const h = byDate[d].filter((w) => !w.manual).reduce((a, w) => a + hoursOf(w.times), 0); return h > 0 && h <= 4; }).length;
  let rest = 0; for (let d = 1; d <= dim; d++) { const ds = ymd(y, m, d); if (ds <= td && !byDate[ds]) rest++; }
  const conf = mItems.filter((w) => !w.manual);
  const total = conf.reduce((a, w) => a + workAmount(w), 0);
  const byClient = S.clients.map((c) => {
    const l = conf.filter((w) => w.client === c.name);
    const ds = [...new Set(l.map((w) => w.date))];
    return { c, days: ds.length, amt: l.reduce((a, w) => a + workAmount(w), 0) };
  }).filter((r) => r.days);
  const unpaid = liveDocs().filter((d) => d.type === '거래명세표' && d.unpaid).sort((a, b) => (a.date < b.date ? -1 : 1));
  const usedClients = [...new Set(mItems.map((w) => w.client))];
  return `<div class="pad tab">
  <div class="between"><div class="row" style="gap:0"><button class="icon-btn" aria-label="이전 달" data-a="month" data-v="-1">${I.back}</button><h1 style="margin:0;font-size:1.35rem;font-weight:800">${y}년 ${m}월</h1><button class="icon-btn" aria-label="다음 달" data-a="month" data-v="1">${I.next}</button></div><button class="btn line sm" style="border-radius:1.2rem" data-a="goToday">오늘</button></div>
  <div class="card"><span class="label">이번 달 작업 금액</span><div style="font-size:1.7rem;font-weight:800;margin-top:0.2rem;font-variant-numeric:tabular-nums">${fmt(total)}<span style="font-size:1.05rem;margin-left:2px">원</span></div><div class="help" style="margin-top:0.1rem">확인서와 장비 단가 기준 · 부가세 별도</div>
  <div class="stats3"><div><small>작업한 날</small><b>${workDates.length}일</b></div><div><small>반일</small><b>${half}일</b></div><div><small>쉰 날</small><b>${rest}일</b></div></div></div>
  <div class="card" style="padding:0.4rem 0.1rem 0.25rem;overflow:hidden"><div class="cal-head"><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div>${weeks}</div>
  <div class="row" style="flex-wrap:wrap;gap:0.4rem 0.9rem;padding:0 0.3rem;font-size:0.8rem;color:var(--ink2);font-weight:500">${usedClients.map((n) => `<span class="row" style="gap:0.3rem"><i style="width:0.6rem;height:0.6rem;border-radius:50%;background:${colorOf(n).dot}"></i>${esc(n)}</span>`).join('')}<span class="row" style="gap:0.3rem"><i style="width:0.8rem;height:0.6rem;border:1px dashed #8A9099;border-radius:2px"></i>명세표에서 입력</span></div>
  <div class="card"><h2 style="margin:0 0 0.3rem;font-size:1.02rem">거래처별</h2>${byClient.length ? byClient.map((r) => `<div class="list-row"><i style="width:0.6rem;height:0.6rem;border-radius:50%;background:${PAL[r.c.ci % PAL.length].dot}"></i><div class="main"><div class="t1">${esc(r.c.name)}</div><div class="t2">${r.days}일 작업</div></div><span class="amt">${fmt(r.amt)}원</span></div>`).join('') : '<p class="empty">이번 달 확인서가 없어요</p>'}</div>
  <div class="card"><h2 style="margin:0 0 0.3rem;font-size:1.02rem">아직 못 받은 돈</h2>${unpaid.length ? unpaid.map((d) => `<div class="list-row"><div class="main"><div class="t1">${esc(d.client)}</div><div class="t2">거래명세표 · ${dayLabel(d.date)}</div></div><div style="text-align:right"><div class="amt" style="color:var(--pri-d)">${fmt(d.amount)}원</div><button class="btn line sm" style="margin-top:0.3rem" data-a="payDoc" data-v="${d.id}">입금표 쓰기</button></div></div>`).join('') : '<p class="empty">못 받은 돈이 없어요</p>'}</div></div>`;
}
function vDaySheet() {
  const list = workItems().filter((w) => w.date === U.sel);
  return `<button class="backdrop" aria-label="닫기" data-a="closeDay"></button><div class="sheet"><div class="grab"></div><h2>${dayLabel(U.sel)}</h2>
  ${list.length ? list.map((w) => `<button class="doc-row" style="border:1px solid var(--line);border-radius:0.8rem;margin-bottom:0.45rem" data-a="openDoc" data-v="${w.doc.id}"><i style="flex:none;width:0.7rem;height:0.7rem;border-radius:50%;background:${colorOf(w.client).dot}"></i><span style="flex:1;min-width:0"><span class="tt">${esc(w.client)} · ${esc(w.site)}</span><span class="ty" style="margin-top:0.15rem">${w.manual ? '거래명세표에서 입력한 작업' : `${[...new Set(w.times.map((t) => t.kind))].join('·')} · ${hoursOf(w.times)}시간`}</span></span>${w.manual ? '' : `<span class="badge ${w.signed ? 'b-good' : 'b-unpaid'}">${w.signed ? '서명 완료' : '서명 전'}</span>`}</button>`).join('') : '<p class="empty">이 날은 작업 기록이 없어요</p>'}
  <button class="btn pri" style="margin-top:0.5rem" data-a="confOnDay">이 날 확인서 쓰기</button></div>`;
}

/* ---- 설정 ---- */
function vSettings() {
  const s = S.supplier;
  const row = (sub, name, val) => `<button class="set-row" data-a="sub" data-v="${sub}"><span class="n">${name}</span><span class="v">${esc(val)}</span><span class="chev">${I.next}</span></button>`;
  const acct = U.user ? `${U.user.email || '구글 계정'} 연결됨` : sync.configured() ? '게스트로 쓰는 중' : '게스트 (구글 로그인 준비 전)';
  return `<div class="pad tab"><h1 class="title">설정</h1>
  <div class="card" style="padding:0.3rem 0">${row('account', '계정 · 동기화', acct)}</div>
  <div class="card" style="padding:0.3rem 0">${row('supplier', '내 사업자 정보', s.name || '입력 필요')}${row('stamp', '도장', S.stamp ? '등록됨 · 자동 날인' : '등록 필요')}${row('equips', '장비 · 단가', S.equips.map((e) => e.name + ' ' + e.spec).join(', '))}${row('drivers', '기사', S.drivers.join(', ') || s.owner || '')}${row('clients', '거래처', S.clients.length + '곳')}${row('footer', '확인서 하단 문구', S.footer.name || '기본 문구')}</div>
  <div class="card"><b>글자 크기</b><div class="seg">${[['normal', '보통'], ['large', '크게'], ['xlarge', '아주 크게']].map(([k, l]) => `<button class="${S.prefs.font === k ? 'on' : ''}" data-a="font" data-v="${k}">${l}</button>`).join('')}</div></div>
  <div class="card" style="padding:0.3rem 0">${row('backup', '백업 · 복원', '파일로 저장하기')}</div>
  ${U.installEvt ? '<button class="btn line" data-a="install">이 폰에 앱으로 설치하기</button>' : ''}
  <p class="help" style="text-align:center">작업장부 1.0</p></div>`;
}
function vSettingSub() {
  const hd = (t) => `<div class="hdr" style="margin:-0.9rem -0.9rem 0"><button class="icon-btn" aria-label="뒤로" data-a="back">${I.back}</button><h1>${t}</h1></div>`;
  const s = S.supplier;
  switch (U.sub) {
    case 'supplier':
      return `<div class="pad tab">${hd('내 사업자 정보')}<div class="card"><div class="grid2">${[['reg', '등록번호', 1], ['name', '상호'], ['owner', '성명(대표자)'], ['addr', '사업장 주소', 1], ['biz', '업태'], ['item', '종목']].map(([k, l, sp]) => field(l, 'S.supplier.' + k, s[k], { save: 1, span: sp })).join('')}</div><p class="help">거래명세표 · 세금계산서 · 입금표의 공급자 칸에 자동으로 들어가요.</p></div></div>`;
    case 'stamp':
      return `<div class="pad tab">${hd('도장')}<div class="card">${S.stamp ? `<img class="stamp-prev" src="${S.stamp}" alt="등록한 도장">` : '<p class="empty">아직 도장이 없어요</p>'}
      <p class="help">거래명세표 · 세금계산서 · 입금표의 (인) 자리에 자동으로 찍혀요. 흰 종이에 찍은 사진을 고르면 흰 배경을 지워요.</p>
      <label class="btn line" style="margin-top:0.7rem">${S.stamp ? '도장 바꾸기' : '도장 이미지 고르기'}<input type="file" accept="image/*" data-file="stamp" hidden></label>
      ${S.stamp ? '<button class="btn danger" style="margin-top:0.5rem" data-a="stampRemove">도장 지우기</button>' : ''}</div></div>`;
    case 'equips':
      return `<div class="pad tab">${hd('장비 · 단가')}${S.equips.map((e, i) => `<div class="card"><div class="between"><b>장비 ${i + 1}</b>${S.equips.length > 1 ? `<button class="x-btn" aria-label="장비 삭제" data-a="equipDel" data-v="${e.id}">${I.x}</button>` : ''}</div>
      <div class="grid2">${field('장비명', `S.equips.${i}.name`, e.name, { save: 1 })}${field('규격', `S.equips.${i}.spec`, e.spec, { save: 1, ph: '예: 06' })}${field('중기번호', `S.equips.${i}.no`, e.no, { save: 1, ph: '예: 경남 04가1234', span: 1 })}${field('1일 단가 (8시간)', `S.equips.${i}.price`, e.price ? fmt(e.price) : '', { save: 1, money: 1, span: 1, cls: 'num', ph: '0' })}</div></div>`).join('')}
      <button class="btn dash" data-a="equipAdd">${I.plus}장비 추가</button><p class="help">단가는 확인서를 명세표로 가져올 때와 정산 금액에 써요. 반일은 절반, 야간은 150%로 계산해요.</p></div>`;
    case 'drivers':
      return `<div class="pad tab">${hd('기사')}<div class="card"><p class="help" style="margin-top:0">확인서의 기사명에서 고를 수 있어요.</p><div class="chips">${[s.owner, ...S.drivers].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).map((n) => `<span class="chip" style="display:inline-flex;align-items:center;gap:0.3rem">${esc(n)}${n !== s.owner ? `<button class="x-btn" style="width:1.6rem;height:1.6rem" aria-label="${esc(n)} 삭제" data-a="driverDel" data-v="${esc(n)}">${I.x}</button>` : ''}</span>`).join('')}</div>
      <div class="row" style="margin-top:0.6rem"><input class="input" style="margin:0" data-k="newDriver" data-f="U.newDriver" placeholder="기사 이름" value="${esc(U.newDriver)}"><button class="btn sub sm" style="height:2.8rem;flex:none" data-a="driverAdd">추가</button></div></div></div>`;
    case 'clients':
      return `<div class="pad tab">${hd('거래처')}<div class="card" style="padding:0.3rem 0">${S.clients.length ? S.clients.map((c) => `<button class="set-row" data-a="clientOpen" data-v="${c.id}"><i style="width:0.6rem;height:0.6rem;border-radius:50%;background:${PAL[c.ci % PAL.length].dot}"></i><span class="n">${esc(c.name)}</span><span class="v">${esc(c.reg || '등록번호 없음')}</span><span class="chev">${I.next}</span></button>`).join('') : '<p class="empty" style="padding:1rem">서류를 쓸 때 거래처를 추가하면 여기에 모여요</p>'}</div></div>`;
    case 'client': {
      const i = S.clients.findIndex((c) => c.id === U.clientId); const c = S.clients[i];
      if (!c) return '';
      return `<div class="pad tab">${hd(c.name)}<div class="card"><div class="grid2">${[['name', '상호', 1], ['reg', '등록번호', 1], ['owner', '대표자'], ['phone', '전화번호'], ['addr', '사업장 주소', 1], ['biz', '업태'], ['item', '종목']].map(([k, l, sp]) => field(l, `S.clients.${i}.${k}`, c[k], { save: 1, span: sp })).join('')}</div>
      <div class="label" style="margin-top:0.8rem">현장</div><div class="chips">${c.sites.map((t) => `<span class="chip sm" style="display:inline-flex;align-items:center;gap:0.2rem">${esc(t)}<button class="x-btn" style="width:1.5rem;height:1.5rem" aria-label="현장 삭제" data-a="siteDel" data-v="${esc(t)}">${I.x}</button></span>`).join('') || '<span class="help">없음</span>'}</div>
      <p class="help">세금계산서를 쓸 때 공급받는자 칸에 자동으로 들어가요.</p></div><button class="btn danger" data-a="clientDel">거래처 삭제</button></div>`;
    }
    case 'footer': {
      const f = S.footer;
      return `<div class="pad tab">${hd('확인서 하단 문구')}<div class="card">${field('업체명 (크게 표시)', 'S.footer.name', f.name, { save: 1 })}${field('전화번호', 'S.footer.tel', f.tel, { save: 1 })}${field('서식 안내', 'S.footer.formNote', f.formNote, { save: 1 })}</div>
      <div class="card"><b>안내 문구</b>${f.notes.map((t, i) => field(`${i + 1}번`, `S.footer.notes.${i}`, t, { save: 1 })).join('')}</div>
      <div class="card"><b>공사안내</b>${f.guide.map((t, i) => field(`${i + 1}줄`, `S.footer.guide.${i}`, t, { save: 1 })).join('')}</div></div>`;
    }
    case 'account':
      return `<div class="pad tab">${hd('계정 · 동기화')}<div class="card">${U.user ? `<b>${esc(U.user.displayName || '')}</b><p class="help">${esc(U.user.email || '')}</p><p class="help">${esc(U.syncState || '기록이 구글 계정에 자동으로 저장돼요.')}</p><button class="btn line" style="margin-top:0.7rem" data-a="syncNow">지금 동기화</button><button class="btn sub" style="margin-top:0.5rem" data-a="logout">로그아웃</button>`
        : `<b>게스트로 쓰는 중</b><p class="help">구글 계정을 연결하면 폰을 바꾸거나 앱을 지워도 기록을 되찾을 수 있어요.</p>${sync.configured() ? '<button class="btn pri" style="margin-top:0.7rem" data-a="login">구글 계정으로 로그인</button>' : '<p class="help" style="color:var(--pri-d)">구글 로그인은 설치 안내서의 Firebase 설정을 마치면 켜져요. 그 전에는 백업 파일로 기록을 지켜주세요.</p>'}`}</div></div>`;
    case 'backup':
      return `<div class="pad tab">${hd('백업 · 복원')}<div class="card"><b>백업 파일 저장</b><p class="help">사업자 정보, 도장, 거래처, 모든 서류를 파일 하나로 저장해요. 카톡 '나에게 보내기'로 보관하세요.</p><button class="btn line" style="margin-top:0.7rem" data-a="backup">백업 파일 만들기</button></div>
      <div class="card"><b>백업 파일 불러오기</b><p class="help">지금 폰의 기록을 파일 내용으로 바꿔요.</p><label class="btn line" style="margin-top:0.7rem">파일 고르기<input type="file" accept=".json,application/json" data-file="backup" hidden></label></div></div>`;
  }
  return '';
}

/* ---- 서류 작성 ---- */
function vForm() {
  const k = U.kind, f = U.draft;
  let body = '';
  if (k === 'conf') body = vConf(f); else if (k === 'stmt') body = vStmt(f); else if (k === 'tax') body = vTax(f); else body = vDep(f);
  return `<div class="screen">${hdr(TITLE_OF[k], U.editId ? '수정 중' : '')}<div class="scroll"><div class="pad">${k !== 'conf' ? supplierCard() : ''}${body}</div></div>
  <div class="cta"><button class="btn pri" data-a="toPreview">미리보기</button></div></div>`;
}
function vConf(f) {
  const days = rangeDays(f.from, f.to);
  const on = days.filter((d) => !f.excluded.includes(d));
  const c = clientBy(f.client);
  const owner = S.supplier.owner;
  const drivers = [owner, ...S.drivers].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
  return `<div class="card"><span class="label">작업 날짜</span>
  ${U.editId ? field('', 'U.draft.from', f.from, { type: 'date', live: 1 }) : `<div class="row" style="margin-top:0.4rem"><input class="input" style="margin:0;min-width:0" type="date" aria-label="시작일" data-k="from" data-f="U.draft.from" data-live="1" value="${f.from}"><span style="color:var(--ink3)">~</span><input class="input" style="margin:0;min-width:0" type="date" aria-label="종료일" data-k="to" data-f="U.draft.to" data-live="1" value="${f.to}"></div>
  <div style="margin-top:0.65rem;font-size:1rem;font-weight:800">${f.from === f.to ? dayLabel(f.from) : `${parts(f.from).m}월 ${parts(f.from).d}일 ~ ${parts(f.to).m}월 ${parts(f.to).d}일`} <span style="color:var(--pri-d)">총 ${on.length}일</span></div>
  ${days.length > 1 ? `<p class="help">쉰 날은 눌러서 빼세요 · 날짜마다 확인서가 1장씩 만들어져요</p><div class="chips">${days.map((d) => `<button class="chip sm ${f.excluded.includes(d) ? 'off' : 'on'}" data-a="toggleDay" data-v="${d}">${md(d)} ${WD[dow(d)]}</button>`).join('')}</div>` : ''}`}</div>
  <div class="card"><div class="between"><span class="label">사용회사</span><span class="help" style="margin:0">최근 순</span></div>${clientPicker('client', f.client)}
  ${field('전화번호', 'U.draft.phone', f.phone, { mode: 'tel', ph: '예: 055-000-0000', opt: 1 })}</div>
  <div class="card"><span class="label">현장명</span>${c && c.sites.length ? `<div class="chips">${c.sites.map((t) => chip(t, f.site === t, 'pickSite', `data-v="${esc(t)}"`, 'sm')).join('')}</div>` : ''}
  <input class="input" data-k="site" data-f="U.draft.site" placeholder="현장명 직접 입력" value="${esc(f.site)}"></div>
  <div class="card"><span class="label">장비</span><div class="chips">${S.equips.map((e) => chip(`${e.name} ${e.spec}`, f.equipId === e.id, 'pickEquip', `data-v="${e.id}"`, 'sm')).join('')}</div>
  <span class="label" style="margin-top:0.8rem">기사</span><div class="chips">${drivers.map((n) => chip(n, f.driver === n, 'pickDriver', `data-v="${esc(n)}"`, 'sm')).join('')}</div></div>
  <div class="card"><span class="label">작업 시간</span><div style="display:flex;flex-direction:column;gap:0.45rem;margin-top:0.55rem">
  ${f.times.map((t, i) => `<div class="time-box"><div class="row">${['오전', '오후', '야간'].map((kk) => chip(kk, t.kind === kk, 'timeKind', `data-i="${i}" data-v="${kk}"`, 'sm')).join('')}<span style="flex:1"></span><button class="x-btn" aria-label="이 시간 삭제" data-a="timeDel" data-i="${i}">${I.x}</button></div>
    <div class="times"><input class="input" type="time" aria-label="시작" data-k="ts${i}" data-f="U.draft.times.${i}.start" data-live="1" value="${t.start}"><span style="color:var(--ink3)">~</span><input class="input" type="time" aria-label="종료" data-k="te${i}" data-f="U.draft.times.${i}.end" data-live="1" value="${t.end}"><span class="hrs">${diffH(t.start, t.end) ? diffH(t.start, t.end) + '시간' : '-'}</span></div>
    <input class="input" data-k="tm${i}" data-f="U.draft.times.${i}.memo" placeholder="내역 (예: 터파기, 상차)" value="${esc(t.memo || '')}"></div>`).join('')}</div>
  <button class="btn dash" style="margin-top:0.5rem" data-a="timeAdd">${I.plus}시간 추가하기</button>
  <div class="total-line"><span style="font-size:0.95rem;color:var(--ink2);font-weight:600">작업시간 계 (하루)</span><b style="color:var(--ink);font-size:1.2rem">${hoursOf(f.times)}시간</b></div>
  ${f.times.some((t) => t.kind === '야간') ? '<p class="help" style="color:var(--pri-d);font-weight:600">야간 작업은 150% 가산돼요</p>' : ''}</div>
  <div class="card">${field('기타', 'U.draft.etc', f.etc, { opt: 1, ph: '예: 운반비 별도' })}</div>
  <div class="card"><span class="label">현장 확인자 서명</span>${f.sig && f.sig.length ? `<div class="row" style="margin-top:0.55rem;gap:0.8rem"><canvas class="sig-thumb" data-sigthumb="1" width="260" height="172"></canvas><div style="flex:1"><b style="color:var(--good)">서명 완료</b><div class="help" style="margin:0.1rem 0 0">${esc(f.signer || '')}</div></div><button class="btn line sm" data-a="openSign">다시 받기</button></div>`
    : `<button class="btn dash" style="margin-top:0.55rem;height:3.1rem" data-a="openSign">${I.pen}서명 받기</button><p class="help">나중에 받아도 저장할 수 있어요</p>`}</div>`;
}
function vStmt(f) {
  const rows = stmtRows(f);
  const { supply, tax, total, balance } = stmtTotals(f, rows);
  const n = rows.length;
  const layout = n === 0 ? '' : n <= 20 ? 'PDF 1장 · 11pt' : n <= 30 ? 'PDF 1장 · 9pt' : `PDF ${Math.ceil(n / 30)}장 · 9pt`;
  const prev = toNum(f.prev), paid = toNum(f.paid);
  const confCount = f.client ? liveDocs().filter((d) => d.type === '확인서' && d.client === f.client && d.date >= f.from && d.date <= f.to).length : 0;
  return `<div class="card"><span class="label">받는 쪽 (귀하)</span>${clientPicker('client', f.client)}</div>
  <div class="card"><div class="between"><span class="label">작성일</span><input class="input" style="width:auto;margin:0" type="date" data-k="date" data-f="U.draft.date" data-live="1" value="${f.date}"></div></div>
  <div class="card"><span class="label">작성 방식</span><div class="seg"><button class="${f.mode === 'direct' ? 'on' : ''}" data-a="stmtMode" data-v="direct">직접 작성</button><button class="${f.mode === 'import' ? 'on' : ''}" data-a="stmtMode" data-v="import">확인서에서 가져오기</button></div>
  ${f.mode === 'direct' ? `<button class="switch-row" data-a="stmtCal"><span>작업 날짜를 달력에도 표시</span>${sw(f.cal)}</button>`
    : `<div class="row" style="margin-top:0.6rem"><input class="input" style="margin:0;min-width:0" type="date" aria-label="시작일" data-k="sf" data-f="U.draft.from" data-live="1" value="${f.from}"><span style="color:var(--ink3)">~</span><input class="input" style="margin:0;min-width:0" type="date" aria-label="종료일" data-k="st" data-f="U.draft.to" data-live="1" value="${f.to}"></div><p class="help">${f.client ? `이 기간 ${esc(f.client)} 확인서 <b>${confCount}장</b>을 가져왔어요` : '거래처를 먼저 골라주세요'}</p>`}</div>
  <div class="card"><div class="between"><b style="font-size:1rem">품목 ${n}줄</b>${layout ? `<span class="pill">${layout}</span>` : ''}</div>
  ${n ? rows.map((r) => `<div class="list-row"><span style="flex:none;width:2.7rem;font-weight:700;color:var(--ink2);font-variant-numeric:tabular-nums">${esc(r.md)}</span><button class="main" style="border:0;background:none;text-align:left;padding:0" data-a="rowEdit" data-v="${esc(r.id)}"><div class="t1">${esc(r.item)}</div><div class="t2">${esc(r.spec ? r.spec + ' · ' : '')}${r.qtyLabel ? esc(r.qtyLabel) + ' ·' : r.qty + ' ×'} ${fmt(r.price)}원</div></button><span class="amt">${fmt(r.amt)}</span><button class="x-btn" aria-label="이 줄 삭제" data-a="rowDel" data-v="${esc(r.id)}">${I.x}</button></div>`).join('') : '<p class="empty">아직 줄이 없어요. 아래에서 추가하세요.</p>'}
  <button class="btn dash" style="margin-top:0.4rem" data-a="rowAdd">${I.plus}줄 추가</button></div>
  <div class="card"><div class="sum-line"><span>공급가액</span><b>${fmt(supply)}원</b></div><div class="sum-line"><span>세액 (10%)</span><b>${fmt(tax)}원</b></div>
  <div class="total-line"><span>합계금액</span><b>${fmt(total)}원</b></div><div class="hangul">일금 ${hangul(total)}원정</div>
  <div style="margin-top:0.8rem;padding-top:0.6rem;border-top:1px solid #F0F1F3">
  <div class="between"><span class="label" style="font-size:0.95rem;color:var(--ink2);font-weight:500">전잔액</span><input class="input num" style="width:9rem;margin:0" data-k="prev" data-f="U.draft.prev" data-live="1" data-money="1" inputmode="numeric" value="${esc(f.prev)}"></div>
  <div class="between" style="margin-top:0.4rem"><span class="label" style="font-size:0.95rem;color:var(--ink2);font-weight:500">입금</span><input class="input num" style="width:9rem;margin:0" data-k="paid" data-f="U.draft.paid" data-live="1" data-money="1" inputmode="numeric" placeholder="0" value="${esc(f.paid)}"></div>
  <div class="sum-line" style="margin-top:0.5rem"><span style="font-weight:700;color:var(--ink)">잔금</span><b style="font-weight:800">${fmt(balance)}원</b></div>
  ${field('인수자', 'U.draft.receiver', f.receiver, { opt: 1 })}</div></div>`;
}
function vTax(f) {
  const rows = f.rows.map(withTax);
  const supply = rows.reduce((a, r) => a + r.amt, 0), tax = rows.reduce((a, r) => a + r.tax, 0);
  return `<div class="card"><span class="label">공급받는자</span>${clientPicker('client', f.client)}
  <div class="grid2" style="margin-top:0.3rem">${[['reg', '등록번호', 1, '000-00-00000'], ['name', '상호(법인명)'], ['owner', '성명(대표자)'], ['addr', '사업장 주소', 1], ['biz', '업태'], ['item', '종목']].map(([k, l, sp, ph]) => field(l, 'U.draft.buyer.' + k, f.buyer[k], { span: sp, ph })).join('')}</div><p class="help">한 번 적으면 이 거래처에 저장돼요</p></div>
  <div class="card"><div class="between"><span class="label">작성일</span><input class="input" style="width:auto;margin:0" type="date" data-k="date" data-f="U.draft.date" data-live="1" value="${f.date}"></div></div>
  <div class="card"><div class="between"><b style="font-size:1rem">품목 ${rows.length}/4줄</b><button class="btn line sm" data-a="taxFromStmt">명세표에서 가져오기</button></div>
  ${rows.length ? rows.map((r) => `<div class="list-row"><span style="flex:none;width:2.7rem;font-weight:700;color:var(--ink2)">${esc(r.md)}</span><button class="main" style="border:0;background:none;text-align:left;padding:0" data-a="rowEdit" data-v="${esc(r.id)}"><div class="t1">${esc(r.item)}</div><div class="t2">${r.qty} × ${fmt(r.price)}원</div></button><span class="amt">${fmt(r.amt)}</span><button class="x-btn" aria-label="이 줄 삭제" data-a="rowDel" data-v="${esc(r.id)}">${I.x}</button></div>`).join('') : '<p class="empty">품목을 넣거나 명세표에서 가져오세요</p>'}
  <button class="btn dash" style="margin-top:0.4rem" data-a="rowAdd">${I.plus}줄 추가</button></div>
  <div class="card"><div class="sum-line"><span>공급가액 <small style="color:var(--ink4)">공란수 ${supply ? 11 - String(supply).length : 11}</small></span><b>${fmt(supply)}원</b></div><div class="sum-line"><span>세액 (10%)</span><b>${fmt(tax)}원</b></div>
  <div class="total-line"><span>합계금액</span><b>${fmt(supply + tax)}원</b></div>
  <span class="label" style="margin-top:0.9rem">결제 방법</span><div class="chips">${['현금', '수표', '어음', '외상미수금'].map((p) => chip(p, f.pay === p, 'taxPay', `data-v="${p}"`, 'sm')).join('')}</div>
  <div class="between" style="margin-top:0.8rem"><span style="color:var(--ink2)">이 금액을</span><div class="seg" style="margin:0;width:9rem"><button class="${f.receipt === '영수' ? 'on' : ''}" data-a="taxReceipt" data-v="영수">영수</button><button class="${f.receipt === '청구' ? 'on' : ''}" data-a="taxReceipt" data-v="청구">청구</button></div><span style="color:var(--ink2)">함</span></div>
  ${field('비고', 'U.draft.note', f.note, { opt: 1 })}</div>`;
}
function vDep(f) {
  const sp = depSplit(f);
  const due = f.client ? unpaidOf(f.client) : 0;
  return `<div class="card"><span class="label">보낸 쪽 (귀하)</span>${clientPicker('client', f.client)}${due ? `<p class="help" style="background:var(--pri-t);color:var(--pri-dd);padding:0.6rem 0.7rem;border-radius:0.6rem">못 받은 돈 ${fmt(due)}원이 있어요 <button class="btn line sm" style="margin-left:0.3rem;height:1.9rem" data-a="depFill" data-v="${due}">이 금액 넣기</button></p>` : ''}</div>
  <div class="card"><div class="between"><span class="label">입금일</span><input class="input" style="width:auto;margin:0" type="date" data-k="date" data-f="U.draft.date" data-live="1" value="${f.date}"></div></div>
  <div class="card"><span class="label">받은 금액</span><div class="row" style="margin-top:0.35rem"><input class="input big" style="margin:0" data-k="amt" data-f="U.draft.amount" data-live="1" data-money="1" inputmode="numeric" placeholder="0" value="${esc(f.amount)}"><b style="font-size:1.1rem">원</b></div>
  ${sp.total ? `<div class="hangul" style="margin-top:0.3rem">일금 ${hangul(sp.total)}원정</div>` : ''}
  <button class="switch-row" data-a="depVat"><span>부가세 포함된 금액이에요</span>${sw(f.vat)}</button>
  <div class="sum-line" style="margin-top:0.6rem"><span>금액</span><b>${fmt(sp.supply)}원</b></div><div class="sum-line"><span>세액</span><b>${fmt(sp.tax)}원</b></div></div>
  <div class="card">${field('내용', 'U.draft.memo', f.memo, { ph: '예: 12월분 장비 임대료' })}<p class="help">영수자 <b>${esc(S.supplier.owner)}</b> · 도장은 자동으로 찍혀요</p></div>`;
}

/* ---- 서명 ---- */
function vSign() {
  return `<div class="screen" style="background:#fff">${hdr('확인자 서명')}<div class="scroll"><div class="pad" style="padding-bottom:1rem">
  <p style="margin:0;font-size:1rem;line-height:1.5;color:var(--ink2)">확인서에 들어갈 서명이에요.<br>현장 확인자에게 폰을 건네주세요.</p>
  ${field('확인자 성명', 'U.draft.signer', U.draft.signer, { ph: '이름' })}
  <span class="label">서명</span><canvas class="sigpad" id="sigpad" width="900" height="600" aria-label="서명 입력 칸"></canvas>
  <p class="help" style="text-align:center">칸 안에 손가락으로 서명해 주세요</p></div></div>
  <div class="cta" style="background:#fff"><button class="btn sub" style="flex:1" data-a="sigClear">다시 쓰기</button><button class="btn pri" style="flex:2" data-a="sigDone">서명 완료</button></div></div>`;
}

/* ---- 미리보기 ---- */
function vPreview() {
  const pv = U.pv;
  const doc = pv.docId ? S.docs.find((d) => d.id === pv.docId) : null;
  let actions;
  if (doc) {
    actions = `<div class="cta" style="flex-wrap:wrap;background:#E9EBEE"><button class="btn pri" style="flex:1 1 100%" data-a="reshare">${I.share}PDF 다시 보내기</button>
    <button class="btn line" style="flex:1" data-a="editDoc">수정하기</button>${doc.type === '거래명세표' ? `<button class="btn line" style="flex:1" data-a="togglePaid">${doc.unpaid ? '입금 완료로' : '미입금으로'}</button>` : ''}<button class="btn line" style="flex:none;width:3.3rem;color:#B3261E" aria-label="삭제" data-a="askDelete">${I.x}</button></div>`;
  } else {
    actions = `<div class="cta" style="background:#E9EBEE">${U.kind==='stmt' ? `<button class="btn line" style="width:auto;flex:none;padding:0 12px;font-size:.9rem" data-a="inlineToggle">${pv.editing?'수정 완료':'수정하기'}</button>` : ''}<button class="btn pri" style="flex:1;min-width:0;height:auto;min-height:52px;padding:8px;white-space:normal" data-a="export">${I.share}PDF 저장하고 보내기</button></div>`;
  }
  const badges = doc ? `${doc.unpaid ? '<span class="badge b-unpaid">미입금</span>' : ''}${doc.edited ? '<span class="badge b-edit">수정함</span>' : ''}` : '';
  return `<div class="screen pv">${hdr(doc ? (doc.type === '확인서' ? '임대사용 확인서' : doc.type) : '미리보기', doc ? `${doc.client} · ${dayLabel(doc.date)}` : pv.label || '', `<span class="row" style="margin-right:0.5rem;gap:0.25rem">${badges}</span>`)}
  <div class="scroll"><div class="pad">${doc && doc.versions && doc.versions.length ? `<div class="seg" style="margin:0"><button class="${pv.ver == null ? 'on' : ''}" data-a="ver" data-v="">지금 내용</button><button class="${pv.ver != null ? 'on' : ''}" data-a="ver" data-v="${doc.versions.length - 1}">수정 전</button></div>` : ''}
  ${pv.editing?'<div class="card">주황색 칸에 직접 입력하세요.<p class="help">좌우로 밀어 다른 칸을 볼 수 있어요. 직접 고친 계산 금액은 고정돼요. 칸을 비우면 다시 자동 계산돼요. 공급자 수정은 이 서류에만 적용돼요.</p></div>':''}<div class="pv-pages" id="pv-pages" style="${pv.editing?'overflow-x:auto;flex:none;min-width:0':''}"><div class="pv-loading">서류를 그리는 중…</div></div></div></div>${actions}</div>`;
}

/* ---- 서류 내역 ---- */
function vHistory() {
  const docs = liveDocs().slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.createdAt || 0) - (a.createdAt || 0)));
  const rowHtml = (d) => `<button class="doc-row" data-a="openDoc" data-v="${d.id}">${tile(d.type, d.type === '확인서' ? I.pen : I.doc)}<span style="flex:1;min-width:0"><span class="ty">${d.type === '확인서' ? '임대사용 확인서' : d.type}</span><span class="tt">${esc(d.client)}${d.type === '확인서' ? ' · ' + esc(d.form.site || '') : ''}</span></span><span class="rt">${d.amount ? `<span class="amt">${fmt(d.amount)}원</span>` : ''}<span class="row" style="gap:0.2rem">${d.unpaid ? '<span class="badge b-unpaid">미입금</span>' : ''}${d.edited ? '<span class="badge b-edit">수정함</span>' : ''}${d.type === '확인서' && !(d.form.sig && d.form.sig.length) ? '<span class="badge b-gray">서명 전</span>' : ''}</span></span></button>`;
  let body = '';
  if (U.hist === 'list') {
    const list = docs.filter((d) => U.filter === 'all' || d.type === U.filter);
    const groups = [];
    list.forEach((d) => { let g = groups.find((x) => x.date === d.date); if (!g) groups.push(g = { date: d.date, l: [] }); g.l.push(d); });
    body = `<div class="filters">${[['all', '전체'], ['거래명세표', '거래명세표'], ['세금계산서', '세금계산서'], ['입금표', '입금표'], ['확인서', '확인서']].map(([k, l]) => chip(l, U.filter === k, 'filter', `data-v="${k}"`)).join('')}</div>
    ${groups.length ? groups.slice(0, 60).map((g) => `<div class="group-h"><h2>${dayLabel(g.date)}</h2><span>${g.l.length}건</span></div><div class="list-card">${g.l.map(rowHtml).join('')}</div>`).join('') : '<p class="empty" style="padding-top:2rem">아직 보낸 서류가 없어요</p>'}`;
  } else {
    const y = U.hy, m = U.hm, first = new Date(y, m - 1, 1).getDay(), dim = new Date(y, m, 0).getDate();
    const cnt = {}; docs.forEach((d) => { cnt[d.date] = (cnt[d.date] || 0) + 1; });
    let cells = '';
    for (let i = 0; i < first; i++) cells += '<span></span>';
    for (let d = 1; d <= dim; d++) {
      const ds = ymd(y, m, d), c = cnt[ds] || 0, lv = Math.min(c, 3);
      const bg = ['#FFFFFF', '#FBF1DF', '#F7D3B6', '#E58C52'][lv];
      const fg = lv === 3 ? '#fff' : (d + first - 1) % 7 === 0 ? '#C2453B' : 'var(--ink)';
      cells += `<button class="${U.hsel === ds ? 'sel' : ''}" style="background:${bg};color:${fg};${lv ? 'border-color:transparent' : ''}" data-a="hsel" data-v="${ds}" aria-label="${dayLabel(ds)} 서류 ${c}건"><b>${d}</b><small>${c ? c + '건' : ''}</small></button>`;
    }
    const sel = docs.filter((d) => d.date === U.hsel);
    body = `<div class="card" style="padding:0.6rem 0.5rem 0.8rem"><div class="row" style="justify-content:center"><button class="icon-btn" aria-label="이전 달" data-a="hmonth" data-v="-1">${I.back}</button><b style="font-size:1.1rem;min-width:7rem;text-align:center">${y}년 ${m}월</b><button class="icon-btn" aria-label="다음 달" data-a="hmonth" data-v="1">${I.next}</button></div>
    <div class="cal-head"><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div><div class="heat">${cells}</div>
    <div class="legend"><span><i style="background:#E58C52"></i>3건 이상</span><span><i style="background:#F7D3B6"></i>2건</span><span><i style="background:#FBF1DF"></i>1건</span><span><i style="background:#fff;border:1px solid #E1E4E8"></i>없음</span></div></div>
    <div class="group-h"><h2>${U.hsel ? dayLabel(U.hsel) : ''}</h2><span>${sel.length}건</span></div>${sel.length ? `<div class="list-card">${sel.map(rowHtml).join('')}</div>` : '<p class="empty">이 날 보낸 서류가 없어요</p>'}`;
  }
  return `<div class="screen">${hdr('서류 내역')}<div style="padding:0 0.9rem 0.5rem"><div class="seg" style="margin:0"><button class="${U.hist === 'list' ? 'on' : ''}" data-a="histMode" data-v="list">날짜별 목록</button><button class="${U.hist === 'cal' ? 'on' : ''}" data-a="histMode" data-v="cal">달력으로 보기</button></div></div>
  <div class="scroll"><div class="pad tab" style="padding-top:0.2rem">${body}</div></div></div>`;
}

/* ---- 시트 ---- */
function vSheet() {
  const sh = U.sheet;
  if (sh.kind === 'row') {
    const r = sh.row, amt = Math.round((parseFloat(r.qty) || 0) * toNum(r.price));
    return `<button class="backdrop" aria-label="닫기" data-a="closeSheet"></button><div class="sheet"><div class="grab"></div><h2>${sh.editId ? '줄 고치기' : '줄 추가'}</h2>
    ${r.qtyChoice ? statementFields(r) : `<div class="grid2">${field('월일', 'U.sheet.row.md', r.md, { ph: '12/18' })}${field('규격', 'U.sheet.row.spec', r.spec)}${field('품목', 'U.sheet.row.item', r.item, { span: 1 })}${field('수량', 'U.sheet.row.qty', r.qty, { live: 1, mode: 'decimal' })}${field('단가(원)', 'U.sheet.row.price', r.price, { live: 1, money: 1, cls: 'num' })}</div>`}
    <div class="sum-line" style="background:#F7F8F9;border-radius:0.7rem;padding:0.7rem 0.8rem;margin-top:0.8rem"><span>공급가액 · 세액</span><b>${fmt(amt)}원 · ${fmt(Math.floor(amt * 0.1))}원</b></div>
    <button class="btn pri" style="margin-top:0.8rem" data-a="rowSave">${sh.editId ? '고치기' : '추가하기'}</button></div>`;
  }
  if (sh.kind === 'confirm') {
    return `<button class="backdrop" aria-label="닫기" data-a="closeSheet"></button><div class="sheet"><div class="grab"></div><h2>${esc(sh.title)}</h2><p class="help" style="font-size:0.95rem">${esc(sh.text)}</p>
    <div class="row" style="margin-top:1rem"><button class="btn sub" style="flex:1" data-a="closeSheet">취소</button><button class="btn danger" style="flex:1" data-a="${sh.action}">${esc(sh.ok)}</button></div></div>`;
  }
  return '';
}

/* ============ 렌더 뒤 작업 ============ */
function after() {
  document.documentElement.className = 'fs-' + (S.prefs.font || 'large');
  if (U.screen === 'sign') setupSigPad();
  if (U.screen === 'preview') drawPreview();
  const th = root.querySelector('[data-sigthumb]');
  if (th && U.draft) drawStrokes(th, U.draft.sig, 3);
}
function drawStrokes(cv, lines, lw) {
  const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height);
  x.lineWidth = lw; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#1E2125';
  (lines || []).forEach((pts) => { x.beginPath(); pts.forEach((p, i) => { const px = p[0] * cv.width, py = p[1] * cv.height; if (i) x.lineTo(px, py); else x.moveTo(px, py); }); if (pts.length === 1) x.lineTo(pts[0][0] * cv.width + 1, pts[0][1] * cv.height); x.stroke(); });
}
function setupSigPad() {
  const cv = document.getElementById('sigpad');
  if (!cv || cv._ok) return; cv._ok = true;
  U.sigTmp = U.sigTmp || [];
  drawStrokes(cv, U.sigTmp, 5);
  let cur = null;
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000) / 1000, Math.round((e.clientY - r.top) / r.height * 1000) / 1000]; };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); cur = [pt(e)]; U.sigTmp.push(cur); drawStrokes(cv, U.sigTmp, 5); });
  cv.addEventListener('pointermove', (e) => { if (!cur) return; cur.push(pt(e)); drawStrokes(cv, U.sigTmp, 5); });
  const end = () => { cur = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}

/* ---- 서류 데이터 만들기 (렌더러 입력) ---- */
function buildDocs(kind, f) {
  // 반환: [{ type, date, client, data, amount, supply, form }]
  if (kind === 'conf') {
    const e = equipBy(f.equipId);
    const dates = U.editId ? [f.from] : rangeDays(f.from, f.to).filter((d) => !f.excluded.includes(d));
    return dates.map((date) => {
      const form = Object.assign({}, f, { from: date, to: date, excluded: [], equip: `${e.name} ${e.spec}`.trim(), equipSpec: e.spec, equipNo: e.no, price: e.price || 0 });
      return { type: '확인서', date, client: f.client, amount: 0, supply: 0, form,
        data: { dates: [date], client: f.client, phone: f.phone, site: f.site, equip: form.equip, equipNo: e.no, driver: f.driver, times: f.times, etc: f.etc, signer: f.signer, sig: f.sig } };
    });
  }
  if (kind === 'stmt') {
    const rows = stmtRows(f);
    const { supply, tax, total, balance } = stmtTotals(f, rows);
    return [{ type: '거래명세표', date: f.date, client: f.client, amount: total, supply, form: Object.assign({}, f, { rowsSnap: rows }),
      data: { previewSupplier: f.previewSupplier || null, date: f.date, client: f.client, rows, supply, tax, total, balance, prev: toNum(f.prev), paid: toNum(f.paid), receiver: f.receiver, book: f.book ?? "1", no: f.no ?? String(S.seq.stmt+1) } }];
  }
  if (kind === 'tax') {
    const rows = f.rows.map(withTax);
    const supply = rows.reduce((a, r) => a + r.amt, 0), tax = rows.reduce((a, r) => a + r.tax, 0);
    return [{ type: '세금계산서', date: f.date, client: f.client, amount: supply + tax, supply, form: f,
      data: { date: f.date, buyer: f.buyer, rows, supply, tax, total: supply + tax, pay: f.pay, receipt: f.receipt, note: f.note, book: f.book, no: f.no, serial: f.serial } }];
  }
  const sp = depSplit(f);
  return [{ type: '입금표', date: f.date, client: f.client, amount: sp.total, supply: sp.supply, form: f,
    data: { no: f.no, date: f.date, client: f.client, total: sp.total, supply: sp.supply, tax: sp.tax, memo: f.memo } }];
}
let stampImg = null, stampSrc = null;
async function ctxFor() {
  if (S.stamp && S.stamp !== stampSrc) { stampImg = new Image(); stampImg.src = S.stamp; try { await stampImg.decode(); } catch (e) { stampImg = null; } stampSrc = S.stamp; }
  if (!S.stamp) stampImg = null;
  try { await document.fonts.load('700 20px "Noto Sans KR"'); await document.fonts.load('400 20px "Noto Sans KR"'); } catch (e) { /* 무시 */ }
  return { supplier: S.supplier, stamp: stampImg, footer: Object.assign({}, S.footer, { name: S.footer.name || S.supplier.name }) };
}
function pvItems() {
  const pv = U.pv;
  if (pv.docId) {
    const d = S.docs.find((x) => x.id === pv.docId);
    if (!d) return [];
    const src = pv.ver != null && d.versions[pv.ver] ? d.versions[pv.ver] : d;
    return [{ type: d.type, data: src.data }];
  }
  return pv.items;
}
let drawToken = 0;
async function drawPreview() {
  const box = document.getElementById('pv-pages');
  if (!box) return;
  const token = ++drawToken;
  const ctx = await ctxFor();
  if (token !== drawToken) return;
  const items = pvItems();
  if(U.pv.editing){
    mountEditor(box,ctx);
    return;
  }
  const pages=items.flatMap(it=>drawDoc(it.type,it.data,ctx));
  box.innerHTML=pages.map((p,i)=>`<img src="${p.c.toDataURL('image/jpeg',0.85)}" alt="서류 ${i+1}쪽">`).join('')
    +(pages.length>1?`<p class="help">총 ${pages.length}장</p>`:'');
}

function validPreview(){
  const inputs=[...document.querySelectorAll('#pv-pages input')];
  const invalid=inputs.find(el=>!el.checkValidity() || (el.required && !el.value.trim()));
  if(invalid){ invalid.focus(); invalid.reportValidity(); return false; }
  return inputs.length>0;
}

function mountEditor(box,ctx){
  const pv=U.pv, f=U.draft;
  const pages=()=>drawDoc('거래명세표',pv.items[0].data,ctx);
  box.replaceChildren();
  const syncAmounts=[];
  let timer;
  function repaint(){
    if(!box.isConnected || U.pv!==pv) return;
    const canvases=box.querySelectorAll('canvas');
    pages().forEach((p,i)=>canvases[i].getContext('2d').drawImage(p.c,0,0));
  }
  for(const page of pages()){
    const paper=document.createElement('div');
    paper.style.cssText='position:relative;width:840px;margin:0 auto 16px;background:white';
    page.c.style.cssText='display:block;width:100%;height:auto';
    paper.append(page.c);
    box.append(paper);
    for(const [key,label,x,y,w,h,index,col] of page.targets){
      const supplier=['reg','name','owner','addr','biz','business'].includes(key);
      const fieldName=key==='business'?'item':col||key;
      const data=pv.items[0].data;
      const src=supplier?(f.previewSupplier||S.supplier):col?data.rows[index]:data;
      const calculated=['amt','tax','supply','total','balance'].includes(fieldName);
      const money=calculated || ['price','prev','paid'].includes(fieldName);
      const input=document.createElement('input');
      input.setAttribute('aria-label',label);
      input.dataset.cell=label;
      input.type=key==='date'?'date':'text';
      input.required=['client','date','item','qtyLabel','price'].includes(fieldName) && !supplier;
      if(money){input.inputMode='numeric';input.pattern=key==='balance'?'-?[0-9,]*':'[0-9,]*';}
      input.value=money?fmt(src[fieldName]||0):src[fieldName]??(col==='qtyLabel'?src.qty:'');
      input.style.cssText=`position:absolute;box-sizing:border-box;left:${x/2.1}%;top:${y/2.97}%;width:${w/2.1}%;height:${h/2.97}%;background:#fff9f2;color:var(--ink);border:1px solid var(--pri);border-radius:0;padding:0 3px;font-size:16px;text-align:${money?'right':'center'};outline-color:var(--pri)`;
      input.addEventListener('input',()=>{
        const raw=input.value.trim(), value=money?(raw.startsWith("-")?-1:1)*toNum(raw):raw;
        input.setCustomValidity(input.required && !raw?'값을 입력해 주세요':'');
        if(supplier){
          f.previewSupplier={...(f.previewSupplier||S.supplier),[fieldName]:value};
        }else{
          if(f.mode==='import' && (col || key==='client')) detachStatement();
          if(calculated){
            const target=col?f.rows[index]:f;
            target.manual ??= {};
            if(raw==='') delete target.manual[fieldName];
            else target.manual[fieldName]=value;
          }else if(col){
            const row=f.rows[index];
            row[col]=value;
            if(col==='qtyLabel' && row.qtyChoice) row.qtyChoice='직접입력';
          }else f[key]=money?fmt(value):value;
        }
        for(const other of box.querySelectorAll('input')) {
          if(other!==input && other.dataset.cell===label) other.value=input.value;
        }
        refreshStatement();
        syncAmounts.forEach(sync=>sync());
        clearTimeout(timer);
        timer=setTimeout(repaint,180);
      });
      if(money){
        const sync=()=>{
          const current=pv.items[0].data;
          if(document.activeElement!==input && input.validity.valid)
            input.value=fmt((col?current.rows[index]:current)[fieldName]);
        };
        syncAmounts.push(sync);
        input.addEventListener('blur',sync);
      }
      paper.append(input);
    }
  }
}
function fileName(d) {
  const t = d.type === '확인서' ? '임대사용확인서' : d.type;
  return `${t}_${d.client}_${d.date}.pdf`.replace(/[\\/:*?"<>|]/g, '');
}
async function makePdf(items) {
  const ctx = await ctxFor();
  const papers = [];
  items.forEach((it) => drawDoc(it.type, it.data, ctx).forEach((p) => papers.push(p)));
  return pagesToPdf(papers);
}
async function sharePdf(blob, name) {
  const file = new File([blob], name, { type: 'application/pdf' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'shared'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'downloaded';
}

/* ---- 폼 기본값 ---- */
function newDraft(kind, o = {}) {
  const td = today(), y = parts(td);
  const lastConf = liveDocs().filter((d) => d.type === '확인서').sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (kind === 'conf') {
    const lf = lastConf ? lastConf.form : null;
    return { from: o.date || td, to: o.date || td, excluded: [], client: lf ? lf.client : '', phone: lf ? lf.phone : '', site: lf ? lf.site : '',
      equipId: lf && S.equips.some((e) => e.id === lf.equipId) ? lf.equipId : (S.equips[0] || {}).id, driver: lf ? lf.driver : S.supplier.owner,
      times: [{ kind: '오전', start: '08:00', end: '12:00', memo: '' }, { kind: '오후', start: '13:00', end: '17:00', memo: '' }], etc: '', signer: '', sig: [] };
  }
  if (kind === 'stmt') return { client: o.client || '', date: td, mode: 'direct', from: `${y.y}-${pad(y.m)}-01`, to: td, rows: [], removed: [], prev: '', paid: '', receiver: '', cal: true };
  if (kind === 'tax') return { client: '', date: td, buyer: { reg: '', name: '', owner: '', addr: '', biz: '', item: '' }, rows: [], pay: '외상미수금', receipt: '청구', note: '' };
  return { client: o.client || '', date: td, amount: o.amount ? fmt(o.amount) : '', vat: true, memo: `${y.m}월분 장비 임대료` };
}
function applyClient(kind, f, name) {
  f.client = name;
  const c = clientBy(name);
  if (kind === 'conf') { f.phone = c ? c.phone : ''; f.site = c && c.sites[0] ? c.sites[0] : ''; }
  if (kind === 'tax') f.buyer = { reg: c ? c.reg : '', name, owner: c ? c.owner : '', addr: c ? c.addr : '', biz: c ? c.biz : '', item: c ? c.item : '' };
  if (kind === 'stmt') { f.prev = unpaidOf(name, U.editId) ? fmt(unpaidOf(name, U.editId)) : ''; f.removed = []; }
}

/* ============ 동작 ============ */
function statementFields(r) {
  const choices = (values, selected, action) => '<div class="chips">' + values.map(v => chip(v, selected === v, action, 'data-v="' + v + '" aria-pressed="' + (selected === v) + '" style="min-height:44px"')).join('') + '</div>';
  return `<div class="grid2">${field('월일','U.sheet.row.md',r.md,{ph:'12/18'})}<label class="label">품목<input class="input" readonly value="${esc(r.item)}"></label></div>
    <div class="label">규격</div>${choices(['06','03'],r.spec,'stmtSpec')}
    <div class="label">수량</div>${choices(['일대','오전','기본','0.5','야간(OT)','직접입력'],r.qtyChoice,'stmtQty')}
    ${r.qtyChoice === '직접입력' ? field('수량 직접입력','U.sheet.row.customQty',r.customQty || '') : ''}
    ${field('단가(원)','U.sheet.row.price',r.price,{live:1,money:1,cls:'num'})}
    <p class="help">수량은 서류에만 표시돼요. 단가에 실제 청구할 금액을 입력해 주세요.</p>`;
}
// Keep imported edits local to this statement, without modifying source confirmations.
function detachStatement(){
  U.draft.rows=U.pv.items[0].data.rows.map(r=>({...r}));
  U.draft.mode='direct';
  U.draft.removed=[];
}
function refreshStatement() {
  U.pv.items = buildDocs('stmt',U.draft).map(({type,data})=>({type,data}));
}
const A = {
  inlineToggle(){
    if(U.pv.editing && !validPreview()) return;
    U.pv.editing=!U.pv.editing;
    render();
  },
  stmtSpec(d) { U.sheet.row.spec = d.v; render(); },
  stmtQty(d) { U.sheet.row.qtyChoice = d.v; render(); },
  back: goBack,
  startGuest() { S.started = true; save(); set({ screen: S.setupDone ? 'tabs' : 'setup' }); },
  async startGoogle() {
    if (!sync.configured()) { toast('구글 로그인은 아직 준비 중이에요. 우선 바로 시작할게요'); return A.startGuest(); }
    S.started = true; save();
    try { await sync.signIn(); } catch (e) { toast('로그인하지 못했어요. 설정에서 다시 시도해 주세요'); }
    set({ screen: S.setupDone ? 'tabs' : 'setup' });
  },
  setupDone() {
    if (!S.supplier.name || !S.supplier.reg) return toast('상호와 등록번호는 꼭 넣어주세요');
    S.setupDone = true; save(); set({ screen: 'tabs', tab: 'home' });
  },
  tab(d) { set({ tab: d.v, sub: null, sel: null }); },
  sub(d) { push({ sub: d.v }); },
  openForm(d) { push({ screen: 'form', kind: d.v, draft: newDraft(d.v), editId: null, supEdit: false, newClient: '' }); },
  openHistory() { push({ screen: 'history', hist: 'list', filter: 'all' }); },
  supToggle() { set({ supEdit: !U.supEdit }); },
  pickClient(d) { applyClient(U.kind, U.draft, d.v); render(); },
  addClient(d) {
    const n = (U.newClient || '').trim();
    if (!n) return toast('새 거래처 이름을 적어주세요');
    ensureClient(n); save(); applyClient(U.kind, U.draft, n); set({ newClient: '' });
  },
  pickSite(d) { U.draft.site = d.v; render(); },
  pickEquip(d) { U.draft.equipId = d.v; render(); },
  pickDriver(d) { U.draft.driver = d.v; render(); },
  toggleDay(d) { const ex = U.draft.excluded; const i = ex.indexOf(d.v); if (i >= 0) ex.splice(i, 1); else ex.push(d.v); render(); },
  timeKind(d) { const t = U.draft.times[+d.i]; t.kind = d.v; t.start = KIND_T[d.v][0]; t.end = KIND_T[d.v][1]; render(); },
  timeDel(d) { U.draft.times.splice(+d.i, 1); render(); },
  timeAdd() { const used = U.draft.times.map((t) => t.kind); const k = ['오전', '오후', '야간'].find((x) => !used.includes(x)) || '오후'; U.draft.times.push({ kind: k, start: KIND_T[k][0], end: KIND_T[k][1], memo: '' }); render(); },
  openSign() { U.sigTmp = []; push({ screen: 'sign' }); },
  sigClear() { U.sigTmp = []; const cv = document.getElementById('sigpad'); if (cv) drawStrokes(cv, [], 5); },
  sigDone() { if (!U.sigTmp || !U.sigTmp.length) return toast('서명을 해주세요'); U.draft.sig = U.sigTmp.map((l) => l.filter((p, i) => i % 2 === 0 || i === l.length - 1)); goBack(); },
  stmtMode(d) { U.draft.mode = d.v; render(); },
  stmtCal() { U.draft.cal = !U.draft.cal; render(); },
  taxPay(d) { U.draft.pay = d.v; render(); },
  taxReceipt(d) { U.draft.receipt = d.v; render(); },
  depVat() { U.draft.vat = !U.draft.vat; render(); },
  depFill(d) { U.draft.amount = fmt(+d.v); render(); },
  rowAdd() {
    if (U.kind === 'tax' && U.draft.rows.length >= 4) return toast('세금계산서는 품목이 4줄까지예요. 명세표에서 가져오면 1줄로 묶여요');
    const e = S.equips[0] || {};
    const row = U.kind === 'tax' ? { md: md(U.draft.date), item: '장비 임대료', spec: '', qty: '1', price: '' } : { md: md(today()), item: 'BH02', spec: '06', qty: '1', qtyChoice: '일대', customQty: '', price: e.price ? fmt(e.price) : '' };
    push({ sheet: { kind: 'row', row } });
  },
  rowEdit(d) {
    const r = U.draft.rows.find((x) => x.id === d.v);
    if (!r) return toast('가져온 줄은 확인서에서 고쳐주세요. 필요 없으면 지울 수 있어요');
    push({ sheet: { kind: 'row', editId: r.id, row: { md: r.md, item: r.item, spec: r.spec, qty: String(r.qty), qtyChoice: r.qtyChoice || '', customQty: r.qtyChoice === '직접입력' ? r.qtyLabel : '', price: fmt(r.price) } } });
  },
  rowSave() {
    const r = U.sheet.row, qty = parseFloat(r.qty) || 0, price = toNum(r.price);
    if (!String(r.item).trim() || !qty || !price) return toast('품목, 수량, 단가를 확인해 주세요');
    const nr = { id: U.sheet.editId || 'm' + uid(), md: r.md, item: String(r.item).trim(), spec: r.spec, qty, price };
    // Printed quantities are labels. Keep the multiplier at one for new statement rows.
    // Historical numeric rows and tax invoices retain their original calculation.
    if (r.qtyChoice) {
      nr.item = r.item || 'BH02';
      nr.qty = 1;
      nr.qtyChoice = r.qtyChoice;
      nr.qtyLabel = r.qtyChoice === '직접입력' ? String(r.customQty || '').trim() : r.qtyChoice;
      if (!nr.qtyLabel) return toast('수량을 입력해 주세요');
    }
    if (U.sheet.editId) U.draft.rows = U.draft.rows.map((x) => (x.id === nr.id ? {...x,...nr} : x)); else U.draft.rows.push(nr);
    goBack();
  },
  rowDel(d) {
    if (U.draft.rows.some((x) => x.id === d.v)) U.draft.rows = U.draft.rows.filter((x) => x.id !== d.v);
    else (U.draft.removed = U.draft.removed || []).push(d.v);
    render();
  },
  taxFromStmt() {
    const f = U.draft;
    if (!f.client) return toast('공급받는자를 먼저 골라주세요');
    if (f.rows.length >= 4) return toast('품목이 이미 4줄이에요');
    const d = liveDocs().filter((x) => x.type === '거래명세표' && x.client === f.client).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (!d) return toast(`${f.client}의 거래명세표가 아직 없어요`);
    const rs = d.data.rows || [];
    const span = rs.length ? (rs[0].md === rs[rs.length - 1].md ? rs[0].md : `${rs[0].md}~${rs[rs.length - 1].md}`) : '';
    const label = span ? `${span} 장비 임대료` : '장비 임대료';
    f.rows.push({ id: 'm' + uid(), md: md(d.date), item: rs.length > 1 ? `${label} 외 ${rs.length - 1}건` : label, spec: '', qty: 1, price: d.supply });
    toast(`${dayLabel(d.date)} 거래명세표를 1줄로 가져왔어요`);
  },
  closeSheet() { goBack(); },
  toPreview() {
    const k = U.kind, f = U.draft;
    if (!f.client) return toast(k === 'conf' ? '사용회사를 골라주세요' : '거래처를 골라주세요');
    if (k === 'conf') {
      if (!String(f.site || '').trim()) return toast('현장명을 적어주세요');
      if (!hoursOf(f.times)) return toast('작업 시간을 넣어주세요');
      if (!U.editId && !rangeDays(f.from, f.to).filter((d) => !f.excluded.includes(d)).length) return toast('작업 날짜를 하나 이상 남겨주세요');
    }
    if (k === 'stmt' && !stmtRows(f).length) return toast('줄을 하나 이상 넣어주세요');
    if (k === 'tax' && !f.rows.length) return toast('품목을 하나 이상 넣어주세요');
    if (k === 'dep' && !toNum(f.amount)) return toast('받은 금액을 적어주세요');
    const list = buildDocs(k, f);
    push({ screen: 'preview', pv: { items: list.map((x) => ({ type: x.type, data: x.data })), label: `A4 ${list.length > 1 ? list.length + '장' : ''}`.trim() } });
  },
  async export() {
    if(U.pv?.editing && !validPreview()) return;
    const k = U.kind, f = U.draft;
    // 번호 매기기
    if (!U.editId) {
      if (k === 'stmt') { S.seq.stmt++; f.book ??= '1'; f.no ??= String(S.seq.stmt); }
      if (k === 'tax') { S.seq.tax++; f.book = '1'; f.no = String(S.seq.tax); f.serial = String(S.seq.tax).padStart(4, '0'); }
      if (k === 'dep') { S.seq.dep++; f.no = String(S.seq.dep).padStart(3, '0'); }
    }
    // 거래처 정보 저장
    const c = ensureClient(f.client);
    if (c && k === 'conf') { if (f.phone) c.phone = f.phone; const st = String(f.site || '').trim(); if (st && !c.sites.includes(st)) c.sites.push(st); }
    if (c && k === 'tax') Object.assign(c, { reg: f.buyer.reg, owner: f.buyer.owner, addr: f.buyer.addr, biz: f.buyer.biz, item: f.buyer.item });
    const list = buildDocs(k, f);
    const now = Date.now();
    let saved = [];
    if (U.editId) {
      const d = S.docs.find((x) => x.id === U.editId);
      d.versions = (d.versions || []).concat([{ at: d.updatedAt, data: d.data, form: d.form }]).slice(-5);
      Object.assign(d, list[0], { edited: true, updatedAt: now });
      saved = [d];
    } else {
      saved = list.map((x) => Object.assign({ id: uid(), createdAt: now, updatedAt: now, unpaid: x.type === '거래명세표', edited: false, versions: [] }, x));
      S.docs.push(...saved);
    }
    let msg = '서류 내역에 저장했어요';
    if (k === 'dep' && !U.editId) {
      const m = liveDocs().filter((x) => x.type === '거래명세표' && x.unpaid && x.client === f.client && x.amount === toNum(f.amount))[0];
      if (m) { m.unpaid = false; m.updatedAt = now; saved.push(m); msg = '같은 금액의 거래명세표를 입금 완료로 바꿨어요'; }
    }
    save(saved.map((x) => x.id)); save();
    toast('PDF를 만드는 중…');
    const items = saved.filter((x) => list.some((l) => l.type === x.type)).map((x) => ({ type: x.type, data: x.data }));
    const blob = await makePdf(items);
    const first = saved[0];
    history.replaceState({ app: 1 }, '');
    Object.assign(U, { screen: 'preview', pv: { docId: first.id, from: 'history' }, draft: null, editId: null });
    U.hsel = first.date; U.screen = 'preview';
    render();
    const r = await sharePdf(blob, list.length > 1 ? `임대사용확인서_${f.client}_${list[0].date}~${list[list.length - 1].date}.pdf` : fileName(first));
    toast(r === 'downloaded' ? 'PDF를 다운로드 폴더에 저장했어요' : msg);
  },
  async reshare() {
    const d = S.docs.find((x) => x.id === U.pv.docId);
    const blob = await makePdf([{ type: d.type, data: d.data }]);
    const r = await sharePdf(blob, fileName(d));
    if (r === 'downloaded') toast('PDF를 다운로드 폴더에 저장했어요');
  },
  editDoc() {
    const d = S.docs.find((x) => x.id === U.pv.docId);
    const kind = TYPE[d.type].key;
    const draft = JSON.parse(JSON.stringify(d.form));
    if (kind === 'stmt') { draft.rows = draft.rows || []; }
    push({ screen: 'form', kind, draft, editId: d.id, supEdit: false, pv: null });
  },
  togglePaid() { const d = S.docs.find((x) => x.id === U.pv.docId); d.unpaid = !d.unpaid; d.updatedAt = Date.now(); save([d.id]); toast(d.unpaid ? '미입금으로 바꿨어요' : '입금 완료로 바꿨어요'); },
  askDelete() { push({ sheet: { kind: 'confirm', title: '이 서류를 지울까요?', text: '서류 내역과 달력에서 사라지고 되돌릴 수 없어요.', ok: '지우기', action: 'doDelete' } }); },
  doDelete() {
    const d = S.docs.find((x) => x.id === U.pv.docId); d.deleted = true; d.updatedAt = Date.now(); save([d.id]);
    U.sheet = null; history.go(-2); setTimeout(() => toast('서류를 지웠어요'), 300);
  },
  ver(d) { U.pv.ver = d.v === '' ? null : +d.v; render(); },
  openDoc(d) { push({ screen: 'preview', pv: { docId: d.v, from: U.screen === 'tabs' ? 'tabs' : 'history' }, sel: null }); },
  histMode(d) { set({ hist: d.v }); },
  filter(d) { set({ filter: d.v }); },
  hsel(d) { set({ hsel: d.v }); },
  hmonth(d) { let m = U.hm + +d.v, y = U.hy; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } set({ hm: m, hy: y }); },
  month(d) { let m = U.m + +d.v, y = U.y; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } set({ m, y, sel: null }); },
  goToday() { const t = parts(today()); set({ y: t.y, m: t.m, sel: today() }); },
  selDay(d) { push({ sel: d.v }); },
  closeDay() { goBack(); },
  confOnDay() { const date = U.sel; history.replaceState({ app: 1 }, ''); set({ sel: null, screen: 'form', kind: 'conf', draft: newDraft('conf', { date }), editId: null }); },
  payDoc(d) { const x = S.docs.find((y) => y.id === d.v); push({ screen: 'form', kind: 'dep', draft: newDraft('dep', { client: x.client, amount: x.amount }), editId: null }); },
  font(d) { S.prefs.font = d.v; save(); render(); },
  equipAdd() { S.equips.push({ id: uid(), name: '굴삭기', spec: '', no: '', price: 0 }); save(); render(); },
  equipDel(d) { S.equips = S.equips.filter((e) => e.id !== d.v); save(); render(); },
  driverAdd() { const n = (U.newDriver || '').trim(); if (!n) return; if (!S.drivers.includes(n)) S.drivers.push(n); U.newDriver = ''; save(); render(); },
  driverDel(d) { S.drivers = S.drivers.filter((x) => x !== d.v); save(); render(); },
  clientOpen(d) { push({ sub: 'client', clientId: d.v }); },
  siteDel(d) { const c = S.clients.find((x) => x.id === U.clientId); c.sites = c.sites.filter((s) => s !== d.v); save(); render(); },
  clientDel() { push({ sheet: { kind: 'confirm', title: '이 거래처를 지울까요?', text: '이미 보낸 서류는 그대로 남아요.', ok: '지우기', action: 'doClientDel' } }); },
  doClientDel() { S.clients = S.clients.filter((x) => x.id !== U.clientId); save(); U.sheet = null; history.go(-2); },
  stampRemove() { S.stamp = null; save(); render(); },
  async backup() {
    const blob = new Blob([JSON.stringify(Object.assign({ kind: 'jagup-backup', at: new Date().toISOString() }, S))], { type: 'application/json' });
    const name = `작업장부_백업_${today()}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  },
  async login() { try { await sync.signIn(); } catch (e) { toast('로그인하지 못했어요: ' + (e.code || e.message || '')); } },
  async logout() { await sync.signOut(); toast('로그아웃했어요. 이 폰의 기록은 그대로 남아 있어요'); },
  async syncNow() { await sync.flushAll(S); toast('동기화했어요'); },
  async install() { if (!U.installEvt) return; U.installEvt.prompt(); await U.installEvt.userChoice; set({ installEvt: null }); }
};

/* ============ 이벤트 ============ */
function setPath(path, value) {
  const keys = path.split('.');
  let o = keys[0] === 'S' ? S : U;
  for (let i = 1; i < keys.length - 1; i++) o = o[keys[i]];
  const last = keys[keys.length - 1];
  if (keys[0] === 'S' && keys[1] === 'equips' && last === 'price') value = toNum(value);
  o[last] = value;
  if (path === 'U.draft.from' && U.draft && value && (!U.draft.to || U.draft.to < value || U.editId)) U.draft.to = value;
}
root.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = A[el.dataset.a];
  if (fn) { e.preventDefault(); fn(el.dataset, el, e); }
});
root.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset || !el.dataset.f) return;
  let v = el.value;
  if (el.dataset.money) { const n = toNum(v); v = n ? fmt(n) : ''; }
  setPath(el.dataset.f, v);
  if (el.dataset.live && !e.isComposing) { if (el.dataset.money) el.value = v; render(); }
});
root.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.file) return handleFile(el);
  if (!el.dataset || !el.dataset.f) return;
  let v = el.value;
  if (el.dataset.money) { const n = toNum(v); v = n ? fmt(n) : ''; }
  setPath(el.dataset.f, v);
  if (el.dataset.money) el.value = v;
  // 버튼 누름이 씹히지 않도록 여기서는 다시 그리지 않음 (계산이 걸린 칸은 data-live로 즉시 반영)
  if (el.dataset.save || el.dataset.f.startsWith('S.')) save();
  if (el.dataset.f === 'S.prefs.font') render();
});
async function handleFile(el) {
  const file = el.files && el.files[0];
  if (!file) return;
  if (el.dataset.file === 'stamp') {
    S.stamp = await cleanStamp(file); save(); toast('도장을 등록했어요. 모든 서류에 자동으로 찍혀요'); return;
  }
  try {
    const data = JSON.parse(await file.text());
    if (!data.supplier) throw new Error('형식');
    const keep = { started: true };
    S = Object.assign(fresh(), data, keep);
    delete S.kind; delete S.at;
    if (S.supplier.name && S.supplier.reg) S.setupDone = true;
    save(); S.docs.forEach((d) => dirty.docs.add(d.id));
    set({ screen: S.setupDone ? 'tabs' : 'setup', tab: 'home', sub: null });
    toast('설정을 불러왔어요');
  } catch (err) { toast('파일을 읽지 못했어요. 작업장부 백업/설정 파일인지 확인해 주세요'); }
}
// 도장 이미지: 흰 배경을 투명하게, 가장자리 여백 자르기
async function cleanStamp(file) {
  const img = new Image(); img.src = URL.createObjectURL(file); await img.decode();
  const max = 600, sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * sc), h = Math.round(img.naturalHeight * sc);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'); x.drawImage(img, 0, 0, w, h);
  const id = x.getImageData(0, 0, w, h), p = id.data;
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2];
    const light = (r + g + b) / 3, sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (light > 200 && sat < 40) p[i + 3] = 0;
    if (p[i + 3] > 30) { const px = (i / 4) % w, py = Math.floor(i / 4 / w); if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py; }
  }
  x.putImageData(id, 0, 0);
  if (maxX <= minX || maxY <= minY) return cv.toDataURL('image/png');
  const pd = 4, cw = maxX - minX + pd * 2, ch = maxY - minY + pd * 2;
  const out = document.createElement('canvas'); out.width = cw; out.height = ch;
  out.getContext('2d').drawImage(cv, minX - pd, minY - pd, cw, ch, 0, 0, cw, ch);
  return out.toDataURL('image/png');
}

/* ============ 설치 · 동기화 ============ */
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); U.installEvt = e; render(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
sync.init({
  onUser(user) { U.user = user; render(); },
  onState(txt) { U.syncState = txt; if (U.sub === 'account') render(); },
  getState: () => S,
  setState(next) { S = Object.assign(fresh(), next); localStorage.setItem(KEY, JSON.stringify(S)); if (S.setupDone && (U.screen === 'setup')) U.screen = 'tabs'; render(); }
});
history.replaceState({ app: 0 }, '');
render();
window.__app = { S: () => S, U: () => U, A, render };
