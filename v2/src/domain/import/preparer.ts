/**
 * Du Journalier Word lu aux données de l'application : rapprochement de l'élève, séances à créer, doublons.
 * Rien n'est enregistré ici : l'écran montre d'abord ce qui sera importé, l'agent corrige, puis confirme.
 */
import type { Eleve, Presence, Seance } from '../types.ts';
import type { Identite } from '../export/journalier.ts';
import type { BlocLu } from './journalierWord.ts';
import { normaliser } from './xmlWord.ts';

/** Présences proposées dans l'aperçu : toutes, car un Journalier exporté par l'application peut contenir chacune. */
export const PRESENCES_IMPORT: readonly Presence[] = ['present', 'absent_eleve', 'absent_eleve_coteach', 'absent_prof', 'absent_agent', 'cours_suspendu'];

/** Ce que l'agent a écrit pour dire que l'élève était absent (texte entier d'une case, sans accents ni majuscules). */
const ELEVE_ABSENT = /^(l'?\s*)?((eleve|el\.?)\s+)?absente?s?\s*[.!]?$/;
const PROF_ABSENT = /^(le\s+|la\s+)?(prof|professeure?|titulaire|enseignante?)\s+absente?\s*[.!]?$/;

/**
 * Présence que suggère le bloc ; l'agent peut la changer dans l'aperçu. La phrase d'absence écrite par l'application
 * fait foi. Sinon, on ne devine une absence que si TOUTES les cases remplies ne disent que « absent » : une case avec
 * d'autres observations fait garder la séance, car le Journalier n'écrit pas le texte d'une séance d'absence.
 */
export function presenceDevinee(b: BlocLu): Presence {
  if (b.presenceEcrite) return b.presenceEcrite;
  const textes = [b.objectifLecon, b.monObjectif, b.observations].map(normaliser).filter((t) => t !== '');
  if (!textes.length) return 'present';
  if (textes.every((t) => PROF_ABSENT.test(t))) return 'absent_prof';
  if (textes.every((t) => ELEVE_ABSENT.test(t) || PROF_ABSENT.test(t))) return textes.some((t) => PROF_ABSENT.test(t)) ? 'absent_prof' : 'absent_eleve';
  return 'present';
}

/** Vrai si le bloc contient un texte que le Journalier n'écrira pas pour cette présence (séance non tenue). */
export function texteCachePourPresence(b: BlocLu, presence: Presence): boolean {
  if (presence === 'present') return false;
  // En co-intervention, la partie pédagogique reste écrite : seules les observations disparaissent.
  const cases = presence === 'absent_eleve_coteach' ? [b.observations] : [b.objectifLecon, b.monObjectif, b.observations];
  const textes = cases.map(normaliser).filter((t) => t !== '');
  return textes.some((t) => !ELEVE_ABSENT.test(t) && !PROF_ABSENT.test(t));
}

/** Élève du Journalier déjà présent dans l'application : même nom et même prénom ; la date de naissance départage, si les deux l'ont. */
export function eleveCorrespondant(identite: Identite, eleves: readonly Eleve[]): Eleve | undefined {
  const nom = normaliser(identite.nom);
  const prenom = normaliser(identite.prenom);
  if (!nom && !prenom) return undefined;
  const memes = eleves.filter((e) => normaliser(e.nom) === nom && normaliser(e.prenom) === prenom);
  const parNaissance = memes.filter((e) => !identite.dateNaissance || !e.dateNaissance || e.dateNaissance === identite.dateNaissance);
  return parNaissance[0];
}

/** Majuscule au début de chaque mot (« DUPONT » → « Dupont », « jean-luc » → « Jean-Luc ») : les Journaliers papier écrivent souvent tout en majuscules. */
export function casseDeNom(s: string): string {
  return s.trim().toLocaleLowerCase('fr').replace(/(^|[\s\-'’])(\p{L})/gu, (_t, avant: string, lettre: string) => avant + lettre.toLocaleUpperCase('fr'));
}

/** Nouveau dossier d'élève à partir de l'identité du Word (l'agent peut corriger nom et prénom avant l'import). */
export function eleveDepuisIdentite(identite: Identite, id: string): Eleve {
  return {
    id, nom: casseDeNom(identite.nom), prenom: casseDeNom(identite.prenom), classe: identite.classe, ecole: identite.ecole,
    titulaire: identite.titulaire, dateNaissance: identite.dateNaissance, matieres: []
  };
}

/** Choix de l'agent pour un bloc, dans l'aperçu. */
export interface ChoixBloc { date: string; presence: Presence }

export interface OptionsSeance {
  eleveId: string;
  id: string;
  /** Cours mis aux séances dont la case « Cours » est vide (souvent le cas dans les Journaliers papier). */
  coursParDefaut: string;
  /** Instant de l'import (ISO), pour `creeLe` / `modifieLe`. */
  maintenant: string;
}

/**
 * Séance de l'application pour un bloc du Word. Le texte des observations va dans la remarque, tel quel :
 * le Journalier le réécrit sans rien inventer. Les créneaux horaires ne sont pas dans le Word : ils restent vides
 * (la séance ne se place pas dans l'agenda tant que l'agent ne les a pas ajoutés).
 */
export function seanceDepuisBloc(b: BlocLu, choix: ChoixBloc, o: OptionsSeance): Seance {
  return {
    id: o.id, eleveId: o.eleveId, date: choix.date, periodeDebut: '', periodeFin: '',
    matiere: b.cours || o.coursParDefaut.trim(), niveauScolaire: '', forme: '', presence: choix.presence,
    // Une absence n'a pas de partie pédagogique dans le Journalier : l'intervention par défaut n'aurait pas de sens.
    interventions: choix.presence === 'present' ? [...b.interventions] : [],
    objectifLecon: b.objectifLecon, contenuClasse: b.contenuClasse, monObjectif: b.monObjectif,
    observations: [], remarque: b.observations, competences: [], precisionCompetence: '',
    situationAide: 'none', aides: [], precisionAide: '', transfert: null,
    suite: { actions: [], modalite: '', objectif: '', collaborations: [], precision: '' },
    ...(b.titulaire ? { enseignant: b.titulaire } : {}),
    creeLe: o.maintenant, modifieLe: o.maintenant
  };
}

/** Ce qui identifie une séance importée : même élève, même jour, mêmes textes. */
const empreinte = (s: Pick<Seance, 'eleveId' | 'date' | 'objectifLecon' | 'monObjectif' | 'remarque'>): string =>
  [s.eleveId, s.date, s.objectifLecon, s.monObjectif, s.remarque].map(normaliser).join('|');

/**
 * Séance déjà dans l'application pour ce bloc (même élève, même jour, mêmes textes) : importer deux fois le même Word
 * ne doit pas doubler les séances.
 */
export function dejaImportee(existantes: readonly Seance[], eleveId: string, date: string, b: BlocLu): Seance | undefined {
  const cle = empreinte({ eleveId, date, objectifLecon: b.objectifLecon, monObjectif: b.monObjectif, remarque: b.observations });
  return existantes.find((s) => empreinte(s) === cle);
}
