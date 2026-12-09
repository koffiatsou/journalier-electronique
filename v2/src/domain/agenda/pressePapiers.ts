import { infosJour } from './calendrier.ts';
import { heuresLibresDe } from './horaireLibre.ts';
import { deplacer, dupliquer } from './planning.ts';
import type { Changement } from './planning.ts';
import type { Occurrence } from './types.ts';

/** « copie » : coller autant de fois qu'on veut ; « coupe » : un seul collage, qui déplace l'activité. */
export type ModeCollage = 'copie' | 'coupe';

/** Activité gardée pour être collée ailleurs dans l'agenda. */
export interface PressePapiers {
  o: Occurrence;
  mode: ModeCollage;
}

/** Créneau où coller : un jour et la première période. */
export interface CibleCollage {
  date: string;
  debut: number;
}

/** Action demandée au clavier dans l'agenda. */
export type RaccourciAgenda = 'copier' | 'couper' | 'coller' | 'defaire' | 'terminer';

/** Touches lues pour reconnaître un raccourci (sous-ensemble de `KeyboardEvent`). */
export interface Touche {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const RACCOURCIS: Readonly<Record<string, RaccourciAgenda>> = { c: 'copier', x: 'couper', v: 'coller', z: 'defaire' };

/**
 * Raccourci de l'agenda : Ctrl (PC) ou Cmd (Mac) + C, X, V ou Z (défaire) ; Échap termine le collage.
 * Avec Maj ou Alt (Ctrl+Maj+Z = refaire, non géré), ce n'est pas un raccourci de l'agenda (on laisse faire le navigateur).
 */
export function raccourciAgenda(t: Touche): RaccourciAgenda | null {
  if (t.key === 'Escape') return 'terminer';
  if (!(t.ctrlKey || t.metaKey) || t.altKey || t.shiftKey) return null;
  return RACCOURCIS[t.key.toLowerCase()] ?? null;
}

/**
 * Une séance encodée sans planification ne se copie pas : elle vient du Journalier, rien n'est enregistré dans l'agenda
 * (pour la reprendre pour un autre élève : « Dupliquer pour un autre élève »).
 */
export function peutCopier(o: Occurrence): boolean {
  return !o.seanceId;
}

/** Une activité à heures libres garde ses heures : seul le jour change (la période visée ne compte pas). */
function debutVise(o: Occurrence, cible: CibleCollage): number {
  return heuresLibresDe(o.activite) ? o.debut : cible.debut;
}

/**
 * Colle l'activité sur le créneau : une copie (une seule date, sans répétition) ou un déplacement de cette date seulement.
 * `null` quand il n'y a rien à faire (déplacer sur le même créneau).
 */
export function coller(pp: PressePapiers, cible: CibleCollage): Changement | null {
  const debut = debutVise(pp.o, cible);
  if (pp.mode === 'copie') return dupliquer(pp.o, cible.date, debut);
  if (cible.date === pp.o.date && debut === pp.o.debut) return null;
  return deplacer(pp.o, cible.date, debut);
}

/**
 * Remarques à donner après un collage (sans bloquer) : créneau déjà occupé (les cases se mettent côte à côte),
 * jour sans classe (férié, congé, vacances).
 */
export function remarquesCollage(pp: PressePapiers, cible: CibleCollage, occurrences: readonly Occurrence[]): string[] {
  const debut = debutVise(pp.o, cible);
  const fin = debut + pp.o.fin - pp.o.debut;
  // Un déplacement libère sa propre place ; une copie, non : collée sur son original, elle le chevauche.
  const occupe = occurrences.some((x) => x.date === cible.date && x.statut !== 'annule' && (pp.mode === 'copie' || x.cle !== pp.o.cle) && x.debut <= fin && x.fin >= debut);
  const jour = infosJour(cible.date);
  const remarques: string[] = [];
  if (occupe) remarques.push('Le créneau était déjà occupé : les deux activités s’affichent côte à côte.');
  if (jour.sansClasse) remarques.push(`Attention : jour sans classe${jour.libelle ? ` (${jour.libelle})` : ''}.`);
  return remarques;
}
