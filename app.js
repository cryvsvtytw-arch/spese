import * as core from './core.js';
import { CATEGORY_ICONS, UI_ICONS } from './icons.js';
import { LANGS, lang, pickLang, tr, useLang } from './i18n.js';

const KEY = 'spese';
const main = document.getElementById('main');
const tabs = document.getElementById('tabs');
const toastEl = document.getElementById('toast');

let state = null; // null: i dati salvati non sono leggibili
let view = 'add';
let day = core.today();
let month = core.monthOf(day);
let period = 6;
let picked = null; // mese scelto nel grafico; null: quello in corso
let pasting = null; // campo per incollare a mano una spesa ricevuta: null se chiuso, altrimenti il messaggio d'errore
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

const button = (cls, text, onclick, props) => h('button', { type: 'button', class: cls, onclick, ...props }, ...[text].flat());
const money = (cents) => h('span', { class: 'num' }, core.formatCents(cents));
/** La cifra in evidenza di un riquadro, più piccola se è lunga. */
const headline = (id, cents) => h('strong', { class: core.formatCents(cents).length > 11 ? 'num long' : 'num', id }, core.formatCents(cents));
const signed = (e) => h('span', { class: e.type === 'in' ? 'num income' : 'num' }, (e.type === 'in' ? '+' : '') + core.formatCents(e.cents));
const sharedText = (e) => e.total && tr.sharedTotal(core.formatCents(e.total));
const catOf = (id) => state.categories.find((c) => c.id === id);
const catName = (id) => catOf(id).name;

/** Icona da icons.js: è testo nostro, mai dell'utente, quindi può passare da innerHTML. */
function svg(markup) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = markup;
  return el;
}
const icon = (name) => svg(UI_ICONS[name]);
const badge = (name) => h('span', { class: 'badge', 'data-hue': CATEGORY_ICONS[name][0] }, svg(CATEGORY_ICONS[name][1]));
/** Due metà sovrapposte, che si separano quando la spesa è in comune. */
const coin = () => h('span', { class: 'coin', 'aria-hidden': 'true' }, h('i', {}, '€'), h('i', {}, '€'));
const toDate = (date) => new Date(`${date}T12:00`);
const longDate = (date) => toDate(date).toLocaleDateString(tr.locale, { day: 'numeric', month: 'long', year: 'numeric' });
const monthName = (m) => toDate(`${m}-01`).toLocaleDateString(tr.locale, { month: 'long', year: 'numeric' });

let toastTimer;
/** `action` è un pulsante: resta più a lungo, per dare il tempo di toccarlo. */
function toast(text, mark, action) {
  clearTimeout(toastTimer);
  toastEl.replaceChildren(...(mark ? [mark] : []), h('span', {}, text), ...(action ? [action] : []));
  toastTimer = setTimeout(() => { toastEl.textContent = ''; }, action ? 10000 : 4000);
}

function setLang(code) {
  useLang(code);
  document.documentElement.lang = code;
}

/** Salva e poi aggiorna lo stato: se il salvataggio fallisce, sullo schermo restano i dati realmente salvati. */
function commit(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    toast(tr.notSaved);
    return false;
  }
  state = next;
  setLang(state.lang);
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
  setLang(state.lang);
  const next = core.runRecurring(state, core.today());
  if (next !== state) commit(next);
}

