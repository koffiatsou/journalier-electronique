// Vérification dans un vrai navigateur : annuler le dernier déplacement, copie ou collage de l'agenda (lot P8).
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/agenda-annuler.mjs   (PLAYWRIGHT=<chemin> si besoin)
// La date du jour est figée au lundi 7 décembre 2026 (hors vacances). Données fictives uniquement.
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
await ctx.clock.setFixedTime(new Date('2026-12-07T12:00:00'));
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

const maintenant = '2026-12-01T10:00:00Z';
const outils = { id: 'act-outils', type: 'administratif', titre: 'Création d’outils', lieu: '', note: '', date: '2026-12-07', debut: 2, fin: 3, repetition: 'aucune', creeLe: maintenant, modifieLe: maintenant };
const cellule = (date, periode) => page.locator(`.cellule[data-date="${date}"][data-periode="${periode}"]`);
const centre = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const activites = () => lireBase(page, 'activites');
const outilsEnBase = async () => (await activites()).find((a) => a.id === 'act-outils');
const attendre = () => page.waitForTimeout(400);

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
await ecrireBase(page, 'activites', outils);
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();
await page.getByRole('heading', { name: 'Agenda', level: 1 }).waitFor();
ok(/Ctrl\+Z/.test(await page.locator('.aide-gestes').innerText()), 'l’aide mentionne Ctrl+Z');

// 1. Une copie collée, puis « Annuler » dans le message.
await page.locator('.evt', { hasText: 'Création d’outils' }).click();
await page.getByRole('button', { name: 'Copier', exact: true }).click();
await cellule('2026-12-09', 5).click();
await attendre();
ok((await activites()).length === 2, 'la copie est collée');
await page.locator('.toast-action', { hasText: 'Annuler' }).last().click();
await attendre();
ok((await activites()).length === 1, '« Annuler » dans le message retire la copie');
await page.getByText(/Annulé : activité collée/).first().waitFor();
await page.getByRole('button', { name: 'Terminer' }).click();

// 2. Un glisser à la souris, puis Ctrl+Z.
const depart = await centre(page.locator('.evt', { hasText: 'Création d’outils' }));
const arrivee = await centre(cellule('2026-12-10', 5));
await page.mouse.move(depart.x, depart.y);
await page.mouse.down();
await page.mouse.move(depart.x + 20, depart.y + 20, { steps: 4 });
await page.mouse.move(arrivee.x, arrivee.y, { steps: 8 });
await page.mouse.up();
await attendre();
let a = await outilsEnBase();
ok(a.date === '2026-12-10' && a.debut === 5, 'le glisser déplace l’activité au jeudi 6e H');
await page.keyboard.press('Control+z');
await attendre();
a = await outilsEnBase();
ok(a.date === '2026-12-07' && a.debut === 2 && a.fin === 3, 'Ctrl+Z la remet à sa place (lundi 3e H)');
ok(a.modifieLe > maintenant, 'la version remise porte une date de modification à jour (la synchronisation la garde)');

// 3. Cmd+Z (Mac) après un couper-coller ; une seule action se défait.
await page.locator('.evt', { hasText: 'Création d’outils' }).click();
await page.keyboard.press('Meta+x');
const cible = await centre(cellule('2026-12-11', 0));
await page.mouse.move(cible.x, cible.y);
await page.keyboard.press('Meta+v');
await attendre();
ok((await outilsEnBase()).date === '2026-12-11', 'Cmd+X puis Cmd+V déplace au vendredi');
await page.keyboard.press('Meta+z');
await attendre();
ok((await outilsEnBase()).date === '2026-12-07', 'Cmd+Z (Mac) annule le déplacement');
await page.keyboard.press('Control+z');
await page.getByText('Rien à annuler dans l’agenda.').first().waitFor();
ok((await outilsEnBase()).date === '2026-12-07', 'un second Ctrl+Z ne défait rien de plus');

// 4. Dans un champ de saisie, Ctrl+Z garde son sens habituel.
await page.locator('.evt', { hasText: 'Création d’outils' }).click();
await page.getByRole('button', { name: 'Déplacer', exact: true }).click();
await cellule('2026-12-08', 6).click();
await attendre();
await page.locator('.evt', { hasText: 'Création d’outils' }).click();
const titre = page.getByRole('region', { name: 'Modifier l’activité' }).getByLabel('Titre');
await titre.fill('Création d’outils (bis)');
await titre.press('Control+z');
await attendre();
ok((await outilsEnBase()).date === '2026-12-08', 'Ctrl+Z dans le champ Titre n’annule pas le déplacement');
await page.getByLabel('Fermer le panneau').click();
// Ctrl+Z dans le champ a pu remettre le titre d'origine : la confirmation n'apparaît que s'il reste un changement.
const abandonner = page.getByRole('button', { name: 'Abandonner les modifications' });
if (await abandonner.isVisible()) await abandonner.click();

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
