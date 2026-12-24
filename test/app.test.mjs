import test, { before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const ROOT = new URL('../', import.meta.url);
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
let browser, server, url, requests, context, page, errors;

function serve() {
  return new Promise((done) => {
    server = createServer(async (req, res) => {
      requests.push(`${req.method} ${req.url}`);
      const name = req.url === '/' ? 'index.html' : req.url.slice(1);
      try {
        const body = await readFile(new URL(name, ROOT));
        res.writeHead(200, { 'content-type': TYPES[name.split('.').pop()] }).end(body);
      } catch { res.writeHead(404).end(); }
    }).listen(0, () => { url = `http://localhost:${server.address().port}/`; done(); });
  });
}

/** Un iPhone con l'app aperta dalla schermata Home, al 23 dicembre 2026. */
async function phone({ standalone = true, locale = 'it-IT', reducedMotion = 'reduce' } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 15'], locale, reducedMotion, timezoneId: 'Europe/Rome' });
  await ctx.clock.setFixedTime(new Date('2026-12-23T10:00:00+01:00'));
  await ctx.addInitScript((v) => Object.defineProperty(navigator, 'standalone', { value: v }), standalone);
  return ctx;
}
async function open(ctx) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('dialog', (d) => d.accept());
  await p.goto(url);
  return p;
}

const tab = (name, p = page) => p.locator('#tabs').getByRole('button', { name }).tap();
const text = async (selector, p = page) => (await p.locator(selector).innerText()).replaceAll('\u00a0', ' ');
async function add(amount, cat, { type = 'Spesa', date, note, repeat } = {}, p = page) {
  await tab('Aggiungi', p);
  await p.getByRole('radio', { name: type, exact: true }).first().check({ force: true });
  await p.getByLabel('Importo').fill(amount);
  await p.locator('.cats').getByRole('radio', { name: cat, exact: true }).check({ force: true });
  if (date) await p.getByLabel('Data').fill(date);
  if (note) await p.getByLabel('Nota').fill(note);
  if (repeat) await p.getByLabel('Ripeti ogni mese').check();
  await p.getByRole('button', { name: 'Salva' }).tap();
}
/** Trascina un dito vero, un evento alla volta. */
async function drag(dx, dy = 0, p = page, halfway) {
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [{ x: 196, y: 400 }]);
  for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: 196 + (dx * i) / 8, y: 400 + (dy * i) / 8 }]);
  await halfway?.();
  // Alzando il dito in corsa, Chromium scarta il tocco successivo (anche su una pagina vuota).
  await p.waitForTimeout(150);
  await touch('touchEnd', []);
}
const section = (p = page) => p.locator('#tabs [aria-current]').getAttribute('data-view');
const saved = (p = page) => p.evaluate(() => JSON.parse(localStorage.getItem('spese')));
const file = (name, content) => ({ name, mimeType: 'application/json', buffer: Buffer.from(content) });

before(async () => { browser = await chromium.launch(); });
after(() => browser.close());
beforeEach(async () => { requests = []; errors = []; await serve(); context = await phone(); page = await open(context); });
afterEach(async () => { await context.close(); server.closeAllConnections(); server.close(); });

