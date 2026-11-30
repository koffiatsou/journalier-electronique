import { jourComplet, libelle } from '../../domain/agenda/index.ts';
import type { Occurrence, Portee } from '../../domain/agenda/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';

interface Props {
  /** Cours à supprimer ; `null` quand la fenêtre est fermée. */
  demande: { occ: Occurrence; portee: Portee } | null;
  eleves: readonly Eleve[];
  /** Séances encodées montrées par ce cours. */
  seances: readonly Seance[];
  /** Toute la série est visée : les séances encodées sont gardées. */
  serieEntiere: boolean;
  onConfirmer: () => void;
  onAnnuler: () => void;
}

/** « 2e H, Mathématiques » : de quoi reconnaître la séance qui va être effacée. */
function decrire(s: Seance): string {
  const periodes = s.periodeFin && s.periodeFin !== s.periodeDebut ? `${s.periodeDebut} à ${s.periodeFin}` : s.periodeDebut;
  return `${periodes}, ${s.matiere || 'matière non précisée'}`;
}

/** Ce que deviennent les séances encodées : à dire avant d'effacer quoi que ce soit du Journalier. */
function SortDesSeances({ date, seances, serieEntiere }: { date: string; seances: readonly Seance[]; serieEntiere: boolean }) {
  if (serieEntiere) {
    return <p>Les séances déjà encodées restent dans le Journalier et dans l’agenda. Pour en supprimer une, touchez-la dans l’agenda puis « Supprimer ».</p>;
  }
  if (!seances.length) return null;
  return (
    <>
      <p><strong>{seances.length > 1 ? `${seances.length} séances encodées seront aussi supprimées du Journalier` : 'La séance encodée sera aussi supprimée du Journalier'}</strong>, avec tout ce qui y est noté :</p>
      <ul>{seances.map((s) => <li key={s.id}>{jourComplet(date)}, {decrire(s)}</li>)}</ul>
    </>
  );
}

/** Confirmation avant de supprimer un cours de l'agenda. */
export function SuppressionCoursDialog({ demande, eleves, seances, serieEntiere, onConfirmer, onAnnuler }: Props) {
  const eleve = demande ? eleves.find((e) => e.id === demande.occ.activite.eleveId) : undefined;
  const portee = serieEntiere ? 'Toute la série disparaîtra de l’agenda.' : 'Cette date disparaîtra de l’agenda.';
  return (
    <Dialog ouvert={demande !== null} titre="Supprimer cette activité ?" onFermer={onAnnuler}>
      {demande ? (
        <>
          <p>
            <strong>{libelle(demande.occ.activite, eleve ? `${eleve.prenom} ${eleve.nom}` : undefined)}</strong>, {jourComplet(demande.occ.date)}.
            {' '}{portee} Cette action est définitive.
          </p>
          <SortDesSeances date={demande.occ.date} seances={seances} serieEntiere={serieEntiere} />
          <div className="fiche-actions">
            <Button variante="primaire" className="btn-danger-plein" onClick={onConfirmer}>Supprimer</Button>
            <Button data-focus-initial onClick={onAnnuler}>Annuler</Button>
          </div>
        </>
      ) : null}
    </Dialog>
  );
}
