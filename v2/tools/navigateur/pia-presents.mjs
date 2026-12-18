// Vérification dans un vrai navigateur. Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/pia-presents.mjs
// Playwright n'est pas une dépendance du projet : PLAYWRIGHT=<chemin vers playwright/index.mjs> si besoin.
// Parcours : réunion d'intégration de plusieurs élèves à la suite. Le PV 1 d'Élève Bêta reprend la liste d'Élève Alpha
// (proposée d'office), ajoute la titulaire depuis le dossier, retire une personne, reprend à nouveau sans doublon ; le PIA d'Alpha
// ne change pas ; PV 2 garde « Reprendre les présents du PV 1 » ; téléphone sans débordement ; aucune erreur console.
import { aller, lireBase as lireChiffre } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const erreurs = [];
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

const navigateur = await chromium.launch();
const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 1000 } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));
const lireBase = (magasin) => lireChiffre(page, magasin);
const lignes = () => page.locator('.pia-lignes input').evaluateAll((xs) => xs.map((x) => x.value));

await aller(page, `${URL_APP}#/pia`);
await page.getByRole('button', { name: 'Charger un exemple d’essai' }).click();
await page.getByText(/Exemple d’essai chargé/).waitFor();
const alphaAvant = (await lireBase('pia')).find((p) => p.eleveId === 'demo-alpha').pv1.presents;
ok(alphaAvant.length === 2, 'le PV 1 fictif d’Alpha a deux personnes présentes');

await page.getByLabel('Élève', { exact: true }).selectOption('demo-beta');
await page.getByRole('tab', { name: 'Procès-verbal 1' }).click();
const proposition = page.getByRole('group', { name: 'Même réunion qu’un autre élève ?' });
await proposition.waitFor();
ok((await proposition.innerText()).includes('Élève Alpha'), 'liste vide : la liste d’Élève Alpha est proposée');
await proposition.getByRole('button', { name: 'Reprendre ses 2 personnes' }).click();
ok(JSON.stringify(await lignes()) === JSON.stringify(alphaAvant), 'les deux personnes d’Alpha sont reprises');
ok(await proposition.count() === 0, 'la proposition disparaît une fois la liste remplie');

const dossier = page.getByRole('group', { name: 'Ajouter depuis le dossier de l’élève' });
await dossier.getByRole('button', { name: 'Ajouter Mme Exemple, titulaire de classe' }).click();
ok((await lignes()).at(-1) === 'Mme Exemple, titulaire de classe', 'la titulaire de Bêta s’ajoute d’un toucher depuis le dossier');
ok(await dossier.getByRole('button', { name: /Mme Exemple/ }).count() === 0, 'une personne ajoutée n’est plus proposée');

await page.getByRole('button', { name: 'Retirer la personne 1' }).click();
ok(!(await lignes()).includes('M. Test, titulaire'), 'le titulaire d’Alpha, absent, est retiré');
await page.getByRole('button', { name: 'Reprendre', exact: true }).click();
const apres = await lignes();
ok(apres.length === 3 && apres.filter((x) => x.startsWith('Parent d’essai')).length === 1, 'reprendre à nouveau : seules les personnes qui manquent sont ajoutées');

await page.getByRole('status').filter({ hasText: /enregistré à/i }).first().waitFor();
const base = await lireBase('pia');
ok(base.find((p) => p.eleveId === 'demo-beta')?.pv1.presents.length === 3, 'le PV 1 de Bêta est enregistré');
ok(JSON.stringify(base.find((p) => p.eleveId === 'demo-alpha').pv1.presents) === JSON.stringify(alphaAvant), 'le PIA d’Alpha n’a pas changé');

await page.getByRole('tab', { name: 'Procès-verbal 2' }).click();
await page.getByRole('heading', { name: 'La réunion de fin d’année' }).waitFor();
ok(await page.getByRole('group', { name: 'Même réunion qu’un autre élève ?' }).count() === 0, 'PV 2 : rien à proposer tant qu’aucun autre élève n’a de PV 2');
ok(await page.getByRole('button', { name: 'Reprendre les présents du PV 1' }).count() === 1, 'PV 2 : « Reprendre les présents du PV 1 » est toujours là');

await page.getByRole('tab', { name: 'Procès-verbal 1' }).click();
await page.getByRole('heading', { name: 'La réunion', exact: true }).waitFor();
await page.setViewportSize({ width: 390, height: 844 });
ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), 'téléphone : pas de défilement horizontal');

await navigateur.close();
ok(erreurs.length === 0, `aucune erreur console${erreurs.length ? ` (${erreurs.join(' | ')})` : ''}`);
console.log('Parcours complet réussi.');
