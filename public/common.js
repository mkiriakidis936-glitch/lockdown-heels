const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let clockOffset = 0;
const PHOTOS = {};
const INPUT_PHASES = ['offer', 'sabotage', 'reaction', 'vote'];
const LV_ICON = ['🕊️', '🔗', '🪢', '⛓️'];
const FW_ICON = ['👟', '👠', '🩴', '🦶🩴', '🦶'];
const COLOR_HEX = { red: '#ff3b6b', blue: '#3b8bff', green: '#2fd38a', yellow: '#ffd23b' };
const PHASE_NAME = { lobby: 'Είσοδος & Dress Code', offer: 'Κοινή Δοκιμασία & Προσφορά', offer_r: 'Αποτέλεσμα Προσφοράς',
  sabotage: 'Κρυφό Σαμποτάζ', sabotage_r: 'Δημόσια Εφέ', reaction: 'Αντίδραση & Ισορροπία', reaction_r: 'Κλειδιά Απελευθέρωσης',
  vote: 'Συναγερμός Hogtie', vote_r: 'Τέλος Γύρου', end: 'Τελική Οθόνη' };

function syncClock(st) { clockOffset = st.now - Date.now(); }
function secsLeft(st) {
  if (!st || !st.endsAt) return 0;
  if (st.paused) return Math.ceil((st.pausedLeft || 0) / 1000);
  return Math.max(0, Math.ceil((st.endsAt - (Date.now() + clockOffset)) / 1000));
}
function mmss(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function tickTimer(st) {
  document.querySelectorAll('[data-until]').forEach(el => { el.textContent = mmss(+el.dataset.until - (Date.now() + clockOffset)); });
  const t = $('#timer'); if (!t || !st) return;
  if (!INPUT_PHASES.includes(st.phase)) { t.textContent = ''; return; }
  const s = secsLeft(st); t.textContent = (st.paused ? '⏸ ' : '') + s; t.classList.toggle('hot', s <= 5 && !st.paused);
}
function avatarHTML(p, size = 48) {
  const ph = p && PHOTOS[p.pid];
  const st = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.55)}px`;
  return ph ? `<img class="av" style="${st}" src="${ph}" alt="">` : `<div class="av" style="${st}">${esc((p && p.avatar) || '💃')}</div>`;
}
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const freshEvt = (ev, last) => ev && ev.at !== last && (Date.now() + clockOffset - ev.at) < 6000;
let flashT;
function showFlash(text) {
  const f = $('#flash'); if (!f) return;
  f.textContent = text; f.classList.remove('hidden');
  clearTimeout(flashT); flashT = setTimeout(() => f.classList.add('hidden'), 3800);
}
// ---------- ΠΩΣ ΠΑΙΖΕΤΑΙ ----------
function rulesHTML() {
  return `<div class="rules">
  <section><h3>🎭 Οι ρόλοι</h3>
    <p>Στην αρχή το κινητό σού δίνει κρυφά ρόλο: <b>💖 Squad</b> ή <b>😈 Bad Girl</b> (1, ή 2 όταν είστε 7+). Πάτα «👁 Ρόλος» για να τον δεις, χωρίς να σε βλέπουν. Οι Bad Girls ξέρουν η μία την άλλη.</p></section>
  <section><h3>🔁 Κάθε γύρος (5 γύροι)</h3><ol>
    <li><b>🃏 Προσφορά:</b> Η TV δείχνει κάρτα και στόχο. Δίνεις κρυφά πόντους. Αν το σύνολο δεν φτάσει τον στόχο, η ποινή της κάρτας πέφτει (συνήθως στη μικρότερη προσφορά).</li>
    <li><b>🕶️ Σαμποτάζ:</b> Μία κρυφή κίνηση. Bad Girls: 🔗 Χειροπέδες. Squad: 🛡️ Προστασία. Όλες: 👡 Ανταλλαγή υποδημάτων, 🔍 Σκανάρισμα.</li>
    <li><b>⚡ Αντίδραση:</b> Πάτα στο κινητό τον χρωματικό κωδικό της TV. Οι 2 πιο γρήγορες κερδίζουν 🗝️ Κλειδί (λύνει 1 επίπεδο).</li>
    <li><b>🚨 Ψηφοφορία:</b> Ψηφίστε ποια είναι Bad Girl. Η πιο ψηφισμένη δένεται 1 επίπεδο. Αν είναι Bad Girl, αποκαλύπτεται και όσες τη βρήκαν παίρνουν Κλειδί.</li></ol></section>
  <section><h3>⛓️ Επίπεδα</h3><p>🕊️ Ελεύθερη → 🔗 Χειροπέδες → 🪢 Σχοινί αστραγάλων → ⛓️ Hogtie (μόνο όποια το επέλεξε στα όριά της).</p></section>
  <section><h3>🏆 Νίκη</h3>
    <p><b>💖 Squad:</b> βρείτε ΟΛΕΣ τις Bad Girls ή κρατήστε ελεύθερες πάνω από τις μισές του Squad μέχρι το τέλος.</p>
    <p><b>😈 Bad Girls:</b> τουλάχιστον οι μισές του Squad δεμένες στο τέλος, ή όλο το Squad δεμένο (Lockdown).</p></section>
  <section><h3>✨ Extra</h3><p>Κάθε παίκτρια έχει μία κρυφή ικανότητα για όλη την παρτίδα. Κάθε νέο γύρο όλες παίρνουν 💰 +20 πόντους.</p></section>
  <section class="safe"><h3>🛟 Ασφάλεια πάνω απ' όλα</h3>
    <p>🛑 STOP στο κινητό σταματάει τα πάντα. 🚧 Κάθε παίκτρια ορίζει τα όριά της. 🪑 Δεμένα πόδια = πάντα καθιστή. ⏱️ Το Hogtie έχει όριο χρόνου και το κινητό ρωτάει «Είσαι ΟΚ;». Κλειδιά και ψαλίδι ασφαλείας πάντα στο τραπέζι.</p></section>
  </div>`;
}

// ---------- ΗΧΟΙ (Web Audio, χωρίς αρχεία) ----------
const SFX = (() => {
  let ctx = null, on = localStorage.getItem('lh_sound') !== '0';
  function ac() {
    if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(f, t0, dur, type = 'sine', vol = 0.2, slide) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  const seq = (notes, type, vol) => notes.forEach(([f, t, d]) => tone(f, t, d, type, vol));
  const LIB = {
    phase: () => seq([[523, 0, 0.12], [784, 0.12, 0.22]], 'triangle', 0.2),
    tick: () => tone(1000, 0, 0.06, 'square', 0.06),
    success: () => seq([[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.4]], 'triangle', 0.22),
    fail: () => { tone(440, 0, 0.5, 'sawtooth', 0.12, 220); tone(415, 0.5, 0.7, 'sawtooth', 0.12, 180); },
    key: () => seq([[1319, 0, 0.1], [1760, 0.1, 0.3]], 'sine', 0.25),
    reveal: () => seq([[196, 0, 0.15], [196, 0.2, 0.15], [262, 0.4, 0.6]], 'sawtooth', 0.12),
    ping: () => tone(880, 0, 0.18, 'sine', 0.15),
    win: () => seq([[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.15], [784, 0.6, 0.15], [1047, 0.75, 0.7]], 'triangle', 0.22),
    alarm: () => [0, 0.3, 0.6].forEach(t => { tone(880, t, 0.15, 'square', 0.16); tone(660, t + 0.15, 0.15, 'square', 0.16); }),
    check: () => [0, 0.25, 0.5].forEach(t => tone(1200, t, 0.15, 'square', 0.2)),
  };
  // Οι browsers ανοίγουν τον ήχο μόνο μετά από πάτημα: ξεκλείδωμα στο πρώτο click
  document.addEventListener('click', () => { if (on) ac(); }, true);
  return {
    play(n) { if (on && LIB[n]) try { LIB[n](); } catch (e) {} },
    get on() { return on; },
    get ready() { return !!ctx && ctx.state === 'running'; },
    toggle() { on = !on; localStorage.setItem('lh_sound', on ? '1' : '0'); if (on) { ac(); LIB.ping(); } return on; },
  };
})();

// Τελικός πίνακας & σκορ βραδιάς (TV / Host)
const LV_SHORT = ['🔓', '⛓️', '🪢', '🔒'];
function seriesHTML(s) {
  const x = s.series; if (!x || !x.games) return '';
  return `<div class="series">Σκορ βραδιάς (${x.games} ${x.games === 1 ? 'παρτίδα' : 'παρτίδες'}): <b class="sq">💖 Squad ${x.squad}</b> – <b class="bd">${x.bad} Bad Girls 😈</b></div>`;
}
function tableHTML(w, mePid) {
  if (!w || !w.table) return '';
  return `<table class="score"><thead><tr><th>#</th><th>Παίκτρια</th><th>Ρόλος</th><th>💰</th><th>🗝️</th><th>⛓️</th><th>🏆</th></tr></thead><tbody>
    ${w.table.map((p, i) => `<tr class="${p.won ? 'won' : ''}${p.pid === mePid ? ' me' : ''}"><td>${i + 1}</td><td>${esc(p.avatar || '')} ${esc(p.name)} <small>${LV_SHORT[p.level] || ''}</small></td>
      <td>${p.role === 'bad' ? '😈 Bad' : '💖 Squad'}</td><td>${p.points}</td><td>${p.keys}</td><td>${p.penalties}</td><td>${p.wins}</td></tr>`).join('')}
  </tbody></table><p class="muted small">💰 πόντοι · 🗝️ κλειδιά που κέρδισε · ⛓️ ποινές · 🏆 νίκες βραδιάς</p>`;
}
