import { PERIODES_AGENDA, seanceDuCreneau } from '../../domain/agenda/index.ts';
import type { Occurrence } from '../../domain/agenda/index.ts';
import { defautsSeance } from '../../domain/referentiel/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';

/** Séance encodée que montre une case : la séance elle-même (sans planification) ou celle du créneau d'un cours d'élève. */
export function seanceDeOccurrence(o: Occurrence, seances: readonly Seance[]): Seance | undefined {
  if (o.seanceId) return seances.find((x) => x.id === o.seanceId);
  if (o.activite.type !== 'eleve') return undefined;
  return seanceDuCreneau(o.activite, o.date, o.debut, o.fin, seances);
}

/** Séance neuve pour un cours de l'agenda : créneau, matière et réglages du dossier de l'élève. */
export function preparationDuCours(o: Occurrence, eleves: readonly Eleve[]): Partial<Seance> {
  const eleve = eleves.find((e) => e.id === o.activite.eleveId);
  return {
    eleveId: o.activite.eleveId ?? '',
    date: o.date,
    periodeDebut: PERIODES_AGENDA[o.debut]!.label,
    periodeFin: PERIODES_AGENDA[o.fin]!.label,
    matiere: o.activite.matiere ?? '',
    ...(o.activite.matierePrevue ? { coursRemplace: o.activite.matierePrevue } : {}),
    ...defautsSeance(eleve)
  };
}

/** Prépare une séance (neuve ou existante) et passe à l'écran Séance. */
export function allerALaSeance(magasin: Magasin, seance: Partial<Seance>): void {
  magasin.preparerSeance(seance);
  globalThis.location.hash = '/seance';
}

/** « Encoder la séance » : reprend la séance du créneau si elle existe (jamais remplacée par une vide), sinon en prépare une neuve. */
export function encoderCours(magasin: Magasin, o: Occurrence, eleves: readonly Eleve[], seances: readonly Seance[]): void {
  const existante = seanceDuCreneau(o.activite, o.date, o.debut, o.fin, seances);
  allerALaSeance(magasin, existante ?? preparationDuCours(o, eleves));
}
