import { useState } from 'react';
import type { GenrePeriode } from '../../domain/journalier/index.ts';

/** Choix des séances affichées et exportées. */
export interface Filtre { eleveId: string; genre: GenrePeriode; annee: string; du: string; au: string; anonyme: boolean; requete: string }

/** Le choix est gardé le temps de la visite (retour après une modification de séance). */
let dernier: Filtre | null = null;

/** Filtre de l'écran : le dernier de la visite, ou « tous les élèves, à ce jour » ; l'élève de l'adresse passe devant. */
export function useFiltre(eleveInitial: string | null, anneeRecente: string, aujourdhui: string) {
  const [filtre, setFiltre] = useState<Filtre>(() => {
    const base: Filtre = dernier ?? { eleveId: '', genre: 'a-ce-jour', annee: anneeRecente, du: '', au: aujourdhui, anonyme: false, requete: '' };
    return eleveInitial !== null ? { ...base, eleveId: eleveInitial } : base;
  });
  const changer = (p: Partial<Filtre>) => setFiltre((x) => {
    const n = { ...x, ...p };
    dernier = n;
    return n;
  });
  return [filtre, changer] as const;
}
