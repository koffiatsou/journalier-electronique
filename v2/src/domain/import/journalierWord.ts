/**
 * Lecture d'un Journalier Word rempli sur le modèle papier (à la main ou par l'export de l'application) :
 * l'identité de l'élève et un bloc par séance. Chaque case est retrouvée par son libellé (« Date : », « Mon objectif : »…),
 * jamais par sa position : un agent peut avoir ajouté, déplacé ou fusionné des lignes. Fonctions pures.
 */
import type { Identite } from '../export/journalier.ts';
import { TEXTE_ABSENCE } from '../redaction/bloc.ts';
import type { Presence } from '../types.ts';
import { cellulesLigne, lignesTableaux, nettoyerXml, normaliser, texteCellule } from './xmlWord.ts';
import type { CelluleWord } from './xmlWord.ts';
import { interventionsDuWord } from './interventionsWord.ts';

/** Une séance telle qu'écrite dans le Word, avant toute décision de l'agent. */
export interface BlocLu {
  /** Rang du bloc dans le document (1 = le premier). */
  numero: number;
  /** Date telle qu'écrite (« 12/10/2025 ») ; `date` est sa lecture AAAA-MM-JJ, ou `null` si elle est absente ou illisible. */
  dateTexte: string;
  date: string | null;
  cours: string;
  titulaire: string;
  objectifLecon: string;
  contenuClasse: string;
  monObjectif: string;
  interventions: string[];
  /** Vrai quand aucune intervention n'a pu être lue : l'intervention par défaut a été mise. */
  interventionParDefaut: boolean;
  /** Texte de « Mes observations, remarques, besoins,… », tel quel. */
  observations: string;
  /** Présence écrite par l'export de l'application (« Élève absent — séance non tenue. »…), sinon `null`. */
  presenceEcrite: Presence | null;
}

export interface JournalierLu { identite: Identite; blocs: BlocLu[] }

type Case = 'date' | 'cours' | 'titulaire' | 'objectif' | 'monObjectif' | 'intervention' | 'observations';

/** Libellés du modèle, comparés sans accents ni majuscules ; « date de naissance » est un champ d'identité, pas une date de séance. */
const LIBELLES_CASES: readonly { cas: Case; libelle: string }[] = [
  { cas: 'objectif', libelle: 'objectif de la lecon' },
  { cas: 'monObjectif', libelle: 'mon objectif' },
  { cas: 'intervention', libelle: 'mon intervention' },
  { cas: 'observations', libelle: 'mes observations' },
  { cas: 'cours', libelle: 'cours' },
  { cas: 'titulaire', libelle: 'titulaire' },
  { cas: 'date', libelle: 'date' }
];

const LIBELLES_IDENTITE: Record<string, keyof Identite> = {
  'nom de l\'enfant': 'nom', nom: 'nom', prenom: 'prenom', 'date de naissance': 'dateNaissance',
  classe: 'classe', titulaire: 'titulaire', 'ecole cooperante': 'ecole', ecole: 'ecole'
};

const ANNEE_COURTE_MAX = 100;
const SIECLE = 2000;
const MOIS_MAX = 12;

/** Une valeur faite seulement de traits, points ou barres (« / », « … ») ne dit rien : on la vide. */
const SANS_CONTENU = /^[\s/\\\-–—.…_]*$/;

/** Nettoie une valeur saisie : lignes sans espaces au bord, lignes vides retirées. */
export function nettoyerValeur(s: string): string {
  const lignes = s.split('\n').map((l) => l.replace(/[ \s]+/g, ' ').trim()).filter((l) => l !== '');
  const texte = lignes.join('\n');
  return SANS_CONTENU.test(texte) ? '' : texte;
}

