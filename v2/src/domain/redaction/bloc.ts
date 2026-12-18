/*
 * Moteur de rédaction déterministe : séance → bloc du Journalier papier.
 *
 * Principes :
 *  - aucune IA, aucun hasard : mêmes données = même texte ;
 *  - chaque phrase vient d'une donnée saisie (rien n'est inventé) ;
 *  - voix neutre : « l'élève » n'apparaît jamais comme pronom, pas de genre ;
 *  - aucun comptage (« six points… ») : les points sont nommés, avec leur niveau ;
 *  - module pur : ne lit ni le DOM, ni le stockage, ni le réseau.
 */
import { dateAvecPeriodes } from '../periodes.ts';
import { NIVEAUX_VIGILANCE, NIVEAU_MIN, libelleNiveau } from '../types.ts';
import { SEPARATEUR_APPRECIATION, teinteDEffet, teinteDeNiveau, teinteDeVigilance } from './appreciation.ts';
import type { Appreciation } from './appreciation.ts';
import type { Seance } from '../types.ts';
import { versFaits } from './faits.ts';
import {
  NBSP, dateCourte, dateFR, enumeration, finPhrase, majusculePremiere as Maj, minusculePremiere as min
} from './langue.ts';
import { PUCE, mettreEnForme, paragrapheEnTexte, paragraphes, typographie } from './texteLibre.ts';
import type { Bloc, Faits, LigneOrtho, TonLigne } from './types.ts';

const EFFETS = ['Aucun effet', 'Effet partiel', 'Effet positif'] as const;
export const TEXTE_ABSENCE = {
  absent_eleve: 'Élève absent — séance non tenue.',
  absent_prof: 'Professeur absent — cours annulé.',
  absent_eleve_coteach: 'Élève absent — co-intervention.',
  absent_agent: 'Agent du pôle absent — séance non assurée.',
  cours_suspendu: 'Cours suspendu — séance non tenue.'
} as const;

/**
 * Ligne d'une séance non tenue (ou de co-intervention). Le motif d'un cours suspendu ou de l'absence de l'élève s'écrit
 * entre parenthèses (« Cours suspendu (conseil de classe) », « Élève absent (maladie) »), sauf `sansMotif` (export dé-identifié).
 * Le motif de l'absence de l'agent et ce que l'agent a fait du créneau ne sont jamais dans les faits : ils ne peuvent pas sortir.
 */
function texteAbsence(faits: Faits, sansMotif: boolean): string {
  const texte = TEXTE_ABSENCE[faits.presence as Exclude<Faits['presence'], 'present'>];
  if (!faits.motifPresence || sansMotif) return texte;
  if (faits.presence === 'cours_suspendu') return texte.replace('Cours suspendu', `Cours suspendu (${faits.motifPresence})`);
  if (faits.presence === 'absent_eleve' || faits.presence === 'absent_eleve_coteach') return texte.replace('Élève absent', `Élève absent (${faits.motifPresence})`);
  return texte;
}

type AvecNiveau = { texte: string; niveau: number | null };

/** Regroupe par niveau décroissant (le plus fort d'abord), puis ceux sans niveau. */
export function grouperParNiveau<T extends AvecNiveau>(items: readonly T[]): { niveau: number | null; items: T[] }[] {
  const groupes: { niveau: number | null; items: T[] }[] = [];
  for (let n = 2; n >= NIVEAU_MIN; n--) {
    const liste = items.filter((i) => i.niveau === n);
    if (liste.length) groupes.push({ niveau: n, items: liste });
  }
  const sans = items.filter((i) => i.niveau === null);
  if (sans.length) groupes.push({ niveau: null, items: sans });
  return groupes;
}

/* ---------- constats : évolution depuis une séance précédente ---------- */
interface Evolution { texte: string; de: number; dateDe: string; vers: number; vigilance: boolean }

function evolution(faits: Faits, precedentes: readonly Faits[]): Evolution[] {
  const avant = precedentes
    .filter((p) => p.eleveId === faits.eleveId && p.matiere === faits.matiere && p.date && p.date < faits.date && p.presence === 'present')
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const res: Evolution[] = [];
  for (const o of faits.observations) {
    if (o.niveau === null) continue;
    for (const p of avant) {
      const trouve = p.observations.find((x) => x.texte === o.texte && x.niveau !== null);
      if (trouve && trouve.niveau !== null) {
        if (trouve.niveau !== o.niveau) res.push({ texte: o.texte, de: trouve.niveau, dateDe: p.date, vers: o.niveau, vigilance: o.vigilance });
        break;
      }
    }
  }
  return res;
}

