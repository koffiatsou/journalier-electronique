/*
 * Comptage des périodes de 50 minutes. Une séance peut couvrir plusieurs périodes d'affilée
 * (2e H → 4e H = 3 périodes) : ce qui est annoncé à l'utilisateur, ce sont les périodes, pas les séances.
 */
import { PERIODES_DEFAUT } from './types.ts';
import type { Seance } from './types.ts';

type Creneau = Pick<Seance, 'periodeDebut' | 'periodeFin'>;
const rang = (p: string): number => (PERIODES_DEFAUT as readonly string[]).indexOf(p);

/** Nombre de périodes d'une séance, bornes comprises ; 1 si le créneau est incomplet, inconnu ou inversé. */
export function periodesDe(s: Creneau): number {
  const d = rang(s.periodeDebut);
  const f = rang(s.periodeFin);
  return d >= 0 && f > d ? f - d + 1 : 1;
}

export const totalPeriodes = (seances: readonly Creneau[]): number => seances.reduce((n, s) => n + periodesDe(s), 0);

/** « 3 périodes », ou « 5 périodes (3 séances) » quand les deux nombres diffèrent. `suite` s'insère après « période(s) ». */
export function libellePeriodes(periodes: number, seances: number, suite = ''): string {
  const s = (n: number): string => (n > 1 ? 's' : '');
  const base = `${periodes} période${s(periodes)}${suite}`;
  return periodes === seances ? base : `${base} (${seances} séance${s(seances)})`;
}

/** Date d'une séance dans le Journalier : « 21/10/2026 (3 périodes) » ; rien d'ajouté pour une seule période. */
export function dateAvecPeriodes(date: string, s: Creneau): string {
  const n = periodesDe(s);
  return date && n > 1 ? `${date} (${n} périodes)` : date;
}