test('spesa ed entrata: salvataggio e riepilogo del mese', async () => {
  assert.equal(await page.getByLabel('Data').inputValue(), '2026-12-23');
  await add('12,50', 'Ristoranti', { note: 'Pizza <b>' });
  assert.match(await text('#toast'), /Spesa salvata: 12,50 €, Ristoranti/);
  assert.equal(await page.getByLabel('Importo').inputValue(), '');
  await add('7.50', 'Casa');
  await add('1.500', 'Stipendio', { type: 'Entrata' });
  await add('30', 'Casa', { date: '2026-11-10' });
  await tab('Mese');
  assert.equal(await page.locator('h1').innerText(), 'novembre 2026');
  await page.getByRole('button', { name: 'Mese successivo' }).tap();
  assert.deepEqual([await text('#income'), await text('#spent'), await text('#balance')], ['1.500,00 €', '20,00 €', '1.480,00 €']);
  assert.equal(await text('#comparison'), 'Hai speso 10,00 € in meno rispetto ai primi 23 giorni di novembre.');
  assert.deepEqual((await page.locator('.bars .line').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ')), ['Ristoranti 12,50 € 63%', 'Casa 7,50 € 38%']);
  assert.match(await text('main'), /Pizza <b>/);
  await page.getByRole('button', { name: 'Mese successivo' }).tap();
  assert.match(await text('main'), /gennaio 2027[\s\S]*Nessuna voce/);
  assert.deepEqual(errors, []);
});

test('importi e categoria mancanti vengono rifiutati con un messaggio', async () => {
  for (const bad of ['', '0', '-3', 'abc']) {
    await page.getByLabel('Importo').fill(bad);
    await page.getByRole('button', { name: 'Salva' }).tap();
    assert.match(await text('#amount-error'), /maggiore di zero/);
  }
  assert.match(await text('#cat-error'), /Scegli una categoria/);
  await page.getByLabel('Data').fill('');
  await page.getByRole('button', { name: 'Salva' }).tap();
  assert.match(await text('#date-error'), /data valida/);
  assert.equal(await saved(), null);
});

test('modifica ed elimina una voce', async () => {
  await add('10', 'Casa');
  await tab('Mese');
  await page.locator('.list .row').tap();
  await page.getByLabel('Importo').fill('25');
  await page.getByRole('button', { name: 'Salva modifiche' }).tap();
  assert.equal(await text('#spent'), '25,00 €');
  await page.locator('.list .row').tap();
  await page.getByRole('button', { name: 'Elimina voce' }).tap();
  assert.equal((await saved()).entries.length, 0);
  assert.equal(await text('#balance'), '0,00 €');
});

test('in comune: si scrive il totale, conta la metà; si può togliere dopo', async () => {
  await tab('Impostazioni');
  await page.getByLabel('Limite mensile per Casa').fill('30');
  await tab('Aggiungi');
  await page.getByLabel('In comune').check();
  assert.match(await text('#share'), /Scrivi il totale/);
  await page.getByLabel('Importo').fill('50');
  assert.equal(await text('#share'), 'La tua parte: 25,00 €');
  await page.locator('.cats').getByRole('radio', { name: 'Casa' }).check({ force: true });
  await page.getByLabel('Ripeti ogni mese').check();
  await page.getByRole('button', { name: 'Salva' }).tap();
  assert.equal(await text('#toast'), 'Spesa salvata: 25,00 € (la tua parte), Casa.\nInvia');
  assert.ok(!await page.getByLabel('In comune').isChecked());
  await tab('Impostazioni');
  assert.match(await text('.list'), /In comune, totale 50,00 €[\s\S]*25,00 €/);
  await tab('Mese');
  assert.equal(await text('#spent'), '25,00 €');
  assert.match(await text('.bars'), /restano 5,00 €/);
  assert.match(await text('.list'), /In comune, totale 50,00 €[\s\S]*25,00 €/);
  await page.locator('.list .row').tap();
  assert.equal(await page.getByLabel('Importo').inputValue(), '50,00');
  await page.getByLabel('In comune').uncheck();
  await page.getByRole('button', { name: 'Salva modifiche' }).tap();
  assert.equal(await text('#spent'), '50,00 €');
  assert.match(await text('.bars'), /superato di 20,00 €/);

  // Passando a Entrata l'interruttore sparisce e l'importo conta per intero.
  await tab('Aggiungi');
  await page.getByLabel('In comune').check();
  await add('100', 'Regali', { type: 'Entrata' });
  assert.deepEqual((await saved()).entries.map((e) => [e.cents, e.total]), [[5000, null], [10000, null]]);
});

test('categorie e limite: aggiungi, rinomina, limite superato, elimina', async () => {
  await tab('Impostazioni');
  await page.getByLabel('Nuova categoria, categorie di spesa').fill('Animali');
  await page.locator('.add-cat button').first().tap();
  await page.getByLabel('Limite mensile per Animali').fill('20');
  await page.getByLabel('Nome della categoria Animali').fill('Gatto');
  await page.getByLabel('Nome della categoria Casa').fill('gatto');
  await page.getByLabel('Nome della categoria Casa').blur();
  assert.match(await text('#toast'), /esiste già/);
  await add('15', 'Gatto');
  await tab('Mese');
  assert.match(await text('.bars'), /Limite 20,00 €, restano 5,00 €/);
  await add('10', 'Gatto');
  assert.match(await text('#toast'), /Limite superato di 5,00 €/);
  await tab('Mese');
  assert.match(await text('.bars .error'), /Limite di 20,00 € superato di 5,00 €/);
  await tab('Impostazioni');
  await page.getByRole('button', { name: 'Elimina Gatto' }).tap();
  await tab('Mese');
  assert.match(await text('.bars'), /Altro\s+25,00 €/);
});

test('ricorrenti: recupero alla riapertura, modifica e interruzione', async () => {
  await add('800', 'Casa', { note: 'Affitto', date: '2026-12-05', repeat: true });
  await page.close();
  await context.clock.setFixedTime(new Date('2027-02-10T10:00:00+01:00'));
  page = await open(context);
  await page.reload();
  assert.deepEqual((await saved()).entries.map((e) => e.date), ['2026-12-05', '2027-01-05', '2027-02-05']);
  // Aperta da ieri: al ritorno in primo piano la data è quella nuova e la scadenza viene creata.
  await context.clock.setFixedTime(new Date('2027-03-05T10:00:00+01:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal((await saved()).entries.length, 4);
  assert.equal(await page.getByLabel('Data').inputValue(), '2027-03-05');
  await tab('Impostazioni');
  await page.locator('.list .row').tap();
  await page.getByLabel('Prossima data').fill('2027-03-05');
  await page.getByRole('button', { name: 'Salva modifiche' }).tap();
  assert.match(await text('#date-error'), /futura/);
  await page.getByRole('button', { name: 'Interrompi' }).tap();
  const end = await saved();
  assert.deepEqual([end.recurring.length, end.entries.length], [0, 4]);
});

test('offline: riaperta senza rete e senza server, i dati ci sono', async () => {
  await add('9', 'Svago');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.close();
  server.closeAllConnections();
  server.close();
  await context.setOffline(true);
  page = await open(context);
  await tab('Mese');
  assert.equal(await text('#spent'), '9,00 €');
  await add('1', 'Svago');
  assert.equal((await saved()).entries.length, 2);
});

test('backup: esportazione, ripristino identico, file sbagliato rifiutato, promemoria', async () => {
  await add('42', 'Salute', { repeat: true });
  await context.clock.setFixedTime(new Date('2027-01-22T10:00:00+01:00'));
  await page.reload();
  assert.equal(await page.locator('.notice').count(), 0);
  await context.clock.setFixedTime(new Date('2027-01-23T10:00:00+01:00'));
  await page.reload();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.notice button').tap()]);
  assert.equal(download.suggestedFilename(), 'spese-backup-2027-01-23.json');
  const content = await readFile(await download.path(), 'utf8');
  await page.waitForFunction(() => !document.querySelector('.notice'));
  const original = await saved();
  assert.deepEqual(JSON.parse(content), original);

  await tab('Impostazioni');
  await page.locator('#restore').setInputFiles(file('foto.json', '{"version":1}'));
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('non è un backup valido'));
  assert.deepEqual(await saved(), original);

  const other = await phone();
  await other.clock.setFixedTime(new Date('2027-01-23T10:00:00+01:00'));
  const second = await open(other);
  assert.equal(await saved(second), null);
  await tab('Impostazioni', second);
  await second.locator('#restore').setInputFiles(file('b.json', content));
  await second.locator('#balance').waitFor();
  assert.deepEqual(await saved(second), original);
  await other.close();
});

test('backup annullato dal foglio di condivisione: non conta come fatto', async () => {
  await add('5', 'Casa');
  await page.evaluate(() => {
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => { window.shared = files[0].name; throw new DOMException('', 'AbortError'); };
  });
  await tab('Impostazioni');
  await page.getByRole('button', { name: 'Fai un backup' }).tap();
  await page.waitForFunction(() => window.shared);
  assert.equal((await saved()).lastBackup, null);
  await page.evaluate(() => { navigator.share = async () => {}; });
  await page.getByRole('button', { name: 'Fai un backup' }).tap();
  await page.getByText('Ultimo backup: 23 dicembre 2026').waitFor();
});

test('lingua: si sceglie nelle impostazioni, resta dopo la riapertura e i dati non cambiano', async () => {
  await add('1.234,50', 'Casa', { date: '2026-12-20' });
  await tab('Impostazioni');
  await page.locator('[name=lang][value=en]').check({ force: true });
  assert.equal(await text('h1'), 'Settings');
  assert.equal(await page.getByLabel('Name of the Home category').inputValue(), 'Home');
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await tab('Month');
  assert.equal(await text('h1'), 'December 2026');
  assert.equal(await text('#spent'), '€1,234.50');
  assert.match(await text('.list'), /Home/);
  await page.locator('.list .row').tap();
  assert.equal(await page.getByLabel('Amount').inputValue(), '1234.50');
  await page.getByRole('button', { name: 'Save changes' }).tap();
  assert.deepEqual((await saved()).entries.map((e) => e.cents), [123450]);

  await tab('Settings');
  await page.locator('[name=lang][value=es]').check({ force: true });
  await tab('Mes');
  assert.equal(await text('h1'), 'diciembre de 2026');
  assert.equal(await text('#spent'), '1.234,50 €');
  assert.deepEqual(errors, []);
});

test('lingua del telefono al primo avvio; un backup in italiano si ripristina in inglese', async () => {
  await add('8', 'Svago');
  const { lang, ...old } = await saved(); // come i backup fatti prima della scelta della lingua
  const other = await phone({ locale: 'en-US' });
  const p = await open(other);
  assert.equal(await text('h1', p), 'Add');
  await tab('Settings', p);
  await p.locator('#restore').setInputFiles(file('b.json', JSON.stringify(old)));
  await p.locator('#balance').waitFor();
  assert.match(await text('.bars', p), /Leisure\s+€8.00/);
  await other.close();
  const french = await phone({ locale: 'fr-FR' });
  assert.equal(await text('h1', await open(french)), 'Aggiungi');
  await french.close();
  const safari = await phone({ standalone: false, locale: 'es-ES' });
  assert.match(await text('main', await open(safari)), /Añadir a pantalla de inicio/);
  await safari.close();
});

test('icone: si cambiano nelle impostazioni e valgono ovunque', async () => {
  await add('5', 'Trasporti');
  await tab('Impostazioni');
  await page.getByRole('button', { name: 'Icona di Trasporti' }).tap();
  await page.getByRole('group', { name: 'Icona di Trasporti' }).getByRole('button', { name: 'Auto', exact: true }).tap();
  assert.equal((await saved()).categories.find((x) => x.name === 'Trasporti').icon, 'car');
  await tab('Mese');
  assert.equal(await page.locator('.bars .badge').getAttribute('data-hue'), 'aqua');
  assert.equal(await page.locator('.list .badge').getAttribute('data-hue'), 'aqua');
});

test('animazioni attive: il saldo arriva alla cifra esatta e Salva torna pronto', async () => {
  const moving = await phone({ reducedMotion: 'no-preference' });
  const p = await open(moving);
  await add('1234,56', 'Casa', {}, p);
  await p.locator('.save.done').waitFor();
  await p.locator('.save:not(.done)').waitFor();
  await tab('Mese', p);
  await p.waitForFunction(() => document.getElementById('balance').textContent.replace(/\s/g, ' ') === '-1.234,56 €');
  await p.waitForTimeout(100);
  assert.equal(await text('#balance', p), '-1.234,56 €');
  assert.deepEqual(errors, []);
  await moving.close();
});

test('scorrimento animato: le due sezioni si muovono affiancate e all\'arrivo nulla salta', async () => {
  const moving = await phone({ reducedMotion: 'no-preference' });
  const p = await open(moving);
  const place = (selector) => p.locator(selector).evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top]; });
  const settled = () => p.waitForFunction(() => !document.querySelector('.side') && !document.querySelector('main').style.transform);
  await tab('Mese', p);
  let save;
  await drag(150, 0, p, async () => {
    const [[main], [side]] = [await place('main'), await place('.side')];
    assert.ok(main > 100 && Math.round(main - side) === 393, `${main} ${side}`);
    assert.equal(await p.evaluate(() => innerWidth), 393);
    save = await place('.side .save');
    save[0] -= side;
  });
  await settled();
  assert.equal(await section(p), 'add');
  assert.deepEqual(await place('.save'), save);
  // Oltre la prima sezione e con un gesto troppo corto si torna al posto di prima.
  for (const dx of [150, -40]) { await drag(dx, 0, p); await settled(); assert.equal(await section(p), 'add'); }
  // Un secondo gesto, o un tocco sulla barra, non aspetta la fine del primo.
  await drag(-150, 0, p);
  await drag(-150, 0, p);
  await p.locator('#tabs button').last().evaluate((b) => b.click());
  await settled();
  assert.equal(await section(p), 'settings');
  assert.equal(await p.locator('h1').innerText(), 'Impostazioni');
  assert.deepEqual(errors, []);
  await moving.close();
});

