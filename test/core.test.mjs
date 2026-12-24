import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../core.js';
import { CATEGORY_ICONS } from '../icons.js';
import { LANGS, pickLang, useLang } from '../i18n.js';

test.afterEach(() => useLang('it'));

const entry = (over = {}) => ({ type: 'out', cents: 1000, total: null, cat: 'altro-out', date: '2026-12-10', note: '', ...over });
const dates = (s) => s.entries.map((e) => e.date);

test('importi: formati accettati e rifiutati', () => {
  const ok = { '12,50': 1250, '12.50': 1250, '12,5': 1250, '7': 700, '0,01': 1, '1.234,56': 123456, '1.234': 123400, ' 19,99 € ': 1999, '4,35': 435 };
  for (const [text, cents] of Object.entries(ok)) assert.equal(c.parseCents(text), cents, text);
  for (const text of ['', ' ', '0', '0,00', '-5', 'abc', '1,234', '12,', '1e3', '12,5,0', '99999999999']) assert.equal(c.parseCents(text), null, text);
});

test('date: valide, inesistenti e somma dei mesi', () => {
  assert.ok(c.isDate('2028-02-29'));
  for (const d of ['2026-02-29', '2026-13-01', '2026-04-31', '2026-01-00', '', null, '1999-01-01']) assert.ok(!c.isDate(d), String(d));
  assert.equal(c.addMonths('2026-12', 1), '2027-01');
  assert.equal(c.addMonths('2026-01', -1), '2025-12');
});

