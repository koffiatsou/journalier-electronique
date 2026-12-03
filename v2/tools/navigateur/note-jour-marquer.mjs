// Vérification dans un vrai navigateur : depuis une note de journée, « enregistrer et marquer les créneaux ».
// N1 : sans créneau à marquer (cours annulé dans l'agenda), pas de bouton sans issue : la note dit pourquoi.
// N2 : un changement non enregistré de la note (dernier jour) est enregistré avant d'ouvrir « Cours suspendus ».
// N3 : la fenêtre « Cours suspendus » signale le cours annulé ; la fenêtre de marquage n'écrit « aucun créneau » qu'une fois.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/note-jour-marquer.mjs
// La date du jour est figée au lundi 30 novembre 2026.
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
await ctx.clock.setFixedTime(new Date('2026-11-30T12:00:00'));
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
const cours = (id, date, extra = {}) => ({ id, type: 'eleve', eleveId: 'demo-alpha', titre: '', matiere: 'Mathématiques', lieu: '', note: '', date, debut: 1, fin: 1, repetition: 'aucune', creeLe: CREE, modifieLe: CREE, ...extra });

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
// Lundi : cours annulé à la main dans l'agenda. Mardi : cours prévu. La note ne couvre d'abord que le lundi.
await ecrireBase(page, 'activites', cours('a-lundi', '2026-11-30', { etats: { '2026-11-30': 'annule' } }));
await ecrireBase(page, 'activites', cours('a-mardi', '2026-12-01'));
await ecrireBase(page, 'reglages', { id: 'agenda-notes-jour', valeur: [{ id: 'n1', texte: 'Journée pédagogique', du: '2026-11-30', au: '2026-11-30', creeLe: CREE, modifieLe: CREE }] });
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();

/* N1 : rien à marquer → pas de bouton, une explication */
await page.locator('.grille-entete .note-jour', { hasText: 'Journée pédagogique' }).first().click();
const note = page.getByRole('dialog', { name: 'Modifier la note de journée' });
await note.waitFor();
const marquer = note.getByRole('button', { name: /marquer les créneaux/ });
ok(await marquer.count() === 0, 'note sur un jour sans créneau à marquer : pas de bouton « marquer »');
ok(await note.getByText('Aucun créneau d’élève à marquer ces jours-là.').isVisible(), 'la note dit qu’il n’y a aucun créneau à marquer');
ok(await note.getByText('1 créneau est annulé dans l’agenda').isVisible(), 'la note signale le cours annulé et comment le marquer');
ok(await note.getByRole('button', { name: 'Enregistrer', exact: true }).isVisible(), '« Enregistrer » reste là');
const fautes = await auditerEcran(page, 'note de journée : rien à marquer');
if (fautes.length) afficher(fautes);
ok(fautes.length === 0, 'note de journée : aucun défaut d’accessibilité');
await page.screenshot({ path: `${SORTIE}/note-jour-rien-a-marquer.png` });

/* N2 : le dernier jour change sans être enregistré ; le bouton enregistre d'abord */
await note.getByLabel('Dernier jour').fill('2026-12-01');
await marquer.waitFor();
ok(await marquer.textContent() === 'Les cours n’ont pas lieu : enregistrer et marquer les créneaux', 'avec le mardi, le bouton apparaît et dit qu’il enregistre');
await marquer.click();
const notes = await attendre('reglages', (l) => l.find((r) => r.id === 'agenda-notes-jour')?.valeur?.[0]?.au === '2026-12-01');
ok(notes.find((r) => r.id === 'agenda-notes-jour')?.valeur?.[0]?.au === '2026-12-01', 'la note est enregistrée avec le nouveau dernier jour');
const fenetre = page.getByRole('dialog', { name: 'Cours suspendus' });
await fenetre.getByText('1 créneau sera marqué').waitFor();
ok(await fenetre.getByLabel('Dernier jour').inputValue() === '2026-12-01', '« Cours suspendus » part des dates à l’écran, pas de l’ancienne note');
ok(await fenetre.getByRole('button', { name: 'Journée pédagogique' }).getAttribute('aria-pressed') === 'true', 'le motif Journée pédagogique est déjà choisi');

/* N3 : le cours annulé est signalé ; on marque le mardi */
ok(await fenetre.getByText('1 créneau est annulé dans l’agenda').isVisible(), '« Cours suspendus » signale aussi le cours annulé');
await page.screenshot({ path: `${SORTIE}/note-jour-cours-suspendus.png` });
await fenetre.getByRole('button', { name: 'Marquer ces créneaux' }).click();
const seances = await attendre('seances', (l) => l.length === 1);
ok(seances.length === 1 && seances[0].date === '2026-12-01' && seances[0].presence === 'cours_suspendu', 'seul le mardi reçoit « Cours suspendu »');

/* Rien de plus à marquer : la note le dit, « Cours suspendus » n'écrit « aucun créneau » qu'une fois */
await page.locator('.grille-entete .note-jour', { hasText: 'Journée pédagogique' }).first().click();
await note.getByText('1 créneau a déjà sa séance').waitFor();
ok(await marquer.count() === 0, 'tout est marqué : plus de bouton « marquer »');
await note.getByRole('button', { name: 'Annuler' }).click();
// Même fenêtre de marquage, ouverte par « Je suis absent(e) » sur les deux jours.
await page.getByRole('button', { name: 'Je suis absent(e)' }).click();
const absent = page.getByRole('dialog', { name: 'Je suis absent(e)' });
await absent.getByLabel('Dernier jour').fill('2026-12-01');
await absent.getByText('1 créneau a déjà sa séance').waitFor();
ok(await absent.getByText('Aucun créneau d’élève à marquer ces jours-là.').count() === 1, '« Aucun créneau » n’est écrit qu’une fois');
await absent.getByRole('button', { name: 'Annuler' }).click();

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
