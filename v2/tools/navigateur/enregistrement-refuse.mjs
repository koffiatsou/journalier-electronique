// Vérification dans un vrai navigateur : quand l'appareil refuse d'enregistrer (stockage plein), l'agent est prévenu et sa
// saisie reste à l'écran (29 décembre 2026).
// Lancer : npm run dev (port 5199), puis  LANG=C.UTF-8 node tools/navigateur/enregistrement-refuse.mjs
// Le refus est simulé dans la page : toute écriture IndexedDB lève l'erreur que donne un navigateur sans place.
import { aller, lireBase, recharger } from './_coffre.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const erreurs = [];
const ok = (cond, msg) => { if (!cond) throw new Error(`ÉCHEC : ${msg}`); console.log(`✓ ${msg}`); };

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1180, height: 820 }, locale: 'fr-BE' });
await ctx.clock.setFixedTime(new Date('2026-11-04T12:00:00'));
await ctx.addInitScript(() => {
  for (const methode of ['put', 'delete']) {
    const origine = IDBObjectStore.prototype[methode];
    IDBObjectStore.prototype[methode] = function ecrire(...args) {
      if (globalThis.__stockagePlein) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return origine.apply(this, args);
    };
  }
});
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(String(e)));

const refuser = (oui) => page.evaluate((x) => { globalThis.__stockagePlein = x; }, oui);
const ecran = (hash) => page.evaluate((h) => { location.hash = h; }, hash);
const titre = (nom) => page.getByRole('heading', { name: nom, level: 1 }).waitFor();
/** Attend l'annonce d'échec, vérifie qu'elle dit pourquoi, puis la ferme. */
const lireEchec = async (texte, quoi) => {
  const alerte = page.locator('.toast-echec').filter({ hasText: texte });
  await alerte.waitFor();
  ok((await alerte.textContent()).includes('stockage de cet appareil est plein'), `${quoi} : l’échec est annoncé, avec sa raison`);
  await alerte.getByRole('button', { name: 'Compris' }).click();
  await alerte.waitFor({ state: 'detached' });
};

await aller(page, URL_APP);
await page.getByRole('button', { name: 'Charger les données d’essai' }).click();
await page.getByText('Données d’essai chargées').waitFor();
await recharger(page);

/* ───────── nouvel élève ───────── */
await ecran('#/eleves');
await titre('Élèves');
await page.getByRole('button', { name: 'Nouvel élève' }).click();
const nom = page.getByRole('textbox', { name: /^Nom( |$)/ });
await nom.fill('Gamma');
await page.getByRole('textbox', { name: /^Prénom( |$)/ }).fill('Élève');
await page.waitForTimeout(900);
await refuser(true);
await page.locator('.fiche-eleve button[type="submit"]').click();
await lireEchec('Le dossier de Élève Gamma n’est pas enregistré', 'nouvel élève');
ok(await nom.inputValue() === 'Gamma', 'nouvel élève : la fiche reste ouverte, avec la saisie');
await refuser(false);
ok((await lireBase(page, 'reglages')).find((r) => r.id === 'brouillon-eleve')?.valeur?.donnees?.nom === 'Gamma', 'nouvel élève : le brouillon est gardé');
await page.locator('.fiche-eleve button[type="submit"]').click();
await page.getByText('Élève Gamma enregistré').waitFor();
ok((await lireBase(page, 'eleves')).some((e) => e.nom === 'Gamma'), 'nouvel élève : le second essai enregistre');

/* ───────── séance ───────── */
await ecran('#/seance');
await titre('Nouvelle séance');
await page.getByLabel('Élève accompagné').selectOption('demo-alpha');
await page.getByLabel('Objectif de la leçon').fill('Objectif à ne pas perdre');
await page.getByLabel('Matière', { exact: true }).fill('Mathématiques');
/** Touche « Enregistrer la séance » et passe les questions habituelles (créneau déjà pris). */
const enregistrerSeance = async () => {
  await page.getByRole('button', { name: 'Enregistrer la séance' }).click();
  const quandMeme = page.getByRole('dialog').getByRole('button', { name: 'Enregistrer quand même' });
  await page.waitForTimeout(300);
  if (await quandMeme.isVisible()) await quandMeme.click();
};
const nbSeances = (await lireBase(page, 'seances')).length;
await refuser(true);
await enregistrerSeance();
await lireEchec('La séance n’est pas enregistrée', 'séance');
ok(await page.getByLabel('Objectif de la leçon').inputValue() === 'Objectif à ne pas perdre', 'séance : la saisie reste à l’écran');
await refuser(false);
await enregistrerSeance();
await page.getByText('Séance enregistrée').first().waitFor();
ok((await lireBase(page, 'seances')).length === nbSeances + 1, 'séance : le second essai enregistre, une seule fois');

