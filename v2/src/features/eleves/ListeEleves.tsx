import type { ReactNode } from 'react';
import { cleDeTri, elevesActifs, elevesArchives, languesDe, nomAffiche, rechercherEleves } from '../../domain/eleves/index.ts';
import type { BilanSeances } from '../../domain/eleves/index.ts';
import { libellePeriodes } from '../../domain/periodes.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import type { Eleve } from '../../domain/types.ts';
import { Avatar } from '../../ui/Avatar.tsx';
import { Badge } from '../../ui/Badge.tsx';
import { Button } from '../../ui/Button.tsx';
import { Input } from '../../ui/Field.tsx';
import { pluriel, resume } from './textes.ts';

function Carte({ eleve, couleur, bilan, aJour, onOuvrir }: { eleve: Eleve; couleur: number; bilan: BilanSeances | undefined; aJour: boolean; onOuvrir: () => void }) {
  const langues = languesDe(eleve);
  return (
    <li>
      <button type="button" className="carte-eleve" data-archive={Boolean(eleve.archiveLe)} onClick={onOuvrir}>
        <Avatar eleve={eleve} couleur={couleur} />
        <span className="carte-corps">
          <strong className="carte-nom">{nomAffiche(eleve) || 'Sans nom'}</strong>
          <span className="carte-detail">{resume(eleve) || 'Dossier à compléter'}</span>
          {eleve.matieres.length ? <span className="carte-detail">{eleve.matieres.join(', ')}</span> : null}
          {langues.length ? <span className="carte-detail">Langues : {langues.join(', ')}</span> : null}
          <span className="carte-pied">
            <span className="num">{bilan ? `${libellePeriodes(bilan.periodes, bilan.nombre)} · dernière le ${dateFR(bilan.derniere)}` : 'Aucune séance'}</span>
            {eleve.archiveLe ? <Badge>Archivé</Badge> : !aJour ? <Badge ton="attention">À mettre à jour</Badge> : null}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Champ de recherche et nombre de dossiers trouvés. */
function Recherche({ requete, active, nombre, onRequete }: { requete: string; active: boolean; nombre: number; onRequete: (r: string) => void }) {
  const resultat = nombre ? `${pluriel(nombre, 'dossier')} trouvé${nombre > 1 ? 's' : ''}` : 'Aucun dossier ne correspond.';
  return (
    <div className="eleves-recherche">
      <Input type="search" value={requete} placeholder="Nom, classe, matière, langue…" aria-label="Rechercher un élève" onChange={(ev) => onRequete(ev.target.value)} />
      {active ? <p className="field-hint" aria-live="polite">{resultat}</p> : null}
    </div>
  );
}

/** Pourquoi la liste des élèves suivis est vide ; rien pendant une recherche, le résultat le dit déjà. */
function ListeVide({ aucunDossier, recherche }: { aucunDossier: boolean; recherche: boolean }) {
  if (aucunDossier) return <p className="vide-texte vide-pad">Ajoutez un premier élève pour préparer une séance.</p>;
  return recherche ? null : <p className="vide-texte vide-pad">Tous les élèves sont archivés.</p>;
}

/** Recherche et archives ouvertes : gardées par la page, on les retrouve en revenant d'un dossier. */
export interface EtatListe { requete: string; archivesOuvertes: boolean }

interface PropsCartes {
  liste: readonly Eleve[];
  bilans: ReadonlyMap<string, BilanSeances>;
  couleurs: ReadonlyMap<string, number>;
  estAJour: (e: Eleve) => boolean;
  onOuvrir: (id: string) => void;
}

/** Élèves en cartes, par ordre alphabétique. */
export function CartesEleves({ liste, bilans, couleurs, estAJour, onOuvrir }: PropsCartes) {
  const triees = [...liste].sort((a, b) => cleDeTri(a).localeCompare(cleDeTri(b), 'fr'));
  return (
    <ul className="cartes-eleves">
      {triees.map((e) => <Carte key={e.id} eleve={e} couleur={couleurs.get(e.id) ?? 0} bilan={bilans.get(e.id)} aJour={estAJour(e)} onOuvrir={() => onOuvrir(e.id)} />)}
    </ul>
  );
}

/** Titre de la liste : nombre d'élèves suivis, passage d'année et nouvel élève. */
export function EnteteListe({ eleves, onNouveau, onPassage }: { eleves: Eleve[]; onNouveau: () => void; onPassage: () => void }) {
  const nbActifs = elevesActifs(eleves).length;
  return (
    <>
      <h2 className="liste-entete-titre">{nbActifs ? pluriel(nbActifs, 'élève') : 'Aucun élève'}</h2>
      <div className="liste-entete-actions">
        {nbActifs ? <Button onClick={onPassage}>Passage d’année</Button> : null}
        <Button variante="primaire" onClick={onNouveau}>Nouvel élève</Button>
      </div>
    </>
  );
}

interface Props {
  eleves: Eleve[];
  requete: string;
  /** Affiche des élèves en cartes ; les mêmes que dans les archives. */
  cartes: (liste: Eleve[]) => ReactNode;
  onRequete: (requete: string) => void;
}

/** Contenu de la liste : recherche et cartes des élèves suivis. Les élèves archivés sont dans `ArchivesEleves`. */
export function ListeEleves({ eleves, requete, cartes, onRequete }: Props) {
  const trouves = rechercherEleves(eleves, requete);
  const actifs = elevesActifs(trouves);
  const recherche = requete.trim() !== '';
  return (
    <>
      {eleves.length ? <Recherche requete={requete} active={recherche} nombre={trouves.length} onRequete={onRequete} /> : null}
      {actifs.length ? cartes(actifs) : <ListeVide aucunDossier={!eleves.length} recherche={recherche} />}
    </>
  );
}

interface PropsArchives {
  eleves: Eleve[];
  etat: EtatListe;
  cartes: (liste: Eleve[]) => ReactNode;
  onOuvertes: (ouvertes: boolean) => void;
}

/** Volet des élèves archivés, replié ; une recherche qui en trouve l'ouvre. Rien s'il n'y en a aucun. */
export function ArchivesEleves({ eleves, etat, cartes, onOuvertes }: PropsArchives) {
  if (!eleves.some((e) => e.archiveLe)) return null;
  const archives = elevesArchives(rechercherEleves(eleves, etat.requete));
  const recherche = etat.requete.trim() !== '';
  return (
    <details className="liste-carte archives" open={etat.archivesOuvertes || (recherche && archives.length > 0)} onToggle={(ev) => onOuvertes(ev.currentTarget.open)}>
      <summary>Élèves archivés ({archives.length}{recherche ? ` trouvé${archives.length > 1 ? 's' : ''}` : ''})</summary>
      {archives.length ? cartes(archives) : <p className="vide-texte vide-pad">Aucun élève archivé ne correspond.</p>}
    </details>
  );
}
