// Vérification dans un vrai navigateur : manuel scolaire et pages (lot P4) — manuel au dossier, reprise depuis un élève
// de la même classe, case « Page(s) » dans la séance, page → section du chapitrage, référence au Journalier.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/manuel-scolaire.mjs
// La date du jour est figée au lundi 23 novembre 2026.
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { afficher, auditerEcran } from './_accessibilite.mjs';
import { ajouterElevesFictifs, aller, ecrireBase, lireBase, recharger } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const SORTIE = process.env.SORTIE ?? `${os.tmpdir()}/journalier-navigateur`;
mkdirSync(SORTIE, { recursive: true });
const erreurs = [];
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

const navigateur = await chromium.launch();
const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-BE' });
await ctx.clock.setFixedTime(new Date('2026-11-23T12:00:00'));
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

const attendre = async (table, condition) => {
  for (let i = 0; i < 50; i += 1) {
    const lignes = await lireBase(page, table);
    if (condition(lignes)) return lignes;
    await page.waitForTimeout(100);
  }
  return lireBase(page, table);
};

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
// Deux élèves de la même classe : Alpha a déjà son manuel de mathématiques, Bêta pas encore.
const dossiers = await lireBase(page, 'eleves');
const alpha = { ...dossiers.find((e) => e.id === 'demo-alpha'), classe: '2C', matieres: ['Mathématiques', 'Français'], enseignants: [{ matiere: 'Mathématiques', nom: 'M. Maths', manuel: 'Croc’Math 2e' }] };
const beta = { ...dossiers.find((e) => e.id === 'demo-beta'), classe: '2C', matieres: ['Mathématiques', 'Français'], enseignants: [] };
await ecrireBase(page, 'eleves', alpha);
await ecrireBase(page, 'eleves', beta);
await recharger(page);

/* 1. Dossier de Bêta : reprendre les manuels d'Alpha (même classe) */
await page.evaluate(() => { location.hash = '#/eleves?eleve=demo-beta'; });
await page.getByRole('button', { name: 'Modifier le dossier' }).click();
await page.getByRole('button', { name: 'Reprendre les manuels de Élève Alpha' }).click();
ok(await page.getByLabel('Manuel de la matière 1').inputValue() === 'Croc’Math 2e', 'le manuel d’Alpha est repris dans le dossier de Bêta');
const fautes = await auditerEcran(page, 'dossier : manuels');
if (fautes.length) afficher(fautes);
ok(fautes.length === 0, 'dossier avec manuels : aucun défaut d’accessibilité');
await page.screenshot({ path: `${SORTIE}/manuel-dossier.png`, fullPage: true });
await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
await attendre('eleves', (l) => l.some((e) => e.id === 'demo-beta' && e.enseignants?.[0]?.manuel === 'Croc’Math 2e'));
ok(true, 'le dossier de Bêta est enregistré avec le manuel');

/* 2. Séance d'Alpha : la case « Page(s) » retrouve la section du manuel */
await page.evaluate(() => { location.hash = '#/seance'; });
await page.getByLabel('Élève accompagné').selectOption({ label: 'Élève Alpha' });
ok(await page.getByLabel(/^Page\(s\)/).count() === 0, 'sans matière : pas de case « Page(s) »');
await page.getByLabel('Matière').fill('Mathématiques');
await page.getByLabel(/^Page\(s\)/).fill('51-52');
await page.getByText('« Les rotations »').first().waitFor();
ok(true, 'la page 51 retrouve la section « Les rotations »');
await page.getByRole('button', { name: 'Reprendre ce titre comme objectif de la leçon' }).click();
ok(await page.getByLabel('Objectif de la leçon').inputValue() === 'Les rotations', 'le titre devient l’objectif de la leçon');
await page.screenshot({ path: `${SORTIE}/manuel-seance.png`, fullPage: true });
await page.getByRole('button', { name: 'Enregistrer la séance' }).click();
const seances = await attendre('seances', (l) => l.length === 1);
ok(seances[0]?.manuel === 'Croc’Math 2e' && seances[0]?.pagesManuel === '51-52', 'la séance garde le manuel et les pages');

/* 3. Le Journalier écrit la référence */
await page.evaluate(() => { location.hash = '#/journalier'; });
await page.getByRole('heading', { name: 'Journalier', level: 1 }).waitFor();
await page.getByRole('button', { name: 'Voir' }).first().click();
await page.locator('main').getByText(/Croc’Math 2e, p\. 51-52/).first().waitFor({ timeout: 10000 });
ok(true, 'le Journalier écrit « Les rotations (Croc’Math 2e, p. 51-52) »');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
