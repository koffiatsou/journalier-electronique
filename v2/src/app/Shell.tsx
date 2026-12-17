import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { appliquerMenu, menuEffectif, menuEnregistre, REQUETE_REPLI } from '../ui/menu.ts';
import type { ChoixMenu } from '../ui/menu.ts';
import { appliquerTheme, themeEnregistre, themeSuivant } from '../ui/theme.ts';
import type { Theme } from '../ui/theme.ts';
import { IconeAccueil, IconeAgenda, IconeAuto, IconeCadenas, IconeEleves, IconeJournalier, IconeLune, IconeMenuAgrandir, IconeMenuReduire, IconePia, IconeSeance, IconeSoleil, IconeSynchro } from '../ui/icons.tsx';
import { installerPositions, memoirePositions } from './positions.ts';
import type { Aller, Page } from './useRoute.ts';

const NAV: { page: Page; libelle: string; icone: (p: { taille?: number }) => ReactNode }[] = [
  { page: 'accueil', libelle: 'Accueil', icone: IconeAccueil },
  { page: 'agenda', libelle: 'Agenda', icone: IconeAgenda },
  { page: 'seance', libelle: 'Séance', icone: IconeSeance },
  { page: 'journalier', libelle: 'Journalier', icone: IconeJournalier },
  { page: 'eleves', libelle: 'Élèves', icone: IconeEleves },
  { page: 'pia', libelle: 'PIA', icone: IconePia },
  { page: 'synchro', libelle: 'Synchro', icone: IconeSynchro }
];

/** Titre de l'onglet du navigateur : un par écran, pour que chaque onglet et chaque changement d'écran soient annoncés. */
export const TITRES_PAGES: Record<Page, string> = {
  accueil: 'Accueil',
  agenda: 'Agenda',
  seance: 'Séance',
  journalier: 'Journalier des séances',
  eleves: 'Élèves',
  pia: 'PIA',
  synchro: 'Synchronisation'
};

/**
 * Cadre de l'application : barre du haut + barre d'onglets en bas sur téléphone, menu étroit à gauche sur tablette en
 * portrait, menu large (avec le logo) sur tablette en paysage et ordinateur. Voir `layout.css`.
 */
const THEMES: Record<Theme, { icone: (p: { taille?: number }) => ReactNode; libelle: string }> = {
  auto: { icone: IconeAuto, libelle: 'Automatique' },
  clair: { icone: IconeSoleil, libelle: 'Clair' },
  sombre: { icone: IconeLune, libelle: 'Sombre' }
};