/* ---------- réalisation en français ---------- */
/** Lignes « • éléments | appréciation » et, dans le même ordre, l'appréciation de chacune (teinte pour l'écran). */
interface LignesApprecies { lignes: string[]; appreciations: Appreciation[] }

/**
 * Éléments évalués d'abord, puis leur appréciation après un trait : « • Se concentre ; participe | tout à fait ».
 * Le trait dit que l'appréciation vaut pour tous les éléments de la ligne, qui sont regroupés par appréciation.
 */
function puces(groupes: ReturnType<typeof grouperParNiveau>, appreciation: (n: number | null) => Appreciation): LignesApprecies {
  const appreciations = groupes.map((g) => appreciation(g.niveau));
  const lignes = groupes.map((g, i) => `• ${Maj(enumeration(g.items.map((x) => min(x.texte))))}${SEPARATEUR_APPRECIATION}${appreciations[i]!.libelle}`);
  return { lignes, appreciations };
}

const appreciationDeNiveau = (n: number | null): Appreciation =>
  n === null ? { libelle: 'observé', teinte: 'neutre' } : { libelle: min(libelleNiveau(n)) || 'observé', teinte: teinteDeNiveau(n) };
const appreciationDeVigilance = (n: number | null): Appreciation =>
  n === null
    ? { libelle: 'point de vigilance', teinte: 'neutre' }
    : { libelle: `point de vigilance, ${min(NIVEAUX_VIGILANCE[n] ?? '')}`, teinte: teinteDeVigilance(n) };
const appreciationDEffet = (n: number | null): Appreciation =>
  n === null || !EFFETS[n] ? { libelle: 'effet non précisé', teinte: 'neutre' } : { libelle: min(EFFETS[n]), teinte: teinteDEffet(n) };

/** Acquis d'abord (par niveau), puis les points de vigilance (par fréquence) : jamais mélangés. */
function ligneFonctionnement(f: Faits): LignesApprecies | null {
  if (!f.observations.length) return null;
  const acquis = puces(grouperParNiveau(f.observations.filter((o) => !o.vigilance)), appreciationDeNiveau);
  const vigilances = puces(grouperParNiveau(f.observations.filter((o) => o.vigilance)), appreciationDeVigilance);
  return { lignes: [...acquis.lignes, ...vigilances.lignes], appreciations: [...acquis.appreciations, ...vigilances.appreciations] };
}

function ligneCompetence(f: Faits): string | null {
  if (!f.competences.length) return null;
  const parts = f.competences.map((c) =>
    c.niveau === null ? min(c.texte) : `${min(c.texte)} (${min(libelleNiveau(c.niveau))})`);
  return `${Maj(enumeration(parts))}.`;
}

/** Aides d'une même nature, regroupées par effet : « • Support visuel ; guidage verbal | effet positif ». */
function lignesAidesDe(aides: Faits['aides']): LignesApprecies {
  const items = aides.map((a) => ({ texte: a.texte, niveau: a.effet as number | null }));
  return puces(grouperParNiveau(items), appreciationDEffet);
}

/** Adaptations et médiations sont présentées séparément ; les aides sans nature connue restent à part. */
function blocsAides(f: Faits): LigneOrtho[] {
  const parNature = (n: Faits['aides'][number]['nature']) => f.aides.filter((a) => a.nature === n);
  const adaptations = parNature('adaptation');
  const mediations = parNature('mediation');
  const autres = parNature(null);
  const seulType = [adaptations, mediations, autres].filter((x) => x.length).length === 1;
  const bloc = (label: string, liste: Faits['aides']): LigneOrtho[] => (liste.length ? [{ label, ...lignesAidesDe(liste) }] : []);
  return [
    ...bloc('Adaptations mises en place', adaptations),
    ...bloc('Médiations mises en place', mediations),
    ...bloc(seulType && !adaptations.length && !mediations.length ? 'Aides mises en place' : 'Autres aides mises en place', autres)
  ];
}

/** Phrases de la suite ; la précision libre garde ses retours à la ligne (sa première ligne suit les phrases). */
function ligneSuite(f: Faits, s: Seance): string | null {
  const morceaux: string[] = [];
  if (f.actions.length) morceaux.push(`${Maj(enumeration(f.actions.map(min)))}.`);
  if (f.modalite) morceaux.push(`Format de la prochaine séance${NBSP}: ${min(f.modalite)}.`);
  if (f.objectifSuite) morceaux.push(mettreEnForme(f.objectifSuite));
  if (f.collaborations.length) morceaux.push(`À prévoir${NBSP}: ${enumeration(f.collaborations.map(min))}.`);
  if (f.precisionSuite) morceaux.push(mettreEnForme(s.suite.precision));
  return morceaux.length ? enchainer(morceaux) : null;
}

