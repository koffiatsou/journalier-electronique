// Import d'un Journalier Word (modèle papier) : lecture d'un document fictif, aperçu corrigeable, import refusé en mode essai,
// modification d'une séance importée (sans heure de cours), cibles au doigt sur tablette.
// Lancer : npm run dev (port 5199), puis  LANG=C.UTF-8 node --import tsx tools/navigateur/import-journalier.mjs
import { ecrireZip } from '../../src/domain/export/zip.ts';
import { lireJournalierXml, seanceDepuisBloc } from '../../src/domain/import/index.ts';
import { ajouterElevesFictifs, aller, ecrireBase, lireBase, recharger } from './_coffre.mjs';

const { chromium, devices } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const echecs = [];
const erreurs = [];
const ok = (cond, msg) => { if (!cond) { echecs.push(msg); console.log(`✗ ${msg}`); } else console.log(`✓ ${msg}`); };

/* Document fictif sur la forme du modèle papier : une intervention surlignée, une liste intacte, un « PROF ABSENT » sans date. */
const N = ' ';
const r = (t, surligne = false) => `<w:r>${surligne ? '<w:rPr><w:highlight w:val="yellow"/></w:rPr>' : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const p = (...x) => `<w:p>${x.join('')}</w:p>`;
const tc = (...x) => `<w:tc>${x.join('')}</w:tc>`;
const tr = (...x) => `<w:tr>${x.join('')}</w:tr>`;
const tbl = (...x) => `<w:tbl>${x.join('')}</w:tbl>`;
const LISTE = ['Aide individuelle', 'Aide au groupe classe', 'Ateliers', 'Travail en sous-groupes', 'Groupe de besoins', 'Cointervention', 'Coenseignement', `Autre${N}: ……`];
const bloc = (date, objectif, surlignees, observations) => tbl(
  tr(tc(p(r(`Date${N}: ${date}`))), tc(p(r(`Cours${N}: `))), tc(p(r(`Titulaire${N}: `)))),
  tr(tc(p(r(`Objectif de la leçon${N}: `)), p(r(objectif))), tc(p(r(`Mon objectif${N}: `))), tc(p(r(`Mon intervention${N}:`)), ...LISTE.map((l) => p(r(l, surlignees.includes(l)))))),
  tr(tc(p(r(`Mes observations, remarques, besoins,…${N}: `)), ...observations.map((o) => p(r(o))))));
const identite = tbl(tr(tc(p(r('Nom de l’enfant :'))), tc(p(r('EXEMPLE')))), tr(tc(p(r('Prénom :'))), tc(p(r('NOÉ')))), tr(tc(p(r('Classe :'))), tc(p(r('1C')))));
const xml = `<w:document><w:body>${identite}${bloc('06/10/2025', 'Les fractions', ['Cointervention'], ['Participe bien.'])}${bloc('13/10/2025', 'Lecture', [], ['Fatigué.'])}${bloc('', 'PROF ABSENT', [], [])}</w:body></w:document>`;
const docx = Buffer.from(ecrireZip({ 'word/document.xml': new TextEncoder().encode(xml) }));

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-BE' });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));
await aller(page, `${URL_APP}#/journalier`);
const carte = page.getByRole('region', { name: 'Reprendre un Journalier Word' });
ok(await carte.count() === 1, 'la carte « Reprendre un Journalier Word » est visible sans rien ouvrir');
const carteAvant = await carte.boundingBox();
const filtres = await page.getByRole('region', { name: 'Choix des séances' }).boundingBox();
ok(carteAvant !== null && filtres !== null && carteAvant.y < filtres.y, 'la carte d’import est placée avant le choix des séances');
ok(await page.getByText('Vous avez des Journaliers Word ?').count() === 1, 'liste vide : l’import est proposé');
const [choix] = await Promise.all([
  page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null),
  page.locator('.journalier-vide').getByRole('button', { name: 'Importer un Journalier Word…' }).click()
]);
ok(choix !== null, 'liste vide : le bouton ouvre directement le choix du document');
await page.getByLabel('Choisir un Journalier Word').setInputFiles({ name: 'Journalier fictif.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx });
const zone = carte;
await zone.getByText('3 séances trouvées').waitFor({ timeout: 5000 }).catch(() => undefined);
ok(await zone.getByText('3 séances trouvées').count() === 1, 'les trois séances du document sont trouvées');
ok(await zone.getByRole('textbox', { name: 'Prénom', exact: true }).inputValue() === 'Noé', 'prénom repris en casse normale');
ok(await zone.getByRole('textbox', { name: 'Nom', exact: true }).inputValue() === 'Exemple', 'nom repris en casse normale');
ok(await zone.getByLabel('Présence pour la séance 3').inputValue() === 'absent_prof', '« PROF ABSENT » est proposé comme professeur absent');
ok(await zone.getByText('Date à compléter').count() === 1, 'la séance sans date est signalée');
ok(!(await zone.getByLabel('Importer la séance 3').isChecked()), 'la séance sans date n’est pas importée');
ok(await zone.getByText(/Rien de surligné/).count() === 1, 'l’intervention par défaut est signalée sur la seule séance sans surlignage');
await zone.getByLabel(/^Date de la séance 3/).fill('2025-10-16');
ok(await zone.getByLabel('Importer la séance 3').isChecked(), 'une fois la date complétée, la séance est importée');
const bouton = zone.getByRole('button', { name: 'Importer 3 séances' });
ok(await bouton.count() === 1, 'le bouton compte les séances retenues');
ok(await bouton.isDisabled(), 'mode essai : l’import est désactivé');
ok(await zone.getByText(/Mode essai : l’import est désactivé/).count() === 1, 'mode essai : la raison est écrite');

await page.setViewportSize({ width: 375, height: 800 });
const deborde = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
ok(!deborde, 'téléphone : l’aperçu ne déborde pas en largeur');
await zone.getByRole('button', { name: 'Annuler' }).click();
ok(await zone.getByText('3 séances trouvées').count() === 0, '« Annuler » efface l’aperçu');
ok(await zone.getByRole('button', { name: 'Choisir le document Word…' }).count() === 1, 'après « Annuler », la carte reste prête pour un autre document');

await page.setViewportSize({ width: 1280, height: 900 });

/* Une séance importée (sans heure de cours) se modifie et s'enregistre sans recevoir une heure inventée. */
await ajouterElevesFictifs(page);
const eleve = (await lireBase(page, 'eleves'))[0];
const aujourdhui = new Date().toISOString().slice(0, 10);
const premierBloc = lireJournalierXml(xml).blocs[0];
const importee = seanceDepuisBloc(premierBloc, { date: aujourdhui, presence: 'present' }, { eleveId: eleve.id, id: 'import-parcours', coursParDefaut: 'Mathématiques', maintenant: new Date().toISOString() });
await ecrireBase(page, 'seances', importee);
await recharger(page);
await page.evaluate(() => { location.hash = '#/journalier'; });
const ligne = page.locator('.journalier-liste > li', { hasText: 'Les fractions' });
await ligne.waitFor({ timeout: 5000 });
await ligne.getByRole('button', { name: /^Modifier/ }).click();
const premiere = page.getByLabel('Première période');
await premiere.waitFor();
ok(await premiere.inputValue() === '', 'séance importée : la période reste vide à l’écran Séance');
ok((await premiere.locator('option:checked').textContent()) === 'Non précisée', 'séance importée : « Non précisée » est affiché, pas une heure inventée');
await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
await page.getByRole('heading', { name: 'Journalier' }).waitFor({ timeout: 5000 }).catch(() => undefined);
let gardee = (await lireBase(page, 'seances')).find((x) => x.id === 'import-parcours');
ok(gardee?.periodeDebut === '' && gardee?.periodeFin === '', 'enregistrée sans changement : toujours sans heure');
ok(gardee?.remarque === 'Participe bien.' && gardee?.interventions?.join() === 'Co-intervention', 'enregistrée : remarque et intervention importées intactes');
await page.locator('.journalier-liste > li', { hasText: 'Les fractions' }).getByRole('button', { name: /^Modifier/ }).click();
await page.getByLabel('Première période').selectOption('2e H');
await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
await page.getByRole('heading', { name: 'Journalier' }).waitFor({ timeout: 5000 }).catch(() => undefined);
gardee = (await lireBase(page, 'seances')).find((x) => x.id === 'import-parcours');
ok(gardee?.periodeDebut === '2e H' && gardee?.periodeFin === '2e H', 'une heure choisie ensuite est bien enregistrée');
await nav.close();

/* Tablette : cases et textes repliables de l'aperçu à 44 px au doigt. */
const nav2 = await chromium.launch();
const tablette = await (await nav2.newContext({ ...devices['iPad Pro 11'], locale: 'fr-BE' })).newPage();
tablette.on('pageerror', (e) => erreurs.push(String(e)));
await aller(tablette, `${URL_APP}#/journalier`);
await tablette.getByRole('button', { name: 'Importer un Journalier Word…' }).click();
await tablette.getByLabel('Choisir un Journalier Word').setInputFiles({ name: 'Journalier fictif.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx });
await tablette.locator('.import-case').first().waitFor();
const tailles = await tablette.locator('.import-case, .import-texte summary').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
ok(tailles.length === 6 && tailles.every((t) => t >= 44), `tablette : cases et résumés à 44 px au moins (${tailles.map(Math.round).join(', ')})`);
await nav2.close();
ok(erreurs.length === 0, 'aucune erreur dans la console');
if (echecs.length) { console.log(`\n${echecs.length} échec(s)`); process.exit(1); }
console.log('\nTout est bon.');
