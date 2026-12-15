'use strict';
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const DECK = require('./deck');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.get('/health', (_req, res) => res.send('ok'));

const LEVELS = ['Ελεύθερη', 'Χειροπέδες', 'Σχοινί Αστραγάλων', 'Hogtie Lockdown'];
const FOOTWEAR = ['Κανονικά Παπούτσια', 'Γόβες / Τακούνια', 'Σαγιονάρες', '1 Σαγιονάρα', 'Ξυπόλητη'];
const CUFF_MODES = ['Μπροστά', 'Πίσω', 'Με Συμπαίκτρια'];
const DUR = { offer: 30, sabotage: 20, reaction: 20, vote: 30 };
const INPUT = Object.keys(DUR);
const COLORS = ['red', 'blue', 'green', 'yellow'];
const ABILITIES = {
  masterKey: { name: 'Κρυφό Κλειδί (Master Key)', desc: 'Απελευθερώνεις αμέσως εσένα ή μια φίλη από χειροπέδες, σχοινί ή Hogtie.' },
  shoeSwitch: { name: 'Αλλαγή Στόχου (Shoe Switch)', desc: 'Μεταφέρεις ένα δικό σου επίπεδο δεσίματος και τα υποδήματά σου σε άλλη παίκτρια.' },
  ambush: { name: 'Αιφνίδιο Hogtie (Ambush Tie)', desc: 'Μια παίκτρια που έχει ήδη χειροπέδες περνάει απευθείας στο ανώτατο επίπεδο που επιτρέπουν τα όριά της (έως Hogtie) για 1 γύρο.' },
  keyJam: { name: 'Κλείδωμα Κλειδιών (Key Jam)', desc: 'Το επόμενο Κλειδί που θα πάει να χρησιμοποιήσει μια παίκτρια ακυρώνεται.' },
};
// ---------- ΚΑΡΤΕΣ ----------
const PICKS = {
  lowest1: ['Η παίκτρια με τη μικρότερη προσφορά', 1],
  lowest2: ['Οι 2 με τις μικρότερες προσφορές', 2],
  mostPen: ['Όποια έχει τις περισσότερες ποινές', 1],
  cuffed: ['Όσες έχουν ήδη χειροπέδες', 2],
  lastLocked: ['Όποια κλείδωσε τελευταία την προσφορά της', 1],
  prevVoted: ['Η πιο ψηφισμένη του προηγούμενου γύρου', 1],
  suspect: ['Η πιο ύποπτη της βραδιάς (οι περισσότερες ψήφοι συνολικά)', 1],
  same: ['Οι 2 που έδωσαν ακριβώς το ίδιο ποσό', 2],
  zero: ['Όποια έμεινε με 0 πόντους', 1],
  mostPoints: ['Όποια κρατάει τους περισσότερους πόντους', 1],
  random: ['Μια τυχαία παίκτρια', 1],
};
const FW_WEAR = ['κανονικά παπούτσια', 'γόβες', 'σαγιονάρες', 'μόνο μία σαγιονάρα', 'τίποτα (ξυπόλητη)'];
const TONES = ['pink', 'violet', 'gold', 'red', 'blue', 'green'];
// Το κείμενο της ποινής φτιάχνεται από τα δεδομένα της κάρτας → ταιριάζει ΠΑΝΤΑ με αυτό που κάνει το παιχνίδι
function failText(c) {
  const [who, n] = PICKS[c.pick] || PICKS.lowest1; const pl = n > 1, e = c.eff || {};
  const v = (one, many) => (pl ? many : one);
  let what;
  if (e.swap) what = `${v('ανταλλάσσει', 'ανταλλάσσουν')} υποδήματα και η πρώτη περνάει χειροπέδες μπροστά`;
  else {
    const L = e.level || 1;
    if (L === 1) what = `${v('περνάει', 'περνούν')} χειροπέδες ${e.cuffMode === 'Πίσω' ? 'πίσω από την πλάτη' : e.cuffMode === 'Με Συμπαίκτρια' ? 'δεμένη με μια συμπαίκτρια' : 'μπροστά'}`;
    else if (L === 2) what = `${v('δένει', 'δένουν')} τους αστραγάλους με σχοινί`;
    else what = `${v('μπαίνει', 'μπαίνουν')} σε Hogtie για 1 γύρο`;
    if (e.fw != null) what += ` και ${v('φοράει', 'φορούν')} ${FW_WEAR[e.fw]}`;
    if (e.blind) what += ` και ${v('φοράει', 'φορούν')} μάσκα ύπνου`;
    if (e.note) what += ` (${e.note})`;
  }
  let t = `${who} ${what}.`;
  if (c.pick === 'cuffed') t += ' Αν καμία δεν έχει χειροπέδες, την ποινή παίρνει η μικρότερη προσφορά.';
  if (c.pick === 'same') t += ' Αν καμία δεν έδωσε ίδιο ποσό, οι 2 μικρότερες προσφορές.';
  if (c.pick === 'zero') t += ' Αν καμία δεν έχει 0, όποια έχει τις περισσότερες ποινές.';
  if (c.rescue && (e.level || 1) === 3) t += ' 🛟 Αν οι μισές βρουν τον κωδικό στην Αντίδραση, λύνεται!';
  return t;
}
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
function validCardImg(s) { return typeof s === 'string' && s.length < 400000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : null; }
function sanitizeCard(c = {}) {
  const e = c.eff || {};
  const eff = e.swap ? { swap: true } : { level: clamp(Math.round(e.level || 1), 1, 3) };
  if (!e.swap) {
    if (CUFF_MODES.includes(e.cuffMode)) eff.cuffMode = e.cuffMode;
    if (e.fw !== undefined && e.fw !== null && e.fw !== '') eff.fw = clamp(Math.round(e.fw), 0, 4);
    if (e.blind) eff.blind = true;
    const note = str(e.note, 40); if (note) eff.note = note;
  }
  const out = {
    id: /^[\w-]{1,40}$/.test(c.id || '') ? c.id : 'c' + crypto.randomBytes(4).toString('hex'),
    t: str(c.t, 50) || 'Νέα κάρτα', cmd: str(c.cmd, 50) || 'ΕΝΤΟΛΗ',
    tone: TONES.includes(c.tone) ? c.tone : 'pink', target: clamp(Math.round(c.target || 100), 20, 300), max: clamp(Math.round(c.max || 40), 5, 100),
    pick: PICKS[c.pick] ? c.pick : 'lowest1', eff,
  };
  const rule = str(c.rule, 220); if (rule) out.rule = rule;
  if (c.allFw !== undefined && c.allFw !== null && c.allFw !== '') out.allFw = clamp(Math.round(c.allFw), 0, 4);
  ['final', 'rescue', 'bonusKey', 'wrongCuffs', 'off'].forEach(k => { if (c[k]) out[k] = true; });
  const img = validCardImg(c.img); if (img) out.img = img;
  return out;
}
const defaultDeck = () => DECK.map(sanitizeCard);
const cardPublic = (r, c) => c && { id: c.id, t: c.t, cmd: c.cmd, tone: c.tone, img: !!c.img, max: c.max,
  rule: c.rule || null, fail: failText(c), target: r.target, final: !!c.final, pick: c.pick, eff: c.eff, allFw: c.allFw ?? null };