/** Lit une date écrite à la belge (« 2/10/2025 », « 02.10.25 », « lundi 02-10-2025 ») ; `null` si elle n'existe pas. */
export function lireDate(texte: string): string | null {
  const m = /(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{2,4})/.exec(texte);
  if (!m) return null;
  const jour = Number(m[1]);
  const mois = Number(m[2]);
  const brute = Number(m[3]);
  const annee = brute < ANNEE_COURTE_MAX ? SIECLE + brute : brute;
  if (mois < 1 || mois > MOIS_MAX || jour < 1) return null;
  const d = new Date(Date.UTC(annee, mois - 1, jour));
  if (d.getUTCDate() !== jour || d.getUTCMonth() !== mois - 1) return null;
  return d.toISOString().slice(0, 10);
}

/** Quelle case du modèle est cette cellule (d'après le début de son texte), ou `null`. */
export function caseDe(c: CelluleWord): Case | null {
  const n = normaliser(texteCellule(c));
  for (const { cas, libelle } of LIBELLES_CASES) {
    if (!n.startsWith(libelle)) continue;
    if (cas === 'date' && n.startsWith('date de naissance')) return null;
    return cas;
  }
  return null;
}

/** Le texte d'une cellule sans son libellé : ce qui suit les deux-points de la première ligne non vide. */
export function valeurSansLibelle(c: CelluleWord, libelleNormalise: string): string {
  const texte = texteCellule(c).replace(/^\s+/, '');
  const finPremiereLigne = texte.indexOf('\n') < 0 ? texte.length : texte.indexOf('\n');
  const deuxPoints = texte.indexOf(':');
  const reste = deuxPoints >= 0 && deuxPoints < finPremiereLigne ? texte.slice(deuxPoints + 1) : texte.slice(libelleNormalise.length);
  return reste;
}

const blocVierge = (numero: number): BlocLu => ({
  numero, dateTexte: '', date: null, cours: '', titulaire: '', objectifLecon: '', contenuClasse: '', monObjectif: '',
  interventions: [], interventionParDefaut: true, observations: '', presenceEcrite: null
});

/** Ancienne phrase de l'application, toujours reconnue (« co-enseignement » est devenu « co-intervention » le 10/11/2026). */
const PHRASES_ANCIENNES: readonly { presence: Presence; phrase: string }[] = [{ presence: 'absent_eleve_coteach', phrase: 'Élève absent — co-enseignement.' }];

/**
 * Présence d'une phrase d'absence écrite par l'application (le motif entre parenthèses est ignoré : il n'est pas relu),
 * ou `null` si le texte n'est pas une de ces phrases.
 */
export function presenceDuTexte(texte: string): Presence | null {
  const sans = normaliser(texte.replace(/\s*\([^)]*\)/g, '')).replace(/\.$/, '');
  const phrases = [...Object.entries(TEXTE_ABSENCE).map(([presence, phrase]) => ({ presence: presence as Presence, phrase })), ...PHRASES_ANCIENNES];
  return phrases.find((p) => normaliser(p.phrase).replace(/\.$/, '') === sans)?.presence ?? null;
}

/** Sépare « Objectif de la leçon » et « Contenu vu en classe » (que l'export de l'application écrit dans la même case). */
function lireObjectif(bloc: BlocLu, valeur: string): void {
  const lignes = valeur.split('\n');
  const i = lignes.findIndex((l) => normaliser(l).startsWith('contenu vu en classe'));
  if (i < 0) { bloc.objectifLecon = nettoyerValeur(valeur); return; }
  bloc.objectifLecon = nettoyerValeur(lignes.slice(0, i).join('\n'));
  const premiere = lignes[i] ?? '';
  const apres = premiere.includes(':') ? premiere.slice(premiere.indexOf(':') + 1) : '';
  bloc.contenuClasse = nettoyerValeur([apres, ...lignes.slice(i + 1)].join('\n'));
}

/** « Mes observations » : la phrase d'absence écrite par l'application dit la présence, ce n'est pas une observation. */
function lireObservations(bloc: BlocLu, texte: string): void {
  const presence = presenceDuTexte(texte);
  if (presence) bloc.presenceEcrite = presence;
  else bloc.observations = texte;
}

