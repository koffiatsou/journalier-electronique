import { ajouterJours, ajouterMois, indexJour, jourMois, lundiDe, nomJour, semaine, semainesDuMois, titreMois, titreSemaine } from '../../domain/agenda/index.ts';

export type Vue = 'semaine' | 'jour' | 'mois';

/** Les dates que montre l'agenda, d'après le jour visé et la vue choisie. */
export interface Plage {
  /** Vue réellement affichée (sur téléphone, « semaine » devient « jour »). */
  vue: Vue;
  /** Jour visé, ramené au lundi suivant s'il tombe un week-end. */
  jourCourant: string;
  /** Colonnes de la grille (vues Semaine et Jour). */
  jours: string[];
  /** Première et dernière dates affichées. */
  du: string;
  au: string;
}

const VENDREDI = 4;
const JOURS_PAR_SEMAINE = 7;

/** Un jour de classe : la date elle-même, ou le lundi suivant si c'est le week-end. */
export function jourDeClasse(date: string): string {
  return indexJour(date) > VENDREDI ? lundiDe(ajouterJours(date, JOURS_PAR_SEMAINE)) : date;
}

/** Calcule les dates affichées. Sur téléphone, la semaine est trop large : on affiche le jour. */
export function plageAffichee(focus: string, choix: Vue, etroit: boolean): Plage {
  const vue = etroit && choix === 'semaine' ? 'jour' : choix;
  const jourCourant = jourDeClasse(focus);
  const jours = vue === 'semaine' ? semaine(focus) : [jourCourant];
  if (vue === 'mois') {
    const semaines = semainesDuMois(focus);
    return { vue, jourCourant, jours, du: semaines[0]![0]!, au: semaines.at(-1)![VENDREDI]! };
  }
  return { vue, jourCourant, jours, du: jours[0]!, au: jours[jours.length - 1]! };
}

/** Titre de la période affichée : mois, jour ou semaine. */
export function titrePlage(focus: string, { vue, jourCourant }: Plage): string {
  if (vue === 'mois') return titreMois(focus);
  if (vue === 'jour') return `${nomJour(jourCourant)} ${jourMois(jourCourant)}`;
  return titreSemaine(focus);
}

/** Jour visé après `n` pas en avant (ou en arrière) dans la vue affichée. */
export function deplacerFocus(focus: string, vue: Vue, n: number): string {
  if (vue === 'mois') return ajouterMois(focus, n);
  return ajouterJours(focus, vue === 'jour' ? n : n * JOURS_PAR_SEMAINE);
}
