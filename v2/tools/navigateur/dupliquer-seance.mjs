// Vérification dans un vrai navigateur : dupliquer une séance pour un autre élève de la classe (lot « Dupliquer une séance »).
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/dupliquer-seance.mjs   (PLAYWRIGHT=<chemin> si besoin)
// La date du jour est figée au lundi 26 octobre 2026. Données fictives uniquement.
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
await ctx.clock.setFixedTime(new Date('2026-10-26T12:00:00'));
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

const origine = {
  id: 's-origine', eleveId: 'demo-alpha', date: '2026-10-21', periodeDebut: '2e H', periodeFin: '3e H', matiere: 'Mathématiques', niveauScolaire: '', forme: '',
  presence: 'present', interventions: ['Accompagnement individuel'], objectifLecon: 'Comparer des fractions', contenuClasse: 'Exercices p. 12', monObjectif: 'Objectif propre à Alpha',
  observations: [{ texte: 'Entre dans la tâche', niveau: 2 }], remarque: 'Remarque propre à Alpha', competences: [], precisionCompetence: '', situationAide: 'none', aides: [], precisionAide: '',
  transfert: null, suite: { actions: [], modalite: '', objectif: '', collaborations: [], precision: '' }, climat: 'agite', enseignant: 'M. Fictif',
  creeLe: '2026-10-21T10:00:00Z', modifieLe: '2026-10-21T10:00:00Z'
};
// Un élève fictif de la même classe qu'« Alpha » (1CB) : il doit être proposé en premier.
const gamma = { id: 'test-gamma', nom: 'Gamma', prenom: 'Élève', classe: '1CB', ecole: 'École d’essai', titulaire: 'M. Test', dateNaissance: '', matieres: ['Mathématiques'] };

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
await ecrireBase(page, 'eleves', gamma);
await ecrireBase(page, 'seances', origine);
await recharger(page);

// 1. Depuis l'agenda : la case de la séance encodée propose la duplication.
await page.getByRole('link', { name: 'Agenda' }).click();
await page.getByRole('heading', { name: 'Agenda', level: 1 }).waitFor();
await page.getByRole('button', { name: 'Semaine précédente' }).click();
await page.locator('.evt.realise').first().click();
await page.getByRole('region', { name: 'Séance réalisée' }).getByRole('button', { name: 'Dupliquer pour un autre élève' }).click();
const fenetre = page.getByRole('dialog', { name: 'Dupliquer pour un autre élève' });
await fenetre.waitFor();
const liste = fenetre.getByLabel('Élève');
ok((await liste.inputValue()) === 'test-gamma', 'l’élève de la même classe est proposé en premier');
ok((await liste.locator('optgroup').first().getAttribute('label')) === 'Même classe (1CB)', 'la liste montre d’abord le groupe « Même classe »');
ok((await liste.locator('option[value="demo-alpha"]').count()) === 0, 'l’élève de la séance d’origine n’est pas proposé');
await page.screenshot({ path: `${SORTIE}/dupliquer-seance-fenetre.png` });
await fenetre.getByRole('button', { name: 'Dupliquer et ouvrir la séance' }).click();

// 2. La nouvelle séance s'ouvre avec la partie commune seulement.
await page.getByRole('heading', { name: 'Nouvelle séance', level: 1 }).waitFor();
ok(page.url().includes('#/seance'), 'la copie s’ouvre dans l’écran Séance');
ok((await page.getByLabel('Objectif de la leçon').inputValue()) === 'Comparer des fractions', 'l’objectif de la leçon est repris');
ok((await page.locator('select, input').evaluateAll((els) => els.some((e) => e.value === '3e H'))), 'les périodes sont reprises');
ok((await lireBase(page, 'seances')).length === 1, 'rien n’est enregistré avant « Enregistrer »');
await page.screenshot({ path: `${SORTIE}/dupliquer-seance-copie.png`, fullPage: true });

// L'objectif de la leçon repris suffit au Journalier : pas de question « Aucun point noté ».
await page.getByRole('button', { name: 'Enregistrer la séance' }).click();
await page.locator('.seance-dupliquer').waitFor();
await page.screenshot({ path: `${SORTIE}/dupliquer-seance-bandeau.png` });
const toutes = await lireBase(page, 'seances');
const copie = toutes.find((x) => x.id !== 's-origine');
ok(toutes.length === 2 && copie?.eleveId === 'test-gamma', 'la copie est enregistrée pour l’élève choisi');
ok(copie.climat === 'agite' && copie.enseignant === 'M. Fictif', 'climat et enseignant sont repris');
ok(copie.observations.length === 0 && copie.remarque === '' && copie.monObjectif === '', 'rien de propre à l’élève d’origine (observations, remarque, mon objectif)');
ok(copie.contenuClasse === '', '« Contenu vu en classe » (caché pour un élève présent) n’est pas recopié');

