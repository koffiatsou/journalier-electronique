// Vérification dans un vrai navigateur : copier, couper et coller dans l'agenda (lot P7).
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/agenda-copier-coller.mjs   (PLAYWRIGHT=<chemin> si besoin)
// La date du jour est figée au lundi 7 décembre 2026 (hors vacances). Données fictives uniquement.
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { ajouterElevesFictifs, aller, ecrireBase, lireBase, recharger } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const SORTIE = process.env.SORTIE ?? `${os.tmpdir()}/journalier-navigateur`;
mkdirSync(SORTIE, { recursive: true });
const erreurs = [];
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

const navigateur = await chromium.launch();
const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-BE' });
await ctx.clock.setFixedTime(new Date('2026-12-07T12:00:00'));
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

const maintenant = '2026-12-01T10:00:00Z';
const outils = { id: 'act-outils', type: 'administratif', titre: 'Création d’outils', lieu: '', note: '', date: '2026-12-07', debut: 2, fin: 3, repetition: 'aucune', creeLe: maintenant, modifieLe: maintenant };
const seance = {
  id: 's-mardi', eleveId: 'demo-alpha', date: '2026-12-08', periodeDebut: '1e H', periodeFin: '1e H', matiere: 'Mathématiques', niveauScolaire: '', forme: '',
  presence: 'present', interventions: [], objectifLecon: 'Objectif fictif', contenuClasse: '', monObjectif: '', observations: [], remarque: '', competences: [],
  precisionCompetence: '', situationAide: 'none', aides: [], precisionAide: '', transfert: null, suite: { actions: [], modalite: '', objectif: '', collaborations: [], precision: '' },
  creeLe: maintenant, modifieLe: maintenant
};
const cellule = (date, periode) => page.locator(`.cellule[data-date="${date}"][data-periode="${periode}"]`);
const survoler = async (date, periode) => {
  const b = await cellule(date, periode).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
};
const activites = () => lireBase(page, 'activites');
const bandeau = page.locator('.agenda-collage');

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
await ecrireBase(page, 'activites', outils);
await ecrireBase(page, 'seances', seance);
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();
await page.getByRole('heading', { name: 'Agenda', level: 1 }).waitFor();
ok(/Ctrl\+C/.test(await page.locator('.aide-gestes').innerText()), 'une aide explique le glisser et les raccourcis (souris)');

// 1. Bouton « Copier » du panneau, puis plusieurs collages en touchant des créneaux.
await page.locator('.evt', { hasText: 'Création d’outils' }).click();
ok(await page.getByRole('button', { name: 'Dupliquer à la semaine suivante' }).count() === 0, '« Dupliquer à la semaine suivante » est remplacé');
await page.getByRole('button', { name: 'Copier', exact: true }).click();
await bandeau.waitFor();
ok(/copiée/.test(await bandeau.innerText()), 'le bandeau dit que l’activité est copiée');
ok(await page.locator('.panneau').count() === 0, 'le panneau se referme : la grille est libre pour choisir le créneau');
await cellule('2026-12-09', 5).click();
await cellule('2026-12-10', 0).click();
await page.waitForTimeout(300);
let liste = await activites();
ok(liste.length === 3, `deux collages, deux nouvelles activités (${liste.length})`);
ok(liste.some((a) => a.date === '2026-12-09' && a.debut === 5 && a.fin === 6 && a.titre === 'Création d’outils'), 'la copie garde son titre et sa durée (2 périodes)');
ok(liste.every((a) => a.repetition === 'aucune'), 'une copie vaut pour une seule date');
await page.screenshot({ path: `${SORTIE}/agenda-collage.png` });
await page.getByRole('button', { name: 'Terminer' }).click();
ok(await bandeau.count() === 0, '« Terminer » quitte le mode collage');
await cellule('2026-12-11', 7).click();
await page.getByRole('region', { name: 'Nouvelle activité' }).waitFor();
ok(true, 'hors collage, un clic sur un créneau vide ouvre de nouveau « Nouvelle activité »');
await page.getByLabel('Fermer le panneau').click();

// 2. Clavier PC : Ctrl+C puis Ctrl+V sous la souris ; un créneau occupé est signalé ; Échap termine.
await page.locator('.evt', { hasText: 'Création d’outils' }).first().click();
await page.keyboard.press('Control+c');
await bandeau.waitFor();
await survoler('2026-12-11', 4);
await page.keyboard.press('Control+v');
await page.waitForTimeout(300);
ok((await activites()).some((a) => a.date === '2026-12-11' && a.debut === 4), 'Ctrl+V colle sur le créneau sous la souris');
await survoler('2026-12-07', 2);
await page.keyboard.press('Control+v');
await page.getByText(/déjà occupé/).first().waitFor();
ok(true, 'coller sur un créneau occupé : c’est permis, avec un message');
await page.keyboard.press('Escape');
ok(await bandeau.count() === 0, 'Échap termine le collage');

// 3. Clavier Mac : Cmd+X puis Cmd+V déplace (un seul collage).
const avantCoupe = (await activites()).length;
await page.locator('.evt[aria-label*="mercredi 9"]', { hasText: 'Création d’outils' }).click();
await page.keyboard.press('Meta+x');
await bandeau.waitFor();
ok(/à déplacer/.test(await bandeau.innerText()), 'Cmd+X (Mac) : le bandeau annonce un déplacement');
await survoler('2026-12-08', 6);
await page.keyboard.press('Meta+v');
await page.waitForTimeout(300);
liste = await activites();
ok(liste.length === avantCoupe, 'couper-coller ne crée rien : l’activité est déplacée');
ok(liste.some((a) => a.date === '2026-12-08' && a.debut === 6) && !liste.some((a) => a.date === '2026-12-09' && a.debut === 5), 'elle est passée du mercredi (6e H) au mardi (7e H)');
ok(await bandeau.count() === 0, 'après un déplacement, le mode collage se termine');

// 4. Vue Mois : toucher un jour y colle l'activité, aux mêmes périodes.
await page.locator('.evt', { hasText: 'Création d’outils' }).first().click();
await page.getByRole('button', { name: 'Copier', exact: true }).click();
await page.getByRole('group', { name: 'Affichage' }).getByRole('button', { name: 'Mois', exact: true }).click();
await page.locator('.mois-case[data-date="2026-12-15"] .mois-jour').click();
await page.waitForTimeout(300);
ok((await activites()).some((a) => a.date === '2026-12-15' && a.debut === 2 && a.fin === 3), 'vue Mois : la copie arrive le 15, mêmes périodes');
await page.getByRole('button', { name: 'Terminer' }).click();
await page.getByRole('group', { name: 'Affichage' }).getByRole('button', { name: 'Semaine', exact: true }).click();

// 5. Une séance encodée sans planification ne se copie pas.
await page.locator('.evt.realise').first().click();
await page.keyboard.press('Control+c');
await page.getByText(/ne se copie pas ici/).first().waitFor();
ok(await bandeau.count() === 0, 'séance sans planification : message, pas de mode collage');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
