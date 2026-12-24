// Logica pura: ogni funzione riceve lo stato e ne restituisce uno nuovo. Importi in centesimi interi, date "AAAA-MM-GG".

import { CATEGORY_ICONS } from './icons.js';
import { LANGS, lang, tr } from './i18n.js';

export const MAX_CENTS = 999_999_999;
export const MAX_NOTE = 100;
export const MAX_NAME = 30;
const FALLBACK = { out: 'altro-out', in: 'altro-in' };

/** Icone delle categorie iniziali, nello stesso ordine dei nomi in i18n.js. */
const DEFAULT_ICONS = {
  out: ['shopping-basket', 'house', 'bus', 'utensils', 'heart-pulse', 'clapperboard', 'shapes'],
  in: ['banknote', 'gift', 'undo-2', 'shapes'],
};
const NEW_ICON = 'tag';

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

/** "12,50", "12.50" e le migliaia della lingua in uso ("1.234,56" o "1,234.56") -> centesimi; null se non è un importo valido maggiore di zero. */
export function parseCents(text) {
  const s = text.replace(/[\s€]/g, '');
  const thousands = (tr.decimal === ',' ? /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/ : /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/).test(s);
  if (!thousands && !/^\d+([.,]\d{1,2})?$/.test(s)) return null;
  const [int, dec = ''] = (thousands ? s.replaceAll(tr.decimal === ',' ? '.' : ',', '') : s).split(/[.,]/);
  const cents = Number(int) * 100 + Number(dec.padEnd(2, '0'));
  return cents > 0 && cents <= MAX_CENTS ? cents : null;
}

export const formatCents = (cents) => new Intl.NumberFormat(tr.locale, { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(cents / 100);
export const plainCents = (cents, decimal = tr.decimal) => (cents / 100).toFixed(2).replace('.', decimal);

export function newState(date) {
  // L'ultima categoria di ogni tipo è "Altro", che non si può eliminare.
  const make = (type) => tr.defaults[type].map((name, i, all) => ({ id: i === all.length - 1 ? FALLBACK[type] : newId(), name, type, icon: DEFAULT_ICONS[type][i], limit: null }));
  return { version: 1, lang, since: date, lastBackup: null, categories: [...make('out'), ...make('in')], entries: [], recurring: [] };
}

/** La propria parte di una spesa in comune; il centesimo dispari si arrotonda per eccesso. */
export const half = (total) => Math.ceil(total / 2);

export const isFallback = (cat) => cat.id === FALLBACK[cat.type];

// --- Voci -------------------------------------------------------------------
// `cents` è sempre quanto conta per te; `total` è l'importo intero di una spesa in comune, altrimenti null.

/** Una spesa ricevuta tiene l'`id` di chi l'ha inviata, così non si può inserire due volte. */
export function addEntry(state, entry, repeat, date) {
  const next = { ...state, entries: [...state.entries, { ...entry, id: entry.id ?? newId() }] };
  if (!repeat) return next;
  const { type, cents, total, cat, note } = entry;
  const rule = { id: newId(), type, cents, total, cat, note, day: dayOf(entry.date), next: addMonths(monthOf(entry.date), 1) };
  return runRecurring({ ...next, recurring: [...state.recurring, rule] }, date);
}

export const updateEntry = (state, entry) => ({ ...state, entries: state.entries.map((e) => (e.id === entry.id ? entry : e)) });
export const deleteEntry = (state, id) => ({ ...state, entries: state.entries.filter((e) => e.id !== id) });

// --- Spese in comune da un telefono all'altro --------------------------------
// Il codice viaggia dentro un messaggio: base64, senza caratteri che le app di chat usano per il grassetto o il corsivo.

export function encodeShared(state, { id, total, cat, date, note }, repeat) {
  const data = { id, total, cat: state.categories.find((c) => c.id === cat).name, date, note, repeat };
  return `#spese1:${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))))}`;
}

/** Le spese valide trovate in un testo qualsiasi. La categoria è quella con lo stesso nome, anche in un'altra lingua, altrimenti null. */
export function decodeShared(state, text) {
  const own = (name) => state.categories.find((c) => c.type === 'out' && c.name.toLowerCase() === name?.toLowerCase())?.id;
  return [...text.matchAll(/#spese1:([A-Za-z0-9+/]+=*)/g)].flatMap(([, code]) => {
    let x;
    try { x = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code), (c) => c.charCodeAt(0)))); } catch { return []; }
    const ok = typeof x?.id === 'string' && /^[\w-]{1,64}$/.test(x.id) && Number.isInteger(x.total) && x.total > 0 && x.total <= MAX_CENTS
      && typeof x.cat === 'string' && isDate(x.date) && typeof x.note === 'string' && x.note.length <= MAX_NOTE && typeof x.repeat === 'boolean';
    if (!ok) return [];
    const same = Object.values(LANGS).map((l) => tr.defaults.out[l.defaults.out.indexOf(x.cat)]);
    const cat = [x.cat, ...same].map(own).find(Boolean) ?? null;
    return [{ id: x.id, total: x.total, cat, date: x.date, note: x.note, repeat: x.repeat }];
  });
}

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
  if (!clean) throw new Error(tr.emptyName);
  if (clean.length > MAX_NAME) throw new Error(tr.longName(MAX_NAME));
  if (state.categories.some((c) => c.type === type && c.id !== id && c.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error(tr.nameTaken(clean));
  }
  return clean;
}

export function addCategory(state, type, name) {
  const cat = { id: newId(), name: checkName(state, type, name), type, icon: NEW_ICON, limit: null };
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
  if (text.trim() && limit === null) throw new Error(tr.badLimit);
  return patchCategory(state, id, { limit });
}

