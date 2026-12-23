// Logica pura: ogni funzione riceve lo stato e ne restituisce uno nuovo. Importi in centesimi interi, date "AAAA-MM-GG".

export const MAX_CENTS = 999_999_999;
export const MAX_NOTE = 100;
export const MAX_NAME = 30;
const FALLBACK = { out: 'altro-out', in: 'altro-in' };
const DEFAULTS = {
  out: ['Spesa', 'Casa', 'Trasporti', 'Ristoranti', 'Salute', 'Svago'],
  in: ['Stipendio', 'Regali', 'Rimborsi'],
};

const pad = (n) => String(n).padStart(2, '0');
const newId = () => crypto.randomUUID();

export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthOf = (date) => date.slice(0, 7);
const dayOf = (date) => Number(date.slice(8));

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + m - 1 + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

export function dateInMonth(month, day) {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${pad(Math.min(day, new Date(y, m, 0).getDate()))}`;
}

const isMonth = (s) => typeof s === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(s);
export const isDate = (s) =>
  typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && isMonth(monthOf(s)) &&
  dayOf(s) >= 1 && dateInMonth(monthOf(s), dayOf(s)) === s;

/** "12,50", "12.50", "1.234,56" -> centesimi; null se non è un importo valido maggiore di zero. */
export function parseCents(text) {
  const s = text.replace(/[\s€]/g, '');
  const thousands = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s);
  if (!thousands && !/^\d+([.,]\d{1,2})?$/.test(s)) return null;
  const [int, dec = ''] = (thousands ? s.replaceAll('.', '') : s).split(/[.,]/);
  const cents = Number(int) * 100 + Number(dec.padEnd(2, '0'));
  return cents > 0 && cents <= MAX_CENTS ? cents : null;
}

const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
export const formatCents = (cents) => euro.format(cents / 100);
export const plainCents = (cents) => (cents / 100).toFixed(2).replace('.', ',');

export function newState(date) {
  const make = (type) => [
    ...DEFAULTS[type].map((name) => ({ id: newId(), name, type, limit: null })),
    { id: FALLBACK[type], name: 'Altro', type, limit: null },
  ];
  return { version: 1, since: date, lastBackup: null, categories: [...make('out'), ...make('in')], entries: [], recurring: [] };
}

/** La propria parte di una spesa in comune; il centesimo dispari si arrotonda per eccesso. */
export const half = (total) => Math.ceil(total / 2);

export const isFallback = (cat) => cat.id === FALLBACK[cat.type];

// --- Voci -------------------------------------------------------------------
// `cents` è sempre quanto conta per te; `total` è l'importo intero di una spesa in comune, altrimenti null.

export function addEntry(state, entry, repeat, date) {
  const next = { ...state, entries: [...state.entries, { ...entry, id: newId() }] };
  if (!repeat) return next;
  const { type, cents, total, cat, note } = entry;
  const rule = { id: newId(), type, cents, total, cat, note, day: dayOf(entry.date), next: addMonths(monthOf(entry.date), 1) };
  return runRecurring({ ...next, recurring: [...state.recurring, rule] }, date);
}

export const updateEntry = (state, entry) => ({ ...state, entries: state.entries.map((e) => (e.id === entry.id ? entry : e)) });
export const deleteEntry = (state, id) => ({ ...state, entries: state.entries.filter((e) => e.id !== id) });

// --- Voci ricorrenti --------------------------------------------------------

/** Crea le voci scadute fino a `date`. `next` avanza insieme alle voci, quindi nessun mese viene creato due volte. */
export function runRecurring(state, date) {
  const created = [];
  const recurring = state.recurring.map((rule) => {
    let { next } = rule;
    for (; dateInMonth(next, rule.day) <= date; next = addMonths(next, 1)) {
      const { type, cents, total, cat, note } = rule;
      created.push({ id: newId(), type, cents, total, cat, note, date: dateInMonth(next, rule.day) });
    }
    return next === rule.next ? rule : { ...rule, next };
  });
  return created.length ? { ...state, recurring, entries: [...state.entries, ...created] } : state;
}

export const nextDate = (rule) => dateInMonth(rule.next, rule.day);

/** `date` è la prossima scadenza; se non cambia, il giorno resta (31 non diventa 28 modificando a febbraio). */
export function updateRule(state, { id, type, cents, total, cat, note, date }) {
  const recurring = state.recurring.map((r) => {
    if (r.id !== id) return r;
    const when = date === nextDate(r) ? { day: r.day, next: r.next } : { day: dayOf(date), next: monthOf(date) };
    return { id, type, cents, total, cat, note, ...when };
  });
  return { ...state, recurring };
}

export const deleteRule = (state, id) => ({ ...state, recurring: state.recurring.filter((r) => r.id !== id) });

// --- Categorie --------------------------------------------------------------

/** Nome ripulito; lancia un errore leggibile se è vuoto, troppo lungo o già usato. */
function checkName(state, type, name, id) {
  const clean = name.trim();
  if (!clean) throw new Error('Scrivi un nome per la categoria.');
  if (clean.length > MAX_NAME) throw new Error(`Il nome può avere al massimo ${MAX_NAME} caratteri.`);
  if (state.categories.some((c) => c.type === type && c.id !== id && c.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error(`"${clean}" esiste già.`);
  }
  return clean;
}

export function addCategory(state, type, name) {
  const cat = { id: newId(), name: checkName(state, type, name), type, limit: null };
  const at = state.categories.findIndex((c) => c.id === FALLBACK[type]);
  return { ...state, categories: state.categories.toSpliced(at, 0, cat) };
}

const patchCategory = (state, id, patch) => ({ ...state, categories: state.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) });

export function renameCategory(state, id, name) {
  const { type } = state.categories.find((c) => c.id === id);
  return patchCategory(state, id, { name: checkName(state, type, name, id) });
}

export function setLimit(state, id, text) {
  const limit = text.trim() ? parseCents(text) : null;
  if (text.trim() && limit === null) throw new Error('Limite non valido: scrivi un importo come 200 o 200,50.');
  return patchCategory(state, id, { limit });
}

/** Le voci della categoria eliminata passano ad "Altro". */
export function deleteCategory(state, id) {
  const { type } = state.categories.find((c) => c.id === id);
  const move = (x) => (x.cat === id ? { ...x, cat: FALLBACK[type] } : x);
  return {
    ...state,
    categories: state.categories.filter((c) => c.id !== id),
    entries: state.entries.map(move),
    recurring: state.recurring.map(move),
  };
}

// --- Riepilogo --------------------------------------------------------------

const sum = (entries) => entries.reduce((t, e) => t + e.cents, 0);

export function summary(state, month, date) {
  const inMonth = (m) => state.entries.filter((e) => monthOf(e.date) === m);
  const entries = inMonth(month).reverse().sort((a, b) => b.date.localeCompare(a.date));
  const out = entries.filter((e) => e.type === 'out');
  const income = sum(entries.filter((e) => e.type === 'in'));
  const spent = sum(out);

  // Nel mese in corso si confrontano gli stessi giorni: un mese a metà sembrerebbe sempre un risparmio.
  const untilDay = month === monthOf(date) ? dayOf(date) : null;
  const upTo = (list) => (untilDay ? list.filter((e) => dayOf(e.date) <= untilDay) : list);
  const previous = upTo(inMonth(addMonths(month, -1)).filter((e) => e.type === 'out'));
  const comparison = previous.length ? { diff: sum(upTo(out)) - sum(previous), untilDay } : null;

  const byCategory = state.categories
    .map((cat) => ({ cat, cents: sum(out.filter((e) => e.cat === cat.id)) }))
    .filter((row) => row.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  return { entries, income, spent, balance: income - spent, comparison, byCategory };
}

// --- Backup ed esportazione -------------------------------------------------

export function backupDue(state, date) {
  const days = (Date.parse(date) - Date.parse(state.lastBackup ?? state.since)) / 86_400_000;
  return state.entries.length > 0 && days > 30;
}

/** Controlla ogni campo e ricostruisce lo stato: vale per i dati salvati e per i file di backup. */
export function parseState(text) {
  const check = (ok) => { if (!ok) throw new Error('Il file non è un backup valido di $pe$e.'); };
  let raw;
  try { raw = JSON.parse(text); } catch { check(false); }
  check(raw?.version === 1 && isDate(raw.since) && (raw.lastBackup === null || isDate(raw.lastBackup)));
  check([raw.categories, raw.entries, raw.recurring].every(Array.isArray));

  const isCents = (n) => Number.isInteger(n) && n > 0 && n <= MAX_CENTS;
  const unique = (list) => {
    check(list.every((x) => typeof x?.id === 'string' && x.id));
    check(new Set(list.map((x) => x.id)).size === list.length);
    return list;
  };
  const categories = unique(raw.categories).map(({ id, name, type, limit }) => {
    check(typeof name === 'string' && name.trim() && name.length <= MAX_NAME);
    check((type === 'out' || type === 'in') && (limit === null || isCents(limit)));
    return { id, name, type, limit };
  });
  const typeOf = new Map(categories.map((c) => [c.id, c.type]));
  check(typeOf.get(FALLBACK.out) === 'out' && typeOf.get(FALLBACK.in) === 'in');

  const common = ({ id, type, cents, total = null, cat, note }) => {
    check(isCents(cents) && typeOf.has(cat) && typeOf.get(cat) === type);
    check(total === null || (type === 'out' && isCents(total) && cents === half(total)));
    check(typeof note === 'string' && note.length <= MAX_NOTE);
    return { id, type, cents, total, cat, note };
  };
  const entries = unique(raw.entries).map((e) => { check(isDate(e.date)); return { ...common(e), date: e.date }; });
  const recurring = unique(raw.recurring).map((r) => {
    check(Number.isInteger(r.day) && r.day >= 1 && r.day <= 31 && isMonth(r.next));
    return { ...common(r), day: r.day, next: r.next };
  });
  return { version: 1, since: raw.since, lastBackup: raw.lastBackup, categories, entries, recurring };
}

/** CSV per Excel italiano: BOM, punto e virgola, virgola decimale; le spese sono negative, così la somma è il saldo. */
export function toCsv(state) {
  const names = new Map(state.categories.map((c) => [c.id, c.name]));
  // L'apostrofo impedisce a Excel di eseguire come formula un testo che inizia con = + - @
  const cell = (s) => `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
  const amount = (e, cents) => (e.type === 'out' ? '-' : '') + plainCents(cents);
  const rows = [...state.entries].sort((a, b) => a.date.localeCompare(b.date)).map((e) => [
    e.date.split('-').reverse().join('/'),
    e.type === 'out' ? 'Spesa' : 'Entrata',
    cell(names.get(e.cat)),
    amount(e, e.cents),
    cell(e.note),
    e.total ? amount(e, e.total) : '',
  ]);
  return '\uFEFF' + [['Data', 'Tipo', 'Categoria', 'Importo', 'Nota', 'Totale in comune'], ...rows].map((r) => r.join(';') + '\r\n').join('');
}
