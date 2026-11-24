// Chapitrage d'un manuel (Croc'Math 1re à 4e) : un objectif qui reprend le titre d'une section du manuel retrouve ses trois niveaux de compétences.
// Lancer : npm run dev (port 5199), puis  LANG=C.UTF-8 node tools/navigateur/chapitrage.mjs   (URL_APP pour un autre port)
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { aller } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const SORTIE = process.env.SORTIE ?? `${os.tmpdir()}/journalier-navigateur`;
mkdirSync(SORTIE, { recursive: true });
const echecs = [];
const erreurs = [];
const ok = (cond, msg) => { if (!cond) { echecs.push(msg); console.log(`✗ ${msg}`); } else console.log(`✓ ${msg}`); };

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-BE' });
await ctx.clock.setFixedTime(new Date('2026-11-04T12:00:00'));
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));
await aller(page, URL_APP);
await page.getByRole('button', { name: 'Charger les données d’essai' }).click();
await page.getByText('Données d’essai chargées').waitFor();
await page.evaluate(() => { location.hash = '#/seance'; });
await page.getByLabel('Élève accompagné').selectOption({ label: 'Élève Alpha' });
await page.getByLabel('Matière').fill('Mathématiques');
await page.getByLabel(/^Classe ou niveau/).fill('S2');

/** Écrit l'objectif de la leçon et rend la zone des pistes de la rubrique Compétence. */
async function pistesPour(objectif) {
  // Comme une personne : l'objectif s'écrit dans la rubrique 1, puis on ouvre la rubrique Compétence.
  await page.locator('.barre-etape', { hasText: 'Créneau' }).click();
  await page.getByLabel(/Objectif de la leçon/).fill(objectif);
  await page.locator('.barre-etape', { hasText: 'Compétence' }).click();
  // Les pistes se recalculent 300 ms après la dernière frappe.
  await page.waitForTimeout(1200);
  return page.locator('#etape-corps-2');
}

let zone = await pistesPour('PGCD');
await zone.locator('.sequence-titre').waitFor();
ok((await zone.locator('.sequence-titre').innerText()) === 'Croc’Math 2e · Autour de la divisibilité', 'PGCD : le chapitre du manuel est nommé');
ok((await zone.locator('.sequence-competence').innerText()).includes('PGCD et du PPCM'), 'PGCD : la compétence du chapitre est affichée');
const lignes = await zone.locator('li.point').allInnerTexts();
ok(lignes.some((t) => /Définir le plus grand commun diviseur/.test(t)), 'PGCD : un niveau « connaître » (définir le PGCD)');
ok(lignes.some((t) => /Calculer le PGCD de deux nombres/.test(t)), 'PGCD : un niveau « appliquer » (calculer le PGCD)');
ok(lignes.some((t) => /Résoudre un problème de partage/.test(t)), 'PGCD : un niveau « transférer » (problème de partage)');
await page.screenshot({ path: `${SORTIE}/chapitrage-pgcd.png` });

// Garder une piste la range dans la séance, sans niveau.
await zone.getByRole('button', { name: /^Garder : Calculer le PGCD de deux nombres/ }).click();
ok((await zone.locator('li.point', { hasText: 'Calculer le PGCD de deux nombres' }).count()) >= 1, 'PGCD : la piste gardée reste visible dans la séance');

zone = await pistesPour('PPCM');
await zone.locator('.sequence-titre').waitFor();
ok((await zone.locator('.sequence-titre').innerText()).endsWith('Autour de la divisibilité'), 'PPCM : même chapitre');

zone = await pistesPour('Plus Petit Commun Multiple');
await zone.locator('.sequence-titre').waitFor();
ok((await zone.locator('li.point').allInnerTexts()).some((t) => /Définir le plus petit commun multiple/.test(t)), 'le titre du manuel retrouve la définition du PPCM');

// Une autre année du manuel : un élève de 3e (S3) qui travaille « Le théorème de Pythagore ».
await page.locator('.barre-etape', { hasText: 'Créneau' }).click();
await page.getByLabel(/^Classe ou niveau/).fill('S3');
zone = await pistesPour('Le théorème de Pythagore');
await zone.locator('.sequence-titre').waitFor();
ok((await zone.locator('.sequence-titre').innerText()) === 'Croc’Math 3e · Pythagore et racines', 'Pythagore en 3e : le chapitre du manuel passe devant les séquences officielles');

zone = await pistesPour('révisions');
await page.waitForTimeout(500);
ok((await zone.locator('.sequence-titre').count()) === 0, 'un objectif vague ne propose aucun chapitre');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.slice(0, 2).join(' | ')}` : ''}`);
await nav.close();
if (echecs.length) { console.log(`\n${echecs.length} échec(s)`); process.exit(1); }
console.log('\nTout est bon.');
