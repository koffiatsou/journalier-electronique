// Vérification dans un vrai navigateur : noter un cours remplacé dans l'agenda, puis l'encoder jusqu'au Journalier.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/cours-remplace.mjs
// La date du jour est figée au lundi 23 novembre 2026 (hors congés : une série les saute).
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
await ecrireBase(page, 'activites', {
  id: 'a-serie', type: 'eleve', eleveId: 'demo-alpha', titre: '', matiere: 'Mathématiques', lieu: '', note: '', date: '2026-11-16', debut: 1, fin: 1,
  repetition: 'hebdomadaire', creeLe: '2026-10-01T10:00:00Z', modifieLe: '2026-10-01T10:00:00Z'
});
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();

/* 1. Noter le remplacement sur une seule date d'une série */
await page.locator('.evt[aria-label*="lundi 23"]').click();
const panneau = page.locator('.panneau');
await panneau.getByRole('button', { name: 'Cours remplacé' }).click();
ok(await panneau.getByRole('textbox', { name: /^Cours prévu/ }).inputValue() === 'Mathématiques', 'le cours prévu est repris');
ok(await panneau.getByRole('radio', { name: 'toute la série' }).count() === 0, 'un remplacement ne s’applique pas à toute la série');
const enregistrer = panneau.getByRole('button', { name: 'Enregistrer cette date' });
ok(await enregistrer.getAttribute('aria-disabled') === 'true', 'sans nouveau cours, on ne peut pas enregistrer');
await panneau.getByRole('textbox', { name: /^Remplacé par/ }).fill('Histoire');
await panneau.getByRole('textbox', { name: /^Motif du remplacement/ }).fill('Changement d’horaire');
await page.screenshot({ path: `${SORTIE}/cours-remplace-panneau.png`, fullPage: true });
await enregistrer.click();
const activites = await attendre('activites', (l) => l.length === 2);
const serie = activites.find((a) => a.id === 'a-serie');
const unique = activites.find((a) => a.id !== 'a-serie');
ok(unique.matiere === 'Histoire' && unique.matierePrevue === 'Mathématiques' && unique.motifRemplacement === 'Changement d’horaire', 'la date est enregistrée avec le remplacement et son motif');
ok(serie.matiere === 'Mathématiques' && !serie.matierePrevue && serie.exceptions.includes('2026-11-23'), 'le reste de la série ne change pas');
const evt = page.locator('.evt[aria-label*="lundi 23"]');
ok((await evt.locator('.evt-pastille').allInnerTexts()).join(' | ') === 'Histoire | Mathématiques', 'la case montre deux pastilles, le nouveau cours d’abord');
ok(await evt.locator('s.evt-pastille').innerText() === 'Mathématiques', 'le cours prévu est barré');
const depasse = await evt.evaluate((b) => [...b.querySelectorAll('.evt-cours')].some((l) => l.getBoundingClientRect().bottom > b.getBoundingClientRect().bottom + 0.5));
ok(!depasse, 'les deux lignes tiennent dans une case d’une période');
ok((await evt.getAttribute('aria-label')).includes('Mathématiques → remplacé par Histoire'), 'le nom lu à voix haute dit le remplacement');
await page.screenshot({ path: `${SORTIE}/cours-remplace-agenda.png`, fullPage: true });

/* Deux écoles : dans une case d'une période, rien ne doit être coupé. */
const periodes = [['08:00', '08:50'], ['08:50', '09:40'], ['09:40', '10:30'], ['10:45', '11:35'], ['11:35', '12:25'], ['13:15', '14:05'], ['14:05', '14:55'], ['14:55', '15:45'], ['', '']]
  .map(([debut, fin], i) => ({ label: `${i + 1}e H`, debut, fin }));
await ecrireBase(page, 'reglages', { id: 'agenda-ecoles', valeur: { trajet: 30, ecoles: [{ id: 'e1', nom: 'École d’essai', periodes }, { id: 'e2', nom: 'Athénée fictif', periodes }] } });
await recharger(page);
await evt.waitFor();
const coupe = await evt.evaluate((b) => [...b.querySelectorAll('strong, small')].some((l) => l.getBoundingClientRect().bottom > b.getBoundingClientRect().bottom + 0.5));
ok(!coupe, 'avec deux écoles, aucune ligne n’est coupée');
ok((await evt.innerText()).includes('08:50'), 'l’heure de l’école reste écrite dans la case');
const entier = () => evt.locator('.evt-pastille').first().evaluate((p) => p.scrollWidth <= p.clientWidth);
await page.setViewportSize({ width: 834, height: 1100 });
ok(await entier(), 'tablette en portrait : le nom du nouveau cours n’est pas coupé par l’école');
await page.setViewportSize({ width: 1280, height: 900 });

/* 2. Encoder la séance : elle reprend les deux cours, et le Journalier les écrit */
await evt.click();
await panneau.getByRole('button', { name: 'Encoder la séance' }).click();
await page.getByRole('heading', { name: 'Nouvelle séance', level: 1 }).waitFor();
ok(await page.getByRole('textbox', { name: /^Cours remplacé/ }).inputValue() === 'Mathématiques', '« Encoder » reprend le cours remplacé');
await page.getByRole('textbox', { name: 'Objectif de la leçon' }).fill('Objectif fictif');
await page.getByRole('button', { name: 'Enregistrer la séance' }).click();
const seances = await attendre('seances', (l) => l.length === 1);
ok(seances[0].matiere === 'Histoire' && seances[0].coursRemplace === 'Mathématiques', 'la séance garde le cours donné et le cours remplacé');
await page.getByRole('link', { name: 'Journalier' }).click();
await page.getByText('Histoire (remplace Mathématiques)').first().waitFor();
ok(true, 'le Journalier indique « Histoire (remplace Mathématiques) »');

/* 3. Retirer le remplacement rend le cours prévu */
await page.getByRole('link', { name: 'Agenda' }).click();
await page.locator('.evt[aria-label*="lundi 23"]').click();
await panneau.getByRole('button', { name: 'Retirer le remplacement' }).click();
await panneau.getByRole('button', { name: 'Enregistrer', exact: true }).click();
const apres = await attendre('activites', (l) => l.every((a) => !a.matierePrevue));
ok(apres.find((a) => a.id !== 'a-serie').matiere === 'Mathématiques' && apres.every((a) => !a.motifRemplacement), 'le cours prévu revient, sans motif');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
