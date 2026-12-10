import { erreurMotifAgent, erreurMotifSuspension } from '../../domain/agenda/marquerCreneaux.ts';
import { defautsSeance } from '../../domain/referentiel/contexte.ts';
import type { Eleve, Presence, Seance } from '../../domain/types.ts';
import { PRESENCE_LIBELLES, SITUATION_AIDE_LIBELLES } from '../../domain/types.ts';

export const nouvelId = (): string =>
  (globalThis.crypto?.randomUUID?.() ?? `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

export function aujourdhuiISO(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Séance vierge : rien n'est présélectionné (niveaux, effets, transfert). */
export function seanceVide(eleveId = '', date = aujourdhuiISO()): Seance {
  const maintenant = new Date().toISOString();
  return {
    id: nouvelId(), eleveId, date, periodeDebut: '1e H', periodeFin: '1e H',
    matiere: '', niveauScolaire: '', forme: '', presence: 'present', interventions: [],
    objectifLecon: '', contenuClasse: '', monObjectif: '',
    observations: [], remarque: '', competences: [], precisionCompetence: '',
    situationAide: 'none', aides: [], precisionAide: '',
    transfert: null,
    suite: { actions: [], modalite: '', objectif: '', collaborations: [], precision: '' },
    creeLe: maintenant, modifieLe: maintenant
  };
}

/** Étapes 2 à 5 (Compétence, Fonctionnement, Aides, Suite) : sans objet quand l'élève est absent. */
export const etapesUtiles = (p: Presence): readonly boolean[] =>
  p === 'present' ? [true, true, true, true, true] : [true, false, false, false, true];

export type EtatEtape = 'vide' | 'remplie' | 'sans-objet';

/** Position de la rubrique « Compétence travaillée » dans la liste des étapes (juste après le créneau, qui contient les objectifs). */
export const INDEX_COMPETENCE = 1;

/** Vrai quand la séance contient déjà une compétence ou une précision : la rubrique ne doit alors jamais être cachée. */
export const aCompetenceSaisie = (s: Seance): boolean => s.competences.length > 0 || s.precisionCompetence.trim() !== '';

/** Pour chaque rubrique (cinq places), vrai si elle contient quelque chose, quelle que soit la présence. */
function rubriquesRemplies(s: Seance): boolean[] {
  return [
    Boolean(s.eleveId && s.matiere),
    aCompetenceSaisie(s),
    s.observations.length > 0 || s.remarque.trim() !== '',
    s.aides.length > 0 || s.precisionAide.trim() !== '' || s.situationAide !== 'none',
    s.suite.actions.length > 0 || s.suite.collaborations.length > 0 || s.suite.modalite !== ''
      || s.suite.objectif.trim() !== '' || s.suite.precision.trim() !== ''
  ];
}

/**
 * Une étape est « remplie » dès qu'une de ses rubriques contient quelque chose.
 * `competenceMasquee` : la rubrique Compétence est cachée à l'écran, elle ne compte alors ni comme à faire ni comme faite.
 */
export function etatsEtapes(s: Seance, competenceMasquee = false): EtatEtape[] {
  const utiles = etapesUtiles(s.presence);
  return rubriquesRemplies(s).map((r, i) => (!utiles[i] || (competenceMasquee && i === INDEX_COMPETENCE) ? 'sans-objet' : r ? 'remplie' : 'vide'));
}

/**
 * Phrase montrée à la place d'une rubrique « Sans objet » (séance non tenue avec l'élève) : on n'y saisit plus rien, car rien
 * n'en serait écrit au Journalier ni dans le Word. Ce qui y avait été noté avant de changer la présence reste gardé.
 */
export function texteSansObjet(s: Seance, index: number): string {
  const base = `Sans objet pour « ${PRESENCE_LIBELLES[s.presence].titre} » : cette rubrique n’est pas écrite au Journalier, elle ne se remplit donc pas.`;
  if (!rubriquesRemplies(s)[index]) return base;
  return `${base} Ce qui y avait été noté est gardé : il réapparaît si vous revenez à « Séance normale ».`;
}

/** Niveaux et effets encore à choisir : à compléter avant d'enregistrer. Les compétences en sont exclues : leur niveau est facultatif. */
export function niveauxManquants(s: Seance): string[] {
  if (s.presence !== 'present') return [];
  return [
    ...s.observations.filter((o) => o.niveau === null).map((o) => o.texte),
    ...s.aides.filter((a) => a.effet === null).map((a) => a.nom)
  ];
}

/**
 * Réattribution : la séance à encoder pour l'élève vu à la place, même date et même créneau.
 * `null` quand il n'y a rien à préparer (pas de réattribution, élève inconnu, ou il a déjà sa séance sur ce créneau).
 */
export function seanceDeLEleveVu(s: Seance, eleves: readonly Eleve[], seances: readonly Seance[]): Seance | null {
  if (s.presence !== 'absent_eleve' || s.missionAgent !== 'reattribution' || !s.reattribueA) return null;
  const id = s.reattribueA;
  const eleve = eleves.find((e) => e.id === id);
  if (!eleve) return null;
  if (seances.some((x) => x.eleveId === id && x.date === s.date && x.periodeDebut === s.periodeDebut)) return null;
  return { ...seanceVide(id, s.date), periodeDebut: s.periodeDebut, periodeFin: s.periodeFin, ...defautsSeance(eleve) };
}

export interface Verification { ok: boolean; raisons: string[] }

/** Champs de l'étape 1 qui empêchent d'enregistrer, avec le message à écrire sous chacun. */
export type ErreursChamps = Partial<Record<'eleve' | 'date' | 'matiere' | 'motifAgent' | 'motifSuspension' | 'motifEleve' | 'reattribution', string>>;

/** Élève absent : « Autre » demande une précision, et l'élève vu à la place doit être choisi (les deux restent facultatifs sinon). */
function erreursAbsenceEleve(s: Seance): ErreursChamps {
  if (s.presence !== 'absent_eleve' && s.presence !== 'absent_eleve_coteach') return {};
  const erreurs: ErreursChamps = {};
  if (s.motifAbsenceEleve === 'autre' && !s.precisionAbsenceEleve?.trim()) erreurs.motifEleve = 'Précisez pourquoi l’élève est absent.';
  if (s.presence === 'absent_eleve' && s.missionAgent === 'reattribution' && !s.reattribueA) erreurs.reattribution = 'Choisissez l’élève vu à la place.';
  return erreurs;
}

export function champsEnErreur(s: Seance): ErreursChamps {
  const erreurs: ErreursChamps = {};
  if (!s.eleveId) erreurs.eleve = 'Choisissez l’élève accompagné.';
  if (!s.date) erreurs.date = 'Indiquez la date.';
  if (s.presence !== 'absent_agent' && !s.matiere.trim()) erreurs.matiere = 'Indiquez la matière.';
  const motif = s.presence === 'absent_agent' ? erreurMotifAgent(s.motifAbsenceAgent, s.precisionAbsenceAgent) : undefined;
  if (motif) erreurs.motifAgent = motif;
  const suspension = s.presence === 'cours_suspendu' ? erreurMotifSuspension(s.motifSuspension, s.precisionSuspension) : undefined;
  if (suspension) erreurs.motifSuspension = suspension;
  return { ...erreurs, ...erreursAbsenceEleve(s) };
}

export function verifier(s: Seance): Verification {
  const raisons: string[] = Object.values(champsEnErreur(s));
  const manquants = niveauxManquants(s);
  if (manquants.length) raisons.push(`Choisissez un niveau pour : ${manquants.join(', ')}.`);
  return { ok: raisons.length === 0, raisons };
}

/** Au plus deux points cités, puis « et N autre(s) » : une ligne lisible sous le titre d'une rubrique fermée. */
function enumerer(textes: readonly string[]): string {
  const [premier, deuxieme] = textes;
  if (premier === undefined) return '';
  if (textes.length === 1 || deuxieme === undefined) return premier;
  if (textes.length === 2) return `${premier}, ${deuxieme}`;
  const reste = textes.length - 2;
  return `${premier}, ${deuxieme} et ${reste} autre${reste > 1 ? 's' : ''}`;
}

const periodeDuCreneau = (s: Seance): string =>
  (s.periodeDebut === s.periodeFin ? s.periodeDebut : `${s.periodeDebut} à ${s.periodeFin}`);

/**
 * Résumé d'une ligne de chaque rubrique (sous son titre quand elle est fermée) ; `null` quand la rubrique est vide
 * ou sans objet : l'écran n'affiche alors rien.
 */
export function resumesEtapes(s: Seance, competenceMasquee = false): (string | null)[] {
  const etats = etatsEtapes(s, competenceMasquee);
  const suite = s.suite;
  const textes: string[] = [
    [s.matiere, periodeDuCreneau(s)].filter((t) => t.trim() !== '').join(' · '),
    s.competences.length ? enumerer(s.competences.map((c) => c.texte)) : s.precisionCompetence.trim(),
    s.observations.length ? enumerer(s.observations.map((o) => o.texte)) : s.remarque.trim(),
    s.aides.length ? enumerer(s.aides.map((a) => a.nom)) : s.situationAide !== 'none' ? `Adaptations : ${SITUATION_AIDE_LIBELLES[s.situationAide].toLowerCase()}` : s.precisionAide.trim(),
    suite.objectif.trim() || enumerer(suite.actions) || enumerer(suite.collaborations) || suite.modalite || suite.precision.trim()
  ];
  return textes.map((t, i) => (etats[i] === 'remplie' && t !== '' ? t : null));
}

export interface Progression { faites: number; total: number }

/** « N rubriques renseignées sur M » : les rubriques sans objet (élève absent, Compétence masquée) ne comptent pas dans M. */
export function progression(s: Seance, competenceMasquee = false): Progression {
  const etats = etatsEtapes(s, competenceMasquee);
  return { faites: etats.filter((e) => e === 'remplie').length, total: etats.filter((e) => e !== 'sans-objet').length };
}