test('spesa in comune: si invia da un telefono e si incolla sull\'altro, una volta sola', async () => {
  await page.evaluate(() => { navigator.share = async ({ text }) => { window.sent = text; }; });
  await tab('Aggiungi');
  await page.getByLabel('Importo').fill('48,60');
  await page.getByLabel('In comune').check();
  await page.locator('.cats').getByRole('radio', { name: 'Ristoranti', exact: true }).check({ force: true });
  await page.getByLabel('Nota').fill('Pizza');
  await page.getByRole('button', { name: 'Salva' }).tap();
  await page.getByRole('button', { name: 'Invia' }).tap();
  const message = await page.evaluate(() => window.sent);
  assert.match(message.replaceAll('\u00a0', ' '), /^Spesa in comune: 48,60 € \(Pizza\), 23 dicembre 2026. La tua parte è 24,30 €\.[\s\S]*#spese1:/);
  // Una spesa solo propria non si può inviare; quella in comune anche in seguito, dalla modifica.
  await add('5', 'Svago');
  assert.equal(await page.getByRole('button', { name: 'Invia' }).count(), 0);
  await tab('Mese');
  await page.locator('.list .row', { hasText: 'Pizza' }).tap();
  await page.getByRole('button', { name: "Invia all'altro telefono" }).tap();
  assert.equal(await page.evaluate(() => window.sent), message);

  const other = await phone({ locale: 'en-GB' });
  const p = await open(other);
  const clip = (text) => p.evaluate((t) => { navigator.clipboard.readText = async () => { if (t === null) throw new DOMException('', 'NotAllowedError'); return t; }; }, text);
  const paste = () => p.getByRole('button', { name: 'Paste expense' }).tap();
  await clip('ciao');
  await paste();
  assert.match(await text('#paste-error', p), /No expense found/);
  await clip(message);
  await paste();
  assert.equal(await p.getByLabel('Amount').inputValue(), '48.60');
  assert.equal(await p.locator('[name=paste]').count(), 0);
  assert.ok(await p.locator('.cats').getByRole('radio', { name: 'Restaurants', exact: true }).isChecked());
  assert.equal((await saved(p))?.entries.length ?? 0, 0);
  await p.getByRole('button', { name: 'Save' }).tap();
  assert.equal(await p.getByRole('button', { name: 'Send' }).count(), 0);
  const [mine, theirs] = [(await saved()).entries[0], (await saved(p)).entries[0]];
  assert.deepEqual({ ...theirs, cat: 0 }, { ...mine, cat: 0 });
  // Appunti negati: si incolla a mano, e la stessa spesa non entra due volte.
  await clip(null);
  await paste();
  await p.locator('[name=paste]').fill(message);
  assert.match(await text('#paste-error', p), /already have/);
  assert.deepEqual(errors, []);
  assert.ok(requests.every((r) => r.startsWith('GET ')));
  await other.close();
});

test('schermo stretto: importi e nomi lunghi non allargano la pagina', async () => {
  await page.setViewportSize({ width: 320, height: 640 });
  const fits = async () => assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth,
    ...[...document.querySelectorAll('.card, .hero, .cats .choice, .amount input')].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className)]), [320, 320]);
  await tab('Impostazioni');
  await page.getByLabel('Nome della categoria Casa').fill('Manutenzionestraordinariacasa');
  await page.getByLabel('Limite mensile per Casa').fill('1234567,89');
  await page.getByLabel('Limite mensile per Casa').blur();
  await fits();
  await add('9999999,99', 'Manutenzionestraordinariacasa', { note: 'x'.repeat(100), repeat: true });
  await page.getByLabel('Importo').fill('9999999,99');
  await fits();
  await tab('Mese');
  await fits();
  await tab('Andamento');
  await fits();
  await tab('Impostazioni');
  await fits();
});

