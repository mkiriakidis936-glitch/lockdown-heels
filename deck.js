// Η προεπιλεγμένη τράπουλα. Ο Host μπορεί να την αλλάξει από το Admin → Κάρτες.
//
// Το κείμενο της ποινής ΔΕΝ γράφεται με το χέρι: το φτιάχνει ο server (failText) από τα pick + eff,
// ώστε αυτό που διαβάζουν όλες να είναι ΑΚΡΙΒΩΣ αυτό που θα γίνει.
//
// pick (ποια παίρνει την ποινή αν αποτύχει ο στόχος):
//   lowest1 · lowest2 · mostPen · cuffed · lastLocked · prevVoted · suspect · same · zero · mostPoints · random
// eff: level 1 Χειροπέδες · 2 Σχοινί Αστραγάλων · 3 Hogtie (πάντα μέσα στα όρια της καθεμιάς)
//      cuffMode 'Μπροστά' | 'Πίσω' | 'Με Συμπαίκτρια' · fw 0 Κανονικά, 1 Γόβες, 2 Σαγιονάρες, 3 Μία σαγιονάρα, 4 Ξυπόλητη
//      blind: μάσκα ύπνου · swap: ανταλλαγή υποδημάτων (2 παίκτριες) + χειροπέδες στην πρώτη
// rule: ειδικός κανόνας στη φάση Αντίδρασης
// allFw: όλες αλλάζουν υπόδημα στην αρχή της κάρτας · final: μόνο στον τελευταίο γύρο
// rescue: αν η ποινή είναι Hogtie, η παρέα τη σώζει με τον κωδικό · bonusKey · wrongCuffs
// tone: χρώμα κάρτας pink | violet | gold | red | blue | green · η εικόνα κάθε κάρτας ανεβαίνει από το Admin
module.exports = [
  { id: 'heels-fog', t: 'Παγίδα στα Τακούνια', cmd: 'ΠΥΚΝΗ ΟΜΙΧΛΗ ΣΤΗΝ ΠΑΣΑΡΕΛΑ', tone: 'violet', target: 110, max: 40,
    pick: 'lowest2', eff: { level: 2, fw: 1 } },
  { id: 'flipflop-balance', t: 'Σαγιονάρες στην Ισορροπία', cmd: 'ΑΛΛΑΓΗ ΥΠΟΔΗΜΑΤΩΝ: Όλες σε σαγιονάρες!', tone: 'blue', target: 95, max: 35, allFw: 2,
    pick: 'lowest1', eff: { level: 1, cuffMode: 'Μπροστά' },
    rule: 'Όσες είναι ελεύθερες παίζουν στο ένα πόδι! Όποια πατήσει κάτω, παίρνει χειροπέδες (τις βάζει ο Host).' },
  { id: 'double-cuffs', t: 'Διπλές Χειροπέδες', cmd: 'ΚΛΕΙΔΩΜΑ ΚΑΡΠΩΝ', tone: 'pink', target: 120, max: 40,
    pick: 'lowest1', eff: { level: 1, cuffMode: 'Με Συμπαίκτρια' } },
  { id: 'cotton-rope', t: 'Βαμβακερό Σχοινί στους Αστραγάλους', cmd: 'ΠΕΡΙΟΡΙΣΜΟΣ ΚΙΝΗΣΗΣ', tone: 'gold', target: 100, max: 35,
    pick: 'lowest1', eff: { level: 2, fw: 2 } },
  { id: 'hog-alarm', t: 'Hogtie Συναγερμός', cmd: 'ΚΟΚΚΙΝΟ ΠΡΩΤΟΚΟΛΛΟ', tone: 'red', target: 140, max: 50,
    pick: 'mostPen', eff: { level: 3 } },
  { id: 'stolen-flipflop', t: 'Κλοπή Σαγιονάρας', cmd: 'ΜΟΝΟ ΜΙΑ ΣΑΓΙΟΝΑΡΑ', tone: 'blue', target: 85, max: 30,
    pick: 'lastLocked', eff: { level: 2, fw: 3 } },
  { id: 'cuffs-heels', t: 'Χειροπέδες & Ψηλά Παπούτσια', cmd: 'ΔΟΚΙΜΑΣΙΑ ΑΚΡΙΒΕΙΑΣ', tone: 'pink', target: 115, max: 40,
    pick: 'lowest1', eff: { level: 1 },
    rule: 'Όσες έχουν χειροπέδες κρατούν το κινητό στα δεμένα χέρια και πατούν τον κωδικό χωρίς να το ακουμπήσουν πουθενά!' },
  { id: 'side-by-side', t: 'Αγώνας Δεμένων Ποδιών', cmd: 'ΣΥΝΔΕΣΗ ΟΜΑΔΑΣ', tone: 'gold', target: 125, max: 45,
    pick: 'lowest2', eff: { level: 2, fw: 2, note: 'δεμένες μαζί' } },
  { id: 'free-fall', t: 'Ελεύθερη Πτώση στο Hogtie', cmd: 'ΤΕΛΕΥΤΑΙΑ ΕΥΚΑΙΡΙΑ ΑΜΥΝΑΣ', tone: 'red', target: 130, max: 45,
    pick: 'zero', eff: { level: 3 }, rescue: true },
  { id: 'behind-back', t: 'Χειροπέδες Πίσω από την Πλάτη', cmd: 'ΑΥΣΤΗΡΟΣ ΕΛΕΓΧΟΣ', tone: 'violet', target: 105, max: 35,
    pick: 'prevVoted', eff: { level: 1, cuffMode: 'Πίσω' } },
  { id: 'seated-runway', t: 'Πασαρέλα με Σαγιονάρες & Σχοινί', cmd: 'ΔΟΚΙΜΑΣΙΑ ΙΣΟΡΡΟΠΙΑΣ', tone: 'blue', target: 95, max: 35,
    pick: 'lowest1', eff: { level: 2, fw: 2 },
    rule: 'Όσες έχουν δεμένους αστραγάλους σηκώνουν τα πόδια ψηλά 3 φορές χωρίς να πέσει σαγιονάρα και μετά πατούν τον κωδικό!' },
  { id: 'shoe-swap', t: 'Ανταλλαγή Παπουτσιών & Κλειδιού', cmd: 'ΑΝΑΚΑΤΕΜΑ ΣΤΟ ΔΙΚΤΥΟ', tone: 'green', target: 110, max: 40,
    pick: 'lowest2', eff: { swap: true } },
  { id: 'full-lock', t: 'Διπλό Δέσιμο Αστραγάλων & Χειροπέδων', cmd: 'ΠΛΗΡΗΣ ΠΕΡΙΟΡΙΣΜΟΣ', tone: 'red', target: 135, max: 45,
    pick: 'cuffed', eff: { level: 2 } },
  { id: 'code-trap', t: 'Σαγιονάρα σε Παγίδα Κωδικού', cmd: 'ΓΡΗΓΟΡΗ ΑΠΟΚΡΥΠΤΟΓΡΑΦΗΣΗ', tone: 'green', target: 90, max: 30,
    pick: 'lowest1', eff: { level: 1 }, wrongCuffs: true,
    rule: 'Όλες κρατούν μία σαγιονάρα στο ένα χέρι και πατούν με το άλλο! ΛΑΘΟΣ ΚΩΔΙΚΟΣ = ΧΕΙΡΟΠΕΔΕΣ.' },
  { id: 'rescue-timer', t: 'Hogtie με Χρονόμετρο Διάσωσης', cmd: 'ΣΥΝΑΓΕΡΜΟΣ ΔΙΑΣΩΣΗΣ', tone: 'red', target: 145, max: 50,
    pick: 'lowest1', eff: { level: 3 }, rescue: true },
  { id: 'same-fate', t: 'Βαμβακερό Σχοινί σε Ζευγάρι', cmd: 'ΔΕΣΜΟΣ ΥΠΟΨΙΑΣ', tone: 'violet', target: 100, max: 35,
    pick: 'same', eff: { level: 1, cuffMode: 'Με Συμπαίκτρια', note: 'καρποί δεμένοι μαζί' } },
  { id: 'heel-freeze', t: 'Κρίση Τακουνιού', cmd: 'ΑΠΑΓΟΡΕΥΣΗ ΚΙΝΗΣΗΣ', tone: 'pink', target: 115, max: 40,
    pick: 'lowest1', eff: { level: 1 },
    rule: 'Όσες φορούν τακούνια μένουν ΑΚΙΝΗΤΕΣ μέχρι να πατήσουν τον κωδικό. Όποια κουνηθεί, παίρνει χειροπέδες (τις βάζει ο Host).' },
  { id: 'key-flipflop', t: 'Απελευθέρωση με Σαγιονάρες', cmd: 'ΚΛΕΙΔΙ ΣΤΗ ΣΑΓΙΟΝΑΡΑ', tone: 'gold', target: 105, max: 35,
    pick: 'lowest1', eff: { level: 1 }, bonusKey: true, rule: 'Η ΠΡΩΤΗ σωστή απάντηση κερδίζει ΕΞΤΡΑ Κλειδί!' },
  { id: 'stingy', t: 'Η Τσιγκούνα της Βραδιάς', cmd: 'ΕΛΕΓΧΟΣ ΠΟΡΤΟΦΟΛΙΟΥ', tone: 'gold', target: 120, max: 40,
    pick: 'mostPoints', eff: { level: 1 } },
  { id: 'cuff-roulette', t: 'Ρουλέτα Χειροπέδων', cmd: 'ΤΥΧΑΙΟΣ ΕΛΕΓΧΟΣ', tone: 'green', target: 100, max: 35,
    pick: 'random', eff: { level: 1 } },
  { id: 'barefoot', t: 'Ξυπόλητη Πασαρέλα', cmd: 'ΤΑ ΠΑΠΟΥΤΣΙΑ ΣΤΟ ΚΕΝΤΡΟ', tone: 'pink', target: 105, max: 35,
    pick: 'lowest1', eff: { level: 1, fw: 4 } },
  { id: 'blindfold', t: 'Μάσκα & Σκοτάδι', cmd: 'ΔΙΑΚΟΠΗ ΡΕΥΜΑΤΟΣ', tone: 'violet', target: 110, max: 40,
    pick: 'lowest1', eff: { level: 1, blind: true },
    rule: 'Όσες φορούν μάσκα παίζουν ΜΟΝΟ με τις οδηγίες της διπλανής τους!' },
  { id: 'heels-everywhere', t: 'Γόβες Παντού', cmd: 'DRESS CODE: ΓΟΒΕΣ', tone: 'pink', target: 115, max: 40, allFw: 1,
    pick: 'lowest1', eff: { level: 1 },
    rule: 'Όλες κάθονται σταυροπόδι με τις γόβες τους μέχρι να πατήσουν τον κωδικό!' },
  { id: 'suspicious-silence', t: 'Ύποπτη Σιωπή', cmd: 'ΠΑΡΑΚΟΛΟΥΘΗΣΗ', tone: 'violet', target: 125, max: 45,
    pick: 'prevVoted', eff: { level: 2 } },
  { id: 'last-word', t: 'Η Τελευταία Λέξη', cmd: 'ΑΡΓΗ ΑΝΤΙΔΡΑΣΗ', tone: 'blue', target: 100, max: 35,
    pick: 'lastLocked', eff: { level: 1, cuffMode: 'Πίσω' } },
  { id: 'double-danger', t: 'Διπλός Κίνδυνος', cmd: 'ΣΥΝΑΓΕΡΜΟΣ ΖΕΥΓΑΡΙΟΥ', tone: 'red', target: 130, max: 45,
    pick: 'lowest2', eff: { level: 1, cuffMode: 'Μπροστά' } },
  { id: 'big-tax', t: 'Ο Μεγάλος Φόρος', cmd: 'ΕΦΟΡΙΑ ΣΤΟ ΣΑΛΟΝΙ', tone: 'gold', target: 140, max: 50,
    pick: 'mostPoints', eff: { level: 2 } },
  // ---------- Τελικός γύρος ----------
  { id: 'final-collapse', t: 'Χειροπέδες & Σχοινί στον Τελικό Γύρο', cmd: 'ΠΡΩΤΟΚΟΛΛΟ ΚΑΤΑΡΡΕΥΣΗΣ', tone: 'red', target: 150, max: 50,
    pick: 'lowest1', eff: { level: 2 }, final: true },
  { id: 'final-showdown', t: 'Τελική Αναμέτρηση Hogtie vs Ελευθερία', cmd: 'ΤΕΛΙΚΟΣ ΣΥΝΑΓΕΡΜΟΣ', tone: 'red', target: 160, max: 50,
    pick: 'suspect', eff: { level: 3 }, final: true },
  { id: 'final-lotto', t: 'Τελική Κλήρωση', cmd: 'Η ΤΥΧΗ ΑΠΟΦΑΣΙΖΕΙ', tone: 'violet', target: 150, max: 50,
    pick: 'random', eff: { level: 2 }, final: true },
];
