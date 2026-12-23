import * as core from './core.js';

const KEY = 'spese';
const main = document.getElementById('main');
const tabs = document.getElementById('tabs');
const toastEl = document.getElementById('toast');

let state = null; // null: i dati salvati non sono leggibili
let view = 'add';
let day = core.today();
let month = core.monthOf(day);
let form = blankForm();

// --- Strumenti ---------------------------------------------------------------

/** Crea un elemento; i testi passano sempre da nodi di testo, mai da HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const button = (cls, text, onclick, props) => h('button', { type: 'button', class: cls, onclick, ...props }, text);
const money = (cents) => h('span', { class: 'num' }, core.formatCents(cents));
const signed = (e) => h('span', { class: e.type === 'in' ? 'num income' : 'num' }, (e.type === 'in' ? '+' : '') + core.formatCents(e.cents));
const sharedText = (e) => e.total && `In comune, totale ${core.formatCents(e.total)}`;
const catName = (id) => state.categories.find((c) => c.id === id).name;
const toDate = (date) => new Date(`${date}T12:00`);
const longDate = (date) => toDate(date).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
const monthName = (m) => toDate(`${m}-01`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });

let toastTimer;
function toast(text) {
  clearTimeout(toastTimer);
  toastEl.textContent = text;
  toastTimer = setTimeout(() => { toastEl.textContent = ''; }, 4000);
}

/** Salva e poi aggiorna lo stato: se il salvataggio fallisce, sullo schermo restano i dati realmente salvati. */
function commit(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    toast('Modifica non salvata: la memoria del telefono è piena o bloccata.');
    return false;
  }
  state = next;
  return true;
}

function load() {
  try {
    const saved = localStorage.getItem(KEY);
    state = saved === null ? core.newState(core.today()) : core.parseState(saved);
  } catch {
    state = null;
    return;
  }
  const next = core.runRecurring(state, core.today());
  if (next !== state) commit(next);
}

function show(next) {
  view = next;
  render();
  window.scrollTo(0, 0);
  main.querySelector('h1').focus();
}

// --- Aggiungi e modifica -----------------------------------------------------

function blankForm() {
  return { mode: 'new', type: 'out', amount: '', cat: null, date: core.today(), note: '', repeat: false, shared: false };
}

function edit(mode, item, date) {
  form = { mode, id: item.id, type: item.type, amount: core.plainCents(item.total ?? item.cents), cat: item.cat, date, note: item.note, repeat: false, shared: item.total !== null };
  show('add');
}

function closeForm() {
  const back = { new: 'add', entry: 'month', rule: 'settings' }[form.mode];
  form = blankForm();
  show(back);
}

function submitForm(event) {
  event.preventDefault();
  const amount = core.parseCents(form.amount);
  const errors = {
    amount: amount === null && 'Scrivi un importo maggiore di zero, per esempio 12,50.',
    cat: !state.categories.some((c) => c.id === form.cat && c.type === form.type) && 'Scegli una categoria.',
    date: !core.isDate(form.date) ? 'Scegli una data valida.'
      : form.mode === 'rule' && form.date <= core.today() && 'La prossima data deve essere futura.',
  };
  for (const [name, text] of Object.entries(errors)) document.getElementById(`${name}-error`).textContent = text || '';
  const wrong = Object.keys(errors).find((name) => errors[name]);
  if (wrong) {
    main.querySelector(`[name=${wrong}]`).focus();
    return;
  }

  const { mode, id, type, cat, date, repeat } = form;
  const total = form.shared && type === 'out' ? amount : null;
  const cents = total ? core.half(total) : amount;
  const entry = { id, type, cents, total, cat, date, note: form.note.trim() };
  const next = mode === 'new' ? core.addEntry(state, entry, repeat, core.today())
    : mode === 'entry' ? core.updateEntry(state, entry) : core.updateRule(state, entry);
  if (!commit(next)) return;

  if (mode !== 'rule') month = core.monthOf(date);
  let message = mode === 'new' ? `${type === 'out' ? 'Spesa' : 'Entrata'} salvata: ${core.formatCents(cents)}${total ? ' (la tua parte)' : ''}, ${catName(cat)}.` : 'Modifica salvata.';
  if (mode !== 'rule' && type === 'out') {
    const row = core.summary(state, month, core.today()).byCategory.find((r) => r.cat.id === cat);
    if (row?.cat.limit && row.cents > row.cat.limit) message += ` Limite superato di ${core.formatCents(row.cents - row.cat.limit)}.`;
  }
  closeForm();
  toast(message);
}