function cardImgs(r) { const m = {}; r.deck.forEach(c => { if (c.img) m[c.id] = c.img; }); return m; }

const DONE = { offer: p => p.locked, sabotage: p => !!p.action, reaction: p => !!p.reaction, vote: p => !!p.vote };

const rooms = {};
const rand = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
const list = r => r.order.map(id => r.players[id]).filter(Boolean);
const active = r => list(r).filter(p => p.inMatch);
const maxLevel = r => (r.settings.hogtie ? 3 : 2);
const partners = (r, p) => (p.role === 'bad' ? active(r).filter(x => x.role === 'bad' && x !== p).map(x => x.name) : []);
const SAB_MOVES = { bad: ['cuff', 'swap', 'spy', 'wait'], squad: ['protect', 'swap', 'spy', 'wait'], revealed: ['spy', 'wait'] };
const movesFor = p => SAB_MOVES[p.role === 'bad' && p.revealed ? 'revealed' : p.role] || ['wait'];
const statusLabel = p => LEVELS[p.level] + (p.level === 1 ? ` (${p.cuffMode})` : '');

function freshStats() {
  return { points: 100, level: 0, cuffMode: 'Μπροστά', footwear: 0, blind: false, keys: 0, abilityUsed: false, jammed: false,
    penalties: 0, hogStep: 0, prevLevel: 0, note: '', offer: 0, locked: false, lockedAt: 0, vote: null, action: null,
    reaction: null, spy: null, offeredTotal: 0, keysEarned: 0, role: null, ability: null, msg: null, revealed: false,
    hogSince: 0, checkAt: 0, checkPending: 0, checkAlerted: false };
}
function makeCode() { const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c; do { c = Array.from({ length: 4 }, () => rand(L)).join(''); } while (rooms[c]); return c; }
function validPhoto(s) { return typeof s === 'string' && s.length < 150000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : null; }

