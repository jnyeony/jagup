// 구글 로그인 + Firestore 동기화 (Firebase 설정이 있을 때만 동작)
import cfg from './firebase-config.js';

const V = '10.12.2';
let fb = null; // { auth, db, m: modules }
let user = null;
let hooks = {};
let timer = null;
let pending = null;

export const configured = () => !!(cfg && cfg.apiKey && cfg.projectId);

async function boot() {
  if (fb || !configured()) return fb;
  const [app, auth, fs] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)
  ]);
  const a = app.initializeApp(cfg);
  fb = { auth: auth.getAuth(a), db: fs.getFirestore(a), A: auth, F: fs };
  return fb;
}

export async function init(h) {
  hooks = h;
  if (!configured()) return;
  try {
    await boot();
    try { await fb.A.getRedirectResult(fb.auth); } catch (e) { /* 무시 */ }
    fb.A.onAuthStateChanged(fb.auth, async (u) => {
      user = u ? { uid: u.uid, email: u.email, displayName: u.displayName } : null;
      hooks.onUser(user);
      if (user) await pullAndMerge();
    });
  } catch (e) { hooks.onState('구글 서비스에 연결하지 못했어요 (인터넷 확인)'); }
}

export async function signIn() {
  await boot();
  const p = new fb.A.GoogleAuthProvider();
  try { await fb.A.signInWithPopup(fb.auth, p); }
  catch (e) {
    if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await fb.A.signInWithRedirect(fb.auth, p);
    else throw e;
  }
}
export async function signOut() { if (fb) await fb.A.signOut(fb.auth); }

function settingsOf(S) { const o = Object.assign({}, S); delete o.docs; return o; }

async function pullAndMerge() {
  const { F, db } = fb;
  hooks.onState('기록을 불러오는 중…');
  try {
    const local = hooks.getState();
    const uref = F.doc(db, 'users', user.uid);
    const snap = await F.getDoc(uref);
    const docsSnap = await F.getDocs(F.collection(db, 'users', user.uid, 'docs'));
    const remoteDocs = {};
    docsSnap.forEach((d) => { try { remoteDocs[d.id] = JSON.parse(d.data().json); } catch (e) { /* 무시 */ } });
    let settings = settingsOf(local);
    if (snap.exists()) {
      const rs = JSON.parse(snap.data().json || '{}');
      if ((rs.updatedAt || 0) > (local.updatedAt || 0) || !local.setupDone) settings = Object.assign({}, rs, { started: true });
    }
    const byId = {};
    local.docs.forEach((d) => { byId[d.id] = d; });
    Object.values(remoteDocs).forEach((d) => { if (!byId[d.id] || (d.updatedAt || 0) > (byId[d.id].updatedAt || 0)) byId[d.id] = d; });
    const merged = Object.assign({}, settings, { docs: Object.values(byId) });
    hooks.setState(merged);
    // 로컬에만 있거나 더 최신인 것 올리기
    const up = merged.docs.filter((d) => !remoteDocs[d.id] || (d.updatedAt || 0) > (remoteDocs[d.id].updatedAt || 0));
    await write(merged, true, up);
    hooks.onState('구글 계정에 저장돼 있어요');
  } catch (e) { hooks.onState('동기화하지 못했어요: ' + (e.code || e.message)); }
}

async function write(S, settings, docs) {
  const { F, db } = fb;
  const batchSize = 400;
  if (settings) await F.setDoc(F.doc(db, 'users', user.uid), { json: JSON.stringify(settingsOf(S)), updatedAt: S.updatedAt || Date.now() });
  for (let i = 0; i < docs.length; i += batchSize) {
    const b = F.writeBatch(db);
    docs.slice(i, i + batchSize).forEach((d) => b.set(F.doc(db, 'users', user.uid, 'docs', d.id), { json: JSON.stringify(d), updatedAt: d.updatedAt || 0 }));
    await b.commit();
  }
}

// 저장할 때마다 불림. 2초 모아서 올림
export function queue(S, dirty) {
  pending = { S, dirty };
  if (!user || !fb) return;
  clearTimeout(timer);
  timer = setTimeout(flush, 2000);
}
async function flush() {
  if (!pending || !user) return;
  const { S, dirty } = pending;
  const ids = [...dirty.docs];
  const settings = dirty.settings;
  dirty.docs.clear(); dirty.settings = false;
  try {
    await write(S, settings, S.docs.filter((d) => ids.includes(d.id)));
    hooks.onState('구글 계정에 저장했어요 · ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) {
    ids.forEach((id) => dirty.docs.add(id)); if (settings) dirty.settings = true;
    hooks.onState('인터넷이 연결되면 다시 저장할게요');
  }
}
export async function flushAll(S) { if (!user) return; await write(S, true, S.docs); hooks.onState('구글 계정에 저장했어요'); }
window.addEventListener('online', () => { if (pending) flush(); });