function removeItem() {
  const { mode, id } = form;
  const question = mode === 'entry' ? 'Eliminare questa voce?' : 'Interrompere questa voce ricorrente? Le voci già create restano.';
  if (!confirm(question)) return;
  if (!commit(mode === 'entry' ? core.deleteEntry(state, id) : core.deleteRule(state, id))) return;
  closeForm();
  toast(mode === 'entry' ? 'Voce eliminata.' : 'Voce ricorrente interrotta.');
}

function viewAdd() {
  const { mode } = form;
  const title = { new: 'Aggiungi', entry: 'Modifica voce', rule: 'Voce ricorrente' }[mode];
  const bind = (name) => ({ name, id: name, value: form[name], 'aria-describedby': `${name}-error`, oninput: (e) => { form[name] = e.target.value; } });
  const error = (name) => h('p', { class: 'error', id: `${name}-error`, role: 'alert' });
  const choice = (name, value, label, onchange) =>
    h('label', { class: 'choice' }, h('input', { type: 'radio', name, value, checked: form[name] === value, onchange }), label);
  const share = h('p', { class: 'muted', id: 'share', role: 'status' });
  const showShare = () => {
    const total = core.parseCents(form.amount);
    share.textContent = !form.shared ? '' : total ? `La tua parte: ${core.formatCents(core.half(total))}` : 'Scrivi il totale: conta solo la tua metà.';
  };
  showShare();
  const setType = (e) => {
    form.type = e.target.value;
    form.cat = null;
    render();
    main.querySelector('[name=type]:checked').focus();
  };

  return [
    h('h1', { tabindex: -1 }, title),
    h('form', { onsubmit: submitForm, novalidate: true },
      h('fieldset', { class: 'type', 'aria-label': 'Tipo' }, choice('type', 'out', 'Spesa', setType), choice('type', 'in', 'Entrata', setType)),
      h('div', {},
        h('label', { class: 'field amount' }, h('span', {}, 'Importo'), h('input', { ...bind('amount'), oninput: (e) => { form.amount = e.target.value; showShare(); }, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' }), h('b', { 'aria-hidden': 'true' }, '€')),
        error('amount'),
        form.type === 'out' && [
          h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'shared', checked: form.shared, onchange: (e) => { form.shared = e.target.checked; showShare(); } }), 'In comune'),
          share]),
      h('div', {},
        h('fieldset', { 'aria-describedby': 'cat-error' }, h('legend', {}, 'Categoria'),
          h('div', { class: 'cats' }, state.categories.filter((c) => c.type === form.type).map((c) => choice('cat', c.id, c.name, () => { form.cat = c.id; })))),
        error('cat')),
      h('div', {},
        h('label', { class: 'field' }, h('span', {}, mode === 'rule' ? 'Prossima data' : 'Data'), h('input', { ...bind('date'), type: 'date' })),
        error('date')),
      h('label', { class: 'field' }, h('span', {}, 'Nota (facoltativa)'), h('input', { ...bind('note'), 'aria-describedby': null, maxlength: core.MAX_NOTE, autocomplete: 'off' })),
      mode === 'new' && h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'repeat', checked: form.repeat, onchange: (e) => { form.repeat = e.target.checked; } }), 'Ripeti ogni mese'),
      h('button', { class: 'primary save' }, mode === 'new' ? 'Salva' : 'Salva modifiche'),
      mode !== 'new' && h('div', { class: 'stack' },
        button('secondary', 'Annulla', closeForm),
        button('danger', mode === 'entry' ? 'Elimina voce' : 'Interrompi', removeItem)),
    ),
  ];
}

