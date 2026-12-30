import { useMemo, useState } from 'react';
import { deplacements, journeeDu } from '../../domain/accueil/index.ts';
import type { Creneau, Deplacement, Memo } from '../../domain/accueil/index.ts';
import { ajouterJours, jourComplet } from '../../domain/agenda/index.ts';
import type { Activite, Ecole, Occurrence } from '../../domain/agenda/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import { Badge } from '../../ui/Badge.tsx';
import { Button } from '../../ui/Button.tsx';
import { IconeAgenda } from '../../ui/icons.tsx';
import { CreneauJournee } from './CreneauJournee.tsx';
import { majuscule } from './noms.ts';

/** Jours regardés pour trouver le prochain rendez-vous (aujourd'hui compris). */
const JOURS_CHERCHES = 15;

/** Minutes écoulées depuis minuit. */
function maintenantMin(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

interface Donnees {
  aujourdhui: string;
  activites: Activite[];
  seances: Seance[];
  eleves: Eleve[];
  ecoles: Ecole[];
}

/** Le jour affiché : aujourd'hui, ou à défaut le prochain jour où quelque chose est prévu (dans les deux semaines). */
function prochaineJournee({ aujourdhui, activites, seances, eleves, ecoles }: Donnees): { date: string; creneaux: Creneau[] } {
  for (let i = 0; i < JOURS_CHERCHES; i += 1) {
    const date = ajouterJours(aujourdhui, i);
    const creneaux = journeeDu(date, activites, seances, eleves, ecoles);
    if (creneaux.length) return { date, creneaux };
  }
  return { date: aujourdhui, creneaux: [] };
}

function phraseEcart(ecart: number): string {
  if (ecart < 0) return 'ces deux rendez-vous se chevauchent';
  return ecart === 0 ? 'aucun temps libre entre les deux' : `${ecart} min libres entre les deux`;
}

function PhraseTrajet({ d }: { d: Deplacement }) {
  const correct = d.serre ? <Badge ton="attention">Trop serré</Badge> : <Badge ton="ok">Assez de temps</Badge>;
  return (
    <li className="trajet" data-serre={d.serre}>
      <span className="trajet-fleche" aria-hidden="true">↓</span>
      <span className="trajet-texte">
        Trajet de <strong>{d.de.ecole.nom}</strong> à <strong>{d.vers.ecole.nom}</strong> : {phraseEcart(d.ecart)}, trajet prévu {d.trajet} min.
      </span>
      {d.ecart < 0 ? <Badge ton="danger">Chevauchement</Badge> : correct}
    </li>
  );
}

interface Props extends Donnees {
  /** Temps de trajet entre deux écoles, en minutes. */
  trajet: number;
  memos: readonly Memo[];
  onAgenda: () => void;
  onEncoder: (o: Occurrence) => void;
  onOuvrir: (o: Occurrence) => void;
  onBasculerMemo: (id: string) => void;
}

/** Carte « Ma journée » : une ligne par rendez-vous, avec les trajets entre deux écoles. */
export function MaJournee({ aujourdhui, activites, seances, eleves, ecoles, trajet, memos, onAgenda, ...gestes }: Props) {
  /* undefined = choix par défaut (le prochain rendez-vous) ; null = tout replié ; sinon la clé du rendez-vous déplié. */
  const [choix, setChoix] = useState<string | null | undefined>(undefined);
  const jour = useMemo(() => prochaineJournee({ aujourdhui, activites, seances, eleves, ecoles }), [aujourdhui, activites, seances, eleves, ecoles]);
  const trajets = useMemo(() => deplacements(jour.creneaux, trajet), [jour.creneaux, trajet]);
  const cestAujourdhui = jour.date === aujourdhui;
  const estPasse = (c: Creneau): boolean => cestAujourdhui && c.finMin !== null && c.finMin < maintenantMin();
  /* Un seul rendez-vous est déplié à la fois : par défaut le prochain rendez-vous d'élève (pas encore passé, pas encore encodé) ; un toucher en déplie un autre. */
  const prochain = jour.creneaux.find((c) => c.occ.activite.type === 'eleve' && c.occ.statut !== 'realise' && !estPasse(c));
  const deplie = choix === undefined ? prochain?.occ.cle : choix;

  const lignes = jour.creneaux.flatMap((c) => {
    const { cle } = c.occ;
    const apres = trajets.find((d) => d.de === c);
    const ligne = (
      <CreneauJournee key={cle} creneau={c} memos={memos} passe={estPasse(c)} montrerEcole={ecoles.length > 1}
        deplie={deplie === cle} onDeplier={(ouvrir) => setChoix(ouvrir ? cle : null)} {...gestes} />
    );
    return apres ? [ligne, <PhraseTrajet key={`${cle}-trajet`} d={apres} />] : [ligne];
  });

  return (
    <section className="liste-carte journee" aria-labelledby="titre-journee">
      <div className="liste-entete">
        <div>
          <h2 id="titre-journee">{cestAujourdhui ? 'Ma journée' : 'Prochains rendez-vous'}</h2>
          <p className="journee-date">{majuscule(jourComplet(jour.date))}</p>
        </div>
        <Button variante="discret" onClick={onAgenda}><IconeAgenda taille={16} /> Agenda</Button>
      </div>
      {lignes.length ? <ol className="creneaux">{lignes}</ol> : (
        <p className="vide-texte journee-vide">Rien de prévu dans les deux prochaines semaines. Planifiez vos accompagnements dans l’agenda.</p>
      )}
    </section>
  );
}
