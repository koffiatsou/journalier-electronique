// Vérification dans un vrai navigateur : absence de l'agent (lot P2) — motif dans la séance, « Je suis absent(e) »
// dans l'agenda, note « Grève », et le motif jamais écrit dans le Journalier.
// Lancer : PORT=5199 npm run dev   puis   LANG=C.UTF-8 node tools/navigateur/absence-agent.mjs
// La date du jour est figée au lundi 23 novembre 2026.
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
const CREE = '2026-11-01T10:00:00Z';
const activite = (id, date, debut, matiere) => ({ id, type: 'eleve', eleveId: 'demo-alpha', titre: '', matiere, lieu: '', note: '', date, debut, fin: debut, repetition: 'aucune', creeLe: CREE, modifieLe: CREE });

await aller(page, URL_APP);
await ajouterElevesFictifs(page);
await ecrireBase(page, 'activites', activite('a-lundi-1', '2026-11-23', 1, 'Mathématiques'));
await ecrireBase(page, 'activites', activite('a-lundi-2', '2026-11-23', 4, 'Français'));
await ecrireBase(page, 'activites', activite('a-mardi', '2026-11-24', 0, 'Histoire'));
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();

/* 1. « Je suis absent(e) » : les deux créneaux du lundi, motif Formation */
await page.getByRole('button', { name: 'Je suis absent(e)' }).click();
const fenetre = page.getByRole('dialog', { name: 'Je suis absent(e)' });
await fenetre.getByText('2 créneaux seront marqués').waitFor();
ok(true, 'la fenêtre annonce les deux créneaux du jour');
await fenetre.getByRole('button', { name: 'Formation' }).click();
const fautes = await auditerEcran(page, 'je suis absent(e)');
if (fautes.length) afficher(fautes);
ok(fautes.length === 0, 'fenêtre « Je suis absent(e) » : aucun défaut d’accessibilité');
await page.screenshot({ path: `${SORTIE}/absence-agent-fenetre.png` });
await fenetre.getByRole('button', { name: 'Marquer ces créneaux' }).click();
const seances = await attendre('seances', (l) => l.length === 2);
ok(seances.length === 2 && seances.every((s) => s.presence === 'absent_agent' && s.motifAbsenceAgent === 'formation'), 'deux séances « Agent du pôle absent », motif Formation');
ok(seances.map((s) => s.matiere).sort().join(',') === 'Français,Mathématiques', 'chaque séance garde le cours de l’agenda');
await page.locator('.evt.absence').first().waitFor();
ok(await page.locator('.evt.absence').count() === 2, 'l’agenda montre les deux absences');

/* 2. Refaire le geste ne crée aucun doublon */
await page.getByRole('button', { name: 'Je suis absent(e)' }).click();
await fenetre.getByText('2 créneaux ont déjà leur séance').waitFor();
ok(true, 'les créneaux déjà marqués sont signalés, pas refaits');
ok(await fenetre.getByRole('button', { name: 'Marquer ces créneaux' }).getAttribute('aria-disabled') === 'true', 'rien à marquer : le bouton est inactif');
await fenetre.getByRole('button', { name: 'Annuler' }).click();

/* 3. Une note « Grève » propose de marquer ses créneaux, motif Grève déjà choisi */
await ecrireBase(page, 'reglages', { id: 'agenda-notes-jour', valeur: [{ id: 'n1', texte: 'Grève', du: '2026-11-24', au: '2026-11-24', creeLe: CREE, modifieLe: CREE }] });
await recharger(page);
await page.getByRole('link', { name: 'Agenda' }).click();
await page.locator('.grille-entete .note-jour', { hasText: 'Grève' }).click();
await page.getByRole('button', { name: 'Je suis en grève : enregistrer et marquer mes créneaux' }).click();
await fenetre.getByText('1 créneau sera marqué').waitFor();
ok(true, 'depuis la note : le créneau du mardi');
ok(await fenetre.getByRole('button', { name: 'Grève' }).getAttribute('aria-pressed') === 'true', 'le motif Grève est déjà choisi');
await fenetre.getByRole('button', { name: 'Marquer ces créneaux' }).click();
const toutes = await attendre('seances', (l) => l.length === 3);
ok(toutes.find((s) => s.date === '2026-11-24')?.motifAbsenceAgent === 'greve', 'la séance du mardi porte le motif Grève');

/* 4. Dans la séance : le motif se lit et se change ; « Autre » demande une précision */
await page.locator('.evt.absence[aria-label*="lundi 23"]').first().click();
await page.getByRole('button', { name: 'Ouvrir la séance' }).click();
await page.getByRole('heading', { level: 1 }).first().waitFor();
const motif = page.locator('.motif-absence');
ok(await motif.getByRole('button', { name: 'Formation' }).getAttribute('aria-pressed') === 'true', 'la séance montre le motif Formation');
await motif.getByRole('button', { name: 'Autre', exact: true }).click();
await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
await page.getByText('Précisez le motif de l’absence.').first().waitFor();
ok(true, '« Autre » sans précision : l’enregistrement est refusé, avec le message sous le champ');
await page.getByRole('textbox', { name: /^Précisez le motif/ }).fill('Réunion de pôle');
await page.screenshot({ path: `${SORTIE}/absence-agent-seance.png`, fullPage: true });
await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
await attendre('seances', (l) => l.some((s) => s.motifAbsenceAgent === 'autre' && s.precisionAbsenceAgent === 'Réunion de pôle'));
ok(true, 'le motif « Autre » et sa précision sont enregistrés');

/* 5. Le Journalier écrit l'absence, jamais le motif */
await page.getByRole('link', { name: 'Journalier' }).click();
await page.getByText('Agent du pôle absent').first().waitFor();
const texte = await page.locator('main').innerText();
ok(!/Réunion de pôle|Formation|Grève/.test(texte), 'le Journalier n’écrit aucun motif');

ok(erreurs.length === 0, `aucune erreur dans la console${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
console.log(`Captures dans ${SORTIE}`);