test('andamento: media, colonne per mese, periodo e apertura del mese', async () => {
  await tab('Andamento');
  assert.match(await text('main'), /Aggiungi la prima voce/);
  await add('1000', 'Stipendio', { type: 'Entrata', date: '2026-10-01' });
  await add('400', 'Casa', { date: '2026-10-02' });
  await add('700', 'Svago', { date: '2026-11-02' });
  await add('50', 'Spesa');
  await tab('Andamento');
  assert.match(await text('.hero'), /In media ti mancano al mese\s+50,00 €/);
  assert.equal(await page.locator('.columns button').count(), 3);
  await page.getByRole('button', { name: 'ottobre 2026: Entrate 1.000,00 €, Uscite 400,00 €' }).tap();
  assert.match(await text('#in-out'), /ottobre 2026[\s\S]*1.000,00 €[\s\S]*400,00 €[\s\S]*600,00 €/);
  assert.match(await text('#saved'), /-150,00 €\s+Somma dei saldi da ottobre 2026/);
  assert.match(await text('.bars'), /Svago\s+700,00 €\s*61%/);
  await page.locator('[name=period][value="12"]').check({ force: true });
  assert.equal(await page.locator('.columns [aria-pressed=true]').getAttribute('data-month'), '2026-10');
  await page.getByRole('button', { name: 'Apri il mese' }).tap();
  assert.equal(await page.locator('h1').innerText(), 'ottobre 2026');
  assert.deepEqual(errors, []);
});

