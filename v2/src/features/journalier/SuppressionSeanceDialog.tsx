import { dateFR } from '../../domain/redaction/langue.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { nomEleve } from './textes.ts';

/** Confirmation avant de supprimer une séance ; fermée tant que `seance` est `null`. */
export function SuppressionSeanceDialog({ magasin, seance, eleve, onFermer }: { magasin: Magasin; seance: Seance | null; eleve: Eleve | undefined; onFermer: () => void }) {
  const { annoncer, annoncerEchec } = useToast();
  const supprimer = async () => {
    if (!seance) return;
    try {
      await magasin.supprimerSeance(seance.id);
      annoncer(`Séance du ${dateFR(seance.date)} supprimée`);
    } catch (err) {
      annoncerEchec(`La séance du ${dateFR(seance.date)} n’a pas pu être supprimée`, err);
    } finally {
      // Fermée aussi après un échec : la notification passerait sous la fenêtre.
      onFermer();
    }
  };
  return (
    <Dialog ouvert={seance !== null} titre="Supprimer cette séance ?" onFermer={onFermer}>
      {seance ? (
        <>
          <p>
            Séance du <strong>{dateFR(seance.date)}</strong> — {nomEleve(eleve)}, {seance.matiere || 'matière non précisée'}.
            {' '}Elle disparaîtra du Journalier. Cette action est définitive.
          </p>
          <div className="fiche-actions">
            <Button variante="primaire" className="btn-danger-plein" onClick={() => { void supprimer(); }}>Supprimer</Button>
            <Button data-focus-initial onClick={onFermer}>Annuler</Button>
          </div>
        </>
      ) : null}
    </Dialog>
  );
}
