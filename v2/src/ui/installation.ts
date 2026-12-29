/** Propriété propre à Safari sur iPhone et iPad : vraie quand la page est ouverte depuis l'écran d'accueil. */
interface NavigateurApple { standalone?: boolean }

/** Le Journalier est-il ouvert comme une application installée (et non dans un onglet du navigateur) ? */
export function estInstallee(): boolean {
  const parSafari = (globalThis.navigator as NavigateurApple).standalone === true;
  return parSafari || globalThis.matchMedia('(display-mode: standalone)').matches;
}
