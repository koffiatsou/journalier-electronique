import type { Activite } from './types.ts';

/** Cours remplacé : `matiere` est le cours donné, `matierePrevue` celui qui était à l'horaire. */

/** « Mathématiques → remplacé par Histoire » pour un cours remplacé, sinon la matière seule (ou rien). */
export function libelleCours(a: Pick<Activite, 'matiere' | 'matierePrevue'>): string {
  return a.matierePrevue && a.matiere ? `${a.matierePrevue} → remplacé par ${a.matiere}` : (a.matiere ?? '');
}

/**
 * L'activité telle qu'elle était prévue. Un remplacement ne vaut que pour sa date : une copie (duplication,
 * semaine type) repart du cours à l'horaire.
 */
export function sansRemplacement(a: Activite): Activite {
  if (!a.matierePrevue) return a;
  const { matierePrevue, motifRemplacement: _motif, ...reste } = a;
  return { ...reste, matiere: matierePrevue };
}

/** Ce qui empêche d'enregistrer un remplacement, en clair ; `undefined` quand il est complet. */
export function erreurRemplacement(prevu: string, donne: string): string | undefined {
  if (!prevu.trim()) return 'Indiquez le cours prévu.';
  if (!donne.trim()) return 'Indiquez le cours qui le remplace.';
  return prevu.trim().toLocaleLowerCase('fr') === donne.trim().toLocaleLowerCase('fr') ? 'Le nouveau cours est le même que le cours prévu.' : undefined;
}