function show(next, enter) {
  // Le sezioni stanno in fila come nella barra: si entra dal lato da cui si arriva.
  const order = [...tabs.children].map((b) => b.dataset.view);
  const step = order.indexOf(next) - order.indexOf(view);
  view = next;
  pasting = null;
  render(enter ?? (step > 0 ? 'forward' : step < 0 ? 'back' : 'rise'));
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
    amount: amount === null && tr.badAmount,
    cat: !state.categories.some((c) => c.id === form.cat && c.type === form.type) && tr.noCategory,
    date: !core.isDate(form.date) ? tr.badDate
      : form.mode === 'rule' && form.date <= core.today() && tr.pastDate,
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
  const before = state.entries.length;
  if (!commit(next)) return;

  if (mode !== 'rule') month = core.monthOf(date);
  let message = mode === 'new' ? tr.saved(type === 'out', core.formatCents(cents), total, catName(cat)) : tr.changed;
  if (mode !== 'rule' && type === 'out') {
    const row = core.summary(state, month, core.today()).byCategory.find((r) => r.cat.id === cat);
    if (row?.cat.limit && row.cents > row.cat.limit) message += ` ${tr.overBy(core.formatCents(row.cents - row.cat.limit))}`;
  }
  closeForm();
  // Una spesa appena ricevuta non va rimandata indietro.
  const sent = mode === 'new' && total && !id && next.entries[before];
  toast(message, badge(catOf(cat).icon), sent && button('', [icon('send'), tr.send], () => sendShared(sent, repeat)));
  if (mode === 'new') {
    const save = main.querySelector('.save');
    save.classList.add('done');
    setTimeout(() => save.classList.remove('done'), 1200);
  }
}

async function sendShared(entry, repeat) {
  const text = tr.message(core.formatCents(entry.total), core.formatCents(entry.cents), entry.note, longDate(entry.date), core.encodeShared(state, entry, repeat));
  try {
    if (navigator.share) return await navigator.share({ text });
  } catch (e) {
    if (e.name === 'AbortError') return; // ha chiuso il menu Condividi
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(tr.copied);
  } catch { toast(tr.notCopied); }
}

/** Compila il modulo con la prima spesa non ancora inserita; restituisce l'errore se non ce ne sono. */
function receive(text) {
  const found = core.decodeShared(state, text);
  const fresh = found.find((x) => !state.entries.some((e) => e.id === x.id));
  if (!fresh) return found.length ? tr.alreadyHere : tr.noShared;
  const { total, ...rest } = fresh;
  form = { ...blankForm(), ...rest, amount: core.plainCents(total), shared: true };
  pasting = null;
  render();
  main.querySelector('h1').focus();
  toast(tr.received);
  return '';
}

async function pasteShared() {
  // Se il telefono non lascia leggere gli appunti si incolla a mano.
  const text = await navigator.clipboard?.readText().catch(() => null);
  const error = text ? receive(text) : '';
  if (text && !error) return;
  pasting = error;
  render();
  main.querySelector('[name=paste]').focus();
}

function removeItem() {
  const { mode, id } = form;
  const question = mode === 'entry' ? tr.confirmDelete : tr.confirmStop;
  if (!confirm(question)) return;
  if (!commit(mode === 'entry' ? core.deleteEntry(state, id) : core.deleteRule(state, id))) return;
  closeForm();
  toast(mode === 'entry' ? tr.deleted : tr.stopped);
}

const choice = (name, value, label, checked, onchange) =>
  h('label', { class: 'choice' }, h('input', { type: 'radio', name, value, checked, onchange }), ...[label].flat());

