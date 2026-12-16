// Vérification dans un vrai navigateur du verrouillage automatique après 15 minutes sans activité.
// Avertissement une minute avant, un geste le retire, verrouillage avec message, données toujours là après réouverture,
// et onglet rechargé après une longue veille : il ne se rouvre pas tout seul.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/verrouillage-auto.mjs
// L'horloge du navigateur est simulée (Playwright) : on avance le temps sans attendre 15 vraies minutes.
import { lireBase } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const erreurs = [];
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

const MINUTE = 60 * 1000;
const SECONDE = 1000;
const TEXTE_PREAVIS = 'se verrouillera dans une minute';
const TEXTE_VERROU = 'après 15 minutes sans activité';

const navigateur = await chromium.launch();
const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-BE' });
await ctx.clock.install({ time: new Date('2026-10-26T08:00:00') });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

const preavis = page.getByText(TEXTE_PREAVIS);
const verrou = page.getByRole('heading', { name: 'Journalier verrouillé', level: 1 });
const essayer = page.getByRole('button', { name: 'Essayer avec des données d’essai' });
const accueil = page.getByRole('link', { name: 'Accueil' }).first();

/** Ouvre le mode essai depuis l'écran verrouillé et attend que les données soient lues. */
async function ouvrirEssai() {
  await essayer.click();
  await accueil.waitFor({ timeout: 15_000 });
  await page.locator('.chargement').waitFor({ state: 'hidden', timeout: 15_000 });
}

await page.goto(URL_APP);
await verrou.waitFor({ timeout: 15_000 });
await ouvrirEssai();
await page.getByRole('button', { name: 'Charger les données d’essai' }).click();
await page.locator('.bandeau-demo').waitFor();
ok(true, 'le Journalier est ouvert en mode essai, avec les données fictives');

/* ───────── 1. Avertissement, puis un geste le retire ───────── */
await page.clock.runFor(14 * MINUTE - 5 * SECONDE);
ok(!(await preavis.isVisible()), 'aucun avertissement avant 14 minutes sans geste');
await page.clock.runFor(10 * SECONDE);
await preavis.waitFor({ timeout: 5_000 });
ok(true, 'à 14 minutes, un avertissement annonce le verrouillage dans une minute');
await page.mouse.click(5, 450);
await preavis.waitFor({ state: 'hidden', timeout: 5_000 });
ok(true, 'toucher l’écran retire l’avertissement');
await page.clock.runFor(10 * MINUTE);
ok(await accueil.isVisible() && !(await verrou.isVisible()), 'le geste a repoussé le verrouillage : toujours ouvert 10 minutes plus tard');

/* ───────── 2. Verrouillage ───────── */
await page.clock.runFor(5 * MINUTE + 5 * SECONDE);
await verrou.waitFor({ timeout: 15_000 });
ok((await page.locator('body').innerText()).includes(TEXTE_VERROU), 'après 15 minutes sans geste, le Journalier est verrouillé avec un message clair');
ok(await page.getByRole('link', { name: 'Élèves' }).count() === 0, 'plus aucun menu ni aucune donnée à l’écran');

await ouvrirEssai();
ok((await lireBase(page, 'eleves')).length === 2, 'à la réouverture, les données sont toujours là');

/* ───────── 2b. Veille avec la page affichée, puis premier clic au réveil ───────── */
// L'heure saute de 20 heures sans qu'aucun minuteur ne se déclenche ; le premier geste ne doit pas rouvrir un délai.
await page.clock.pauseAt(new Date(Date.parse('2026-10-26T08:00:00') + 35 * MINUTE));
await page.clock.setSystemTime(new Date(Date.parse('2026-10-26T08:00:00') + 20 * 60 * MINUTE));
await page.mouse.click(5, 450);
await page.clock.resume();
await verrou.waitFor({ timeout: 10_000 });
ok((await page.locator('body').innerText()).includes(TEXTE_VERROU), 'au réveil après une longue veille, le premier clic verrouille le Journalier');
await page.clock.setSystemTime(new Date(Date.parse('2026-10-26T08:00:00') + 36 * MINUTE));
await ouvrirEssai();

/* ───────── 3. Onglet en veille puis rechargé ───────── */
// La tablette dort : l'heure avance mais aucun minuteur ne se déclenche ; puis la page est rechargée.
await page.clock.pauseAt(new Date(Date.parse('2026-10-26T08:00:00') + 40 * MINUTE));
await page.clock.setSystemTime(new Date(Date.parse('2026-10-26T08:00:00') + 80 * MINUTE));
await page.reload();
await verrou.waitFor({ timeout: 15_000 });
ok((await page.locator('body').innerText()).includes(TEXTE_VERROU), 'un onglet rechargé après une longue veille reste verrouillé');
await page.clock.resume();

/* ───────── 4. Un rechargement normal rouvre toujours tout seul ───────── */
await ouvrirEssai();
await page.reload();
await accueil.waitFor({ timeout: 15_000 });
ok(!(await verrou.isVisible()), 'un rechargement sans longue absence rouvre le Journalier comme avant');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log('\nVerrouillage automatique : tout est vérifié.');
