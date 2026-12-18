/* Bullion Book - offline billing, stock and Baki/Jama for a bullion shop */
(function () {
'use strict';

/* ---------- constants ---------- */
var ITEMS = {
  bs:     { name: 'Buy Sell',    short: 'Buy Sell', metal: 'silver', touch: false, time: true },
  silver: { name: 'Silver',      short: 'Silver',   metal: 'silver', touch: false, optTouch: true },
  sili:   { name: 'Silver Sili 999', short: 'Sili 999', metal: 'silver', touch: false },
  rupa:   { name: 'Silver Rupa', short: 'Rupa',     metal: 'silver', touch: true },
  gold:   { name: 'Gold',        short: 'Gold',     metal: 'gold',   touch: false, optTouch: true },
  kaccha: { name: 'Gold Kaccha', short: 'Kaccha',   metal: 'gold',   touch: true },
  coin:   { name: 'Gold Coin (Gini)', short: 'Gini', metal: 'gold', touch: false, majuri: true }
};
var ALL_KEYS = ['bs', 'silver', 'sili', 'rupa', 'gold', 'kaccha', 'coin'];
var ITEM_KEYS = ['silver', 'sili', 'rupa', 'gold', 'kaccha', 'coin'];
function shownKeys() { return D.bills.some(function (b) { return b.lines.some(function (l) { return l.item === 'bs'; }); }) || num(D.opening.bs) ? ['bs'].concat(ITEM_KEYS) : ITEM_KEYS; }
var ACCTS = ['cash', 'silver', 'gold'];
var KIND = {
  baki:    { name: 'Baki (they owe)',          short: 'Baki',     party: true },
  jama:    { name: 'Jama (deposit / we owe)',  short: 'Jama',     party: true },
  recv:    { name: 'Received from party',      short: 'Received', party: true },
  pay:     { name: 'Paid / given to party',    short: 'Paid',     party: true },
  cashin:  { name: 'Cash In (shop)',           short: 'Cash In' },
  cashout: { name: 'Cash Out / Expense',       short: 'Cash Out' },
  stockin: { name: 'Stock In (adjust)',        short: 'Stock In' },
  stockout:{ name: 'Stock Out (adjust)',       short: 'Stock Out' }
};
var STORE_KEY = 'bullionbook.v1';
var HAS_APP = !!(window.Android && window.Android.isApp);

/* ---------- data ---------- */
function blank() {
  return {
    version: 1, savedAt: 0,
    settings: {
      shopName: 'My Bullion Shop', address: '', phone: '', gstin: '', email: '',
      tagline: 'Gold & Silver Bullion', footer: 'Thank you! Visit again.',
      terms: 'Goods once sold will not be taken back.',
      gstOn: false, gstRate: 3, gstInter: false,
      sellPrefix: 'S-', buyPrefix: 'P-',
      units: { silver: { unit: 'kg', ratePer: 1 }, gold: { unit: 'g', ratePer: 10 } },
      hsn: { silver: '7106', gold: '7108' },
      stockItems: { bs: true, silver: true, sili: true, rupa: true, gold: true, kaccha: true, coin: true },
      paper: 'slip', slipW: 102, slipH: 142, slipTop: 0, btPrinter: '', btName: '', btWidth: 32,
      hisabOpening: { silver: 0, rupu: 0, cash: 0, gold: 0, kaccha: 0 },
      hisabUnits: { silver: 'g', gold: 'mg' }
    },
    opening: { bs: 0, silver: 0, sili: 0, rupa: 0, rupaFine: 0, gold: 0, kaccha: 0, kacchaFine: 0, coin: 0, cash: 0, bank: 0 },
    seq: { sell: 1, buy: 1 },
    parties: [], bills: [], entries: [], sauda: [], hisab: []
  };
}
var D = blank();

function merge(base, obj) {
  for (var k in obj) {
    if (obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k]) && base[k] && typeof base[k] === 'object') merge(base[k], obj[k]);
    else base[k] = obj[k];
  }
  return base;
}
function load() {
  var a = null, b = null;
  try { var s = localStorage.getItem(STORE_KEY); if (s) a = JSON.parse(s); } catch (e) {}
  try { if (HAS_APP) { var t = Android.loadData(); if (t) b = JSON.parse(t); } } catch (e) {}
  var best = a && b ? (b.savedAt > a.savedAt ? b : a) : (a || b);
  if (best) D = merge(blank(), best);
}
function save() {
  D.savedAt = Date.now();
  var s = JSON.stringify(D);
  try { localStorage.setItem(STORE_KEY, s); } catch (e) {}
  try { if (HAS_APP) Android.saveData(s); } catch (e) {}
  try { if (window.Cloud && Cloud.enabled) Cloud.push(D); } catch (e) {}
}
function saveLocal() {
  var s = JSON.stringify(D);
  try { localStorage.setItem(STORE_KEY, s); } catch (e) {}
  try { if (HAS_APP) Android.saveData(s); } catch (e) {}
}

/* ---------- utils ---------- */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function nowTime() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function fd(s) { if (!s) return ''; var p = s.split('-'); return p[2] + '-' + MON[+p[1] - 1] + '-' + p[0].slice(2); }
function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
function r3(n) { return Math.round(n * 1000) / 1000; }
function r2(n) { return Math.round(n * 100) / 100; }
/* v7.4 rounding everywhere, per Harsh: digit 1-5 goes down, 6-9 goes up.
   Metal: last (3rd) decimal -> 0 (6.454 -> 6.450, 6.458 -> 6.460). Cash: whole rupees by first paise digit (1234.40 -> 1234, 1234.60 -> 1235). */
function rMetal(n) { n = +n || 0; var x = Math.round(Math.abs(n) * 1000), d = x % 10; x = d >= 6 ? x - d + 10 : x - d; return (n < 0 ? -1 : 1) * x / 1000; }
function rCash(n) { n = +n || 0; var c = Math.round(Math.abs(n) * 100), d = Math.floor(c / 10) % 10, x = Math.floor(c / 100) + (d >= 6 ? 1 : 0); return (n < 0 ? -1 : 1) * x; }
function inr(n, dec) {
  dec = 0; n = rCash(n);                                // v7.4: cash never shows decimals (paise 1-5 down, 6-9 up)
  var neg = n < 0; n = Math.abs(n);
  var s = n.toFixed(dec), parts = s.split('.'), x = parts[0];
  var last3 = x.slice(-3), rest = x.slice(0, -3);
  if (rest) last3 = ',' + last3;
  rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (neg ? '-' : '') + rest + last3 + (parts[1] ? '.' + parts[1] : '');
}
function money(n) { return '₹' + inr(n); }
function moneyP(n) { return '₹' + inr(n, 2); }
function unitOf(metal) { return D.settings.units[metal].unit; }
function ratePer(metal) { return num(D.settings.units[metal].ratePer) || 1; }
function rateLbl(metal) { var r = ratePer(metal), u = unitOf(metal); return 'per ' + (r === 1 ? '' : r + ' ') + u; }
function w(n, metal) { return (+n || 0).toFixed(3) + (metal ? ' ' + unitOf(metal) : ''); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function $(id) { return document.getElementById(id); }
function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.add('hidden'); }, 2600); }
function acctOfItem(item) { return item === 'cash' ? 'cash' : ITEMS[item].metal; }
function acctLabel(a) { return a === 'cash' ? 'Cash' : a === 'silver' ? 'Silver' : 'Gold'; }
function fmtAcct(a, v) { return a === 'cash' ? money(v) : w(v, a); }

function amountWords(n) {
  n = Math.round(n);
  if (n === 0) return 'Zero';
  var a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  var b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function two(x) { return x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''); }
  function three(x) { var h = Math.floor(x / 100), r = x % 100; return (h ? a[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? two(r) : ''); }
  var out = [], cr = Math.floor(n / 10000000); n %= 10000000;
  var la = Math.floor(n / 100000); n %= 100000;
  var th = Math.floor(n / 1000); n %= 1000;
  if (cr) out.push((cr > 999 ? amountWords(cr) : three(cr)) + ' Crore');
  if (la) out.push(two(la) + ' Lakh');
  if (th) out.push(two(th) + ' Thousand');
  if (n) out.push(three(n));
  return out.join(' ');
}

/* ---------- parties ---------- */
function partyById(id) { for (var i = 0; i < D.parties.length; i++) if (D.parties[i].id === id) return D.parties[i]; return null; }
function partyByName(name) {
  var n = String(name || '').trim().toLowerCase();
  if (!n) return null;
  for (var i = 0; i < D.parties.length; i++) if (D.parties[i].name.toLowerCase() === n) return D.parties[i];
  return null;
}
function ensureParty(name, phone) {
  name = String(name || '').trim();
  if (!name) return null;
  var p = partyByName(name);
  if (!p) { p = { id: uid(), name: name, phone: phone || '', address: '', gstin: '' }; D.parties.push(p); }
  else if (phone && !p.phone) p.phone = phone;
  return p;
}
function partyDatalist() {
  return '<datalist id="plist">' + D.parties.map(function (p) { return '<option value="' + esc(p.name) + '">'; }).join('') + '</datalist>';
}

/* ---------- calculations ---------- */
function lineCalc(l) {
  var it = ITEMS[l.item], metal = it.metal;
  l.weight = num(l.weight);
  var tt = it.touch || (it.optTouch && num(l.touch) > 0 && num(l.touch) < 100);   // optional touch on Silver/Gold, blank = 100
  l.touch = tt ? num(l.touch) : 100;
  var RM = l.rd ? rMetal : r3;                           // v7.4: bills saved from v7.4 round metal (last digit 1-5 down, 6-9 up)
  if (l.rd) l.weight = rMetal(l.weight);
  l.fine = tt ? RM(l.weight * l.touch / 100) : l.weight;
  /* v6.9 Badla points (bought touch lines): stock counts full fine (weight x touch); party gets fine at touch - points/100 */
  l.bp = l.item === 'kaccha' && tt && l.dir !== 'sell' && num(l.bp) > 0 && num(l.bp) / 100 < l.touch ? num(l.bp) : 0;
  l.pt = l.bp ? r3(l.touch - l.bp / 100) : l.touch;
  l.pfine = l.bp ? RM(l.weight * l.pt / 100) : l.fine;
  l.rate = num(l.rate);
  l.rw = num(l.rw);
  if (!(l.rw > 0 && l.rw < l.weight)) l.rw = 0;          // rate fixed on part of the weight only
  var base = l.rw ? (tt ? RM(l.rw * l.pt / 100) : l.rw) : (tt ? l.pfine : l.weight);
  l.back = !!l.back;                                      // exchange: goes the other way (given back / taken back)
  l.mj = it.majuri ? num(l.mj) : 0;                      // making charge (majuri) in cash, e.g. Gini
  l.amount = (l.back ? -1 : 1) * ((l.rd ? rCash : Math.round)(base * l.rate / ratePer(metal)) + l.mj);
  return l;
}
/* v5.5 Difference: cash amount per item, In (party gives us, +) / Out (we give party, -) */
function diffOf(l) { var a = Math.round(num(l.df)); return a > 0 ? (l.dfd === 'out' ? -a : a) : 0; }
function diffText(l) { var v = diffOf(l); return v ? 'Diff ' + (v > 0 ? 'In' : 'Out') + ' \u20b9' + inr(Math.abs(v)) + (l.dfn ? ' (' + l.dfn + ')' : '') : ''; }
function billDiff(b) { var o = { inn: 0, out: 0 }; b.lines.forEach(function (l) { var v = diffOf(l); if (v > 0) o.inn += v; else o.out -= v; }); return o; }
function diffSign(b, v) { return (v > 0) === (b.type === 'sell') ? '+ ' : '\u2212 '; }
function diffRowsHtml(b, row) { var d = billDiff(b), h = ''; if (d.inn) h += row('Difference In', diffSign(b, 1) + inr(d.inn)); if (d.out) h += row('Difference Out', diffSign(b, -1) + inr(d.out)); return h; }
function lineDir(b, l) { return l.back ? (b.type === 'buy' ? 'sell' : 'buy') : b.type; }
function lineName(b, l) {
  var d = lineDir(b, l);
  if (l.adv) return ITEMS[l.item].name + (d === 'sell' ? ' (advance given earlier)' : ' (advance taken earlier)');
  if (l.dir && (l.ex || billMixed(b))) return ITEMS[l.item].name + (l.ex ? (d === 'sell' ? ' (given to party)' : ' (taken from party)') : (d === 'sell' ? ' (SOLD)' : ' (BOUGHT)'));
  return ITEMS[l.item].name + (l.back ? (b.type === 'buy' ? ' (given to party)' : ' (taken from party)') : '');
}
/* v3.9: each line has its own Buy/Sell (l.dir). Bill type = net money direction. Old bills (no dir) work as before. */
function billMixed(b) { var s = 0, y = 0; b.lines.forEach(function (l) { if (l.dir && !l.ex) { if (l.dir === 'sell') s = 1; else y = 1; } }); return !!(s && y); }
function billKind(b) { return billMixed(b) ? 'Sale + Purchase' : b.type === 'sell' ? 'Sale' : 'Purchase'; }
/* Money split of a bill into sold / bought (for Home and Day Book). */
function billSplit(b) {
  if (!b.lines.some(function (l) { return l.dir; })) return b.type === 'sell' ? { sold: b.total, bought: 0 } : { sold: 0, bought: b.total };
  var o = { sold: 0, bought: 0 };
  b.lines.forEach(function (l) { var a = Math.abs(l.amount); if (lineDir(b, l) === 'sell') o.sold += a; else o.bought += a; });
  return o;
}
function badlaText(l, n0) { return l.bp ? 'Badla \u2212' + l.bp + ' pts \u2192 T ' + l.pt + '%' + (n0 ? '' : ' \u00b7 Fine ' + w(l.pfine)) : ''; }
function lineNote(l, b) { var n0 = lineNote0(l, b); return [badlaText(l, n0), n0, l.mj ? 'Majuri \u20b9' + inr(l.mj) : '', diffText(l)].filter(Boolean).join(' · '); }
function lineNote0(l, b) { if (l.adv) return l.rw ? 'Rate on ' + w(l.rw) + ' · rest stays as advance' : ''; if (b && b.rtgs) return l.rate ? '' : 'RTGS'; var gv = b && lineDir(b, l) === 'sell' ? 'given ' : 'received '; if ((!l.back || l.dir) && !l.rate && l.fine) return 'No rate · Fine ' + gv + w(pf(l)); return l.rw ? 'Rate on ' + w(l.rw) + ' · Fine ' + gv + w(lineMetalFine(l)) : ''; }
/* Metal settled as fine (no rate): unrated part of a line, or an unrated exchange line. */
function pf(l) { return l.pfine != null ? l.pfine : l.fine; }   // party fine (after badla points)
function lineMetalFine(l) {
  var it = ITEMS[l.item];
  if (l.back && !l.rw) return l.rate ? 0 : pf(l);
  if (!l.rate) return pf(l);                            // no rate: whole fine settled in metal
  if (!l.rw) return 0;
  var u = r3(l.weight - l.rw);
  return it.touch ? r3(u * (l.pt || l.touch) / 100) : u;
}
/* Party metal effect of a bill: positive = party owes shop fine (Baki), negative = shop owes party (Jama). */
function billMetal(b) {
  var m = { silver: 0, gold: 0 };
  if (b.rtgs) return m;
  b.lines.forEach(function (l) {
    var sg = lineDir(b, l) === 'sell' ? 1 : -1;
    if (l.adv) { var rf = r3(pf(l) - lineMetalFine(l)); if (rf) m[ITEMS[l.item].metal] -= sg * rf; return; } // v4.3: advance metal given/taken earlier; today's rate clears it
    var f = lineMetalFine(l); if (!f) return; m[ITEMS[l.item].metal] += sg * f;
  });
  m.silver = r3(m.silver); m.gold = r3(m.gold);
  return m;
}
function metalHtml(b) {
  if (b.rtgs) return '<div class="sum" style="width:100%"><span>RTGS</span><b>Settled by RTGS · no Baki</b></div>';
  var m = billMetal(b), h = '', any = b.lines.some(function (l) { return lineMetalFine(l); });
  if (!any) return '';
  var used = {}; b.lines.forEach(function (l) { if (lineMetalFine(l)) used[ITEMS[l.item].metal] = 1; });
  ['silver', 'gold'].forEach(function (a) { if (!used[a]) return; var v = m[a]; h += '<div class="sum" style="width:100%"><span>' + acctLabel(a) + ' fine</span><b class="' + (v > 0.0005 ? 'baki' : v < -0.0005 ? 'jama' : '') + '">' + (Math.abs(v) < 0.0005 ? 'Settled' : (v > 0 ? 'Baki ' : 'Jama ') + w(Math.abs(v), a)) + '</b></div>'; });
  return h;
}
function billCalc(b) {
  if (b.rd) b.lines.forEach(function (l) { l.rd = true; });
  if (b.lines.some(function (l) { return l.dir; })) {
    var net = 0;
    b.lines.forEach(function (l) { l.dir = l.dir || lineDir(b, l); l.back = false; lineCalc(l); net += (l.dir === 'sell' ? 1 : -1) * l.amount + diffOf(l); });
    var first = b.lines.filter(function (l) { return !l.ex; })[0] || b.lines[0];
    b.type = net > 0.5 ? 'sell' : net < -0.5 ? 'buy' : first.dir;
    b.lines.forEach(function (l) { l.back = l.dir !== b.type; });
  }
  b.lines.forEach(lineCalc);
  b.subtotal = b.lines.reduce(function (s, l) { return s + l.amount; }, 0);
  b.cgst = b.sgst = b.igst = 0;
  var tax = 0;
  b.gstOn = false;
  if (b.gstOn) {
    tax = r2(b.subtotal * num(b.gstRate) / 100);
    if (b.gstInter) b.igst = tax; else { b.cgst = r2(tax / 2); b.sgst = r2(tax - b.cgst); }
  }
  b.diff = b.lines.reduce(function (s, l) { return s + diffOf(l); }, 0);
  var raw = b.subtotal + tax + (b.type === 'sell' ? 1 : -1) * b.diff;
  b.total = b.rd ? rCash(raw) : Math.round(raw);
  b.roundOff = r2(b.total - raw);
  b.rtgs = !!b.rtgs;
  b.paid = b.rtgs ? 0 : num(b.paid);
  b.due = b.rtgs ? 0 : b.total - b.paid;
  return b;
}
function inRange(d, from, to) { return (!from || d >= from) && (!to || d <= to); }

/* Full position: stock, cash, party balances. Positive party balance = Baki (party owes shop). */
function compute(upto, day) {
  var O = day ? {} : D.opening;
  var st = {}, cash = { open: num(O.cash), in: 0, out: 0 }, bank = { open: num(O.bank), in: 0, out: 0 };
  ALL_KEYS.forEach(function (k) {
    st[k] = { open: num(O[k]), openFine: ITEMS[k].touch ? num(O[k + 'Fine']) : num(O[k]), buy: 0, sell: 0, buyFine: 0, sellFine: 0, adOut: 0, adjOut: 0, adOutFine: 0, adjOutFine: 0 };
  });
  var pb = {}, from = day || '';
  if (day) upto = day;
  function P(id) { return pb[id] || (pb[id] = { cash: 0, silver: 0, gold: 0 }); }
  function money2(mode, dir, amt) { if (!old) cash[dir] += amt; }
  var old = false;
  D.bills.forEach(function (b) {
    if (upto && b.date > upto) return;
    old = !!from && b.date < from;
    if (!old) b.lines.forEach(function (l) {
      if (l.adv) return; // advance metal: stock already moved on the day it was given
      var s = st[l.item];
      if (lineDir(b, l) === 'buy') { s.buy += l.weight; s.buyFine += l.fine; } else { s.sell += l.weight; s.sellFine += l.fine; }
    });
    if (b.type === 'sell') money2(b.mode, 'in', b.paid); else money2(b.mode, 'out', b.paid);
    if (b.partyId && !b.rtgs && !old) { P(b.partyId).cash += (b.type === 'sell' ? 1 : -1) * (b.total - b.paid); var bm = billMetal(b); P(b.partyId).silver += bm.silver; P(b.partyId).gold += bm.gold; }
  });
  D.entries.forEach(function (e) {
    if (upto && e.date > upto) return;
    old = !!from && e.date < from;
    var acct = acctOfItem(e.item), q = num(e.qty);
    if (!old) switch (e.kind) {
      case 'baki': P(e.partyId)[acct] += q; break;
      case 'jama': P(e.partyId)[acct] -= q; break;
      case 'recv': P(e.partyId)[acct] -= q; break;
      case 'pay': P(e.partyId)[acct] += q; break;
    }
    if (e.kind === 'recv' || e.kind === 'pay' || e.kind === 'cashin' || e.kind === 'cashout' || e.kind === 'stockin' || e.kind === 'stockout') {
      var dirIn = e.kind === 'recv' || e.kind === 'cashin' || e.kind === 'stockin';
      if (e.item === 'cash') money2(e.mode, dirIn ? 'in' : 'out', q);
      else if (!old) {
        var s = st[e.item];
        if (dirIn) { s.adOut += num(e.weight); s.adOutFine += q; } else { s.adjOut += num(e.weight); s.adjOutFine += q; }
      }
    }
  });
  ALL_KEYS.forEach(function (k) {
    var s = st[k];
    s.close = r3(s.open + s.buy - s.sell + s.adOut - s.adjOut);
    s.closeFine = r3(s.openFine + s.buyFine - s.sellFine + s.adOutFine - s.adjOutFine);
  });
  cash.close = cash.open + cash.in - cash.out;
  bank.close = bank.open + bank.in - bank.out;
  var metal = { silver: 0, gold: 0 };
  ALL_KEYS.forEach(function (k) { if (D.settings.stockItems[k] !== false) metal[ITEMS[k].metal] += st[k].closeFine; });
  return { stock: st, cash: cash, bank: bank, party: pb, metal: metal };
}

function registerRows(item, type, from, to) {
  var rows = [];
  D.bills.forEach(function (b) {
    if (!inRange(b.date, from, to)) return;
    b.lines.forEach(function (l, i) { if (l.item === item && lineDir(b, l) === type) rows.push({ b: b, l: l, i: i }); });
  });
  rows.sort(function (x, y) { return (x.b.date + x.b.time).localeCompare(y.b.date + y.b.time); });
  return rows;
}
function ratioOf(rows, item) {
  var t = ITEMS[item], q = 0, a = 0;
  rows.forEach(function (r) { if (r.l.rw || !r.l.rate) return; q += t.touch ? r.l.fine : r.l.weight; a += Math.abs(r.l.amount); });
  return { qty: r3(q), amt: a, avg: q ? a / q * ratePer(t.metal) : 0 };
}

/* ---------- navigation ---------- */
var stack = [];
var cur = null;
var TITLES = { users: 'Staff logins', sauda: 'Sauda · Silver / Gold', entry: 'Received / Given', home: 'Bullion Book', registers: 'Registers', newbill: 'New Bill', baki: 'Baki / Jama', more: 'More', bill: 'Bill', party: 'Party Ledger', stock: 'Stock', stockmatch: 'Match total stock', settings: 'Settings', parties: 'Parties', daybook: 'Day Book', backup: 'Backup & Excel', printer: 'Printer', hisab: 'Stock Hisab' };
var TOP = ['home', 'registers', 'newbill', 'baki', 'more'];

