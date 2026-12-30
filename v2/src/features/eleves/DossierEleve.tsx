import type { Aller } from '../../app/useRoute.ts';
import { languesDe, nomAffiche } from '../../domain/eleves/index.ts';
import { libellePeriodes, totalPeriodes } from '../../domain/periodes.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import { FILIERES_LIBELLES } from '../../domain/types.ts';
import type { Eleve, EnseignantCours, Seance } from '../../domain/types.ts';
import { Avatar } from '../../ui/Avatar.tsx';
import { Badge } from '../../ui/Badge.tsx';
import { Button } from '../../ui/Button.tsx';
import { resume } from './textes.ts';

/** Séances montrées dans le dossier ; les autres sont au Journalier. */
const SEANCES_RECENTES = 5;

function Identite({ eleve, couleur, aJour }: { eleve: Eleve; couleur: number; aJour: boolean }) {
  return (
    <div className="dossier-identite">
      <Avatar eleve={eleve} couleur={couleur} taille="l" />
      <div>
        <h2>{nomAffiche(eleve)}</h2>
        <p className="liste-detail">{resume(eleve) || 'Dossier à compléter'}</p>
        {eleve.archiveLe ? <p><Badge>Archivé le {dateFR(eleve.archiveLe)}</Badge></p> : null}
        {!eleve.archiveLe && !aJour ? <p><Badge ton="attention">Dossier de {eleve.anneeDossier} : à mettre à jour</Badge></p> : null}
      </div>
    </div>
  );
}

/** « Mathématiques : Mme Test, manuel Croc’Math 2e ». */
function texteEnseignant({ matiere, nom, manuel }: EnseignantCours): string {
  return `${matiere} : ${[nom, manuel ? `manuel ${manuel}` : ''].filter(Boolean).join(', ')}`;
}

function Informations({ eleve }: { eleve: Eleve }) {
  const langues = languesDe(eleve);
  return (
    <dl className="dossier-infos">
      {eleve.ecole ? <><dt>École</dt><dd>{eleve.ecole}</dd></> : null}
      {eleve.titulaire ? <><dt>Titulaire(s)</dt><dd>{eleve.titulaire}</dd></> : null}
      {eleve.enseignants?.length ? <><dt>Enseignants</dt><dd>{eleve.enseignants.map(texteEnseignant).join(' · ')}</dd></> : null}
      {eleve.niveau ? <><dt>Année</dt><dd>{eleve.niveau}</dd></> : null}
      {eleve.filiere ? <><dt>Niveau d’étude</dt><dd>{FILIERES_LIBELLES[eleve.filiere]}</dd></> : null}
      <dt>Matières</dt><dd>{eleve.matieres.length ? eleve.matieres.join(', ') : 'Aucune précisée'}</dd>
      <dt>Langues</dt><dd>{langues.length ? langues.join(', ') : 'Aucune précisée'}</dd>
    </dl>
  );
}

function SeancesRecentes({ seances }: { seances: readonly Seance[] }) {
  return (
    <div className="dossier-seances">
      <h3>{seances.length ? `${libellePeriodes(totalPeriodes(seances), seances.length)} — les plus récentes` : 'Séances'}</h3>
      {seances.length ? (
        <ul className="eleve-seances">
          {seances.slice(0, SEANCES_RECENTES).map((x) => <li key={x.id}><span className="num">{dateFR(x.date)}</span> {x.matiere || 'Matière non précisée'}</li>)}
        </ul>
      ) : <p className="liste-detail">Aucune séance enregistrée.</p>}
    </div>
  );
}

interface Props {
  eleve: Eleve;
  /** Séances de l'élève, la plus récente d'abord. */
  seances: readonly Seance[];
  couleur: number;
  /** Faux quand le dossier date d'une année scolaire passée. */
  aJour: boolean;
  onAller: Aller;
  onModifier: () => void;
  onArchiver: () => void;
  onSupprimer: () => void;
}

/** Contenu du dossier d'un élève : identité, séances récentes et gestes (Journalier, PIA, modifier, archiver, supprimer). */
export function DossierEleve({ eleve, seances, couleur, aJour, onAller, onModifier, onArchiver, onSupprimer }: Props) {
  return (
    <>
      <Identite eleve={eleve} couleur={couleur} aJour={aJour} />
      <Informations eleve={eleve} />
      {eleve.archiveLe ? (
        <p className="dossier-note">Cet élève n’apparaît plus dans les choix de séance et d’agenda. Son historique reste au Journalier.</p>
      ) : null}
      <SeancesRecentes seances={seances} />

      <div className="fiche-actions dossier-actions">
        <Button variante="primaire" onClick={() => onAller('journalier', { eleve: eleve.id })}>Voir le Journalier</Button>
        <Button onClick={() => onAller('pia', { eleve: eleve.id, onglet: 'preparer' })}>Préparer la réunion</Button>
        <Button onClick={() => onAller('pia', { eleve: eleve.id })}>Ouvrir le PIA</Button>
        <Button onClick={onModifier}>Modifier le dossier</Button>
      </div>
      {/* Gérer le dossier : à l'écart des actions de tous les jours, « Supprimer… » loin d'« Archiver » (on ne se trompe pas de bouton). */}
      <div className="fiche-actions dossier-gestion">
        <Button variante="discret" onClick={onArchiver}>{eleve.archiveLe ? 'Suivre à nouveau' : 'Archiver'}</Button>
        <Button className="btn-danger" onClick={onSupprimer}>Supprimer…</Button>
      </div>
    </>
  );
}
