import { readFileSync } from 'node:fs';
import { ANNEES, IndexReferentiel, enVigueur, entreesDuManuel } from '../src/domain/referentiel/index.ts';
import type { EntreeReferentiel, ManuelBrut } from '../src/domain/referentiel/index.ts';
import { sansAccents } from '../src/domain/referentiel/texte.ts';
import { CORPUS } from './corpus-referentiel.ts';
import type { CasCorpus, JeuCorpus } from './corpus-referentiel.ts';

export type Lot = 'reglage' | 'controle';

export interface Mesure {
  /** Cas avec une réponse attendue ET une ligne du référentiel qui la contient. */
  repondables: number;
  /** Parmi eux, ceux dont une des 4 premières pistes correspond. */
  trouves: number;
  /** Cas sans ligne correspondante dans les données (matière pas encore extraite) : à ne pas compter comme échec du moteur. */
  hors_donnees: number;
  vagues: number;
  vagues_sans_piste: number;
  echecs: string[];
}

const NOMBRE_PISTES = 4;
const cache = new Map<string, EntreeReferentiel[]>();

/** Les lignes rédigées d'après un manuel (maths) : l'application les charge avec les lignes officielles ; `sansManuel` mesure le moteur sur le seul référentiel officiel. */
function chargerManuel(jeu: JeuCorpus): EntreeReferentiel[] {
  if (jeu !== 'mathematiques') return [];
  const manuel = JSON.parse(readFileSync(new URL('../src/data/referentiel/manuel-croc-math.json', import.meta.url), 'utf8')) as ManuelBrut;
  return entreesDuManuel(manuel);
}

export function chargerJeu(jeu: JeuCorpus, sansManuel = false): EntreeReferentiel[] {
  const cle = sansManuel ? `${jeu}|officiel` : jeu;
  let donnees = cache.get(cle);
  if (!donnees) {
    const officiel = JSON.parse(readFileSync(new URL(`../src/data/referentiel/${jeu}.json`, import.meta.url), 'utf8')) as EntreeReferentiel[];
    donnees = sansManuel ? officiel : [...officiel, ...chargerManuel(jeu)];
    cache.set(cle, donnees);
  }
  return donnees;
}

const texteDe = (x: EntreeReferentiel): string => sansAccents(`${x.a} ${x.i ?? ''} ${x.u ?? ''}`);

function lotDe(indice: number): Lot {
  return indice % 2 === 0 ? 'reglage' : 'controle';
}

/**
 * Un cas n'est « répondable » que si une ligne contient le sujet. Avec une rentrée, elle doit en plus être EN VIGUEUR et valoir pour l'année
 * de l'élève : sinon l'absence de piste est le bon comportement (le sujet n'est pas dans le cadre que l'élève suit cette année-là).
 */
function existe(cas: CasCorpus, donnees: readonly EntreeReferentiel[], rentree: number | undefined): boolean {
  const attendu = cas.attendu;
  if (!attendu) return false;
  const memeAnnee = (x: EntreeReferentiel): boolean => rentree === undefined || !cas.annee || !x.n || (ANNEES.indexOf(cas.annee) >= ANNEES.indexOf(x.n) && ANNEES.indexOf(cas.annee) <= ANNEES.indexOf(x.nf ?? x.n));
  return donnees.some((x) => (!x.l || !cas.langue || x.l === cas.langue) && enVigueur(x, rentree) && memeAnnee(x) && attendu.test(texteDe(x)));
}

export function mesurer(lot: Lot, rentree?: number, construire: (donnees: EntreeReferentiel[]) => IndexReferentiel = (d) => new IndexReferentiel(d), sansManuel = false): Mesure {
  const resultat: Mesure = { repondables: 0, trouves: 0, hors_donnees: 0, vagues: 0, vagues_sans_piste: 0, echecs: [] };
  const index = new Map<JeuCorpus, IndexReferentiel>();
  CORPUS.forEach((cas, i) => {
    if (lotDe(i) !== lot) return;
    const donnees = chargerJeu(cas.jeu, sansManuel);
    let idx = index.get(cas.jeu);
    if (!idx) {
      idx = construire(donnees);
      index.set(cas.jeu, idx);
    }
    const pistes = idx.suggerer({ objectif: cas.objectif, annee: cas.annee, forme: cas.forme, langue: cas.langue, rentree }, NOMBRE_PISTES);
    if (!cas.attendu) {
      resultat.vagues += 1;
      if (pistes.length === 0) resultat.vagues_sans_piste += 1;
      else resultat.echecs.push(`vague « ${cas.objectif} » : ${pistes.length} piste(s) proposée(s)`);
      return;
    }
    if (!existe(cas, donnees, rentree)) {
      resultat.hors_donnees += 1;
      return;
    }
    resultat.repondables += 1;
    const attendu = cas.attendu;
    if (pistes.some((p) => attendu.test(texteDe(p.entree)))) resultat.trouves += 1;
    else resultat.echecs.push(`${cas.jeu} ${cas.annee ?? ''} « ${cas.objectif} » : ${pistes.map((p) => (p.entree.i ?? p.entree.a).slice(0, 40)).join(' | ') || 'aucune piste'}`);
  });
  return resultat;
}
