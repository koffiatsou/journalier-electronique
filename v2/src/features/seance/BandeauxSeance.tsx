import type { BrouillonSeance } from '../../domain/brouillons/index.ts';
import { Button } from '../../ui/Button.tsx';

/** « 7 nov. 2026, 10:12 » : le moment de la dernière saisie, dans la langue de l'appareil. */
const quand = (iso: string): string => new Date(iso).toLocaleString('fr-BE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

interface PropsBrouillon { proposition: BrouillonSeance; onReprendre: (b: BrouillonSeance) => void; onRepartir: () => void }

/** Une saisie interrompue a été retrouvée sur l'appareil. */
export function BandeauBrouillon({ proposition, onReprendre, onRepartir }: PropsBrouillon) {
  return (
    <div className="brouillon-retrouve" role="status">
      <p>Une séance non enregistrée a été retrouvée ({quand(proposition.enregistreLe)}).</p>
      <div className="fiche-actions">
        <Button variante="primaire" onClick={() => onReprendre(proposition)}>Reprendre ma saisie</Button>
        <Button onClick={onRepartir}>Repartir de zéro</Button>
      </div>
    </div>
  );
}

/** Séance ouverte depuis le Journalier. La copie part de la version enregistrée : pas de copie avec des changements en attente. */
export function DupliquerSeanceOuverte({ modifie, onDupliquer }: { modifie: boolean; onDupliquer: () => void }) {
  return (
    <p className="seance-reglage">
      <Button raison={modifie ? 'Enregistrez d’abord vos modifications : la copie part de la séance enregistrée.' : undefined}
        onClick={onDupliquer}>Dupliquer pour un autre élève</Button>
    </p>
  );
}

/** Séance qui vient d'être enregistrée : la proposer pour un autre élève de la classe. */
export function PropositionDupliquer({ onDupliquer, onRefuser }: { onDupliquer: () => void; onRefuser: () => void }) {
  return (
    <div className="seance-dupliquer" role="status">
      <p>Un autre élève de la classe a suivi le même cours ? Dupliquez cette séance : la partie commune sera reprise.</p>
      <div className="fiche-actions">
        <Button variante="primaire" onClick={onDupliquer}>Dupliquer pour un autre élève</Button>
        <Button variante="discret" onClick={onRefuser}>Non merci</Button>
      </div>
    </div>
  );
}

/** Réglage de l'appareil : montrer ou cacher la rubrique Compétence. */
export function ReglageCompetence({ masquee, onBasculer }: { masquee: boolean; onBasculer: () => void }) {
  return (
    <p className="seance-reglage">
      <Button variante="secondaire" onClick={onBasculer}>
        {masquee ? 'Afficher la rubrique Compétence' : 'Masquer la rubrique Compétence'}
      </Button>
      <span className="field-hint">Ce réglage vaut pour cet appareil. Une séance qui contient déjà une compétence garde la rubrique visible.</span>
    </p>
  );
}
