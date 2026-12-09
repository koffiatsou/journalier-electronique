import { useState } from 'react';
import type { Eleve, Seance } from '../../domain/types.ts';
import { nomAffiche } from '../../domain/eleves/index.ts';
import { elevesPourDuplication, partieCommune } from '../../domain/journalier/index.ts';
import type { SeanceDupliquee } from '../../domain/journalier/index.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field, Select } from '../../ui/Field.tsx';

interface Props {
  /** Séance à dupliquer ; `null` : fenêtre fermée. */
  source: Seance | null;
  eleves: readonly Eleve[];
  /** Reçoit la séance préparée pour l'élève choisi : rien n'est encore enregistré. */
  onDupliquer: (copie: SeanceDupliquee) => void;
  onFermer: () => void;
}

/** Libellé de la classe d'un élève pour le groupe « Même classe » de la liste. */
const titreClasse = (e: Eleve | undefined): string => (e?.classe ? `Même classe (${e.classe})` : 'Même classe');

/** « 2e H » ou « 2e H à 3e H ». */
const creneau = (s: Seance): string => (s.periodeDebut === s.periodeFin ? s.periodeDebut : `${s.periodeDebut} à ${s.periodeFin}`);

/**
 * Fenêtre « Dupliquer pour un autre élève » : on choisit l'élève, et une nouvelle séance s'ouvre avec la partie commune
 * de la classe (créneau, cours, leçon, manuel, climat) ; seulement pour une séance tenue (`peutDupliquer`). La partie orthopédagogique reste à remplir.
 */
export function DupliquerSeanceDialog({ source, eleves, onDupliquer, onFermer }: Props) {
  return (
    <Dialog ouvert={source !== null} titre="Dupliquer pour un autre élève" onFermer={onFermer}>
      {source ? <ChoixEleve key={source.id} source={source} eleves={eleves} onDupliquer={onDupliquer} onFermer={onFermer} /> : null}
    </Dialog>
  );
}

/** Contenu de la fenêtre ; remonté à chaque séance pour repartir du premier élève proposé. */
function ChoixEleve({ source, eleves, onDupliquer, onFermer }: Props & { source: Seance }) {
  const choix = elevesPourDuplication(source, eleves);
  const premier = choix.memeClasse[0] ?? choix.autres[0];
  const [eleveId, setEleveId] = useState(premier?.id ?? '');
  const origine = eleves.find((e) => e.id === source.eleveId);
  const dupliquer = () => onDupliquer(partieCommune(source, eleves.find((e) => e.id === eleveId)));

  if (!premier) {
    return (
      <>
        <p>Aucun autre élève actif dans vos dossiers : il n’y a personne à qui dupliquer cette séance.</p>
        <div className="fiche-actions"><Button data-focus-initial onClick={onFermer}>Fermer</Button></div>
      </>
    );
  }
  return (
    <>
      <p>Séance du {dateFR(source.date)}, {creneau(source)}{source.matiere ? ` — ${source.matiere}` : ''}{origine ? ` (${nomAffiche(origine)})` : ''}.</p>
      <Field label="Élève" aide="La nouvelle séance reprend la date, les périodes, le cours, l’enseignant, l’objectif de la leçon, le manuel et ses pages, et le climat de classe. La partie orthopédagogique reste à remplir.">
        {(id, champ) => (
          <Select id={id} value={eleveId} onChange={(ev) => setEleveId(ev.target.value)} {...champ}>
            {choix.memeClasse.length ? (
              <optgroup label={titreClasse(origine)}>{choix.memeClasse.map((e) => <option key={e.id} value={e.id}>{nomAffiche(e)}</option>)}</optgroup>
            ) : null}
            {choix.autres.length ? (
              <optgroup label={choix.memeClasse.length ? 'Autres élèves' : 'Élèves'}>{choix.autres.map((e) => <option key={e.id} value={e.id}>{nomAffiche(e)}</option>)}</optgroup>
            ) : null}
          </Select>
        )}
      </Field>
      <div className="fiche-actions">
        <Button data-focus-initial variante="primaire" onClick={dupliquer}>Dupliquer et ouvrir la séance</Button>
        <Button onClick={onFermer}>Annuler</Button>
      </div>
    </>
  );
}