function viewAdd() {
  const { mode } = form;
  const title = { new: tr.add, entry: tr.editEntry, rule: tr.editRule }[mode];
  const bind = (name) => ({ name, id: name, value: form[name], 'aria-describedby': `${name}-error`, oninput: (e) => { form[name] = e.target.value; } });
  const error = (name) => h('p', { class: 'error', id: `${name}-error`, role: 'alert' });
  const share = h('p', { class: 'muted', id: 'share', role: 'status' });
  const showShare = () => {
    const total = core.parseCents(form.amount);
    share.textContent = !form.shared ? '' : total ? tr.yourShare(core.formatCents(core.half(total))) : tr.shareHint;
  };
  showShare();
  const long = (text) => text.length > 7;
  const setType = (e) => {
    form.type = e.target.value;
    form.cat = null;
    sharedBox.hidden = form.type === 'in';
    fillCats();
  };
  const sharedBox = h('div', { class: 'shared', hidden: form.type === 'in' },
    h('label', {}, coin(), h('span', {}, tr.shared), h('input', { type: 'checkbox', class: 'switch', name: 'shared', checked: form.shared, onchange: (e) => { form.shared = e.target.checked; showShare(); } })),
    share);
  const cats = h('div', { class: 'cats' });
  const fillCats = () => cats.replaceChildren(...state.categories.filter((c) => c.type === form.type)
    .map((c) => choice('cat', c.id, [badge(c.icon), h('span', {}, c.name)], form.cat === c.id, () => { form.cat = c.id; })));
  fillCats();

  const sendable = mode === 'entry' && state.entries.find((e) => e.id === form.id && e.total);
  const pasteError = h('p', { class: 'error', id: 'paste-error', role: 'alert' }, pasting);
  return [
    h('div', { class: 'title' }, h('h1', { tabindex: -1 }, title), mode === 'new' && button('', [icon('clipboard-paste'), tr.paste], pasteShared)),
    mode === 'new' && pasting !== null && h('div', { class: 'card paste' },
      h('label', { class: 'field' }, h('span', {}, tr.pasteLabel), h('input', { name: 'paste', autocomplete: 'off', 'aria-describedby': 'paste-error', oninput: (e) => { pasteError.textContent = e.target.value && receive(e.target.value); } })),
      pasteError),
    h('form', { onsubmit: submitForm, novalidate: true },
      h('fieldset', { class: 'type', 'aria-label': tr.type }, choice('type', 'out', tr.expense, form.type === 'out', setType), choice('type', 'in', tr.income, form.type === 'in', setType)),
      h('div', { class: 'card' },
        h('label', { class: 'field amount' }, h('span', {}, tr.amount), h('input', { ...bind('amount'), class: long(form.amount) && 'long', oninput: (e) => { form.amount = e.target.value; e.target.classList.toggle('long', long(form.amount)); showShare(); }, inputmode: 'decimal', autocomplete: 'off', placeholder: core.plainCents(0) }), h('b', { 'aria-hidden': 'true' }, '€')),
        error('amount'),
        sharedBox),
      h('div', {},
        h('fieldset', { 'aria-describedby': 'cat-error' }, h('legend', {}, tr.category),cats),
        error('cat')),
      h('div', {},
        h('label', { class: 'field' }, h('span', {}, mode === 'rule' ? tr.nextDate : tr.date), h('input', { ...bind('date'), type: 'date' })),
        error('date')),
      h('label', { class: 'field' }, h('span', {}, tr.note), h('input', { ...bind('note'), 'aria-describedby': null, maxlength: core.MAX_NOTE, autocomplete: 'off' })),
      mode === 'new' && h('label', { class: 'card toggle' }, icon('repeat'), h('span', {}, tr.repeat), h('input', { type: 'checkbox', class: 'switch', name: 'repeat', checked: form.repeat, onchange: (e) => { form.repeat = e.target.checked; } })),
      h('button', { class: 'primary save' }, h('span', {}, mode === 'new' ? tr.save : tr.saveChanges), icon('check')),
      mode !== 'new' && h('div', { class: 'stack' },
        sendable && button('secondary', [icon('send'), tr.sendShared], () => sendShared(sendable, false)),
        button('secondary', tr.cancel, closeForm),
        button('danger', [icon('trash-2'), mode === 'entry' ? tr.deleteEntry : tr.stopRule], removeItem)),
    ),
  ];
}

// --- Mese --------------------------------------------------------------------

function comparisonText({ diff, untilDay }) {
  const before = monthName(core.addMonths(month, -1)).split(' ')[0];
  return tr.comparison(diff && core.formatCents(Math.abs(diff)), diff > 0, before, untilDay);
}

