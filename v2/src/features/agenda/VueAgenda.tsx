import { deplacer, dupliquer, redimensionner } from '../../domain/agenda/index.ts';
import type { Changement, NoteJour, Occurrence } from '../../domain/agenda/index.ts';
import { Grille } from './Grille.tsx';
import type { Cible, ModeGeste } from './gestesGrille.ts';
import { Mois } from './Mois.tsx';
import type { Brouillon } from './Panneau.tsx';
import type { Plage } from './plage.ts';
import type { OccurrencesAgenda } from './useOccurrencesAgenda.ts';
import type { Collage } from './usePressePapiers.ts';

interface Props {
  focus: string;
  plage: Plage;
  donnees: OccurrencesAgenda;
  aujourdhui: string;
  etroit: boolean;
  /** Clé de la case sélectionnée, ou `null`. */
  selection: string | null;
  collage: Collage;
  /** Écrit un geste, avec « Annuler » dans le message. */
  appliquerAnnulable: (c: Changement, message: string) => void;
  onSelection: (o: Occurrence) => void;
  onCreer: (b: Brouillon) => void;
  /** Ouvre la vue Jour d'une date (depuis le mois). */
  onJour: (date: string) => void;
  onNote: (note: NoteJour) => void;
}

/** Geste terminé sur la grille : durée changée, activité copiée ou déplacée. */
function appliquerGeste(appliquer: Props['appliquerAnnulable'], o: Occurrence, mode: ModeGeste, c: Cible): void {
  if (o.seanceId) return;
  if (mode === 'etirer') appliquer(redimensionner(o, c.fin ?? o.fin), 'Durée modifiée');
  else if (mode === 'dupliquer') appliquer(dupliquer(o, c.date, c.debut), 'Activité dupliquée');
  else appliquer(deplacer(o, c.date, c.debut), 'Activité déplacée');
}

/** Le mois, ou la grille de la semaine ou du jour. */
export function VueAgenda({ focus, plage, donnees, aujourdhui, etroit, selection, collage, appliquerAnnulable, onSelection, onCreer, onJour, onNote }: Props) {
  const communs = {
    periodes: donnees.horaires, occurrences: donnees.visibles, eleves: donnees.eleves, couleurs: donnees.couleurs, alertes: donnees.alertes,
    notesDe: donnees.notesDe, aujourdhui, selection, collage: collage.pp !== null, onSelection, onNote
  };
  if (plage.vue === 'mois') {
    return (
      <Mois {...communs} jour={focus} etroit={etroit} onJour={onJour}
        onCreer={(date) => onCreer({ date, debut: 0, fin: 0 })}
        onColler={(date) => collage.collerSur({ date, debut: collage.pp?.o.debut ?? 0 })}
        onDeplacer={(o, date, copier) => appliquerGeste(appliquerAnnulable, o, copier ? 'dupliquer' : 'deplacer', { date, debut: o.debut })} />
    );
  }
  return (
    <Grille {...communs} jours={plage.jours} ecoleDe={donnees.ecoleDe} plusieurs={donnees.plusieurs}
      onCreer={(date, debut, fin) => onCreer({ date, debut, fin })}
      onColler={(date, debut) => collage.collerSur({ date, debut })}
      onGeste={(o, mode, cible) => appliquerGeste(appliquerAnnulable, o, mode, cible)} />
  );
}