/** Met des morceaux à la suite ; un morceau qui commence par une puce passe à la ligne. */
const enchainer = (morceaux: readonly string[]): string =>
  morceaux.reduce((texte, m) => (texte ? `${texte}${m.startsWith(PUCE) ? '\n' : ' '}${m}` : m), '');

interface LignesEvolution { label: string; lignes: string[]; tons: TonLigne[] }

/**
 * Évolution regroupée par changement de niveau, progressions d'abord :
 * « • Progression, Un peu → Assez : a ; b. » puis « • À consolider, … ».
 * La date de la séance comparée est dans l'intitulé quand elle est unique,
 * sinon elle suit chaque point (« depuis le 02/10 »).
 */
function lignesEvolution(evo: readonly Evolution[]): LignesEvolution | null {
  if (!evo.length) return null;
  const dates = [...new Set(evo.map((x) => x.dateDe))];
  const uneDate = dates.length === 1;
  const cle = (x: Evolution): string => `${x.vigilance ? 'v' : 'a'}${x.de}>${x.vers}`;
  const clefs = [...new Set(evo.map(cle))];
  const groupes = clefs.map((c) => {
    const items = evo.filter((x) => cle(x) === c);
    return { de: items[0]!.de, vers: items[0]!.vers, vigilance: items[0]!.vigilance, items };
  });
  // Pour un point de vigilance, c'est l'inverse : moins fréquent = progression.
  const progres = (g: { de: number; vers: number; vigilance: boolean }): boolean => (g.vigilance ? g.vers < g.de : g.vers > g.de);
  const echelle = (g: { vigilance: boolean }, n: number): string => g.vigilance ? NIVEAUX_VIGILANCE[n] ?? '' : libelleNiveau(n);
  groupes.sort((a, b) => Number(progres(b)) - Number(progres(a)) || b.vers - a.vers || a.de - b.de);
  const lignes: string[] = [];
  const tons: TonLigne[] = [];
  for (const g of groupes) {
    const points = g.items.map((x) => `${min(x.texte)}${uneDate ? '' : ` (depuis le ${dateCourte(x.dateDe)})`}`);
    const titre = progres(g) ? 'Progression' : g.vigilance ? 'À surveiller' : 'À consolider';
    lignes.push(`• ${titre}, ${echelle(g, g.de)} → ${echelle(g, g.vers)}${NBSP}: ${enumeration(points)}.`);
    tons.push(progres(g) ? 'progres' : 'consolider');
  }
  const label = uneDate ? `Évolution depuis la séance du ${dateCourte(dates[0] ?? '')}` : 'Évolution depuis les séances précédentes';
  return { label, lignes, tons };
}

/* ---------- bloc complet ---------- */
export interface ContexteBloc {
  titulaire?: string;
  /** Séances antérieures du même élève, pour l'évolution. */
  precedentes?: readonly Seance[];
  /** Export dé-identifié : les motifs de présence (cours suspendu…) ne sont pas écrits. */
  sansMotif?: boolean;
}

/**
 * Case « Cours » : la matière, suivie entre parenthèses du cours qu'elle remplace et de « professeur absent »
 * quand l'élève a été vu en individuel à sa place.
 */
function coursAffiche(faits: Faits): string {
  const profAbsent = faits.profAbsent && faits.presence === 'present';
  if (!faits.matiere) return profAbsent ? 'Professeur absent' : '';
  const precisions = [
    faits.coursRemplace && faits.coursRemplace !== faits.matiere ? `remplace ${faits.coursRemplace}` : '',
    profAbsent ? 'professeur absent' : ''
  ].filter(Boolean);
  return precisions.length ? `${faits.matiere} (${precisions.join(', ')})` : faits.matiere;
}

/** « Serein et propice aux apprentissages. » puis la précision de l'agent ; null quand rien n'est renseigné. */
function ligneClimat(f: Faits): string | null {
  const morceaux = [f.climat ? finPhrase(f.climat) : '', f.precisionClimat ? mettreEnForme(f.precisionClimat) : ''].filter(Boolean);
  return morceaux.length ? enchainer(morceaux) : null;
}

