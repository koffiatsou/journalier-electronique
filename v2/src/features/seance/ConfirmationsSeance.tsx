import { nomAffiche } from '../../domain/eleves/index.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import type { Eleve } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import type { Enregistrement } from './useEnregistrementSeance.ts';

/** Avertissements avant d'enregistrer : créneau déjà pris, aucun point noté. L'agent décide. */
export function ConfirmationsSeance({ enregistrement, eleve }: { enregistrement: Enregistrement; eleve: Eleve | undefined }) {
  const { doublon, videAConfirmer, fermerDoublon, fermerVide, enregistrer } = enregistrement;
  return (
    <>
      <Dialog ouvert={doublon !== null} titre="Il y a déjà une séance sur ce créneau" onFermer={fermerDoublon}>
        {doublon ? (
          <>
            <p>Séance du {dateFR(doublon.date)}, {doublon.periodeDebut}{doublon.matiere ? ` — ${doublon.matiere}` : ''}, pour {eleve ? nomAffiche(eleve) : 'cet élève'}. Si ce n’est pas voulu, revenez à la séance et changez la date ou la période.</p>
            <div className="fiche-actions">
              <Button data-focus-initial variante="primaire" onClick={fermerDoublon}>Revenir à la séance</Button>
              <Button onClick={() => { void enregistrer({ vide: true, doublon: true }); }}>Enregistrer quand même</Button>
            </div>
          </>
        ) : null}
      </Dialog>
      <Dialog ouvert={videAConfirmer} titre="Aucun point noté" onFermer={fermerVide}>
        <p>Vous n’avez noté ni observation, ni compétence, ni aide pour cette séance. Elle apparaîtra au Journalier sans partie orthopédagogique détaillée.</p>
        <div className="fiche-actions">
          <Button data-focus-initial variante="primaire" onClick={fermerVide}>Revenir à la séance</Button>
          <Button onClick={() => { void enregistrer({ vide: true }); }}>Enregistrer quand même</Button>
        </div>
      </Dialog>
    </>
  );
}
