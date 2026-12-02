// Vérification dans un vrai navigateur : les rubriques « Sans objet » d'une séance non tenue restent lisibles
// (contraste suffisant, en clair et en sombre). Elles étaient atténuées par l'opacité (2,8:1).
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/contraste-sans-objet.mjs
import { afficher, auditerEcran } from './_accessibilite.mjs';
import { ajouterElevesFictifs, aller } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

const navigateur = await chromium.launch();
for (const colorScheme of ['light', 'dark']) {
  const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-BE', colorScheme });
  const page = await ctx.newPage();
  await aller(page, URL_APP);
  await ajouterElevesFictifs(page);
  await page.evaluate(() => { location.hash = '#/seance'; });
  await page.getByLabel('Élève accompagné').selectOption({ label: 'Élève Alpha' });
  // « Élève absent » : valeur de la présence (liste simple) ou de la première question (présence en deux temps).
  await page.locator('input[value="absent_eleve"], input[value="eleve"]').first().check({ force: true });
  await page.locator('.etape[data-etat="sans-objet"]').first().waitFor();
  await page.waitForTimeout(400);
  const fautes = await auditerEcran(page, `séance non tenue (${colorScheme})`);
  if (fautes.length) afficher(fautes);
  ok(fautes.length === 0, `rubriques « Sans objet » lisibles (${colorScheme === 'light' ? 'clair' : 'sombre'})`);
  await ctx.close();
}
await navigateur.close();
