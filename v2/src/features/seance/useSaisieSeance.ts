import { useCallback, useEffect, useState } from 'react';
import { contenuSaisi } from '../../domain/brouillons/index.ts';
import type { BrouillonSeance } from '../../domain/brouillons/index.ts';
import type { Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { seanceVide } from './brouillon.ts';

/** Séance en cours de saisie, et son brouillon gardé au fur et à mesure sur l'appareil. */
export function useSaisieSeance(magasin: Magasin) {
  const [s, setS] = useState<Seance>(() => ({ ...seanceVide(), ...(magasin.lire().preparation ?? {}) }));
  /** Séance déjà enregistrée (ouverte depuis le Journalier) : on la modifie au lieu d'en créer une. */
  const [edition] = useState(() => magasin.lire().seances.some((x) => x.id === s.id));
  /** Brouillon retrouvé (rechargement, changement d'écran par erreur) : proposé une fois, jamais appliqué sans accord. */
  const [proposition, setProposition] = useState<BrouillonSeance | null>(() => {
    // Ouverte depuis l'agenda ou le Journalier : la séance est déjà choisie, on ne propose pas de brouillon par-dessus.
    const preparee = magasin.lire().preparation !== null;
    const b = edition || preparee ? null : magasin.lire().brouillonSeance;
    return b && contenuSaisi(b.seance) ? b : null;
  });
  /** Vrai dès la première saisie : avant cela, ouvrir l'écran ne touche pas à un brouillon existant. */
  const [modifie, setModifie] = useState(false);

  useEffect(() => { magasin.viderPreparation(); }, [magasin]);
  /* Garde la saisie au fur et à mesure ; à la sortie de l'écran, écrit tout de suite ce qui attend. */
  useEffect(() => {
    if (edition || proposition || !modifie) return;
    if (contenuSaisi(s)) magasin.enregistrerBrouillonSeance(s);
    else void magasin.effacerBrouillonSeance();
  }, [s, edition, proposition, modifie, magasin]);
  useEffect(() => () => { void magasin.viderEnregistrements(); }, [magasin]);

  const modifier = useCallback((patch: Partial<Seance>) => {
    setS((cur) => ({ ...cur, ...patch, modifieLe: new Date().toISOString() }));
    setModifie(true);
  }, []);
  /** Passe à une autre séance (vide ou préparée), encore sans saisie. */
  const commencer = (suivante: Seance) => {
    setS(suivante);
    setModifie(false);
  };
  const reprendre = (b: BrouillonSeance) => {
    setS(b.seance);
    setProposition(null);
    setModifie(true);
  };
  const repartir = () => {
    setProposition(null);
    void magasin.effacerBrouillonSeance();
  };

  return { s, edition, modifie, proposition, modifier, commencer, reprendre, repartir };
}