function nav(route, arg) { stack = [{ r: route, a: arg }]; show(); }
function go(route, arg) { stack.push({ r: route, a: arg }); show(); }
function back() {
  if (!$('modal').classList.contains('hidden')) { closeModal(); return true; }
  if (stack.length > 1) { stack.pop(); show(); return true; }
  if (stack.length && stack[0].r !== 'home') { nav('home'); return true; }
  return false;
}
window.handleBack = back;
function show() {
  cur = stack[stack.length - 1];
  $('title').textContent = (cur.r === 'newbill' && cur.a) ? 'Edit Bill' : (TITLES[cur.r] || 'Bullion Book');
  $('backBtn').classList.toggle('hidden', stack.length < 2 && cur.r === 'home');
  $('topActions').innerHTML = '';
  var root = stack[0].r;
  Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function (b) { b.classList.toggle('on', b.getAttribute('data-r') === root); });
  var fn = V[cur.r] || V.home;
  $('main').innerHTML = fn(cur.a) || '';
  if (V[cur.r + '_after']) V[cur.r + '_after'](cur.a);
  window.scrollTo(0, 0);
}
function openModal(html) { $('sheet').innerHTML = html; $('modal').classList.remove('hidden'); }
function closeModal() { $('modal').classList.add('hidden'); $('sheet').innerHTML = ''; }
$('modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeModal(); });
function topAction(label, fn) {
  var b = document.createElement('button'); b.textContent = label; b.onclick = fn; $('topActions').appendChild(b);
}

/* ---------- views ---------- */
var V = {};

V.home = function () {
  var t = today(), c = compute(null, t), full = compute();
  var todays = D.bills.filter(function (b) { return b.date === t; });
  var sold = 0, bought = 0;
  todays.forEach(function (b) { var x = billSplit(b); sold += x.sold; bought += x.bought; });
  var baki = { cash: 0, silver: 0, gold: 0 }, jama = { cash: 0, silver: 0, gold: 0 }, tb = { cash: 0, silver: 0, gold: 0 }, tj = { cash: 0, silver: 0, gold: 0 };
  Object.keys(c.party).forEach(function (id) { ACCTS.forEach(function (a) { var v = c.party[id][a]; if (v > 0.0005) tb[a] += v; else if (v < -0.0005) tj[a] -= v; }); });
  Object.keys(full.party).forEach(function (id) { ACCTS.forEach(function (a) { var v = full.party[id][a]; if (v > 0.0005) baki[a] += v; else if (v < -0.0005) jama[a] -= v; }); });
  function metalLine(o) { var p = []; if (o.silver > 0.0005) p.push('Silver ' + w(o.silver, 'silver')); if (o.gold > 0.0005) p.push('Gold ' + w(o.gold, 'gold')); return p.join(' · '); }
  var h = '<div class="big4">';
  h += '<button class="sellb" onclick="App.newBill(\'sell\')"><span>&#8593;</span>Sell</button>';
  h += '<button class="buyb" onclick="App.newBill(\'buy\')"><span>&#8595;</span>Buy</button>';
  h += '<button onclick="App.go(\'entry\',{kind:\'recv\'})"><span>&#8601;</span>Received</button>';
  h += '<button class="exb" onclick="App.newExchange()"><span>&#8646;</span>Exchange</button>';
  h += '<button onclick="App.go(\'entry\',{kind:\'pay\'})"><span>&#8599;</span>Given</button>';
  h += '</div>';
  // v6.4: tiles, Today's hisab/WhatsApp buttons and Today-by-item table removed from Home (per Harsh); Day Book / Stock / Baki-Jama stay in More
  h += '<div class="card"><h2>Today\'s bills</h2>' + billList(todays.slice().sort(byNewest)) + '<p class="muted" style="font-size:12px;margin:8px 0 0">Old days: More → Day Book</p></div>';
  return h;
};
function tile(k, v, s, cls) { return '<div class="tile ' + (cls || '') + '"><div class="k">' + k + '</div><div class="v">' + v + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div>'; }
function byNewest(a, b) { return (b.date + b.time + (b.createdAt || '')).localeCompare(a.date + a.time + (a.createdAt || '')); }
function billList(bills) {
  if (!bills.length) return '<div class="empty">No bills yet. Tap <b>+ New Bill</b> to make one.</div>';
  return '<div class="list">' + bills.map(function (b) {
    var items = b.lines.map(function (l) { return ITEMS[l.item].short + ' ' + w(l.weight); }).join(', ');
    return '<div class="it click" onclick="App.go(\'bill\',\'' + b.id + '\')"><div class="l"><b>' + esc(b.partyName || 'Cash') + '</b><small><span class="pill ' + b.type + '">' + (billMixed(b) ? 'SALE+BUY' : b.type === 'sell' ? 'SALE' : 'BUY') + '</span> ' + esc(b.no) + ' · ' + fd(b.date) + ' ' + esc(b.time || '') + ' · ' + esc(items) + '</small></div><div class="r"><b>' + money(b.total) + '</b>' + (Math.abs(b.due) >= 1 ? '<br><small class="' + (b.type === 'sell' ? 'baki' : 'jama') + '">due ' + money(b.due) + '</small>' : '') + '</div></div>';
  }).join('') + '</div>';
}

/* ----- registers (mirrors Buy Sell / Silver / Rupa / Gold / Kaccha sheets) ----- */
var regState = { item: 'silver', range: 'today', from: '', to: '' };
function rangeDates(st) {
  var t = today(), d = new Date();
  if (st.range === 'today') return [t, t];
  if (st.range === 'month') return [d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-01', t];
  if (st.range === 'custom') return [st.from, st.to];
  return ['', ''];
}
function rangeBar(st, fnName) {
  var h = '<div class="tabs">';
  [['today', 'Today'], ['month', 'This month'], ['all', 'All'], ['custom', 'Dates…']].forEach(function (r) {
    h += '<button class="' + (st.range === r[0] ? 'on' : '') + '" onclick="App.' + fnName + '({range:\'' + r[0] + '\'})">' + r[1] + '</button>';
  });
  h += '</div>';
  if (st.range === 'custom') h += '<div class="row" style="margin-bottom:10px"><input type="date" value="' + st.from + '" onchange="App.' + fnName + '({from:this.value})"><input type="date" value="' + st.to + '" onchange="App.' + fnName + '({to:this.value})"></div>';
  return h;
}
V.registers = function (item) {
  if (item) regState.item = item;
  var k = regState.item, it = ITEMS[k], rg = rangeDates(regState);
  var h = '<div class="tabs">' + shownKeys().map(function (x) { return '<button class="' + (x === k ? 'on' : '') + '" onclick="App.setReg({item:\'' + x + '\'})">' + ITEMS[x].name + '</button>'; }).join('') + '</div>';
  h += rangeBar(regState, 'setReg');
  var buys = registerRows(k, 'buy', rg[0], rg[1]), sells = registerRows(k, 'sell', rg[0], rg[1]);
  var rb = ratioOf(buys, k), rs = ratioOf(sells, k);
  h += '<div class="ratio"><div class="b">Buy Ratio (avg rate ' + rateLbl(it.metal) + ')<b>' + (rb.avg ? inr(rb.avg) : '—') + '</b>Qty ' + w(rb.qty, it.metal) + ' · ' + money(rb.amt) + '</div>';
  h += '<div class="s">Sell Ratio (avg rate ' + rateLbl(it.metal) + ')<b>' + (rs.avg ? inr(rs.avg) : '—') + '</b>Qty ' + w(rs.qty, it.metal) + ' · ' + money(rs.amt) + '</div></div>';
  h += '<div class="two">' + regTable('Buy', 'buyh', buys, k) + regTable('Sell', 'sellh', sells, k) + '</div>';
  h += '<div class="btns"><button class="btn gold" onclick="App.newBill(\'buy\',\'' + k + '\')">+ Buy</button><button class="btn dark" onclick="App.newBill(\'sell\',\'' + k + '\')">+ Sell</button></div>';
  return h;
};
function regTable(title, cls, rows, k) {
  var it = ITEMS[k];
  var h = '<div><h3 class="' + (cls === 'buyh' ? 'jama' : 'baki') + '" style="margin:0 0 6px">' + title + ' (' + rows.length + ')</h3><div class="tw"><table class="t"><thead><tr class="' + cls + '">';
  h += (it.time ? '<th>Time</th>' : '') + '<th>Date</th><th>Name</th><th class="n">' + (it.touch ? 'Weight' : 'Qty') + '</th>' + (it.touch ? '<th class="n">Touch</th><th class="n">Fine</th>' : '') + '<th class="n">Rate</th><th class="n">Total</th></tr></thead><tbody>';
  var tw = 0, tf = 0, ta = 0;
  rows.forEach(function (r) {
    tw += r.l.weight; tf += r.l.fine; ta += r.l.amount;
    h += '<tr class="click" onclick="App.go(\'bill\',\'' + r.b.id + '\')">' + (it.time ? '<td>' + esc(r.b.time) + '</td>' : '') + '<td>' + fd(r.b.date) + '</td><td>' + esc(r.b.partyName || 'Cash') + '</td><td class="n">' + w(r.l.weight) + '</td>' + (it.touch ? '<td class="n">' + r.l.touch + '</td><td class="n">' + w(r.l.fine) + '</td>' : '') + '<td class="n">' + inr(r.l.rate) + '</td><td class="n">' + inr(r.l.amount) + '</td></tr>';
  });
  if (!rows.length) h += '<tr><td colspan="9" class="empty">No entries</td></tr>';
  h += '</tbody><tfoot><tr>' + (it.time ? '<td></td>' : '') + '<td></td><td>Total</td><td class="n">' + w(tw) + '</td>' + (it.touch ? '<td></td><td class="n">' + w(tf) + '</td>' : '') + '<td></td><td class="n">' + inr(ta) + '</td></tr></tfoot></table></div></div>';
  return h;
}

/* ----- new / edit bill ----- */
var F = null;
V.newbill = function (id) {
  if (id && (!F || F.id !== id)) {
    var b = billById(id); if (!b) return '<div class="empty">Bill not found</div>';
    F = JSON.parse(JSON.stringify(b)); F.paidTouched = true;
    F.lines.forEach(function (l) { if (!l.dir) { l.dir = lineDir(b, l); if (l.back) l.ex = true; } });
    F.phone = (partyById(b.partyId) || {}).phone || '';
  }
  if (!F) newBillState();
  var h = '<div class="card"><label class="f"><span>Party name <small>(leave blank for cash customer)</small></span><input id="f_party" list="plist" autocomplete="off" value="' + esc(F.partyName) + '" placeholder="Type name" oninput="App.partyHint()"></label>' + partyDatalist();
  h += '<div id="f_phint" class="muted" style="font-size:12px;margin:-6px 0 0"></div></div>';
  if (F.exch) h += '<div class="card" style="padding:10px 14px;font-size:14px"><b>Exchange</b>: Item 1 = metal taken from party (BUY), Item 2 = metal given to party (SELL). Leave rate blank for metal-to-metal; tap Dif for cash difference (In / Out).</div>';
  h += '<div id="f_lines">' + F.lines.map(lineForm).join('') + '</div>';
  h += '<div class="btns" style="margin-bottom:12px"><button class="btn small" style="flex:1" onclick="App.addLine()">+ Add one more item</button><button class="btn small" style="flex:1" onclick="App.addLine(1)">+ ' + (mainDir() === 'buy' ? 'Fine / item given to party' : 'Fine / item taken from party') + '</button></div>';
  h += '<div class="card"><div id="f_sum"></div>';
  h += '<label class="f"><span id="f_paidlbl">Money received now (₹)</span><input id="f_paid" class="bigin" type="number" step="any" inputmode="decimal" value="' + esc(F.paid) + '" oninput="App.paidEdit()"></label>';
  h += '<label class="chk" style="display:flex;gap:8px;align-items:center;margin:4px 0 8px;font-weight:600"><input type="checkbox" id="f_rtgs"' + (F.rtgs ? ' checked' : '') + ' onchange="App.recalc()" style="width:22px;height:22px"> RTGS (payment by bank: no cash, no Baki)</label>';
  h += '<input type="hidden" id="f_mode" value="cash">';
  h += '<div id="f_due"></div></div>';
  h += '<div class="btns"><button class="btn gold" onclick="App.saveBill(true)">Save &amp; Print</button><button class="btn dark" onclick="App.saveBill(false)">Save</button></div>';
  h += '<details class="card more"' + (F.note ? ' open' : '') + '><summary>More options (date, mobile, note)</summary><div style="margin-top:10px">';
  h += '<div class="row"><label class="f"><span>Date</span><input type="date" id="f_date" value="' + F.date + '"></label><label class="f"><span>Time</span><input type="time" id="f_time" value="' + esc(F.time) + '"></label></div>';
  h += '<label class="f"><span>Mobile</span><input id="f_phone" inputmode="tel" value="' + esc(F.phone || '') + '"></label>';
  h += '<input type="hidden" id="f_gstrate" value="0"><input type="hidden" id="f_gstinter" value="0"><input type="checkbox" id="f_gst" class="hidden"><div id="f_gstbox" class="hidden"></div>';
  h += '<label class="f"><span>Note</span><input id="f_note" value="' + esc(F.note || '') + '"></label></div></details>';
  return h;
};
V.newbill_after = function () { recalc(); partyHint(); };
function mainDir() { var l = F.lines.filter(function (x) { return !x.ex; })[0] || F.lines[0]; return (l && l.dir) || F.type || 'sell'; }
function newBillState() { F = { id: null, type: 'sell', date: today(), time: nowTime(), partyName: '', phone: '', lines: [{ item: 'silver', weight: '', touch: '', rate: '', dir: 'sell' }], gstOn: D.settings.gstOn, gstRate: D.settings.gstRate, gstInter: D.settings.gstInter, paid: '', mode: 'cash', note: '' }; }
function lineForm(l, i) {
  var it = ITEMS[l.item], m = it.metal;
  var d = l.dir || 'sell';
  var h = '<div class="line ' + (l.ex ? 'back' : d) + '" id="ln' + i + '"><div class="hd"><b>' + (l.ex ? (d === 'sell' ? 'Given to party (exchange)' : 'Taken from party (exchange)') : (F.lines.length > 1 ? 'Item ' + (i + 1) : 'Item')) + '</b><div class="hdr"><button class="btn small difb' + (l.dfo || num(l.df) > 0 ? ' on' : '') + '" onclick="App.lineDif(' + i + ')">Dif</button><div class="seg bs ld"><button class="sell' + (d === 'sell' ? ' on' : '') + '" onclick="App.lineDir(' + i + ',\'sell\')">SELL</button><button class="buy' + (d === 'buy' ? ' on' : '') + '" onclick="App.lineDir(' + i + ',\'buy\')">BUY</button></div>' + (F.lines.length > 1 ? '<button class="btn small red" onclick="App.delLine(' + i + ')">Remove</button>' : '') + '</div></div>';
  h += '<div class="chips">' + ITEM_KEYS.map(function (k) { return '<button class="' + (k === l.item ? 'on' : '') + '" onclick="App.lineItem(' + i + ',\'' + k + '\')">' + ITEMS[k].name + '</button>'; }).join('') + '</div>';
  var dfo = l.dfd === 'out';
  if (l.dfo || num(l.df) > 0) h += '<div class="row dfrow"><label class="f"><span>Difference (₹) <small>cash</small></span><input type="number" step="any" inputmode="decimal" data-i="' + i + '" data-k="df" value="' + esc(l.df || '') + '" oninput="App.lineIn(this)"></label><div class="f"><span>Difference is</span><div class="seg dfseg"><button class="' + (!dfo ? 'on in' : '') + '" onclick="App.lineDfd(' + i + ',\'in\')">In</button><button class="' + (dfo ? 'on out' : '') + '" onclick="App.lineDfd(' + i + ',\'out\')">Out</button></div></div><label class="f"><span>Note <small>difference</small></span><input data-i="' + i + '" data-k="dfn" value="' + esc(l.dfn || '') + '" placeholder="e.g. touch kam" oninput="App.lineIn(this)"></label></div>';
  h += '<div class="row"><label class="f"><span>Weight (' + unitOf(m) + ')</span><input class="bigin" type="number" step="any" inputmode="decimal" data-i="' + i + '" data-k="weight" value="' + esc(l.weight) + '" oninput="App.lineIn(this)"></label>';
  if (it.touch || it.optTouch) h += '<label class="f"><span>Touch %' + (it.touch ? '' : ' <small>blank = 100</small>') + '</span><input class="bigin" type="number" step="any" inputmode="decimal" data-i="' + i + '" data-k="touch" value="' + esc(it.touch || num(l.touch) < 100 ? l.touch : '') + '" oninput="App.lineIn(this)"></label>';
  if (l.item === 'kaccha' && d === 'buy') h += '<label class="f"><span>Badla points (\u2212) <small>e.g. 35</small></span><input class="bigin" type="number" step="any" inputmode="decimal" data-i="' + i + '" data-k="bp" value="' + esc(l.bp || '') + '" placeholder="0" oninput="App.lineIn(this)"></label>';
  h += '</div><div class="row"><label class="f"><span>Rate ' + rateLbl(m) + (l.ex ? ' <small>(blank if free)</small>' : '') + '</span><input class="bigin" type="number" step="any" inputmode="decimal" data-i="' + i + '" data-k="rate" value="' + esc(l.rate) + '" oninput="App.lineIn(this)"></label>';
  if (it.majuri) h += '<label class="f"><span>Majuri (₹) <small>cash</small></span><input type="number" step="any" inputmode="decimal" data-i="' + i + '" data-k="mj" value="' + esc(l.mj || '') + '" oninput="App.lineIn(this)"></label>';
  h += '<label class="f"><span>Rate fixed on (' + unitOf(m) + ') <small>blank = all</small></span><input type="number" step="any" inputmode="decimal" data-i="' + i + '" data-k="rw" value="' + esc(l.rw || '') + '" oninput="App.lineIn(this)"></label>';
  h += '</div><label style="display:flex;gap:10px;align-items:center;margin:8px 0;font-size:15px"><input type="checkbox" style="width:22px;height:22px" ' + (l.adv ? 'checked ' : '') + 'onchange="App.lineAdv(' + i + ',this.checked)"><span><b>Advance ' + (d === 'sell' ? 'given' : 'taken') + ' earlier</b> <small class="muted">(metal already ' + (d === 'sell' ? 'given' : 'received') + ' before, e.g. Paid Gold · Advance. Only today\'s rate is put here. Stock does not change; party ' + (d === 'sell' ? 'Baki' : 'Jama') + ' metal is cleared.)</small></span></label>';
  h += '<div class="muted" style="font-size:12px" id="lr' + i + '"></div>';
  if (it.touch || it.optTouch) h += '<div class="sum"><span class="muted">Fine</span><b id="lf' + i + '"></b></div>';
  h += '<div class="sum"><span class="muted">Amount</span><span class="amt" id="la' + i + '"></span></div></div>';
  return h;
}
function readForm() {
  if (!$('f_date')) return;
  F.date = $('f_date').value || today(); F.time = $('f_time').value; F.partyName = $('f_party').value.trim(); F.phone = $('f_phone').value.trim();
  F.gstOn = $('f_gst').checked; F.gstRate = num($('f_gstrate').value); F.gstInter = $('f_gstinter').value === '1';
  F.paid = $('f_paid').value; F.mode = $('f_mode').value; F.note = $('f_note').value; F.rtgs = !!($('f_rtgs') && $('f_rtgs').checked);
}
function recalc() {
  readForm();
  var c0 = JSON.parse(JSON.stringify(F)); c0.rd = true; var b = billCalc(c0);
  b.lines.forEach(function (l, i) { if ($('lr' + i)) $('lr' + i).textContent = lineNote(l, b); if ($('la' + i)) $('la' + i).textContent = money(l.amount); if ($('lf' + i)) $('lf' + i).textContent = l.bp ? 'Stock ' + w(l.fine) + ' \u00b7 Party ' + w(l.pfine, ITEMS[l.item].metal) : w(l.fine, ITEMS[l.item].metal); });
  $('f_gstbox').classList.toggle('hidden', !b.gstOn);
  $('f_paid').disabled = b.rtgs; $('f_paid').parentNode.style.opacity = b.rtgs ? .4 : 1;
  if (b.rtgs) $('f_paid').value = '';
  else if (!F.paidTouched) { $('f_paid').value = b.total || ''; b.paid = b.total; }
  var s = '';
  if (b.gstOn) s += b.gstInter ? '<div class="sum"><span>IGST ' + b.gstRate + '%</span><span>' + moneyP(b.igst) + '</span></div>' : '<div class="sum"><span>CGST ' + b.gstRate / 2 + '%</span><span>' + moneyP(b.cgst) + '</span></div><div class="sum"><span>SGST ' + b.gstRate / 2 + '%</span><span>' + moneyP(b.sgst) + '</span></div>';
  if (0 && b.roundOff) s += '<div class="sum muted"><span>Round off</span><span>' + b.roundOff.toFixed(2) + '</span></div>';
  if (billMixed(b)) { var sp = billSplit(b); s += '<div class="sum"><span>Sold</span><span>' + money(sp.sold) + '</span></div><div class="sum"><span>Bought</span><span>' + money(sp.bought) + '</span></div>'; }
  s += diffRowsHtml(b, function (k, v) { return '<div class="sum"><span>' + k + '</span><b>' + v + '</b></div>'; });
  s += '<div class="sum big"><span>' + (b.lines.some(function (l) { return num(l.amount); }) ? (b.type === 'sell' ? 'Total (party pays you)' : 'Total (you pay party)') : 'Total') + '</span><span>' + money(b.total) + '</span></div>';
  $('f_sum').innerHTML = s;
  var due = b.rtgs ? 0 : b.total - num($('f_paid').value);
  $('f_paidlbl').textContent = b.type === 'sell' ? 'Money received now (₹)' : 'Money paid now (₹)';
  $('f_due').innerHTML = (Math.abs(due) >= 1 ? '<div class="sum"><span>' + (b.type === 'sell' ? 'Pending: goes to party Baki' : 'Pending: goes to party Jama') + '</span><b class="' + (b.type === 'sell' ? 'baki' : 'jama') + '">' + money(due) + '</b></div>' : '') + metalHtml(b);
}
function partyHint() {
  var p = partyByName($('f_party').value), hEl = $('f_phint');
  if (!p) { hEl.textContent = $('f_party').value.trim() ? 'New party will be added' : ''; return; }
  if (!$('f_phone').value && p.phone) $('f_phone').value = p.phone;
  var c = compute().party[p.id];
  hEl.innerHTML = c ? balanceText(c) : 'No balance';
}
function balanceText(c) {
  var parts = [];
  ACCTS.forEach(function (a) { var v = c[a]; if (Math.abs(v) > 0.0005) parts.push('<span class="' + (v > 0 ? 'baki' : 'jama') + '">' + acctLabel(a) + ' ' + (v > 0 ? 'Baki ' : 'Jama ') + fmtAcct(a, Math.abs(v)) + '</span>'); });
  return parts.length ? parts.join(' · ') : 'Settled';
}
function saveBill(print) {
  readForm();
  var lines = F.lines.filter(function (l) { return num(l.weight) > 0; });
  if (!lines.length) { toast('Enter weight / quantity'); return; }
  for (var i = 0; i < lines.length; i++) { if (ITEMS[lines[i].item].touch && !num(lines[i].touch)) { toast('Enter touch for ' + ITEMS[lines[i].item].name); return; } }
  var p = F.partyName ? ensureParty(F.partyName, F.phone) : null;
  var b = { id: F.id || uid(), type: F.type, no: F.no, date: F.date, time: F.time, partyId: p ? p.id : '', partyName: p ? p.name : '', lines: lines.map(function (l) { var o = { item: l.item, weight: rMetal(num(l.weight)), touch: l.touch, rate: l.rate }; if (num(l.rw)) o.rw = l.rw; if (num(l.mj)) o.mj = l.mj; o.dir = l.dir || mainDir(); if (l.ex) o.ex = true; if (l.adv) o.adv = true; if (num(l.bp) > 0 && o.dir === 'buy' && l.item === 'kaccha') o.bp = num(l.bp); if (Math.round(num(l.df)) > 0) { o.df = Math.round(num(l.df)); o.dfd = l.dfd === 'out' ? 'out' : 'in'; if (String(l.dfn || '').trim()) o.dfn = String(l.dfn).trim(); } return o; }), gstOn: F.gstOn, gstRate: F.gstRate, gstInter: F.gstInter, paid: F.rtgs ? 0 : (F.paid === '' ? 0 : F.paid), rtgs: !!F.rtgs, mode: F.rtgs ? 'rtgs' : F.mode, note: F.note, rd: true, createdAt: F.createdAt || new Date().toISOString() };
  billCalc(b);
  if (!p && Math.abs(b.due) >= 1) { toast('Enter a party name: this bill has a balance of ' + money(b.due)); return; }
  var bm0 = billMetal(b);
  if (!p && (Math.abs(bm0.silver) > 0.0005 || Math.abs(bm0.gold) > 0.0005)) { toast('Enter a party name: fine metal is pending on this bill'); return; }
  if (F.id) {
    var old = billById(F.id);
    if (old && (old.type !== b.type || old.date !== b.date)) b.no = nextNo(b.type, b.date, b.id);
    D.bills = D.bills.map(function (x) { return x.id === b.id ? b : x; });
  } else {
    b.no = nextNo(b.type, b.date);
    D.bills.push(b);
  }
  save();
  F = null;
  toast('Bill ' + b.no + ' saved');
  stack[stack.length - 1] = { r: 'bill', a: b.id };
  show();
  if (print) printBill(b.id);
}
/* Bill numbers start again from 1 every day (separate series per date). */
function nextNo(type, date, exceptId) {
  var max = 0;
  D.bills.forEach(function (x) { if (x.type === type && x.date === date && x.id !== exceptId) { var m = String(x.no || '').match(/(\d+)\s*$/); if (m) max = Math.max(max, +m[1]); } });
  return (type === 'sell' ? D.settings.sellPrefix : D.settings.buyPrefix) + (max + 1);
}
function billById(id) { for (var i = 0; i < D.bills.length; i++) if (D.bills[i].id === id) return D.bills[i]; return null; }

/* ----- bill view ----- */
V.bill = function (id) {
  var b = billById(id);
  if (!b) return '<div class="empty">Bill not found</div>';
  var h = '<div class="card"><div class="sum"><span><span class="pill ' + b.type + '">' + billKind(b).toUpperCase() + '</span> <b>' + esc(b.no) + '</b></span><span>' + fd(b.date) + ' ' + esc(b.time) + '</span></div>';
  h += '<div class="sum"><span>Party</span><b>' + (b.partyId ? '<a href="#" onclick="App.go(\'party\',\'' + b.partyId + '\');return false">' + esc(b.partyName) + '</a>' : 'Cash') + '</b></div>';
  h += '<div class="tw" style="margin:8px 0"><table class="t"><thead><tr><th>Item</th><th class="n">Wt</th><th class="n">Touch</th><th class="n">Fine</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>';
  b.lines.forEach(function (l) { var it = ITEMS[l.item]; h += '<tr><td>' + lineName(b, l) + (lineNote(l, b) ? '<br><small class="muted">' + lineNote(l, b) + '</small>' : '') + '</td><td class="n">' + w(l.weight) + '</td><td class="n">' + (it.touch || l.touch < 100 ? l.touch : '') + '</td><td class="n">' + (it.touch || l.touch < 100 ? w(l.fine) : '') + '</td><td class="n">' + inr(l.rate) + '</td><td class="n">' + inr(l.amount) + '</td></tr>'; });
  h += '</tbody></table></div>';
  if (b.gstOn) h += '<div class="sum"><span>GST ' + b.gstRate + '%</span><span>' + moneyP(b.cgst + b.sgst + b.igst) + '</span></div>';
  if (billMixed(b)) { var sp = billSplit(b); h += '<div class="sum"><span>Sold</span><span>' + money(sp.sold) + '</span></div><div class="sum"><span>Bought</span><span>' + money(sp.bought) + '</span></div>'; }
  h += diffRowsHtml(b, function (k, v) { return '<div class="sum"><span>' + k + '</span><b>' + v + '</b></div>'; });
  h += '<div class="sum big"><span>' + (billMixed(b) ? (b.type === 'sell' ? 'Total (party pays)' : 'Total (we pay)') : 'Total') + '</span><span>' + money(b.total) + '</span></div>' + metalHtml(b);
  h += '<div class="sum"><span>' + (b.type === 'sell' ? 'Received' : 'Paid') + ' (' + (b.rtgs ? 'RTGS' : 'CASH') + ')</span><span>' + (b.rtgs ? money(b.total) : money(b.paid)) + '</span></div>';
  if (Math.abs(b.due) >= 1) h += '<div class="sum"><span>Balance</span><b class="' + (b.type === 'sell' ? 'baki' : 'jama') + '">' + money(b.due) + '</b></div>';
  if (b.note) h += '<div class="muted" style="margin-top:6px">Note: ' + esc(b.note) + '</div>';
  h += '</div>';
  h += '<div class="btns"><button class="btn gold" onclick="App.printBill(\'' + b.id + '\')">Print / PDF</button>' + (HAS_APP ? '<button class="btn dark" onclick="App.btPrintBill(\'' + b.id + '\')">Bluetooth print</button>' : '') + '<button class="btn" onclick="App.shareBill(\'' + b.id + '\')">Share</button></div>';
  h += '<div class="btns"><button class="btn" onclick="App.editBill(\'' + b.id + '\')">Edit</button><button class="btn red" onclick="App.delBill(\'' + b.id + '\')">Delete</button></div>';
  if (defPaper() === 'slip') {
    var sc = slipCfg(D.settings);
    var inp = function (id, label, val, step) { return '<label class="f" style="margin:0 0 8px"><span>' + label + '</span><input id="' + id + '" type="number" step="' + (step || 'any') + '" inputmode="decimal" value="' + val + '" onchange="App.savePrintSetup(\'' + b.id + '\')"></label>'; };
    h += '<h3>Preview</h3><div class="preview" style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;padding:12px">' +
      '<div style="flex:1 1 300px;max-width:470px;padding:4px 4px 4px 26px;position:relative">' +
      '<div id="pvw" style="text-align:center;font-size:13px;font-weight:600;color:#555;margin-bottom:4px">&larr; ' + (sc.w / 10) + ' cm &rarr;</div>' +
      '<div style="position:relative;margin:0 auto" id="pvwrap"><div id="pvh" style="position:absolute;left:-24px;top:0;bottom:0;writing-mode:vertical-rl;transform:rotate(180deg);text-align:center;font-size:13px;font-weight:600;color:#555">&larr; ' + (sc.h / 10) + ' cm &rarr;</div>' +
      '<div id="pvbox" style="position:relative;background:#fff;border:2px dashed #333;overflow:hidden;box-sizing:content-box"><iframe id="pv" style="border:0;min-height:0;background:#fff;transform-origin:0 0;display:block"></iframe>' +
      '<div id="pvarea" style="position:absolute;border:1px dotted #c08a00;pointer-events:none"></div></div></div>' +
      '<div class="muted" style="font-size:12px;text-align:center;margin-top:6px">Black dashes = paper edge · gold dots = print area</div></div>' +
      '<div style="flex:1 1 260px"><h2 id="ps_title" style="margin-top:0">Paper size: ' + sc.w + ' × ' + sc.h + ' mm</h2>' +
      '<p style="font-size:15px;margin:4px 0">&#128274; <b>Locked</b>: text size 100%, bill at the top of the slip.</p>' +
      '<p class="muted" style="font-size:12px;margin:6px 0 0">Same size on tablet, phone and laptop (v6.3, per Harsh).</p></div></div>';
  } else h += '<h3>Preview</h3><div class="preview"><iframe id="pv"></iframe></div>';
  return h;
};
V.bill_after = function (id) {
  var b = billById(id); if (!b) return;
  var f = $('pv'), paper = defPaper();
  if (paper === 'slip') { // v4.8: true-size page preview, same sizes as the print
    var sc = slipCfg(D.settings), mmpx = 96 / 25.4, pw = sc.w * mmpx, ph = sc.h * mmpx, bx = $('pvbox');
    var avail = bx.parentNode.parentNode.clientWidth - 40, k = Math.min(avail / pw, 560 / ph);
    f.style.width = pw + 'px'; f.style.height = ph + 'px'; f.style.transform = 'scale(' + k + ')';
    bx.style.width = (pw * k) + 'px'; bx.style.height = (ph * k) + 'px';
    if ($('pvwrap')) $('pvwrap').style.width = (pw * k + 4) + 'px';
    var pa = $('pvarea'), aw = Math.min(sc.aw, sc.w - 4), ah = Math.min(sc.ah, sc.h - 4);
    if (pa) { pa.style.left = ((sc.w - aw) / 2 * mmpx * k) + 'px'; pa.style.top = ((sc.h - 2 - ah) / 2 * mmpx * k) + 'px'; pa.style.width = (aw * mmpx * k) + 'px'; pa.style.height = (ah * mmpx * k) + 'px'; }
    if ($('pvw')) $('pvw').innerHTML = '&larr; ' + (sc.w / 10) + ' cm &rarr;'; if ($('pvh')) $('pvh').innerHTML = '&larr; ' + (sc.h / 10) + ' cm &rarr;';
    fitSlip(billHtml(b, 'slip'), function (h) { f.srcdoc = h; });
    return;
  }
  var wide = !(paper === '58' || paper === '80' || paper === 'slip');
  f.srcdoc = billHtml(b, paper === 'ask' ? 'slip' : paper);
  f.onload = function () {
    try {
      var hgt = f.contentDocument.body.scrollHeight + 30;
      if (wide && paper !== 'ask') {
        var box = f.parentNode.clientWidth - 16, scale = Math.min(1, box / 760);
        f.style.width = '760px'; f.style.height = hgt + 'px'; f.style.transform = 'scale(' + scale + ')'; f.style.transformOrigin = '0 0';
        f.parentNode.style.height = (hgt * scale + 16) + 'px'; f.parentNode.style.overflow = 'hidden';
      } else f.style.height = hgt + 'px';
    } catch (e) {}
  };
};
function editBill(id) { F = null; stack[stack.length - 1] = { r: 'newbill', a: id }; show(); }
function delBill(id) {
  var b = billById(id);
  if (!confirm('Delete bill ' + b.no + '? This cannot be undone.')) return;
  D.bills = D.bills.filter(function (x) { return x.id !== id; }); save(); toast('Deleted'); back();
}

/* ---------- printing ---------- */
function billHtml(b, paper) {
  var S = D.settings, slip = paper === 'slip', thermal = paper === '58' || paper === '80' || slip;
  var sl = slipCfg(S), sw = sl.w, sh = sl.h, st = sl.t, sx = sl.l || 0, aw = Math.min(sl.aw, sw - 4), ah = Math.min(sl.ah, sh - 4), px = (sw - aw) / 2, py = (sh - 2 - ah) / 2;
  var width = paper === '58' ? '54mm' : paper === '80' ? '74mm' : slip ? aw + 'mm' : '190mm';
  var nl = b.lines.length, sfs = nl > 6 ? 13 : nl > 4 ? 15 : nl > 2 ? 17 : 20;
  var party = partyById(b.partyId) || {};
  var title = billMixed(b) ? 'SALE &amp; PURCHASE BILL' : b.type === 'sell' ? (b.gstOn ? 'TAX INVOICE' : 'SALE BILL') : 'PURCHASE BILL';
  var css = '@page{size:' + (slip ? sw + 'mm ' + sh + 'mm' : thermal ? (paper === '58' ? '58mm' : '80mm') + ' auto' : (paper === 'a5' ? 'A5' : 'A4')) + ';margin:' + (slip ? '0' : thermal ? '2mm' : '10mm') + '}' +
    (slip ? 'html,body{margin:0;padding:0}body{font-family:Arial,Helvetica,sans-serif;color:#000;box-sizing:border-box;width:' + sw + 'mm;height:' + (sh - 2) + 'mm;padding:' + py + 'mm ' + px + 'mm;display:flex;flex-direction:column;justify-content:center;overflow:hidden;font-size:' + sfs + 'px}.wrap{width:100%' + (st || sx ? ';transform:translate(' + sx + 'mm,' + st + 'mm)' : '') + '}'
      : 'body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0 auto;width:' + width + ';font-size:' + (thermal ? (paper === '58' ? '10px' : '11.5px') : '12.5px') + '}') +
    'h1{font-size:' + (slip ? '1.5em' : thermal ? '15px' : '22px') + ';margin:0}.c{text-align:center}.r{text-align:right}table{width:100%;border-collapse:collapse}' +
    'th,td{padding:' + (thermal ? '2px 1px' : '5px 6px') + ';vertical-align:top}' +
    (thermal ? 'th{border-bottom:1px dashed #000;text-align:left}.hr{border-top:1px dashed #000;margin:4px 0}' : 'th,td.b{border:1px solid #555}th{background:#f1e7cf;text-align:left}.hr{border-top:1px solid #000;margin:8px 0}.box{border:1px solid #555;padding:8px}') +
    (slip ? 'th,td{padding:0.8mm 0.5mm}.hr{margin:1.6mm 0}' : '') +
    '.it th+th,.it td+td{border-left:1px solid #000}.it th,.it td{padding-left:4px;padding-right:4px}.tot td{font-weight:bold}.big{font-size:' + (slip ? '1.2em' : thermal ? '13px' : '16px') + ';font-weight:bold}.muted{color:#444}.ttl{font-weight:bold;letter-spacing:1px}';
  var h = '<!doctype html><html><head><meta charset="utf-8"><style>' + css + '</style></head><body>' + (slip ? '<div class="wrap">' : '');
  h += '<div class="c"><h1>' + esc(S.shopName) + '</h1>' + (S.tagline ? '<div>' + esc(S.tagline) + '</div>' : '') + (S.address ? '<div>' + esc(S.address).replace(/\n/g, '<br>') + '</div>' : '') + (S.phone ? '<div>Ph: ' + esc(S.phone) + '</div>' : '') + '</div>';
  h += '<div class="hr"></div><div class="c ttl">' + title + '</div>';
  if (thermal) {
    h += '<table><tr><td>No: <b>' + esc(b.no) + '</b></td><td class="r">' + fd(b.date) + ' ' + esc(b.time) + '</td></tr></table>';
    h += '<div>' + (b.type === 'sell' ? 'To' : 'From') + ': <b>' + esc(b.partyName || 'Cash') + '</b>' + (party.phone ? ' (' + esc(party.phone) + ')' : '') + '</div><div class="hr"></div>';
    h += '<table class="it"><tr><th>Item</th><th class="r">Wt</th><th class="r">Rate</th><th class="r">Amt</th></tr>';
    b.lines.forEach(function (l) {
      var it = ITEMS[l.item];
      h += '<tr><td>' + lineName(b, l) + (lineNote(l, b) ? '<br><span class="muted">' + lineNote(l, b) + '</span>' : '') + '</td><td class="r">' + w(l.weight) + ' <span class="muted">' + unitOf(it.metal) + '</span>' + (it.touch || l.touch < 100 ? '<br><span class="muted">T ' + l.touch + '%</span><br><span class="muted">F ' + w(l.fine) + '</span>' : '') + '</td><td class="r">' + inr(l.rate) + '</td><td class="r">' + inr(l.amount) + '</td></tr>';
    });
    h += '</table><div class="hr"></div><table>';
  } else {
    h += '<table style="margin:8px 0"><tr><td class="box" style="width:55%"><div class="muted">' + (b.type === 'sell' ? 'Billed to' : 'Purchased from') + '</div><b>' + esc(b.partyName || 'Cash') + '</b>' + (party.address ? '<br>' + esc(party.address) : '') + (party.phone ? '<br>Ph: ' + esc(party.phone) : '') + '</td>';
    h += '<td class="box"><div>Bill No: <b>' + esc(b.no) + '</b></div><div>Date: ' + fd(b.date) + ' ' + esc(b.time) + '</div>' + (b.gstOn ? '<div>Place of supply: ' + (b.gstInter ? 'Inter-state' : 'Intra-state') + '</div>' : '') + '</td></tr></table>';
    h += '<table><tr><th>#</th><th>Description</th><th class="r">Weight</th><th class="r">Touch</th><th class="r">Fine</th><th class="r">Rate</th><th class="r">Amount (₹)</th></tr>';
    b.lines.forEach(function (l, i) {
      var it = ITEMS[l.item];
      h += '<tr><td class="b">' + (i + 1) + '</td><td class="b">' + lineName(b, l) + (lineNote(l, b) ? '<br><small>' + lineNote(l, b) + '</small>' : '') + '</td><td class="b r">' + w(l.weight, it.metal) + '</td><td class="b r">' + (it.touch || l.touch < 100 ? l.touch + '%' : '') + '</td><td class="b r">' + (it.touch || l.touch < 100 ? w(l.fine) : '') + '</td><td class="b r">' + inr(l.rate) + '<br><small>' + rateLbl(it.metal) + '</small></td><td class="b r">' + inr(l.amount, 2) + '</td></tr>';
    });
    h += '</table><table style="margin-top:8px"><tr><td style="width:55%" class="muted">Amount in words:<br><b>Rupees ' + amountWords(b.total) + ' Only</b></td><td><table>';
  }
  if (b.gstOn) {
    if (b.gstInter) h += '<tr><td>IGST ' + b.gstRate + '%</td><td class="r">' + inr(b.igst, 2) + '</td></tr>';
    else h += '<tr><td>CGST ' + b.gstRate / 2 + '%</td><td class="r">' + inr(b.cgst, 2) + '</td></tr><tr><td>SGST ' + b.gstRate / 2 + '%</td><td class="r">' + inr(b.sgst, 2) + '</td></tr>';
  }
  if (0 && b.roundOff) h += '<tr><td>Round off</td><td class="r">' + b.roundOff.toFixed(2) + '</td></tr>';
  if (billMixed(b)) { var sp2 = billSplit(b); h += '<tr><td>Sold</td><td class="r">' + inr(sp2.sold) + '</td></tr><tr><td>Bought</td><td class="r">' + inr(sp2.bought) + '</td></tr>'; }
  h += diffRowsHtml(b, function (k, v) { return '<tr><td>' + k + '</td><td class="r">' + v + '</td></tr>'; });
  h += '<tr class="big"><td>' + (billMixed(b) ? (b.type === 'sell' ? 'TOTAL (party pays)' : 'TOTAL (we pay)') : 'TOTAL') + '</td><td class="r">₹' + inr(b.total) + '</td></tr>';
  // v5.4 (thermal/slip): party's earlier cash Baki/Jama goes between TOTAL and Received, Balance = after this bill
  var ob = thermal && b.partyId && !b.rtgs ? partyBalAround(b) : null, oc = ob ? Math.round(ob.before.cash || 0) : 0, hadOld = Math.abs(oc) >= 1;
  if (hadOld) {
    var osg = (oc > 0) === (b.type === 'sell') ? 1 : -1, ta = b.total + osg * Math.abs(oc);
    h += '<tr><td>' + (oc > 0 ? 'Baki' : 'Jama') + ' (old)</td><td class="r">' + (osg > 0 ? '+ ' : '− ') + inr(Math.abs(oc)) + '</td></tr>';
    // v6.1: TOTAL + Baki = Total amount, then − Received = Balance (per Harsh)
    h += '<tr class="tot"><td>Total amount</td><td class="r">' + (ta < 0 ? '− ' : '') + inr(Math.abs(ta)) + '</td></tr>';
  }
  h += '<tr><td>' + (b.type === 'sell' ? 'Received' : 'Paid') + ' (' + (b.rtgs ? 'RTGS' : 'CASH') + ')</td><td class="r">' + (hadOld ? '− ' : '') + inr(b.rtgs ? b.total : b.paid) + '</td></tr>';
  if (hadOld) { var nc = Math.round(ob.after.cash || 0); h += '<tr class="tot"><td>Balance' + (Math.abs(nc) >= 1 ? ' (' + (nc > 0 ? 'Baki' : 'Jama') + ')' : '') + '</td><td class="r">' + (Math.abs(nc) >= 1 ? inr(Math.abs(nc)) : 'Settled') + '</td></tr>'; }
  else if (Math.abs(b.due) >= 1) h += '<tr class="tot"><td>Balance</td><td class="r">' + inr(b.due) + '</td></tr>';
  if (thermal) {
    h += '</table>';
    if (b.partyId && !hadOld) { var c = compute().party[b.partyId]; if (c) h += '<div class="hr"></div><div class="muted">Party balance: ' + balancePlain(c) + '</div>'; }
    if (b.note) h += '<div class="muted">Note: ' + esc(b.note) + '</div>';
    h += '<div class="hr"></div><div class="c">' + esc(S.footer) + '</div>' + (slip ? '</div>' : '<br>');
  } else {
    h += '</table></td></tr></table>';
    if (b.partyId) { var c2 = compute().party[b.partyId]; if (c2) h += '<div class="muted" style="margin-top:6px">Party balance after this bill: ' + balancePlain(c2) + '</div>'; }
    if (b.note) h += '<div style="margin-top:6px">Note: ' + esc(b.note) + '</div>';
    h += '<table style="margin-top:40px"><tr><td class="muted" style="width:60%">' + esc(S.terms) + '<br>' + esc(S.footer) + '</td><td class="r">For <b>' + esc(S.shopName) + '</b><br><br><br>Authorised Signatory</td></tr></table>';
  }
  if (slip) h += '<script>(function(){var b=document.body,w=document.querySelector(".wrap");if(!w)return;var cs=getComputedStyle(b),av=b.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom),f=parseFloat(cs.fontSize);if(!(av>0)||!w.scrollHeight||!w.clientWidth)return;function ok(){return w.scrollHeight<=av&&w.scrollWidth<=w.clientWidth+1;}while(f<34){b.style.fontSize=(f+0.5)+"px";if(!ok()){b.style.fontSize=f+"px";break;}f+=0.5;}while(!ok()&&f>8){f-=0.5;b.style.fontSize=f+"px";}var lh=1.15;w.style.lineHeight=lh;while(lh<3.2){w.style.lineHeight=(lh+0.05);if(!ok()){w.style.lineHeight=lh;break;}lh+=0.05;}})();</script>';
  return h + '</body></html>';
}
function defPaper() {
  var p = D.settings.paper;
  if (p === '58' || p === '80' || !p) p = 'slip'; // v4.6: Print always fills the full slip page (2/3 inch rolls use Bluetooth print)
  return p;
}
function slipCfg(S) {
  return { w: 102, h: 142, t: 0, l: 0, z: 100, aw: 96, ah: 134 }; // v6.3: slip size LOCKED at 102 x 142, text 100% on every device (per Harsh) // v6.1: back to 102 x 142, text 100% until a new setup is saved (per Harsh). v4.6: paper 10.2 x 14.2 cm, bill fills the page (old 155 mm setting replaced)
  var w = num(S.slipW) || 102, h = num(S.slipH) || 142;
  var nw = !!S.slip49; // v4.9: older move/text settings were made for the centred layout, so start fresh
  return { w: w, h: h, t: nw && S.slipTop != null ? num(S.slipTop) : 0, l: nw ? num(S.slipLeft) || 0 : 0, z: nw ? num(S.slipZoom) || 100 : 100, aw: num(S.slipAW) || w - 6, ah: num(S.slipAH) || h - 8 };
}
/* v5.1: party Baki/Jama just before this bill and after it (for the bill print) */
function partyBalAround(b) {
  if (!b.partyId) return null;
  function key(x) { return (x.date || '') + ' ' + (x.time || '') + ' ' + (x.createdAt || ''); }
  var k = key(b), ob = D.bills, oe = D.entries, r = {};
  try {
    D.bills = ob.filter(function (x) { return x.id !== b.id && key(x) < k; }); D.entries = oe.filter(function (x) { return key(x) < k; });
    r.before = compute().party[b.partyId] || { cash: 0, silver: 0, gold: 0 };
    D.bills = D.bills.concat([b]);
    r.after = compute().party[b.partyId] || { cash: 0, silver: 0, gold: 0 };
  } finally { D.bills = ob; D.entries = oe; }
  return r;
}
function balRows(c, pre, bold) {
  var h = '';
  ACCTS.forEach(function (a) { var v = c[a] || 0; if (Math.abs(v) > 0.0005) h += '<tr' + (bold ? ' class="tot"' : '') + '><td>' + pre + ' ' + (a === 'cash' ? '' : acctLabel(a) + ' ') + (v > 0 ? 'Baki' : 'Jama') + '</td><td class="r">' + (a === 'cash' ? inr(Math.abs(v)) : w(Math.abs(v), a)) + '</td></tr>'; });
  return h || '<tr' + (bold ? ' class="tot"' : '') + '><td>' + pre + ' balance</td><td class="r">Nil</td></tr>';
}
function balancePlain(c) {
  var p = [];
  ACCTS.forEach(function (a) { var v = c[a]; if (Math.abs(v) > 0.0005) p.push(acctLabel(a) + ' ' + (v > 0 ? 'Baki ' : 'Jama ') + (a === 'cash' ? 'Rs.' + inr(Math.abs(v)) : w(Math.abs(v), a))); });
  return p.length ? p.join(', ') : 'Settled';
}
function printHtml(html, job, paper) {
  if (HAS_APP) { if (paper === 'slip') { var sc = slipCfg(D.settings); paper = 'slip:' + sc.w + 'x' + sc.h; } Android.printHtml(html, job, paper); return; }
  var f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = function () { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(function () { f.remove(); }, 2000); };
}
function printBill(id, paper) {
  var b = billById(id);
  paper = paper || defPaper();
  if (paper === '58' || paper === '80') paper = 'slip';
  if (!paper || paper === 'ask') {
    openModal('<h3>Print size</h3><div class="btns"><button class="btn" onclick="App.closeModal();App.printBill(\'' + id + '\',\'slip\')">Full page slip (10.2 × 14.2 cm)</button><button class="btn" onclick="App.closeModal();App.printBill(\'' + id + '\',\'a4\')">A4 / PDF</button></div>');
    return;
  }
  var html = billHtml(b, paper);
  if (paper === 'slip') fitSlip(html, function (h) {
    // v6.2: same for the website opened in a browser on an Android phone/tablet (its print screen also centres on A4)
    if (HAS_APP || /Android/i.test(navigator.userAgent || '')) {
      // v5.0: the phone's print service only has A4 and centres the page on it, which pushed the bill
      // ~7 cm down the slip. Print an A4 page with the bill at the top centre: the slip is fed centred, so it lands on the slip.
      h = h.replace(/@page\{size:[^;]*;margin:0\}/, '@page{size:A4;margin:0}').replace('</style>', 'html{width:210mm;height:297mm;margin:0}body{margin:3mm auto 0 !important}</style>');
      printHtml(h, 'Bill ' + b.no, 'a4');
    } else printHtml(h, 'Bill ' + b.no, paper);
  });
  else printHtml(html, 'Bill ' + b.no, paper);
}
/* v4.7: size the slip text here (on screen), then print fixed sizes. The phone's print view
   can't measure text, so it used to grow the text until it ran off the page. */
function fitSlip(html, cb) {
  var sc = slipCfg(D.settings), done = false, f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:-3000px;top:0;border:0;visibility:hidden;width:' + sc.w + 'mm;height:' + sc.h + 'mm';
  function fin(fs, lh) {
    if (done) return; done = true;
    try { f.remove(); } catch (e) {}
    var out = html.replace(/<script>[\s\S]*?<\/script>/, '');
    if (fs && sc.z !== 100) fs = (Math.round(parseFloat(fs) * sc.z / 10) / 10) + 'px';
    // v4.9: sizes in mm (not screen px) and bill starts at the top, so the printer can't shrink it or push it down
    if (fs) fs = (Math.round(parseFloat(fs) * 25.4 / 96 * 100) / 100) + 'mm';
    out = out.replace('</style>', 'body{justify-content:flex-start !important}</style>');
    if (fs) out = out.replace('</style>', 'body{font-size:' + fs + ' !important}.wrap{line-height:' + (lh || '1.15') + ' !important}</style>');
    cb(out);
  }
  f.onload = function () {
    try {
      var d = f.contentDocument, bd = d.body, w = d.querySelector('.wrap');
      fin(bd.style.fontSize, w && w.style.lineHeight);
    } catch (e) { fin(); }
  };
  setTimeout(function () { fin(); }, 3000);
  f.srcdoc = html;
  document.body.appendChild(f);
}

/* ESC/POS for Bluetooth thermal printers */
function escpos(lines) {
  var out = [0x1b, 0x40];
  lines.forEach(function (ln) {
    var t = typeof ln === 'string' ? { t: ln } : ln;
    out.push(0x1b, 0x61, t.c ? 1 : 0);
    out.push(0x1b, 0x45, t.b ? 1 : 0);
    out.push(0x1d, 0x21, t.big ? 0x11 : 0);
    var s = String(t.t).replace(/₹/g, 'Rs.');
    for (var i = 0; i < s.length; i++) { var code = s.charCodeAt(i); out.push(code < 128 ? code : 63); }
    out.push(0x0a);
  });
  out.push(0x1d, 0x21, 0, 0x1b, 0x45, 0, 0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00);
  var bin = ''; out.forEach(function (c) { bin += String.fromCharCode(c); });
  return btoa(bin);
}
function lr(l, r, W) { l = String(l); r = String(r); var sp = W - l.length - r.length; if (sp < 1) { l = l.slice(0, W - r.length - 1); sp = 1; } return l + new Array(sp + 1).join(' ') + r; }
function billText(b, W) {
  var S = D.settings, L = [], dash = new Array(W + 1).join('-');
  L.push({ t: S.shopName, c: 1, b: 1, big: W >= 32 && S.shopName.length <= W / 2 });
  if (S.address) S.address.split('\n').forEach(function (a) { L.push({ t: a, c: 1 }); });
  if (S.phone) L.push({ t: 'Ph: ' + S.phone, c: 1 });
  L.push(dash);
  L.push({ t: billMixed(b) ? 'SALE & PURCHASE BILL' : b.type === 'sell' ? (b.gstOn ? 'TAX INVOICE' : 'SALE BILL') : 'PURCHASE BILL', c: 1, b: 1 });
  L.push(lr('No: ' + b.no, fd(b.date) + ' ' + (b.time || ''), W));
  L.push((b.type === 'sell' ? 'To: ' : 'From: ') + (b.partyName || 'Cash'));
  L.push(dash);
  b.lines.forEach(function (l) {
    var it = ITEMS[l.item];
    L.push({ t: lineName(b, l), b: 1 });
    if (lineNote(l, b)) L.push(' ' + lineNote(l, b));
    if (it.touch || l.touch < 100) L.push(lr(' Wt ' + w(l.weight) + ' T ' + l.touch + '%', 'Fine ' + w(l.fine), W));
    L.push(lr(' ' + (l.rw ? w(l.rw) : it.touch ? w(pf(l)) : w(l.weight)) + ' ' + unitOf(it.metal) + ' x ' + inr(l.rate), inr(l.amount), W));
  });
  L.push(dash);
  if (b.gstOn) {
    if (b.gstInter) L.push(lr('IGST ' + b.gstRate + '%', inr(b.igst, 2), W));
    else { L.push(lr('CGST ' + b.gstRate / 2 + '%', inr(b.cgst, 2), W)); L.push(lr('SGST ' + b.gstRate / 2 + '%', inr(b.sgst, 2), W)); }
  }
  if (0 && b.roundOff) L.push(lr('Round off', b.roundOff.toFixed(2), W));
  if (billMixed(b)) { var sp3 = billSplit(b); L.push(lr('Sold', inr(sp3.sold), W)); L.push(lr('Bought', inr(sp3.bought), W)); }
  (function () { var d = billDiff(b); if (d.inn) L.push(lr('Diff. In', diffSign(b, 1).replace('\u2212', '-') + inr(d.inn), W)); if (d.out) L.push(lr('Diff. Out', diffSign(b, -1).replace('\u2212', '-') + inr(d.out), W)); })();
  L.push({ t: lr(billMixed(b) ? (b.type === 'sell' ? 'TOTAL(party pays)' : 'TOTAL (we pay)') : 'TOTAL', 'Rs.' + inr(b.total), W), b: 1 });
  L.push(lr((b.type === 'sell' ? 'Received' : 'Paid') + (b.rtgs ? ' RTGS' : ''), inr(b.rtgs ? b.total : b.paid), W));
  if (Math.abs(b.due) >= 1) L.push({ t: lr('Balance', inr(b.due), W), b: 1 });
  if (b.partyId) { var c = compute().party[b.partyId]; if (c) { L.push(dash); L.push('Party bal: ' + balancePlain(c)); } }
  L.push(dash);
  if (S.footer) L.push({ t: S.footer, c: 1 });
  return L;
}
var btPending = null;
function btPrintBill(id) {
  var S = D.settings, b = billById(id);
  if (!S.btPrinter) { toast('Choose your Bluetooth printer first'); btPending = id; go('printer'); return; }
  toast('Printing on ' + (S.btName || 'printer') + '…');
  Android.btPrint(S.btPrinter, escpos(billText(b, num(S.btWidth) || 32)));
}
function shareBill(id) {
  var b = billById(id), S = D.settings;
  var t = S.shopName + '\n' + billKind(b) + ' bill ' + b.no + ' · ' + fd(b.date) + '\n' + (b.partyName || 'Cash') + '\n';
  b.lines.forEach(function (l) { var it = ITEMS[l.item]; t += lineName(b, l) + (lineNote(l, b) ? ' [' + lineNote(l, b) + ']' : '') + ': ' + w(l.weight, it.metal) + (it.touch || l.touch < 100 ? ' @' + l.touch + '% = ' + w(l.fine, it.metal) + ' fine' : '') + ' x ' + inr(l.rate) + ' = Rs.' + inr(l.amount) + '\n'; });
  if (b.gstOn) t += 'GST ' + b.gstRate + '%: Rs.' + inr(b.cgst + b.sgst + b.igst, 2) + '\n';
  if (billMixed(b)) { var sp4 = billSplit(b); t += 'Sold: Rs.' + inr(sp4.sold) + '\nBought: Rs.' + inr(sp4.bought) + '\n'; }
  (function () { var d = billDiff(b); if (d.inn) t += 'Difference In: Rs.' + inr(d.inn) + '\n'; if (d.out) t += 'Difference Out: Rs.' + inr(d.out) + '\n'; })();
  t += 'Total' + (billMixed(b) ? (b.type === 'sell' ? ' (party pays)' : ' (we pay)') : '') + ': Rs.' + inr(b.total) + '\n' + (b.type === 'sell' ? 'Received' : 'Paid') + (b.rtgs ? ' (RTGS)' : '') + ': Rs.' + inr(b.rtgs ? b.total : b.paid);
  if (Math.abs(b.due) >= 1) t += '\nBalance: Rs.' + inr(b.due);
  shareText(t);
}
function shareText(t) {
  if (HAS_APP) Android.shareText(t);
  else if (navigator.share) navigator.share({ text: t }).catch(function () {});
  else { try { navigator.clipboard.writeText(t); toast('Copied to clipboard'); } catch (e) { alert(t); } }
}

/* ----- Baki / Jama ----- */
var bjState = { tab: 'baki', acct: 'all', q: '' };
V.baki = function () {
  var c = compute(), h = '';
  var baki = { cash: 0, silver: 0, gold: 0 }, jama = { cash: 0, silver: 0, gold: 0 };
  Object.keys(c.party).forEach(function (id) { ACCTS.forEach(function (a) { var v = c.party[id][a]; if (v > 0.0005) baki[a] += v; else if (v < -0.0005) jama[a] -= v; }); });
  h += '<div class="grid" style="margin-bottom:12px">';
  h += tile('<span class="baki">Baki (to receive)</span>', '<span class="baki">' + money(baki.cash) + '</span>', 'Silver ' + w(baki.silver, 'silver') + ' · Gold ' + w(baki.gold, 'gold'));
  h += tile('<span class="jama">Jama (to pay)</span>', '<span class="jama">' + money(jama.cash) + '</span>', 'Silver ' + w(jama.silver, 'silver') + ' · Gold ' + w(jama.gold, 'gold'));
  h += '</div>';
  h += '<div class="seg"><button class="' + (bjState.tab === 'baki' ? 'on' : '') + '" onclick="App.setBJ({tab:\'baki\'})">Baki (to receive)</button><button class="' + (bjState.tab === 'jama' ? 'on' : '') + '" onclick="App.setBJ({tab:\'jama\'})">Jama (to pay)</button><button class="' + (bjState.tab === 'all' ? 'on' : '') + '" onclick="App.setBJ({tab:\'all\'})">All</button></div>';
  h += '<input placeholder="Search party" value="' + esc(bjState.q) + '" oninput="App.bjSearch(this.value)" style="margin-bottom:10px">';
  h += '<div class="card" id="bjlist">' + bjList(c) + '</div>';
  h += '<button class="fab" onclick="App.go(\'entry\',{kind:\'' + (bjState.tab === 'jama' ? 'jama' : 'baki') + '\'})">+ Entry</button>';
  return h;
};
function bjList(c) {
  c = c || compute();
  var q = bjState.q.toLowerCase();
  var rows = D.parties.filter(function (p) {
    if (q && p.name.toLowerCase().indexOf(q) < 0) return false;
    var b = c.party[p.id]; if (!b) return bjState.tab === 'all' && !!q;
    var accts = bjState.acct === 'all' ? ACCTS : [bjState.acct];
    return accts.some(function (a) { var v = b[a]; return bjState.tab === 'baki' ? v > 0.0005 : bjState.tab === 'jama' ? v < -0.0005 : Math.abs(v) > 0.0005 || !!q; });
  }).sort(function (a, b) { return a.name.localeCompare(b.name); });
  if (!rows.length) return '<div class="empty">Nothing pending here.</div>';
  return '<div class="list">' + rows.map(function (p) {
    var b = c.party[p.id] || { cash: 0, silver: 0, gold: 0 };
    var r = ACCTS.filter(function (a) { return Math.abs(b[a]) > 0.0005; }).map(function (a) { return '<div class="' + (b[a] > 0 ? 'baki' : 'jama') + '">' + acctLabel(a) + ' ' + fmtAcct(a, Math.abs(b[a])) + ' ' + (b[a] > 0 ? 'Baki' : 'Jama') + '</div>'; }).join('') || '<div class="muted">Settled</div>';
    return '<div class="it click" onclick="App.go(\'party\',\'' + p.id + '\')"><div class="l"><b>' + esc(p.name) + '</b><small>' + esc(p.phone || '') + '</small></div><div class="r">' + r + '</div></div>';
  }).join('') + '</div>';
}

/* ----- party ledger ----- */
function partyLedger(pid) {
  var rows = [];
  D.bills.forEach(function (b) {
    if (b.partyId !== pid) return;
    var sgn = b.type === 'sell' ? 1 : -1;
    rows.push({ date: b.date, time: b.time, sortKey: b.date + (b.time || '') + 'b', text: (b.type === 'sell' ? 'Sale ' : 'Purchase ') + b.no + ' (' + money(b.total) + ', ' + (b.rtgs ? 'RTGS' : (b.type === 'sell' ? 'recd ' : 'paid ') + money(b.paid)) + ')', d: (function () { var bm = billMetal(b); return { cash: b.rtgs ? 0 : sgn * (b.total - b.paid), silver: bm.silver, gold: bm.gold }; })(), bill: b.id });
  });
  D.entries.forEach(function (e) {
    if (e.partyId !== pid) return;
    var a = acctOfItem(e.item), q = num(e.qty), d = { cash: 0, silver: 0, gold: 0 }, txt = KIND[e.kind].short;
    if (e.kind === 'baki' || e.kind === 'pay') d[a] = q;
    else if (e.kind === 'jama' || e.kind === 'recv') d[a] = -q;
    if (e.item !== 'cash') txt += ' ' + ITEMS[e.item].name + (num(e.weight) && ITEMS[e.item].touch ? ' ' + w(e.weight) + '@' + e.touch : '');
    if (e.note) txt += ' · ' + e.note;
    rows.push({ date: e.date, sortKey: e.date + (e.time || '') + 'e', text: txt, d: d, entry: e.id });
  });
  rows.sort(function (a, b) { return a.sortKey.localeCompare(b.sortKey); });
  var bal = { cash: 0, silver: 0, gold: 0 };
  rows.forEach(function (r) { ACCTS.forEach(function (a) { bal[a] += r.d[a]; }); r.bal = { cash: bal.cash, silver: bal.silver, gold: bal.gold }; });
  return { rows: rows, bal: bal };
}
V.party = function (pid) {
  var p = partyById(pid); if (!p) return '<div class="empty">Party not found</div>';
  var L = partyLedger(pid), h = '';
  h += '<div class="card"><div class="sum"><b style="font-size:17px">' + esc(p.name) + '</b><button class="btn small" onclick="App.editParty(\'' + pid + '\')">Edit</button></div><div class="muted">' + esc(p.phone || '') + (p.address ? ' · ' + esc(p.address) : '') + '</div>';
  h += '<div class="grid" style="margin-top:10px">' + ACCTS.map(function (a) { var v = L.bal[a]; return tile(acctLabel(a), '<span class="' + (v > 0.0005 ? 'baki' : v < -0.0005 ? 'jama' : '') + '">' + fmtAcct(a, Math.abs(v)) + '</span>', v > 0.0005 ? 'Baki (they owe)' : v < -0.0005 ? 'Jama (we owe)' : 'Settled', a === 'cash' ? '' : a); }).join('') + '</div></div>';
  h += '<div class="btns"><button class="btn gold" onclick="App.go(\'entry\',{kind:\'recv\',partyId:\'' + pid + '\'})">Received</button><button class="btn dark" onclick="App.go(\'entry\',{kind:\'pay\',partyId:\'' + pid + '\'})">Paid / Given</button></div>';
  h += '<div class="btns"><button class="btn" onclick="App.go(\'entry\',{kind:\'baki\',partyId:\'' + pid + '\'})">+ Baki</button><button class="btn" onclick="App.go(\'entry\',{kind:\'jama\',partyId:\'' + pid + '\'})">+ Jama</button><button class="btn" onclick="App.newBillFor(\'' + pid + '\')">+ Bill</button></div>';
  if (Math.abs(L.bal.silver) > 0.0005 || Math.abs(L.bal.gold) > 0.0005) h += '<div class="btns"><button class="btn gold" onclick="App.rateFix(\'' + pid + '\')">Rate fix (Bhav kata)</button></div>';
  h += '<div class="btns" style="margin-bottom:12px"><button class="btn" onclick="App.printLedger(\'' + pid + '\')">Print statement</button><button class="btn" onclick="App.shareBal(\'' + pid + '\')">Share balance</button></div>';
  h += '<div class="tw"><table class="t"><thead><tr><th>Date</th><th>Details</th><th class="n">Cash</th><th class="n">Silver</th><th class="n">Gold</th></tr></thead><tbody>';
  if (!L.rows.length) h += '<tr><td colspan="5" class="empty">No transactions</td></tr>';
  L.rows.slice().reverse().forEach(function (r) {
    var click = r.bill ? 'App.go(\'bill\',\'' + r.bill + '\')' : 'App.go(\'entry\',{id:\'' + r.entry + '\'})';
    h += '<tr class="click" onclick="' + click + '"><td>' + fd(r.date) + '</td><td style="white-space:normal;min-width:140px">' + esc(r.text) + '</td>' + ACCTS.map(function (a) { var v = r.d[a]; return '<td class="n">' + (Math.abs(v) > 0.0005 ? '<span class="' + (v > 0 ? 'baki' : 'jama') + '">' + (a === 'cash' ? inr(v) : (+v).toFixed(3)) + '</span><br>' : '') + '<small class="muted">' + (a === 'cash' ? inr(r.bal[a]) : r.bal[a].toFixed(3)) + '</small></td>'; }).join('') + '</tr>';
  });
  h += '</tbody></table></div><p class="muted" style="font-size:12px">Red = Baki (party owes shop), green = Jama (shop owes party). Small grey figure is the running balance.</p>';
  return h;
};
function rateFix(pid, metal) {
  var L = partyLedger(pid);
  metal = metal || (Math.abs(L.bal.silver) > 0.0005 ? 'silver' : 'gold');
  var v = L.bal[metal], u = unitOf(metal), other = metal === 'silver' ? 'gold' : 'silver';
  openModal('<h3>Rate fix (Bhav kata)</h3>' +
    (Math.abs(L.bal[other]) > 0.0005 ? '<div class="btns"><button class="btn' + (metal === 'silver' ? ' gold' : '') + '" onclick="App.rateFix(\'' + pid + '\',\'silver\')">Silver</button><button class="btn' + (metal === 'gold' ? ' gold' : '') + '" onclick="App.rateFix(\'' + pid + '\',\'gold\')">Gold</button></div>' : '') +
    '<p class="muted">' + acctLabel(metal) + ' now: <b class="' + (v > 0 ? 'baki' : 'jama') + '">' + (v > 0 ? 'Baki ' : 'Jama ') + w(Math.abs(v), metal) + '</b></p>' +
    '<label class="f"><span>Weight to fix (' + u + ')</span><input id="rf_q" type="number" step="any" inputmode="decimal" value="' + r3(Math.abs(v)) + '" oninput="App.rfCalc(\'' + metal + '\')"></label>' +
    '<label class="f"><span>Rate (' + rateLbl(metal) + ')</span><input id="rf_r" type="number" step="any" inputmode="decimal" oninput="App.rfCalc(\'' + metal + '\')"></label>' +
    '<label class="f"><span>Date</span><input id="rf_d" type="date" value="' + today() + '"></label>' +
    '<div class="sum"><span>Amount</span><b id="rf_a">₹0</b></div>' +
    '<div class="btns"><button class="btn gold" onclick="App.saveRateFix(\'' + pid + '\',\'' + metal + '\')">Save</button><button class="btn" onclick="App.closeModal()">Cancel</button></div>');
}
function rfCalc(metal) { var a = num($('rf_q').value) * num($('rf_r').value) / ratePer(metal); $('rf_a').textContent = money(a); }
function saveRateFix(pid, metal) {
  var p = partyById(pid), L = partyLedger(pid), q = r3(num($('rf_q').value)), rate = num($('rf_r').value), d = $('rf_d').value || today();
  if (!(q > 0)) { toast('Enter weight'); return; }
  if (!(rate > 0)) { toast('Enter rate'); return; }
  var amt = Math.round(q * rate / ratePer(metal)), baki = L.bal[metal] > 0, fid = uid(), t = nowTime(), now = new Date().toISOString();
  var note = 'Bhav kata ' + w(q, metal) + ' @ ' + inr(rate);
  D.entries.push({ id: uid(), fixId: fid, kind: baki ? 'jama' : 'baki', date: d, time: t, item: metal, weight: q, touch: 100, qty: q, note: note, mode: '', partyId: pid, partyName: p.name, createdAt: now });
  D.entries.push({ id: uid(), fixId: fid, kind: baki ? 'baki' : 'jama', date: d, time: t, item: 'cash', qty: amt, note: note, mode: 'cash', partyId: pid, partyName: p.name, createdAt: now });
  save(); closeModal(); toast('Rate fixed: ' + money(amt)); show();
}
function newBillFor(pid) { var p = partyById(pid); newBillState(); F.partyName = p.name; F.phone = p.phone; go('newbill'); }
function editParty(pid) {
  var p = partyById(pid);
  openModal('<h3>Edit party</h3><label class="f"><span>Name</span><input id="pe_n" value="' + esc(p.name) + '"></label><label class="f"><span>Mobile</span><input id="pe_p" inputmode="tel" value="' + esc(p.phone) + '"></label><label class="f"><span>Address</span><input id="pe_a" value="' + esc(p.address) + '"></label><div class="btns"><button class="btn gold" onclick="App.saveParty(\'' + pid + '\')">Save</button><button class="btn red" onclick="App.delParty(\'' + pid + '\')">Delete</button></div>');
}
function saveParty(pid) {
  var p = partyById(pid), n = $('pe_n').value.trim();
  if (!n) { toast('Name required'); return; }
  var other = partyByName(n); if (other && other.id !== pid) { toast('Another party has this name'); return; }
  p.name = n; p.phone = $('pe_p').value.trim(); p.address = $('pe_a').value.trim();
  D.bills.forEach(function (b) { if (b.partyId === pid) b.partyName = n; });
  D.entries.forEach(function (e) { if (e.partyId === pid) e.partyName = n; });
  save(); closeModal(); show();
}
function delParty(pid) {
  var used = D.bills.some(function (b) { return b.partyId === pid; }) || D.entries.some(function (e) { return e.partyId === pid ; });
  if (used) { toast('This party has bills or entries, so it cannot be deleted'); return; }
  if (!confirm('Delete this party?')) return;
  D.parties = D.parties.filter(function (p) { return p.id !== pid; }); save(); closeModal(); back();
}
function shareBal(pid) {
  var p = partyById(pid), L = partyLedger(pid);
  shareText(D.settings.shopName + '\nBalance for ' + p.name + ' as on ' + fd(today()) + ':\n' + balancePlain(L.bal).split(', ').join('\n'));
}
function printLedger(pid) {
  var p = partyById(pid), L = partyLedger(pid), S = D.settings;
  var h = '<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:10mm}body{font-family:Arial;font-size:12px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #777;padding:4px 6px}th{background:#f1e7cf}.r{text-align:right}h1{margin:0;font-size:20px}</style></head><body>';
  h += '<div style="text-align:center"><h1>' + esc(S.shopName) + '</h1>' + esc(S.address) + (S.phone ? ' · Ph ' + esc(S.phone) : '') + '</div><h3>Statement: ' + esc(p.name) + ' (as on ' + fd(today()) + ')</h3>';
  h += '<table><tr><th>Date</th><th>Details</th><th class="r">Cash</th><th class="r">Bal</th><th class="r">Silver</th><th class="r">Bal</th><th class="r">Gold</th><th class="r">Bal</th></tr>';
  L.rows.forEach(function (r) { h += '<tr><td>' + fd(r.date) + '</td><td>' + esc(r.text) + '</td>' + ACCTS.map(function (a) { return '<td class="r">' + (Math.abs(r.d[a]) > 0.0005 ? (a === 'cash' ? inr(r.d[a]) : r.d[a].toFixed(3)) : '') + '</td><td class="r">' + (a === 'cash' ? inr(r.bal[a]) : r.bal[a].toFixed(3)) + '</td>'; }).join('') + '</tr>'; });
  h += '</table><p><b>Closing: ' + balancePlain(L.bal) + '</b></p><p style="color:#555">Positive = Baki (payable by party), negative = Jama (payable by shop).</p></body></html>';
  printHtml(h, 'Statement ' + p.name, 'a4');
}

/* ----- entries: Received / Given / Baki / Jama / Expense / Stock adjust ----- */
var E = null;
var EASY = {
  recv:    ['Received',   'Party gave me cash / silver / gold'],
  pay:     ['Given',      'I gave party cash / silver / gold'],
  baki:    ['Old Baki',   'Party owes me (old balance)'],
  jama:    ['Old Jama',   'I owe party (deposit / old balance)'],
  cashout: ['Expense',    'Shop expense, rent, salary'],
  cashin:  ['Cash added', 'Cash put into the shop'],
  stockin: ['Stock in',   'Add stock without bill'],
  stockout:['Stock out',  'Remove stock without bill']
};
V.entry = function (arg) {
  arg = arg || {};
  if (arg.id) { var ex = D.entries.filter(function (x) { return x.id === arg.id; })[0]; if (!ex) return '<div class="empty">Entry not found</div>'; if (!E || E.id !== arg.id) E = JSON.parse(JSON.stringify(ex)); }
  else if (!E || E._for !== arg) { E = { _for: arg, kind: arg.kind || 'recv', date: today(), partyId: arg.partyId || '', item: 'cash', weight: '', touch: '', qty: '', mode: 'cash', note: '' }; }
  var k = KIND[E.kind];
  var isStock = E.kind === 'stockin' || E.kind === 'stockout';
  var kinds = isStock ? ['stockin', 'stockout'] : ['recv', 'pay', 'baki', 'jama', 'cashout', 'cashin'];
  var h = '<div class="pick">' + kinds.map(function (x) { return '<button class="' + (x === E.kind ? 'on' : '') + '" onclick="App.eset(\'kind\',\'' + x + '\')"><b>' + EASY[x][0] + '</b><small>' + EASY[x][1] + '</small></button>'; }).join('') + '</div>';
  h += '<div class="card">';
  if (k.party) h += '<label class="f"><span>Party name</span><input id="e_party" list="plist" autocomplete="off" value="' + esc(E._party != null ? E._party : ((partyById(E.partyId) || {}).name || '')) + '"></label>' + partyDatalist();
  var cashOnly = E.kind === 'cashin' || E.kind === 'cashout';
  if (isStock && E.item === 'cash') E.item = 'silver';
  if (cashOnly) E.item = 'cash';
  if (!isStock && !cashOnly && ['cash', 'silver', 'gold'].indexOf(E.item) < 0) E.item = 'cash';
  if (!cashOnly) {
    var opts = isStock ? ITEM_KEYS : ['cash', 'silver', 'gold'];
    h += '<div class="chips">' + opts.map(function (x) { return '<button class="' + (x === E.item ? 'on' : '') + '" onclick="App.eset(\'item\',\'' + x + '\')">' + (x === 'cash' ? '₹ Cash' : !isStock ? ITEMS[x].short + ' (' + unitOf(ITEMS[x].metal) + ')' : ITEMS[x].short) + '</button>'; }).join('') + '</div>';
  }
  if (E.item === 'cash') {
    h += '<label class="f"><span>Amount (₹)</span><input id="e_qty" class="bigin" type="number" step="any" inputmode="decimal" value="' + esc(E.qty) + '"></label>';
  } else {
    var it = ITEMS[E.item];
    h += '<div class="row"><label class="f"><span>' + (isStock ? 'Weight' : 'Fine weight') + ' (' + unitOf(it.metal) + ')</span><input id="e_w" class="bigin" type="number" step="any" inputmode="decimal" value="' + esc(E.weight) + '" oninput="App.eFine()"></label>' + (it.touch ? '<label class="f"><span>Touch %</span><input id="e_t" class="bigin" type="number" step="any" inputmode="decimal" value="' + esc(E.touch) + '" oninput="App.eFine()"></label>' : '') + '</div>';
    if (it.touch) h += '<div class="sum"><span class="muted">Fine</span><b id="e_fine"></b></div>';
  }
  h += '<div class="row"><label class="f"><span>Date</span><input type="date" id="e_date" value="' + E.date + '"></label><label class="f"><span>Note</span><input id="e_note" value="' + esc(E.note) + '"></label></div></div>';
  h += '<div class="btns"><button class="btn gold" onclick="App.saveEntry()">Save</button>' + (E.id ? '<button class="btn red" onclick="App.delEntry()">Delete</button>' : '') + '</div>';
  return h;
};
V.entry_after = function () { eFine(); };
function eRead() {
  E.date = $('e_date').value || today();
  if ($('e_party')) E._party = $('e_party').value.trim();
  if ($('e_qty')) E.qty = $('e_qty').value;
  if ($('e_w')) E.weight = $('e_w').value;
  if ($('e_t')) E.touch = $('e_t').value;
  E.note = $('e_note').value;
}
function eFine() {
  if (!$('e_w') || E.item === 'cash') return;
  var it = ITEMS[E.item], wt = num($('e_w').value), t = it.touch ? num($('e_t').value) : 100;
  if ($('e_fine')) $('e_fine').textContent = w(r3(wt * t / 100), it.metal);
}
function eset(k, v) {
  eRead();
  if (E._party) { var p = partyByName(E._party); if (p) E.partyId = p.id; }
  E[k] = v;
  show();
}
function saveEntry() {
  eRead();
  var k = KIND[E.kind];
  var e = { id: E.id || uid(), kind: E.kind, date: E.date, item: E.item, note: E.note, mode: E.item === 'cash' ? (E.mode || 'cash') : '', createdAt: E.createdAt || new Date().toISOString() };
  if (k.party) {
    if (!E._party) { toast('Enter party name'); return; }
    var p = ensureParty(E._party); e.partyId = p.id; e.partyName = p.name;
  }
  if (E.item === 'cash') { e.qty = num(E.qty); }
  else {
    var it = ITEMS[E.item];
    e.weight = num(E.weight); e.touch = it.touch ? num(E.touch) : 100;
    if (it.touch && !e.touch) { toast('Enter touch'); return; }
    e.weight = rMetal(e.weight); e.qty = rMetal(e.weight * e.touch / 100);
  }
  if (!(e.qty > 0)) { toast('Enter amount / weight'); return; }
  if (E.id) D.entries = D.entries.map(function (x) { return x.id === e.id ? e : x; }); else D.entries.push(e);
  save(); E = null; toast('Saved');
  back();
}
function delEntry() {
  if (!confirm('Delete this entry?')) return;
  var id = E.id, fx = (D.entries.filter(function (x) { return x.id === id; })[0] || {}).fixId; D.entries = D.entries.filter(function (x) { return x.id !== id && !(fx && x.fixId === fx); }); save(); E = null; toast('Deleted'); back();
}

/* ----- Stock (mirrors Stock sheet) ----- */
/* v4.0: Stock & Cash shows TODAY only (starts at 0 every day, like Home). Running totals: Day Book. */
V.stock = function () {
  var c = compute(null, today()), h = '';
  h += '<div class="grid" style="margin-bottom:12px">' + tile('Cash today', money(c.cash.close), 'In ' + money(c.cash.in) + ' · Out ' + money(c.cash.out)) + tile('Silver today (fine)', w(c.metal.silver, 'silver'), 'net in/out', 'silver') + tile('Gold today (fine)', w(c.metal.gold, 'gold'), 'net in/out', 'gold') + '</div>';
  h += '<div class="card"><h2>Today\'s stock statement <small class="muted" style="font-weight:400">(starts at 0 every day · old days: More → Day Book)</small></h2><div class="tw"><table class="t"><thead><tr><th>Item</th><th class="n">Opening</th><th class="n">Buy</th><th class="n">Sell</th><th class="n">Adj in</th><th class="n">Adj out</th><th class="n">Closing</th><th class="n">Fine</th></tr></thead><tbody>';
  shownKeys().forEach(function (k) {
    var s = c.stock[k], it = ITEMS[k];
    h += '<tr class="click" onclick="App.go(\'registers\',\'' + k + '\')"><td>' + it.name + '<br><small class="muted">' + unitOf(it.metal) + (D.settings.stockItems[k] ? '' : ' · not counted') + '</small></td><td class="n">' + w(s.open) + '</td><td class="n jama">' + w(s.buy) + '</td><td class="n baki">' + w(s.sell) + '</td><td class="n">' + w(s.adOut) + '</td><td class="n">' + w(s.adjOut) + '</td><td class="n"><b>' + w(s.close) + '</b></td><td class="n">' + (it.touch ? w(s.closeFine) : '') + '</td></tr>';
  });
  h += '</tbody></table></div></div>';
  /* v4.1: also show the full running total (all days) */
  var T = compute();
  h += '<div class="card"><h2>Total stock in hand <small class="muted" style="font-weight:400">(all days till now)</small></h2>';
  h += '<div class="grid" style="margin-bottom:12px">' + tile('Total cash in hand', money(T.cash.close)) + tile('Total silver (fine)', w(T.metal.silver, 'silver'), '', 'silver') + tile('Total gold (fine)', w(T.metal.gold, 'gold'), '', 'gold') + '</div>';
  h += '<div class="tw"><table class="t"><thead><tr><th>Item</th><th class="n">Total stock</th><th class="n">Fine</th></tr></thead><tbody>';
  shownKeys().forEach(function (k) {
    var s = T.stock[k], it = ITEMS[k];
    h += '<tr class="click" onclick="App.go(\'registers\',\'' + k + '\')"><td>' + it.name + '<br><small class="muted">' + unitOf(it.metal) + (D.settings.stockItems[k] ? '' : ' · not counted') + '</small></td><td class="n"><b>' + w(s.close) + '</b></td><td class="n">' + (it.touch ? w(s.closeFine) : '') + '</td></tr>';
  });
  h += '</tbody></table></div><div class="btns" style="margin-top:10px"><button class="btn gold" style="flex:1" onclick="App.go(\'stockmatch\')">Match total stock (type real stock)</button></div></div>';
  h += '<div class="btns"><button class="btn gold" onclick="App.go(\'entry\',{kind:\'cashin\'})">Cash In</button><button class="btn dark" onclick="App.go(\'entry\',{kind:\'cashout\'})">Cash Out / Expense</button></div>';
  h += '<div class="btns"><button class="btn" onclick="App.go(\'entry\',{kind:\'stockin\'})">Stock In</button><button class="btn" onclick="App.go(\'entry\',{kind:\'stockout\'})">Stock Out</button><button class="btn" onclick="App.go(\'settings\')">Opening stock</button></div>';
  var adj = D.entries.filter(function (e) { return e.date === today() && /^(cash|stock)(in|out)$/.test(e.kind); }).sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 30);
  h += '<div class="card" style="margin-top:12px"><h2>Today\'s cash &amp; stock entries</h2>' + (adj.length ? '<div class="list">' + adj.map(function (e) { var a = acctOfItem(e.item); return '<div class="it click" onclick="App.go(\'entry\',{id:\'' + e.id + '\'})"><div class="l"><b>' + KIND[e.kind].short + (e.item !== 'cash' ? ' · ' + ITEMS[e.item].name : '') + '</b><small>' + fd(e.date) + (e.note ? ' · ' + esc(e.note) : '') + '</small></div><div class="r ' + (/in$/.test(e.kind) ? 'jama' : 'baki') + '">' + (e.item === 'cash' ? money(e.qty) : w(e.weight, a)) + '</div></div>'; }).join('') + '</div>' : '<div class="empty">None yet</div>') + '</div>';
  return h;
};

/* v4.2: Match total stock - type the real total, app adds Stock/Cash In/Out entries for the difference (dated today, note 'Stock match'). */
V.stockmatch = function () {
  var T = compute(), h = '<div class="card"><h2>Match total stock</h2><p class="muted" style="margin:0 0 10px">Type your real total stock now. Leave blank to keep as is. The app adds a Stock In / Stock Out (or Cash In / Out) entry for the difference, dated today. Bills are not changed. You can delete these entries later from today\'s entries.</p>';
  h += '<div class="tw"><table class="t"><thead><tr><th>Item</th><th class="n">In app now</th><th class="n">Real total</th></tr></thead><tbody>';
  shownKeys().forEach(function (k) {
    var it = ITEMS[k], s = T.stock[k], cur = it.touch ? s.closeFine : s.close;
    h += '<tr><td>' + it.name + '<br><small class="muted">' + unitOf(it.metal) + (it.touch ? ' · fine' : '') + '</small></td><td class="n">' + w(cur) + '</td><td class="n"><input id="sm_' + k + '" type="number" inputmode="decimal" step="0.001" style="width:120px;text-align:right" placeholder="' + w(cur) + '"></td></tr>';
  });
  h += '<tr><td><b>Cash</b><br><small class="muted">₹</small></td><td class="n">' + money(T.cash.close) + '</td><td class="n"><input id="sm_cash" type="number" inputmode="decimal" style="width:120px;text-align:right" placeholder="' + Math.round(T.cash.close) + '"></td></tr>';
  h += '</tbody></table></div><div class="btns" style="margin-top:12px"><button class="btn gold" style="flex:1" onclick="App.saveStockMatch()">Save</button></div></div>';
  return h;
};
function saveStockMatch() {
  var T = compute(), d = today(), now = new Date().toISOString(), add = [];
  shownKeys().forEach(function (k) {
    var el = $('sm_' + k); if (!el || el.value.trim() === '') return;
    var it = ITEMS[k], s = T.stock[k], diff = r3(num(el.value) - (it.touch ? s.closeFine : s.close));
    if (Math.abs(diff) < 0.0005) return;
    var q = r3(Math.abs(diff));
    add.push({ id: uid(), kind: diff > 0 ? 'stockin' : 'stockout', date: d, item: k, weight: q, touch: 100, qty: q, note: 'Stock match', mode: '', createdAt: now });
  });
  var ce = $('sm_cash');
  if (ce && ce.value.trim() !== '') {
    var cd = Math.round((num(ce.value) - T.cash.close) * 100) / 100;
    if (Math.abs(cd) >= 0.01) add.push({ id: uid(), kind: cd > 0 ? 'cashin' : 'cashout', date: d, item: 'cash', qty: Math.abs(cd), note: 'Stock match', mode: 'cash', createdAt: now });
  }
  if (!add.length) { toast('Nothing to change'); return; }
  if (!confirm('Add ' + add.length + ' adjustment entr' + (add.length > 1 ? 'ies' : 'y') + ' so the totals match?')) return;
  add.forEach(function (e) { D.entries.push(e); });
  save(); toast('Stock matched'); back();
}

/* ----- Day book: each day separate, opening = previous day's closing ----- */
var dbState = { date: today() };
function addDays(d, n) { var x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); }
function dayData(d) {
  // v6.7: every day starts at 0 (no old stock / cash carried forward), per Harsh
  var cur = compute(null, d), prev = { stock: {}, cash: { close: 0, in: 0, out: 0 } };
  shownKeys().forEach(function (k) { prev.stock[k] = { close: 0, buy: 0, sell: 0, adOut: 0, adjOut: 0 }; });
  var bills = D.bills.filter(function (b) { return b.date === d; }).sort(function (a, b) { return (a.time || '').localeCompare(b.time || ''); });
  var ents = D.entries.filter(function (e) { return e.date === d; });
  var sold = 0, bought = 0, recd = 0, paid = 0;
  bills.forEach(function (b) { var x = billSplit(b); sold += x.sold; bought += x.bought; if (b.type === 'sell') recd += b.paid; else paid += b.paid; });
  var rows = shownKeys().map(function (k) {
    var p = prev.stock[k], c = cur.stock[k];
    return { k: k, open: p.close, buy: r3(c.buy - p.buy), sell: r3(c.sell - p.sell), inn: r3(c.adOut - p.adOut), out: r3(c.adjOut - p.adjOut), close: c.close, fine: c.closeFine };
  });
  var cash = { open: prev.cash.close, in: cur.cash.in - prev.cash.in, out: cur.cash.out - prev.cash.out, close: cur.cash.close };
  var diffs = [], dIn = 0, dOut = 0;
  bills.forEach(function (b) { b.lines.forEach(function (l) { var v = diffOf(l); if (!v) return; if (v > 0) dIn += v; else dOut -= v; diffs.push({ b: b, l: l, v: v }); }); });
  return { diffs: diffs, dIn: dIn, dOut: dOut, d: d, bills: bills, ents: ents, sold: sold, bought: bought, recd: recd, paid: paid, rows: rows, cash: cash, metal: cur.metal };
}
V.daybook = function () {
  var X = dayData(dbState.date), d = X.d, isToday = d === today();
  var h = '<div class="row" style="align-items:center;margin-bottom:12px;gap:8px"><button class="btn small" onclick="App.setDB(\'' + addDays(d, -1) + '\')">&#8592; Prev day</button><input type="date" value="' + d + '" onchange="App.setDB(this.value)" style="flex:1"><button class="btn small" onclick="App.setDB(\'' + addDays(d, 1) + '\')"' + (isToday ? ' disabled' : '') + '>Next day &#8594;</button></div>';
  h += '<p class="muted" style="margin:0 0 10px">' + (isToday ? 'Today' : fd(d)) + ': starts at 0 (old days not carried forward)</p>';
  h += '<div class="grid" style="margin-bottom:12px">' + tile('Sales', money(X.sold), 'Received ' + money(X.recd)) + tile('Purchases', money(X.bought), 'Paid ' + money(X.paid)) + tile('Cash opening', money(X.cash.open), 'In ' + money(X.cash.in) + ' · Out ' + money(X.cash.out)) + tile('Cash closing', money(X.cash.close), '') + '</div>';
  h += '<div class="card"><h2>Day stock</h2><div class="tw"><table class="t"><thead><tr><th>Item</th><th class="n">Opening</th><th class="n">Buy</th><th class="n">Sell</th><th class="n">In</th><th class="n">Out</th><th class="n">Closing</th><th class="n">Fine</th></tr></thead><tbody>';
  X.rows.forEach(function (r) { var it = ITEMS[r.k]; h += '<tr><td>' + it.name + '<br><small class="muted">' + unitOf(it.metal) + '</small></td><td class="n">' + w(r.open) + '</td><td class="n">' + w(r.buy) + '</td><td class="n">' + w(r.sell) + '</td><td class="n">' + w(r.inn) + '</td><td class="n">' + w(r.out) + '</td><td class="n"><b>' + w(r.close) + '</b></td><td class="n">' + (it.touch ? w(r.fine) : '') + '</td></tr>'; });
  h += '<tr><td><b>Cash</b></td><td class="n">' + inr(X.cash.open) + '</td><td></td><td></td><td class="n">' + inr(X.cash.in) + '</td><td class="n">' + inr(X.cash.out) + '</td><td class="n"><b>' + inr(X.cash.close) + '</b></td><td></td></tr>';
  h += '</tbody></table></div></div>';
  h += '<div class="card"><h2>Bills</h2>' + billList(X.bills.slice().sort(byNewest)) + '</div>';
  if (X.diffs.length) {
    h += '<div class="card"><h2>Difference (cash)</h2><div class="grid" style="margin-bottom:8px">' + tile('In', '<span class="baki">' + money(X.dIn) + '</span>', 'to receive') + tile('Out', '<span class="jama">' + money(X.dOut) + '</span>', 'to give') + tile('Net', money(Math.abs(X.dIn - X.dOut)), X.dIn - X.dOut > 0 ? 'In' : X.dIn - X.dOut < 0 ? 'Out' : '') + '</div>';
    h += '<div class="list">' + X.diffs.map(function (x) { return '<div class="it click" onclick="App.go(\'bill\',\'' + x.b.id + '\')"><div class="l"><b>' + esc(x.b.no) + ' · ' + esc(x.b.partyName || 'Cash') + '</b><small>' + lineName(x.b, x.l) + (x.l.dfn ? ' · ' + esc(x.l.dfn) : '') + '</small></div><div class="r ' + (x.v > 0 ? 'baki' : 'jama') + '">' + (x.v > 0 ? 'In ' : 'Out ') + money(Math.abs(x.v)) + '</div></div>'; }).join('') + '</div></div>';
  }
  h += '<div class="card"><h2>Other entries</h2>' + (X.ents.length ? '<div class="list">' + X.ents.map(function (e) { var a = acctOfItem(e.item); return '<div class="it click" onclick="App.go(\'entry\',{id:\'' + e.id + '\'})"><div class="l"><b>' + KIND[e.kind].short + (e.partyId ? ' · ' + esc((partyById(e.partyId) || {}).name) : '') + '</b><small>' + (e.item === 'cash' ? 'Cash' : ITEMS[e.item].name) + (e.note ? ' · ' + esc(e.note) : '') + '</small></div><div class="r">' + fmtAcct(a, e.qty) + '</div></div>'; }).join('') + '</div>' : '<div class="empty">None</div>') + '</div>';
  h += '<div class="btns"><button class="btn gold" onclick="App.waDay()">Send on WhatsApp</button><button class="btn" onclick="App.printDay()">Print day report</button></div>';
  return h;
};
function dayText(d) {
  var X = dayData(d), S = D.settings, t = '*' + S.shopName + '*\n*Day report ' + fd(d) + '*\n\n';
  t += 'Sales: Rs.' + inr(X.sold) + ' (recd Rs.' + inr(X.recd) + ')\nPurchases: Rs.' + inr(X.bought) + ' (paid Rs.' + inr(X.paid) + ')\n';
  if (X.bills.length) { t += '\n*Bills*\n'; X.bills.forEach(function (b) { t += (billMixed(b) ? 'Sale+Buy ' : b.type === 'sell' ? 'Sale ' : 'Buy ') + b.no + ' ' + (b.partyName || 'Cash') + ': ' + b.lines.map(function (l) { return (l.dir ? (lineDir(b, l) === 'sell' ? 'Sell ' : 'Buy ') : '') + ITEMS[l.item].short + ' ' + w(l.weight) + ' @' + inr(l.rate); }).join(', ') + ' = Rs.' + inr(b.total) + '\n'; }); }
  if (X.diffs.length) { t += '\n*Difference (cash)*\n'; X.diffs.forEach(function (x) { t += x.b.no + ' ' + (x.b.partyName || 'Cash') + ': ' + (x.v > 0 ? 'In' : 'Out') + ' Rs.' + inr(Math.abs(x.v)) + (x.l.dfn ? ' (' + x.l.dfn + ')' : '') + '\n'; }); t += 'Total In Rs.' + inr(X.dIn) + ', Out Rs.' + inr(X.dOut) + '\n'; }
  if (X.ents.length) { t += '\n*Other entries*\n'; X.ents.forEach(function (e) { t += KIND[e.kind].short + (e.partyId ? ' ' + ((partyById(e.partyId) || {}).name || '') : '') + ': ' + fmtAcct(acctOfItem(e.item), e.qty).replace(/<[^>]*>/g, '').replace('₹', 'Rs.') + (e.note ? ' (' + e.note + ')' : '') + '\n'; }); }
  t += '\n*Stock (opening > closing)*\n';
  X.rows.forEach(function (r) { var it = ITEMS[r.k]; if (Math.abs(r.open) < 0.0005 && Math.abs(r.close) < 0.0005 && !r.buy && !r.sell) return; t += it.name + ': ' + w(r.open) + ' > ' + w(r.close, it.metal) + (r.buy ? ' | buy ' + w(r.buy) : '') + (r.sell ? ' | sell ' + w(r.sell) : '') + (it.touch ? ' | fine ' + w(r.fine) : '') + '\n'; });
  t += 'Cash: Rs.' + inr(X.cash.open) + ' > Rs.' + inr(X.cash.close) + ' (in ' + inr(X.cash.in) + ', out ' + inr(X.cash.out) + ')\n';
  return t;
}
function waDay() {
  var t = dayText(dbState.date), ph = String(D.settings.waNumber || '').replace(/\D/g, '');
  if (ph.length === 10) ph = '91' + ph;
  var url = 'https://wa.me/' + ph + '?text=' + encodeURIComponent(t);
  if (HAS_APP) location.href = url; else window.open(url, '_blank');
}
function printDay() {
  var X = dayData(dbState.date), d = X.d, S = D.settings;
  var h = '<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:10mm}body{font-family:Arial;font-size:12px}table{width:100%;border-collapse:collapse;margin-bottom:10px}th,td{border:1px solid #777;padding:4px 6px}th{background:#f1e7cf}.r{text-align:right}</style></head><body><h2 style="margin:0">' + esc(S.shopName) + '</h2><h3>Day report ' + fd(d) + '</h3>';
  h += '<table><tr><th>Time</th><th>No</th><th>Type</th><th>Party</th><th>Items</th><th class="r">Total</th><th class="r">Recd/Paid</th></tr>';
  X.bills.forEach(function (b) { h += '<tr><td>' + esc(b.time) + '</td><td>' + esc(b.no) + '</td><td>' + billKind(b) + '</td><td>' + esc(b.partyName || 'Cash') + '</td><td>' + b.lines.map(function (l) { return (l.dir ? (lineDir(b, l) === 'sell' ? 'Sell ' : 'Buy ') : '') + ITEMS[l.item].short + ' ' + w(l.weight) + ' @' + inr(l.rate); }).join('<br>') + '</td><td class="r">' + inr(b.total) + '</td><td class="r">' + inr(b.paid) + '</td></tr>'; });
  if (X.diffs.length) { h += '</table><table><tr><th>Bill</th><th>Party</th><th>Item</th><th>Note</th><th class="r">In</th><th class="r">Out</th></tr>'; X.diffs.forEach(function (x) { h += '<tr><td>' + esc(x.b.no) + '</td><td>' + esc(x.b.partyName || 'Cash') + '</td><td>' + lineName(x.b, x.l) + '</td><td>' + esc(x.l.dfn || '') + '</td><td class="r">' + (x.v > 0 ? inr(x.v) : '') + '</td><td class="r">' + (x.v < 0 ? inr(-x.v) : '') + '</td></tr>'; }); h += '<tr><th colspan="4">Total difference</th><th class="r">' + inr(X.dIn) + '</th><th class="r">' + inr(X.dOut) + '</th></tr>'; }
  h += '</table><table><tr><th>Item</th><th class="r">Opening</th><th class="r">Buy</th><th class="r">Sell</th><th class="r">In</th><th class="r">Out</th><th class="r">Closing</th><th class="r">Fine</th></tr>';
  X.rows.forEach(function (r) { var it = ITEMS[r.k]; h += '<tr><td>' + it.name + '</td><td class="r">' + w(r.open) + '</td><td class="r">' + w(r.buy) + '</td><td class="r">' + w(r.sell) + '</td><td class="r">' + w(r.inn) + '</td><td class="r">' + w(r.out) + '</td><td class="r">' + w(r.close, it.metal) + '</td><td class="r">' + (it.touch ? w(r.fine) : '') + '</td></tr>'; });
  h += '<tr><td>Cash</td><td class="r">' + inr(X.cash.open) + '</td><td></td><td></td><td class="r">' + inr(X.cash.in) + '</td><td class="r">' + inr(X.cash.out) + '</td><td class="r">' + inr(X.cash.close) + '</td><td></td></tr></table></body></html>';
  printHtml(h, 'Day ' + d, 'a4');
}

/* ----- Sauda: silver / gold kg + rate only, with ratio and received tick ----- */
var sdState = { metal: 'silver', range: 'today', from: '', to: '', show: 'all' };
var sdType = 'buy';
function sdRows(metal, rg) {
  return (D.sauda || []).filter(function (x) { return x.metal === metal && inRange(x.date, rg[0], rg[1]); })
    .sort(function (a, b) { return (b.date + b.time + b.id).localeCompare(a.date + a.time + a.id); });
}
function sdSum(rows, type) {
  var q = 0, a = 0, pq = 0, pa = 0;
  rows.forEach(function (x) { if (x.type !== type) return; q += x.qty; a += x.amount; if (!x.received) { pq += x.qty; pa += x.amount; } });
  return { qty: r3(q), amt: a, avg: q ? a / q : 0, pqty: r3(pq), pamt: pa };
}
V.sauda = function () {
  var m = sdState.metal, rg = rangeDates(sdState);
  var h = '<div class="seg"><button class="' + (m === 'silver' ? 'on' : '') + '" onclick="App.setSD({metal:\'silver\'})">Silver</button><button class="' + (m === 'gold' ? 'on' : '') + '" onclick="App.setSD({metal:\'gold\'})">Gold</button></div>';
  // quick add
  h += '<div class="card"><div class="seg bs"><button class="buy ' + (sdType === 'buy' ? 'on' : '') + '" onclick="App.sdType(\'buy\')">BUY</button><button class="sell ' + (sdType === 'sell' ? 'on' : '') + '" onclick="App.sdType(\'sell\')">SELL</button></div>';
  h += '<label class="f"><span>Name</span><input id="sd_name" list="plist" autocomplete="off" placeholder="Party name">' + partyDatalist() + '</label>';
  h += '<div class="row"><label class="f"><span>Kg</span><input id="sd_qty" class="bigin" type="number" step="any" inputmode="decimal" oninput="App.sdCalc()"></label><label class="f"><span>Rate per kg</span><input id="sd_rate" class="bigin" type="number" step="any" inputmode="decimal" oninput="App.sdCalc()"></label></div>';
  h += '<div class="sum"><span class="muted">Amount</span><b id="sd_amt">₹0</b></div>';
  h += '<label class="chk"><input type="checkbox" id="sd_recd"> Already received</label>';
  h += '<button class="btn gold" style="width:100%" onclick="App.sdAdd()">Add</button></div>';
  h += rangeBar(sdState, 'setSD');
  var rows = sdRows(m, rg), b = sdSum(rows, 'buy'), sl = sdSum(rows, 'sell');
  h += '<div class="ratio"><div class="b">Buy Ratio (per kg)<b>' + (b.avg ? inr(b.avg) : '—') + '</b>' + w(b.qty) + ' kg · ' + money(b.amt) + '</div>';
  h += '<div class="s">Sell Ratio (per kg)<b>' + (sl.avg ? inr(sl.avg) : '—') + '</b>' + w(sl.qty) + ' kg · ' + money(sl.amt) + '</div></div>';
  h += '<div class="grid" style="margin-bottom:12px">' + tile('Net (buy − sell)', w(b.qty - sl.qty) + ' kg', b.avg && sl.avg ? 'Rate diff ' + inr(sl.avg - b.avg) + ' per kg' : '');
  h += tile('<span class="baki">Not received</span>', '<span class="baki">' + money(b.pamt + sl.pamt) + '</span>', 'Buy ' + w(b.pqty) + ' kg · Sell ' + w(sl.pqty) + ' kg') + '</div>';
  h += '<div class="tabs">' + [['all', 'All'], ['pending', 'Not received'], ['done', 'Received']].map(function (x) { return '<button class="' + (sdState.show === x[0] ? 'on' : '') + '" onclick="App.setSD({show:\'' + x[0] + '\'})">' + x[1] + '</button>'; }).join('') + '</div>';
  var list = rows.filter(function (x) { return sdState.show === 'all' || (sdState.show === 'pending' ? !x.received : x.received); });
  h += '<div class="tw"><table class="t"><thead><tr><th>✓</th><th>Date</th><th></th><th>Name</th><th class="n">Kg</th><th class="n">Rate</th><th class="n">Amount</th><th></th></tr></thead><tbody>';
  if (!list.length) h += '<tr><td colspan="8" class="empty">No entries</td></tr>';
  list.forEach(function (x) {
    h += '<tr' + (x.received ? ' style="opacity:.6"' : '') + '><td><input type="checkbox" style="width:24px;height:24px;min-height:24px" ' + (x.received ? 'checked' : '') + ' onchange="App.sdTick(\'' + x.id + '\',this.checked)"></td><td>' + fd(x.date) + '<br><small class="muted">' + esc(x.time) + '</small></td><td><span class="pill ' + x.type + '">' + (x.type === 'buy' ? 'BUY' : 'SELL') + '</span></td><td>' + esc(x.name || '') + '</td><td class="n">' + w(x.qty) + '</td><td class="n">' + inr(x.rate) + '</td><td class="n">' + inr(x.amount) + '</td><td><button class="btn small red" onclick="App.sdDel(\'' + x.id + '\')">✕</button></td></tr>';
  });
  return h + '</tbody></table></div>';
};
function sdCalc() { $('sd_amt').textContent = money(num($('sd_qty').value) * num($('sd_rate').value)); }
function sdAdd() {
  var q = num($('sd_qty').value), r = num($('sd_rate').value);
  if (!(q > 0) || !(r > 0)) { toast('Enter kg and rate'); return; }
  var name = $('sd_name').value.trim();
  if (name) ensureParty(name);
  D.sauda = D.sauda || [];
  D.sauda.push({ id: uid(), date: today(), time: nowTime(), metal: sdState.metal, type: sdType, name: name, qty: r3(q), rate: r, amount: Math.round(q * r), received: $('sd_recd').checked });
  save(); toast('Added'); show();
}
function sdTick(id, v) { D.sauda.forEach(function (x) { if (x.id === id) x.received = v; }); save(); show(); }
function sdDel(id) { if (!confirm('Delete this entry?')) return; D.sauda = D.sauda.filter(function (x) { return x.id !== id; }); save(); show(); }

/* ----- Staff logins (online mode) ----- */
V.users = function () {
  var h = '<div class="card"><h2>Add a staff login</h2><p class="muted" style="font-size:13px">They can then sign in on any phone, iPhone or laptop and see the same data. Only emails on this list (and the owner) can open the shop.</p>';
  h += '<label class="f"><span>Email</span><input id="u_e" type="email" inputmode="email"></label><label class="f"><span>Password (min 6 letters)</span><input id="u_p" type="text"></label>';
  h += '<button class="btn gold" style="width:100%" onclick="App.addUser()">Add login</button></div>';
  h += '<div class="card"><h2>Allowed staff</h2><div id="u_list" class="muted">Loading…</div></div>';
  return h;
};
V.users_after = function () {
  Cloud.loadUsers(function (err, list) {
    var el = $('u_list'); if (!el) return;
    if (err) { el.innerHTML = '<span class="baki">Only the owner can manage staff logins.</span>'; return; }
    el.innerHTML = list.length ? '<div class="list">' + list.map(function (e) { return '<div class="it"><div class="l"><b>' + esc(e) + '</b></div><div class="r"><button class="btn small" onclick="App.resetUser(\'' + esc(e) + '\')">Reset password</button> <button class="btn small red" onclick="App.removeUser(\'' + esc(e) + '\')">Remove</button></div></div>'; }).join('') + '</div>' : 'No staff yet. Only the owner can sign in.';
  });
};

/* ----- More menu ----- */
V.more = function () {
  var items = [['registers', 'Bill Registers', 'Silver, Sili 999, Rupa, Gold, Kaccha with ratios'], ['daybook', 'Day Book', 'Everything on one day, day report'], ['parties', 'Parties', 'Customers & suppliers'], ['printer', 'Printer', 'Bill size, Bluetooth thermal printer'], ['backup', 'Backup & Excel', 'Export to Excel, backup, restore'], ['settings', 'Settings', 'Shop details, GST, units, opening stock']];
  if (window.Cloud && Cloud.enabled && Cloud.isOwner) items.push(['users', 'Staff logins', 'Who can open this shop on other phones / laptops']);
  if (window.Cloud && Cloud.enabled && Cloud.user) items.push(['__signout', 'Sign out', 'Signed in as ' + esc(Cloud.user.email)]);
  return '<div class="card menu"><div class="list">' + items.map(function (x) { return '<div class="it" onclick="' + (x[0] === '__signout' ? 'Cloud.signOut()' : 'App.go(\'' + x[0] + '\')') + '"><div class="l"><b>' + x[1] + '</b><small>' + x[2] + '</small></div><div class="r">&#8250;</div></div>'; }).join('') + '</div></div><p class="muted c" style="font-size:12px">Bullion Book 4.4 · ' + (window.Cloud && Cloud.enabled ? 'data saved online and on this device' : 'all data stays on this phone') + '</p>';
};
V.parties = function () {
  var c = compute();
  var h = '<div class="btns" style="margin-top:0;margin-bottom:12px"><button class="btn gold" onclick="App.addParty()">+ Add party</button></div><div class="card">';
  if (!D.parties.length) return h + '<div class="empty">No parties yet. They are added automatically when you make a bill.</div></div>';
  h += '<div class="list">' + D.parties.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (p) { return '<div class="it click" onclick="App.go(\'party\',\'' + p.id + '\')"><div class="l"><b>' + esc(p.name) + '</b><small>' + esc(p.phone || '') + '</small></div><div class="r" style="font-size:12px">' + (c.party[p.id] ? balanceText(c.party[p.id]) : '') + '</div></div>'; }).join('') + '</div></div>';
  return h;
};
function addParty() {
  openModal('<h3>Add party</h3><label class="f"><span>Name</span><input id="pa_n"></label><label class="f"><span>Mobile</span><input id="pa_p" inputmode="tel"></label><label class="f"><span>Address</span><input id="pa_a"></label><div class="btns"><button class="btn gold" onclick="App.addPartySave()">Save</button></div>');
}
function addPartySave() {
  var n = $('pa_n').value.trim(); if (!n) { toast('Name required'); return; }
  if (partyByName(n)) { toast('Party already exists'); return; }
  D.parties.push({ id: uid(), name: n, phone: $('pa_p').value.trim(), address: $('pa_a').value.trim() });
  save(); closeModal(); show();
}