export function construireBloc(seance: Seance, contexte: ContexteBloc = {}): Bloc {
  const faits = versFaits(seance, contexte.titulaire);
  const estAbsence = faits.presence !== 'present' && faits.presence !== 'absent_eleve_coteach';
  const bloc: Bloc = {
    type: estAbsence ? 'absence' : 'seance',
    presence: faits.presence,
    matiere: faits.matiere,
    entete: { date: dateAvecPeriodes(dateFR(faits.date), seance), cours: coursAffiche(faits), titulaire: faits.titulaire },
    peda: null,
    ortho: []
  };

  if (faits.presence !== 'present' && faits.presence !== 'absent_eleve_coteach') {
    bloc.ortho.push({ label: null, texte: texteAbsence(faits, contexte.sansMotif === true) });
    return bloc;
  }

  bloc.peda = {
    // Cases courtes de la partie pédagogique : espaces et signes seulement, sans toucher à la casse.
    objectifLecon: typographie(faits.objectifLecon),
    contenuClasse: typographie(faits.contenuClasse),
    monObjectif: typographie(faits.monObjectif),
    monIntervention: enumeration(faits.interventions),
    interventions: faits.interventions
  };

  if (faits.presence === 'absent_eleve_coteach') {
    bloc.ortho = [{ label: null, texte: texteAbsence(faits, contexte.sansMotif === true) }];
    return bloc;
  }

  bloc.ortho = partieOrtho(faits, seance, contexte.precedentes ?? []);
  return bloc;
}

/**
 * Rubriques de la partie orthopédagogique. Les textes libres (remarque, précisions) passent par `mettreEnForme` :
 * ils gardent leurs retours à la ligne et leurs puces, lus dans la séance elle-même (les faits les aplatissent).
 */
function partieOrtho(faits: Faits, seance: Seance, precedentes: readonly Seance[]): LigneOrtho[] {
  const l: LigneOrtho[] = [];
  const climat = ligneClimat(faits);
  if (climat) l.push({ label: 'Climat de classe', texte: climat });
  const fonct = ligneFonctionnement(faits);
  if (fonct) l.push({ label: 'Fonctionnement observé', ...fonct });
  // La remarque est une rubrique à part : un texte de plusieurs lignes (souvent importé) ne tient pas dans une puce.
  if (faits.remarque) l.push({ label: 'Remarque', texte: mettreEnForme(seance.remarque) });
  const comp = ligneCompetence(faits);
  if (comp) l.push({ label: 'Compétence travaillée', texte: comp });
  if (faits.precisionCompetence) l.push({ label: comp ? 'Précision' : 'Compétence travaillée', texte: mettreEnForme(seance.precisionCompetence) });
  for (const b of blocsAides(faits)) l.push(b);
  if (faits.precisionAide) l.push({ label: 'Précision sur les aides', texte: mettreEnForme(seance.precisionAide) });
  const suite = ligneSuite(faits, seance);
  if (suite) l.push({ label: 'Suite', texte: suite });
  const evo = lignesEvolution(evolution(faits, precedentes.map((p) => versFaits(p))));
  if (evo) l.push(evo);
  if (!l.length) l.push({ label: null, texte: 'Séance sans observation particulière.' });
  return l;
}

/** Champ « Libellé : valeur », avec un tiret quand la valeur est vide (jamais d'espace pendant). */
const champ = (libelle: string, valeur: string): string => `${libelle}${NBSP}: ${valeur || '—'}`;

/** Texte brut d'un bloc (aperçu à l'écran, tests, repli sans Word). */
export function blocEnTexte(bloc: Bloc): string {
  const { date, cours, titulaire } = bloc.entete;
  const out = [`${champ('Date', date)} | ${champ('Cours', cours)} | ${champ('Titulaire', titulaire)}`];
  if (bloc.peda) {
    out.push('PARTIE PÉDAGOGIQUE');
    out.push(champ('Objectif de la leçon', bloc.peda.objectifLecon));
    if (bloc.peda.contenuClasse) out.push(champ('Contenu vu en classe', bloc.peda.contenuClasse));
    out.push(champ('Mon objectif', bloc.peda.monObjectif));
    out.push(champ('Mon intervention', bloc.peda.monIntervention));
    out.push('PARTIE ORTHOPÉDAGOGIQUE');
  }
  for (const b of bloc.ortho) {
    if (b.lignes) {
      out.push(b.label ?? '');
      b.lignes.forEach((x) => out.push(`  ${x}`));
    } else out.push(...rubriqueEnTexte(b.label, b.texte ?? ''));
  }
  return out.join('\n');
}

/** Rubrique de texte : « Libellé : texte » quand elle tient en un paragraphe, sinon le libellé puis ses paragraphes en retrait. */
function rubriqueEnTexte(label: string | null, texte: string): string[] {
  const morceaux = paragraphes(texte);
  if (!label) return morceaux.map(paragrapheEnTexte);
  const premier = morceaux[0];
  const simple = morceaux.length <= 1 && !premier?.puce && !premier?.intitule;
  return simple ? [champ(label, texte)] : [label, ...morceaux.map((p) => `  ${paragrapheEnTexte(p)}`)];
}
