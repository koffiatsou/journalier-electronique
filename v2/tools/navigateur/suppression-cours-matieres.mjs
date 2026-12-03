// Vérification dans un vrai navigateur : supprimer un cours de l'agenda (séance encodée comprise) et garder au dossier
// la matière saisie pour un élève.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/suppression-cours-matieres.mjs
// La date du jour est figée au lundi 26 octobre 2026.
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

const seance = (id, extra) => ({
  id, eleveId: 'demo-alpha', date: '2026-10-26', periodeDebut: '2e H', periodeFin: '2e H', matiere: 'Mathématiques', niveauScolaire: '', forme: '',
  presence: 'present', interventions: [], objectifLecon: '', contenuClasse: '', monObjectif: '', observations: [], remarque: '', competences: [],
  precisionCompetence: '', situationAide: 'none', aides: [], precisionAide: '', transfert: 'observed', suite: { actions: [], modalite: '', objectif: '', collaborations: [], precision: '' }, creeLe: '2026-10-26T10:00:00Z', modifieLe: '2026-10-26T10:00:00Z', ...extra
});
const activite = (id, extra) => ({ id, type: 'eleve', eleveId: 'demo-alpha', titre: '', lieu: '', note: '', date: '2026-10-26', debut: 1, fin: 1, repetition: 'aucune', creeLe: '2026-10-01T10:00:00Z', modifieLe: '2026-10-01T10:00:00Z', ...extra });
const ouvrirAgenda = async () => {
  await page.getByRole('link', { name: 'Agenda' }).click();
  await page.getByRole('heading', { name: 'Agenda', level: 1 }).waitFor();
};
const confirmation = page.getByRole('dialog', { name: 'Supprimer cette activité ?' });
/** Le panneau demande d'abord « Annuler ou supprimer ? » (bouton en haut du panneau), puis la confirmation s'ouvre. */
const choisir = async (nom) => {
  await page.locator('.panneau').getByRole('button', { name: 'Annuler ou supprimer…' }).click();
  await page.getByRole('dialog', { name: 'Annuler ou supprimer ?' }).getByRole('button', { name: nom, exact: true }).click();
};
/** La suppression est écrite en arrière-plan : on attend que la base ait le nombre voulu de lignes. */
const attendreNombre = async (table, n) => {
  for (let i = 0; i < 50 && (await lireBase(page, table)).length !== n; i += 1) await page.waitForTimeout(100);
  return (await lireBase(page, table)).length;
};

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
// Un cours prévu dont la séance est encodée (lundi 2e H), et une séance sans planification (mardi 4e H).
await ecrireBase(page, 'activites', activite('a-encodee', {}));
await ecrireBase(page, 'seances', seance('s-prevue', {}));
await ecrireBase(page, 'seances', seance('s-libre', { date: '2026-10-27', periodeDebut: '4e H', periodeFin: '4e H', matiere: 'Sciences' }));
await recharger(page);
await ouvrirAgenda();

/* 1. Cours prévu et encodé */
await page.locator('.evt[aria-label*="lundi 26"]').click();
await choisir('Supprimer');
await confirmation.waitFor();
const texte = await confirmation.innerText();
ok(/La séance encodée sera aussi supprimée du Journalier/.test(texte) && /2e H, Mathématiques/.test(texte), 'la confirmation nomme la séance qui sera effacée');
ok(await confirmation.getByRole('button', { name: 'Annuler' }).evaluate((b) => b === document.activeElement), 'le focus est sur « Annuler »');
await page.screenshot({ path: `${SORTIE}/suppression-confirmation.png` });
await confirmation.getByRole('button', { name: 'Annuler' }).click();
ok((await lireBase(page, 'seances')).length === 2 && (await lireBase(page, 'activites')).length === 1, '« Annuler » n’efface rien');
await choisir('Supprimer');
await confirmation.getByRole('button', { name: 'Supprimer', exact: true }).click();
ok(await attendreNombre('activites', 0) === 0 && await attendreNombre('seances', 1) === 1, 'l’activité et sa séance sont effacées de la base');
await recharger(page);
await ouvrirAgenda();
ok(await page.locator('.evt[aria-label*="lundi 26"]').count() === 0, 'le cours ne réapparaît pas après rechargement');

/* 2. Séance sans planification */
await page.locator('.evt[aria-label*="mardi 27"]').click();
await page.getByRole('region', { name: 'Séance réalisée' }).getByRole('button', { name: 'Supprimer' }).click();
await confirmation.getByRole('button', { name: 'Supprimer', exact: true }).click();
ok(await attendreNombre('seances', 0) === 0, 'une séance sans planification se supprime depuis l’agenda');
ok(await page.locator('.evt').count() === 0, 'la semaine est vide');