/* ----- Stock Hisab: Excel-style plus/minus register (Silver, Rupu, Cash, Gold, Kaccha) ----- */
var HZ = [
  { k: 'silver', name: 'Silver', inL: 'BUY', outL: 'SELL', cls: 'silver' },
  { k: 'rupu', name: 'Silver Rupu', inL: 'BUY', outL: 'SELL', cls: 'silver' },
  { k: 'cash', name: 'Cash', inL: 'IN', outL: 'OUT', cls: '' },
  { k: 'gold', name: 'Gold', inL: 'BUY', outL: 'SELL', cls: 'gold' },
  { k: 'kaccha', name: 'Gold Kaccha', inL: 'BUY', outL: 'SELL', cls: 'gold' }
];
var HZ_K = {}; HZ.forEach(function (c) { HZ_K[c.k] = c; });
var HZ_MAP = { silver: 'silver', sili: 'silver', bs: 'silver', rupa: 'rupu', gold: 'gold', coin: 'gold', kaccha: 'kaccha' };   // app item -> Hisab column
var HZ_TAG = { sili: 1, bs: 1, coin: 1 };   // items that share a column: show their name on the entry
var hzDate = null, hzEdit = null;
function hzDay0() { return hzDate || today(); }
function hzFrom() { return D.settings.hisabFrom || ''; }
function hzList() { return (D.hisab || []).filter(function (e) { return e && HZ_K[e.k] && (e.s === 'in' || e.s === 'out') && /^\d{4}-\d{2}-\d{2}$/.test(e.date); }); }
/* v7.3: every Hisab line rounded to tens by its last digit (decimals dropped): 1-5 goes down, 6-9 goes up (44 -> 40, 48 -> 50, 22575.75 -> 22570, 6481.152 -> 6480), per Harsh */
function hzRound(n) { return r3(n); }   // v7.4: lines keep exact value; display rounds (hzFmt)
function hzFmt(k, n) { n = r3(n); if (k !== 'cash') return rMetal(n).toFixed(3).replace(/\.000$/, ''); return (n < 0 ? '-' : '') + '₹' + inr(Math.abs(n)); }
function hzTime(ms) { var d = new Date(ms || 0); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
var HZ_G = { kg: 1000, g: 1, mg: 0.001 };   // grams in one unit
function hzMetal(k) { return k === 'gold' || k === 'kaccha' ? 'gold' : 'silver'; }
function hzUnit(metal) { var u = (D.settings.hisabUnits || {})[metal]; return HZ_G[u] ? u : (metal === 'gold' ? 'mg' : 'g'); }
/* app weight (Settings unit, e.g. kg / g) -> Hisab unit (e.g. g / mg) */
function hzConv(k, q) { if (k === 'cash') return q; var m = hzMetal(k); return r3(q * (HZ_G[unitOf(m)] || 1) / HZ_G[hzUnit(m)]); }
/* Every Hisab line: typed here (src m) + automatic from bills (b) and Received / Given / Cash / Stock entries (e). */
function hzRows() {
  var from = hzFrom(), rows = [];
  var rs = num(D.settings.hisabResetAt);
  function add(r) { r.q = hzRound(r.q); if (rs && (r.c || 0) < rs) return; if (r.q > 0 && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && (!from || r.date >= from)) rows.push(r); }
  hzList().forEach(function (e) { add({ date: e.date, k: e.k, s: e.s, q: num(e.q), n: e.n || '', src: 'm', c: e.ts || 0, id: e.id, t: hzTime(e.ts), ts: e.ts || 0 }); });
  D.bills.forEach(function (b) {
    var who = (b.partyName || 'Cash') + (b.no ? ' · ' + b.no : '');
    (b.lines || []).forEach(function (l) {
      var k = HZ_MAP[l.item]; if (!k) return;
      // v6.8: Gold Kaccha column shows FINE (weight x touch), not gross weight, per Harsh
      var lq = rMetal(k === 'kaccha' ? num(l.weight) * (num(l.touch) || 100) / 100 : num(l.weight));
      add({ date: b.date, k: k, s: lineDir(b, l) === 'buy' ? 'in' : 'out', q: hzConv(k, lq), n: who + (HZ_TAG[l.item] ? ' · ' + ITEMS[l.item].short : ''), src: 'b', c: Date.parse(b.createdAt) || 0, id: b.id, t: b.time || '', ts: 0 });
    });
    if (num(b.paid)) add({ date: b.date, k: 'cash', s: b.type === 'sell' ? 'in' : 'out', q: num(b.paid), n: who, src: 'b', c: Date.parse(b.createdAt) || 0, id: b.id, t: b.time || '', ts: 0 });
  });
  D.entries.forEach(function (e) {
    if (!/^(recv|pay|cashin|cashout|stockin|stockout)$/.test(e.kind)) return;
    var k = e.item === 'cash' ? 'cash' : HZ_MAP[e.item]; if (!k) return;
    var dirIn = e.kind === 'recv' || e.kind === 'cashin' || e.kind === 'stockin';
    add({ date: e.date, k: k, s: dirIn ? 'in' : 'out', q: e.item === 'cash' ? num(e.qty) : hzConv(k, k === 'kaccha' ? (num(e.qty) || num(e.weight)) : (num(e.weight) || num(e.qty))), n: KIND[e.kind].short + (e.partyName ? ' · ' + e.partyName : '') + (HZ_TAG[e.item] ? ' · ' + ITEMS[e.item].short : '') + (e.note ? ' · ' + e.note : ''), src: 'e', c: Date.parse(e.createdAt) || 0, id: e.id, t: e.time || '', ts: 0 });
  });
  return rows;
}
function hzOpeningAt(day, rows) {
  // v6.6: every day starts fresh at 0 (no old stock carried forward), per Harsh
  var o0 = {}; HZ.forEach(function (c) { o0[c.k] = 0; }); return o0;
  var o = {}, s = D.settings.hisabOpening || {};
  HZ.forEach(function (c) { o[c.k] = num(s[c.k]); });
  (rows || hzRows()).forEach(function (r) { if (r.date < day) o[r.k] += r.s === 'in' ? r.q : -r.q; });
  return o;
}
/* Reset: Stock Hisab page only starts empty from now (B/F 0). Bills, entries, Baki/Jama are NOT touched; Undo brings the page back. */
function hzReset() {
  if (!confirm('Reset Stock Hisab?\n\nThis page becomes empty from now (B/F 0). Bills, Baki/Jama and stock are NOT deleted.\nYou can Undo.')) return;
  var S = D.settings;
  S.hisabUndo = { d: today(), at: S.hisabResetAt || 0, from: S.hisabFrom || '', open: JSON.parse(JSON.stringify(S.hisabOpening || {})) };
  S.hisabResetAt = Date.now(); S.hisabFrom = today();
  S.hisabOpening = { silver: 0, rupu: 0, cash: 0, gold: 0, kaccha: 0 };
  save(); toast('Stock Hisab reset'); show();
}
function hzUndoReset() {
  var S = D.settings, u = S.hisabUndo; if (!u) return;
  if (!confirm('Undo the Stock Hisab reset?')) return;
  S.hisabResetAt = u.at; S.hisabFrom = u.from; S.hisabOpening = u.open; delete S.hisabUndo;
  save(); toast('Reset undone'); show();
}
function hzById(id) { return hzList().filter(function (e) { return e.id === id; })[0]; }
V.hisab = function () {
  if (!D.settings.hisabFrom) { var first = hzList().map(function (e) { return e.date; }).sort()[0]; D.settings.hisabFrom = first && first < today() ? first : today(); save(); }
  var all = hzRows(), day = hzDay0(), o = hzOpeningAt(day, all), cols = {}, keys = [], rows = 4, tot = {};
  HZ.forEach(function (c) { keys.push(c.k + ':in', c.k + ':out'); cols[c.k + ':in'] = []; cols[c.k + ':out'] = []; });
  all.forEach(function (r) { if (r.date === day) cols[r.k + ':' + r.s].push(r); });
  keys.forEach(function (k) {
    var p = k.split(':');
    cols[k].sort(function (a, b) { return a.t.localeCompare(b.t) || a.ts - b.ts; });
    rows = Math.max(rows, cols[k].length);
    tot[k] = cols[k].reduce(function (s, r) { return s + r.q; }, 0) + (p[1] === 'in' ? o[p[0]] : 0);
  });
  function g(j) { return j % 2 ? '' : ' class="g"'; }
  function unit(c) { return c.k === 'cash' ? '' : ' <small>(' + hzUnit(hzMetal(c.k)) + (c.k === 'kaccha' ? ' fine' : '') + ')</small>'; }
  var h = (D.settings.hisabUndo ? '<div class="card" style="padding:8px 14px;display:flex;gap:10px;align-items:center"><span class="muted" style="flex:1">Hisab was reset on ' + fd(D.settings.hisabUndo.d) + '. Bills and Baki/Jama are not changed.</span><button class="btn small" onclick="App.hzUndoReset()">Undo reset</button></div>' : '') + '<div class="hdate"><button class="btn" onclick="App.hzDay(-1)" aria-label="Previous day">&#8249;</button><input type="date" id="hz_d" value="' + day + '" onchange="App.hzSetDate(this.value)"><button class="btn" onclick="App.hzDay(1)" aria-label="Next day">&#8250;</button>' + (day !== today() ? '<button class="btn" onclick="App.hzSetDate(\'\')">Today</button>' : '<span class="muted">Today</span>') + '<span style="flex:1"></span><button class="btn small red" onclick="App.hzReset()">Reset</button></div>';
  if (day < hzFrom()) h += '<div class="card muted">Hisab starts on <b>' + fd(hzFrom()) + '</b>. To start earlier, change the date in <b>Opening stock</b>.</div>';
  else if (false && !hzList().length && !HZ.some(function (c) { return num((D.settings.hisabOpening || {})[c.k]); })) h += '<div class="card"><b>Start here:</b> tap <b>Opening stock</b> at the top and enter your balance once (or tap <b>Fill from app stock</b> there). Bills and Received / Given / Cash / Stock entries show here by themselves. You can also type extra Buy / Sell in the <b>+</b> boxes.</div>';
  h += '<div class="grid" style="margin-bottom:12px">' + HZ.map(function (c) {
    var bal = tot[c.k + ':in'] - tot[c.k + ':out'], ch = r3(bal - o[c.k]);
    return '<div class="tile ' + c.cls + '"><div class="k">' + c.name + '</div><div class="v' + (bal < 0 ? ' baki' : '') + '">' + hzFmt(c.k, bal) + '</div><div class="s">' + (ch === 0 ? 'No change today' : (ch > 0 ? '+' : '−') + hzFmt(c.k, Math.abs(ch)) + ' today') + '</div></div>';
  }).join('') + '</div>';
  h += '<div class="tw hzw"><table class="t hz"><thead><tr>' + HZ.map(function (c) { return '<th colspan="2" class="g">' + c.name + unit(c) + '</th>'; }).join('') + '</tr><tr>' + HZ.map(function (c) { return '<th class="g buyh">' + c.inL + '</th><th class="sellh">' + c.outL + '</th>'; }).join('') + '</tr></thead><tbody>';
  h += '<tr class="bf">' + HZ.map(function (c) { return '<td class="g"><button class="hc" title="Previous balance"><span class="bft">B/F</span>' + hzFmt(c.k, o[c.k]) + '</button></td><td></td>'; }).join('') + '</tr>';
  for (var r = 0; r < rows; r++) h += '<tr>' + keys.map(function (k, j) { var e = cols[k][r]; return '<td' + g(j) + '>' + (e ? '<button class="hc' + (e.src !== 'm' ? ' auto' : '') + '" data-src="' + e.src + '" data-id="' + esc(e.id) + '">' + hzFmt(e.k, e.q) + (e.n ? '<small>' + esc(e.n) + '</small>' : '') + '</button>' : '') + '</td>'; }).join('') + '</tr>';
  h += '<tr>' + keys.map(function (k, j) { var p = k.split(':'), c = HZ_K[p[0]]; return '<td' + g(j) + '><input class="hadd" data-k="' + k + '" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="+" aria-label="Add ' + c.name + ' ' + (p[1] === 'in' ? c.inL : c.outL) + '"></td>'; }).join('') + '</tr>';
  h += '</tbody><tfoot><tr>' + keys.map(function (k, j) { return '<td' + g(j) + '>' + hzFmt(k.split(':')[0], tot[k]) + '</td>'; }).join('') + '</tr></tfoot></table></div>';
  h += '<p class="muted" style="font-size:12px">Gold-coloured lines come by themselves from bills and Received / Given / Cash / Stock entries — tap one to open it. Type extra lines in a + box and press Enter; tap them to change or delete. Gold Kaccha shows fine (weight × touch). Balance = Buy − Sell (Cash: In − Out). Sauda deals are not counted here.</p>';
  return h;
};
V.hisab_after = function () {
  var t = document.querySelector('table.hz'); if (!t) return;
  t.addEventListener('keydown', function (ev) {
    var el = ev.target; if (ev.key !== 'Enter' || !el.classList.contains('hadd')) return;
    ev.preventDefault(); var v = el.value; el.value = ''; hzAdd(el.getAttribute('data-k'), v, el.getAttribute('data-k'));
  });
  t.addEventListener('focusout', function (ev) {
    var el = ev.target; if (!el.classList.contains('hadd') || !el.value.trim()) return;
    var v = el.value, rt = ev.relatedTarget, nx = rt && rt.classList && rt.classList.contains('hadd') ? rt.getAttribute('data-k') : null;
    el.value = ''; setTimeout(function () { hzAdd(el.getAttribute('data-k'), v, nx); }, 0);
  });
  t.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('.hc') : null; if (!b) return;
    var src = b.getAttribute('data-src'), id = b.getAttribute('data-id');
    if (src === 'b') go('bill', id); else if (src === 'e') go('entry', { id: id }); else if (id) hzEditOpen(id); else hzOpening();
  });
};
function hzRender(focusKey) {
  var y = window.scrollY, tw = document.querySelector('.hzw'), sl = tw ? tw.scrollLeft : 0;
  show(); window.scrollTo(0, y);
  tw = document.querySelector('.hzw'); if (tw) tw.scrollLeft = sl;
  if (focusKey) { var f = document.querySelector('.hadd[data-k="' + focusKey + '"]'); if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } } }
}
function hzAdd(key, raw, focusKey) {
  raw = String(raw || '').replace(/[,\s₹]/g, ''); if (!raw) return;
  var q = parseFloat(raw), p = String(key).split(':');
  if (!/^\d*\.?\d+$/.test(raw) || !(q > 0)) { toast('Type a number more than 0'); return; }
  if (!HZ_K[p[0]] || (p[1] !== 'in' && p[1] !== 'out')) return;
  D.hisab = D.hisab || [];
  D.hisab.push({ id: uid(), date: hzDay0(), k: p[0], s: p[1], q: r3(q), n: '', ts: Date.now() });
  save(); hzRender(focusKey);
}
function hzEditOpen(id) {
  var e = hzById(id); if (!e) return; hzEdit = id; var c = HZ_K[e.k];
  openModal('<h3>' + c.name + ' · ' + (e.s === 'in' ? c.inL : c.outL) + '</h3><label class="f"><span>' + (e.k === 'cash' ? 'Amount (₹)' : 'Weight') + '</span><input id="hz_q" inputmode="decimal" autocomplete="off" value="' + esc(e.q) + '"></label><label class="f"><span>Note (optional)</span><input id="hz_n" maxlength="80" value="' + esc(e.n || '') + '" placeholder="e.g. party name"></label><div class="btns"><button class="btn gold" onclick="App.hzSave()">Save</button><button class="btn" onclick="App.hzSwap()">Move to ' + (e.s === 'in' ? c.outL : c.inL) + '</button><button class="btn red" onclick="App.hzDel()">Delete</button></div>');
}
function hzSave() {
  var e = hzById(hzEdit); if (!e) { closeModal(); return; }
  var q = num($('hz_q').value); if (!(q > 0)) { toast('Enter a number more than 0'); return; }
  e.q = r3(q); e.n = $('hz_n').value.trim().slice(0, 80); save(); closeModal(); hzRender(); toast('Saved');
}
function hzSwap() { var e = hzById(hzEdit); if (!e) { closeModal(); return; } e.s = e.s === 'in' ? 'out' : 'in'; save(); closeModal(); hzRender(); toast('Moved'); }
function hzDel() {
  if (!confirm('Delete this entry?')) return;
  D.hisab = (D.hisab || []).filter(function (x) { return x.id !== hzEdit; }); save(); closeModal(); hzRender(); toast('Deleted');
}
function hzOpening() {
  var s = D.settings.hisabOpening || {};
  function f(k) { return '<label class="f"><span>' + HZ_K[k].name + (k === 'cash' ? ' (₹)' : ' (' + hzUnit(hzMetal(k)) + ')') + '</span><input id="hzo_' + k + '" inputmode="decimal" autocomplete="off" value="' + (num(s[k]) ? esc(s[k]) : '') + '" placeholder="0"></label>'; }
  openModal('<h3>Opening stock · Stock Hisab</h3><p class="muted" style="font-size:13px">Your balance at the start of this date. Bills and entries from this date on are counted by themselves, and every next day takes its B/F from the day before.</p><label class="f"><span>Hisab starts on</span><input type="date" id="hzo_from" value="' + (hzFrom() || hzDay0()) + '"></label><div class="row"><label class="f"><span>Silver &amp; Rupu unit</span><select id="hzo_us">' + ['g', 'kg'].map(function (u) { return '<option' + (hzUnit('silver') === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label><label class="f"><span>Gold &amp; Kaccha unit</span><select id="hzo_ug">' + ['mg', 'g'].map(function (u) { return '<option' + (hzUnit('gold') === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label></div><p class="muted" style="font-size:12px;margin-top:0">Bill weights are changed into these units by themselves (bill 3.1 g = 3100 mg). Type the opening and your own lines in these units, like your Excel.</p><div class="btns" style="margin:0 0 12px"><button class="btn" onclick="App.hzFill()">Fill from app stock</button></div><div class="row">' + f('silver') + f('rupu') + '</div><div class="row">' + f('cash') + f('gold') + '</div><div class="row">' + f('kaccha') + '<span></span></div><div class="btns"><button class="btn gold" onclick="App.hzOpenSave()">Save opening stock</button></div>');
}
function hzFill() {
  var d = $('hzo_from').value; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Pick the start date first'); return; }
  var p = d.split('-'), x = new Date(+p[0], +p[1] - 1, +p[2] - 1), prev = x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  var c = compute(prev), st = c.stock;
  var v = { silver: st.silver.close + st.sili.close + st.bs.close, rupu: st.rupa.close, cash: c.cash.close, gold: st.gold.close + st.coin.close, kaccha: st.kaccha.closeFine };
  var keep = D.settings.hisabUnits; D.settings.hisabUnits = { silver: $('hzo_us').value, gold: $('hzo_ug').value };
  HZ.forEach(function (h) { $('hzo_' + h.k).value = r3(hzConv(h.k, v[h.k])); });
  D.settings.hisabUnits = keep;
  toast('Filled with app stock at the end of ' + fd(prev));
}
function hzOpenSave() {
  var d = $('hzo_from').value; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Pick the start date'); return; }
  var o = {}; HZ.forEach(function (c) { o[c.k] = r3(num($('hzo_' + c.k).value)); });
  D.settings.hisabOpening = o; D.settings.hisabFrom = d; D.settings.hisabUnits = { silver: $('hzo_us').value, gold: $('hzo_ug').value }; save(); closeModal(); hzRender(); toast('Opening stock saved');
}
function hzDay(n) {
  var p = hzDay0().split('-'), d = new Date(+p[0], +p[1] - 1, +p[2] + n);
  var s = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  hzDate = s === today() ? null : s; show();
}
function hzSetDate(v) { hzDate = /^\d{4}-\d{2}-\d{2}$/.test(v) && v !== today() ? v : null; show(); }

/* ----- Settings ----- */
V.settings = function () {
  var S = D.settings, O = D.opening;
  function inp(id, label, val, type) { return '<label class="f"><span>' + label + '</span><input id="' + id + '" ' + (type === 'n' ? 'type="number" step="any" inputmode="decimal"' : '') + ' value="' + esc(val) + '"></label>'; }
  var h = '<div class="card"><h2>Shop details (bill header)</h2>' + inp('s_name', 'Shop name', S.shopName) + inp('s_tag', 'Tagline', S.tagline) + '<label class="f"><span>Address</span><textarea id="s_addr" rows="2">' + esc(S.address) + '</textarea></label>' + inp('s_phone', 'Phone', S.phone) + inp('s_wa', 'WhatsApp number for day report', S.waNumber || '') + inp('s_footer', 'Bill footer', S.footer) + inp('s_terms', 'Terms (A4 bill)', S.terms) + '</div>';
  h += '<div class="card"><h2>Units &amp; rates</h2><div class="row"><label class="f"><span>Silver unit</span><select id="s_su"><option ' + (S.units.silver.unit === 'kg' ? 'selected' : '') + '>kg</option><option ' + (S.units.silver.unit === 'g' ? 'selected' : '') + '>g</option></select></label>' + inp('s_sr', 'Silver rate is per (units)', S.units.silver.ratePer, 'n') + '</div>';
  h += '<div class="row"><label class="f"><span>Gold unit</span><select id="s_gu"><option ' + (S.units.gold.unit === 'g' ? 'selected' : '') + '>g</option><option ' + (S.units.gold.unit === 'kg' ? 'selected' : '') + '>kg</option></select></label>' + inp('s_gr', 'Gold rate is per (units)', S.units.gold.ratePer, 'n') + '</div>';
  h += '<p class="muted" style="font-size:12px">Example: silver in kg with rate per 1 kg → 20.000 × 2,47,000 = 49,40,000. Gold in g with rate per 10 g → 10 g × 75,000 = 75,000.</p>';
  h += '<h3>Count in stock</h3>' + ITEM_KEYS.map(function (k) { return '<label class="chk"><input type="checkbox" id="s_st_' + k + '" ' + (S.stockItems[k] ? 'checked' : '') + '> ' + ITEMS[k].name + '</label>'; }).join('') + '</div>';
  h += '<div class="card"><h2>Bill numbers</h2><div class="row">' + inp('s_sp', 'Sale prefix', S.sellPrefix) + inp('s_bp', 'Purchase prefix', S.buyPrefix) + '</div><p class="muted" style="font-size:12px">Bill numbers start again from 1 every day.</p></div>';
  h += '<div class="card"><h2>Opening stock &amp; cash</h2><div class="row">' + inp('o_sili', 'Sili 999 (' + unitOf('silver') + ')', O.sili, 'n') + inp('o_silver', 'Silver (' + unitOf('silver') + ')', O.silver, 'n') + '</div><div class="row">' + inp('o_rupa', 'Rupa weight', O.rupa, 'n') + inp('o_rupaFine', 'Rupa fine', O.rupaFine, 'n') + '</div><div class="row">' + inp('o_gold', 'Gold (' + unitOf('gold') + ')', O.gold, 'n') + inp('o_coin', 'Gold Coin / Gini (' + unitOf('gold') + ')', O.coin, 'n') + '</div><div class="row">' + inp('o_kaccha', 'Kaccha weight', O.kaccha, 'n') + inp('o_kacchaFine', 'Kaccha fine', O.kacchaFine, 'n') + '</div><div class="row">' + inp('o_cash', 'Cash in hand (₹)', O.cash, 'n') + '<span></span>' + '</div><p class="muted" style="font-size:12px">For old party balances use Baki/Jama → + Entry.</p></div>';
  h += '<div class="btns"><button class="btn gold" onclick="App.saveSettings()">Save settings</button></div>';
  return h;
};
function saveSettings() {
  var S = D.settings, O = D.opening;
  S.shopName = $('s_name').value.trim() || 'My Bullion Shop'; S.tagline = $('s_tag').value; S.address = $('s_addr').value; S.phone = $('s_phone').value; S.waNumber = $('s_wa').value.trim(); S.footer = $('s_footer').value; S.terms = $('s_terms').value;
  S.gstOn = false;
  S.units.silver.unit = $('s_su').value; S.units.silver.ratePer = num($('s_sr').value) || 1; S.units.gold.unit = $('s_gu').value; S.units.gold.ratePer = num($('s_gr').value) || 1;
  ITEM_KEYS.forEach(function (k) { S.stockItems[k] = $('s_st_' + k).checked; });
  S.sellPrefix = $('s_sp').value; S.buyPrefix = $('s_bp').value; 
  ['sili', 'silver', 'rupa', 'rupaFine', 'gold', 'kaccha', 'kacchaFine', 'coin', 'cash'].forEach(function (k) { O[k] = num($('o_' + k).value); });
  delete O.from;
  save(); toast('Settings saved'); back();
}

function resetOpening() {
  if (!confirm('Start fresh from today?\n\nOpening stock and cash become 0 (type today\'s real opening after this, then Save settings). Stock and cash will count only entries from today. Old bills are kept for history and party Baki/Jama stays as it is.')) return;
  var O = D.opening;
  ['sili', 'silver', 'rupa', 'rupaFine', 'gold', 'kaccha', 'kacchaFine', 'coin', 'cash'].forEach(function (k) { O[k] = 0; var e = $('o_' + k); if (e) e.value = 0; });
  O.from = today(); if ($('o_from')) $('o_from').value = O.from;
  save(); toast('Fresh start from today');
}

/* ----- Printer ----- */
V.printer = function () {
  var S = D.settings;
  var h = '<div class="card"><h2>Default bill size</h2><div class="seg">' + [['slip', 'Full page slip'], ['a4', 'A4'], ['ask', 'Ask']].map(function (x) { return '<button class="' + (defPaper() === x[0] ? 'on' : '') + '" onclick="App.setPaper(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('') + '</div></div><div class="card"><h2>Slip size (Canon printer)</h2><div class="row"><label class="f"><span>Width (mm)</span><input id="sl_w" type="number" step="any" inputmode="decimal" value="' + slipCfg(S).w + '" onchange="App.setSlip()"></label><label class="f"><span>Height (mm)</span><input id="sl_h" type="number" step="any" inputmode="decimal" value="' + slipCfg(S).h + '" onchange="App.setSlip()"></label></div><div class="row"><label class="f"><span>Print area width (mm)</span><input id="sl_aw" type="number" step="any" inputmode="decimal" value="' + slipCfg(S).aw + '" onchange="App.setSlip()"></label><label class="f"><span>Print area height (mm)</span><input id="sl_ah" type="number" step="any" inputmode="decimal" value="' + slipCfg(S).ah + '" onchange="App.setSlip()"></label></div><label class="f"><span>Move down (mm) <small>bill is centred automatically; use only if it still prints too high</small></span><input id="sl_t" type="number" step="any" inputmode="decimal" value="' + slipCfg(S).t + '" onchange="App.setSlip()"></label><p class="muted" style="font-size:12px">Paper: 102 × 142 mm. The bill fills the print area, centred. In the Canon driver set Custom paper size to exactly the same paper size (102 × 142 mm). In Chrome print: Pages <b>All</b>, Margins <b>None</b>, Scale <b>Default</b>. Feed the slip short side first, centred, guides touching.</p><p class="muted" style="font-size:12px">"Print / PDF" opens the Android print screen: choose a Wi-Fi/USB printer or <b>Save as PDF</b> to send on WhatsApp.</p></div>';
  if (HAS_APP) {
    h += '<div class="card"><h2>Bluetooth thermal printer</h2><p class="muted" style="font-size:12px">Pair the printer in phone Bluetooth settings first (PIN is usually 0000 or 1234), then pick it here.</p>';
    h += '<div>Selected: <b>' + esc(S.btName || 'None') + '</b></div><div class="seg" style="margin-top:10px"><button class="' + (num(S.btWidth) === 32 ? 'on' : '') + '" onclick="App.setBtW(32)">58mm (32 chars)</button><button class="' + (num(S.btWidth) === 48 ? 'on' : '') + '" onclick="App.setBtW(48)">80mm (48 chars)</button></div>';
    h += '<div id="btlist"></div><div class="btns"><button class="btn dark" onclick="App.btScan()">Show paired printers</button><button class="btn" onclick="App.btTest()">Test print</button></div></div>';
  } else {
    h += '<div class="card muted">Bluetooth printing works in the Android app.</div>';
  }
  return h;
};
function setPaper(p) { D.settings.paper = p; save(); show(); }
function savePrintSetup(id) {
  var S = D.settings, w = num($('ps_w').value) || 102, h = num($('ps_h').value) || 142;
  if (w !== num(S.slipW) || h !== num(S.slipH) || !S.slip44) { S.slipAW = w - 6; S.slipAH = h - 8; }
  S.slipW = w; S.slipH = h; S.slipZoom = Math.max(30, Math.min(200, num($('ps_z').value) || 100));
  S.slipTop = num($('ps_t').value) || 0; S.slipLeft = num($('ps_l').value) || 0; S.slip44 = true; S.slip49 = true; S.slip61 = true;
  save(); toast('Saved');
  var sc = slipCfg(S); if ($('ps_title')) $('ps_title').textContent = 'Paper size: ' + sc.w + ' × ' + sc.h + ' mm';
  if ($('pv') && id) V.bill_after(id); else show();
}
function resetPrintSetup(id) {
  var S = D.settings; S.slipW = 102; S.slipH = 142; S.slipAW = 96; S.slipAH = 134; S.slipZoom = 100; S.slipTop = 0; S.slipLeft = 0; S.slip44 = true; S.slip49 = true; S.slip61 = true;
  save(); toast('Reset to 102 × 142 mm'); show();
}
function setSlip() { var S = D.settings; S.slipW = num($('sl_w').value) || 102; S.slipH = num($('sl_h').value) || 142; S.slipAW = num($('sl_aw').value) || S.slipW - 10; S.slipAH = num($('sl_ah').value) || S.slipH - 12; S.slipTop = $('sl_t').value === '' ? 0 : num($('sl_t').value); S.slip44 = true; S.slip49 = true; S.slip61 = true; save(); toast('Slip size saved'); }
function setBtW(n) { D.settings.btWidth = n; save(); show(); }
function btScan() {
  var r = JSON.parse(Android.btDevices());
  if (r.error === 'perm') { $('btlist').innerHTML = '<p class="muted">Allow "Nearby devices" permission, then tap again.</p>'; return; }
  if (r.error) { $('btlist').innerHTML = '<p class="baki">' + esc(r.error) + '</p>'; return; }
  if (!r.devices.length) { $('btlist').innerHTML = '<p class="muted">No paired devices. Pair your printer in Bluetooth settings.</p>'; return; }
  $('btlist').innerHTML = '<div class="list">' + r.devices.map(function (d) { return '<div class="it click" onclick="App.btPick(\'' + esc(d.address) + '\',\'' + esc(String(d.name).replace(/'/g, '')) + '\')"><div class="l"><b>' + esc(d.name) + '</b><small>' + esc(d.address) + '</small></div><div class="r">' + (D.settings.btPrinter === d.address ? '✓' : 'Use') + '</div></div>'; }).join('') + '</div>';
}
function btPick(addr, name) {
  D.settings.btPrinter = addr; D.settings.btName = name; save(); toast('Printer set: ' + name);
  if (btPending) { var id = btPending; btPending = null; back(); btPrintBill(id); } else show();
}
function btTest() {
  if (!D.settings.btPrinter) { toast('Pick a printer first'); return; }
  Android.btPrint(D.settings.btPrinter, escpos([{ t: D.settings.shopName, c: 1, b: 1 }, { t: 'Printer test OK', c: 1 }, new Array((num(D.settings.btWidth) || 32) + 1).join('-')]));
}

/* ----- Backup / Excel ----- */
V.backup = function () {
  return '<div class="card"><h2>Excel</h2><p class="muted" style="font-size:13px">Exports all sheets like your old workbook: Buy Sell, Silver, Silver Rupa, Stock, Gold, G.Kachha, Baki Jama, plus Bills and Parties.</p><div class="btns"><button class="btn gold" onclick="App.exportXlsx()">Export to Excel</button></div></div>' +
    '<div class="card"><h2>Backup</h2><p class="muted" style="font-size:13px">Save a full backup file to Google Drive, WhatsApp or the phone. Keep one every week. The app also keeps 15 daily copies inside the phone.</p><div class="btns"><button class="btn dark" onclick="App.exportJson()">Save backup</button><button class="btn" onclick="App.importJson()">Restore backup</button></div></div>' +
    '<div class="card"><h2>Move entries to another date</h2><p class="muted" style="font-size:13px">Changes the date of every bill, Received/Given/stock entry and Sauda between the two dates. A backup file is saved first.</p><div class="row"><label class="f"><span>From</span><input type="date" id="mv_from" value="' + addDays(today(), -4) + '"></label><label class="f"><span>To</span><input type="date" id="mv_to" value="' + addDays(today(), -1) + '"></label><label class="f"><span>New date</span><input type="date" id="mv_new" value="' + today() + '"></label></div><div class="btns"><button class="btn gold" onclick="App.moveDates()">Move</button>' + (localStorage.getItem('bb-undo-move') ? '<button class="btn" onclick="App.undoMove()">Undo last move</button>' : '') + '</div></div>' +
    '<div class="card"><h2>Data</h2><p class="muted" style="font-size:13px">' + D.bills.length + ' bills · ' + D.entries.length + ' entries · ' + D.parties.length + ' parties · ' + (D.hisab || []).length + ' Stock Hisab entries</p><div class="btns"><button class="btn red" onclick="App.wipe()">Erase all data</button></div></div>';
};
function saveBlob(name, mime, b64) {
  if (HAS_APP) { Android.saveFile(name, mime, b64); return; }
  var a = document.createElement('a'); a.href = 'data:' + mime + ';base64,' + b64; a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
function stamp() { var d = new Date(); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()); }
function exportJson() {
  var s = JSON.stringify(D);
  saveBlob('BullionBook-backup-' + stamp() + '.json', 'application/json', btoa(unescape(encodeURIComponent(s))));
}
/* v5.8: move all records in a date range to one new date (Harsh, Dec 5). Bills moved get new numbers after that day's bills. */
function moveDates() {
  var f = $('mv_from').value, t = $('mv_to').value, n = $('mv_new').value;
  if (!f || !t || !n || f > t) { toast('Choose From, To and New date'); return; }
  function inr0(x) { return x.date >= f && x.date <= t && x.date !== n; }
  var bs = D.bills.filter(inr0), es = D.entries.filter(inr0), ss = (D.sauda || []).filter(inr0).concat((D.hisab || []).filter(inr0));
  if (!bs.length && !es.length && !ss.length) { toast('Nothing between ' + fd(f) + ' and ' + fd(t)); return; }
  if (!confirm('Move to ' + fd(n) + ':\n' + bs.length + ' bills, ' + es.length + ' entries, ' + ss.length + ' sauda / hisab\n(from ' + fd(f) + ' to ' + fd(t) + ')\n\nA backup file is saved first. Continue?')) return;
  var snap = JSON.stringify(D);
  try { localStorage.setItem('bb-undo-move', snap); } catch (e) {}
  exportJson();
  bs.sort(function (a, b) { return (a.date + a.time + (a.createdAt || '')).localeCompare(b.date + b.time + (b.createdAt || '')); });
  bs.forEach(function (b) { b.date = n; b.no = nextNo(b.type, n, b.id); });
  es.forEach(function (e) { e.date = n; });
  ss.forEach(function (x) { x.date = n; });
  save(); toast('Moved ' + (bs.length + es.length + ss.length) + ' records to ' + fd(n)); show();
}
function undoMove() {
  var s = localStorage.getItem('bb-undo-move'); if (!s) { toast('Nothing to undo'); return; }
  if (!confirm('Undo the last date move? Anything saved after the move will also be undone.')) return;
  D = merge(blank(), JSON.parse(s)); save(); localStorage.removeItem('bb-undo-move'); toast('Date move undone'); show();
}
var importCb = null;
function importJson() {
  importCb = function (text) {
    try {
      var o = JSON.parse(text);
      if (!o || !o.settings || !o.bills) throw new Error('Not a Bullion Book backup');
      if (!confirm('Replace current data with this backup? (' + o.bills.length + ' bills)')) return;
      D = merge(blank(), o); save(); toast('Backup restored'); nav('home');
    } catch (e) { alert('Restore failed: ' + e.message); }
  };
  if (HAS_APP) { Android.openFile(); return; }
  var i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = function () { var r = new FileReader(); r.onload = function () { importCb(r.result); }; r.readAsText(i.files[0]); };
  i.click();
}
function wipe() {
  if (!confirm('Erase ALL bills, entries and parties? Make a backup first!')) return;
  if (prompt('Type ERASE to confirm') !== 'ERASE') return;
  var s = D.settings; D = blank(); D.settings = s; save(); toast('All data erased'); nav('home');
}
function exportXlsx() {
  if (!window.XLSX) { toast('Excel library not loaded'); return; }
  var wb = XLSX.utils.book_new(), c = compute();
  function sheetFor(k, title) {
    var it = ITEMS[k], cols = (it.time ? ['Time'] : []).concat(['Date', 'Name', it.touch ? 'Weight' : 'Qty']).concat(it.touch ? ['Touch', 'Fine'] : []).concat(['Rate', 'Total']);
    var buys = registerRows(k, 'buy'), sells = registerRows(k, 'sell');
    function row(r) { return (it.time ? [r.b.time] : []).concat([fd(r.b.date), r.b.partyName || 'Cash', r3(r.l.weight)]).concat(it.touch ? [r.l.touch, r3(r.l.fine)] : []).concat([r.l.rate, r.l.amount]); }
    var blankRow = cols.map(function () { return ''; });
    var aoa = [[title], ['BUY'].concat(cols.slice(1).map(function () { return ''; })).concat(['']).concat(['SELL']).concat(cols.slice(1).map(function () { return ''; })), cols.concat(['']).concat(cols)];
    var n = Math.max(buys.length, sells.length);
    for (var i = 0; i < n; i++) aoa.push((buys[i] ? row(buys[i]) : blankRow).concat(['']).concat(sells[i] ? row(sells[i]) : blankRow));
    var rb = ratioOf(buys, k), rs = ratioOf(sells, k);
    aoa.push([]);
    aoa.push(['Buy total qty', rb.qty, 'Amount', rb.amt, 'Buy Ratio', Math.round(rb.avg)]);
    aoa.push(['Sell total qty', rs.qty, 'Amount', rs.amt, 'Sell Ratio', Math.round(rs.avg)]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), title);
  }
  if (shownKeys()[0] === 'bs') sheetFor('bs', 'Buy Sell'); sheetFor('silver', 'Silver'); sheetFor('sili', 'Silver Sili 999'); sheetFor('rupa', 'Silver Rupa');
  var st = [['Item', 'Unit', 'Opening', 'Buy', 'Sell', 'Adj In', 'Adj Out', 'Closing', 'Closing Fine']];
  shownKeys().forEach(function (k) { var s = c.stock[k]; st.push([ITEMS[k].name, unitOf(ITEMS[k].metal), s.open, r3(s.buy), r3(s.sell), r3(s.adOut), r3(s.adjOut), s.close, s.closeFine]); });
  st.push([]); st.push(['Cash', '', 'Opening', 'In', 'Out', '', '', 'Closing']); st.push(['Cash in hand', '₹', c.cash.open, c.cash.in, c.cash.out, '', '', c.cash.close]); 
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(st), 'Stock');
  sheetFor('gold', 'Gold'); sheetFor('kaccha', 'G.Kachha');
  var bj = [['Party', 'Phone', 'Cash Baki', 'Cash Jama', 'Silver Baki', 'Silver Jama', 'Gold Baki', 'Gold Jama']];
  D.parties.forEach(function (p) { var b = c.party[p.id]; if (!b) return; bj.push([p.name, p.phone, b.cash > 0 ? Math.round(b.cash) : '', b.cash < 0 ? Math.round(-b.cash) : '', b.silver > 0 ? r3(b.silver) : '', b.silver < 0 ? r3(-b.silver) : '', b.gold > 0 ? r3(b.gold) : '', b.gold < 0 ? r3(-b.gold) : '']); });
  bj.push([]); bj.push(['Entries']); bj.push(['Date', 'Type', 'Party', 'What', 'Weight', 'Touch', 'Fine / Amount', 'Mode', 'Note']);
  D.entries.slice().sort(function (a, b) { return a.date.localeCompare(b.date); }).forEach(function (e) { bj.push([fd(e.date), KIND[e.kind].short, (partyById(e.partyId) || {}).name || '', e.item === 'cash' ? 'Cash' : ITEMS[e.item].name, e.weight || '', e.touch || '', e.qty, e.mode || '', e.note]); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bj), 'Baki Jama');
  var bl = [['Bill No', 'Type', 'Date', 'Time', 'Party', 'Item', 'Weight', 'Touch', 'Fine', 'Rate', 'Amount', 'Difference', 'Diff note', 'Total', 'Paid/Recd', 'Mode', 'Balance', 'Note']];
  D.bills.slice().sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }).forEach(function (b) { b.lines.forEach(function (l, i) { bl.push([b.no, l.dir ? (lineDir(b, l) === 'sell' ? 'Sale' : 'Purchase') : (b.type === 'sell' ? 'Sale' : 'Purchase'), fd(b.date), b.time, b.partyName || 'Cash', ITEMS[l.item].name, r3(l.weight), ITEMS[l.item].touch ? l.touch : '', ITEMS[l.item].touch ? r3(l.fine) : '', l.rate, l.amount, diffOf(l) ? (diffOf(l) > 0 ? 'In ' : 'Out ') + Math.abs(diffOf(l)) : '', l.dfn || ''].concat(i === 0 ? [b.total, b.paid, b.mode, b.due, b.note] : [])); }); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bl), 'Bills');
  var sd = [['Date', 'Time', 'Metal', 'Type', 'Name', 'Kg', 'Rate', 'Amount', 'Received']];
  (D.sauda || []).slice().sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }).forEach(function (x) { sd.push([fd(x.date), x.time, x.metal === 'gold' ? 'Gold' : 'Silver', x.type === 'buy' ? 'Buy' : 'Sell', x.name, x.qty, x.rate, x.amount, x.received ? 'Yes' : 'No']); });
  ['silver', 'gold'].forEach(function (m) { var rr = sdRows(m, ['', '']), bb = sdSum(rr, 'buy'), ss = sdSum(rr, 'sell'); sd.push([]); sd.push([m === 'gold' ? 'Gold' : 'Silver', 'Buy Ratio', Math.round(bb.avg), bb.qty + ' kg', 'Sell Ratio', Math.round(ss.avg), ss.qty + ' kg']); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sd), 'Sauda');
  var hzr = hzRows(), hz = [['Date', 'Time', 'Item', 'Buy / In', 'Sell / Out', 'From', 'Note']], hb = hzOpeningAt('0000-00-00', hzr), hc = hzOpeningAt('9999-12-31', hzr);
  HZ.forEach(function (c) { hz.push(['Opening' + (hzFrom() ? ' ' + fd(hzFrom()) : ''), '', c.name, r3(hb[c.k]), '', '', '']); });
  hzr.sort(function (a, b) { return a.date.localeCompare(b.date) || a.t.localeCompare(b.t) || a.ts - b.ts; }).forEach(function (r) { hz.push([fd(r.date), r.t, HZ_K[r.k].name, r.s === 'in' ? r.q : '', r.s === 'out' ? r.q : '', r.src === 'b' ? 'Bill' : r.src === 'e' ? 'Entry' : 'Typed', r.n]); });
  hz.push([]); HZ.forEach(function (c) { hz.push(['Balance now', '', c.name, r3(hc[c.k]), '', '', '']); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(hz), 'Stock Hisab');
  var pt = [['Name', 'Phone', 'Address']]; D.parties.forEach(function (p) { pt.push([p.name, p.phone, p.address]); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pt), 'Parties');
  var b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
  saveBlob('Bullion shop ' + stamp() + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', b64);
}

/* ---------- native callbacks ---------- */
window.onNative = function (ev, payload) {
  if (ev === 'saved') { if (payload === 'ok') toast('File saved'); else if (payload !== 'cancel') alert(payload); }
  else if (ev === 'opened') { if (payload && importCb) { var text = decodeURIComponent(escape(atob(payload))); importCb(text); } }
  else if (ev === 'btprint') { toast(payload === 'ok' ? 'Printed' : payload); }
  else if (ev === 'btperm') { if (payload === 'ok' && $('btlist')) btScan(); else if (payload !== 'ok') toast('Bluetooth permission denied'); }
};

/* ---------- public API for inline handlers ---------- */
window.App = {
  nav: function (r) { if (r === 'newbill') { newBillState(); } nav(r); },
  go: go, back: back, closeModal: closeModal,
  rateFix: rateFix, rfCalc: rfCalc, saveRateFix: saveRateFix,
  newExchange: function () { newBillState(); F.exch = true; F.lines = [{ item: 'silver', weight: '', touch: '', rate: '', dir: 'buy' }, { item: 'silver', weight: '', touch: '', rate: '', dir: 'sell' }]; go('newbill'); },
  newBill: function (t, item) { newBillState(); F.type = t; F.lines[0].dir = t; if (item) F.lines[0].item = item; go('newbill'); },
  newBillFor: newBillFor,
  setReg: function (o) { for (var k in o) regState[k] = o[k]; if (o.range === 'custom' && !regState.from) { regState.from = today().slice(0, 8) + '01'; regState.to = today(); } stack[stack.length - 1].a = null; show(); },
  fset: function (k, v) { readForm(); F[k] = v; show(); },
  lineItem: function (i, v) { readForm(); F.lines[i].item = v; show(); },
  addLine: function (back) { readForm(); var md = mainDir(), last = F.lines.filter(function (x) { return !x.ex; }).pop(); F.lines.push(back ? { item: 'coin', weight: '', touch: '', rate: '', dir: md === 'buy' ? 'sell' : 'buy', ex: true } : { item: last ? last.item : 'silver', weight: '', touch: '', rate: last ? last.rate : '', dir: last ? last.dir : md }); show(); },
  lineDir: function (i, d) { readForm(); F.lines[i].dir = d; show(); },
  lineAdv: function (i, v) { readForm(); F.lines[i].adv = !!v; show(); },
  lineDif: function (i) { readForm(); var l = F.lines[i]; if (l.dfo || num(l.df) > 0) { l.dfo = false; l.df = ''; l.dfn = ''; } else l.dfo = true; show(); },
  lineDfd: function (i, v) { readForm(); F.lines[i].dfd = v; show(); },
  delLine: function (i) { readForm(); F.lines.splice(i, 1); show(); },
  lineIn: function (el) { F.lines[+el.getAttribute('data-i')][el.getAttribute('data-k')] = el.value; recalc(); },
  recalc: recalc, partyHint: partyHint,
  fmode: function (v, el) { $('f_mode').value = v; Array.prototype.forEach.call($('f_modes').children, function (b) { b.classList.toggle('on', b === el); }); },
  paidEdit: function () { F.paidTouched = true; recalc(); },
  saveBill: saveBill, editBill: editBill, delBill: delBill, printBill: printBill, btPrintBill: btPrintBill, shareBill: shareBill,
  setBJ: function (o) { for (var k in o) bjState[k] = o[k]; show(); },
  bjSearch: function (v) { bjState.q = v; $('bjlist').innerHTML = bjList(); },
  editParty: editParty, saveParty: saveParty, delParty: delParty, shareBal: shareBal, printLedger: printLedger, addParty: addParty, addPartySave: addPartySave,
  eset: eset, eFine: eFine, saveEntry: saveEntry, delEntry: delEntry,
  setSD: function (o) { for (var k in o) sdState[k] = o[k]; if (o.range === 'custom' && !sdState.from) { sdState.from = today().slice(0, 8) + '01'; sdState.to = today(); } show(); },
  sdType: function (t) { sdType = t; show(); }, sdCalc: sdCalc, sdAdd: sdAdd, sdTick: sdTick, sdDel: sdDel,
  saveStockMatch: saveStockMatch, setDB: function (v) { dbState.date = (v && v <= today()) ? v : today(); show(); }, printDay: printDay, waDay: waDay,
  saveSettings: saveSettings, resetOpening: resetOpening, setPaper: setPaper, setSlip: setSlip, savePrintSetup: savePrintSetup, resetPrintSetup: resetPrintSetup, setBtW: setBtW, btScan: btScan, btPick: btPick, btTest: btTest,
  addUser: function () { var e = $('u_e').value, p = $('u_p').value; toast('Adding…'); Cloud.addUser(e, p, function (err) { if (err) toast(err); else { toast('Login added: ' + e); show(); } }); },
  removeUser: function (e) { if (!confirm('Remove ' + e + '? They will not be able to open the shop any more.')) return; Cloud.removeUser(e, function (err) { toast(err || 'Removed'); show(); }); },
  resetUser: function (e) { Cloud.resetPassword(e, function (err) { toast(err || 'Password reset email sent to ' + e); }); },
  hzReset: hzReset, hzUndoReset: hzUndoReset,
  moveDates: moveDates, undoMove: undoMove,
  exportXlsx: exportXlsx, exportJson: exportJson, importJson: importJson, wipe: wipe,
  hzDay: hzDay, hzSetDate: hzSetDate, hzOpening: hzOpening, hzOpenSave: hzOpenSave, hzFill: hzFill, hzSave: hzSave, hzSwap: hzSwap, hzDel: hzDel,
  _D: function () { return D; }, _compute: compute, _toast: toast,
  _applyRemote: function (data, state, remoteEmpty) {
    if (remoteEmpty) {
      if (D.bills.length || D.entries.length || D.parties.length || (D.sauda || []).length || (D.hisab || []).length) { toast('Uploading your data online…'); }
      D.savedAt = Date.now(); window.Cloud.push(D); saveLocal(); show(); return;
    }
    D.bills = data.bills; D.entries = data.entries; D.parties = data.parties; D.sauda = data.sauda; D.hisab = data.hisab || [];
    if (state && state.v) { D.settings = merge(blank().settings, state.v.settings || {}); D.opening = merge(blank().opening, state.v.opening || {}); D.seq = merge(blank().seq, state.v.seq || {}); }
    saveLocal();
    var r = cur && cur.r;
    var typing = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('hadd');
    if (r === 'hisab') { if (!typing && $('modal').classList.contains('hidden')) hzRender(); }
    else if (r !== 'newbill' && r !== 'entry' && r !== 'settings' && $('modal').classList.contains('hidden')) {
      var y = window.scrollY; show(); window.scrollTo(0, y);
    }
  },
  _lock: function (wipe) {
    if (wipe) { try { localStorage.removeItem(STORE_KEY); } catch (e) {} var st = D.settings; D = blank(); D.settings = st; saveLocal(); nav('home'); }
  },
};

load();
nav('home');
})();