// --- Mese --------------------------------------------------------------------

function comparisonText({ diff, untilDay }) {
  const before = monthName(core.addMonths(month, -1)).split(' ')[0];
  if (diff === 0) return `Hai speso quanto ${untilDay ? `nei primi ${untilDay} giorni di ${before}` : `a ${before}`}.`;
  return `Hai speso ${core.formatCents(Math.abs(diff))} ${diff > 0 ? 'in più' : 'in meno'} rispetto ${untilDay ? `ai primi ${untilDay} giorni di ${before}` : `a ${before}`}.`;
}

function categoryBar({ cat, cents }, spent, max) {
  const bar = h('div', { class: 'bar', 'aria-hidden': 'true' });
  bar.style.width = `${(cents / max) * 100}%`;
  const over = cat.limit && cents - cat.limit;
  return h('li', {},
    h('div', { class: 'line' }, h('span', {}, cat.name), h('span', {}, money(cents), h('span', { class: 'muted num' }, ` ${Math.round((cents / spent) * 100)}%`))),
    bar,
    cat.limit && (over > 0
      ? h('p', { class: 'error' }, `Limite di ${core.formatCents(cat.limit)} superato di ${core.formatCents(over)}`)
      : h('p', { class: 'muted' }, `Limite ${core.formatCents(cat.limit)}, restano ${core.formatCents(-over)}`)));
}

function viewMonth() {
  const { entries, income, spent, balance, comparison, byCategory } = core.summary(state, month, core.today());
  const go = (n) => () => { month = core.addMonths(month, n); render(); main.querySelector(`[data-go="${n}"]`).focus(); };
  const list = [];
  for (const [i, e] of entries.entries()) {
    if (e.date !== entries[i - 1]?.date) {
      list.push(h('h3', {}, toDate(e.date).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })), h('ul', { class: 'list' }));
    }
    list.at(-1).append(h('li', {}, button('row', [h('span', {}, catName(e.cat), e.note && h('small', {}, e.note), e.total && h('small', {}, sharedText(e))), signed(e)], () => edit('entry', e, e.date))));
  }
  return [
    h('div', { class: 'monthbar' },
      button('', '‹', go(-1), { 'aria-label': 'Mese precedente', 'data-go': -1 }),
      h('h1', { tabindex: -1 }, monthName(month)),
      button('', '›', go(1), { 'aria-label': 'Mese successivo', 'data-go': 1 })),
    h('p', { class: 'balance' }, h('span', { class: 'muted' }, 'Saldo del mese'), h('strong', { class: 'num', id: 'balance' }, core.formatCents(balance))),
    h('dl', { class: 'totals' },
      h('div', {}, h('dt', {}, 'Entrate'), h('dd', { id: 'income' }, money(income))),
      h('div', {}, h('dt', {}, 'Uscite'), h('dd', { id: 'spent' }, money(spent)))),
    comparison && h('p', { class: 'muted', id: 'comparison' }, comparisonText(comparison)),
    byCategory.length > 0 && [h('h2', {}, 'Uscite per categoria'), h('ul', { class: 'bars' }, byCategory.map((r) => categoryBar(r, spent, byCategory[0].cents)))],
    h('h2', {}, 'Movimenti'),
    entries.length ? list : h('p', { class: 'muted' }, 'Nessuna voce in questo mese.'),
  ].flat();
}

// --- Impostazioni ------------------------------------------------------------