export function Shell({ page, onAller, essai, onVerrouiller, children }: { page: Page; onAller: Aller; essai: boolean; onVerrouiller: () => void; children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(themeEnregistre);
  const [menu, setMenu] = useState<ChoixMenu | null>(menuEnregistre);
  const [largeurDeRepli, setLargeurDeRepli] = useState(() => window.matchMedia(REQUETE_REPLI).matches);
  const affiche = menuEffectif(menu, page, largeurDeRepli);
  const reduit = affiche === 'reduit';
  const suivant = themeSuivant(theme);
  const IconeTheme = THEMES[theme].icone;
  const ecranPrecedent = useRef<Page | null>(null);
  // Garde la position de défilement de chaque entrée de l'historique (voir positions.ts).
  useEffect(() => installerPositions(memoirePositions()), []);
  useEffect(() => {
    const requete = window.matchMedia(REQUETE_REPLI);
    const suivre = () => setLargeurDeRepli(requete.matches);
    requete.addEventListener('change', suivre);
    return () => requete.removeEventListener('change', suivre);
  }, []);
  // Le repli automatique de l'écran Séance n'est jamais retenu : seul un clic sur le bouton du menu est un choix.
  useEffect(() => {
    if (menu === null) appliquerMenu(affiche, false);
  }, [menu, affiche]);
  // À chaque changement d'écran : nouveau titre d'onglet, et le focus passe au titre de l'écran (sinon un lecteur d'écran
  // ou le clavier restent sur le menu sans savoir que le contenu a changé). Rien n'est déplacé à l'ouverture.
  useEffect(() => {
    document.title = `${TITRES_PAGES[page]} · Journalier WBE BXL`;
    // Rien n'est déplacé à l'ouverture, ni quand React rejoue l'effet (mode développement) : seulement quand l'écran change.
    const avant = ecranPrecedent.current;
    ecranPrecedent.current = page;
    if (avant === null || avant === page) return;
    const zone = document.getElementById('contenu');
    const titre = zone?.querySelector('h1');
    if (titre) titre.setAttribute('tabindex', '-1');
    // Le focus ne fait plus défiler la page tout seul (il la centrait sur le titre, selon la hauteur de l'écran quittée) :
    // on pose la position nous-mêmes. Entrée neuve (menu, lien) : en haut. « Précédent » / « Suivant » : là où l'on avait quitté.
    (titre ?? zone)?.focus({ preventScroll: true });
    const memoire = memoirePositions();
    window.scrollTo({ top: memoire.aReprendre() ?? 0, left: 0, behavior: 'instant' });
    memoire.degeler();
  }, [page]);
  return (
    <div className="shell">
      <a className="lien-evitement" href="#contenu" onClick={(e) => { e.preventDefault(); document.getElementById('contenu')?.focus(); }}>Aller au contenu</a>
      <header className="barre-haut">
        <img className="barre-haut-logo" src="./logo-journalier-icone.png" alt="Logo du Journalier" width="36" height="36" />
        <span className="barre-haut-texte"><strong>Journalier</strong><small>Pôle territorial WBE BXL</small></span>
      </header>
      <nav className="nav" aria-label="Navigation principale">
        <div className="marque">
          {/* Version simplifiée du logo dans le menu large (le logo complet y serait trop petit) ; dans le menu étroit ou réduit, il serait illisible : le carnet seul le remplace (layout.css). */}
          <img className="marque-logo" src="./logo-journalier-simplifie.webp" alt="Logo du Journalier" width="480" height="144" />
          <img className="marque-icone" src="./logo-journalier-icone.png" alt="Logo du Journalier" width="36" height="36" />
          <span className="marque-texte"><strong>Journalier</strong><small>Pôle territorial WBE BXL</small></span>
        </div>
        <ul>
          {NAV.map(({ page: p, libelle, icone: Icone }) => (
            <li key={p}>
              <a href={`#/${p}`} className="nav-lien" title={libelle} aria-current={page === p ? 'page' : undefined}
                onClick={(e) => { e.preventDefault(); onAller(p); }}>
                <Icone taille={22} />
                <span>{libelle}</span>
              </a>
            </li>
          ))}
        </ul>
        <button type="button" className="nav-bascule" title={reduit ? 'Agrandir le menu' : 'Réduire le menu'}
          onClick={() => { const choix: ChoixMenu = reduit ? 'ouvert' : 'reduit'; setMenu(choix); appliquerMenu(choix); }}>
          {reduit ? <IconeMenuAgrandir taille={22} /> : <IconeMenuReduire taille={22} />}
          <span>{reduit ? 'Agrandir le menu' : 'Réduire le menu'}</span>
        </button>
      </nav>
      <div className="outils">
        <button type="button" className="theme-bouton" title={`Thème : ${THEMES[theme].libelle}. Passer à : ${THEMES[suivant].libelle}`}
          aria-label={`Thème : ${THEMES[theme].libelle}. Passer à : ${THEMES[suivant].libelle}`}
          onClick={() => { setTheme(suivant); appliquerTheme(suivant); }}>
          <IconeTheme taille={18} /><span className="theme-texte">{THEMES[theme].libelle}</span>
        </button>
        <button type="button" className="verrouiller-bouton" title="Verrouiller le Journalier : il faudra se reconnecter pour l’ouvrir"
          aria-label="Verrouiller le Journalier" onClick={onVerrouiller}>
          <IconeCadenas taille={18} /><span className="theme-texte">Verrouiller</span>
        </button>
      </div>
      <main className="contenu" id="contenu" tabIndex={-1}>
        {essai ? <p className="bandeau-essai" role="note"><strong>Mode essai</strong> — données d’essai seulement. N’écrivez jamais de vrais noms d’élèves ici.</p> : null}
        {children}
      </main>
    </div>
  );
}
