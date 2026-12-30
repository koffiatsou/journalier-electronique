import type { Eleve } from '../../domain/types.ts';

/** Prénom et nom d'un élève ; « Élève » si son dossier n'existe plus. */
export function nomEleve(eleves: readonly Eleve[], id: string): string {
  const e = eleves.find((x) => x.id === id);
  return e ? `${e.prenom} ${e.nom}`.trim() : 'Élève';
}

export const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
