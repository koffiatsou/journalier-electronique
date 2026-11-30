import { sansAccents } from '../referentiel/texte.ts';
import type { Eleve } from '../types.ts';
import { languesDe } from './eleves.ts';

/** Matières proposées d'un toucher dans le dossier ; les langues ont leur propre rubrique. */
export const MATIERES_COURANTES: readonly string[] = ['Mathématiques', 'Français', 'Sciences', 'Sciences économiques', 'Histoire', 'Géographie'];

const nettoyer = (matiere: string): string => matiere.trim().replace(/\s+/g, ' ');
const cle = (matiere: string): string => sansAccents(nettoyer(matiere));

/**
 * Dossier complété d'une matière saisie ailleurs (séance, agenda), pour qu'elle soit proposée la fois suivante.
 * `null` quand il n'y a rien à changer : saisie vide, matière ou langue déjà au dossier (majuscules et accents ignorés).
 * Une matière courante reprend sa graphie habituelle (« francais » devient « Français »).
 */
export function avecMatiere(eleve: Eleve, saisie: string): Eleve | null {
  const k = cle(saisie);
  if (!k) return null;
  if ([...eleve.matieres, ...languesDe(eleve)].some((m) => cle(m) === k)) return null;
  const matiere = MATIERES_COURANTES.find((m) => cle(m) === k) ?? nettoyer(saisie);
  return { ...eleve, matieres: [...eleve.matieres, matiere] };
}
