import { useEffect, useRef, useState } from 'react';
import type { Stockage } from '../synchro/connexion.ts';
import {
  DELAI_VERROUILLAGE_MS,
  PREAVIS_VERROUILLAGE_MS,
  creerSurveillanceInactivite,
  noterDerniereActivite
} from './inactivite.ts';
import type { Horloge, Surveillance } from './inactivite.ts';

/** Gestes qui comptent comme une activité. Le défilement au doigt commence par `touchstart`. */
const GESTES = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const;

/** On garde le dernier geste dans l'onglet au plus une fois par intervalle, pas à chaque touche frappée. */
const INTERVALLE_NOTE_MS = 30 * 1000;

const HORLOGE_NAVIGATEUR: Horloge = {
  maintenant: () => Date.now(),
  planifier: (action, delaiMs) => globalThis.setTimeout(action, delaiMs),
  annuler: (minuteur) => globalThis.clearTimeout(minuteur as ReturnType<typeof setTimeout>)
};

/**
 * Verrouille le Journalier après un temps sans activité, tant que `actif` est vrai (une session est ouverte).
 * Garde aussi le moment du dernier geste dans `memoireOnglet`, pour qu'un rechargement après une longue absence
 * ne rouvre pas le Journalier. Renvoie vrai pendant le préavis (avertissement à afficher).
 */
export function useVerrouillageAuto(actif: boolean, memoireOnglet: Stockage, onExpiration: () => void): boolean {
  const [preavis, setPreavis] = useState(false);
  const expiration = useRef(onExpiration);
  expiration.current = onExpiration;

  useEffect(() => {
    if (!actif) return undefined;
    const surveillance = creerSurveillanceInactivite({
      horloge: HORLOGE_NAVIGATEUR,
      delaiMs: DELAI_VERROUILLAGE_MS,
      preavisMs: PREAVIS_VERROUILLAGE_MS,
      surPreavis: () => setPreavis(true),
      surReprise: () => setPreavis(false),
      surExpiration: () => expiration.current()
    });
    noterDerniereActivite(memoireOnglet, surveillance.derniereActivite());
    const retirer = ecouterNavigateur(surveillance, memoireOnglet);
    return () => {
      retirer();
      surveillance.arreter();
      setPreavis(false);
    };
  }, [actif, memoireOnglet]);

  return preavis;
}

/** Branche la surveillance sur les gestes et la visibilité de la page ; renvoie de quoi tout débrancher. */
function ecouterNavigateur(surveillance: Surveillance, memoireOnglet: Stockage): () => void {
  let derniereNote = surveillance.derniereActivite();
  const noter = (): void => noterDerniereActivite(memoireOnglet, surveillance.derniereActivite());

  const geste = (): void => {
    surveillance.signalerActivite();
    if (surveillance.derniereActivite() - derniereNote < INTERVALLE_NOTE_MS) return;
    derniereNote = surveillance.derniereActivite();
    noter();
  };
  // Retour d'une veille : les minuteurs ont pu dormir, on recalcule sur l'heure réelle.
  const visibilite = (): void => {
    if (document.visibilityState === 'hidden') noter();
    else surveillance.verifier();
  };

  const options = { capture: true, passive: true };
  for (const nom of GESTES) document.addEventListener(nom, geste, options);
  document.addEventListener('visibilitychange', visibilite);
  globalThis.addEventListener('pagehide', noter);
  return () => {
    for (const nom of GESTES) document.removeEventListener(nom, geste, options);
    document.removeEventListener('visibilitychange', visibilite);
    globalThis.removeEventListener('pagehide', noter);
  };
}
