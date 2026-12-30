import { useMemo } from 'react';
import { disposer, enMinutes, heuresLibresDe, infosJour, jourMois, natureJour, nomJour } from '../../domain/agenda/index.ts';
import type { Ecole, NoteJour, Occurrence, Periode } from '../../domain/agenda/index.ts';
import type { Eleve } from '../../domain/types.ts';
import { basDePeriode } from './caseActivite.ts';
import { CaseGrille, classeTeinte } from './CaseGrille.tsx';
import { geometrie, yDeMinutes } from './geometrie.ts';
import type { Geometrie } from './geometrie.ts';
import { useGestesGrille } from './gestesGrille.ts';
import type { Cible, Geste, GestesGrille, ModeGeste, SelectionCases } from './gestesGrille.ts';
import { NotesDuJour } from './NotesDuJour.tsx';

interface Props {
  jours: string[];
  periodes: readonly Periode[];
  occurrences: Occurrence[];
  eleves: Eleve[];
  couleurs: ReadonlyMap<string, number>;
  aujourdhui: string;
  selection: string | null;
  /** École d'une occurrence (heures réelles de la case). */
  ecoleDe: (o: Occurrence) => Ecole;
  /** Plusieurs écoles : chaque case indique l'heure réelle et l'école. */
  plusieurs: boolean;
  /** Clés des occurrences concernées par un avertissement (chevauchement, trajet trop court). */
  alertes: ReadonlySet<string>;
  onSelection: (o: Occurrence) => void;
  /** Création d'une activité : une période (clic) ou plusieurs (glisser sur les cases vides). */
  onCreer: (date: string, debut: number, fin: number) => void;
  onGeste: (o: Occurrence, mode: ModeGeste, cible: Cible) => void;
  /** Notes de journée qui couvrent une date (déjà filtrées par l'école affichée). */
  notesDe: (date: string) => NoteJour[];
  /** Ouvre une note de journée pour la modifier. */
  onNote: (note: NoteJour) => void;
  /** Mode collage (une activité copiée ou à déplacer) : un clic sur un créneau colle au lieu de créer. */
  collage: boolean;
  onColler: (date: string, periode: number) => void;
}

/** Espace (px) entre un fantôme et le bord de son créneau, comme pour une case. */
const MARGE = 2;
/** Espace (px) laissé sous une activité à heures libres qui dépasse la dernière période. */
const MARGE_BAS = 4;
/** Place (px) des repères dans l'axe : nom de la période, puis son heure dessous. */
const HAUT_NOM = 4;
const HAUT_HEURE = HAUT_NOM + 22;

/** Une activité à heures libres peut finir après la dernière période : la grille se prolonge pour la montrer en entier. */
function hauteurTotale(geo: Geometrie, periodes: readonly Periode[], occurrences: readonly Occurrence[]): number {
  let bas = geo.total;
  for (const o of occurrences) {
    const h = heuresLibresDe(o.activite);
    if (h) bas = Math.max(bas, Math.ceil(yDeMinutes(geo, periodes, enMinutes(h.fin))) + MARGE_BAS);
  }
  return bas;
}

function EnteteJour({ jour, aujourdhui, notes, onNote }: { jour: string; aujourdhui: boolean; notes: readonly NoteJour[]; onNote: Props['onNote'] }) {
  const infos = infosJour(jour);
  const nature = natureJour(infos);
  return (
    <div className={`${aujourdhui ? 'aujourdhui' : ''} ${nature ? `jour-${nature}` : ''}`.trim()}>
      {nomJour(jour).slice(0, 3)}.<strong>{Number(jour.slice(8))}</strong>
      <span className="sr-only"> {jourMois(jour)}</span>
      {infos.libelle ? <small className="marque-jour">{infos.libelle}</small> : null}
      <NotesDuJour notes={notes} onNote={onNote} />
    </div>
  );
}

/** Colonne de gauche : périodes, heures et pauses. */
function AxeHeures({ geo, periodes, hauteur }: { geo: Geometrie; periodes: readonly Periode[]; hauteur: number }) {
  return (
    <div className="axe" style={{ height: hauteur }} aria-hidden="true">
      {periodes.map((p, i) => (
        <div key={p.label}>
          <b style={{ position: 'absolute', top: geo.y[i]! + HAUT_NOM }}>{p.label}</b>
          <span style={{ top: geo.y[i]! + HAUT_HEURE, right: 6, transform: 'none', background: 'none' }}>{p.debut}</span>
        </div>
      ))}
      {geo.pauses.map((p) => <div key={p.y} className="pause-axe" style={{ top: p.y, height: p.h }}>{p.libelle}</div>)}
    </div>
  );
}

/** Position d'un fantôme qui couvre les périodes `debut` à `fin`. */
function styleFantome(geo: Geometrie, debut: number, fin: number) {
  const haut = geo.y[debut]!;
  return { left: MARGE, right: MARGE, top: haut + MARGE, height: basDePeriode(geo, fin) - haut - 2 * MARGE };
}

/** Cases vides en cours de sélection (glisser pour créer). */
function FantomeCreation({ creation, geo }: { creation: SelectionCases; geo: Geometrie }) {
  const debut = Math.min(creation.depart, creation.courant);
  const fin = Math.max(creation.depart, creation.courant);
  return <div className="fantome creation c-0" aria-hidden="true" style={styleFantome(geo, debut, fin)} />;
}

