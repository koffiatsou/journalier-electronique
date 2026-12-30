import { libelleCours, teinteDe } from '../../domain/agenda/index.ts';
import type { Occurrence } from '../../domain/agenda/index.ts';
import { decrireCase } from './caseActivite.ts';
import type { CaseActivite, ContexteCase } from './caseActivite.ts';
import type { AppuiPointeur, Geste, ModeGeste } from './gestesGrille.ts';
import { PastillesCours } from './PastillesCours.tsx';

/** Place d'une activité quand plusieurs se partagent le même créneau. */
export interface Place { colonne: number; colonnes: number }

/** Hauteur minimale d'une case (px) : une activité très courte reste lisible et touchable. */
const HAUTEUR_MIN = 28;
/** Espace (px) entre une case et le bord de son créneau. */
const MARGE = 2;

/** Classe de couleur d'une activité : celle de l'élève, ou celle de son type. */
export function classeTeinte(o: Occurrence, couleurs: ReadonlyMap<string, number>): string {
  const t = teinteDe(o.activite, couleurs);
  return t.kind === 'couleur' ? `c-${t.index}` : `t-${t.type}`;
}

function styleCase({ yDebut, yFin }: CaseActivite, { colonne, colonnes }: Place): Record<string, string | number> {
  return {
    top: yDebut + MARGE,
    height: Math.max(HAUTEUR_MIN, yFin - yDebut - 2 * MARGE),
    left: `calc(${(colonne * 100) / colonnes}% + ${MARGE}px)`,
    width: `calc(${100 / colonnes}% - ${2 * MARGE}px)`
  };
}

function classesCase(o: Occurrence, teinte: string, alerte: boolean, glisse: boolean): string {
  return [
    'evt',
    teinte,
    alerte ? 'alerte' : '',
    o.statut === 'annule' ? 'annule' : '',
    o.statut === 'realise' ? 'realise' : '',
    o.absence ? 'absence' : '',
    o.activite.matierePrevue ? 'remplacement' : '',
    glisse ? 'glisse' : ''
  ].filter(Boolean).join(' ');
}

interface Props {
  o: Occurrence;
  contexte: Omit<ContexteCase, 'fin'>;
  place: Place;
  couleurs: ReadonlyMap<string, number>;
  selectionnee: boolean;
  /** Geste en cours sur cette activité, ou `null`. */
  geste: Geste | null;
  onCommencer: (e: AppuiPointeur, o: Occurrence, mode: ModeGeste) => void;
  onChoisir: (o: Occurrence) => void;
}

/** Une activité dans la grille : bouton qui ouvre son panneau, se glisse, et s'étire par sa poignée. */
export function CaseGrille({ o, contexte, place, couleurs, selectionnee, geste, onCommencer, onChoisir }: Props) {
  const fin = geste?.mode === 'etirer' ? geste.cible.fin ?? o.fin : o.fin;
  const c = decrireCase(o, { ...contexte, fin });
  const ecoleACote = c.ecoleACote ? c.repereEcole : '';
  const glisse = geste !== null && geste.mode !== 'etirer';
  return (
    <button type="button" aria-pressed={selectionnee}
      className={classesCase(o, classeTeinte(o, couleurs), contexte.alerte, glisse)}
      style={styleCase(c, place)}
      {...(c.remplace ? { title: [libelleCours(o.activite), ecoleACote].filter(Boolean).join(', ') } : {})}
      aria-label={c.nomAccessible}
      onPointerDown={(e) => onCommencer(e, o, 'deplacer')}
      onClick={() => onChoisir(o)}>
      <strong>{c.titre}</strong>
      {c.remplace ? (
        <PastillesCours donne={c.remplace.donne} prevu={c.remplace.prevu}
          apres={[o.absence ? 'absence' : '', ecoleACote, o.activite.lieu].filter(Boolean).join(' · ')} />
      ) : (
        <small>{c.detail}</small>
      )}
      {c.repereEcole && !c.ecoleACote ? <small className="evt-ecole">{c.repereEcole}</small> : null}
      {o.seanceId || c.libre ? null : <span className="evt-poignee" onPointerDown={(e) => onCommencer(e, o, 'etirer')} aria-hidden="true" />}
    </button>
  );
}
