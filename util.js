export const WD = '일월화수목금토';
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const parts = (s) => { const a = String(s || '').split('-').map(Number); return { y: a[0], m: a[1], d: a[2] }; };
export const dow = (s) => { const p = parts(s); return new Date(p.y, p.m - 1, p.d).getDay(); };
export const today = () => { const t = new Date(); return ymd(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
export const dayLabel = (s) => { const p = parts(s); return `${p.m}월 ${p.d}일 (${WD[dow(s)]})`; };
export const korDate = (s) => { const p = parts(s); return p.y ? `${p.y}년  ${p.m}월  ${p.d}일` : ''; };
export const md = (s) => { const p = parts(s); return `${p.m}/${p.d}`; };
export const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR');
export const toNum = (v) => parseInt(String(v == null ? '' : v).replace(/[^0-9]/g, ''), 10) || 0;
export const toMin = (t) => { const a = String(t || '').split(':').map(Number); return a[0] * 60 + (a[1] || 0); };
export const diffH = (a, b) => { if (!a || !b) return 0; let d = toMin(b) - toMin(a); if (d < 0) d += 1440; return Math.round(d / 30) / 2; };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function hangul(n) {
  n = Math.round(Number(n) || 0);
  if (!n) return '영';
  const d = '영일이삼사오육칠팔구', s = ['', '십', '백', '천'], b = ['', '만', '억', '조'];
  let out = '', i = 0;
  while (n > 0) {
    const chunk = n % 10000;
    if (chunk) {
      let c = '', x = chunk, j = 0;
      while (x > 0) { const dg = x % 10; if (dg) c = d[dg] + s[j] + c; x = Math.floor(x / 10); j++; }
      out = c + b[i] + out;
    }
    n = Math.floor(n / 10000); i++;
  }
  return out;
}
export function rangeDays(from, to) {
  const out = [];
  if (!from || !to || to < from) return out;
  const a = parts(from), b = parts(to);
  const d = new Date(a.y, a.m - 1, a.d), e = new Date(b.y, b.m - 1, b.d);
  while (d <= e && out.length < 62) { out.push(ymd(d.getFullYear(), d.getMonth() + 1, d.getDate())); d.setDate(d.getDate() + 1); }
  return out;
}