test('ricorrenti: recupera i mesi saltati, giorno 31 sui mesi corti, mai doppie', () => {
  let s = c.addEntry(c.newState('2027-01-31'), entry({ date: '2027-01-31' }), true, '2027-01-31');
  assert.deepEqual(dates(s), ['2027-01-31']);
  s = c.runRecurring(s, '2027-02-27');
  assert.equal(s.entries.length, 1);
  s = c.runRecurring(s, '2027-04-30');
  assert.deepEqual(dates(s), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.equal(c.runRecurring(s, '2027-04-30'), s);
  // Una voce generata e poi eliminata non torna.
  assert.equal(c.runRecurring(c.deleteEntry(s, s.entries[3].id), '2027-04-30').entries.length, 3);
});

test('ricorrenti: iniziate nel passato, modificate e interrotte', () => {
  let s = c.addEntry(c.newState('2026-12-23'), entry({ date: '2026-10-31' }), true, '2026-12-23');
  assert.deepEqual(dates(s), ['2026-10-31', '2026-11-30']);
  s = c.runRecurring(s, '2027-01-31');
  const rule = s.recurring[0];
  assert.equal(c.nextDate(rule), '2027-02-28');
  s = c.updateRule(s, { ...rule, cents: 5000, date: '2027-02-28' });
  assert.equal(s.recurring[0].day, 31);
  assert.equal(c.runRecurring(s, '2027-02-28').entries.at(-1).cents, 5000);
  s = c.updateRule(s, { ...rule, date: '2027-03-05' });
  assert.deepEqual([s.recurring[0].day, s.recurring[0].next], [5, '2027-03']);
  assert.equal(c.runRecurring(c.deleteRule(s, rule.id), '2030-01-01').entries.length, s.entries.length);
});

test('categorie: eliminarne una usata sposta voci e ricorrenze in Altro', () => {
  let s = c.addCategory(c.newState('2026-12-01'), 'out', '  Animali ');
  const id = s.categories.find((x) => x.name === 'Animali').id;
  s = c.addEntry(s, entry({ cat: id }), true, '2026-12-10');
  s = c.deleteCategory(s, id);
  assert.equal(s.entries[0].cat, 'altro-out');
  assert.equal(s.recurring[0].cat, 'altro-out');
  c.parseState(JSON.stringify(s));
});

test('categorie: nomi e limiti non validi rifiutati', () => {
  const s = c.newState('2026-12-01');
  for (const name of ['', '  ', 'casa', 'x'.repeat(31)]) assert.throws(() => c.addCategory(s, 'out', name), Error, name);
  assert.throws(() => c.renameCategory(s, s.categories[0].id, 'Casa'));
  assert.equal(c.renameCategory(s, s.categories[0].id, 'Cibo').categories[0].name, 'Cibo');
  assert.throws(() => c.setLimit(s, s.categories[0].id, '-3'));
  assert.equal(c.setLimit(s, s.categories[0].id, '200').categories[0].limit, 20000);
  assert.equal(c.setLimit(s, s.categories[0].id, '').categories[0].limit, null);
});

test('riepilogo: totali esatti, confronto sugli stessi giorni, mese vuoto', () => {
  let s = c.newState('2026-11-01');
  for (const e of [
    entry({ date: '2026-11-05', cents: 3000 }), entry({ date: '2026-11-28', cents: 9000 }),
    entry({ cents: 10 }), entry({ cents: 20, cat: s.categories[0].id }), entry({ type: 'in', cat: 'altro-in', cents: 100000 }),
  ]) s = c.addEntry(s, e, false, '2026-12-23');
  const dec = c.summary(s, '2026-12', '2026-12-23');
  assert.deepEqual([dec.income, dec.spent, dec.balance], [100000, 30, 99970]);
  assert.deepEqual(dec.comparison, { diff: 30 - 3000, untilDay: 23 });
  assert.deepEqual(dec.byCategory.map((r) => r.cents), [20, 10]);
  assert.deepEqual(c.summary(s, '2026-12', '2027-01-02').comparison, { diff: 30 - 12000, untilDay: null });
  const empty = c.summary(s, '2025-01', '2026-12-23');
  assert.deepEqual([empty.balance, empty.entries.length, empty.comparison], [0, 0, null]);
});

test('backup: andata e ritorno identici', () => {
  let s = c.addEntry(c.newState('2026-12-01'), entry({ note: 'caffè; "bar" 🍰' }), true, '2026-12-23');
  s = c.setLimit(s, s.categories[1].id, '99,90');
  assert.deepEqual(c.parseState(JSON.stringify(s)), s);
});

test('backup: file non validi rifiutati', () => {
  const good = c.addEntry(c.newState('2026-12-01'), entry(), true, '2026-12-23');
  const broken = (change) => { const s = structuredClone(good); change(s); return JSON.stringify(s); };
  const bad = [
    '', 'ciao', 'null', '[]', '{}', '{"version":2}',
    broken((s) => { s.entries[0].cents = 1.5; }), broken((s) => { s.entries[0].cents = '10'; }),
    broken((s) => { s.entries[0].date = '2026-02-30'; }), broken((s) => { s.entries[0].cat = 'manca'; }),
    broken((s) => { s.entries[0].type = 'in'; }), broken((s) => { s.entries[0].note = null; }),
    broken((s) => { s.entries.push(s.entries[0]); }), broken((s) => { s.entries.push(null); }),
    broken((s) => { s.recurring[0].next = 'mai'; }), broken((s) => { s.recurring[0].day = 0; }),
    broken((s) => { s.lang = 'fr'; }), broken((s) => { s.categories[0].icon = 'toString'; }), broken((s) => { s.lang = ['it']; }),
    broken((s) => { s.categories = s.categories.filter((x) => x.id !== 'altro-in'); }),
  ];
  for (const text of bad) assert.throws(() => c.parseState(text), /backup valido/, text.slice(0, 40));
});

test('promemoria di backup dopo 30 giorni', () => {
  const empty = c.newState('2026-11-01');
  assert.ok(!c.backupDue(empty, '2027-11-01'));
  const s = c.addEntry(empty, entry(), false, '2026-11-01');
  assert.ok(!c.backupDue(s, '2026-12-01'));
  assert.ok(c.backupDue(s, '2026-12-02'));
  assert.ok(!c.backupDue({ ...s, lastBackup: '2026-12-02' }, '2026-12-23'));
});

test('CSV per Excel italiano, senza formule eseguibili', () => {
  let s = c.addEntry(c.newState('2026-12-01'), entry({ cents: 123456, note: '=1+1;"x"' }), false, '2026-12-23');
  s = c.addEntry(s, entry({ type: 'in', cat: 'altro-in', cents: 5, date: '2026-12-01' }), false, '2026-12-23');
  assert.equal(c.toCsv(s), '\uFEFFData;Tipo;Categoria;Importo;Nota;Totale in comune\r\n01/12/2026;Entrata;"Altro";0,05;"";\r\n10/12/2026;Spesa;"Altro";-1234,56;"\'=1+1;""x""";\r\n');
});

test('in comune: conta la metà, anche nelle ricorrenze, nel backup e nel CSV', () => {
  assert.deepEqual([c.half(5000), c.half(1001), c.half(1)], [2500, 501, 1]);
  const shared = entry({ cents: 501, total: 1001, date: '2026-11-10' });
  let s = c.addEntry(c.newState('2026-11-01'), shared, true, '2026-12-23');
  assert.deepEqual(s.entries.map((e) => [e.cents, e.total]), [[501, 1001], [501, 1001]]);
  assert.equal(c.summary(s, '2026-12', '2026-12-23').spent, 501);
  assert.deepEqual(c.parseState(JSON.stringify(s)), s);
  assert.match(c.toCsv(s), /;-5,01;"";-10,01\r\n/);
  s = c.updateRule(s, { ...s.recurring[0], cents: 1001, total: null, date: '2027-01-10' });
  assert.equal(c.runRecurring(s, '2027-01-10').entries.at(-1).total, null);
  for (const change of [{ cents: 500 }, { total: -1 }, { type: 'in', cat: 'altro-in' }]) {
    const bad = structuredClone(s);
    Object.assign(bad.entries[0], change);
    assert.throws(() => c.parseState(JSON.stringify(bad)), /backup valido/);
  }
});

test('lingue: stesse chiavi, stessi parametri, nessun testo vuoto', () => {
  const shape = (v) => (typeof v === 'function' ? `f${v.length}` : Array.isArray(v) ? v.map(shape) : typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k])])) : typeof v);
  for (const texts of Object.values(LANGS)) {
    assert.deepEqual(Object.keys(texts.icons), Object.keys(CATEGORY_ICONS));
    assert.deepEqual(shape(texts), shape(LANGS.it), texts.name);
    assert.ok(!Object.values(texts).flat().includes(''));
    for (const names of Object.values(texts.defaults)) assert.ok(names.every((n) => n.length <= c.MAX_NAME) && new Set(names).size === names.length);
  }
  assert.deepEqual([pickLang(['fr-FR', 'es-MX', 'en-US']), pickLang(['EN']), pickLang(['de']), pickLang([])], ['es', 'en', 'it', 'it']);
});