/* 3. Série entière : les séances encodées restent */
await ecrireBase(page, 'activites', activite('a-serie', { repetition: 'hebdomadaire', date: '2026-10-19' }));
await ecrireBase(page, 'seances', seance('s-serie', {}));
await recharger(page);
await ouvrirAgenda();
await page.locator('.evt[aria-label*="lundi 26"]').click();
await choisir('Supprimer toute la série');
ok(/restent dans le Journalier/.test(await confirmation.innerText()), 'série : la confirmation dit que les séances restent');
await confirmation.getByRole('button', { name: 'Supprimer', exact: true }).click();
ok(await attendreNombre('activites', 0) === 0 && (await lireBase(page, 'seances')).length === 1, 'série effacée, séance gardée');

/* 4. Matière saisie dans l'agenda : gardée au dossier */
const matieresAlpha = async () => (await lireBase(page, 'eleves')).find((e) => e.id === 'demo-alpha').matieres;
const attendreMatiere = async (m) => {
  for (let i = 0; i < 50 && !(await matieresAlpha()).includes(m); i += 1) await page.waitForTimeout(100);
  return (await matieresAlpha()).includes(m);
};
await page.getByRole('button', { name: 'Nouvelle activité' }).click();
const panneau = page.locator('.panneau');
await panneau.getByRole('combobox', { name: 'Élève' }).selectOption('demo-alpha');
await panneau.getByRole('textbox', { name: /^Matière/ }).fill('Latin');
ok(!(await matieresAlpha()).includes('Lat') && !(await matieresAlpha()).includes('Latin'), 'rien n’est gardé avant l’enregistrement');
await panneau.getByRole('button', { name: 'Ajouter à l’agenda' }).click();
ok(await attendreMatiere('Latin'), 'agenda : la matière rejoint les matières de l’élève');
await page.getByRole('button', { name: 'Nouvelle activité' }).click();
await panneau.getByRole('combobox', { name: 'Élève' }).selectOption('demo-alpha');
ok(await panneau.getByRole('button', { name: 'Latin', exact: true }).count() === 1, 'elle est proposée la fois suivante');
await panneau.getByRole('button', { name: 'Fermer le panneau' }).click();
const abandon = page.getByRole('button', { name: /Abandonner/ });
if (await abandon.isVisible()) await abandon.click();

/* 5. Matière saisie dans une séance : gardée au dossier */
await page.getByRole('link', { name: 'Séance' }).click();
await page.getByRole('heading', { name: 'Nouvelle séance', level: 1 }).waitFor();
await page.getByRole('combobox', { name: /^Élève accompagné/ }).selectOption('demo-alpha');
await page.getByRole('textbox', { name: /^Matière/ }).fill('Éducation physique');
await page.getByRole('textbox', { name: 'Objectif de la leçon' }).fill('Objectif fictif');
await page.getByRole('button', { name: 'Enregistrer la séance' }).click();
ok(await attendreMatiere('Éducation physique'), 'séance : la matière rejoint les matières de l’élève');

/* 6. Une matière ajoutée par erreur se retire dans la fiche */
await page.evaluate(() => { location.hash = '#/eleves?eleve=demo-alpha'; });
await page.getByRole('button', { name: 'Modifier le dossier' }).click();
await page.locator('.fiche-eleve').getByRole('button', { name: 'Latin', exact: true }).click();
await page.locator('.fiche-eleve').getByRole('button', { name: 'Enregistrer', exact: true }).click();
for (let i = 0; i < 50 && (await matieresAlpha()).includes('Latin'); i += 1) await page.waitForTimeout(100);
ok(!(await matieresAlpha()).includes('Latin'), 'la fiche élève permet de retirer une matière ajoutée');

/* 7. Au doigt (tablette), le nouveau bouton « Supprimer » fait au moins 44 px de haut */
await ecrireBase(page, 'seances', seance('s-tablette', { date: '2026-10-28' }));
const { devices } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const tablette = await navigateur.newContext({ ...devices['iPad Pro 11'], locale: 'fr-BE' });
await tablette.clock.setFixedTime(new Date('2026-10-26T12:00:00'));
const doigt = await tablette.newPage();
await aller(doigt, URL_APP);
await ajouterElevesFictifs(doigt);
await ecrireBase(doigt, 'seances', seance('s-tablette', { date: '2026-10-28' }));
await recharger(doigt);
await doigt.evaluate(() => { location.hash = '#/agenda'; });
await doigt.locator('.evt[aria-label*="mercredi 28"]').click();
const boite = await doigt.getByRole('region', { name: 'Séance réalisée' }).or(doigt.getByRole('dialog', { name: 'Séance réalisée' })).getByRole('button', { name: 'Supprimer' }).boundingBox();
ok(boite.height >= 44, `tablette : « Supprimer » fait ${Math.round(boite.height)} px de haut`);

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
