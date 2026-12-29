// Installer le Journalier sur l'écran d'accueil : manifeste accepté par le navigateur, icônes, mode d'emploi sur l'écran
// verrouillé (caché une fois l'application installée), connexion Microsoft et mode essai dans l'application installée.
// Le vrai comportement d'un iPhone ou d'un iPad ne se vérifie que sur l'appareil.
// Lancer : LANG=C.UTF-8 node tools/navigateur/installation.mjs (serveur sur le port 5199)
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import { entrer } from './_coffre.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const URL_APP = process.env.URL_APP ?? 'http://localhost:5199/';
const SORTIE = process.env.SORTIE ?? `${os.tmpdir()}/journalier-navigateur`;
mkdirSync(SORTIE, { recursive: true });
const ok = (c, m) => { if (!c) throw new Error(`ÉCHEC : ${m}`); console.log(`✓ ${m}`); };
const CIBLE_TACTILE_PX = 44;

const nav = await chromium.launch();
try {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-BE', hasTouch: true, isMobile: true });
  await ctx.route('https://login.microsoftonline.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>Faux Microsoft (essai)</p>' }));
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (e) => erreurs.push(String(e)));
  await page.goto(URL_APP);
  await page.getByRole('heading', { name: 'Journalier verrouillé' }).waitFor();

  const cdp = await ctx.newCDPSession(page);
  const manifeste = await cdp.send('Page.getAppManifest');
  ok(manifeste.url.endsWith('/manifest.webmanifest') && manifeste.errors.length === 0, 'le navigateur lit le manifeste sans erreur');
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  const bloquantes = installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito');
  ok(bloquantes.length === 0, `Chromium juge le Journalier installable (${bloquantes.join(', ') || 'aucun obstacle'})`);
  const icone = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="apple-touch-icon"]').href)).status);
  ok(icone === 200, 'l’icône pour iPhone et iPad se charge');

  const resume = page.getByText('Installer le Journalier sur cet appareil');
  ok((await resume.boundingBox()).height >= CIBLE_TACTILE_PX, 'le mode d’emploi se touche facilement (44 px)');
  await resume.click();
  ok(await page.getByText('« Sur l’écran d’accueil »').isVisible(), 'il explique l’installation sur iPhone et iPad');
  ok(await page.getByText('« Installer l’application »').isVisible(), 'et sur Android');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'sans défilement horizontal sur téléphone');
  await page.screenshot({ path: `${SORTIE}/installation-aide.png`, fullPage: true });

  // Application installée : Safari sur iPhone et iPad le signale par navigator.standalone (Chromium ne simule pas l'affichage « standalone »).
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.reload();
  await page.getByRole('heading', { name: 'Journalier verrouillé' }).waitFor();
  ok(await resume.count() === 0, 'une fois l’application installée, le mode d’emploi disparaît');
  const [fenetre] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Se connecter avec Microsoft' }).click()]);
  await fenetre.waitForLoadState();
  ok(new URL(fenetre.url()).hostname === 'login.microsoftonline.com', 'la connexion Microsoft s’ouvre depuis l’application installée');
  await fenetre.close();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await entrer(page);
  ok(true, 'le mode essai s’ouvre dans l’application installée');
  ok(erreurs.length === 0, `aucune erreur console (${erreurs.join(' | ') || 'aucune'})`);
} finally { await nav.close(); }
