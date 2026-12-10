// Vérification dans un vrai navigateur : une rubrique « Sans objet » (séance non tenue avec l'élève) ne se remplit pas ;
// une phrase dit pourquoi, et ce qui y avait été noté avant de changer la présence reste gardé.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/rubriques-sans-objet.mjs   (PLAYWRIGHT=<chemin> si besoin)
// Données fictives uniquement.
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { ajouterElevesFictifs, aller } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const SORTIE = process.env.SORTIE ?? `${os.tmpdir()}/journalier-navigateur`;
mkdirSync(SORTIE, { recursive: true });
const erreurs = [];
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

const navigateur = await chromium.launch();
const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-BE' });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
await page.evaluate(() => { location.hash = '#/seance'; });
await page.getByLabel('Élève accompagné').selectOption({ label: 'Élève Alpha' });

// Une remarque notée pendant une séance normale…
await page.locator('#etape-3 .etape-bouton').click();
const corps3 = page.locator('#etape-corps-3');
await corps3.getByLabel('Remarque').fill('Remarque fictive notée avant l’absence');

// … puis l'élève est déclaré absent.
await page.locator('#etape-1 .etape-bouton').click();
await page.locator('input[value="absent_eleve"], input[value="eleve"]').first().check({ force: true });
await page.locator('.etape[data-etat="sans-objet"]').first().waitFor();

for (const n of [3, 4]) {
  await page.locator(`#etape-${n} .etape-bouton`).click();
  const corps = page.locator(`#etape-corps-${n}`);
  await corps.locator('.etape-sans-objet').waitFor();
  ok((await corps.locator('input, textarea, select, button[aria-pressed]').count()) === 0, `rubrique ${n} « Sans objet » : aucun champ à remplir`);
  ok(/n’est pas écrite au Journalier/.test(await corps.innerText()), `rubrique ${n} : la phrase dit pourquoi`);
}
await page.locator('#etape-3 .etape-bouton').click();
ok(/est gardé : il réapparaît/.test(await page.locator('#etape-corps-3').innerText()), 'la rubrique qui contenait une remarque dit qu’elle est gardée');
await page.screenshot({ path: `${SORTIE}/rubrique-sans-objet.png` });

// Retour à une séance normale : la remarque est là.
// Attendre la rubrique 1 ouverte, puis cliquer l'étiquette sans forcer : sur une machine lente, un clic forcé
// pendant l'animation d'ouverture manque sa cible (vu sur GitHub).
await page.locator('#etape-1 .etape-bouton').click();
await page.locator('#etape-1[data-ouvert="true"]').waitFor();
await page.locator('#etape-corps-1 .presence-choix').filter({ has: page.locator('input[value="normale"]') }).click();
await page.locator('#etape-3[data-etat="sans-objet"]').waitFor({ state: 'detached' });
await page.locator('#etape-3 .etape-bouton').click();
ok((await page.locator('#etape-corps-3').getByLabel('Remarque').inputValue()) === 'Remarque fictive notée avant l’absence', 'revenu à « Séance normale », la remarque réapparaît');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
