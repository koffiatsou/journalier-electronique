import { fixerEnseignant } from '../eleves/enseignants.ts';
import { defautsSeance } from '../referentiel/contexte.ts';
import type { Eleve, MotifAbsenceAgent, Seance } from '../types.ts';
import { seanceDuCreneau } from './planning.ts';
import { PERIODES_AGENDA } from './types.ts';
import type { Occurrence } from './types.ts';

/*
 * « Je suis absent(e) » : l'agent marque d'un coup tous ses créneaux d'élèves d'un ou plusieurs jours (formation, grève,
 * maladie…). Chaque créneau reçoit une séance « Agent du pôle absent » avec le motif, qui reste dans l'application.
 */

/** Ce qui empêche d'enregistrer le motif, en clair ; `undefined` s'il est complet (le motif lui-même est facultatif). */
export function erreurMotifAgent(motif: MotifAbsenceAgent | undefined, precision: string | undefined): string | undefined {
  if (motif === 'autre' && !precision?.trim()) return 'Précisez le motif de l’absence.';
  return undefined;
}

/** Les créneaux d'élèves visés : ceux à marquer, et ceux qui ont déjà une séance (laissés tels quels, jamais en double). */
export interface CreneauxAbsence {
  aMarquer: Occurrence[];
  dejaEncodes: Occurrence[];
}

/** Trie les créneaux d'élèves (activités annulées exclues) entre « à marquer » et « déjà encodés ». */
export function creneauxAbsence(occurrences: readonly Occurrence[], seances: readonly Seance[]): CreneauxAbsence {
  const eleves = occurrences.filter((o) => o.activite.type === 'eleve' && o.activite.eleveId && o.statut !== 'annule');
  const encode = (o: Occurrence): boolean => Boolean(o.seanceId) || seanceDuCreneau(o.activite, o.date, o.debut, o.fin, seances) !== undefined;
  const ordre = (a: Occurrence, b: Occurrence) => a.date.localeCompare(b.date) || a.debut - b.debut;
  return { aMarquer: eleves.filter((o) => !encode(o)).sort(ordre), dejaEncodes: eleves.filter(encode).sort(ordre) };
}

/** Le motif tel qu'il est enregistré : la précision n'est gardée que si elle dit quelque chose. */
export function champsMotifAgent(motif: MotifAbsenceAgent | undefined, precision: string | undefined): Pick<Seance, 'motifAbsenceAgent' | 'precisionAbsenceAgent'> {
  const texte = precision?.trim() ?? '';
  return { ...(motif ? { motifAbsenceAgent: motif } : {}), ...(texte ? { precisionAbsenceAgent: texte } : {}) };
}

/**
 * Une séance « Agent du pôle absent » par créneau à marquer, avec le cours prévu (et le cours remplacé) de l'agenda.
 * `vide` fabrique la séance de départ (identifiant, dates de création) : elle vient de l'écran Séance.
 */
export function seancesAbsenceAgent(
  aMarquer: readonly Occurrence[],
  eleves: readonly Eleve[],
  motif: { motif?: MotifAbsenceAgent; precision?: string },
  vide: (eleveId: string, date: string) => Seance
): Seance[] {
  return aMarquer.map((o) => {
    const eleveId = o.activite.eleveId ?? '';
    const eleve = eleves.find((e) => e.id === eleveId);
    const seance: Seance = {
      ...vide(eleveId, o.date),
      periodeDebut: PERIODES_AGENDA[o.debut]?.label ?? PERIODES_AGENDA[0]!.label,
      periodeFin: PERIODES_AGENDA[o.fin]?.label ?? PERIODES_AGENDA[0]!.label,
      matiere: o.activite.matiere ?? '',
      ...(o.activite.matierePrevue ? { coursRemplace: o.activite.matierePrevue } : {}),
      ...defautsSeance(eleve),
      presence: 'absent_agent',
      ...champsMotifAgent(motif.motif, motif.precision)
    };
    return fixerEnseignant(seance, eleve);
  });
}
