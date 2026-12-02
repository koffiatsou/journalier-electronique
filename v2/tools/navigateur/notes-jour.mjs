// Vérification dans un vrai navigateur : notes de journée de l'agenda (lot P1).
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/notes-jour.mjs
// La date du jour est figée au lundi 23 novembre 2026.
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { auditerEcran, afficher } from './_accessibilite.mjs';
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

const notesEnregistrees = async (condition) => {
  for (let i = 0; i < 50; i += 1) {
    const r = (await lireBase(page, 'reglages')).find((x) => x.id === 'agenda-notes-jour');
    const notes = r?.valeur ?? [];
    if (condition(notes)) return notes;
    await page.waitForTimeout(100);
  }
  throw new Error('ÉCHEC : les notes attendues ne sont pas enregistrées');
};

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
const periodes = [['08:00', '08:50'], ['08:50', '09:40'], ['09:40', '10:30'], ['10:45', '11:35'], ['11:35', '12:25'], ['13:15', '14:05'], ['14:05', '14:55'], ['14:55', '15:45'], ['', '']]
  .map(([debut, fin], i) => ({ label: `${i + 1}e H`, debut, fin }));
await ecrireBase(page, 'reglages', { id: 'agenda-ecoles', valeur: { trajet: 30, ecoles: [{ id: 'e1', nom: 'École d’essai', periodes }, { id: 'e2', nom: 'Athénée fictif', periodes }] } });
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();

/* 1. Une grève pour toutes les écoles, le lundi */
await page.getByRole('button', { name: 'Note du jour' }).click();
const fenetre = page.getByRole('dialog', { name: 'Note de journée' });
await fenetre.getByRole('button', { name: 'Grève' }).click();
ok(await fenetre.getByRole('textbox', { name: /^Note/ }).inputValue() === 'Grève', 'le raccourci remplit la note');
ok(await fenetre.getByLabel('Premier jour').inputValue() === '2026-11-23', 'la note part du jour affiché');
ok(await fenetre.getByRole('combobox', { name: 'École' }).inputValue() === '', 'par défaut : toutes les écoles');
const fautes = await auditerEcran(page, 'note de journée');
if (fautes.length) afficher(fautes);
ok(fautes.length === 0, 'fenêtre de la note : aucun défaut d’accessibilité');
await page.screenshot({ path: `${SORTIE}/notes-jour-fenetre.png` });
await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
await notesEnregistrees((n) => n.length === 1 && n[0].texte === 'Grève' && !n[0].ecoleId);
ok(true, 'la note est enregistrée pour toutes les écoles');
const bandeau = page.locator('.grille-entete .note-jour', { hasText: 'Grève' });
ok(await bandeau.count() === 1, 'le bandeau « Grève » s’affiche en haut du lundi');

/* 2. Journée pédagogique sur deux jours, pour une seule école */
await page.getByRole('button', { name: 'Note du jour' }).click();
await fenetre.getByRole('textbox', { name: /^Note/ }).fill('Journée pédagogique');
await fenetre.getByLabel('Premier jour').fill('2026-11-25');
await fenetre.getByLabel('Dernier jour').fill('2026-11-26');
await fenetre.getByRole('combobox', { name: 'École' }).selectOption({ label: 'Athénée fictif' });
await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
await notesEnregistrees((n) => n.length === 2);
ok(await page.locator('.grille-entete .note-jour', { hasText: 'Journée pédagogique' }).count() === 2, 'une note sur deux jours apparaît sur chacun');
await page.screenshot({ path: `${SORTIE}/notes-jour-semaine.png`, fullPage: true });
await page.getByRole('combobox', { name: 'École affichée' }).selectOption({ label: 'École d’essai' });
ok(await page.locator('.grille-entete .note-jour', { hasText: 'Journée pédagogique' }).count() === 0, 'la note d’une autre école disparaît avec le filtre');
ok(await bandeau.count() === 1, 'la note de toutes les écoles reste avec le filtre');
await page.getByRole('combobox', { name: 'École affichée' }).selectOption({ label: 'Toutes les écoles' });

/* 3. Vue mois, puis modifier et supprimer */
await page.getByRole('button', { name: 'Mois', exact: true }).click();
ok(await page.locator('.mois .note-jour', { hasText: 'Grève' }).count() === 1, 'la note apparaît aussi dans la vue mois');
await page.screenshot({ path: `${SORTIE}/notes-jour-mois.png`, fullPage: true });
await page.locator('.mois .note-jour', { hasText: 'Grève' }).click();
const modifier = page.getByRole('dialog', { name: 'Modifier la note de journée' });
await modifier.getByRole('textbox', { name: /^Note/ }).fill('Jour de grève');
await modifier.getByRole('button', { name: 'Enregistrer' }).click();
await notesEnregistrees((n) => n.length === 2 && n.some((x) => x.texte === 'Jour de grève'));
ok(true, 'la note est modifiée sans en créer une autre');
await page.locator('.mois .note-jour', { hasText: 'Jour de grève' }).click();
await modifier.getByRole('button', { name: 'Supprimer la note' }).click();
await notesEnregistrees((n) => n.length === 1 && n[0].texte === 'Journée pédagogique');
ok(await page.locator('.mois .note-jour', { hasText: 'grève' }).count() === 0, 'la note supprimée disparaît');

/* 4. Tablette en portrait : la vue jour garde le bandeau lisible */
await page.setViewportSize({ width: 834, height: 1100 });
await page.getByRole('button', { name: 'Jour', exact: true }).click();
await page.getByRole('button', { name: 'Jour suivant' }).click();
await page.getByRole('button', { name: 'Jour suivant' }).click();
ok(await page.locator('.grille-entete .note-jour', { hasText: 'Journée pédagogique' }).isVisible(), 'tablette : le bandeau s’affiche en vue jour');
await page.screenshot({ path: `${SORTIE}/notes-jour-tablette.png`, fullPage: true });

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
