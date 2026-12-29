import { infosJour } from './calendrier.ts';
import { ajouterJours } from './dates.ts';
import type { Activite } from './types.ts';

/*
 * Séries hebdomadaires et calendrier scolaire : une série saute les jours sans classe (vacances, congés, jours fériés)
 * et reprend d'elle-même ensuite. Rien n'est écrit dans l'activité : c'est l'affichage qui suit le calendrier.
 * Une activité unique n'est jamais concernée : la poser un jour de congé est un choix.
 */

/** Limite de recherche d'une série sans fin : aucune période de congé n'approche une année. */
const SEMAINES_MAXI = 53;

/** Ce qui suffit pour situer les dates d'une série. */
export type DatesSerie = Pick<Activite, 'date' | 'jusquau'>;

/** Première date de la série qui tombe un jour de classe ; `undefined` si elle se déroule entièrement pendant des congés. */
export function premiereDateDeClasse(serie: DatesSerie): string | undefined {
  let date = serie.date;
  for (let i = 0; i < SEMAINES_MAXI; i++) {
    if (serie.jusquau && date > serie.jusquau) return undefined;
    if (!infosJour(date).sansClasse) return date;
    date = ajouterJours(date, 7);
  }
  return undefined;
}

/**
 * La série suit-elle le calendrier scolaire ? Non quand toutes ses dates sont des jours de congé (une formation chaque
 * semaine de juillet) : elle a été posée là exprès, et la cacher la rendrait introuvable.
 */
export function suitCalendrierScolaire(a: Activite): boolean {
  return a.repetition === 'hebdomadaire' && premiereDateDeClasse(a) !== undefined;
}
