import { calendrierConnu, ecoleParDefaut, nomJour, semaine } from '../../domain/agenda/index.ts';
import type { Avertissement } from '../../domain/agenda/index.ts';
import type { Eleve } from '../../domain/types.ts';
import type { Plage } from './plage.ts';
import type { OccurrencesAgenda } from './useOccurrencesAgenda.ts';

/** Avertissements montrés en entier ; les suivants sont comptés. */
const MAX_AVERTISSEMENTS = 4;

function Avertissements({ liste }: { liste: readonly Avertissement[] }) {
  const reste = liste.length - MAX_AVERTISSEMENTS;
  return (
    <div className="agenda-alertes" role="status">
      <strong>{liste.length === 1 ? 'Un point à vérifier' : `${liste.length} points à vérifier`}</strong>
      <ul>
        {liste.slice(0, MAX_AVERTISSEMENTS).map((a) => <li key={a.cles.join('|')}>{a.texte}</li>)}
      </ul>
      {reste > 0 ? <small>et {reste} autre{reste > 1 ? 's' : ''} dans les semaines affichées.</small> : null}
    </div>
  );
}

/** Notes au-dessus de l'agenda : vacances inconnues, heures affichées, points à vérifier. */
export function MessagesAgenda({ plage, donnees }: { plage: Plage; donnees: OccurrencesAgenda }) {
  const { plusieurs, ecoleFiltree, ecoles, avertissements } = donnees;
  const vacancesInconnues = !calendrierConnu(plage.du) || !calendrierConnu(plage.au);
  return (
    <>
      {vacancesInconnues ? (
        <p className="agenda-note" role="note">Les vacances scolaires de cette période ne sont pas encore dans l’application : seuls les jours fériés et les vacances d’été sont indiqués.</p>
      ) : null}
      {plusieurs && !ecoleFiltree && plage.vue !== 'mois' ? (
        <p className="agenda-note" role="note">La colonne de gauche montre les heures de « {ecoleParDefaut(ecoles).nom} » ; chaque case indique l’heure réelle de l’école de l’élève.</p>
      ) : null}
      {avertissements.length ? <Avertissements liste={avertissements} /> : null}
    </>
  );
}

/** Téléphone, vue Jour : les cinq jours de la semaine en onglets. */
export function OngletsJours({ focus, jour, onJour }: { focus: string; jour: string; onJour: (date: string) => void }) {
  return (
    <div className="jours-onglets" role="group" aria-label="Jour de la semaine">
      {semaine(focus).map((j) => (
        <button key={j} type="button" aria-pressed={j === jour} onClick={() => onJour(j)}>
          {nomJour(j).slice(0, 1).toUpperCase()}<small>{Number(j.slice(8))}</small>
        </button>
      ))}
    </div>
  );
}

interface PropsLegende {
  eleves: readonly Eleve[];
  couleurs: ReadonlyMap<string, number>;
  /** Élève choisi, ou `null` pour tous. */
  filtre: string | null;
  onFiltrer: (id: string | null) => void;
}

/** Couleur de chaque élève ; toucher un nom ne garde que ses activités, un second toucher les remontre toutes. */
export function LegendeEleves({ eleves, couleurs, filtre, onFiltrer }: PropsLegende) {
  if (!eleves.length) return null;
  return (
    <div className="legende" role="group" aria-label="Filtrer par élève">
      {eleves.map((e) => (
        <button key={e.id} type="button" className={`c-${couleurs.get(e.id) ?? 0}`} aria-pressed={filtre === e.id} onClick={() => onFiltrer(filtre === e.id ? null : e.id)}>
          <i />{e.prenom} {e.nom}
        </button>
      ))}
    </div>
  );
}

/** Sous la grille : signification des signes et, à la souris, aide sur les gestes et les raccourcis. */
export function LegendeSignes({ aideGestes }: { aideGestes: boolean }) {
  return (
    <>
      <p className="legende-signes" aria-label="Légende des signes">
        <span>✓ séance réalisée</span> · <span>✕ absence (séance non tenue)</span> · <span>barré et hachuré : annulé</span> · <span>fond uni : jour férié</span> · <span>fond hachuré : vacances</span>
      </p>
      {aideGestes ? (
        <p className="aide-gestes">
          Souris : glissez une case pour la déplacer ; avec Alt ou Ctrl (⌥ ou ⌘ sur Mac) pour la copier. Clavier : sélectionnez une case,
          Ctrl+C pour la copier ou Ctrl+X pour la déplacer, puis Ctrl+V sur le créneau sous la souris (⌘ sur Mac) ; Échap pour terminer ;
          Ctrl+Z annule le dernier déplacement, copie ou collage.
        </p>
      ) : null}
    </>
  );
}
