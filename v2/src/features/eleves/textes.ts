import { analyserClasse } from '../../domain/referentiel/index.ts';
import { FILIERES_LIBELLES } from '../../domain/types.ts';
import type { Eleve } from '../../domain/types.ts';

export const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Classe et niveau d'étude, tels que l'application les lit (ex. « 3CB · Secondaire général »). */
export function resume(e: Eleve): string {
  const filiere = e.filiere ?? analyserClasse(e.classe)?.filiere;
  return [e.classe, filiere ? FILIERES_LIBELLES[filiere] : ''].filter(Boolean).join(' · ');
}