export const setIcon = (state, id, icon) => patchCategory(state, id, { icon });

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

/**
 * Traduce le categorie iniziali mai rinominate; le altre restano come sono.
 * shortcut: le riconosce dal nome, quindi una categoria creata a mano con un nome iniziale viene tradotta; se dà fastidio, salvare una chiave.
 */
export function changeLanguage(state, next) {
  const categories = state.categories.map((cat) => {
    const name = LANGS[next].defaults[cat.type][LANGS[state.lang].defaults[cat.type].indexOf(cat.name)];
    const taken = state.categories.some((c) => c.id !== cat.id && c.type === cat.type && c.name.toLowerCase() === name?.toLowerCase());
    return name && !taken ? { ...cat, name } : cat;
  });
  return { ...state, lang: next, categories };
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

  return { entries, income, spent, balance: income - spent, comparison, byCategory: byCategory(state, out) };
}

const byCategory = (state, out) => state.categories
  .map((cat) => ({ cat, cents: sum(out.filter((e) => e.cat === cat.id)) }))
  .filter((row) => row.cents > 0)
  .sort((a, b) => b.cents - a.cents);

/** Gli ultimi `count` mesi fino a quello di `date`. `average` è il saldo medio dei soli mesi completi, null se non ce ne sono. */
export function trend(state, count, date) {
  const current = monthOf(date);
  const first = addMonths(current, 1 - count);
  const entries = state.entries.filter((e) => monthOf(e.date) >= first && monthOf(e.date) <= current);
  const start = state.entries.reduce((min, e) => (e.date < min ? e.date : min), date).slice(0, 7);
  let saved = 0;
  const months = Array.from({ length: count }, (_, i) => {
    const month = addMonths(first, i);
    const list = entries.filter((e) => monthOf(e.date) === month);
    const income = sum(list.filter((e) => e.type === 'in'));
    const spent = sum(list.filter((e) => e.type === 'out'));
    saved += income - spent;
    return { month, income, spent, balance: income - spent, saved };
  }).filter((m) => m.month >= start);
  const full = months.filter((m) => m.month < current);
  const average = full.length ? Math.round(full.reduce((t, m) => t + m.balance, 0) / full.length) : null;
  return { months, average, byCategory: byCategory(state, entries.filter((e) => e.type === 'out')) };
}

/** Il primo valore "tondo" (1, 2 o 5 per una potenza di dieci) da usare come passo per arrivare a `max` in al più quattro tacche. */
export function axisStep(max) {
  const power = 10 ** Math.floor(Math.log10(max / 4));
  return [1, 2, 5, 10].find((n) => n * power * 4 >= max) * power;
}

// --- Backup ed esportazione -------------------------------------------------

export function backupDue(state, date) {
  const days = (Date.parse(date) - Date.parse(state.lastBackup ?? state.since)) / 86_400_000;
  return state.entries.length > 0 && days > 30;
}

/** Controlla ogni campo e ricostruisce lo stato: vale per i dati salvati e per i file di backup. */
export function parseState(text) {
  const check = (ok) => { if (!ok) throw new Error(tr.badBackup); };
  let raw;
  try { raw = JSON.parse(text); } catch { check(false); }
  check(raw?.version === 1 && isDate(raw.since) && (raw.lastBackup === null || isDate(raw.lastBackup)));
  const { lang: saved = 'it' } = raw; // i dati salvati prima della scelta della lingua sono in italiano
  check(typeof saved === 'string' && Object.hasOwn(LANGS, saved));
  check([raw.categories, raw.entries, raw.recurring].every(Array.isArray));

  const isCents = (n) => Number.isInteger(n) && n > 0 && n <= MAX_CENTS;
  const unique = (list) => {
    check(list.every((x) => typeof x?.id === 'string' && x.id));
    check(new Set(list.map((x) => x.id)).size === list.length);
    return list;
  };
  const categories = unique(raw.categories).map(({ id, name, type, icon, limit }) => {
    check(typeof name === 'string' && name.trim() && name.length <= MAX_NAME);
    check((type === 'out' || type === 'in') && (limit === null || isCents(limit)));
    // I dati salvati prima delle icone non le hanno: si ricavano dal nome iniziale.
    icon ??= DEFAULT_ICONS[type][LANGS[saved].defaults[type].indexOf(name)] ?? (id === FALLBACK[type] ? 'shapes' : NEW_ICON);
    check(typeof icon === 'string' && Object.hasOwn(CATEGORY_ICONS, icon));
    return { id, name, type, icon, limit };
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
  return { version: 1, lang: saved, since: raw.since, lastBackup: raw.lastBackup, categories, entries, recurring };
}

/** CSV per Excel italiano: BOM, punto e virgola, virgola decimale; le spese sono negative, così la somma è il saldo. */
export function toCsv(state) {
  const names = new Map(state.categories.map((c) => [c.id, c.name]));
  // L'apostrofo impedisce a Excel di eseguire come formula un testo che inizia con = + - @
  const cell = (s) => `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
  const amount = (e, cents) => (e.type === 'out' ? '-' : '') + plainCents(cents, ',');
  const rows = [...state.entries].sort((a, b) => a.date.localeCompare(b.date)).map((e) => [
    e.date.split('-').reverse().join('/'),
    e.type === 'out' ? tr.expense : tr.income,
    cell(names.get(e.cat)),
    amount(e, e.cents),
    cell(e.note),
    e.total ? amount(e, e.total) : '',
  ]);
  return '\uFEFF' + [tr.csv, ...rows].map((r) => r.join(';') + '\r\n').join('');
}
