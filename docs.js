// 서류 양식 렌더러 + PDF 작성기
// 모든 좌표는 mm 단위. 캔버스 해상도는 PX_PER_MM.
import { fmt, hangul, korDate, diffH } from './util.js';

const PX_PER_MM = 6; // A4 세로 1260 x 1782 px (약 152dpi)
const FONT = '"Noto Sans KR","Noto Sans CJK KR","Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const INK = '#1a1a1a';

class Paper {
  constructor(wMm, hMm) {
    this.w = wMm; this.h = hMm;
    this.c = document.createElement('canvas');
    this.c.width = Math.round(wMm * PX_PER_MM);
    this.c.height = Math.round(hMm * PX_PER_MM);
    this.x = this.c.getContext('2d');
    this.x.scale(PX_PER_MM, PX_PER_MM);
    this.x.fillStyle = '#fff';
    this.x.fillRect(0, 0, wMm, hMm);
    this.color = INK;
  }
  line(x1, y1, x2, y2, lw = 0.25, color) {
    const x = this.x; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2);
    x.lineWidth = lw; x.strokeStyle = color || this.color; x.stroke();
  }
  rect(x, y, w, h, lw = 0.25, color) { this.x.lineWidth = lw; this.x.strokeStyle = color || this.color; this.x.strokeRect(x, y, w, h); }
  fill(x, y, w, h, color) { this.x.fillStyle = color; this.x.fillRect(x, y, w, h); }
  font(pt, bold) { this.x.font = `${bold ? 700 : 400} ${pt * 0.3528}px ${FONT}`; }
  // 텍스트: (x,y)는 기준점. align left/center/right, 세로는 가운데
  text(s, x, y, o = {}) {
    s = s == null ? '' : String(s);
    if (!s) return;
    const ctx = this.x;
    let pt = o.pt || 10;
    this.font(pt, o.bold);
    if (o.maxW) { while (ctx.measureText(s).width > o.maxW && pt > 5) { pt -= 0.5; this.font(pt, o.bold); } }
    ctx.fillStyle = o.color || this.color;
    ctx.textBaseline = 'middle';
    if (o.spacing) {
      const chars = [...s];
      const widths = chars.map((ch) => ctx.measureText(ch).width);
      const total = widths.reduce((a, b) => a + b, 0) + o.spacing * (chars.length - 1);
      let cx = o.align === 'center' ? x - total / 2 : o.align === 'right' ? x - total : x;
      ctx.textAlign = 'left';
      chars.forEach((ch, i) => { ctx.fillText(ch, cx, y); cx += widths[i] + o.spacing; });
      return;
    }
    ctx.textAlign = o.align || 'left';
    ctx.fillText(s, x, y);
  }
  // 칸 안에 글자
  cell(s, x, y, w, h, o = {}) {
    const pad = o.pad == null ? 1.6 : o.pad;
    const tx = o.align === 'center' ? x + w / 2 : o.align === 'right' ? x + w - pad : x + pad;
    this.text(s, tx, y + h / 2 + 0.2, Object.assign({ maxW: w - pad * 2 }, o));
  }
  // 세로로 쓰는 라벨 (공급자, 공급받는자)
  vtext(s, x, y, w, h, o = {}) {
    const chars = [...s];
    const step = h / chars.length;
    chars.forEach((ch, i) => this.text(ch, x + w / 2, y + step * (i + 0.5), Object.assign({ align: 'center' }, o)));
  }
  image(img, x, y, w, h, alpha = 1) {
    if (!img) return;
    this.x.save(); this.x.globalAlpha = alpha; this.x.drawImage(img, x, y, w, h); this.x.restore();
  }
  strokes(lines, x, y, w, h, lw = 0.45) {
    if (!lines || !lines.length) return;
    const ctx = this.x;
    ctx.save(); ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
    lines.forEach((pts) => {
      if (!pts.length) return;
      ctx.beginPath();
      pts.forEach((p, i) => { const px = x + p[0] * w, py = y + p[1] * h; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      if (pts.length === 1) ctx.lineTo(x + pts[0][0] * w + 0.2, y + pts[0][1] * h);
      ctx.stroke();
    });
    ctx.restore();
  }
  circleAround(cx, cy, rx, ry, color) {
    const ctx = this.x; ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.lineWidth = 0.35; ctx.strokeStyle = color || this.color; ctx.stroke(); ctx.restore();
  }
}

function digitCells(p, n, x, y, cw, h, count, o = {}) {
  const s = n ? String(Math.round(n)) : '';
  for (let i = 0; i < count; i++) {
    const ch = s.length >= count - i ? s.charAt(s.length - (count - i)) : '';
    p.cell(ch, x + i * cw, y, cw, h, Object.assign({ align: 'center', pad: 0.3 }, o));
    if (i) p.line(x + i * cw, y, x + i * cw, y + h, 0.15, o.lineColor);
  }
}

function stampAt(p, stamp, cx, cy, size = 13) {
  if (!stamp) return;
  const ratio = stamp.naturalHeight / stamp.naturalWidth || 1;
  p.image(stamp, cx - size / 2, cy - (size * ratio) / 2, size, size * ratio, 0.92);
}

// 공급자/공급받는자 4줄 블록
function partyBlock(p, x, y, w, rowH, label, info, o = {}) {
  const color = o.color;
  const lw = 9, kw = o.kw || 20, nameKw = 12;
  p.rect(x, y, w, rowH * 4, 0.3, color);
  p.line(x + lw, y, x + lw, y + rowH * 4, 0.25, color);
  p.vtext(label, x, y, lw, rowH * 4, { pt: 10, bold: true, color });
  const bx = x + lw, bw = w - lw;
  for (let i = 1; i < 4; i++) p.line(bx, y + rowH * i, x + w, y + rowH * i, 0.2, color);
  p.line(bx + kw, y, bx + kw, y + rowH * 4, 0.2, color);
  const half = (bw - kw - nameKw) / 2;
  // 1: 등록번호
  p.cell(o.regLabel || '등록번호', bx, y, kw, rowH, { pt: 8.5, align: 'center', color });
  p.cell(info.reg, bx + kw, y, bw - kw, rowH, { pt: 12, bold: true, spacing: 0.4, color: INK, align: 'center' });
  // 2: 상호 / 성명
  p.cell(o.nameLabel || '상호', bx, y + rowH, kw, rowH, { pt: 8.5, align: 'center', color });
  p.cell(info.name, bx + kw, y + rowH, half, rowH, { pt: 10.5, bold: true, color: INK });
  p.line(bx + kw + half, y + rowH, bx + kw + half, y + rowH * 2, 0.2, color);
  p.line(bx + kw + half + nameKw, y + rowH, bx + kw + half + nameKw, y + rowH * 2, 0.2, color);
  p.cell(o.ownerLabel || '성명', bx + kw + half, y + rowH, nameKw, rowH, { pt: 8.5, align: 'center', color });
  p.cell(info.owner, bx + kw + half + nameKw, y + rowH, half - 8, rowH, { pt: 10.5, bold: true, color: INK, align: 'center' });
  p.text('(인)', x + w - 4, y + rowH * 1.5 + 0.2, { pt: 7.5, align: 'center', color });
  if (o.stamp) stampAt(p, o.stamp, x + w - 6, y + rowH * 1.5, Math.min(rowH * 1.45, 15));
  // 3: 주소
  p.cell(o.addrLabel || '사업장 주소', bx, y + rowH * 2, kw, rowH, { pt: 8.5, align: 'center', color });
  p.cell(info.addr, bx + kw, y + rowH * 2, bw - kw, rowH, { pt: 9.5, color: INK });
  // 4: 업태 / 종목
  p.cell('업태', bx, y + rowH * 3, kw, rowH, { pt: 8.5, align: 'center', color });
  p.cell(info.biz, bx + kw, y + rowH * 3, half, rowH, { pt: 9.5, color: INK });
  p.line(bx + kw + half, y + rowH * 3, bx + kw + half, y + rowH * 4, 0.2, color);
  p.line(bx + kw + half + nameKw, y + rowH * 3, bx + kw + half + nameKw, y + rowH * 4, 0.2, color);
  p.cell('종목', bx + kw + half, y + rowH * 3, nameKw, rowH, { pt: 8.5, align: 'center', color });
  p.cell(info.item, bx + kw + half + nameKw, y + rowH * 3, half, rowH, { pt: 9.5, color: INK });
}

/* ---------------- 거래명세표 ---------------- */
export function drawStatement(d, ctx) {
  // d: { date, client, rows:[{md,item,spec,qty,price,amt,tax}], supply, tax, total, prev, paid, receiver, book, no }
  const n = d.rows.length;
  const per = n <= 20 ? 20 : 30;
  const pages = [];
  const chunks = [];
  for (let i = 0; i < Math.max(n, 1); i += per) chunks.push(d.rows.slice(i, i + per));
  chunks.forEach((rows, pi) => {
    const p = new Paper(210, 297);
    const L = 15, W = 180;
    let y = 15;
    // 제목줄
    p.rect(L, y, W, 15, 0.4);
    [[0, 12, '권'], [12, 18, d.book || ''], [30, 12, '호'], [42, 18, d.no || '']].forEach(([dx, w, s], i) => {
      p.cell(s, L + dx, y, w, 15, { pt: i % 2 ? 10 : 9.5, align: 'center' });
      p.line(L + dx + w, y, L + dx + w, y + 15, 0.25);
    });
    p.text('거래명세표', L + 60 + 60, y + 7.7, { pt: 22, bold: true, align: 'center', spacing: 6 });
    y += 15;
    // 날짜/귀하 + 공급자
    const infoH = 46;
    p.rect(L, y, W, infoH, 0.4);
    const lw = 70;
    p.line(L + lw, y, L + lw, y + infoH, 0.3);
    p.line(L, y + 12, L + lw, y + 12, 0.2);
    p.line(L, y + 32, L + lw, y + 32, 0.2);
    p.cell(korDate(d.date, true), L, y, lw, 12, { pt: 10.5, align: 'center' });
    p.cell(d.client || '', L, y + 12, lw - 14, 20, { pt: 14, bold: true, align: 'right' });
    p.cell('귀하', L + lw - 14, y + 12, 14, 20, { pt: 11, bold: true, align: 'center' });
    p.cell('아래와 같이 계산합니다.', L, y + 32, lw, 14, { pt: 10, align: 'center' });
    partyBlock(p, L + lw, y, W - lw, infoH / 4, '공급자', d.previewSupplier || ctx.supplier, { stamp: ctx.stamp, kw: 18 });
    y += infoH;
    // 합계금액
    const isLast = pi === chunks.length - 1;
    p.rect(L, y, W, 13, 0.4);
    p.line(L + 22, y, L + 22, y + 13, 0.25);
    p.cell('합계금액', L, y, 22, 13, { pt: 10, bold: true, align: 'center' });
    p.cell(`일금 ${hangul(d.total)}원정  (₩ ${fmt(d.total)})`, L + 22, y, W - 22, 13, { pt: 11.5, bold: true, align: 'center' });
    y += 13;
    // 표
    const cols = [['월일', 14], ['품목', 46], ['규격', 18], ['수량', 14], ['단가', 26], ['공급가액', 34], ['세액', 28]];
    const footTop = 297 - 15 - 22 - (isLast ? 11 : 0);
    const headH = 9;
    p.rect(L, y, W, footTop - y, 0.4);
    p.fill(L + 0.2, y + 0.2, W - 0.4, headH - 0.2, '#f3f3f3');
    let cx = L;
    cols.forEach(([s, w], i) => {
      p.cell(s, cx, y, w, headH, { pt: 9.5, bold: true, align: 'center', spacing: s.length <= 2 ? 3 : 0 });
      if (i < cols.length - 1) p.line(cx + w, y, cx + w, footTop, 0.2);
      cx += w;
    });
    p.line(L, y + headH, L + W, y + headH, 0.3);
    const rowH = (footTop - y - headH) / per;
    const pt = per === 20 ? 11 : 9;
    for (let i = 0; i < per; i++) {
      const ry = y + headH + rowH * i;
      if (i) p.line(L, ry, L + W, ry, 0.12);
      const r = rows[i];
      if (!r) continue;
      let x = L;
      const vals = [[r.md, 'center'], [r.item, 'left'], [r.spec, 'center'], [r.qtyLabel ?? r.qty, 'center'], [fmt(r.price), 'right'], [fmt(r.amt), 'right'], [fmt(r.tax), 'right']];
      vals.forEach(([v, a], k) => { p.cell(v, x, ry, cols[k][1], rowH, { pt, align: a }); x += cols[k][1]; });
    }
    // Preview controls use the same millimetre coordinates as the printed form.
    p.targets = [
      ['book','권',27,15,18,15],['no','호',57,15,18,15],['total','합계금액',37,76,158,13],
      ['date','작성일',15,30,70,12],['client','거래처',15,42,56,20],
      ['reg','등록번호',112,30,83,11.5],['name','상호',112,41.5,35.5,11.5],
      ['owner','성명',159.5,41.5,27.5,11.5],['addr','주소',112,53,83,11.5],
      ['biz','업태',112,64.5,35.5,11.5],['business','종목',159.5,64.5,35.5,11.5],
      ...rows.flatMap((r,i)=>cols.map(([label,width],k)=>[
        'row',(pi*per+i+1)+'행 '+label,
        L+cols.slice(0,k).reduce((sum,c)=>sum+c[1],0),y+headH+i*rowH,
        width,rowH,pi*per+i,['md','item','spec','qtyLabel','price','amt','tax'][k]
      ]))
    ];
    y = footTop;
    if (isLast) {
      p.targets.push(['supply','공급가액 합계',133,249,34,11],['tax','세액 합계',167,249,28,11],
        ['total','합계',129,260,66,11],['balance','잔금',99,271,36,11],['prev','전잔액',39,260,66,11],['paid','입금',39,271,36,11],['receiver','인수자',159,271,28,11]);
      // Continue the five blank columns. Only the two money columns contain totals.
      p.rect(L,y,W,11,0.4);
      let x=L;
      cols.forEach(([,width],k)=>{
        if(k) p.line(x,y,x,y+11,0.2);
        if(k>=5){
          p.cell('총 '+fmt(k===5?d.supply:d.tax)+'원',x,y,width,11,{pt:10,bold:true,align:'right'});
        }
        x+=width;
      });
      y+=11;
    }
    p.rect(L, y, W, 22, 0.4);
    p.line(L, y + 11, L + W, y + 11, 0.25);
    const k1 = 24, half = W / 2;
    p.line(L + half, y, L + half, y + 11, 0.25);
    p.line(L + k1, y, L + k1, y + 22, 0.2);
    p.line(L + half + k1, y, L + half + k1, y + 11, 0.2);
    p.cell('전잔액', L, y, k1, 11, { pt: 10, bold: true, align: 'center' });
    p.cell('합　계', L + half, y, k1, 11, { pt: 10, bold: true, align: 'center' });
    if (isLast) {
      p.cell(fmt(d.prev), L + k1, y, half - k1, 11, { pt: 11, align: 'right' });
      p.cell(fmt(d.total), L + half + k1, y, half - k1, 11, { pt: 11, bold: true, align: 'right' });
    } else {
      p.cell('다음 장에 계속', L + k1, y, W - k1, 11, { pt: 9.5, align: 'center', color: '#777' });
    }
    // 입금 / 잔금 / 인수자
    const w3 = (W - k1 * 3) / 3;
    p.cell('입　금', L, y + 11, k1, 11, { pt: 10, bold: true, align: 'center' });
    p.line(L + k1 + w3, y + 11, L + k1 + w3, y + 22, 0.2);
    p.line(L + k1 * 2 + w3, y + 11, L + k1 * 2 + w3, y + 22, 0.2);
    p.cell('잔　금', L + k1 + w3, y + 11, k1, 11, { pt: 10, bold: true, align: 'center' });
    p.line(L + k1 * 2 + w3 * 2, y + 11, L + k1 * 2 + w3 * 2, y + 22, 0.2);
    p.line(L + k1 * 3 + w3 * 2, y + 11, L + k1 * 3 + w3 * 2, y + 22, 0.2);
    p.cell('인수자', L + k1 * 2 + w3 * 2, y + 11, k1, 11, { pt: 10, bold: true, align: 'center' });
    p.text('(인)', L + W - 4, y + 16.7, { pt: 8, align: 'center' });
    if (isLast) {
      p.cell(d.paid ? fmt(d.paid) : '', L + k1, y + 11, w3, 11, { pt: 11, align: 'right' });
      p.cell(fmt(d.balance ?? (d.prev + d.total - (d.paid || 0))), L + k1 * 2 + w3, y + 11, w3, 11, { pt: 11, bold: true, align: 'right' });
      p.cell(d.receiver || '', L + k1 * 3 + w3 * 2, y + 11, w3 - 8, 11, { pt: 10.5, align: 'center' });
    }
    if (chunks.length > 1) p.text(`${pi + 1} / ${chunks.length}`, 105, 290, { pt: 8, align: 'center', color: '#777' });
    pages.push(p);
  });
  return pages;
}

/* ---------------- 세금계산서 ---------------- */
export function drawTaxInvoice(d, ctx) {
  // d: { date, buyer{reg,name,owner,addr,biz,item}, rows(≤4), supply, tax, total, pay, receipt, note, book, no, serial }
  const copies = [['공급자 보관용', '#c0392b'], ['공급받는자 보관용', '#24489a']];
  return copies.map(([title, color]) => {
    const p = new Paper(297, 210);
    p.color = color;
    const L = 12, W = 273;
    p.text('[별지 제11호 서식]', L, 9, { pt: 8.5, color });
    p.text(title === '공급자 보관용' ? '(적색)' : '(청색)', L + W, 9, { pt: 8.5, align: 'right', color });
    let y = 12;
    // 제목
    p.rect(L, y, W, 18, 0.5);
    p.text('세금계산서', L + 60, y + 9.2, { pt: 24, bold: true, align: 'center', spacing: 4, color });
    p.text(`(${title})`, L + 112, y + 10.5, { pt: 10, color });
    const bx = L + 170;
    p.line(bx, y, bx, y + 18, 0.3);
    p.line(bx, y + 9, L + W, y + 9, 0.2);
    p.cell('책 번 호', bx, y, 24, 9, { pt: 9, align: 'center' });
    p.cell('일련번호', bx, y + 9, 24, 9, { pt: 9, align: 'center' });
    p.line(bx + 24, y, bx + 24, y + 18, 0.2);
    const rw = W - 194;
    p.cell(`${d.book || ''}  권`, bx + 24, y, rw / 2, 9, { pt: 9.5, align: 'right', color: INK });
    p.cell(`${d.no || ''}  호`, bx + 24 + rw / 2, y, rw / 2, 9, { pt: 9.5, align: 'right', color: INK });
    p.cell(d.serial || '', bx + 24, y + 9, rw, 9, { pt: 9.5, align: 'center', color: INK, spacing: 1 });
    y += 18;
    // 공급자 / 공급받는자
    const rowH = 11;
    partyBlock(p, L, y, W / 2, rowH, '공급자', ctx.supplier, { color, stamp: ctx.stamp, nameLabel: '상호(법인명)', ownerLabel: '성명', kw: 22 });
    partyBlock(p, L + W / 2, y, W / 2, rowH, '공급받는자', d.buyer || {}, { color, nameLabel: '상호(법인명)', ownerLabel: '성명', kw: 22 });
    y += rowH * 4;
    // 작성 / 공급가액 / 세액 / 비고
    const dc = 7;
    const cols = { yr: 14, mo: 9, dy: 9, blank: 12 };
    const supW = dc * 11, taxW = dc * 10;
    const noteW = W - cols.yr - cols.mo - cols.dy - cols.blank - supW - taxW;
    p.rect(L, y, W, 26, 0.4);
    const x0 = L, xS = L + cols.yr + cols.mo + cols.dy, xSup = xS + cols.blank, xTax = xSup + supW, xNote = xTax + taxW;
    p.line(L, y + 8, xNote, y + 8, 0.2);
    p.line(L, y + 15, L + W, y + 15, 0.2);
    [xS, xTax, xNote].forEach((x) => p.line(x, y, x, y + 26, 0.3));
    p.line(xSup, y + 8, xSup, y + 26, 0.2);
    p.line(x0 + cols.yr, y + 8, x0 + cols.yr, y + 26, 0.2);
    p.line(x0 + cols.yr + cols.mo, y + 8, x0 + cols.yr + cols.mo, y + 26, 0.2);
    p.cell('작　성', x0, y, xS - x0, 8, { pt: 9.5, bold: true, align: 'center' });
    p.cell('공　급　가　액', xS, y, supW + cols.blank, 8, { pt: 9.5, bold: true, align: 'center' });
    p.cell('세　　액', xTax, y, taxW, 8, { pt: 9.5, bold: true, align: 'center' });
    p.cell('비 고', xNote, y, noteW, 15, { pt: 9.5, bold: true, align: 'center' });
    p.cell('년', x0, y + 8, cols.yr, 7, { pt: 8.5, align: 'center' });
    p.cell('월', x0 + cols.yr, y + 8, cols.mo, 7, { pt: 8.5, align: 'center' });
    p.cell('일', x0 + cols.yr + cols.mo, y + 8, cols.dy, 7, { pt: 8.5, align: 'center' });
    p.cell('공란수', xS, y + 8, cols.blank, 7, { pt: 7.5, align: 'center' });
    const units11 = ['백', '십', '억', '천', '백', '십', '만', '천', '백', '십', '일'];
    const units10 = units11.slice(1);
    units11.forEach((u, i) => { p.cell(u, xSup + i * dc, y + 8, dc, 7, { pt: 8, align: 'center', pad: 0.2 }); if (i) p.line(xSup + i * dc, y + 8, xSup + i * dc, y + 26, 0.12); });
    units10.forEach((u, i) => { p.cell(u, xTax + i * dc, y + 8, dc, 7, { pt: 8, align: 'center', pad: 0.2 }); if (i) p.line(xTax + i * dc, y + 8, xTax + i * dc, y + 26, 0.12); });
    const [yy, mm, ddd] = String(d.date || '').split('-');
    p.cell(yy, x0, y + 15, cols.yr, 11, { pt: 10, align: 'center', color: INK });
    p.cell(String(Number(mm) || ''), x0 + cols.yr, y + 15, cols.mo, 11, { pt: 10, align: 'center', color: INK });
    p.cell(String(Number(ddd) || ''), x0 + cols.yr + cols.mo, y + 15, cols.dy, 11, { pt: 10, align: 'center', color: INK });
    p.cell(String(d.supply ? 11 - String(Math.round(d.supply)).length : ''), xS, y + 15, cols.blank, 11, { pt: 10, align: 'center', color: INK });
    digitCells(p, d.supply, xSup, y + 15, dc, 11, 11, { pt: 11, bold: true, color: INK, lineColor: color });
    digitCells(p, d.tax, xTax, y + 15, dc, 11, 10, { pt: 11, bold: true, color: INK, lineColor: color });
    p.cell(d.note || '', xNote, y + 15, noteW, 11, { pt: 9, color: INK });
    y += 26;
    // 품목
    const ic = [['월', 9], ['일', 9], ['품　　　목', 72], ['규격', 24], ['수량', 18], ['단　가', 34], ['공 급 가 액', 44], ['세　액', 36]];
    const used = ic.reduce((a, c) => a + c[1], 0);
    ic.push(['비고', W - used]);
    p.rect(L, y, W, 8 + 4 * 10, 0.4);
    let cx = L;
    ic.forEach(([s, w], i) => {
      p.cell(s, cx, y, w, 8, { pt: 9, bold: true, align: 'center' });
      if (i < ic.length - 1) p.line(cx + w, y, cx + w, y + 48, 0.2);
      cx += w;
    });
    p.line(L, y + 8, L + W, y + 8, 0.3);
    for (let i = 0; i < 4; i++) {
      const ry = y + 8 + i * 10;
      if (i) p.line(L, ry, L + W, ry, 0.15);
      const r = d.rows[i];
      if (!r) continue;
      const [m, dd] = String(r.md || '').split('/');
      const vals = [[m || '', 'center'], [dd || '', 'center'], [r.item, 'left'], [r.spec, 'center'], [r.qty, 'center'], [fmt(r.price), 'right'], [fmt(r.amt), 'right'], [fmt(r.tax), 'right'], ['', 'left']];
      let x = L;
      vals.forEach(([v, a], k) => { p.cell(v, x, ry, ic[k][1], 10, { pt: 10.5, align: a, color: INK }); x += ic[k][1]; });
    }
    y += 48;
    // 합계 / 결제
    const pc = [['합 계 금 액', 52], ['현　금', 42], ['수　표', 42], ['어　음', 42], ['외상미수금', 45]];
    const lastW = W - pc.reduce((a, c) => a + c[1], 0);
    p.rect(L, y, W, 22, 0.5);
    cx = L;
    pc.forEach(([s, w]) => {
      p.cell(s, cx, y, w, 8, { pt: 9, bold: true, align: 'center' });
      p.line(cx + w, y, cx + w, y + 22, 0.25);
      cx += w;
    });
    p.line(L, y + 8, cx, y + 8, 0.25);
    const payIdx = { '현금': 1, '수표': 2, '어음': 3, '외상미수금': 4 }[d.pay];
    p.cell(fmt(d.total), L, y + 8, pc[0][1], 14, { pt: 12, bold: true, align: 'right', color: INK });
    if (payIdx) {
      let px = L; for (let i = 0; i < payIdx; i++) px += pc[i][1];
      p.cell(fmt(d.total), px, y + 8, pc[payIdx][1], 14, { pt: 11.5, align: 'right', color: INK });
    }
    p.text('이 금액을', cx + 14, y + 11, { pt: 10.5, align: 'center' });
    p.text('영수', cx + 32, y + 6.5, { pt: 10.5, align: 'center', bold: d.receipt === '영수' });
    p.text('청구', cx + 32, y + 15.5, { pt: 10.5, align: 'center', bold: d.receipt === '청구' });
    p.circleAround(cx + 32, d.receipt === '영수' ? y + 6.5 : y + 15.5, 5, 3.4, INK);
    p.text('함.', cx + 46, y + 11, { pt: 10.5, align: 'center' });
    return p;
  });
}

/* ---------------- 입금표 ---------------- */
export function drawDeposit(d, ctx) {
  // d: { no, date, client, total, supply, tax, memo }
  const p = new Paper(210, 297);
  const L = 15, W = 180;
  let y = 15;
  p.rect(L, y, W, 30, 0.5);
  p.text('No.', L + 4, y + 7, { pt: 11, bold: true });
  p.text(d.no || '', L + 14, y + 7, { pt: 11 });
  p.line(L + 12, y + 9.5, L + 45, y + 9.5, 0.2);
  p.text('입금표', L + 98, y + 9, { pt: 26, bold: true, align: 'center', spacing: 10 });
  p.text('(공급받는자', L + W - 4, y + 6.5, { pt: 8.5, align: 'right' });
  p.text('보 관 용)', L + W - 4, y + 11, { pt: 8.5, align: 'right' });
  p.text(`${d.client || ''}  귀하`, L + W - 6, y + 22.5, { pt: 15, bold: true, align: 'right' });
  y += 30;
  partyBlock(p, L, y, W, 12, '공급자', ctx.supplier, { stamp: ctx.stamp, regLabel: '사업자등록번호', addrLabel: '사업장 소재지', kw: 30 });
  y += 48;
  // 작성일 / 금액 / 세액
  const lw = 28, dc = 8.4, sw = 12 + dc * 9, tw = W - lw - sw;
  const tc = tw / 8;
  p.rect(L, y, W, 32, 0.4);
  p.line(L + lw, y, L + lw, y + 32, 0.3);
  p.line(L + lw + sw, y, L + lw + sw, y + 32, 0.3);
  p.line(L, y + 8, L + W, y + 8, 0.25);
  p.cell('작성일', L, y, lw, 8, { pt: 10, bold: true, align: 'center' });
  p.cell('금　　액', L + lw, y, sw, 8, { pt: 10, bold: true, align: 'center', spacing: 2 });
  p.cell('세　　액', L + lw + sw, y, tw, 8, { pt: 10, bold: true, align: 'center', spacing: 2 });
  const [yy, mm, dd] = String(d.date || '').split('-');
  [['년', yy], ['월', String(Number(mm) || '')], ['일', String(Number(dd) || '')]].forEach(([u, v], i) => {
    const ry = y + 8 + i * 8;
    if (i) p.line(L, ry, L + lw, ry, 0.15);
    p.cell(v, L, ry, lw - 8, 8, { pt: 10.5, align: 'right' });
    p.cell(u, L + lw - 8, ry, 8, 8, { pt: 9, align: 'center' });
  });
  p.line(L + lw, y + 16, L + W, y + 16, 0.2);
  p.cell('공란수', L + lw, y + 8, 12, 8, { pt: 7.5, align: 'center' });
  p.line(L + lw + 12, y + 8, L + lw + 12, y + 32, 0.2);
  ['억', '천', '백', '십', '만', '천', '백', '십', '일'].forEach((u, i) => { p.cell(u, L + lw + 12 + i * dc, y + 8, dc, 8, { pt: 8.5, align: 'center', pad: 0.2 }); if (i) p.line(L + lw + 12 + i * dc, y + 8, L + lw + 12 + i * dc, y + 32, 0.12); });
  ['천', '백', '십', '만', '천', '백', '십', '일'].forEach((u, i) => { p.cell(u, L + lw + sw + i * tc, y + 8, tc, 8, { pt: 8.5, align: 'center', pad: 0.2 }); if (i) p.line(L + lw + sw + i * tc, y + 8, L + lw + sw + i * tc, y + 32, 0.12); });
  p.cell(String(d.supply ? 9 - String(Math.round(d.supply)).length : ''), L + lw, y + 16, 12, 16, { pt: 11, align: 'center' });
  digitCells(p, d.supply, L + lw + 12, y + 16, dc, 16, 9, { pt: 13, bold: true });
  digitCells(p, d.tax, L + lw + sw, y + 16, tc, 16, 8, { pt: 13, bold: true });
  y += 32;
  // 합계
  const hw = 40, hc = (W - hw) / 10;
  p.rect(L, y, W, 24, 0.5);
  p.line(L + hw, y, L + hw, y + 24, 0.3);
  p.line(L + hw, y + 8, L + W, y + 8, 0.2);
  p.cell('합　　계', L, y, hw, 24, { pt: 12, bold: true, align: 'center' });
  ['십', '억', '천', '백', '십', '만', '천', '백', '십', '일'].forEach((u, i) => { p.cell(u, L + hw + i * hc, y, hc, 8, { pt: 9.5, align: 'center', pad: 0.2 }); if (i) p.line(L + hw + i * hc, y, L + hw + i * hc, y + 24, 0.15); });
  digitCells(p, d.total, L + hw, y + 8, hc, 16, 10, { pt: 15, bold: true });
  y += 24;
  // 내용 / 영수자
  p.rect(L, y, W, 40, 0.5);
  p.line(L, y + 10, L + W, y + 10, 0.15);
  p.line(L, y + 20, L + W, y + 20, 0.15);
  p.line(L, y + 30, L + W, y + 30, 0.2);
  p.text('내　용', L + 4, y + 5.2, { pt: 10.5, bold: true });
  p.text(d.memo || '', L + 24, y + 5.2, { pt: 11 });
  p.text(`영수자 :  ${ctx.supplier.owner || ''}`, L + 112, y + 25.2, { pt: 11.5, bold: true });
  p.text('(인)', L + W - 8, y + 25.2, { pt: 9, align: 'center' });
  stampAt(p, ctx.stamp, L + W - 10, y + 25, 15);
  p.text('위의 금액을 정히 영수함.', L + W / 2, y + 35.2, { pt: 12, align: 'center', spacing: 1 });
  return [p];
}

/* ---------------- 임대사용 확인서 ---------------- */
export function drawConfirmation(d, ctx) {
  // d: { dates:[], client, phone, site, equip, equipNo, driver, times:[{kind,start,end,memo}], etc, signer, sig }
  const f = ctx.footer || {};
  return d.dates.map((date) => {
    const p = new Paper(210, 297);
    const L = 15, W = 180;
    p.text('건설기계(임대사용)확인서', 105, 24, { pt: 24, bold: true, align: 'center', spacing: 1 });
    p.line(40, 32, 170, 32, 0.5); p.line(40, 33.3, 170, 33.3, 0.5);
    const [yy, mm, dd] = String(date).split('-');
    p.text('(공급받는자용)', L, 44, { pt: 12, bold: true });
    p.text(`${yy} 년   ${Number(mm)} 월   ${Number(dd)} 일`, L + W, 44, { pt: 12, align: 'right' });
    p.line(L, 49, L + W, 49, 0.35);
    p.text('장 비 명 :', L, 57, { pt: 12, bold: true }); p.text(d.equip || '', L + 24, 57, { pt: 12 });
    p.text('중기번호 :', L + 95, 57, { pt: 12, bold: true }); p.text(d.equipNo || '', L + 120, 57, { pt: 12 });
    p.line(L, 62, L + W, 62, 0.35);
    p.text('기 사 명 :', L, 70, { pt: 12, bold: true }); p.text(d.driver || '', L + 24, 70, { pt: 12 });
    p.text('현 장 명 :', L + 95, 70, { pt: 12, bold: true }); p.text(d.site || '', L + 120, 70, { pt: 12, maxW: 58 });
    p.line(L, 75, L + W, 75, 0.35);
    p.text('작업 내용 및 사용금액', 105, 85, { pt: 15, bold: true, align: 'center', spacing: 1 });
    // 표
    let y = 91;
    const cols = [['구분', 18], ['시　　작', 42], ['종　　료', 42], ['계', 38], ['내　　역', 40]];
    p.rect(L, y, W, 10 + 36 + 11, 0.6);
    let cx = L;
    cols.forEach(([s, w], i) => { p.cell(s, cx, y, w, 10, { pt: 11, bold: true, align: 'center' }); if (i < cols.length - 1) p.line(cx + w, y, cx + w, y + 46, 0.3); cx += w; });
    p.line(L, y + 10, L + W, y + 10, 0.35);
    let totalH = 0;
    ['오전', '오후', '야간'].forEach((k, i) => {
      const ry = y + 10 + i * 12;
      p.line(L, ry + 12, L + W, ry + 12, 0.3);
      p.cell(k, L, ry, 18, 12, { pt: 11, bold: true, align: 'center' });
      const ts = (d.times || []).filter((t) => t.kind === k);
      if (!ts.length) return;
      const h = ts.reduce((a, t) => a + diffH(t.start, t.end), 0);
      totalH += h;
      p.cell(ts.map((t) => t.start).join(', '), L + 18, ry, 42, 12, { pt: 11.5, align: 'center' });
      p.cell(ts.map((t) => t.end).join(', '), L + 60, ry, 42, 12, { pt: 11.5, align: 'center' });
      p.cell(h ? `${h} 시간` : '', L + 102, ry, 38, 12, { pt: 11.5, align: 'center' });
      p.cell(ts.map((t) => t.memo).filter(Boolean).join(', '), L + 140, ry, 40, 12, { pt: 10 });
    });
    const fy = y + 46;
    p.line(L + 32, fy, L + 32, fy + 11, 0.3);
    p.line(L + 102, fy, L + 102, fy + 11, 0.3);
    p.line(L + 120, fy, L + 120, fy + 11, 0.3);
    p.cell('작업시간계', L, fy, 32, 11, { pt: 10.5, bold: true, align: 'center' });
    p.cell(totalH ? String(totalH) : '', L + 32, fy, 56, 11, { pt: 12, bold: true, align: 'right' });
    p.cell('시간', L + 88, fy, 14, 11, { pt: 10.5, bold: true, align: 'center' });
    p.cell('기타', L + 102, fy, 18, 11, { pt: 10.5, bold: true, align: 'center' });
    p.cell(d.etc || '', L + 120, fy, 60, 11, { pt: 10 });
    y = fy + 11;
    p.text('위와 같이 사용하였음을 정히 확인함.', 105, y + 9, { pt: 12.5, align: 'center', spacing: 1 });
    y += 22;
    p.text('사용회사명 :', L, y, { pt: 13, bold: true }); p.text(d.client || '', L + 30, y, { pt: 13 });
    p.text('전화번호 :', L + 100, y, { pt: 13, bold: true }); p.text(d.phone || '', L + 124, y, { pt: 13 });
    p.line(L, y + 5, L + W, y + 5, 0.35);
    y += 15;
    p.text('확인자성명 :', L, y, { pt: 13, bold: true }); p.text(d.signer || '', L + 30, y, { pt: 13 });
    p.strokes(d.sig, L + 70, y - 8, 52, 16);
    p.text('(인)', L + 130, y, { pt: 11, align: 'center' });
    p.line(L, y + 6, L + W, y + 6, 0.35);
    y += 13;
    (f.notes || []).forEach((t, i) => p.text(t, L, y + i * 6.2, { pt: 9.5, maxW: W }));
    y += 6.2 * Math.max((f.notes || []).length, 1) + 8;
    // 하단 업체 정보 + 공사안내
    p.text(f.name || ctx.supplier.name || '', L + 40, y + 9, { pt: 26, bold: true, align: 'center', spacing: 4, maxW: 88 });
    if (f.tel) p.text(`TEL : ${f.tel}`, L + 40, y + 22, { pt: 14, bold: true, align: 'center' });
    if (f.formNote) p.text(f.formNote, L, y + 32, { pt: 8.5, maxW: 95 });
    const guide = (f.guide || []).filter(Boolean);
    if (guide.length) {
      const gx = L + 100, gw = 80, gh = 10 + guide.length * 7;
      p.rect(gx, y, gw, gh, 0.35);
      p.fill(gx + 3, y + 2.5, 22, 6, '#333');
      p.text('공사안내', gx + 14, y + 5.7, { pt: 9.5, bold: true, align: 'center', color: '#fff' });
      guide.forEach((g, i) => p.text('◆ ' + g, gx + 3, y + 13 + i * 7, { pt: 10.5, maxW: gw - 6 }));
    }
    return p;
  });
}

/* ---------------- PDF 작성 ---------------- */
function toBlob(canvas, q) { return new Promise((res) => canvas.toBlob(res, 'image/jpeg', q)); }

export async function pagesToPdf(papers) {
  const enc = new TextEncoder();
  const chunks = []; let len = 0; const offsets = [];
  const push = (b) => { const u = typeof b === 'string' ? enc.encode(b) : b; chunks.push(u); len += u.length; };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const n = papers.length;
  // 객체 번호: 1 catalog, 2 pages, 페이지 i: 3+3i page, 4+3i content, 5+3i image
  const kids = papers.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  const obj = (num, body) => { offsets[num] = len; push(`${num} 0 obj\n`); body(); push('\nendobj\n'); };
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  for (let i = 0; i < n; i++) {
    const pp = papers[i];
    const wPt = (pp.w / 25.4) * 72, hPt = (pp.h / 25.4) * 72;
    const blob = await toBlob(pp.c, 0.9);
    const jpg = new Uint8Array(await blob.arrayBuffer());
    const content = `q ${wPt.toFixed(2)} 0 0 ${hPt.toFixed(2)} 0 0 cm /Im0 Do Q`;
    obj(3 + i * 3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt.toFixed(2)} ${hPt.toFixed(2)}] /Resources << /XObject << /Im0 ${5 + i * 3} 0 R >> >> /Contents ${4 + i * 3} 0 R >>`));
    obj(4 + i * 3, () => { push(`<< /Length ${content.length} >>\nstream\n`); push(content); push('\nendstream'); });
    obj(5 + i * 3, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${pp.c.width} /Height ${pp.c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
      push(jpg); push('\nendstream');
    });
  }
  const total = 3 + n * 3;
  const xref = len;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) x += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  push(x);
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}

export function drawDoc(type, data, ctx) {
  if (type === '거래명세표') return drawStatement(data, ctx);
  if (type === '세금계산서') return drawTaxInvoice(data, ctx);
  if (type === '입금표') return drawDeposit(data, ctx);
  return drawConfirmation(data, ctx);
}
