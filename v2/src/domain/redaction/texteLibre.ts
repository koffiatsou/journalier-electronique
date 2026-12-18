/*
 * Mise en forme du texte libre tapé par l'agent (remarque, précisions…) pour le Journalier.
 *
 * But (aménagements raisonnables universels) : un texte qui respire, lisible par tous.
 *  - les retours à la ligne tapés ou importés sont gardés : une ligne = un paragraphe ;
 *  - une ligne qui commence par « - », « • » ou « * » devient une puce ;
 *  - une ligne trop longue est coupée en paragraphes de deux ou trois phrases ;
 *  - typographie française : espace insécable avant « : ; ! ? », pas d'espace avant « , . »,
 *    signes doublés réduits, apostrophe ’, majuscule en début de phrase, point final.
 *
 * Règles volontairement prudentes : dans un texte sur un élève, une majuscule ou une coupure fautive
 * est pire qu'un oubli. Ce qui est enregistré ne change jamais : tout se fait à la rédaction.
 * Module pur : mêmes données = même texte.
 */
import { NBSP } from './langue.ts';

/** Marque d'une puce dans le texte rédigé (la même que les listes du moteur). */
export const PUCE = '• ';
/** Au-delà de cette longueur (environ trois lignes dans la case du Word), une ligne est découpée en paragraphes. */
export const LONGUEUR_LONGUE = 300;
/** Longueur visée d'un paragraphe découpé : on ne dépasse pas cette taille quand il y a déjà deux phrases. */
export const LONGUEUR_PARAGRAPHE = 240;
/** Nombre de phrases à partir duquel un paragraphe découpé est toujours fermé. */
export const PHRASES_MAX = 3;
/** Nombre de phrases avant de pouvoir fermer un paragraphe découpé. */
export const PHRASES_MIN = 2;

/** Mots abrégés suivis d'un point qui ne terminent pas une phrase (« p. 42 », « cf. », « etc. »). */
const ABREVIATIONS = new Set(['p', 'pp', 'cf', 'etc', 'ex', 'env', 'resp', 'mme', 'mmes', 'mlle', 'm', 'mm', 'dr', 'vol', 'chap', 'fig', 'éd', 'ed', 'n°', 'no', 'vs', 'cad', 'c.-à-d', 'càd', 'min', 'h']);

/** Début de ligne qui marque une puce tapée par l'agent. */
const MARQUE_PUCE = /^[-–—•*·]\s+/;

/** Intitulés des rubriques du Journalier : en début de ligne d'un texte (souvent importé), ils s'écrivent en gras. */
const INTITULES = [
  'Climat de classe', 'Fonctionnement observé', 'Compétence travaillée', 'Compétences travaillées', 'Précision', 'Précisions',
  'Précision sur les aides', 'Adaptations mises en place', 'Médiations mises en place', 'Aides mises en place',
  'Autres aides mises en place', 'Suite', 'Remarque', 'Remarques', 'Évolution', 'Mes observations', 'Observations', 'Besoins'
];
const cle = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const CLES_INTITULES = new Set(INTITULES.map(cle));
/** Les deux intitulés d'évolution du moteur (« Évolution depuis la séance du 02/10 ») : une phrase qui commence pareil n'en est pas un. */
const EVOLUTION = /^evolution depuis (les seances precedentes|la seance du \d{2}\/\d{2})$/;
const estIntitule = (s: string): boolean => CLES_INTITULES.has(cle(s)) || EVOLUTION.test(cle(s));

/** Un morceau de texte rédigé : paragraphe ou puce, avec son intitulé en gras éventuel (sans les deux-points). */
export interface Paragraphe { puce: boolean; intitule: string; texte: string }

/* ───────── typographie d'une ligne ───────── */