function categoryBar({ cat, cents }, spent, max) {
  const bar = h('div', { class: 'bar', 'aria-hidden': 'true', 'data-hue': CATEGORY_ICONS[cat.icon][0] });
  bar.style.width = `${(cents / max) * 100}%`;
  const over = cat.limit && cents - cat.limit;
  return h('li', {}, badge(cat.icon), h('div', {},
    h('div', { class: 'line' }, h('span', {}, cat.name), h('span', {}, money(cents), h('span', { class: 'muted num' }, ` ${Math.round((cents / spent) * 100)}%`))),
    bar,
    cat.limit && (over > 0
      ? h('p', { class: 'error' }, tr.limitOver(core.formatCents(cat.limit), core.formatCents(over)))
      : h('p', { class: 'muted' }, tr.limitLeft(core.formatCents(cat.limit), core.formatCents(-over))))));
}

function viewMonth() {
  const { entries, income, spent, balance, comparison, byCategory } = core.summary(state, month, core.today());
  const go = (n) => () => { month = core.addMonths(month, n); render(n > 0 ? 'next' : 'prev'); main.querySelector(`[data-go="${n}"]`).focus(); };
  const used = h('div', { class: 'track', 'aria-hidden': 'true' }, h('i'));
  used.firstChild.style.width = `${Math.min(spent / income, 1) * 100}%`;
  const list = [];
  for (const [i, e] of entries.entries()) {
    if (e.date !== entries[i - 1]?.date) {
      list.push(h('h3', {}, toDate(e.date).toLocaleDateString(tr.locale, { weekday: 'long', day: 'numeric', month: 'long' })), h('ul', { class: 'list card' }));
    }
    list.at(-1).append(h('li', {}, button('row', [badge(catOf(e.cat).icon), h('span', {}, catName(e.cat), e.note && h('small', {}, e.note), e.total && h('small', {}, sharedText(e))), signed(e)], () => edit('entry', e, e.date))));
  }
  return [
    h('div', { class: 'monthbar' },
      button('', icon('chevron-left'), go(-1), { 'aria-label': tr.previousMonth, 'data-go': -1 }),
      h('h1', { tabindex: -1 }, monthName(month)),
      button('', icon('chevron-right'), go(1), { 'aria-label': tr.nextMonth, 'data-go': 1 })),
    h('section', { class: 'hero' },
      coin(),
      h('p', {}, h('span', {}, tr.balance), headline('balance', balance)),
      income > 0 && h('div', { class: 'used' }, used, h('p', {}, tr.usedIncome(Math.round((spent / income) * 100)))),
      h('dl', {},
        h('div', {}, icon('arrow-down-left'), h('dt', {}, tr.totalIn), h('dd', { id: 'income' }, money(income))),
        h('div', {}, icon('arrow-up-right'), h('dt', {}, tr.totalOut), h('dd', { id: 'spent' }, money(spent))))),
    comparison && h('p', { class: 'muted', id: 'comparison' }, comparisonText(comparison)),
    byCategory.length > 0 && [h('h2', {}, tr.byCategory), h('ul', { class: 'bars card' }, byCategory.map((r) => categoryBar(r, spent, byCategory[0].cents)))],
    h('h2', {}, tr.entries),
    entries.length ? list : h('p', { class: 'muted' }, tr.noEntries),
  ].flat();
}

// --- Andamento ---------------------------------------------------------------

/** Con dodici mesi c'è spazio solo per l'iniziale. */
const shortMonth = (m) => toDate(`${m}-01`).toLocaleDateString(tr.locale, { month: period > 6 ? 'narrow' : 'short' }).replace('.', '');
const axisEuros = (cents) => new Intl.NumberFormat(tr.locale, { useGrouping: 'always', notation: Math.abs(cents) < 1e8 ? 'standard' : 'compact' }).format(cents / 100);