// 3. Juste après l'enregistrement : la proposition de dupliquer encore (troisième élève de la classe).
await page.locator('.seance-dupliquer').getByRole('button', { name: 'Dupliquer pour un autre élève' }).click();
await fenetre.waitFor();
ok((await fenetre.getByLabel('Élève').inputValue()) === 'demo-alpha', 'depuis la copie de Gamma, Alpha (même classe) est proposé');
await fenetre.getByRole('button', { name: 'Annuler' }).click();
await page.locator('.seance-dupliquer').getByRole('button', { name: 'Non merci' }).click();
ok((await page.locator('.seance-dupliquer').count()) === 0, '« Non merci » retire la proposition');

// 4. Une séance ouverte pour modification : le bouton attend l'enregistrement des changements.
await page.getByRole('link', { name: 'Agenda' }).click();
await page.getByRole('button', { name: 'Semaine précédente' }).click();
await page.locator('.evt.realise', { hasText: /Alpha/ }).first().click();
await page.getByRole('button', { name: 'Ouvrir la séance' }).click();
await page.getByRole('heading', { name: /Modifier la séance/, level: 1 }).waitFor();
const bouton = page.getByRole('button', { name: 'Dupliquer pour un autre élève' });
ok((await bouton.getAttribute('aria-disabled')) === null, 'séance ouverte sans changement : la duplication est possible');
await page.getByLabel('Objectif de la leçon').fill('Changement non enregistré');
ok((await bouton.getAttribute('aria-disabled')) === 'true', 'après un changement non enregistré, il faut d’abord enregistrer');
await page.screenshot({ path: `${SORTIE}/dupliquer-seance-modification.png` });

// 5. Une séance d'absence (co-intervention) ne se duplique pas.
await ecrireBase(page, 'seances', { ...origine, id: 's-coteach', date: '2026-10-23', periodeDebut: '6e H', periodeFin: '6e H', presence: 'absent_eleve_coteach', observations: [] });
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();
await page.getByRole('button', { name: 'Semaine précédente' }).click();
await page.locator('.evt', { hasText: /Alpha/ }).last().click();
const panneauSeance = page.getByRole('region', { name: 'Séance réalisée' });
await panneauSeance.waitFor();
ok(/vendredi 23/.test(await panneauSeance.innerText()), 'la case ouverte est celle de la co-intervention (vendredi 23)');
ok((await panneauSeance.getByRole('button', { name: 'Dupliquer pour un autre élève' }).count()) === 0, 'élève absent (co-intervention) : pas de duplication proposée');

// 6. Un cours planifié dont la séance est encodée : le panneau de l'activité propose aussi la duplication ; un cours sans séance, non.
await ecrireBase(page, 'activites', { id: 'act-planifie', type: 'eleve', eleveId: 'demo-alpha', titre: '', matiere: 'Mathématiques', lieu: '', note: '', date: '2026-10-21', debut: 1, fin: 2, repetition: 'aucune', creeLe: '2026-10-20T10:00:00Z', modifieLe: '2026-10-20T10:00:00Z' });
await ecrireBase(page, 'activites', { id: 'act-a-venir', type: 'eleve', eleveId: 'demo-alpha', titre: '', matiere: 'Français', lieu: '', note: '', date: '2026-10-28', debut: 4, fin: 4, repetition: 'aucune', creeLe: '2026-10-20T10:00:00Z', modifieLe: '2026-10-20T10:00:00Z' });
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();
await page.getByRole('heading', { name: 'Agenda', level: 1 }).waitFor();
await page.locator('.evt', { hasText: /Français/ }).first().click();
const panneau = page.getByRole('region', { name: 'Modifier l’activité' });
await panneau.waitFor();
ok((await panneau.getByRole('button', { name: 'Dupliquer pour un autre élève' }).count()) === 0, 'cours pas encore encodé : rien à dupliquer');
await page.getByRole('button', { name: 'Semaine précédente' }).click();
await page.locator('.evt.realise', { hasText: /Alpha/ }).first().click();
await panneau.getByRole('button', { name: 'Dupliquer pour un autre élève' }).click();
await fenetre.waitFor();
ok((await fenetre.getByLabel('Élève').inputValue()) === 'test-gamma', 'cours planifié et encodé : la duplication part de sa séance');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
