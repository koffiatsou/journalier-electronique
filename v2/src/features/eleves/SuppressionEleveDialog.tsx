import { useState } from 'react';
import { telechargerJournalier } from '../../domain/export/telecharger.ts';
import { effetSuppression, nomAffiche } from '../../domain/eleves/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { pluriel } from './textes.ts';

type Effet = ReturnType<typeof effetSuppression>;

/** Tout ce qui part avec le dossier : à dire avant de supprimer. */
function CeQuiPart({ effet }: { effet: Effet }) {
  const { seances, activites, pias } = effet;
  if (!seances.length && !activites.length && !pias.length) return <> (aucune séance ni activité n’y est liée)</>;
  return (
    <>
      , avec <strong>{pluriel(seances.length, 'séance')}</strong> du Journalier{pias.length ? ', ' : ' et '}<strong>{pluriel(activites.length, 'activité')}</strong> de l’agenda
      {pias.length ? <> et <strong>{pluriel(pias.length, 'PIA')}</strong></> : null}
    </>
  );
}

interface Props {
  magasin: Magasin;
  eleve: Eleve;
  /** Séances de l'élève, pour télécharger son Journalier avant de le supprimer. */
  seances: Seance[];
  ouvert: boolean;
  onFermer: () => void;
  onSupprime: () => void;
}

/** Suppression définitive d'un élève : ce qui sera effacé, un téléchargement possible avant, et une case à cocher. */
export function SuppressionEleveDialog({ magasin, eleve, seances, ouvert, onFermer, onSupprime }: Props) {
  const activites = useMagasin(magasin, (s) => s.activites);
  const pias = useMagasin(magasin, (s) => s.pias);
  const { annoncer, annoncerEchec } = useToast();
  const [compris, setCompris] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const effet = effetSuppression(eleve.id, seances, activites, pias);

  const fermer = () => {
    setCompris(false);
    onFermer();
  };
  const supprimer = async () => {
    if (!compris) return;
    setEnCours(true);
    try {
      const retire = await magasin.supprimerEleve(eleve.id);
      fermer();
      onSupprime();
      annoncer(`${nomAffiche(eleve)} supprimé (${pluriel(retire.seances.length, 'séance')})`);
    } catch (err) {
      // La notification passerait sous la fenêtre de confirmation : on la ferme, le dossier est toujours là.
      fermer();
      annoncerEchec(`${nomAffiche(eleve)} n’a pas pu être supprimé`, err);
    } finally {
      setEnCours(false);
    }
  };
  const telechargerAvant = async () => {
    try {
      annoncer(`${await telechargerJournalier(eleve, seances, { periode: 'complet' })} téléchargé`);
    } catch (err) {
      annoncer(err instanceof Error ? err.message : 'Export impossible');
    }
  };

  return (
    <Dialog ouvert={ouvert} titre="Supprimer définitivement cet élève ?" onFermer={fermer}>
      {ouvert ? (
        <>
          <p>Le dossier de <strong>{nomAffiche(eleve)}</strong> sera supprimé<CeQuiPart effet={effet} />. Cette action est définitive.</p>
          <p className="field-hint">Pour ne plus voir l’élève sans rien perdre, choisissez plutôt « Archiver ».</p>
          {effet.seances.length ? (
            <div><Button onClick={() => { void telechargerAvant(); }}>Télécharger son Journalier (Word) avant</Button></div>
          ) : null}
          <label className="case-anonyme">
            <input type="checkbox" checked={compris} onChange={(ev) => setCompris(ev.target.checked)} />
            Je comprends que cette suppression est définitive.
          </label>
          <div className="fiche-actions">
            <Button variante="primaire" className="btn-danger-plein" disabled={!compris || enCours} onClick={() => { void supprimer(); }}>Supprimer définitivement</Button>
            <Button onClick={fermer}>Annuler</Button>
          </div>
        </>
      ) : null}
    </Dialog>
  );
}
