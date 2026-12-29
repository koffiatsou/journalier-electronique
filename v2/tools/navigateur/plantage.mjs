// Vérification dans un vrai navigateur : un écran qui plante ne laisse plus une page blanche (29 décembre 2026).
// Lancer : npm run dev (port 5199), puis  LANG=C.UTF-8 node tools/navigateur/plantage.mjs
// 1. Une séance abîmée dans la base fait planter le Journalier : message, menu utilisable, « Réessayer ».
// 2. Le cadre plante à son tour (titre de l'onglet refusé) : page entière de secours, « Recharger », verrouillage automatique.
import { aller, entrer, lireBase, modifierBase, recharger } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

const nav = await chromium.launch();
const page = await nav.newPage({ viewport: { width: 1180, height: 820 }, locale: 'fr-BE' });
page.setDefaultTimeout(10_000);
await page.clock.install({ time: new Date('2026-11-04T12:00:00') });
await page.addInitScript(() => {
  const titre = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
  Object.defineProperty(document, 'title', {
    get: () => titre.get.call(document),
    set: (v) => { if (globalThis.__cadreCasse) throw new Error('Panne simulée du cadre'); titre.set.call(document, v); }
  });
});
const ecran = (hash) => page.evaluate((h) => { location.hash = h; }, hash);
const secours = page.getByRole('heading', { name: 'Cet écran n’a pas pu s’afficher', level: 1 });

await aller(page, URL_APP);
await page.getByRole('button', { name: 'Charger les données d’essai' }).click();
await page.getByText('Données d’essai chargées').waitFor();
await recharger(page);

/* ───────── un seul écran plante ───────── */
const { id, matiere } = (await lireBase(page, 'seances')).find((s) => s.presence === 'present');
await modifierBase(page, 'seances', id, (s) => ({ ...s, matiere: null }));
await page.evaluate(() => { location.hash = '#/synchro'; });
await recharger(page);
await ecran('#/journalier');
await secours.waitFor();
ok(true, 'écran planté : un message remplace la page blanche');
ok(await page.getByRole('link', { name: 'Agenda' }).isVisible(), 'écran planté : le menu reste là');
await page.getByRole('button', { name: 'Réessayer' }).click();
await secours.waitFor();
ok(true, 'écran planté : « Réessayer » ne fait pas tomber le reste tant que la cause demeure');
await page.getByRole('link', { name: 'Synchro' }).click();
await page.getByRole('heading', { name: 'Synchronisation', level: 1 }).waitFor();
ok(await secours.count() === 0, 'écran planté : les autres écrans s’affichent normalement');
await modifierBase(page, 'seances', id, (s) => ({ ...s, matiere }));
await recharger(page);
await ecran('#/journalier');
await page.getByRole('heading', { name: 'Journalier', level: 1 }).waitFor();
ok((await lireBase(page, 'seances')).some((s) => s.id === id), 'écran planté : rien n’a été supprimé de la base');

/* ───────── le cadre plante ───────── */
const arret = page.getByRole('heading', { name: 'Le Journalier s’est arrêté', level: 1 });
await page.evaluate(() => { globalThis.__cadreCasse = true; });
await ecran('#/eleves');
await arret.waitFor();
ok(true, 'cadre planté : une page de secours s’affiche');
await page.getByRole('button', { name: 'Recharger le Journalier' }).click();
await arret.waitFor({ state: 'detached' });
await entrer(page);
await page.getByRole('heading', { name: 'Élèves', level: 1 }).waitFor();
ok(true, 'cadre planté : « Recharger » rouvre le Journalier au même écran');

await page.evaluate(() => { globalThis.__cadreCasse = true; });
await ecran('#/accueil');
await arret.waitFor();
await page.clock.runFor(16 * 60 * 1000);
await page.getByRole('heading', { name: 'Journalier verrouillé' }).waitFor();
ok(true, 'cadre planté : le verrouillage automatique fonctionne toujours');
await nav.close();
console.log('Écran planté : tout est bon.');
