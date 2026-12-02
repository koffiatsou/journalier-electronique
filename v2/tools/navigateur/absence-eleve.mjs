// Vérification dans un vrai navigateur : élève absent (lot P3b) — « Pourquoi l'élève est absent », « Et vous ? »,
// réattribution à un autre élève (sa séance s'ouvre au même créneau) et motif écrit au Journalier, jamais son nom.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/absence-eleve.mjs
// La date du jour est figée au lundi 23 novembre 2026.
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { afficher, auditerEcran } from './_accessibilite.mjs';
import { ajouterElevesFictifs, aller, lireBase } from './_coffre.mjs';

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
await page.evaluate(() => { location.hash = '#/seance'; });
await page.getByLabel('Élève accompagné').selectOption({ label: 'Élève Alpha' });
await page.getByLabel('Matière').fill('Mathématiques');
await page.getByLabel('Première période').selectOption('3e H');

/* 1. Élève absent : pourquoi, et ce que l'agent a fait du créneau */
await page.getByRole('radio', { name: 'Élève absent' }).check();
const pourquoi = page.locator('.motif-absence');
await pourquoi.getByRole('button', { name: 'Rendez-vous PMS / médical' }).click();
await page.getByRole('radio', { name: 'Réattribué à un autre élève' }).check();
await page.getByRole('button', { name: 'Enregistrer la séance' }).click();
await page.getByText('Choisissez l’élève vu à la place.').first().waitFor();
ok(true, 'réattribution sans élève : l’enregistrement est refusé, avec le message sous le champ');
await page.getByLabel(/^Élève vu à la place/).selectOption({ label: 'Élève Bêta' });
const fautes = await auditerEcran(page, 'élève absent');
if (fautes.length) afficher(fautes);
ok(fautes.length === 0, 'élève absent : aucun défaut d’accessibilité');
await page.screenshot({ path: `${SORTIE}/absence-eleve.png`, fullPage: true });
await page.getByRole('button', { name: 'Enregistrer la séance' }).click();

/* 2. La séance de l'élève vu à la place s'ouvre, au même créneau */
const seances = await attendre('seances', (l) => l.length === 1);
const absente = seances[0];
ok(absente?.presence === 'absent_eleve' && absente.motifAbsenceEleve === 'medical' && absente.missionAgent === 'reattribution' && absente.reattribueA === 'demo-beta', 'séance enregistrée : absent, rendez-vous PMS, réattribuée à Bêta');
await page.getByText(/Séance de Élève Bêta à encoder/).first().waitFor();
ok(await page.getByLabel('Élève accompagné').inputValue() === 'demo-beta', 'la séance de Bêta est ouverte');
ok(await page.getByLabel('Première période').inputValue() === '3e H' && await page.getByRole('radio', { name: 'Séance normale' }).isChecked(), 'même créneau, séance normale');

/* 3. Le Journalier de l'élève absent écrit le motif, jamais l'autre élève */
await page.evaluate(() => { location.hash = '#/journalier'; });
await page.getByRole('heading', { name: 'Journalier', level: 1 }).waitFor();
await page.getByRole('button', { name: 'Voir' }).first().click();
await page.locator('main').getByText(/Élève absent \(/).first().waitFor({ timeout: 10000 });
// Le texte de la page, sans les listes de choix (le sélecteur « Élève » nomme tous les élèves).
const journalier = await page.locator('main').evaluate((m) => { const copie = m.cloneNode(true); copie.querySelectorAll('select').forEach((x) => x.remove()); return copie.textContent ?? ''; });
ok(/Élève absent \(rendez-vous PMS \/ médical\) — séance non tenue\./.test(journalier), 'le Journalier écrit « Élève absent (rendez-vous PMS / médical) »');
ok(!/Bêta|réattribu/i.test(journalier), 'le Journalier n’écrit jamais l’élève vu à la place');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
