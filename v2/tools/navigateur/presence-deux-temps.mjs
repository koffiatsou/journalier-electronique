// Vérification dans un vrai navigateur : présence en deux temps et cours suspendu (lot P3a).
// « Que s'est-il passé ? », puis une précision seulement si besoin ; le motif d'un cours suspendu
// est écrit dans le Journalier, jamais dans l'export sans nom.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/presence-deux-temps.mjs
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
const CREE = '2026-11-01T10:00:00Z';
const activite = (id, date, debut, matiere) => ({ id, type: 'eleve', eleveId: 'demo-alpha', titre: '', matiere, lieu: '', note: '', date, debut, fin: debut, repetition: 'aucune', creeLe: CREE, modifieLe: CREE });
const precisions = async () => page.locator('fieldset', { hasText: /Précisez|Et vous \?/ }).getByRole('radio').evaluateAll((l) => l.map((r) => r.closest('label')?.textContent?.trim()));

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
await ecrireBase(page, 'activites', activite('a-lundi', '2026-11-23', 1, 'Mathématiques'));
await ecrireBase(page, 'activites', activite('a-mardi', '2026-11-24', 2, 'Français'));
await recharger(page);

/* 1. La séance pose d'abord « Que s'est-il passé ? » */
await page.evaluate(() => { location.hash = '#/seance'; });
await page.getByRole('radio', { name: 'Séance normale' }).waitFor();
const situations = await page.locator('fieldset', { hasText: 'Que s’est-il passé ?' }).getByRole('radio').evaluateAll((l) => l.map((r) => r.closest('label')?.textContent?.trim()));
ok(situations.join('|') === 'Séance normale|Élève absent|Professeur absent|Cours suspendu / annulé|Je suis absent(e)', `cinq situations : ${situations.join(' | ')}`);
ok((await precisions()).length === 0, 'une séance normale ne demande aucune précision');
const fautes = await auditerEcran(page, 'présence en deux temps');
if (fautes.length) afficher(fautes);
ok(fautes.length === 0, 'présence en deux temps : aucun défaut d’accessibilité');
await page.getByRole('radio', { name: 'Élève absent' }).check();
ok((await precisions()).join('|') === 'Séance non tenue|Co-intervention (je reste en classe)|Autre mission|Réattribué à un autre élève', `élève absent : « Et vous ? » (${(await precisions()).join(' | ')})`);
ok(await page.getByRole('radio', { name: 'Séance non tenue' }).isChecked(), 'la première précision est choisie d’office');
await page.getByRole('radio', { name: 'Cours suspendu / annulé' }).check();
await page.locator('.motif-absence').getByRole('button', { name: 'Conseil de classe' }).waitFor();
ok(true, 'cours suspendu : les motifs sont proposés');
await page.screenshot({ path: `${SORTIE}/presence-deux-temps.png`, fullPage: true });

/* 2. Depuis l'agenda : « Cours suspendus » par une note « Journée pédagogique » */
await ecrireBase(page, 'reglages', { id: 'agenda-notes-jour', valeur: [{ id: 'n1', texte: 'Journée pédagogique', du: '2026-11-24', au: '2026-11-24', creeLe: CREE, modifieLe: CREE }] });
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();
await page.locator('.grille-entete .note-jour', { hasText: 'Journée pédagogique' }).click();
await page.getByRole('button', { name: 'Les cours n’ont pas lieu : enregistrer et marquer les créneaux' }).click();
const fenetre = page.getByRole('dialog', { name: 'Cours suspendus' });
await fenetre.getByText('1 créneau sera marqué').waitFor();
ok(await fenetre.getByRole('button', { name: 'Journée pédagogique' }).getAttribute('aria-pressed') === 'true', 'le motif Journée pédagogique est déjà choisi');
await fenetre.getByRole('button', { name: 'Marquer ces créneaux' }).click();
const seances = await attendre('seances', (l) => l.length === 1);
ok(seances[0]?.presence === 'cours_suspendu' && seances[0]?.motifSuspension === 'journee_pedagogique', 'la séance du mardi : cours suspendu, journée pédagogique');

/* 3. Le Journalier écrit le motif */
await page.evaluate(() => { location.hash = '#/journalier'; });
await page.getByRole('heading', { name: 'Journalier', level: 1 }).waitFor();
await page.getByRole('radio', { name: 'Année scolaire' }).click();
await page.getByRole('button', { name: 'Voir' }).first().click();
await page.locator('main').getByText(/Cours suspendu \(/).first().waitFor({ timeout: 10000 });
const journalier = await page.locator('main').innerText();
ok(/Cours suspendu \(journée pédagogique\)/.test(journalier), `le Journalier écrit « Cours suspendu (journée pédagogique) » (${journalier.match(/.*Cours suspendu.*/)?.[0]})`);

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
