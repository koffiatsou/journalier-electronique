import { anneeSuivante } from '../../domain/eleves/index.ts';
import { anneesDisponibles } from '../../domain/journalier/index.ts';
import type { Pia } from '../../domain/pia/index.ts';
import type { Seance } from '../../domain/types.ts';

export interface AnneeProposee { annee: string; nouvelle: boolean }

/**
 * Années scolaires à proposer, de la plus récente à la plus ancienne. L'année ouverte y est toujours, et une année
 * d'avance permet de commencer le PIA suivant depuis l'écran (sinon seule l'adresse y menait).
 */
export function anneesProposees(seances: readonly Seance[], pias: readonly Pia[], ouverte: string, aujourdhui: string): AnneeProposee[] {
  const existantes = new Set([...anneesDisponibles(seances, aujourdhui), ...pias.map((p) => p.annee)]);
  const annees = [...new Set([...existantes, ouverte])].sort().reverse();
  const suivante = anneeSuivante(annees[0] ?? '');
  const toutes = suivante && !annees.includes(suivante) ? [suivante, ...annees] : annees;
  return toutes.map((annee) => ({ annee, nouvelle: !existantes.has(annee) }));
}
