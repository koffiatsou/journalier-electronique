import { TYPES_LIBELLES, enMinutes, heuresLibresDe, heuresOccurrence, jourMois, libelle, libelleCours, libelleHeures, nomJour } from '../../domain/agenda/index.ts';
import type { Ecole, Occurrence, Periode } from '../../domain/agenda/index.ts';
import { PH, yDeMinutes } from './geometrie.ts';
import type { Geometrie } from './geometrie.ts';

/** Ce qu'il faut savoir de la grille pour décrire une case. */
export interface ContexteCase {
  periodes: readonly Periode[];
  geo: Geometrie;
  /** École à écrire sur la case ; `null` quand l'agent n'en a qu'une. */
  ecole: Ecole | null;
  /** Dernière période affichée : celle visée pendant un étirement, sinon celle de l'activité. */
  fin: number;
  /** Nom de l'élève, vide pour une activité sans élève du dossier. */
  nom: string;
  /** Chevauchement ou trajet trop court. */
  alerte: boolean;
}

/** Textes et position d'une activité dans la grille. */
export interface CaseActivite {
  titre: string;
  /** Heures et école : « 08:20 – 09:10 · École A » ; vide avec une seule école. */
  repereEcole: string;
  /** Cours remplacé d'une seule période : l'école passe à côté du cours donné, il n'y a que trois lignes. */
  ecoleACote: boolean;
  /** Cours donné et cours prévu, quand le cours est remplacé. */
  remplace: { donne: string; prevu: string } | null;
  detail: string;
  nomAccessible: string;
  /** L'activité a ses propres heures, hors des périodes. */
  libre: boolean;
  yDebut: number;
  yFin: number;
}

/** Bas d'une période (px). */
export const basDePeriode = (geo: Geometrie, i: number): number => geo.y[i]! + PH;

function etatEnMots(o: Occurrence): string {
  if (o.statut === 'annule') return ', annulé';
  if (o.absence) return ', absence : séance non tenue';
  return o.statut === 'realise' ? ', réalisé' : '';
}

/** « 2e H » ou « 2e H à 3e H », avec le séparateur voulu. */
function periodesDe(o: Occurrence, periodes: readonly Periode[], separateur: string): string {
  const debut = periodes[o.debut]!.label;
  return o.fin > o.debut ? `${debut}${separateur}${periodes[o.fin]!.label}` : debut;
}

/** Nom lu par un lecteur d'écran : tout ce que la case montre par sa place, sa couleur ou ses signes. */
function nomAccessible(o: Occurrence, titre: string, heures: string, libre: boolean, { periodes, ecole, alerte }: ContexteCase): string {
  const creneau = libre ? heures : `${periodesDe(o, periodes, ' à ')}${heures ? `, ${heures}` : ''}`;
  return [
    `${titre}, ${nomJour(o.date)} ${jourMois(o.date)}, ${creneau}`,
    ecole ? `, ${ecole.nom}` : '',
    o.activite.matierePrevue ? `, ${libelleCours(o.activite)}` : '',
    etatEnMots(o),
    alerte ? ', attention : chevauchement ou trajet trop court' : ''
  ].join('');
}

/** Ligne sous le titre : créneau, matière, lieu, type et absence. */
function detailDe(o: Occurrence, creneau: string): string {
  const { matiere, lieu, type } = o.activite;
  return [
    creneau,
    matiere ? ` · ${matiere}` : '',
    lieu ? ` · ${lieu}` : '',
    type !== 'eleve' ? ` · ${TYPES_LIBELLES[type]}` : '',
    o.absence ? ' · absence' : ''
  ].join('');
}

/** Calcule ce qu'une case de la grille affiche et où elle se place. */
export function decrireCase(o: Occurrence, contexte: ContexteCase): CaseActivite {
  const { periodes, geo, ecole, fin, nom } = contexte;
  const a = o.activite;
  const libres = heuresLibresDe(a);
  const libre = Boolean(libres);
  const heuresEcole = ecole ? libelleHeures(heuresOccurrence(ecole, o)) : '';
  const heures = libres ? libelleHeures(libres) : heuresEcole;
  const remplace = a.matierePrevue && a.matiere ? { donne: a.matiere, prevu: a.matierePrevue } : null;
  const titre = libelle(a, nom || undefined);
  return {
    titre,
    repereEcole: ecole ? `${heures && !libre ? `${heures} · ` : ''}${ecole.nom}` : '',
    ecoleACote: remplace !== null && !libre && ecole !== null && fin === o.debut,
    remplace,
    detail: detailDe(o, libre ? heures : periodesDe(o, periodes, '–')),
    nomAccessible: nomAccessible(o, titre, heures, libre, contexte),
    libre,
    yDebut: libres ? yDeMinutes(geo, periodes, enMinutes(libres.debut)) : geo.y[o.debut]!,
    yFin: libres ? yDeMinutes(geo, periodes, enMinutes(libres.fin)) : basDePeriode(geo, fin)
  };
}
