import type { Eleve, Seance } from '../types.ts';
import { cleDeTri, memeClasse } from '../eleves/index.ts';
import { defautsSeance } from '../referentiel/contexte.ts';

/**
 * Champs repris quand une séance est dupliquée pour un autre élève : ce qui vaut pour toute la classe
 * (créneau, cours, leçon, manuel, climat). Décision de l'utilisateur (09/12/2026) : rien de la partie
 * orthopédagogique ni « Mon objectif », qui sont propres à chaque élève ; la présence repart à « présent ».
 */
export const CHAMPS_PARTIE_COMMUNE = [
  'date', 'periodeDebut', 'periodeFin', 'matiere', 'coursRemplace', 'enseignant',
  'objectifLecon', 'contenuClasse', 'manuel', 'pagesManuel', 'climat', 'precisionClimat'
] as const satisfies readonly (keyof Seance)[];

type ChampCommun = (typeof CHAMPS_PARTIE_COMMUNE)[number];

/** Séance à préparer pour l'autre élève (sans identifiant : c'est une nouvelle séance). */
export type SeanceDupliquee = Pick<Seance, 'eleveId' | 'niveauScolaire' | 'forme'> & Partial<Pick<Seance, ChampCommun>>;

/** Élèves proposés pour recevoir la copie : ceux de la même classe d'abord, puis les autres. */
export interface ChoixDuplication {
  memeClasse: Eleve[];
  autres: Eleve[];
}

/**
 * Prépare la séance d'un autre élève à partir de la partie commune d'une séance.
 * Niveau et forme viennent du dossier de l'élève choisi (ils lui sont propres) ; à défaut, ceux de la séance d'origine.
 */
export function partieCommune(source: Seance, eleve: Eleve | undefined): SeanceDupliquee {
  const defauts = defautsSeance(eleve);
  const copie: SeanceDupliquee = {
    eleveId: eleve?.id ?? '',
    niveauScolaire: defauts.niveauScolaire || source.niveauScolaire,
    forme: defauts.forme || source.forme
  };
  for (const champ of CHAMPS_PARTIE_COMMUNE) {
    const valeur = source[champ];
    if (valeur !== undefined) Object.assign(copie, { [champ]: valeur });
  }
  return copie;
}

/** Trie par nom puis prénom (jamais par le nom affiché, qui commence par le prénom). */
const parNom = (a: Eleve, b: Eleve): number => cleDeTri(a).localeCompare(cleDeTri(b), 'fr');

/** Élèves à qui dupliquer la séance : dossiers actifs, sans l'élève de la séance d'origine. */
export function elevesPourDuplication(source: Seance, eleves: readonly Eleve[]): ChoixDuplication {
  const origine = eleves.find((e) => e.id === source.eleveId);
  const actifs = eleves.filter((e) => e.id !== source.eleveId && !e.archiveLe);
  const classe = origine ? actifs.filter((e) => memeClasse(origine, e)) : [];
  const ids = new Set(classe.map((e) => e.id));
  return { memeClasse: [...classe].sort(parNom), autres: actifs.filter((e) => !ids.has(e.id)).sort(parNom) };
}