function categoryRow(cat) {
  // Salvare senza ridisegnare: altrimenti il campo toccato subito dopo perderebbe il fuoco.
  const save = (update, current) => (e) => {
    try {
      commit(update(e.target.value));
    } catch (err) {
      toast(err.message);
    }
    e.target.value = current(state.categories.find((c) => c.id === cat.id));
  };
  const limitText = (c) => (c.limit ? core.plainCents(c.limit) : '');
  const remove = () => {
    const { name } = state.categories.find((c) => c.id === cat.id);
    const fallback = state.categories.find((c) => c.type === cat.type && core.isFallback(c)).name;
    if (!confirm(`Eliminare "${name}"? Le sue voci passano a "${fallback}".`)) return;
    if (commit(core.deleteCategory(state, cat.id))) { render(); toast('Categoria eliminata.'); }
  };
  return h('li', { class: `cat-row ${cat.type}` },
    h('input', { value: cat.name, maxlength: core.MAX_NAME, 'aria-label': `Nome della categoria ${cat.name}`, onchange: save((v) => core.renameCategory(state, cat.id, v), (c) => c.name) }),
    cat.type === 'out' && h('input', { value: limitText(cat), inputmode: 'decimal', placeholder: 'nessuno', 'aria-label': `Limite mensile per ${cat.name}`, onchange: save((v) => core.setLimit(state, cat.id, v), limitText) }),
    !core.isFallback(cat) && button('', '×', remove, { 'aria-label': `Elimina ${cat.name}` }));
}

function categorySection(type, title) {
  const add = (e) => {
    e.preventDefault();
    try {
      if (commit(core.addCategory(state, type, e.target.elements.name.value))) { render(); toast('Categoria aggiunta.'); }
    } catch (err) {
      e.target.querySelector('.error').textContent = err.message;
    }
  };
  return [
    h('h2', {}, title),
    type === 'out' && h('div', { class: 'cat-row cat-head', 'aria-hidden': 'true' }, h('span', {}, 'Nome'), h('span', {}, 'Limite al mese')),
    h('ul', {}, state.categories.filter((c) => c.type === type).map(categoryRow)),
    h('form', { class: 'add-cat', onsubmit: add, novalidate: true },
      h('input', { name: 'name', maxlength: core.MAX_NAME, placeholder: 'Nuova categoria', 'aria-label': `Nuova categoria, ${title.toLowerCase()}`, autocomplete: 'off' }),
      h('button', { class: 'secondary' }, 'Aggiungi'),
      h('p', { class: 'error', role: 'alert' })),
  ];
}

