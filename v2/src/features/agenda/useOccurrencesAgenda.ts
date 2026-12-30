import { useMemo, useState } from 'react';
import {
  avertissementsEcoles, couleursEleves, ecoleDeOccurrence, horairesReference, notesDuJour, occurrencesAgenda
} from '../../domain/agenda/index.ts';
import type { Avertissement, Ecole, NoteJour, Occurrence, Periode } from '../../domain/agenda/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';

/** Ce que l'agenda affiche pour une plage de dates, filtres compris. */
export interface OccurrencesAgenda {
  eleves: Eleve[];
  seances: Seance[];
  ecoles: readonly Ecole[];
  /** Plusieurs écoles : filtre par école, heure réelle et nom d'école sur les cases. */
  plusieurs: boolean;
  couleurs: ReadonlyMap<string, number>;
  /** Toutes les cases de la plage, sans filtre. */
  toutes: Occurrence[];
  /** Cases à montrer, après le filtre par école et par élève. */
  visibles: Occurrence[];
  /** Élèves proposés dans le filtre : ceux qui ont une activité dans l'école affichée. */
  elevesAffiches: Eleve[];
  /** Lignes de la grille. */
  horaires: readonly Periode[];
  avertissements: Avertissement[];
  /** Clés des cases concernées par un avertissement. */
  alertes: ReadonlySet<string>;
  ecoleDe: (o: Occurrence) => Ecole;
  notesDe: (date: string) => NoteJour[];
  ecoleFiltree: Ecole | undefined;
  filtrerEcole: (id: string) => void;
  /** Identifiant de l'élève choisi dans la légende, ou `null`. */
  filtre: string | null;
  filtrerEleve: (id: string | null) => void;
}

/** Lit le magasin et calcule les cases, les horaires et les avertissements entre deux dates. */
export function useOccurrencesAgenda(magasin: Magasin, du: string, au: string): OccurrencesAgenda {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const activites = useMagasin(magasin, (e) => e.activites);
  const seances = useMagasin(magasin, (e) => e.seances);
  const ecoles = useMagasin(magasin, (e) => e.ecoles);
  const trajet = useMagasin(magasin, (e) => e.trajet);
  const notesJour = useMagasin(magasin, (e) => e.notesJour);
  const [filtre, filtrerEleve] = useState<string | null>(null);
  const [filtreEcole, filtrerEcole] = useState('');

  const couleurs = useMemo(() => couleursEleves(eleves), [eleves]);
  const toutes = useMemo(() => occurrencesAgenda(activites, du, au, seances), [activites, du, au, seances]);
  const plusieurs = ecoles.length > 1;
  const ecoleFiltree = plusieurs ? ecoles.find((e) => e.id === filtreEcole) : undefined;
  const ecoleDe = useMemo(() => (o: Occurrence) => ecoleDeOccurrence(o, eleves, ecoles), [eleves, ecoles]);
  const deLEcole = ecoleFiltree ? toutes.filter((o) => ecoleDe(o).id === ecoleFiltree.id) : toutes;
  const visibles = filtre ? deLEcole.filter((o) => o.activite.eleveId === filtre) : deLEcole;
  // Les lignes de la grille : les périodes de l'école choisie, sinon celles de toutes les écoles (heures de l'école par défaut d'abord).
  const jusqua = Math.max(0, ...visibles.map((o) => o.fin));
  const horaires = useMemo(() => horairesReference(ecoleFiltree ? [ecoleFiltree] : ecoles, jusqua), [ecoleFiltree, ecoles, jusqua]);
  const avertissements = useMemo(() => avertissementsEcoles(toutes, eleves, ecoles, trajet), [toutes, eleves, ecoles, trajet]);
  const alertes = useMemo(() => new Set(avertissements.flatMap((a) => a.cles)), [avertissements]);
  const elevesAffiches = useMemo(() => {
    const ids = new Set(deLEcole.map((o) => o.activite.eleveId));
    return eleves.filter((e) => ids.has(e.id));
  }, [deLEcole, eleves]);
  const notesDe = (date: string) => notesDuJour(notesJour, date, ecoleFiltree?.id);

  return {
    eleves, seances, ecoles, plusieurs, couleurs, toutes, visibles, elevesAffiches, horaires, avertissements, alertes,
    ecoleDe, notesDe, ecoleFiltree, filtrerEcole, filtre, filtrerEleve
  };
}
