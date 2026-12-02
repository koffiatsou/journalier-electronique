import { CLIMAT_LIBELLES, MOTIFS_ABSENCE_ELEVE, MOTIFS_SUSPENSION, estVigilance, natureAide } from '../types.ts';
import type { Seance } from '../types.ts';
import { referenceManuel } from '../eleves/manuels.ts';
import { minusculePremiere, nettoyer } from './langue.ts';
import type { Faits } from './types.ts';

const sansVide = (liste: readonly string[]): string[] => liste.map(nettoyer).filter(Boolean);

/* Anciens enregistrements : le texte de repli d'une co-intervention (ou, avant le 10/11/2026, d'un « co-enseignement ») n'est pas un objectif. */
function objectifPropre(presence: Seance['presence'], texte: string): string {
  if (presence === 'absent_eleve_coteach' && /^(co-intervention|intervention en co-intervention|co-enseignement|intervention en co-enseignement)/i.test(texte)) return '';
  return texte;
}

/**
 * Motif écrit au Journalier : celui d'un cours suspendu (« conseil de classe ») ou de l'absence de l'élève (« maladie »),
 * ou la précision de « Autre ». Le motif de l'absence de l'agent et la mission de l'agent (autre mission, élève vu à la place)
 * ne sont volontairement jamais lus ici : ils ne doivent pas sortir de l'application.
 */
function motifPresence(s: Seance): string {
  if (s.presence === 'cours_suspendu' && s.motifSuspension) {
    return s.motifSuspension === 'autre' ? nettoyer(s.precisionSuspension ?? '') : minusculePremiere(MOTIFS_SUSPENSION[s.motifSuspension]);
  }
  if ((s.presence === 'absent_eleve' || s.presence === 'absent_eleve_coteach') && s.motifAbsenceEleve) {
    return s.motifAbsenceEleve === 'autre' ? nettoyer(s.precisionAbsenceEleve ?? '') : minusculePremiere(MOTIFS_ABSENCE_ELEVE[s.motifAbsenceEleve]);
  }
  return '';
}

/** Ajoute la référence du manuel entre parenthèses (« Les rotations (Croc’Math 2e, p. 42-43) ») ; seule si le texte est vide. */
function avecManuel(texte: string, reference: string): string {
  if (!reference) return texte;
  return texte ? `${texte} (${reference})` : reference;
}

/** Séance → faits : nettoie les textes, retire ce qui est vide. Aucune rédaction ici. */
export function versFaits(s: Seance, titulaire = ''): Faits {
  const reference = nettoyer(referenceManuel(s.manuel, s.pagesManuel));
  return {
    id: s.id,
    eleveId: s.eleveId,
    date: nettoyer(s.date),
    matiere: nettoyer(s.matiere),
    coursRemplace: nettoyer(s.coursRemplace ?? ''),
    titulaire: nettoyer(titulaire),
    presence: s.presence,
    profAbsent: s.profAbsent === true,
    motifPresence: motifPresence(s),
    interventions: sansVide(s.interventions),
    climat: s.climat ? (CLIMAT_LIBELLES[s.climat] ?? '') : '',
    precisionClimat: nettoyer(s.precisionClimat ?? ''),
    // Pages du manuel : après le contenu vu en classe (co-intervention), sinon après l'objectif de la leçon.
    objectifLecon: avecManuel(objectifPropre(s.presence, nettoyer(s.objectifLecon)), s.presence === 'absent_eleve_coteach' ? '' : reference),
    contenuClasse: avecManuel(nettoyer(s.contenuClasse), s.presence === 'absent_eleve_coteach' ? reference : ''),
    monObjectif: nettoyer(s.monObjectif),
    observations: s.observations.map((o) => ({ texte: nettoyer(o.texte), niveau: o.niveau, vigilance: estVigilance(o) })).filter((o) => o.texte),
    remarque: nettoyer(s.remarque),
    competences: s.competences.map((c) => ({ texte: nettoyer(c.texte), niveau: c.niveau })).filter((c) => c.texte),
    precisionCompetence: nettoyer(s.precisionCompetence),
    aides: s.aides.map((a) => ({ texte: nettoyer(a.nom), effet: a.effet, nature: natureAide(a.nom) })).filter((a) => a.texte),
    precisionAide: nettoyer(s.precisionAide),
    actions: sansVide(s.suite.actions),
    modalite: nettoyer(s.suite.modalite),
    objectifSuite: nettoyer(s.suite.objectif),
    collaborations: sansVide(s.suite.collaborations),
    precisionSuite: nettoyer(s.suite.precision)
  };
}