async function createRoom(origin, hostKey, deck) {
  const o = typeof origin === 'string' && /^https?:\/\/[^\s"'<>]+$/.test(origin) ? origin.replace(/\/$/, '') : '';
  const code = makeCode();
  const joinUrl = `${o}/play?room=${code}`;
  const qr = await QRCode.toDataURL(joinUrl, { margin: 1, width: 480 });
  const r = { code, origin: o, hostKey, joinUrl, qr, phase: 'lobby', round: 0, step: 0, endsAt: 0, paused: false, pausedLeft: null,
    alert: null, flash: null, showRules: false, players: {}, order: [], card: null, nextCard: null, used: [], target: 0, reveal: null, events: [],
    log: [], seq: null, reactStart: 0, settings: { hogtie: true, bad: 'auto', hogMax: 5, rounds: 5, startPoints: 100, income: 20, dur: { ...DUR } }, winner: null, rescue: null,
    deck: Array.isArray(deck) && deck.length ? deck.slice(0, 80).map(sanitizeCard) : defaultDeck(), album: [], showAlbum: false,
    lastVotes: {}, totalVotes: {}, series: { squad: 0, bad: 0, games: 0 }, touched: Date.now() };
  rooms[code] = r;
  return r;
}

const log = (r, t) => { r.log.unshift(`Γ${r.round || 0} · ${t}`); r.log = r.log.slice(0, 100); };
const notify = (p, text) => { p.msg = { text, at: Date.now() }; };
const flash = (r, text) => { r.flash = { text, at: Date.now() }; };

// ---------- ΑΣΦΑΛΕΙΑ ----------
const CHECK_EVERY = Number(process.env.CHECK_EVERY_MS) || 2 * 60 * 1000;   // έλεγχος «Είσαι ΟΚ;» κάθε 2' στο Hogtie
const CHECK_GRACE = Number(process.env.CHECK_GRACE_MS) || 45 * 1000;       // χωρίς απάντηση σε 45" → παύση & συναγερμός
const MINUTE = Number(process.env.MINUTE_MS) || 60000; // μόνο για δοκιμές
const limitOf = p => (p.limit == null ? 3 : p.limit);
const safeCuff = (p, mode) => (mode === 'Πίσω' && p.noBack ? 'Μπροστά' : mode);
// Δεμένοι αστράγαλοι, Hogtie ή χειροπέδες πίσω = κίνδυνος πτώσης → πάντα καθιστή
const mustSit = p => p.level >= 2 || (p.level === 1 && p.cuffMode === 'Πίσω');
const hogUntil = (r, p) => (p.level === 3 && !p.virtual && p.hogSince ? p.hogSince + r.settings.hogMax * MINUTE : 0);

function setLevel(r, p, lvl, extra = {}) {
  lvl = Math.max(0, Math.min(maxLevel(r), limitOf(p), lvl));
  if (lvl > p.level) { p.penalties++; if (extra.note) p.note = extra.note; }
  if (lvl === 3 && p.level !== 3) {
    p.prevLevel = p.level; p.hogStep = r.step;
    p.hogSince = Date.now(); p.checkAt = Date.now() + CHECK_EVERY; p.checkPending = 0; p.checkAlerted = false;
  }
  if (lvl !== 3) { p.hogSince = 0; p.checkPending = 0; p.checkAlerted = false; }
  p.level = lvl;
  if (lvl === 0) { p.note = ''; p.cuffMode = 'Μπροστά'; }
  if (extra.cuffMode) p.cuffMode = safeCuff(p, extra.cuffMode);
  if (extra.fw != null) p.footwear = extra.fw;
}
const raise = (r, p, min, extra) => setLevel(r, p, Math.max(p.level, min), extra);

function pause(r) { if (r.paused) return; r.paused = true; r.pausedLeft = Math.max(0, (r.endsAt || 0) - Date.now()); }
function resume(r) { if (!r.paused) return; r.paused = false; if (INPUT.includes(r.phase)) r.endsAt = Date.now() + Math.max(1000, r.pausedLeft || 0); r.pausedLeft = null; }

function expireHogties(r) {
  active(r).forEach(p => {
    if (p.level === 3 && r.step - p.hogStep >= 4) { setLevel(r, p, 2); notify(p, 'Το Hogtie έληξε (1 γύρος). Περνάς σε δέσιμο αστραγάλων.'); log(r, `Λήξη Hogtie: ${p.name}`); }
  });
}
function begin(r, phase) {
  r.step++; r.phase = phase; expireHogties(r);
  r.paused = false; r.pausedLeft = null; r.endsAt = Date.now() + ((r.settings.dur && r.settings.dur[phase]) || DUR[phase]) * 1000;
  if (r.alert) pause(r);
}

// ---------- ΡΟΗ ΠΑΙΧΝΙΔΙΟΥ ----------
function startMatch(r) {
  const ps = list(r);
  if (ps.length < 3) return 'Χρειάζονται τουλάχιστον 3 παίκτριες.';
  const nBad = r.settings.bad === 'auto' ? (ps.length >= 7 ? 2 : 1) : Number(r.settings.bad);
  const badIds = shuffle(ps).slice(0, Math.min(nBad, ps.length - 2)).map(p => p.pid);
  ps.forEach(p => {
    Object.assign(p, freshStats(), { points: r.settings.startPoints || 100 });
    p.inMatch = true;
    p.role = badIds.includes(p.pid) ? 'bad' : 'squad';
    // Οποιαδήποτε ικανότητα σε οποιονδήποτε ρόλο: η χρήση της δεν προδίδει ποια είσαι
    p.ability = rand(Object.keys(ABILITIES));
  });
  ps.forEach(p => {
    const mates = partners(r, p);
    notify(p, p.role === 'bad'
      ? '😈 Είσαι BAD GIRL! Κλείδωσε την παρέα χωρίς να σε καταλάβουν.' + (mates.length ? ` Συνεργάτιδα: ${mates.join(', ')}` : '')
      : '💖 Είσαι στο SQUAD! Μείνετε ελεύθερες και βρείτε τις Bad Girls.');
  });
  Object.assign(r, { round: 1, step: 0, used: [], log: [], winner: null, lastVotes: {}, totalVotes: {}, rescue: null, alert: null });
  log(r, `Νέα παρτίδα: ${ps.length} παίκτριες, ${badIds.length} Bad Girl(s)`);
  startOffer(r);
}

function drawCard(r) {
  let c = r.nextCard && r.deck.find(x => x.id === r.nextCard);
  if (!c) {
    const on = r.deck.filter(x => !x.off); const all = on.length ? on : r.deck;
    let pool = all.filter(x => !r.used.includes(x.id));
    const last = r.round >= r.settings.rounds;
    pool = last ? (pool.some(x => x.final) ? pool.filter(x => x.final) : pool) : pool.filter(x => !x.final);
    if (!pool.length) pool = all.filter(x => !x.final).length ? all.filter(x => !x.final) : all;
    c = rand(pool);
  }
  r.nextCard = null; r.used.push(c.id); r.card = c;
}
const scaledTarget = r => Math.max(20, Math.round(r.card.target * active(r).length / 7 / 5) * 5);

function startOffer(r, keep) {
  if (!keep || !r.card) drawCard(r);
  r.target = scaledTarget(r);
  active(r).forEach(p => Object.assign(p, { offer: 0, locked: false, lockedAt: 0, action: null, vote: null, reaction: null, spy: null }));
  if (r.card.allFw != null) active(r).forEach(p => { if (p.footwear !== 4) p.footwear = r.card.allFw; });
  r.reveal = null; r.events = []; r.seq = null; r.rescue = null;
  begin(r, 'offer');
  log(r, `Κάρτα «${r.card.t}», στόχος ${r.target}`);
}

const topBy = (ps, f) => { const s = [...ps].sort((a, b) => f(b) - f(a)); return s.length && f(s[0]) > 0 ? s[0] : null; };
// Ποινές πέφτουν μόνο σε συνδεδεμένες παίκτριες (αν υπάρχουν)
const eligible = r => { const on = active(r).filter(p => p.connected); return on.length ? on : active(r); };
function pickTargets(r, rule) {
  const ps = shuffle(eligible(r));
  const byOffer = [...ps].sort((a, b) => a.offer - b.offer);
  const byPen = [...ps].sort((a, b) => (b.penalties - a.penalties) || (b.level - a.level));
  let out = [];
  switch (rule) {
    case 'lowest2': out = byOffer.slice(0, 2); break;
    case 'mostPen': out = byPen.slice(0, 1); break;
    case 'cuffed': out = ps.filter(p => p.level === 1); break;
    case 'lastLocked': out = [...ps].sort((a, b) => b.lockedAt - a.lockedAt).slice(0, 1); break;
    case 'prevVoted': { const t = topBy(ps, p => r.lastVotes[p.pid] || 0); out = t ? [t] : []; break; }
    case 'suspect': { const t = topBy(ps, p => r.totalVotes[p.pid] || 0); out = t ? [t] : byPen.slice(0, 1); break; }
    case 'same': { const m = {}; ps.forEach(p => (m[p.offer] = m[p.offer] || []).push(p)); const g = Object.values(m).find(g => g.length >= 2); out = g ? g.slice(0, 2) : byOffer.slice(0, 2); break; }
    case 'zero': { const z = ps.filter(p => p.points <= 0); out = z.length ? [z[0]] : byPen.slice(0, 1); break; }
    case 'mostPoints': out = [...ps].sort((a, b) => b.points - a.points).slice(0, 1); break;
    case 'random': out = ps.slice(0, 1); break;
    default: out = byOffer.slice(0, 1);
  }
  return out.length ? out : byOffer.slice(0, 1);
}
function applyEffect(r, vs, e) {
  if (e.swap) { if (vs.length >= 2) { const [a, b] = vs; [a.footwear, b.footwear] = [b.footwear, a.footwear]; } if (vs[0]) raise(r, vs[0], 1, { cuffMode: 'Μπροστά' }); return; }
  vs.forEach(p => { raise(r, p, e.level || 1, { fw: e.fw, cuffMode: e.cuffMode, note: e.note }); if (e.blind) p.blind = true; });
}

function endOffer(r) {
  const ps = active(r); let sum = 0;
  // Αποσυνδεδεμένη χωρίς κλειδωμένη προσφορά → δίκαιη αυτόματη προσφορά (μέσος όρος των υπολοίπων)
  const given = ps.filter(p => p.connected && p.locked).map(p => p.offer);
  const fair = Math.round(given.length ? given.reduce((a, b) => a + b, 0) / given.length : r.target / (ps.length || 1));
  const auto = [];
  ps.forEach(p => { if (!p.connected && !p.locked) { p.offer = fair; auto.push(p); } });
  ps.forEach(p => {
    p.offer = clamp(p.offer, 0, Math.min(r.card.max, p.points));
    sum += p.offer; p.points -= p.offer; p.offeredTotal += p.offer;
    if (!p.locked) { p.locked = true; p.lockedAt = Date.now(); }
  });
  const success = sum >= r.target;
  let victims = [];
  if (!success) { victims = pickTargets(r, r.card.pick); applyEffect(r, victims, r.card.eff); }
  ps.forEach(p => notify(p, `${auto.includes(p) ? '📵 Ήσουν εκτός: αυτόματη προσφορά ' : 'Έδωσες '}${p.offer} · Υπόλοιπο ${p.points}` + (victims.includes(p) ? ` · ⚠️ ΠΟΙΝΗ: ${statusLabel(p)}` : '')));
  if (auto.length) log(r, `📵 Αυτόματη προσφορά ${fair} για: ${auto.map(p => p.name).join(', ')}`);
  if (r.card.rescue && victims.length && victims[0].level === 3) r.rescue = victims[0].pid;
  r.reveal = { type: 'offer', sum, target: r.target, success, victims: victims.map(v => v.pid), text: failText(r.card) };
  log(r, success ? `Επιτυχία ${sum}/${r.target}` : `Παραβίαση ${sum}/${r.target} → ${victims.map(v => v.name).join(', ')}`);
  r.phase = 'offer_r';
}

function startSabotage(r) { active(r).forEach(p => { p.action = null; p.spy = null; }); r.events = []; begin(r, 'sabotage'); }
function endSabotage(r) {
  const ev = [], ps = active(r);
  // 1) Προστασίες (Squad) ισχύουν πριν από τις χειροπέδες
  const shield = new Set(ps.filter(p => p.action && p.action.type === 'protect' && r.players[p.action.target]).map(p => p.action.target));
  shuffle(ps).forEach(p => {
    const a = p.action; if (!a) return;
    const t = r.players[a.target], u = r.players[a.target2];
    if (a.type === 'cuff' && t && t.inMatch) {
      if (shield.has(t.pid)) { ev.push(`🛡️ Μια χειροπέδα μπλοκαρίστηκε! Κάποια προστάτεψε τη ${t.name}.`); notify(t, '🛡️ Κάποια σε προστάτεψε από χειροπέδες!'); return; }
      raise(r, t, 1, { cuffMode: a.mode === 'Πίσω' ? 'Πίσω' : 'Μπροστά' });
      ev.push(`🔗 Ενεργοποιήθηκε Χειροπέδα (${t.cuffMode}) → ${t.name}`); notify(t, '🔗 Κάποια σου πέρασε χειροπέδες!');
    }
    if (a.type === 'swap' && t && u && t !== u) {
      if (a.mode === 'laces') { t.note = u.note = 'ανάποδα υποδήματα / δεμένα κορδόνια'; ev.push(`👟 Ανάποδα υποδήματα / δεμένα κορδόνια → ${t.name} & ${u.name}`); }
      else { [t.footwear, u.footwear] = [u.footwear, t.footwear]; ev.push(`👡 Ανταλλαγή Υποδημάτων → ${t.name} ⇄ ${u.name}`); }
    }
  });
  // 2) Σκανάρισμα: υπολογίζεται στο τέλος, αφού έχουν κινηθεί όλες
  const avg = ps.reduce((s, x) => s + x.offer, 0) / (ps.length || 1);
  ps.forEach(p => {
    const a = p.action; if (!a || a.type !== 'spy') return;
    const t = r.players[a.target]; if (!t) return;
    const moved = t.action && ['cuff', 'protect', 'swap'].includes(t.action.type);
    p.spy = `🔍 ${t.name}: ${t.offer < avg ? 'έδωσε ΧΑΜΗΛΗ προσφορά' : 'έδωσε κανονική/υψηλή προσφορά'} · ${moved ? '🎯 έκανε κίνηση σε άλλη παίκτρια' : '😶 δεν άγγιξε καμία'}`;
    notify(p, p.spy);
  });
  if (!ev.length) ev.push('Ήσυχος γύρος… καμία δημόσια ενέργεια.');
  r.events = ev; log(r, `Σαμποτάζ: ${ev.join(' | ')}`); r.phase = 'sabotage_r';
}

function startReaction(r) { r.seq = Array.from({ length: 4 }, () => rand(COLORS)); r.reactStart = Date.now(); active(r).forEach(p => { p.reaction = null; }); begin(r, 'reaction'); r.reactStart = Date.now(); }
function endReaction(r) {
  const ps = active(r);
  const ok = ps.filter(p => p.reaction && p.reaction.ok).sort((a, b) => a.reaction.ms - b.reaction.ms);
  const winners = ok.slice(0, 2);
  winners.forEach(p => { p.keys++; p.keysEarned++; notify(p, '🗝️ Κέρδισες Κλειδί Απελευθέρωσης!'); });
  if (r.card.bonusKey && winners[0]) { winners[0].keys++; winners[0].keysEarned++; }
  const extra = [];
  if (r.card.wrongCuffs) ps.filter(p => p.reaction && !p.reaction.ok).forEach(p => { raise(r, p, 1); extra.push(`${p.name}: λάθος κωδικός → χειροπέδες`); });
  if (r.rescue) {
    const v = r.players[r.rescue]; const others = ps.filter(p => p !== v);
    if (v && v.level === 3 && others.length && ok.filter(p => p !== v).length >= Math.ceil(others.length / 2)) {
      setLevel(r, v, v.prevLevel || 0); extra.push(`🛟 Η παρέα έσωσε τη ${v.name}! Λύθηκε από το Hogtie.`); notify(v, '🛟 Σε έσωσαν!');
    }
    r.rescue = null;
  }
  r.reveal = { type: 'reaction', winners: winners.map(p => ({ pid: p.pid, name: p.name, ms: p.reaction.ms })), extra };
  log(r, `Αντίδραση → Κλειδιά: ${winners.map(w => w.name).join(', ') || 'καμία'}`);
  r.phase = 'reaction_r';
}

function startVote(r) { active(r).forEach(p => { p.vote = null; }); begin(r, 'vote'); }
function endVote(r) {
  const ps = active(r); const tally = {};
  ps.forEach(p => { if (p.vote && r.players[p.vote]) tally[p.vote] = (tally[p.vote] || 0) + 1; });
  r.lastVotes = tally;
  Object.entries(tally).forEach(([k, v]) => { r.totalVotes[k] = (r.totalVotes[k] || 0) + v; });
  const max = Math.max(0, ...Object.values(tally));
  let victim = null;
  let keyed = [];
  if (max > 0) {
    victim = r.players[rand(Object.keys(tally).filter(k => tally[k] === max))];
    raise(r, victim, Math.min(maxLevel(r), victim.level + 1));
    const tail = victim.level === 3 ? ' για 1 γύρο. Χρειάζεται Κλειδί ή λύση!' : '';
    if (victim.role === 'bad') {
      victim.revealed = true;
      keyed = ps.filter(p => p.vote === victim.pid && p.role === 'squad');
      keyed.forEach(p => { p.keys++; p.keysEarned++; notify(p, '🗝️ Σωστή ψήφος! Κέρδισες Κλειδί Απελευθέρωσης.'); });
      notify(victim, `😈 ΣΕ ΑΝΑΚΑΛΥΨΑΝ! ${statusLabel(victim)}${tail} Από τώρα έχεις μόνο Σκανάρισμα.`);
    } else notify(victim, `🚨 ΣΥΝΑΓΕΡΜΟΣ: ${statusLabel(victim)}${tail}`);
  }
  const bads = ps.filter(p => p.role === 'bad');
  const allFound = bads.length > 0 && bads.every(p => p.revealed);
  r.reveal = { type: 'vote', victim: victim && victim.pid, role: victim && victim.role, keyed: keyed.map(p => p.name), allFound,
    tally: ps.map(p => ({ pid: p.pid, name: p.name, votes: tally[p.pid] || 0 })).sort((a, b) => b.votes - a.votes) };
  log(r, victim ? `Ψηφοφορία → ${victim.name} (${victim.role === 'bad' ? 'BAD GIRL αποκαλύφθηκε' : 'Squad'}): ${statusLabel(victim)}` : 'Ψηφοφορία: καμία ψήφος');
  r.phase = 'vote_r';
}

function awards(r) {
  const ps = active(r); if (!ps.length) return [];
  // Βραβείο μόνο αν κάποια έχει πραγματικά κάτι να δείξει (όχι «Βασίλισσα των Κλειδιών» με 0 κλειδιά)
  const top = f => { const p = [...ps].sort((a, b) => f(b) - f(a))[0]; return f(p) > 0 ? p : null; };
  return [['⛓️ Πιο Δεμένη της Βραδιάς', top(p => p.penalties)], ['🗝️ Βασίλισσα των Κλειδιών', top(p => p.keysEarned)],
    ['💸 Πιο Γενναιόδωρη', top(p => p.offeredTotal)], ['🕵️ Η Πιο Ύποπτη', top(p => r.totalVotes[p.pid] || 0)]]
    .filter(([, p]) => p).map(([title, p]) => ({ title, name: p.name, pid: p.pid, avatar: p.avatar }));
}
function endGame(r, team, reason) {
  const ps = active(r);
  if (!team) {
    // Μετράνε ΜΟΝΟ οι παίκτριες του Squad: οι δεμένες Bad Girls δεν βοηθούν τη δική τους ομάδα
    const sq = ps.filter(p => p.role === 'squad');
    const tied = sq.filter(p => p.level >= 1).length;
    team = tied >= sq.length / 2 ? 'bad' : 'squad';
    reason = team === 'bad' ? `Οι Bad Girls κλείδωσαν ${tied}/${sq.length} του Squad!` : `Το Squad κράτησε ελεύθερες ${sq.length - tied}/${sq.length}!`;
  }
  // Τελικός πίνακας: πρώτα η νικήτρια ομάδα, μετά πόντοι, κλειδιά, λιγότερες ποινές
  const won = p => (p.role === 'bad') === (team === 'bad');
  ps.forEach(p => { if (won(p)) p.wins = (p.wins || 0) + 1; });
  const table = [...ps].sort((a, b) => won(b) - won(a) || b.points - a.points || b.keysEarned - a.keysEarned || a.penalties - b.penalties)
    .map(p => ({ pid: p.pid, name: p.name, avatar: p.avatar, role: p.role, won: won(p), points: p.points, keys: p.keysEarned,
      penalties: p.penalties, offered: p.offeredTotal, level: p.level, wins: p.wins || 0 }));
  r.series = r.series || { squad: 0, bad: 0, games: 0 };
  r.series[team]++; r.series.games++;
  r.winner = { team, reason, awards: awards(r), table, roles: ps.map(p => ({ name: p.name, role: p.role, penalties: p.penalties })) };
  r.phase = 'end'; r.endsAt = 0; log(r, `ΤΕΛΟΣ: ${reason}`);
}
function checkLockdown(r) {
  const sq = active(r).filter(p => p.role === 'squad');
  // Όποια έχει όριο «μόνο χειροπέδες» μετράει ως πλήρως δεμένη όταν φτάσει στο όριό της
  if (sq.length && sq.every(p => p.level >= Math.min(2, limitOf(p)))) { endGame(r, 'bad', 'Απόλυτο Lockdown! Όλο το Squad είναι δεμένο.'); return true; }
  return false;
}
function endPhase(r) {
  const f = { offer: endOffer, sabotage: endSabotage, reaction: endReaction, vote: endVote }[r.phase];
  if (!f) return;
  r.paused = false; r.pausedLeft = null; r.endsAt = 0;
  f(r); checkLockdown(r);
}
const INCOME = 20, MAX_POINTS = 200;
function payIncome(r) {
  const inc = r.settings.income ?? INCOME; if (!inc) return;
  active(r).forEach(p => { p.points = Math.min(MAX_POINTS, p.points + inc); });
  flash(r, `💰 Νέος γύρος: όλες πήρατε +${inc} πόντους!`);
  log(r, `💰 +${inc} πόντοι σε όλες`);
}
function advance(r) {
  if (r.phase === 'offer_r') startSabotage(r);
  else if (r.phase === 'sabotage_r') startReaction(r);
  else if (r.phase === 'reaction_r') startVote(r);
  else if (r.phase === 'vote_r') {
    if (r.reveal && r.reveal.allFound) endGame(r, 'squad', 'Το Squad βρήκε όλες τις Bad Girls! 🕵️');
    else if (r.round >= r.settings.rounds) endGame(r); else { r.round++; payIncome(r); startOffer(r); } }
}
function maybeAutoEnd(r) {
  const f = DONE[r.phase]; const ps = active(r).filter(p => p.connected);
  if (f && ps.length && !r.paused && ps.every(f)) r.endsAt = Math.min(r.endsAt, Date.now() + 1500);
}
function reactionRule(r) {
  if (r.card && r.card.rule) return r.card.rule;
  const ps = active(r), parts = [];
  if (ps.some(p => [1, 2, 3].includes(p.footwear))) parts.push('Όσες φορούν γόβες ή σαγιονάρες παίζουν ΟΡΘΙΕΣ.');
  if (ps.some(p => p.level >= 1)) parts.push('Όσες έχουν χειροπέδες: κινητό στα δεμένα χέρια, χωρίς τραπέζι.');
  if (ps.some(p => p.blind)) parts.push('Όσες φορούν μάσκα παίζουν με τις οδηγίες της διπλανής τους.');
  return parts.join(' ') || 'Όλες όρθιες! Οι 2 πιο γρήγορες κερδίζουν Κλειδί.';
}
function seatedLine(r) {
  const s = active(r).filter(p => !p.virtual && mustSit(p)).map(p => p.name);
  return s.length ? `🪑 ΑΣΦΑΛΕΙΑ: ${s.join(', ')} μένουν ΚΑΘΙΣΤΕΣ (δεμένες = ποτέ όρθιες, ποτέ περπάτημα).` : '';
}
function fullRule(r) { return [seatedLine(r), reactionRule(r)].filter(Boolean).join(' ');
}

// ---------- VIEWS ----------
function common(r) {
  const f = DONE[r.phase]; const ps = active(r);
  return {
    code: r.code, joinUrl: r.joinUrl, phase: r.phase, round: r.round, now: Date.now(), endsAt: r.endsAt,
    paused: r.paused, pausedLeft: r.pausedLeft, alert: r.alert, showRules: r.showRules, flash: r.flash, settings: r.settings, LEVELS, FOOTWEAR, CUFF_MODES,
    card: cardPublic(r, r.card), showAlbum: r.showAlbum && r.album.length > 0,
    done: f ? ps.filter(f).length : 0, total: ps.length, reveal: r.reveal, events: r.events,
    rule: r.phase === 'reaction' ? fullRule(r) : null,
    seated: ['lobby', 'end'].includes(r.phase) ? '' : seatedLine(r),
    rescue: r.rescue && r.players[r.rescue] ? r.players[r.rescue].name : null,
    winner: r.phase === 'end' ? r.winner : null, series: r.series,
    players: list(r).map(p => ({ pid: p.pid, name: p.name, avatar: p.avatar, connected: p.connected, inMatch: p.inMatch,
      level: p.level, cuffMode: p.cuffMode, footwear: p.footwear, blind: p.blind, keys: p.keys, virtual: p.virtual, note: p.note, revealed: p.revealed,
      limit: limitOf(p), noBack: !!p.noBack, hogUntil: hogUntil(r, p), checkPending: !!p.checkPending })),
  };
}
function meView(r, p) {
  return { partners: partners(r, p), revealed: p.revealed, moves: movesFor(p),
    limit: limitOf(p), noBack: !!p.noBack, hogUntil: hogUntil(r, p), checkPending: !!p.checkPending, mustSit: !p.virtual && mustSit(p), pid: p.pid, name: p.name, avatar: p.avatar, virtual: p.virtual, inMatch: p.inMatch, role: p.role, points: p.points,
    level: p.level, cuffMode: p.cuffMode, footwear: p.footwear, blind: p.blind, keys: p.keys, note: p.note, penalties: p.penalties,
    ability: p.ability, abilityInfo: p.ability ? ABILITIES[p.ability] : null, abilityUsed: p.abilityUsed, offer: p.offer,
    locked: p.locked, action: !!p.action, reaction: p.reaction, vote: p.vote, spy: p.spy, msg: p.msg };
}
function photos(r) { const m = {}; list(r).forEach(p => { if (p.photo) m[p.pid] = p.photo; }); return m; }
function sync(r) {
  r.touched = Date.now();
  const c = common(r);
  io.to(r.code + ':tv').emit('tv', { ...c, qr: r.qr, seq: r.phase === 'reaction' ? r.seq : null });
  io.to(r.code + ':host').emit('host', { ...c, qr: r.qr, seq: r.phase === 'reaction' ? r.seq : null, log: r.log, nextCard: r.nextCard,
    deck: r.deck.map(c => ({ ...c, img: !!c.img, fail: failText(c) })), album: r.album.map(a => ({ id: a.id, by: a.by, at: a.at })), PICKS: Object.fromEntries(Object.entries(PICKS).map(([k, v]) => [k, v[0]])),
    priv: list(r).map(p => ({ pid: p.pid, name: p.name, role: p.role, ability: p.ability ? ABILITIES[p.ability].name : null,
      abilityUsed: p.abilityUsed, points: p.points, offer: p.offer, locked: p.locked, jammed: p.jammed,
      action: p.action && p.action.type, vote: p.vote && r.players[p.vote] ? r.players[p.vote].name : null })) });
  list(r).forEach(p => { if (p.sid && p.connected) io.to(p.sid).emit('me', { ...c, me: meView(r, p) }); });
}

// ---------- ACTIONS ----------
function hostAction(r, m) {
  switch (m.t) {
    case 'next':
      if (r.phase === 'lobby' || r.phase === 'end') { const e = startMatch(r); if (e) flash(r, e); }
      else if (INPUT.includes(r.phase)) endPhase(r); else advance(r);
      break;
    case 'newMatch': { const e = startMatch(r); if (e) flash(r, e); break; }
    case 'pause': if (r.paused) { resume(r); r.alert = null; } else pause(r); break;
    case 'time': if (INPUT.includes(r.phase)) { const d = clamp(m.s, -30, 60) * 1000; if (r.paused) r.pausedLeft = Math.max(1000, r.pausedLeft + d); else r.endsAt = Math.max(Date.now() + 1000, r.endsAt + d); } break;
    case 'endNow': if (INPUT.includes(r.phase)) endPhase(r); break;
    case 'repeat': { const f = { offer: () => startOffer(r, true), sabotage: () => startSabotage(r), reaction: () => startReaction(r), vote: () => startVote(r) }[r.phase]; if (f) { r.step--; f(); } break; }
    case 'card': r.nextCard = r.deck.some(c => c.id === m.id) ? m.id : null; break;
    case 'deckSave': {
      const c = sanitizeCard(m.card || {}); const i = r.deck.findIndex(x => x.id === c.id);
      if (m.card && m.card.img === true && i >= 0 && r.deck[i].img) c.img = r.deck[i].img;   // κράτα την υπάρχουσα εικόνα
      if (i >= 0) r.deck[i] = c; else if (r.deck.length < 80) r.deck.push(c);
      io.to(r.code).emit('cardImgs', cardImgs(r)); break;
    }
    case 'deckToggle': { const c = r.deck.find(x => x.id === m.id); if (c) c.off = !c.off; break; }
    case 'deckDelete': if (r.deck.length > 1) r.deck = r.deck.filter(x => x.id !== m.id); break;
    case 'deckReset': r.deck = defaultDeck(); io.to(r.code).emit('cardImgs', cardImgs(r)); break;
    case 'deckImport': if (Array.isArray(m.deck) && m.deck.length) { r.deck = m.deck.slice(0, 80).map(sanitizeCard); io.to(r.code).emit('cardImgs', cardImgs(r)); } break;
    case 'shot': addShot(r, 'Host', m.img); break;
    case 'albumDel': r.album = r.album.filter(a => a.id !== m.id); io.to(r.code + ':tv').to(r.code + ':host').emit('album', r.album); break;
    case 'albumShow': r.showAlbum = !r.showAlbum && r.album.length > 0; break;
    case 'player': {
      const p = r.players[m.pid]; if (!p) return;
      if (m.kick) { delete r.players[p.pid]; r.order = r.order.filter(x => x !== p.pid); if (p.sid) io.to(p.sid).emit('gone'); log(r, `${p.name} αφαιρέθηκε`); return; }
      if (m.level !== undefined) { setLevel(r, p, clamp(m.level, 0, 3)); log(r, `Host: ${p.name} → ${statusLabel(p)}`); }
      if (CUFF_MODES.includes(m.cuffMode)) p.cuffMode = safeCuff(p, m.cuffMode);
      if (m.fw !== undefined) p.footwear = clamp(m.fw, 0, FOOTWEAR.length - 1);
      if (m.blind !== undefined) p.blind = !!m.blind;
      if (m.keys) p.keys = Math.max(0, p.keys + clamp(m.keys, -1, 1));
      if (m.points) p.points = clamp(p.points + Number(m.points), 0, 200);
      break;
    }
    case 'rules': r.showRules = !r.showRules; break;
    case 'releaseAll': list(r).forEach(p => setLevel(r, p, 0)); flash(r, '🔓 SAFETY RELEASE: λύστε όλα τα δεσίματα!'); log(r, 'Safety Release All'); break;
    case 'settings':
      if (m.hogtie !== undefined) { r.settings.hogtie = !!m.hogtie; if (!r.settings.hogtie) list(r).forEach(p => { if (p.level === 3) setLevel(r, p, 2); }); }
      if (['auto', '1', '2'].includes(m.bad)) r.settings.bad = m.bad;
      if ([3, 5, 10].includes(Number(m.hogMax))) r.settings.hogMax = Number(m.hogMax);
      if ([3, 5, 7].includes(Number(m.rounds))) r.settings.rounds = Math.max(Number(m.rounds), INPUT.includes(r.phase) || r.phase.endsWith('_r') ? r.round : 0);
      if ([50, 100, 150, 200].includes(Number(m.startPoints))) r.settings.startPoints = Number(m.startPoints);
      if ([0, 10, 20, 30].includes(Number(m.income))) r.settings.income = Number(m.income);
      if (m.dur && INPUT.includes(m.dur.phase) && [10, 15, 20, 30, 45, 60, 90].includes(Number(m.dur.s))) r.settings.dur[m.dur.phase] = Number(m.dur.s);
      break;
  }
}

function playerAction(r, p, m) {
  const live = p.inMatch && !['lobby', 'end'].includes(r.phase);
  switch (m.t) {
    case 'offer':
      if (r.phase !== 'offer' || !p.inMatch) return;
      if (m.unlock) { p.locked = false; break; }
      if (p.locked) return 'quiet';
      p.offer = clamp(Math.round(m.v), 0, Math.min(r.card.max, p.points));
      if (m.lock) { p.locked = true; p.lockedAt = Date.now(); break; }
      return 'quiet';
    case 'action': {
      if (r.phase !== 'sabotage' || !p.inMatch || p.action) return;
      if (!movesFor(p).includes(m.type)) return notify(p, 'Αυτή η κίνηση δεν είναι διαθέσιμη για σένα.');
      const t = r.players[m.target], u = r.players[m.target2];
      if (['cuff', 'spy', 'protect'].includes(m.type) && !(t && t.inMatch && t !== p)) return notify(p, 'Διάλεξε στόχο (όχι τον εαυτό σου).');
      if (m.type === 'swap' && !(t && u && t !== u && t.inMatch && u.inMatch)) return notify(p, 'Διάλεξε 2 διαφορετικές παίκτριες.');
      p.action = { type: m.type, target: m.target, target2: m.target2, mode: String(m.mode || '') };
      break;
    }
    case 'reaction': {
      if (r.phase !== 'reaction' || !p.inMatch || p.reaction) return;
      const ok = Array.isArray(m.seq) && m.seq.length === 4 && m.seq.every((c, i) => c === r.seq[i]);
      p.reaction = { ok, ms: Date.now() - r.reactStart };
      break;
    }
    case 'vote': {
      if (r.phase !== 'vote' || !p.inMatch) return;
      const t = r.players[m.target]; if (!t || !t.inMatch || t === p || t.revealed) return;
      p.vote = t.pid; break;
    }
    case 'key': {
      if (!live || p.keys < 1) return;
      const t = r.players[m.target]; if (!t || !t.inMatch || t.level === 0) return;
      p.keys--;
      if (p.jammed) { p.jammed = false; notify(p, '🔒 KEY JAM! Μια Bad Girl μπλόκαρε το Κλειδί σου.'); flash(r, '🔒 Ένα Κλειδί Απελευθέρωσης μπλοκαρίστηκε!'); log(r, `Key Jam: ${p.name}`); break; }
      setLevel(r, t, t.level - 1);
      flash(r, `🗝️ Κλειδί: η ${t.name} τώρα: ${statusLabel(t)}`); log(r, `Κλειδί: ${p.name} → ${t.name}`);
      if (t !== p) notify(t, `🗝️ Η ${p.name} σε έλυσε! Τώρα: ${statusLabel(t)}`);
      break;
    }
    case 'ability': {
      if (!live || p.abilityUsed || !p.ability) return;
      const t = r.players[m.target]; if (!t || !t.inMatch) return;
      if (p.ability === 'masterKey') { if (t.level === 0) return; setLevel(r, t, 0); flash(r, `✨ Μυστικό Κλειδί! Η ${t.name} απελευθερώθηκε.`); }
      if (p.ability === 'shoeSwitch') {
        if (t === p) return;
        if (p.level > 0) { setLevel(r, p, p.level - 1); raise(r, t, Math.min(maxLevel(r), t.level + 1)); }
        [p.footwear, t.footwear] = [t.footwear, p.footwear];
        flash(r, `🔄 Αλλαγή Στόχου! Μια ποινή μεταφέρθηκε στη ${t.name}.`);
      }
      if (p.ability === 'ambush') { if (t === p || t.level < 1) return notify(p, 'Ο στόχος πρέπει να έχει ήδη χειροπέδες.');
        if (t.level >= Math.min(maxLevel(r), limitOf(t))) return notify(p, 'Η παίκτρια είναι ήδη στο όριό της. Διάλεξε άλλη.'); raise(r, t, maxLevel(r)); notify(t, `🪢 ΑΙΦΝΙΔΙΟ ΔΕΣΙΜΟ: ${statusLabel(t)}!`); flash(r, `🪢 ΑΙΦΝΙΔΙΟ ΔΕΣΙΜΟ στη ${t.name}: ${statusLabel(t)}!`); }
      if (p.ability === 'keyJam') { if (t === p) return; t.jammed = true; notify(p, `🔒 Το επόμενο Κλειδί της ${t.name} θα μπλοκαριστεί.`); }
      p.abilityUsed = true; log(r, `Ικανότητα ${ABILITIES[p.ability].name}: ${p.name} → ${t.name}`);
      break;
    }
    case 'stop': pause(r); r.alert = { name: p.name, at: Date.now(), reason: 'πάτησε STOP' }; log(r, `🛑 STOP από ${p.name}`); break;
    case 'imok':
      if (!p.checkPending) return 'quiet';
      p.checkPending = 0; p.checkAlerted = false; p.checkAt = Date.now() + CHECK_EVERY;
      if (r.alert && r.alert.name === p.name && r.alert.check) { r.alert = null; resume(r); }
      log(r, `👍 ${p.name}: είμαι ΟΚ`); break;
    case 'limits': {
      const inGame = p.inMatch && !['lobby', 'end'].includes(r.phase);
      let lim = clamp(Math.round(m.limit), 1, 3);
      if (inGame && lim > limitOf(p)) lim = limitOf(p);   // μέσα στο παιχνίδι τα όρια μόνο χαμηλώνουν
      p.limit = lim;
      p.noBack = inGame ? (p.noBack || !!m.noBack) : !!m.noBack;
      if (p.level > lim) { setLevel(r, p, lim); flash(r, `🚧 Η ${p.name} χαμήλωσε τα όριά της: λύστε τη σε «${statusLabel(p)}».`); }
      if (p.noBack && p.level === 1 && p.cuffMode === 'Πίσω') { p.cuffMode = 'Μπροστά'; flash(r, `🚧 ${p.name}: περάστε τις χειροπέδες ΜΠΡΟΣΤΑ.`); }
      notify(p, '✅ Τα όριά σου αποθηκεύτηκαν.'); log(r, `Όρια ${p.name}: μέχρι ${LEVELS[lim]}${p.noBack ? ', όχι πίσω' : ''}`);
      break;
    }
    case 'again': flash(r, `🔁 Η ${p.name} θέλει νέα παρτίδα!`); break;
    case 'photo': { const ph = validPhoto(m.img); if (!ph) return; p.photo = ph; io.to(r.code).emit('photos', photos(r)); notify(p, '📸 Η selfie σου άλλαξε!'); break; }
    case 'shot': if (addShot(r, p.name, m.img)) notify(p, '📸 Η φωτογραφία μπήκε στο άλμπουμ της βραδιάς!'); break;
  }
}

// Άλμπουμ βραδιάς: μένει ΜΟΝΟ στη μνήμη (δεν γράφεται στον δίσκο)
function addShot(r, by, img) {
  const data = validCardImg(img); if (!data) return false;
  const a = { id: crypto.randomBytes(5).toString('hex'), by, at: Date.now(), img: data };
  r.album.push(a); if (r.album.length > 80) r.album.shift();
  io.to(r.code + ':tv').to(r.code + ':host').emit('album', r.album);
  log(r, `📸 Νέα φωτογραφία από ${by}`); return true;
}

// Τρέχει σε πραγματικό χρόνο, ακόμα και με το παιχνίδι σε παύση
function safetyTick(r, now) {
  let changed = false;
  list(r).forEach(p => {
    if (p.level !== 3 || p.virtual || !p.hogSince) return;
    if (now >= hogUntil(r, p)) {
      setLevel(r, p, 2);
      notify(p, '⏱️ Έληξε ο μέγιστος χρόνος Hogtie. Σε λύνουν τώρα.');
      flash(r, `⏱️ ΟΡΙΟ ΧΡΟΝΟΥ: λύστε ΤΩΡΑ το Hogtie της ${p.name}!`);
      log(r, `⏱️ Αυτόματη λήξη Hogtie (${r.settings.hogMax}'): ${p.name}`); changed = true; return;
    }
    if (!p.checkPending && now >= p.checkAt) { p.checkPending = now; notify(p, '🙋 Έλεγχος ασφαλείας: είσαι ΟΚ;'); changed = true; }
    else if (p.checkPending && !p.checkAlerted && now - p.checkPending > CHECK_GRACE) {
      p.checkAlerted = true; pause(r);
      r.alert = { name: p.name, at: now, reason: 'δεν απάντησε στον έλεγχο ασφαλείας', check: true };
      log(r, `⚠️ ${p.name}: χωρίς απάντηση στο «Είσαι ΟΚ;»`); changed = true;
    }
  });
  return changed;
}

// ---------- SOCKETS ----------
function attachHost(socket, r) { socket.data = { room: r.code, kind: 'host' }; socket.join(r.code); socket.join(r.code + ':host'); socket.emit('photos', photos(r)); socket.emit('cardImgs', cardImgs(r)); socket.emit('album', r.album); }

io.on('connection', socket => {
  const cur = () => rooms[socket.data.room];

  socket.on('host:create', async (m = {}, cb = () => {}) => {
    const key = typeof m.hostKey === 'string' && m.hostKey.length > 10 ? m.hostKey : crypto.randomUUID();
    const r = await createRoom(m.origin, key, m.deck);
    attachHost(socket, r); cb({ ok: true, code: r.code, hostKey: key }); sync(r);
  });
  socket.on('host:resume', (m = {}, cb = () => {}) => {
    const r = rooms[m.code]; if (!r || r.hostKey !== m.hostKey) return cb({ ok: false });
    attachHost(socket, r); cb({ ok: true }); sync(r);
  });
  socket.on('host', (m = {}) => { const r = cur(); if (!r || socket.data.kind !== 'host') return; hostAction(r, m); sync(r); });
  socket.on('host:reset', async () => {
    const r = cur(); if (!r || socket.data.kind !== 'host') return;
    const nr = await createRoom(r.origin, r.hostKey, r.deck);
    io.to(r.code + ':tv').emit('moved', nr.code);
    list(r).forEach(p => { if (p.sid) io.to(p.sid).emit('gone'); });
    io.in(r.code).socketsLeave([r.code, r.code + ':tv', r.code + ':host']);
    delete rooms[r.code];
    attachHost(socket, nr); socket.emit('hostRoom', nr.code); sync(nr);
  });

  socket.on('tv:join', (m = {}, cb = () => {}) => {
    const r = rooms[String(m.code || '').toUpperCase()]; if (!r) return cb({ ok: false });
    socket.data = { room: r.code, kind: 'tv' }; socket.join(r.code); socket.join(r.code + ':tv');
    cb({ ok: true }); socket.emit('photos', photos(r)); socket.emit('cardImgs', cardImgs(r)); socket.emit('album', r.album); sync(r);
  });

  socket.on('player:join', (m = {}, cb = () => {}) => {
    const r = rooms[String(m.code || '').toUpperCase()];
    if (!r) return cb({ ok: false, error: 'Δεν βρέθηκε το δωμάτιο. Έλεγξε τον κωδικό.' });
    let p = m.pid && r.players[m.pid];
    if (!p) {
      const name = String(m.name || '').trim().slice(0, 16);
      if (!name || !m.adult) return cb({ ok: false, error: 'Γράψε ψευδώνυμο και επιβεβαίωσε ότι είσαι 18+.' });
      if (list(r).length >= 12) return cb({ ok: false, error: 'Το δωμάτιο είναι γεμάτο (12).' });
      p = { pid: crypto.randomUUID(), name, avatar: String(m.avatar || '💃').slice(0, 4), photo: validPhoto(m.photo),
        virtual: !!m.virtual, limit: m.limit == null ? 2 : clamp(Math.round(m.limit), 1, 3), noBack: !!m.noBack, inMatch: false, connected: true, sid: null, ...freshStats() };
      r.players[p.pid] = p; r.order.push(p.pid); log(r, `${name} μπήκε στο δίκτυο`);
    }
    p.sid = socket.id; p.connected = true;
    socket.data = { room: r.code, kind: 'player', pid: p.pid }; socket.join(r.code);
    cb({ ok: true, pid: p.pid });
    io.to(r.code).emit('photos', photos(r)); socket.emit('cardImgs', cardImgs(r)); sync(r);
  });

  socket.on('player', (m = {}) => {
    const r = cur(); if (!r || socket.data.kind !== 'player') return;
    const p = r.players[socket.data.pid]; if (!p) return;
    const quiet = playerAction(r, p, m) === 'quiet';
    if (INPUT.includes(r.phase)) maybeAutoEnd(r);
    if (!quiet) sync(r);
  });

  socket.on('disconnect', () => {
    const r = cur(); if (!r || socket.data.kind !== 'player') return;
    const p = r.players[socket.data.pid];
    if (p && p.sid === socket.id) { p.connected = false; sync(r); }
  });
});

// ---------- ΑΠΟΘΗΚΕΥΣΗ (επιβίωση σε restart / redeploy) ----------
// Σε Railway: πρόσθεσε Volume → γεμίζει αυτόματα το RAILWAY_VOLUME_MOUNT_PATH.
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, '.data');
const DATA_FILE = path.join(DATA_DIR, 'rooms.json');
let lastSaved = '';
function saveRooms() {
  try {
    const json = JSON.stringify(rooms, (k, v) => (k === 'album' ? undefined : v));
    if (json === lastSaved) return;
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE + '.tmp', json); fs.renameSync(DATA_FILE + '.tmp', DATA_FILE);
    lastSaved = json;
  } catch (e) { console.error('Αποτυχία αποθήκευσης:', e.message); }
}
function loadRooms() {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); const now = Date.now(); let n = 0;
    for (const r of Object.values(data)) {
      if (!r || !r.code || now - r.touched > 12 * 3600 * 1000) continue;
      Object.values(r.players).forEach(p => { p.connected = false; p.sid = null; });
      // Στη μέση φάσης: παγώνουμε τον χρόνο ώσπου ο Host να πατήσει «Συνέχεια»
      if (INPUT.includes(r.phase) && !r.paused) pause(r);
      r.series = r.series || { squad: 0, bad: 0, games: 0 };
      r.album = []; r.showAlbum = false;
      if (!Array.isArray(r.deck) || !r.deck.length) r.deck = defaultDeck();
      r.settings = { rounds: 5, startPoints: 100, income: INCOME, ...r.settings, dur: { ...DUR, ...(r.settings && r.settings.dur) } };
      if (r.card && !r.card.id) r.card = r.deck[0];
      if (typeof r.nextCard === 'number') r.nextCard = null;
      flash(r, '🔌 Ο server ξεκίνησε ξανά. Το παιχνίδι συνεχίζει από εκεί που ήταν.');
      rooms[r.code] = r; n++;
    }
    console.log(`Φορτώθηκαν ${n} δωμάτια από ${DATA_FILE}`);
  } catch (e) { console.error('Αποτυχία φόρτωσης:', e.message); }
}
loadRooms();
setInterval(saveRooms, 5000);
['SIGTERM', 'SIGINT'].forEach(sig => process.on(sig, () => { saveRooms(); process.exit(0); }));

setInterval(() => {
  const now = Date.now();
  for (const r of Object.values(rooms)) {
    if (INPUT.includes(r.phase) && !r.paused && r.endsAt && now >= r.endsAt) { endPhase(r); sync(r); }
    if (safetyTick(r, now)) sync(r);
    if (now - r.touched > 12 * 3600 * 1000) delete rooms[r.code];
  }
}, 250);

server.listen(PORT, () => console.log(`Lockdown & Heels running on :${PORT}`));