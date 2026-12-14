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