/* ───────── suppression au Journalier ───────── */
await ecran('#/journalier');
await titre('Journalier');
const lignes = await page.locator('.journalier-liste li').count();
await page.getByRole('button', { name: 'Supprimer' }).first().click();
await refuser(true);
await page.getByRole('dialog', { name: 'Supprimer cette séance ?' }).getByRole('button', { name: /^Supprimer/ }).click();
await lireEchec('n’a pas pu être supprimée', 'suppression d’une séance');
ok(await page.locator('.journalier-liste li').count() === lignes, 'suppression d’une séance : elle reste dans la liste');
await refuser(false);

/* ───────── agenda ───────── */
await ecran('#/agenda');
await titre('Agenda');
const cases = await page.locator('.evt').count();
await page.getByRole('button', { name: 'Nouvelle activité' }).click();
const panneau = page.locator('.panneau');
await panneau.getByRole('radio', { name: 'Collaboration' }).click();
await panneau.getByRole('textbox', { name: /^Titre/ }).fill('Réunion à garder');
await refuser(true);
await panneau.getByRole('button', { name: 'Ajouter à l’agenda' }).click();
await lireEchec('L’agenda n’a pas changé', 'activité');
ok(await panneau.getByRole('textbox', { name: /^Titre/ }).inputValue() === 'Réunion à garder', 'activité : le panneau reste ouvert, avec la saisie');
await refuser(false);
await panneau.getByRole('button', { name: 'Ajouter à l’agenda' }).click();
await page.getByText('Activité ajoutée').waitFor();
ok(await page.locator('.evt').count() === cases + 1, 'activité : le second essai l’ajoute, une seule fois');

/* ───────── mémo ───────── */
await ecran('#/accueil');
await titre('Bonjour');
await refuser(true);
await page.getByPlaceholder('À ne pas oublier…').fill('Mémo à garder');
await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
await lireEchec('Le changement dans les mémos n’est pas enregistré', 'mémo');
ok(await page.getByPlaceholder('À ne pas oublier…').inputValue() === 'Mémo à garder', 'mémo : le texte revient dans le champ');
await refuser(false);

/* ───────── PIA et verrouillage ───────── */
await ecran('#/pia?eleve=demo-alpha&onglet=profil');
await titre('PIA');
await page.locator('.pia-bande').waitFor();
await refuser(true);
await page.locator('.page textarea').first().fill('Texte du PIA à ne pas perdre');
await page.getByText(/Enregistrement impossible/).waitFor();
await ecran('#/accueil');
await titre('Bonjour');
ok(await page.getByText('Les dernières modifications du PIA ne sont pas enregistrées').isVisible(), 'PIA : l’échec reste signalé sur les autres écrans');
const verrou = page.getByRole('button', { name: 'Verrouiller le Journalier' }).first();
await verrou.click();
const retenu = page.getByText('Le Journalier n’est pas verrouillé');
await retenu.waitFor();
ok((await retenu.textContent()).includes('le PIA'), 'verrouillage : retenu, et l’écran dit ce qui serait perdu');
await page.getByRole('button', { name: 'Continuer sans verrouiller' }).click();
await retenu.waitFor({ state: 'detached' });
await verrou.click();
await page.getByRole('button', { name: 'Verrouiller et perdre ces modifications' }).click();
await page.getByText('sont perdues : le PIA').waitFor();
ok(true, 'verrouillage forcé : l’écran verrouillé dit ce qui est perdu');

// Même situation, mais l'appareil retrouve de la place : « Réessayer » écrit le PIA puis verrouille.
await refuser(false);
await page.getByRole('button', { name: 'Essayer avec des données d’essai' }).click();
await titre('Bonjour');
await ecran('#/pia?eleve=demo-alpha&onglet=profil');
await page.locator('.pia-bande').waitFor();
await refuser(true);
await page.locator('.page textarea').first().fill('Texte du PIA retrouvé');
await page.getByText(/Enregistrement impossible/).waitFor();
await verrou.click();
await retenu.waitFor();
await refuser(false);
await page.locator('.bandeau').getByRole('button', { name: 'Réessayer' }).click();
await page.getByRole('button', { name: 'Essayer avec des données d’essai' }).waitFor();
ok(JSON.stringify(await lireBase(page, 'pia')).includes('Texte du PIA retrouvé'), 'verrouillage : « Réessayer » enregistre le PIA, puis verrouille');
await nav.close();

ok(erreurs.length === 0, `aucune erreur console (${erreurs.slice(0, 2).join(' | ')})`);
console.log('Enregistrement refusé par l’appareil : tout est bon.');