test('scorrere di lato cambia sezione, in verticale no, durante una modifica nemmeno', async () => {
  const seen = [];
  for (const dx of [150, -150, -150, -150, -150, 150]) { await drag(dx); seen.push(await section()); }
  assert.deepEqual(seen, ['add', 'month', 'overview', 'settings', 'settings', 'overview']);
  await drag(-30);
  await drag(-70, -200);
  assert.equal(await section(), 'overview');
  assert.equal(await page.locator('main').evaluate((m) => m.style.translate), '');

  // Una spesa iniziata resta com'era; un nome scritto nelle impostazioni viene salvato.
  await tab('Aggiungi');
  await page.getByLabel('Importo').fill('12');
  await drag(-150);
  await drag(150);
  assert.equal(await page.getByLabel('Importo').inputValue(), '12');
  await tab('Impostazioni');
  await page.getByLabel('Nome della categoria Casa').fill('Affitto');
  await drag(150);
  assert.equal(await section(), 'overview');
  assert.ok((await saved()).categories.some((x) => x.name === 'Affitto'));

  await add('3', 'Svago');
  await tab('Mese');
  await page.locator('.list .row').tap();
  await drag(-150);
  assert.equal(await page.locator('h1').innerText(), 'Modifica voce');
  assert.deepEqual(errors, []);
});

