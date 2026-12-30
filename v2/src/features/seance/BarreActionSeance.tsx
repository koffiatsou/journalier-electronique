import type { Seance } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';

interface Props {
  s: Seance;
  edition: boolean;
  /** Ce qui manque pour enregistrer, après un essai refusé. */
  raisons: string[];
  feuilleOuverte: boolean;
  onFeuille: () => void;
  onAnnuler: () => void;
  onEnregistrer: () => void;
}

/** « Aucun point noté », « 1 point noté », « 3 points notés ». */
export function texteNotes(s: Seance): string {
  const notes = s.observations.length + s.competences.length + s.aides.length;
  const pluriel = notes > 1 ? 's' : '';
  return notes ? `${notes} point${pluriel} noté${pluriel}` : 'Aucun point noté';
}

/** Barre du bas, toujours visible : ce qui est noté ou ce qui manque, la feuille, et « Enregistrer ». */
export function BarreActionSeance({ s, edition, raisons, feuilleOuverte, onFeuille, onAnnuler, onEnregistrer }: Props) {
  return (
    <div className="barre-action">
      <div className="barre-info" aria-live="polite">
        {raisons.length ? <p className="barre-erreur">{raisons.join(' ')}</p> : <p className="num">{texteNotes(s)}</p>}
      </div>
      <Button className="btn-feuille" aria-expanded={feuilleOuverte} aria-controls="feuille-apercu" onClick={onFeuille}>Feuille</Button>
      {edition ? <Button onClick={onAnnuler}>Annuler</Button> : null}
      <Button variante="primaire" onClick={onEnregistrer}>{edition ? 'Enregistrer les modifications' : 'Enregistrer la séance'}</Button>
    </div>
  );
}
