import type { ReactNode } from 'react';
import { Button } from '../../ui/Button.tsx';
import { Field, Input } from '../../ui/Field.tsx';

interface Props {
  /** Cours à l'horaire ; `null` tant qu'aucun remplacement n'est noté. */
  prevu: string | null;
  motif: string;
  /** La séance de ce créneau est déjà encodée : l'agenda ne la modifie pas. */
  encodee: boolean;
  /** Le champ de la matière : seul, c'est « Matière » ; avec un remplacement, « Remplacé par ». */
  children: ReactNode;
  /** Faux pour une activité pas encore à l'horaire : on ne remplace qu'un cours existant. */
  possible: boolean;
  onCommencer: () => void;
  onRetirer: () => void;
  onPrevu: (cours: string) => void;
  onMotif: (motif: string) => void;
}

/** Noter qu'un autre cours a remplacé celui qui était prévu ; le nouveau cours se saisit dans le champ « Remplacé par ». */
export function ChampsRemplacement({ children, possible, prevu, motif, encodee, onCommencer, onRetirer, onPrevu, onMotif }: Props) {
  if (prevu === null) {
    return (
      <>
        {children}
        {possible ? <div className="actions"><Button onClick={onCommencer}>Cours remplacé</Button></div> : null}
      </>
    );
  }
  return (
    <>
      <Field label="Cours prévu">{(id) => <Input id={id} value={prevu} onChange={(e) => onPrevu(e.target.value)} />}</Field>
      {children}
      <Field label="Motif du remplacement" optionnel aide="Visible dans l’agenda seulement, pas dans le Journalier.">
        {(id) => <Input id={id} value={motif} placeholder="Ex. : changement d’horaire" onChange={(e) => onMotif(e.target.value)} />}
      </Field>
      <p className="field-hint">
        Le remplacement vaut pour cette date seulement.
        {encodee ? ' La séance est déjà encodée : ouvrez-la et remplissez « Matière » et « Cours remplacé » pour le Journalier.' : ''}
      </p>
      <div className="actions"><Button onClick={onRetirer}>Retirer le remplacement</Button></div>
    </>
  );
}
