// Reads a Notion export (the .zip, or its .csv files) or this app's own backup, in the browser.
import { unzipSync, strFromU8 } from './libs.js';

const T = v => String(v ?? '').trim();
export const money = v => { const s = T(v).replace('−', '-').replace(/[^\d.\-]/g, ''); return s === '' || !isFinite(+s) ? null : +s; };
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
export function day(v) {
  const s = T(v).split('→')[0].trim(); let m, y, o, d;
  if ((m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/))) [, y, o, d] = m;
  else if ((m = s.match(/^([A-Za-z]{3})[a-z]* (\d{1,2}), (\d{4})/))) [, o, d, y] = m, o = MON.indexOf(o.toLowerCase()) + 1;
  else if ((m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]*,? (\d{4})/))) [, d, o, y] = m, o = MON.indexOf(o.toLowerCase()) + 1;
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) { [, d, o, y] = m; if (+o > 12) [d, o] = [o, d]; }
  if (!y || !(+o >= 1 && +o <= 12) || !(+d >= 1 && +d <= 31)) return null;
  return y + '-' + String(+o).padStart(2, '0') + '-' + String(+d).padStart(2, '0');
}
export function csv(text) {
  const rows = []; let r = [], f = '', q = false; text = text.replace(/^\ufeff/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; r.push(f); rows.push(r); r = []; f = ''; }
    else f += c;
  }
  if (f || r.length) { r.push(f); rows.push(r); }
  const h = (rows.shift() || []).map(T);
  return { h, rows: rows.filter(x => x.some(T)).map(x => Object.fromEntries(h.map((k, i) => [k, T(x[i])]))) };
}
function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }

function open(name, bytes, out, deep = 0) {
  if (/\.zip$/i.test(name) && deep < 4) { const z = unzipSync(bytes, { filter: f => /\.(zip|csv)$/i.test(f.name) }); for (const n in z) open(n, z[n], out, deep + 1); }
  else if (/\.csv$/i.test(name)) out.push([name.split('/').pop(), strFromU8(bytes)]);
}
const kind = (name, h) => h.includes('Income/Expense') ? 'tx' : h.includes('STOCKS') && h.includes('PROFIT') ? 'th' : h.includes('Sources') && h.includes('Amount') ? (/btc|bitcoin/i.test(name) ? 'btc' : /dime/i.test(name) ? 'dime' : null) : null;

/** Files in, {books, entries:[[month|'inv', id, value]], skipped, found} out. */
export async function readFiles(files) {
  const texts = [];
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (/\.json$/i.test(f.name)) { const j = JSON.parse(strFromU8(bytes)); if (j?.app !== 'finance-tracker' || !j.books) throw { code: 'not-backup' }; return { books: j.books }; }
    open(f.name, bytes, texts);
  }
  // Notion exports the same table more than once (views, and "_all" files): keep the fullest copy.
  const best = {};
  for (const [name, text] of texts) { const t = csv(text), k = kind(name, t.h); if (k && t.rows.length > (best[k]?.length ?? -1)) best[k] = t.rows; }
  if (!Object.keys(best).length) throw { code: 'no-tables' };
  const entries = [], seen = new Map(); let skipped = 0;
  const add = (k, rows, f) => { for (const x of rows) {
    const d = day(x.Date), v = d && f(x); if (!v) { skipped++; continue; }
    const key = [k, d, v.n, v.t, v.a, v.c, v.b, v.q].join('|'), n = (seen.get(key) || 0) + 1; seen.set(key, n);
    entries.push([k === 'tx' ? d.slice(0, 7) : 'inv', 'c' + hash(key) + n, { ...v, d }]);
  } };
  if (best.tx) add('tx', best.tx, x => { const i = x['Income/Expense'] === 'Income', a = money(i ? x.Income : x.Expense); return a !== null && { n: x.Name || '', a, t: i ? 'i' : 'e', c: (i ? x['Income Source'] : x['Expense Source']) || '', b: x.Bank || '' }; });
  for (const p of ['dime', 'btc']) if (best[p]) add(p, best[p], x => { const a = money(x.Amount); return a !== null && { p, t: x.Select === 'Withdraw' ? 'w' : 'd', n: x.Sources || '', a }; });
  if (best.th) add('th', best.th, x => { const a = money(x.PROFIT); if (a === null || !x.Select) return null; const v = { p: 'th', t: x.Select === 'DIVIDEND' ? 'v' : 's', n: (x.STOCKS || '').toUpperCase(), a }; for (const [k, c] of [['q', 'Amount'], ['bp', 'Buy'], ['sp', 'Sell']]) { const z = money(x[c]); if (z > 0) v[k] = z; } return v; });
  return { entries, skipped, found: Object.keys(best) };
}
