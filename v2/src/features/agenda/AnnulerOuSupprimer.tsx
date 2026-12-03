import { useState } from 'react';
import { jourComplet } from '../../domain/agenda/index.ts';
import type { Occurrence, Portee } from '../../domain/agenda/index.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';

interface Props {
  occurrence: Occurrence;
  /** L'activité se répète chaque semaine : supprimer cette date ou toute la série. */
  serie: boolean;
  onAnnuler: (o: Occurrence) => void;
  onSupprimer: (o: Occurrence, portee: Portee) => void;
}

/**
 * En haut du panneau d'une activité (avant : tout en bas, après la couleur et la note) : un seul bouton
 * « Annuler ou supprimer… » qui demande ce que l'on veut, en disant ce que chaque choix laisse dans l'agenda
 * et au Journalier. Une activité déjà annulée se rétablit d'un toucher. La suppression garde ensuite sa confirmation.
 */
export function AnnulerOuSupprimer({ occurrence, serie, onAnnuler, onSupprimer }: Props) {
  const [choix, setChoix] = useState(false);
  if (occurrence.statut === 'annule') {
    return <Button onClick={() => onAnnuler(occurrence)}>Rétablir</Button>;
  }
  const cours = occurrence.activite.type === 'eleve';
  const fermerPuis = (action: () => void) => () => {
    setChoix(false);
    action();
  };
  return (
    <>
      <Button onClick={() => setChoix(true)}>Annuler ou supprimer…</Button>
      <Dialog ouvert={choix} titre="Annuler ou supprimer ?" onFermer={() => setChoix(false)}>
        <p>{cours ? 'Cours' : 'Activité'} du {jourComplet(occurrence.date)}.</p>
        <div className="choix-annuler">
          <Button onClick={fermerPuis(() => onAnnuler(occurrence))}>Annuler cette date</Button>
          <p className="field-hint">
            Elle reste dans l’agenda, barrée.
            {cours ? ' Rien n’est écrit au Journalier : pour en garder une trace, encodez plutôt la séance en « Cours suspendu ».' : ''}
          </p>
        </div>
        <div className="choix-annuler">
          {serie ? (
            <div className="actions">
              <Button className="btn-danger" onClick={fermerPuis(() => onSupprimer(occurrence, 'occurrence'))}>Supprimer cette date</Button>
              <Button className="btn-danger" onClick={fermerPuis(() => onSupprimer(occurrence, 'serie'))}>Supprimer toute la série</Button>
            </div>
          ) : <Button className="btn-danger" onClick={fermerPuis(() => onSupprimer(occurrence, 'occurrence'))}>Supprimer</Button>}
          <p className="field-hint">Elle disparaît de l’agenda. Une confirmation suit et dit ce que deviennent les séances déjà encodées.</p>
        </div>
        <div className="fiche-actions">
          <Button data-focus-initial variante="primaire" onClick={() => setChoix(false)}>Ne rien changer</Button>
        </div>
      </Dialog>
    </>
  );
}
