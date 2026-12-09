import type { PressePapiers } from '../../domain/agenda/index.ts';
import { Button } from '../../ui/Button.tsx';

interface Props {
  pp: PressePapiers;
  /** Nom de l'activité gardée, tel que la case l'affiche. */
  nom: string;
  onTerminer: () => void;
}

/** Bandeau du mode collage : dit quoi faire (toucher un créneau) et comment en sortir. */
export function BandeauCollage({ pp, nom, onTerminer }: Props) {
  const copie = pp.mode === 'copie';
  return (
    <div className="agenda-collage" role="status">
      <p>
        <strong>{copie ? `« ${nom} » copiée.` : `« ${nom} » à déplacer.`}</strong>{' '}
        {copie
          ? 'Touchez ou cliquez un créneau pour la coller, autant de fois que voulu (Ctrl+V ou ⌘+V colle sous la souris).'
          : 'Touchez ou cliquez le créneau où la mettre (Ctrl+V ou ⌘+V sous la souris).'}
      </p>
      <Button onClick={onTerminer}>{copie ? 'Terminer' : 'Annuler le déplacement'}</Button>
    </div>
  );
}
