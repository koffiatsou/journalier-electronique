import { sansAccents } from '../referentiel/texte.ts';
import type { EnseignantCours, Eleve, Seance } from '../types.ts';

/*
 * Manuel scolaire d'un cours (lot P4) : noté dans le dossier de l'élève à côté de l'enseignant du cours,
 * il fait apparaître la case « Page(s) » dans la séance, et le Journalier écrit « (Croc’Math 2e, p. 42-43) ».
 */

/**
 * Manuels connus de l'application, proposés par matière (saisie libre toujours possible).
 * Croc’Math : les quatre années du chapitrage (`data/referentiel/manuel-croc-math.json`, un test vérifie l'accord).
 */
export const MANUELS_CONNUS: Readonly<Record<string, readonly string[]>> = {
  Mathématiques: ['Croc’Math 1re', 'Croc’Math 2e', 'Croc’Math 3e', 'Croc’Math 4e']
};

/** Matière comparée sans accents ni majuscules ni espaces autour. */
const cle = (matiere: string): string => sansAccents(matiere).trim().toLowerCase();

/** Les manuels connus pour une matière (aucun si la matière n'en a pas). */
export function manuelsProposes(matiere: string): readonly string[] {
  const k = cle(matiere);
  const trouvee = Object.keys(MANUELS_CONNUS).find((m) => cle(m) === k);
  return trouvee ? MANUELS_CONNUS[trouvee] ?? [] : [];
}

/** Manuel du cours d'après le dossier de l'élève ; vide s'il n'y en a pas. */
export function manuelDuDossier(eleve: Pick<Eleve, 'enseignants'> | undefined, matiere: string): string {
  const k = cle(matiere);
  if (!eleve || !k) return '';
  return eleve.enseignants?.find((x) => cle(x.matiere) === k)?.manuel?.trim() ?? '';
}

/** Même classe et même école (classe non vide), dossier actif, autre élève. */
export function memeClasse(a: Eleve, b: Eleve): boolean {
  const classe = cle(a.classe);
  return a.id !== b.id && !b.archiveLe && classe !== '' && cle(b.classe) === classe && cle(b.ecole) === cle(a.ecole);
}

/** Les élèves de la même classe dont le dossier note au moins un manuel : on peut reprendre leurs manuels d'un geste. */
export function elevesAvecManuelsDeLaClasse(eleve: Eleve, eleves: readonly Eleve[]): Eleve[] {
  return eleves.filter((b) => memeClasse(eleve, b) && (b.enseignants ?? []).some((x) => x.manuel?.trim()));
}

/**
 * Reprend les manuels d'un autre dossier : chaque matière de la source qui a un manuel le donne à la ligne de même matière
 * (créée s'il n'y en a pas, sans enseignant). Les enseignants ne changent jamais ; un manuel déjà noté est remplacé.
 */
export function reprendreManuels(enseignants: readonly EnseignantCours[], source: Eleve): EnseignantCours[] {
  const liste = enseignants.map((x) => ({ ...x }));
  for (const ligne of source.enseignants ?? []) {
    const manuel = ligne.manuel?.trim();
    if (!manuel) continue;
    const cible = liste.find((x) => cle(x.matiere) === cle(ligne.matiere));
    if (cible) cible.manuel = manuel;
    else liste.push({ matiere: ligne.matiere, nom: '', manuel });
  }
  return liste;
}

/** Signe « p. » ou « page(s) » déjà écrit par la personne : retiré pour ne pas l'écrire deux fois. */
const PREFIXE_PAGES = /^(p\.|pp\.|pages?)\s*/i;

/** « Croc’Math 2e, p. 42-43 » ; vide sans pages. Sans manuel connu : « p. 42-43 ». */
export function referenceManuel(manuel: string | undefined, pages: string | undefined): string {
  const p = (pages ?? '').trim().replace(PREFIXE_PAGES, '').trim();
  if (!p) return '';
  const m = (manuel ?? '').trim();
  return m ? `${m}, p. ${p}` : `p. ${p}`;
}

/**
 * Séance à enregistrer : avec des pages, le manuel du dossier est noté dans la séance (s'il n'y est pas déjà) ;
 * sans pages, le manuel n'y est pas gardé. Comme pour l'enseignant, l'historique ne bouge plus ensuite.
 */
export function fixerManuel<T extends Pick<Seance, 'matiere' | 'manuel' | 'pagesManuel'>>(seance: T, eleve: Pick<Eleve, 'enseignants'> | undefined): T {
  const { manuel: ancien, pagesManuel, ...reste } = seance;
  const pages = pagesManuel?.trim() ?? '';
  if (!pages) return reste as T;
  const manuel = ancien?.trim() || manuelDuDossier(eleve, seance.matiere);
  return { ...reste, pagesManuel: pages, ...(manuel ? { manuel } : {}) } as T;
}
