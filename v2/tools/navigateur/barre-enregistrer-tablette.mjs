// Vérification dans un vrai navigateur, profil tablette (iPad Pro 11 de Playwright : tactile, pointeur grossier) :
// la barre « Enregistrer la séance » reste visible.
// B1 : en descendant dans la page, la barre ne s'efface plus.
// B2 : un menu déroulant choisi garde le focus, sans clavier à l'écran : la barre reste visible.
// B3 : clavier virtuel ouvert (hauteur visible réduite pendant la saisie dans un champ) : la barre se cache, puis revient.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/barre-enregistrer-tablette.mjs
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { ajouterElevesFictifs, aller, recharger } from './_coffre.mjs';

const { chromium, devices } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const SORTIE = process.env.SORTIE ?? `${os.tmpdir()}/journalier-navigateur`;
mkdirSync(SORTIE, { recursive: true });
const erreurs = [];
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };
/** Hauteur retirée à l'écran pour imiter le clavier virtuel d'une tablette. */
const HAUTEUR_CLAVIER = 380;
const LARGEUR = 834;
const HAUTEUR = 1100;

const nav = await chromium.launch();
const ctx = await nav.newContext({ ...devices['iPad Pro 11'], viewport: { width: LARGEUR, height: HAUTEUR }, locale: 'fr-BE' });
await ctx.clock.setFixedTime(new Date('2026-11-23T12:00:00'));
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

/** La barre se voit : visible, opaque, et dans l'écran. */
const barreVisible = () => page.locator('.barre-action').evaluate((b) => {
  const style = getComputedStyle(b);
  const r = b.getBoundingClientRect();
  return style.visibility === 'visible' && Number(style.opacity) > 0.9 && r.bottom <= innerHeight && r.top >= 0;
});
/** Attend un état de la barre (les transitions et les événements de défilement arrivent après le geste). */
const attendreBarre = async (visible) => {
  for (let i = 0; i < 20; i += 1) {
    if (await barreVisible() === visible) return true;
    await page.waitForTimeout(50);
  }
  return false;
};

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
await recharger(page);
ok(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'profil tablette : pointeur grossier (le doigt)');
await page.evaluate(() => { location.hash = '#/seance'; });
await page.getByRole('heading', { name: 'Séance', level: 1 }).waitFor();
const eleve = page.getByLabel('Élève accompagné');
await eleve.selectOption('demo-alpha');
ok(await attendreBarre(true), 'au départ, la barre est visible');

/* B1 : descendre dans la page */
ok(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 600), 'la page est assez haute pour défiler');
for (let i = 0; i < 6; i += 1) {
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(80);
}
ok(await page.evaluate(() => scrollY) > 300, 'la page a défilé vers le bas');
await page.waitForTimeout(300);
ok(await attendreBarre(true), 'en descendant, la barre « Enregistrer » reste visible');
await page.screenshot({ path: `${SORTIE}/barre-tablette-defilement.png` });

/* B2 : un menu déroulant garde le focus, sans clavier */
await page.evaluate(() => scrollTo(0, 0));
await eleve.focus();
await eleve.selectOption('demo-alpha');
ok(await page.evaluate(() => document.activeElement?.tagName === 'SELECT'), 'le menu déroulant a le focus');
ok(await attendreBarre(true), 'menu déroulant choisi : la barre reste visible');

/* B3 : clavier virtuel ouvert sur un champ à taper */
const champ = page.getByLabel('Matière', { exact: true });
await champ.focus();
ok(await attendreBarre(true), 'champ touché, clavier pas encore ouvert : la barre est visible');
await page.setViewportSize({ width: LARGEUR, height: HAUTEUR - HAUTEUR_CLAVIER });
ok(await attendreBarre(false), 'clavier ouvert : la barre se cache (elle remonterait au-dessus du clavier)');
await page.setViewportSize({ width: LARGEUR, height: HAUTEUR });
ok(await attendreBarre(true), 'clavier refermé (le champ garde le focus) : la barre revient');
await page.getByRole('heading', { name: 'Séance', level: 1 }).click();
ok(await attendreBarre(true), 'hors du champ : la barre est visible');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await nav.close();
console.log(`Captures dans ${SORTIE}`);
