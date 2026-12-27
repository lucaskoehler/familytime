// Browsertest gegen einen laufenden Demo-Server:
// FAMILYTIME_DEMO=1 FAMILYTIME_NOW=2026-12-27T08:20:00+01:00, dann: node tests/smoke.mjs http://127.0.0.1:8080
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:8080';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--no-proxy-server'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.clock.setFixedTime('2026-12-27T08:20:00+01:00');
const nav = (name) => page.getByRole('button', { name, exact: true });
const width = () => page.evaluate(() => document.documentElement.scrollWidth);

// Erste Antwort verzögern: solange steht der Platzhalter da
await page.route('**/api/plan*', async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue(); }, { times: 1 });
await page.goto(url);
await page.getByRole('status', { name: 'Wird geladen' }).waitFor();
await page.getByRole('heading', { name: 'Besonderes heute' }).waitFor();
assert.equal(await page.getByRole('status', { name: 'Wird geladen' }).count(), 0);
const heads = await page.locator('main h2').allInnerTexts();
assert(heads.indexOf('Besonderes heute') < heads.indexOf('Geht immer wieder'), 'Besonderes steht zuerst');
await page.getByRole('heading', { name: 'Nachmittags Regen, sonst trocken' }).waitFor();
const lunch = page.getByRole('list', { name: 'Termine' }).getByRole('listitem').filter({ hasText: 'Mittagessen bei Oma' });
await page.getByRole('heading', { name: 'Demnächst' }).waitFor();
assert.equal(await page.getByText('Mittagessen bei Oma').count(), 1, 'Termin steht einmal unter der Karte');
assert((await lunch.boundingBox()).height <= 48, 'Termin ist einzeilig');
const times = async () => (await page.locator('main section:has(> h2:text-is("Geht immer wieder")) li button').allInnerTexts()).map((t) => t.match(/^\d\d:\d\d/)?.[0]).filter(Boolean);
assert((await times()).length > 3);
assert.deepEqual(await times(), [...await times()].sort(), 'Aktivitäten stehen nach Uhrzeit');
assert(await nav('Vorheriger Tag').isDisabled(), 'kein Blättern in die Vergangenheit');
assert.equal(await width(), 390);

await nav('Nächster Tag').click();
await page.getByRole('heading', { name: 'Morgen' }).waitFor();
await page.getByText('Kasper kommt nach Geeste').first().click();
await page.getByRole('dialog').getByText('Quelle: waslosin.de').waitFor();
await page.getByRole('button', { name: 'In den Kalender' }).click();
await page.getByLabel('Von').fill('15:15');
await page.getByRole('button', { name: 'Eintragen' }).click();
await page.getByText('Eingetragen in „Familie“, 15:15–16:30').waitFor();
await page.keyboard.press('Escape');
await page.getByRole('list', { name: 'Termine' }).getByText('Kasper kommt nach Geeste').waitFor();
await page.getByRole('dialog').waitFor({ state: 'detached' });
// Die Kasper-Vorstellung steht jetzt im Kalender, was daneben liegt, ist zunächst ausgeblendet
const filter = page.getByRole('switch', { name: /Überschneidungen ausblenden/ });
assert(await filter.isChecked(), 'Filter ist anfangs an');
assert.equal(await page.getByText('Überschneidet sich').count(), 0);
await page.locator('label', { hasText: 'Überschneidungen ausblenden' }).click();
await page.getByText('Überschneidet sich mit euren Terminen').first().waitFor();
await page.locator('label', { hasText: 'Überschneidungen ausblenden' }).click();
await page.getByText('Überschneidet sich mit euren Terminen').first().waitFor({ state: 'detached' });
await nav('Nächster Tag').click();
await nav('Heute').click();
await nav('Heute').waitFor({ state: 'detached' });
await page.getByRole('heading', { name: 'Heute', exact: true }).waitFor();

await page.getByRole('button', { name: /Zappelarena/ }).first().click();
await page.getByRole('dialog').getByText(/Geöffnet 1\d–1\d\sUhr/).waitFor();
await page.getByRole('button', { name: 'Nicht mehr vorschlagen' }).click();
await page.getByRole('dialog').waitFor({ state: 'detached' });
await page.waitForFunction(() => !document.body.innerText.includes('Zappelarena'));

await page.getByRole('radio', { name: 'Wochenende' }).click();
await page.getByRole('heading', { name: 'Dieses Wochenende' }).waitFor();
assert(await nav('Vorheriges Wochenende').isDisabled());
await nav('Nächstes Wochenende').click();
await page.getByText('Kindergeburtstag Mia').waitFor();
const [sat, sun] = await Promise.all(['Samstag', 'Sonntag'].map((n) => page.getByRole('region', { name: n, exact: true }).boundingBox()));
assert(sat.y === sun.y && sun.x >= sat.x + sat.width, 'Samstag und Sonntag stehen nebeneinander');
assert.equal(await width(), 390);
await nav('Sonntag öffnen').click();
await page.getByRole('heading', { name: 'Sonntag', exact: true }).waitFor();
await page.getByText('3. Januar').waitFor();

await page.getByRole('button', { name: 'Einstellungen' }).click();
const slider = page.getByRole('slider');
await slider.focus();
await page.keyboard.press('ArrowLeft');
await page.getByText('25 km').waitFor();
await page.getByRole('button', { name: 'Einblenden' }).click();
await page.getByText('Ausgeblendet').waitFor({ state: 'detached' });
await page.reload();
await page.getByText('25 km').waitFor();
await slider.focus();
await page.keyboard.press('ArrowRight');
await page.getByText('30 km').waitFor();
await page.getByRole('button', { name: 'Ort ändern' }).click();
await page.getByLabel('Neuer Ort').fill('Lingen');
await page.getByRole('button', { name: 'Suchen' }).click();
await page.getByRole('button', { name: /^Lingen/ }).waitFor();
await page.getByRole('link', { name: /Quellen/ }).click();
await page.getByRole('heading', { name: 'Woher die Infos kommen' }).waitFor();
await page.getByText(/Zuletzt geholt/).nth(2).waitFor();
assert.equal(await page.getByText(/Zuletzt geholt/).count(), 3);
await page.getByRole('button', { name: 'Zurück' }).click();
await page.getByRole('heading', { name: 'Einstellungen' }).waitFor();
assert.deepEqual(errors, []);
await browser.close();
console.log('Smoketest ok');
