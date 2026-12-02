// Vérification dans un vrai navigateur : un jour férié affiché hors du mois (le 1er janvier dans la vue de décembre)
// reste lisible, en clair et en sombre (contraste d'au moins 4,5:1).
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/contraste-ferie.mjs
// La date du jour est figée au mercredi 2 décembre 2026 : la dernière semaine de la vue contient le 1er janvier 2027.
import { afficher, auditerEcran } from './_accessibilite.mjs';
import { aller } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };
const navigateur = await chromium.launch();

for (const schema of ['light', 'dark']) {
  const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-BE', colorScheme: schema });
  await ctx.clock.setFixedTime(new Date('2026-12-02T12:00:00'));
  const page = await ctx.newPage();
  await aller(page, URL_APP);
  await page.getByRole('link', { name: 'Agenda' }).click();
  await page.getByRole('button', { name: 'Mois', exact: true }).click();
  const case1erJanvier = page.locator('.mois-case.hors-mois.jour-ferie', { hasText: 'Nouvel An' });
  ok(await case1erJanvier.count() === 1, `${schema} : le 1er janvier est affiché hors du mois, comme jour férié`);
  const fautes = (await auditerEcran(page, `agenda mois de décembre (${schema})`)).filter((p) => p.regle === 'contraste');
  if (fautes.length) afficher(fautes);
  ok(fautes.length === 0, `${schema} : aucun texte sous 4,5:1 dans la vue mois`);
  await ctx.close();
}
await navigateur.close();