/** Place visée par l'activité qu'on déplace ou qu'on copie. */
function FantomeGeste({ geste, geo, nbPeriodes, couleurs }: { geste: Geste; geo: Geometrie; nbPeriodes: number; couleurs: Props['couleurs'] }) {
  const longueur = geste.o.fin - geste.o.debut;
  const debut = Math.max(0, Math.min(nbPeriodes - 1 - longueur, geste.cible.debut));
  return (
    <div className={`fantome ${geste.mode === 'dupliquer' ? 'copie' : ''} ${classeTeinte(geste.o, couleurs)}`}
      style={styleFantome(geo, debut, debut + longueur)} />
  );
}

interface PropsColonne extends Props {
  jour: string;
  geo: Geometrie;
  hauteur: number;
  /** Place de chaque activité quand plusieurs se partagent un créneau. */
  places: ReturnType<typeof disposer>;
  gestes: GestesGrille;
}

/**
 * Cases de création : geste à la souris et au doigt (glisser pour créer), hors de l'ordre de Tab et cachées aux lecteurs
 * d'écran (40 arrêts n'apportaient rien). Au clavier et au lecteur d'écran, « Nouvelle activité » (barre d'outils) crée
 * une activité à la date voulue.
 */
function CasesVides({ jour, periodes, geo, gestes, collage, onColler, onCreer }: PropsColonne) {
  const choisir = (i: number) => {
    if (gestes.clicIgnore.current) return;
    if (collage) onColler(jour, i);
    else onCreer(jour, i, i);
  };
  return periodes.map((p, i) => (
    <button key={p.label} type="button" className="cellule" data-date={jour} data-periode={i} tabIndex={-1} aria-hidden="true"
      style={{ top: geo.y[i]!, height: basDePeriode(geo, i) - geo.y[i]! }}
      onPointerDown={collage ? undefined : (e) => gestes.commencerCreation(e, jour, i)}
      onClick={() => choisir(i)} />
  ));
}

function ColonneJour(props: PropsColonne) {
  const { jour, periodes, occurrences, eleves, couleurs, selection, ecoleDe, plusieurs, alertes, onSelection, geo, hauteur, places, gestes } = props;
  const { geste, creation } = gestes;
  const nature = natureJour(infosJour(jour));
  const nomDe = (o: Occurrence): string => {
    const eleve = eleves.find((e) => e.id === o.activite.eleveId);
    return eleve ? `${eleve.prenom} ${eleve.nom}` : '';
  };
  const choisir = (o: Occurrence) => {
    if (!gestes.clicIgnore.current) onSelection(o);
  };
  return (
    <div className={`colonne ${nature ? `jour-${nature}` : ''}`.trim()} style={{ height: hauteur }} role="group" aria-label={`${nomJour(jour)} ${jourMois(jour)}`}>
      {geo.pauses.map((p) => <div key={p.y} className="pause" style={{ top: p.y, height: p.h }} />)}
      <CasesVides {...props} />
      {occurrences.filter((o) => o.date === jour).map((o) => (
        <CaseGrille key={o.cle} o={o} place={places.get(o.cle) ?? { colonne: 0, colonnes: 1 }} couleurs={couleurs}
          contexte={{ periodes, geo, ecole: plusieurs ? ecoleDe(o) : null, nom: nomDe(o), alerte: alertes.has(o.cle) }}
          selectionnee={selection === o.cle} geste={geste?.o.cle === o.cle ? geste : null}
          onCommencer={gestes.commencer} onChoisir={choisir} />
      ))}
      {creation?.date === jour ? <FantomeCreation creation={creation} geo={geo} /> : null}
      {geste && geste.mode !== 'etirer' && geste.cible.date === jour ? (
        <FantomeGeste geste={geste} geo={geo} nbPeriodes={periodes.length} couleurs={couleurs} />
      ) : null}
    </div>
  );
}

/** Grille des vues Semaine et Jour : une colonne par jour, une ligne par période. */
export function Grille(props: Props) {
  const { jours, periodes, occurrences, aujourdhui, notesDe, onNote, collage, onCreer, onGeste } = props;
  const geo = useMemo(() => geometrie(periodes), [periodes]);
  const places = useMemo(() => disposer(occurrences), [occurrences]);
  const hauteur = useMemo(() => hauteurTotale(geo, periodes, occurrences), [geo, periodes, occurrences]);
  const gestes = useGestesGrille({ onCreer, onGeste });
  const classes = ['grille', collage ? 'collage' : '', gestes.geste?.mode === 'dupliquer' ? 'copie-en-cours' : ''].filter(Boolean).join(' ');
  return (
    <div className={classes} style={{ '--nb-jours': jours.length } as Record<string, number>}>
      <div className="grille-entete">
        <div />
        {jours.map((j) => <EnteteJour key={j} jour={j} aujourdhui={j === aujourdhui} notes={notesDe(j)} onNote={onNote} />)}
      </div>
      <div className="grille-corps">
        <AxeHeures geo={geo} periodes={periodes} hauteur={hauteur} />
        {jours.map((j) => <ColonneJour key={j} {...props} jour={j} geo={geo} hauteur={hauteur} places={places} gestes={gestes} />)}
      </div>
    </div>
  );
}