/** Apre il foglio di condivisione, o scarica il file dove non esiste. False se l'utente annulla. */
async function sendFile(name, type, text) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (err) {
      if (err.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

async function backup() {
  const date = core.today();
  if (!await sendFile(`spese-backup-${date}.json`, 'application/json', JSON.stringify({ ...state, lastBackup: date }))) return;
  if (commit({ ...state, lastBackup: date })) { render(); toast('Backup creato.'); }
}

async function restore(e) {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  let next;
  try {
    next = core.parseState(await file.text());
  } catch {
    toast('Il file non è un backup valido di $pe$e. I tuoi dati non sono cambiati.');
    return;
  }
  const count = (n) => (n === 1 ? '1 voce' : `${n} voci`);
  const now = state ? `Ora ci sono ${count(state.entries.length)}: verranno sostituite.` : 'I dati illeggibili verranno sostituiti.';
  if (!confirm(`Ripristinare il backup con ${count(next.entries.length)}? ${now}`)) return;
  if (!commit(core.runRecurring(next, core.today()))) return;
  form = blankForm();
  show('month');
  toast('Backup ripristinato.');
}

function restoreButton() {
  const input = h('input', { type: 'file', hidden: true, id: 'restore', onchange: restore });
  return [input, button('secondary', 'Ripristina un backup', () => input.click())];
}

function viewSettings() {
  return [
    h('h1', { tabindex: -1 }, 'Impostazioni'),
    h('h2', {}, 'I tuoi dati'),
    h('div', { class: 'stack' },
      h('p', { class: 'muted' }, 'Restano solo su questo telefono. Se lo perdi, li recuperi soltanto da un backup.'),
      h('p', { id: 'last-backup' }, state.lastBackup ? `Ultimo backup: ${longDate(state.lastBackup)}` : 'Nessun backup finora'),
      button('primary', 'Fai un backup', backup),
      restoreButton(),
      button('secondary', 'Esporta per Excel', () => sendFile(`spese-${core.today()}.csv`, 'text/csv', core.toCsv(state)))),
    h('h2', {}, 'Voci ricorrenti'),
    state.recurring.length
      ? h('ul', { class: 'list' }, state.recurring.map((r) => h('li', {}, button('row',
        [h('span', {}, catName(r.cat), h('small', {}, `${r.note ? `${r.note}, p` : 'P'}rossima il ${longDate(core.nextDate(r))}`), r.total && h('small', {}, sharedText(r))), signed(r)],
        () => edit('rule', r, core.nextDate(r))))))
      : h('p', { class: 'muted' }, 'Per crearne una, attiva "Ripeti ogni mese" quando aggiungi una voce.'),
    categorySection('out', 'Categorie di spesa'),
    categorySection('in', 'Categorie di entrata'),
  ].flat();
}

// --- Schermate speciali e avvio ----------------------------------------------

function viewInstall() {
  return [h('div', { class: 'install' },
    h('img', { src: 'icon-180.png', alt: '' }),
    h('h1', { tabindex: -1 }, 'Metti $pe$e nella schermata Home'),
    h('ol', {},
      h('li', {}, 'Tocca Condividi. In Safari può trovarsi nel menu con i tre puntini.'),
      h('li', {}, 'Scegli "Aggiungi alla schermata Home". Se vedi l\'opzione per aprirla come app web, lasciala attiva.'),
      h('li', {}, 'Apri $pe$e dalla nuova icona.')),
    h('p', { class: 'muted' }, 'I dati restano sul tuo telefono: nessun account, niente viene inviato.'))];
}

function viewBroken() {
  return [h('h1', { tabindex: -1 }, 'Non riesco a leggere i dati salvati'),
    h('div', { class: 'stack' },
      h('p', {}, 'Non ho modificato nulla. Salva una copia dei dati così come sono, poi ripristina il tuo ultimo backup.'),
      button('primary', 'Salva una copia', () => {
        try { sendFile('spese-dati-illeggibili.txt', 'text/plain', localStorage.getItem(KEY)); } catch { toast('La memoria del browser è bloccata.'); }
      }),
      restoreButton())];
}

function render() {
  tabs.hidden = !state;
  for (const b of tabs.children) b.dataset.view === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (!state) return main.replaceChildren(...viewBroken());
  const due = form.mode === 'new' && core.backupDue(state, core.today()) && h('div', { class: 'notice' },
    h('p', {}, state.lastBackup ? `L'ultimo backup è del ${longDate(state.lastBackup)}.` : 'Non hai ancora fatto un backup.'),
    button('', 'Fai un backup ora', backup));
  const content = { add: viewAdd, month: viewMonth, settings: viewSettings }[view]();
  main.replaceChildren(...[due, ...content].flat().filter(Boolean));
}

function start() {
  navigator.serviceWorker?.register('sw.js');
  // Su iPhone Safari e l'app nella Home hanno archivi separati: qui si installa soltanto, per non inserire dati nel posto sbagliato.
  if (navigator.standalone === false && navigator.maxTouchPoints > 0) {
    main.replaceChildren(...viewInstall());
    return;
  }
  navigator.storage?.persist?.();
  load();
  render();

  tabs.addEventListener('click', (e) => {
    const next = e.target.closest('button')?.dataset.view;
    if (!next) return;
    if (form.mode !== 'new') form = blankForm();
    show(next);
    // Dentro il tocco, così iPhone apre subito la tastiera numerica.
    if (next === 'add') main.querySelector('[name=amount]').focus();
  });
  addEventListener('storage', (e) => { if (e.key === KEY) { load(); render(); } });
  // L'app resta aperta per giorni: al ritorno in un nuovo giorno servono la data di oggi e le ricorrenze scadute.
  document.addEventListener('visibilitychange', () => {
    const date = core.today();
    if (document.hidden || !state || date === day) return;
    const next = core.runRecurring(state, date);
    if (next !== state) commit(next);
    if (form.mode === 'new' && !form.amount && form.date === day) form.date = date;
    day = date;
    month = core.monthOf(date);
    render();
  });
}

start();