test('esportazione per Excel', async () => {
  await add('3,20', 'Trasporti', { note: 'Bus' });
  await tab('Impostazioni');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Esporta per Excel' }).tap()]);
  assert.match(await readFile(await download.path(), 'utf8'), /^\uFEFFData;.*\r\n23\/12\/2026;Spesa;"Trasporti";-3,20;"Bus";\r\n$/);
});

test('due telefoni: archivi separati; in rete passano solo i file dell\'app', async () => {
  await add('77', 'Casa', { note: 'segreto' });
  const other = await phone();
  const second = await open(other);
  await tab('Mese', second);
  assert.equal(await text('#balance', second), '0,00 €');
  await add('1', 'Spesa', {}, second);
  await page.reload();
  assert.deepEqual((await saved()).entries.map((e) => e.cents), [7700]);
  await other.close();
  const allowed = /^GET \/(index\.html|style\.css|app\.js|core\.js|i18n\.js|icons\.js|sw\.js|manifest\.webmanifest|icon-\d+\.png)?$/;
  assert.deepEqual(requests.filter((r) => !allowed.test(r)), []);
  // La CSP blocca qualsiasi invio, anche se il codice provasse a farlo.
  assert.equal(await page.evaluate((u) => fetch(u).then(() => 'inviato', () => 'bloccato'), url), 'bloccato');
});

