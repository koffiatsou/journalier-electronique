import { fixerEnseignant } from '../eleves/enseignants.ts';
import { defautsSeance } from '../referentiel/contexte.ts';
import type { Eleve, MotifAbsenceAgent, MotifSuspension, Seance } from '../types.ts';
import { seanceDuCreneau } from './planning.ts';
import { PERIODES_AGENDA } from './types.ts';
import type { Occurrence } from './types.ts';

/*
 * Marquer d'un coup des créneaux d'élèves d'un ou plusieurs jours :
 *  - « Je suis absent(e) » : l'agent est absent (formation, grève, maladie…) ; le motif reste dans l'application ;
 *  - « Cours suspendus » : l'école suspend les cours (journée pédagogique, sortie, conseil de classe…).
 * Chaque créneau reçoit une séance de non-tenue ; un créneau qui a déjà sa séance n'est jamais touché.
 */

/** « Autre » sans précision : le motif ne dirait rien. */
const autreSansPrecision = (motif: string | undefined, precision: string | undefined): boolean => motif === 'autre' && !precision?.trim();

/** Ce qui empêche d'enregistrer le motif de l'agent, en clair ; `undefined` s'il est complet (le motif lui-même est facultatif). */
export function erreurMotifAgent(motif: MotifAbsenceAgent | undefined, precision: string | undefined): string | undefined {
  return autreSansPrecision(motif, precision) ? 'Précisez le motif de l’absence.' : undefined;
}

/** Ce qui empêche d'enregistrer le motif d'un cours suspendu ; `undefined` s'il est complet (le motif lui-même est facultatif). */
export function erreurMotifSuspension(motif: MotifSuspension | undefined, precision: string | undefined): string | undefined {
  return autreSansPrecision(motif, precision) ? 'Précisez pourquoi le cours est suspendu.' : undefined;
}

/** Les créneaux d'élèves visés : ceux à marquer, et ceux qui ont déjà une séance (laissés tels quels, jamais en double). */
export interface CreneauxAMarquer {
  aMarquer: Occurrence[];
  dejaEncodes: Occurrence[];
}

/**
 * Trie les créneaux d'élèves (activités annulées exclues) entre « à marquer » et « déjà encodés ».
 * `garder` restreint les créneaux (par exemple à l'école d'une note de journée).
 */
export function creneauxAMarquer(occurrences: readonly Occurrence[], seances: readonly Seance[], garder: (o: Occurrence) => boolean = () => true): CreneauxAMarquer {
  const eleves = occurrences.filter((o) => o.activite.type === 'eleve' && o.activite.eleveId && o.statut !== 'annule' && garder(o));
  const encode = (o: Occurrence): boolean => Boolean(o.seanceId) || seanceDuCreneau(o.activite, o.date, o.debut, o.fin, seances) !== undefined;
  const ordre = (a: Occurrence, b: Occurrence) => a.date.localeCompare(b.date) || a.debut - b.debut;
  return { aMarquer: eleves.filter((o) => !encode(o)).sort(ordre), dejaEncodes: eleves.filter(encode).sort(ordre) };
}

/** Ce que chaque séance marquée reçoit : la présence, et le motif avec sa précision quand ils disent quelque chose. */
export type MarquageSeance =
  | { presence: 'absent_agent'; motif?: MotifAbsenceAgent; precision?: string }
  | { presence: 'cours_suspendu'; motif?: MotifSuspension; precision?: string };

/** Champs de présence et de motif d'une séance marquée (la précision n'est gardée que si elle dit quelque chose). */
export function champsMarquage(m: MarquageSeance): Partial<Seance> {
  const precision = m.precision?.trim() ?? '';
  if (m.presence === 'absent_agent') {
    return { presence: 'absent_agent', ...(m.motif ? { motifAbsenceAgent: m.motif } : {}), ...(precision ? { precisionAbsenceAgent: precision } : {}) };
  }
  return { presence: 'cours_suspendu', ...(m.motif ? { motifSuspension: m.motif } : {}), ...(precision ? { precisionSuspension: precision } : {}) };
}

/**
 * Une séance de non-tenue par créneau à marquer, avec le cours prévu (et le cours remplacé) de l'agenda.
 * `vide` fabrique la séance de départ (identifiant, dates de création) : elle vient de l'écran Séance.
 */
export function seancesMarquees(
  aMarquer: readonly Occurrence[],
  eleves: readonly Eleve[],
  marquage: MarquageSeance,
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
      ...champsMarquage(marquage)
    };
    return fixerEnseignant(seance, eleve);
  });
}