/** Righe e cifre di riferimento, da `min` a `max`. */
function axis(min, max, step) {
  const lines = [];
  for (let v = min; v <= max; v += step) {
    const line = h('span', { class: v === 0 ? 'zero' : '' }, axisEuros(v));
    line.style.bottom = `${((v - min) / (max - min)) * 100}%`;
    lines.push(line);
  }
  return h('div', { class: 'axis', 'aria-hidden': 'true' }, lines);
}

function inOutChart(months, selected) {
  const top = Math.max(...months.flatMap((m) => [m.income, m.spent]), 100);
  const step = core.axisStep(top);
  const max = Math.ceil(top / step) * step;
  const column = (cls, cents) => { const i = h('i', { class: cls }); i.style.height = `${(cents / max) * 100}%`; return i; };
  return h('div', { class: 'chart' }, axis(0, max, step), h('div', { class: 'columns' }, months.map((m) => h('button', {
    type: 'button', 'data-month': m.month, 'aria-pressed': String(m.month === selected),
    'aria-label': `${monthName(m.month)}: ${tr.totalIn} ${core.formatCents(m.income)}, ${tr.totalOut} ${core.formatCents(m.spent)}`,
    onclick: () => { picked = m.month; render(); main.querySelector(`[data-month="${m.month}"]`).focus(); },
  }, h('span', {}, column('in', m.income), column('out', m.spent)), h('small', {}, shortMonth(m.month))))));
}

function savedChart(months) {
  const values = months.map((m) => m.saved);
  const step = core.axisStep(Math.max(Math.max(...values, 0) - Math.min(...values, 0), 100));
  const min = Math.floor(Math.min(...values, 0) / step) * step;
  const max = Math.max(Math.ceil(Math.max(...values, 0) / step) * step, min + step);
  const x = (i) => ((i + 0.5) / months.length) * 100;
  const y = (v) => 100 - ((v - min) / (max - min)) * 100;
  const line = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const plot = svg(`<polygon points="${x(0)},${y(0)} ${line} ${x(values.length - 1)},${y(0)}"/><polyline points="${line}"/>`);
  plot.setAttribute('viewBox', '0 0 100 100');
  plot.setAttribute('preserveAspectRatio', 'none');
  const dot = h('b');
  dot.style.left = `${x(values.length - 1)}%`;
  dot.style.top = `${y(values.at(-1))}%`;
  return h('div', { class: 'chart saved', 'aria-hidden': 'true' }, axis(min, max, step),
    h('div', { class: 'line-plot' }, plot, dot), h('div', { class: 'months' }, months.map((m) => h('small', {}, shortMonth(m.month)))));
}

function viewOverview() {
  const title = h('h1', { tabindex: -1 }, tr.overview);
  if (!state.entries.length) return [title, h('p', { class: 'muted empty' }, tr.noTrend)];
  const { months, average, byCategory } = core.trend(state, period, core.today());
  const m = months.find((x) => x.month === picked) ?? months.at(-1);
  const setPeriod = (e) => { period = Number(e.target.value); render(); main.querySelector('[name=period]:checked').focus(); };
  const figure = (cls, label, cents) => h('div', {}, h('dt', { class: cls }, label), h('dd', {}, money(cents)));
  const spent = byCategory.reduce((t, r) => t + r.cents, 0);
  return [
    title,
    h('fieldset', { class: 'type period', 'aria-label': tr.period }, [6, 12].map((n) => choice('period', n, tr.lastMonths(n), period === n, setPeriod))),
    h('section', { class: 'hero' }, coin(), average === null ? h('p', {}, h('span', {}, tr.noAverage))
      : h('p', {}, h('span', {}, average < 0 ? tr.averageShort : tr.averageLeft), headline('average', Math.abs(average)), h('span', {}, tr.averageNote))),
    h('h2', {}, tr.inOut),
    h('section', { class: 'card', id: 'in-out' },
      h('p', { class: 'picked' }, h('b', {}, monthName(m.month)), button('', [tr.openMonth, icon('chevron-right')], () => { month = m.month; show('month'); })),
      h('dl', { class: 'figures' }, figure('in', tr.totalIn, m.income), figure('out', tr.totalOut, m.spent), figure('', tr.monthBalance, m.balance)),
      inOutChart(months, m.month)),
    months.length > 1 && [h('h2', {}, tr.savedTitle), h('section', { class: 'card', id: 'saved' },
      h('strong', { class: 'num' }, core.formatCents(months.at(-1).saved)), h('p', { class: 'muted' }, tr.savedSince(monthName(months[0].month))), savedChart(months))],
    byCategory.length > 0 && [h('h2', {}, tr.whereTitle), h('ul', { class: 'bars card' }, byCategory.map((r) => categoryBar({ ...r, cat: { ...r.cat, limit: null } }, spent, byCategory[0].cents)))],
  ].flat();
}

