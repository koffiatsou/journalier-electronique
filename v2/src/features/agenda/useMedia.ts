import { useEffect, useState } from 'react';

/** Téléphone : la semaine est trop large, on affiche le jour. */
export const ETROIT = '(max-width: 759px)';
/** Assez de place pour le panneau à côté de la grille. */
export const LARGE = '(min-width: 1100px)';
/** Souris ou pavé tactile : l'aide sur le glisser et les raccourcis ne sert à rien au doigt. */
export const POINTEUR_FIN = '(pointer: fine)';

/** Vrai tant que l'appareil répond à la requête média ; suit les changements (rotation, fenêtre redimensionnée). */
export function useMedia(requete: string): boolean {
  const [vrai, setVrai] = useState(() => globalThis.matchMedia?.(requete).matches ?? false);
  useEffect(() => {
    const media = globalThis.matchMedia?.(requete);
    if (!media) return undefined;
    const suivre = () => setVrai(media.matches);
    media.addEventListener('change', suivre);
    return () => media.removeEventListener('change', suivre);
  }, [requete]);
  return vrai;
}