test('lingue: importi scritti e mostrati nel formato giusto', () => {
  const plain = (cents) => c.formatCents(cents).replace(/\s/g, ' ');
  assert.equal(plain(123450), '1.234,50 €');
  useLang('es');
  assert.equal(plain(123450), '1.234,50 €');
  assert.equal(c.parseCents('1.234,50'), 123450);
  useLang('en');
  assert.equal(plain(123450), '€1,234.50');
  assert.deepEqual(['12.50', '12,50', '1,234', '1,234.5', '1.234', '1.234,50'].map(c.parseCents), [1250, 1250, 123400, 123450, null, null]);
  for (const code of Object.keys(LANGS)) { useLang(code); assert.equal(c.parseCents(c.plainCents(123456)), 123456); }
});

test('lingue: il cambio traduce solo le categorie iniziali e non perde nulla', () => {
  let s = c.addCategory(c.newState('2026-12-01'), 'out', 'Gatto');
  s = c.addCategory(s, 'out', 'Health');
  s = c.renameCategory(s, s.categories.find((x) => x.name === 'Casa').id, 'Affitto');
  s = c.addEntry(s, entry({ note: 'Casa' }), true, '2026-12-23');
  const en = c.changeLanguage(s, 'en');
  // "Salute" resta così: "Health" esiste già.
  assert.deepEqual(en.categories.map((x) => x.name), ['Groceries', 'Affitto', 'Transport', 'Restaurants', 'Salute', 'Leisure', 'Gatto', 'Health', 'Other', 'Salary', 'Gifts', 'Refunds', 'Other']);
  assert.deepEqual([en.entries, en.recurring], [s.entries, s.recurring]);
  assert.deepEqual(c.parseState(JSON.stringify(en)), en);
  const fresh = c.newState('2026-12-01');
  assert.deepEqual(c.changeLanguage(c.changeLanguage(c.changeLanguage(fresh, 'en'), 'es'), 'it'), fresh);
});

test('lingue: i dati salvati prima della scelta sono in italiano', () => {
  const { lang, ...old } = c.newState('2026-12-01');
  assert.equal(c.parseState(JSON.stringify(old)).lang, 'it');
});

test('lingue: il CSV traduce le intestazioni, i numeri restano nel formato italiano', () => {
  useLang('en');
  const s = c.addEntry(c.newState('2026-12-01'), entry({ cents: 123456 }), false, '2026-12-23');
  assert.equal(c.toCsv(s), '\uFEFFDate;Type;Category;Amount;Note;Shared total\r\n10/12/2026;Expense;"Other";-1234,56;"";\r\n');
});

test('lingue: confronto col mese prima, anche il primo giorno', () => {
  assert.equal(LANGS.it.comparison('5 €', false, 'aprile', null), 'Hai speso 5 € in meno rispetto ad aprile.');
  assert.equal(LANGS.it.comparison(0, false, 'maggio', 1), 'Hai speso quanto nel primo giorno di maggio.');
  assert.equal(LANGS.en.comparison('€5', true, 'April', 3), 'You spent €5 more than in the first 3 days of April.');
  assert.equal(LANGS.es.comparison('5 €', true, 'abril', 1), 'Has gastado 5 € más que el primer día de abril.');
});