/** Il saldo sale fino alla cifra; chi riduce il movimento la vede subito. */
function countUp(el, cents) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let start;
  const step = (now) => {
    start ??= now;
    const t = Math.min((now - start) / 600, 1);
    el.textContent = core.formatCents(Math.round(cents * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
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
    if (!confirm(tr.confirmCategory(name, fallback))) return;
    if (commit(core.deleteCategory(state, cat.id))) { render(); toast(tr.categoryDeleted); }
  };
  const picker = h('div', { class: 'picker', hidden: true, role: 'group', 'aria-label': tr.categoryIcon(cat.name) }, Object.keys(CATEGORY_ICONS).map((name) =>
    h('button', { type: 'button', 'aria-label': tr.icons[name], 'aria-pressed': String(name === cat.icon), onclick: () => { if (!commit(core.setIcon(state, cat.id, name))) return; render(); main.querySelector(`[data-cat="${cat.id}"]`).focus(); } }, badge(name))));
  const toggle = h('button', { type: 'button', 'data-cat': cat.id, 'aria-label': tr.categoryIcon(cat.name), 'aria-expanded': 'false', onclick: () => { picker.hidden = !picker.hidden; toggle.setAttribute('aria-expanded', String(!picker.hidden)); } }, badge(cat.icon));
  return h('li', { class: `cat-row ${cat.type}` }, toggle,
    h('input', { value: cat.name, maxlength: core.MAX_NAME, 'aria-label': tr.categoryName(cat.name), onchange: save((v) => core.renameCategory(state, cat.id, v), (c) => c.name) }),
    cat.type === 'out' && h('input', { value: limitText(cat), inputmode: 'decimal', placeholder: tr.noLimit, 'aria-label': tr.categoryLimit(cat.name), onchange: save((v) => core.setLimit(state, cat.id, v), limitText) }),
    !core.isFallback(cat) && button('remove', icon('trash-2'), remove, { 'aria-label': tr.deleteCategory(cat.name) }), picker);
}

function categorySection(type, title) {
  const add = (e) => {
    e.preventDefault();
    try {
      if (commit(core.addCategory(state, type, e.target.elements.name.value))) { render(); toast(tr.categoryAdded); }
    } catch (err) {
      e.target.querySelector('.error').textContent = err.message;
    }
  };
  return [
    h('h2', {}, title),
    type === 'out' && h('div', { class: 'cat-row cat-head', 'aria-hidden': 'true' }, h('span'), h('span', {}, tr.nameHead), h('span', {}, tr.limitHead)),
    h('ul', {}, state.categories.filter((c) => c.type === type).map(categoryRow)),
    h('form', { class: 'add-cat', onsubmit: add, novalidate: true },
      h('input', { name: 'name', maxlength: core.MAX_NAME, placeholder: tr.newCategory, 'aria-label': `${tr.newCategory}, ${title.toLowerCase()}`, autocomplete: 'off' }),
      h('button', { class: 'secondary' }, tr.add),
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
  if (commit({ ...state, lastBackup: date })) { render(); toast(tr.backedUp); }
}

async function restore(e) {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  let next;
  try {
    next = core.parseState(await file.text());
  } catch {
    toast(`${tr.badBackup} ${tr.unchanged}`);
    return;
  }
  if (!confirm(tr.confirmRestore(next.entries.length, state && state.entries.length))) return;
  if (state) next = core.changeLanguage(next, lang); // resta la lingua scelta su questo telefono
  if (!commit(core.runRecurring(next, core.today()))) return;
  form = blankForm();
  show('month');
  toast(tr.restored);
}

function restoreButton() {
  const input = h('input', { type: 'file', hidden: true, id: 'restore', onchange: restore });
  return [input, button('secondary', [icon('upload'), tr.restore], () => input.click())];
}

function changeLanguage(e) {
  commit(core.changeLanguage(state, e.target.value));
  render();
  main.querySelector('[name=lang]:checked').focus();
}

function viewSettings() {
  return [
    h('h1', { tabindex: -1 }, tr.settings),
    h('h2', {}, tr.yourData),
    h('div', { class: 'stack' },
      h('p', { class: 'muted' }, tr.dataHint),
      h('p', { id: 'last-backup' }, state.lastBackup ? tr.lastBackup(longDate(state.lastBackup)) : tr.neverBackedUp),
      button('primary', [icon('download'), tr.backup], backup),
      restoreButton(),
      button('secondary', [icon('sheet'), tr.exportCsv], () => sendFile(`spese-${core.today()}.csv`, 'text/csv', core.toCsv(state)))),
    h('h2', {}, tr.language),
    h('fieldset', { class: 'type', 'aria-label': tr.language }, Object.entries(LANGS).map(([code, { name }]) => choice('lang', code, name, code === lang, changeLanguage))),
    h('h2', {}, tr.recurring),
    state.recurring.length
      ? h('ul', { class: 'list card' }, state.recurring.map((r) => h('li', {}, button('row',
        [badge(catOf(r.cat).icon), h('span', {}, catName(r.cat), h('small', {}, tr.nextOn(r.note, longDate(core.nextDate(r)))), r.total && h('small', {}, sharedText(r))), signed(r)],
        () => edit('rule', r, core.nextDate(r))))))
      : h('p', { class: 'muted' }, tr.recurringHint),
    categorySection('out', tr.expenseCategories),
    categorySection('in', tr.incomeCategories),
  ].flat();
}

// --- Schermate speciali e avvio ----------------------------------------------

function viewInstall() {
  return [h('div', { class: 'install' },
    h('img', { src: 'icon-180.png', alt: '' }),
    h('h1', { tabindex: -1 }, tr.installTitle),
    h('ol', {}, tr.installSteps.map((step) => h('li', {}, step))),
    h('p', { class: 'muted' }, tr.installPrivacy))];
}

function viewBroken() {
  return [h('h1', { tabindex: -1 }, tr.brokenTitle),
    h('div', { class: 'stack' },
      h('p', {}, tr.brokenText),
      button('primary', tr.saveCopy, () => {
        try { sendFile('spese-dati-illeggibili.txt', 'text/plain', localStorage.getItem(KEY)); } catch { toast(tr.storageBlocked); }
      }),
      restoreButton())];
}

function markTab(name) {
  for (const b of tabs.children) b.dataset.view === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}

function content(name) {
  const due = form.mode === 'new' && core.backupDue(state, core.today()) && h('div', { class: 'notice' },
    h('p', {}, state.lastBackup ? tr.dueLast(longDate(state.lastBackup)) : tr.dueNever),
    button('', tr.backupNow, backup));
  return [due, ...{ add: viewAdd, month: viewMonth, overview: viewOverview, settings: viewSettings }[name]()].flat().filter(Boolean);
}

/** `enter` dice come entra la schermata; senza, si ridisegna da ferma. */
function render(enter = '') {
  main.dataset.enter = enter;
  tabs.hidden = !state;
  tabs.setAttribute('aria-label', tr.sections);
  for (const b of tabs.children) b.querySelector('span').textContent = tr[b.dataset.view];
  markTab(view);
  if (!state) return main.replaceChildren(...viewBroken());
  main.replaceChildren(...content(view));
  if (enter && view === 'month') countUp(main.querySelector('#balance'), core.summary(state, month, day).balance);
}

/** Porta subito a destinazione uno scorrimento ancora in corso. */
let land = null;

/** Le sezioni scorrono affiancate sotto il dito. Lo scorrimento verticale resta al browser (touch-action in style.css). */
function swipe() {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let from = null;
  let side = null; // la sezione accanto, già disegnata: { name, dir, el }
  const at = (x) => `translate3d(${x}px, 0, 0)`;
  const nextTo = (dir) => tabs.children[[...tabs.children].findIndex((b) => b.dataset.view === view) + dir]?.dataset.view;
  const setSide = (dir) => {
    side?.el.remove();
    const name = nextTo(dir);
    side = { name, dir, el: h('div', { class: 'side', inert: true }, h('div', {}, name && content(name))) };
    main.after(side.el);
  };
  const settle = (x, then) => {
    from = null;
    if (!side) return;
    const moves = [[main, x], [side.el, x + side.dir * innerWidth]]
      .map(([el, to]) => el.animate({ transform: at(to) }, { duration: 300, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'forwards' }));
    land = () => {
      land = null;
      then?.();
      side.el.remove();
      side = null;
      moves.forEach((m) => m.cancel());
      main.style.transform = main.style.willChange = '';
    };
    moves[0].onfinish = () => land?.();
  };

  main.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    land?.();
    // Durante una modifica cambiare sezione butterebbe via le correzioni; con due dita si ingrandisce.
    if (e.pointerType === 'touch' && form.mode === 'new' && state) from = { x: e.clientX, y: e.clientY };
  });
  main.addEventListener('pointermove', (e) => {
    if (!from || !e.isPrimary || still.matches) return;
    if (from.start === undefined) {
      const dx = Math.abs(e.clientX - from.x);
      if (dx < 10 || dx < Math.abs(e.clientY - from.y)) return;
      from.start = e.clientX;
      main.setPointerCapture(e.pointerId);
      document.activeElement.blur(); // salva il campo che si stava scrivendo nelle impostazioni
      main.style.willChange = 'transform';
    }
    let x = e.clientX - from.start;
    const dir = x > 0 ? -1 : 1;
    if (side?.dir !== dir) setSide(dir);
    if (!side.name) x *= 0.25; // oltre l'ultima sezione la pagina oppone resistenza
    main.style.transform = at(x);
    side.el.style.transform = at(x + dir * innerWidth);
  });
  main.addEventListener('pointercancel', (e) => e.isPrimary && settle(0));
  main.addEventListener('pointerup', (e) => {
    if (!from || !e.isPrimary) return;
    const dx = e.clientX - from.x;
    const dir = dx > 0 ? -1 : 1;
    const name = Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(e.clientY - from.y) && nextTo(dir);
    if (!name) return settle(0);
    if (side?.dir !== dir) { // movimento ridotto: si cambia senza scorrere
      document.activeElement.blur();
      settle(0);
      land?.();
      return show(name);
    }
    markTab(name);
    settle(-dir * innerWidth, () => show(name, ''));
  });
}

function start() {
  navigator.serviceWorker?.register('sw.js');
  setLang(pickLang(navigator.languages));
  // Su iPhone Safari e l'app nella Home hanno archivi separati: qui si installa soltanto, per non inserire dati nel posto sbagliato.
  if (navigator.standalone === false && navigator.maxTouchPoints > 0) {
    main.replaceChildren(...viewInstall());
    return;
  }
  navigator.storage?.persist?.();
  load();
  render();

  swipe();
  tabs.addEventListener('click', (e) => {
    const next = e.target.closest('button')?.dataset.view;
    if (!next) return;
    land?.();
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
