import { periodesDe } from '../../domain/periodes.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import { PRESENCE_LIBELLES } from '../../domain/types.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import { Badge } from '../../ui/Badge.tsx';
import { Button } from '../../ui/Button.tsx';
import { ApercuSeance } from './ApercuSeance.tsx';
import { creneau, nomBouton, nomEleve } from './textes.ts';

interface Props {
  seance: Seance;
  eleve: Eleve | undefined;
  /** Couleur de l'élève, quand la liste mélange les élèves ; `null` : son nom est déjà le titre de la liste. */
  couleur: number | null;
  /** Séances de l'élève avant celle-ci, pour l'aperçu. */
  precedentes: () => Seance[];
  ouverte: boolean;
  onBasculer: () => void;
  onModifier: () => void;
  onSupprimer: () => void;
}

/** Une séance de la liste : résumé, boutons, et aperçu du texte du Journalier quand elle est ouverte. */
export function LigneSeance({ seance: s, eleve, couleur, precedentes, ouverte, onBasculer, onModifier, onSupprimer }: Props) {
  const voir = ouverte ? 'Masquer' : 'Voir';
  return (
    <li>
      <span className="num liste-date">{dateFR(s.date)}</span>
      <div className="journalier-ligne">
        <span className="liste-titre">
          {couleur !== null ? <><i className={`pastille-eleve c-${couleur}`} aria-hidden="true" />{nomEleve(eleve)} — </> : null}
          {s.matiere || 'Matière non précisée'}{s.coursRemplace ? ` (remplace ${s.coursRemplace})` : ''}
          {s.presence !== 'present' ? <> <Badge ton="danger">{PRESENCE_LIBELLES[s.presence].titre}</Badge></> : null}
        </span>
        <span className="liste-detail">{creneau(s)}{periodesDe(s) > 1 ? ` (${periodesDe(s)} périodes)` : ''}{s.objectifLecon ? ` · ${s.objectifLecon}` : ''}</span>
      </div>
      <div className="journalier-actions">
        <Button variante="discret" aria-expanded={ouverte} {...(ouverte ? { 'aria-controls': `apercu-${s.id}` } : {})} aria-label={nomBouton(voir, s, eleve)} onClick={onBasculer}>{voir}</Button>
        <Button variante="discret" aria-label={nomBouton('Modifier', s, eleve)} onClick={onModifier}>Modifier</Button>
        <Button variante="discret" className="btn-danger" aria-label={nomBouton('Supprimer', s, eleve)} onClick={onSupprimer}>Supprimer</Button>
      </div>
      {ouverte ? <ApercuSeance seance={s} eleve={eleve} precedentes={precedentes()} /> : null}
    </li>
  );
}