test('iPhone fuori dalla schermata Home: solo istruzioni', async () => {
  const safari = await phone({ standalone: false });
  const p = await open(safari);
  assert.match(await text('main', p), /Aggiungi alla schermata Home/);
  assert.equal(await p.locator('input').count(), 0);
  assert.ok(!await p.locator('#tabs').isVisible());
  await safari.close();
});

test('dati illeggibili o memoria piena: niente viene perso né dato per salvato', async () => {
  await add('5', 'Casa');
  const good = await saved();
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('', 'QuotaExceededError'); }; });
  await add('6', 'Casa');
  assert.match(await text('#toast'), /non salvata/);
  assert.equal(await page.getByLabel('Importo').inputValue(), '6');
  assert.deepEqual(await saved(), good);
  await page.reload();
  await page.evaluate(() => localStorage.setItem('spese', '{rotto'));
  await page.reload();
  assert.match(await text('h1'), /Non riesco a leggere/);
  assert.equal(await page.evaluate(() => localStorage.getItem('spese')), '{rotto');
  await page.locator('#restore').setInputFiles(file('b.json', JSON.stringify(good)));
  await page.locator('#balance').waitFor();
  assert.deepEqual(await saved(), good);
});

test('sw.js: VERSION corrisponde ai file, altrimenti i telefoni non si aggiornano', async () => {
  const sw = await readFile(new URL('sw.js', ROOT), 'utf8');
  const files = JSON.parse(sw.match(/FILES = (\[.*\])/)[1].replaceAll("'", '"'));
  const hash = createHash('sha256');
  for (const f of files) hash.update(await readFile(new URL(f === './' ? 'index.html' : f, ROOT)));
  assert.equal(sw.match(/VERSION = '(.*)'/)[1], hash.digest('hex').slice(0, 12));
});
