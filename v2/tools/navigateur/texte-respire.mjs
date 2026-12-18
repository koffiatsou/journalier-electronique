// Vérification dans un vrai navigateur : le texte libre du Journalier « respire » (lot du 18/12/2026).
// Lancer : npm run dev (port 5199), puis  LANG=C.UTF-8 node tools/navigateur/texte-respire.mjs
// R1 : Journalier (aperçu) : la remarque est une rubrique à part ; ses lignes sont des paragraphes, ses tirets une vraie liste,
//      ses intitulés connus (« Climat de classe : ») en gras ; un long bloc tapé d'un seul tenant est coupé en paragraphes.
// R2 : écran Séance (Feuille du Journalier) : même présentation.
// R3 : Word : un paragraphe par ligne, de vraies puces, l'intitulé de rubrique seul sur sa ligne, texte jamais justifié.
import { mkdirSync } from 'node:fs';
import os from 'node:os';

import { ajouterElevesFictifs, aller, ecrireBase, recharger } from './_coffre.mjs';
import { lireXmlDocx } from './_docx.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const SORTIE = process.env.SORTIE ?? `${os.tmpdir()}/journalier-navigateur`;
mkdirSync(SORTIE, { recursive: true });
const erreurs = [];
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

/** Remarque fictive comme celles d'un ancien Journalier importé : intitulés, tirets, ligne vide. */
const REMARQUE = 'Climat de classe : calme.\nFonctionnement observé :\n- se met au travail seul\n- demande de l\'aide à bon escient\n\nSuite : revoir les tables.';
/** Long texte fictif tapé sans retour à la ligne. */
const PRECISION = 'Le support visuel est posé sur la table dès le début. Il est utilisé sans rappel pour le premier exercice. '
  + 'Au deuxième exercice, il faut le montrer à nouveau. La consigne est ensuite reformulée avec lui. '
  + 'Il termine seul la dernière partie. Le support pourra rester sur la table la prochaine fois. Il demande à le garder dans sa farde.';

const nav = await chromium.launch();
const ctx = await nav.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 }, locale: 'fr-BE' });
await ctx.clock.setFixedTime(new Date('2026-11-04T12:00:00'));
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
await ecrireBase(page, 'seances', {
  id: 'tr-1', eleveId: 'demo-alpha', date: '2026-10-02', periodeDebut: '2e H', periodeFin: '2e H', matiere: 'Mathématiques', niveauScolaire: '1CB', forme: '', presence: 'present',
  interventions: ['Accompagnement individuel'], objectifLecon: 'Les tables de multiplication', contenuClasse: '', monObjectif: 'Mémoriser la table de 7',
  observations: [{ texte: 'Entre dans la tâche', niveau: 2 }], remarque: REMARQUE, competences: [], precisionCompetence: '',
  situationAide: 'none', aides: [{ nom: 'Support visuel', effet: 2 }], precisionAide: PRECISION, transfert: null,
  suite: { actions: [], modalite: '', objectif: '', collaborations: [], precision: '' }, creeLe: '2026-10-02T10:00:00.000Z', modifieLe: '2026-10-02T10:00:00.000Z'
});
await recharger(page);

/** Vérifie la présentation de la remarque et de la précision dans une zone de l'écran. */
async function verifierZone(zone, ou) {
  const remarque = zone.locator('.texte-redige', { hasText: 'Climat de classe' });
  ok(await remarque.locator('p').count() === 3, `${ou} : la remarque fait trois paragraphes et une liste, pas une seule ligne`);
  ok(await remarque.locator('ul > li').count() === 2, `${ou} : les tirets sont une vraie liste`);
  ok(await remarque.locator('strong', { hasText: 'Climat de classe' }).count() === 1, `${ou} : l’intitulé importé est en gras`);
  ok(await zone.getByText('Remarque', { exact: true }).count() === 1, `${ou} : « Remarque » est seule sur sa ligne`);
  const precision = zone.locator('.texte-redige', { hasText: 'Le support visuel est posé' });
  ok(await precision.locator('p').count() >= 2, `${ou} : le long bloc tapé d’un seul tenant est coupé en paragraphes`);
}

/* ───────── R1 : aperçu du Journalier ───────── */
await page.evaluate(() => { location.hash = '#/journalier'; });
await page.getByRole('heading', { name: 'Journalier', level: 1 }).waitFor();
await page.getByRole('button', { name: 'Voir' }).first().click();
const apercu = page.locator('.journalier-apercu');
await apercu.waitFor();
await verifierZone(apercu, 'Journalier');
await apercu.screenshot({ path: `${SORTIE}/texte-respire-journalier.png` });

/* ───────── R3 : Word ───────── */
await page.getByLabel('Élève', { exact: true }).selectOption({ label: 'Élève Alpha (1CB)' });
const [telechargement] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter le Journalier (Word)' }).click()]);
const chemin = `${SORTIE}/texte-respire.docx`;
await telechargement.saveAs(chemin);
const xml = lireXmlDocx(chemin);
const paragraphesWord = [...xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)].map((m) => ({
  xml: m[1] ?? '', texte: [...(m[1] ?? '').matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((t) => t[1]).join('').replace(/ /g, ' ')
}));
const i = paragraphesWord.findIndex((p) => p.texte === 'Remarque');
ok(i > 0, 'Word : « Remarque » est seule sur sa ligne');
ok(paragraphesWord[i + 1]?.texte === 'Climat de classe : calme.', 'Word : la remarque commence sur la ligne suivante');
ok(/<w:numPr>/.test(paragraphesWord[i + 3]?.xml ?? '') && paragraphesWord[i + 3]?.texte === 'Se met au travail seul', 'Word : un tiret devient une vraie puce');
ok(paragraphesWord.filter((p) => p.texte.length > 0 && PRECISION.includes(p.texte)).length >= 2, 'Word : le long bloc est coupé en paragraphes');
ok(!paragraphesWord.slice(i).some((p) => /<w:jc w:val="both"\/>/.test(p.xml)), 'Word : le texte de la séance n’est jamais justifié');

/* ───────── R2 : écran Séance ───────── */
await page.getByRole('button', { name: /^Modifier la séance du 02\/10\/2026/ }).click();
const feuille = page.locator('.feuille');
await feuille.waitFor();
await verifierZone(feuille, 'Séance');
await feuille.screenshot({ path: `${SORTIE}/texte-respire-feuille.png` });

await nav.close();
ok(erreurs.length === 0, `aucune erreur console (${erreurs.slice(0, 2).join(' | ')})`);
console.log('Texte qui respire : tout est bon.');
