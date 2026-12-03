// Vérification dans un vrai navigateur : dans le panneau d'une activité de l'agenda, « Annuler ou supprimer… » est en haut
// (plus besoin de descendre jusqu'à la fin du panneau) et demande ce que l'on veut.
// S1 : le bouton est au-dessus du formulaire ; il ouvre « Annuler ou supprimer ? », focus sur « Ne rien changer ».
// S2 : « Annuler cette date » barre le cours ; « Rétablir » (même place) le remet.
// S3 : cours répété chaque semaine : « Supprimer cette date » ou « Supprimer toute la série », puis la confirmation.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/annuler-ou-supprimer.mjs
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { afficher, auditerEcran } from './_accessibilite.mjs';
import { ajouterElevesFictifs, aller, ecrireBase, lireBase, recharger } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const SORTIE = process.env.SORTIE ?? `${os.tmpdir()}/journalier-navigateur`;
mkdirSync(SORTIE, { recursive: true });
const erreurs = [];
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-BE' });
await ctx.clock.setFixedTime(new Date('2026-11-23T12:00:00'));
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

const CREE = '2026-11-01T10:00:00Z';
const cours = (id, date, extra = {}) => ({ id, type: 'eleve', eleveId: 'demo-alpha', titre: '', matiere: 'Mathématiques', lieu: '', note: '', date, debut: 1, fin: 1, repetition: 'aucune', creeLe: CREE, modifieLe: CREE, ...extra });
/** L'état propre d'une activité à une date (« annule », ou rien), lu dans la base. */
const etat = async (id, date) => {
  for (let i = 0; i < 30; i += 1) await page.waitForTimeout(50);
  return (await lireBase(page, 'activites')).find((a) => a.id === id)?.etats?.[date];
};

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
await ecrireBase(page, 'activites', cours('a-lundi', '2026-11-23'));
await ecrireBase(page, 'activites', cours('a-serie', '2026-11-17', { debut: 3, fin: 3, repetition: 'hebdomadaire' }));
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();
await page.getByRole('heading', { name: 'Agenda', level: 1 }).waitFor();

/* S1 : en haut du panneau, puis la question */
await page.locator('.evt[aria-label*="lundi 23"]', { hasText: /Math/ }).first().click();
const panneau = page.locator('.panneau');
const bouton = panneau.getByRole('button', { name: 'Annuler ou supprimer…' });
await bouton.waitFor();
const hautBouton = (await bouton.boundingBox()).y;
const hautType = (await panneau.getByRole('radiogroup', { name: 'Type d’activité' }).boundingBox()).y;
ok(hautBouton < hautType, 'le bouton est en haut du panneau, avant le formulaire');
ok(await panneau.getByRole('button', { name: /^Supprimer/ }).count() === 0, 'plus de bouton « Supprimer » en bas du panneau');
await bouton.click();
const choix = page.getByRole('dialog', { name: 'Annuler ou supprimer ?' });
await choix.waitFor();
ok(await choix.getByRole('button', { name: 'Ne rien changer' }).evaluate((b) => b === document.activeElement), 'le focus est sur « Ne rien changer » (rien ne se perd par un Entrée trop rapide)');
ok(/Rien n’est écrit au Journalier/.test(await choix.innerText()), 'annuler : la fenêtre dit qu’il n’y aura pas de trace au Journalier');
ok(await choix.getByRole('button', { name: 'Supprimer', exact: true }).isVisible(), 'cours unique : un seul « Supprimer »');
const fautes = await auditerEcran(page, 'annuler ou supprimer');
if (fautes.length) afficher(fautes);
ok(fautes.length === 0, '« Annuler ou supprimer ? » : aucun défaut d’accessibilité');
await page.screenshot({ path: `${SORTIE}/annuler-ou-supprimer.png` });

/* S2 : annuler, puis rétablir */
await choix.getByRole('button', { name: 'Annuler cette date' }).click();
ok(await etat('a-lundi', '2026-11-23') === 'annule', 'le cours de cette date est annulé');
await page.locator('.evt.annule[aria-label*="lundi 23"]').first().click();
await panneau.getByRole('button', { name: 'Rétablir' }).click();
ok(await etat('a-lundi', '2026-11-23') === undefined, '« Rétablir » remet le cours');

/* S3 : série : cette date ou toute la série, puis la confirmation */
await page.locator('.evt[aria-label*="mardi 24"]').first().click();
await panneau.getByRole('button', { name: 'Annuler ou supprimer…' }).click();
ok(await choix.getByRole('button', { name: 'Supprimer cette date' }).isVisible() && await choix.getByRole('button', { name: 'Supprimer toute la série' }).isVisible(), 'série : « Supprimer cette date » et « Supprimer toute la série »');
await choix.getByRole('button', { name: 'Supprimer toute la série' }).click();
const confirmation = page.getByRole('dialog', { name: 'Supprimer cette activité ?' });
await confirmation.waitFor();
ok(/série/i.test(await confirmation.innerText()), 'la confirmation porte sur toute la série');
await confirmation.getByRole('button', { name: 'Annuler' }).click();
ok((await lireBase(page, 'activites')).length === 2, 'sans confirmation, rien n’est supprimé');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await nav.close();
console.log(`Captures dans ${SORTIE}`);