/** Dernier mot avant un point, en minuscules, sans signe ouvrant devant (« (p. 42) » donne « p »). */
function motAvant(ligne: string, indexPoint: number): string {
  const m = /(\S+)$/.exec(ligne.slice(0, indexPoint));
  return (m?.[1] ?? '').replace(/^[([«"'’‘]+/, '').toLowerCase();
}

/** Vrai si le signe à `i` termine une phrase : pas une abréviation, pas une initiale (« J. »). */
function finDePhrase(ligne: string, i: number): boolean {
  if (ligne[i] !== '.') return true;
  const mot = motAvant(ligne, i);
  return !ABREVIATIONS.has(mot) && !/^\p{L}$/u.test(mot);
}

/** Espaces et signes : ce qui ne change ni les mots ni la casse. */
export function typographie(ligne: string): string {
  return ligne
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(\p{L})['‘`](?=\p{L})/gu, '$1’')
    .replace(/\.{3,}/g, '…')
    .replace(/(?<!\.)\.\.(?!\.)/g, '.')
    .replace(/!{2,}/g, '!')
    .replace(/\?{2,}/g, '?')
    .replace(/,{2,}/g, ',')
    .replace(/ +([,.])(?!\d)/g, '$1')
    .replace(/,(?=\p{L})/gu, ', ')
    // Deux-points et compagnie : seulement suivis d'une espace ou en fin de ligne (« 10:30 », « http:// » restent tels quels).
    .replace(/ *([:;!?]+)(?= |$)/g, (tout, signes: string, index: number) => (index === 0 ? tout : `${NBSP}${signes}`));
}

/** Majuscule au début de la ligne et après chaque fin de phrase (« . », « ! », « ? » puis une espace). */
export function majuscules(ligne: string): string {
  const debut = ligne.replace(/^(\P{L}*)(\p{Ll})/u, (_t, avant: string, lettre: string) => avant + lettre.toLocaleUpperCase('fr'));
  return debut.replace(/([.!?]) (\p{Ll})/gu, (tout, signe: string, lettre: string, index: number) =>
    (finDePhrase(debut, index) ? `${signe} ${lettre.toLocaleUpperCase('fr')}` : tout));
}

/** Point final quand la ligne ne finit ni par un signe de fin, ni par « : » ou « ; » (une liste peut suivre). */
export const pointFinal = (ligne: string): string => (!ligne || /[.!?…:;]$/.test(ligne) ? ligne : `${ligne}.`);

/* ───────── découpage des longs paragraphes ───────── */

/** Coupe une ligne en phrases (fin de phrase suivie d'une espace puis d'une majuscule ou d'un chiffre). */
export function phrases(ligne: string): string[] {
  const out: string[] = [];
  let debut = 0;
  for (const m of ligne.matchAll(/[.!?…] (?=[\p{Lu}\d«(])/gu)) {
    const i = m.index;
    if (!finDePhrase(ligne, i)) continue;
    out.push(ligne.slice(debut, i + 1));
    debut = i + 2;
  }
  out.push(ligne.slice(debut));
  return out.filter(Boolean);
}

/** Un long paragraphe → paragraphes de deux ou trois phrases ; un paragraphe court ne bouge pas. */
export function decouper(ligne: string): string[] {
  if (ligne.length <= LONGUEUR_LONGUE) return [ligne];
  const groupes: string[][] = [];
  let courant: string[] = [];
  for (const p of phrases(ligne)) {
    const longueur = [...courant, p].join(' ').length;
    const fermer = courant.length >= PHRASES_MAX || (courant.length >= PHRASES_MIN && longueur > LONGUEUR_PARAGRAPHE);
    if (fermer) { groupes.push(courant); courant = []; }
    courant.push(p);
  }
  if (courant.length) groupes.push(courant);
  equilibrerFin(groupes);
  return groupes.map((g) => g.join(' '));
}

/** Une phrase seule en fin de texte reprend la dernière phrase du paragraphe d'avant quand il en a trois. */
function equilibrerFin(groupes: string[][]): void {
  const dernier = groupes.at(-1);
  const avant = groupes.at(-2);
  if (dernier?.length === 1 && avant && avant.length > PHRASES_MIN) dernier.unshift(avant.pop() ?? '');
}

/* ───────── texte complet ───────── */

/**
 * Texte libre saisi → texte rédigé, une ligne par paragraphe (`\n`), les puces commençant par « • ».
 * Les lignes vides disparaissent. Chaque ligne trop longue est découpée à part, même quand l'agent a tapé d'autres retours
 * (un intitulé court suivi d'un long paragraphe, cas typique d'un Word importé). Une puce n'est jamais découpée.
 */
export function mettreEnForme(saisie: string): string {
  const lignes = saisie.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out: string[] = [];
  for (const brute of lignes) {
    const puce = MARQUE_PUCE.test(brute);
    const ligne = majuscules(typographie(brute.replace(MARQUE_PUCE, '')));
    if (!ligne) continue;
    if (puce) out.push(`${PUCE}${ligne}`);
    else out.push(...decouper(pointFinal(ligne)));
  }
  return out.join('\n');
}

/* ───────── lecture pour l'affichage ───────── */

/** Sépare un intitulé connu en début de ligne (« Climat de classe : calme ») ou une ligne qui n'est qu'un intitulé. */
function intituleDe(ligne: string): { intitule: string; texte: string } {
  const deuxPoints = /^([^:]{1,60}?)\s*:(?:\s+|$)(.*)$/.exec(ligne);
  if (deuxPoints && estIntitule(deuxPoints[1] ?? '')) return { intitule: (deuxPoints[1] ?? '').trim(), texte: deuxPoints[2] ?? '' };
  if (estIntitule(ligne.replace(/[.]$/, ''))) return { intitule: ligne.replace(/[.]$/, ''), texte: '' };
  return { intitule: '', texte: ligne };
}

/** Un paragraphe en texte brut (copie) : « • Intitulé : texte ». */
export function paragrapheEnTexte(p: Paragraphe): string {
  const intitule = p.intitule ? `${p.intitule}${NBSP}:${p.texte ? ' ' : ''}` : '';
  return `${p.puce ? PUCE : ''}${intitule}${p.texte}`;
}

/** Texte rédigé → paragraphes à afficher (Word, aperçu, copie). */
export function paragraphes(texte: string): Paragraphe[] {
  return texte.split('\n').filter((l) => l.trim() !== '').map((l) => {
    const puce = l.startsWith(PUCE);
    const { intitule, texte: reste } = intituleDe(puce ? l.slice(PUCE.length) : l);
    return { puce, intitule, texte: reste };
  });
}