test('icone: i dati salvati prima le ricevono dal nome, le altre categorie una generica', () => {
  let s = c.addCategory(c.changeLanguage(c.newState('2026-12-01'), 'es'), 'out', 'Gato');
  s = c.renameCategory(s, 'altro-out', 'Varie');
  const icons = c.newState('2026-12-01').categories.map((x) => x.icon);
  const old = { ...s, categories: s.categories.map(({ icon, ...x }) => x) };
  assert.deepEqual(c.parseState(JSON.stringify(old)).categories.map((x) => x.icon), icons.toSpliced(6, 0, 'tag'));
  s = c.setIcon(s, s.categories[0].id, 'car');
  assert.deepEqual(c.parseState(JSON.stringify(s)), s);
});

test('andamento: mesi, somma dei saldi e media dei soli mesi completi', () => {
  let s = c.newState('2026-10-01');
  assert.deepEqual(c.trend(s, 6, '2026-12-23'), { months: [{ month: '2026-12', income: 0, spent: 0, balance: 0, saved: 0 }], average: null, byCategory: [] });
  for (const e of [
    entry({ type: 'in', cat: 'altro-in', cents: 5000, date: '2026-10-02' }), entry({ cents: 2000, date: '2026-10-31' }),
    entry({ cents: 1001, date: '2026-12-01' }), entry({ cents: 700, date: '2027-01-01' }),
  ]) s = c.addEntry(s, e, false, '2026-12-23');
  const t = c.trend(s, 6, '2026-12-23');
  assert.deepEqual(t.months.map((m) => [m.month, m.income, m.spent, m.balance, m.saved]),
    [['2026-10', 5000, 2000, 3000, 3000], ['2026-11', 0, 0, 0, 3000], ['2026-12', 0, 1001, -1001, 1999]]);
  assert.equal(t.average, 1500);
  assert.deepEqual(t.byCategory.map((r) => r.cents), [3001]);
  // Con un periodo più corto dei dati si parte dal primo mese del periodo, da zero.
  assert.deepEqual(c.trend(s, 2, '2026-12-23').months.map((m) => m.saved), [0, -1001]);
});

test('andamento: passo degli assi tondo, al più quattro tacche', () => {
  assert.deepEqual([100, 400, 401, 185000, 999999999].map(c.axisStep), [50, 100, 200, 50000, 500000000]);
});

test('spesa in comune inviata: andata e ritorno, categoria in un\'altra lingua, testi non validi', () => {
  let s = c.newState('2026-12-01');
  const spesa = s.categories.find((x) => x.name === 'Spesa').id;
  s = c.addEntry(s, entry({ total: 1001, cents: 501, cat: spesa, note: 'Caffè *2* _e_ 🍕 #spese1:' }), false, '2026-12-23');
  const code = c.encodeShared(s, s.entries[0], true);
  assert.doesNotMatch(code, /[*_~`\s]/);
  const want = { id: s.entries[0].id, total: 1001, cat: spesa, date: '2026-12-10', note: 'Caffè *2* _e_ 🍕 #spese1:', repeat: true };
  assert.deepEqual(c.decodeShared(s, `[23/12] Io: ciao\n${code}\ngrazie ${code}`), [want, want]);

  useLang('en');
  const other = c.newState('2026-12-01');
  assert.equal(c.decodeShared(other, code)[0].cat, other.categories.find((x) => x.name === 'Groceries').id);
  const without = { ...other, categories: other.categories.filter((x) => x.name !== 'Groceries') };
  assert.equal(c.decodeShared(without, code)[0].cat, null);

  const make = (over) => `#spese1:${Buffer.from(JSON.stringify({ ...want, note: '', ...over })).toString('base64')}`;
  assert.equal(c.decodeShared(s, make({})).length, 1);
  for (const over of [{ total: 0 }, { total: 1.5 }, { total: '5' }, { total: 1e12 }, { date: '2026-02-30' }, { note: 'x'.repeat(101) }, { note: null }, { cat: 3 }, { id: '' }, { id: '<b>' }, { repeat: 1 }]) {
    assert.deepEqual(c.decodeShared(s, make(over)), [], JSON.stringify(over));
  }
  for (const text of ['', 'ciao', '#spese1:', '#spese1:abc', '#spese1:bnVsbA==']) assert.deepEqual(c.decodeShared(s, text), [], text);
  // L'id di chi invia resta, quindi la seconda volta si riconosce.
  assert.equal(c.addEntry(s, { ...entry(), id: 'abc' }, false, '2026-12-23').entries[1].id, 'abc');
});