/** Range la valeur d'une case dans le bloc. */
function remplirCase(bloc: BlocLu, cas: Case, c: CelluleWord): void {
  const libelle = LIBELLES_CASES.find((l) => l.cas === cas)?.libelle ?? '';
  const valeur = valeurSansLibelle(c, libelle);
  if (cas === 'date') { bloc.dateTexte = nettoyerValeur(valeur); bloc.date = lireDate(bloc.dateTexte); }
  if (cas === 'cours') bloc.cours = nettoyerValeur(valeur);
  if (cas === 'titulaire') bloc.titulaire = nettoyerValeur(valeur);
  if (cas === 'objectif') lireObjectif(bloc, valeur);
  if (cas === 'monObjectif') bloc.monObjectif = nettoyerValeur(valeur);
  if (cas === 'observations') lireObservations(bloc, nettoyerValeur(valeur));
  if (cas === 'intervention') {
    const lues = interventionsDuWord(c);
    bloc.interventions = lues.interventions;
    bloc.interventionParDefaut = lues.parDefaut;
  }
}

/** Ligne d'identité (« Prénom : | Léa ») : le champ et sa valeur, ou `null`. */
function lireIdentite(cellules: CelluleWord[]): { champ: keyof Identite; valeur: string } | null {
  if (cellules.length < 2) return null;
  const libelle = normaliser(texteCellule(cellules[0]!)).replace(/[\s:]+$/, '');
  const champ = LIBELLES_IDENTITE[libelle];
  if (!champ) return null;
  const valeur = nettoyerValeur(cellules.slice(1).map(texteCellule).join(' '));
  return { champ, valeur: champ === 'dateNaissance' ? (lireDate(valeur) ?? '') : valeur };
}

/** Vrai si le bloc ne contient rien d'utile (ni date, ni texte) : un bloc vide du modèle. */
export function blocVide(b: BlocLu): boolean {
  return !b.presenceEcrite && !b.dateTexte && !b.cours && !b.objectifLecon && !b.contenuClasse && !b.monObjectif && !b.observations;
}

/** Lit le document.xml d'un Journalier : identité de l'élève et blocs non vides, dans l'ordre du document. */
export function lireJournalierXml(docXml: string): JournalierLu {
  const identite: Identite = { nom: '', prenom: '', dateNaissance: '', classe: '', titulaire: '', ecole: '' };
  const blocs: BlocLu[] = [];
  let courant: { bloc: BlocLu; vues: Set<Case> } | null = null;
  for (const ligne of lignesTableaux(nettoyerXml(docXml))) {
    const cellules = cellulesLigne(ligne);
    const id = blocs.length === 0 && courant === null ? lireIdentite(cellules) : null;
    if (id) { identite[id.champ] = identite[id.champ] || id.valeur; continue; }
    for (const c of cellules) {
      // Pour une séance non tenue, l'export de l'application écrit la phrase d'absence seule, sans libellé. On la cherche
      // avant les libellés : « Cours suspendu — … » commence comme la case « Cours ».
      const presence = courant ? presenceDuTexte(texteCellule(c)) : null;
      if (courant && presence) { courant.bloc.presenceEcrite = presence; continue; }
      const cas = caseDe(c);
      if (!cas) continue;
      // Une case déjà lue dans ce bloc, ou une nouvelle date : c'est le bloc suivant qui commence.
      if (!courant || courant.vues.has(cas) || (cas === 'date' && courant.vues.size > 0)) {
        if (courant) blocs.push(courant.bloc);
        courant = { bloc: blocVierge(blocs.length + 1), vues: new Set() };
      }
      courant.vues.add(cas);
      remplirCase(courant.bloc, cas, c);
    }
  }
  if (courant) blocs.push(courant.bloc);
  const utiles = blocs.filter((b) => !blocVide(b)).map((b, i) => ({ ...b, numero: i + 1 }));
  return { identite, blocs: utiles };
}
