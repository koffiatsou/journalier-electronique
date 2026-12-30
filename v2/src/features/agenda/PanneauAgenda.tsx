import { annuler, heuresDe, libelleHeures, marquerRealisee } from '../../domain/agenda/index.ts';
import type { Changement, Occurrence, Portee } from '../../domain/agenda/index.ts';
import { peutDupliquer } from '../../domain/journalier/index.ts';
import type { Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { Panneau } from './Panneau.tsx';
import type { Brouillon } from './Panneau.tsx';
import { PanneauSeance } from './PanneauSeance.tsx';
import { allerALaSeance, encoderCours, seanceDeOccurrence } from './seanceDuCours.ts';
import type { OccurrencesAgenda } from './useOccurrencesAgenda.ts';

interface Props {
  magasin: Magasin;
  donnees: OccurrencesAgenda;
  /** Case sélectionnée, ou `null`. */
  occurrence: Occurrence | null;
  /** Nouvelle activité en cours de saisie, ou `null`. */
  brouillon: Brouillon | null;
  appliquer: (c: Changement, message?: string) => Promise<boolean>;
  onFermer: () => void;
  /** Garde l'activité pour la coller ailleurs. */
  onGarder: (o: Occurrence, mode: 'copie' | 'coupe') => void;
  onDupliquerSeance: (s: Seance) => void;
  onSupprimer: (o: Occurrence, portee: Portee) => void;
  onMatiere: (eleveId: string, matiere: string) => void;
}

const rien = (): void => undefined;

/** Panneau de la séance encodée sans planification. */
function PanneauDeSeance({ magasin, donnees, occurrence: o, onFermer, onDupliquerSeance, onSupprimer }: Props & { occurrence: Occurrence }) {
  const { eleves, seances, horaires, plusieurs, ecoleDe } = donnees;
  const seance = seanceDeOccurrence(o, seances);
  return (
    <PanneauSeance occurrence={o} periodes={horaires} eleves={eleves} seance={seance}
      heures={plusieurs ? libelleHeures(heuresDe(ecoleDe(o), o.debut, o.fin)) : undefined}
      onOuvrir={() => { if (seance) allerALaSeance(magasin, seance); }}
      onDupliquer={seance && peutDupliquer(seance) ? () => onDupliquerSeance(seance) : undefined}
      onSupprimer={(x) => onSupprimer(x, 'occurrence')} onFermer={onFermer} />
  );
}

/** Panneau d'une activité planifiée. */
function PanneauDActivite({ magasin, donnees, occurrence, appliquer, onFermer, onGarder, onDupliquerSeance, onSupprimer, onMatiere }: Props & { occurrence: Occurrence }) {
  const { eleves, seances, ecoles } = donnees;
  const seance = seanceDeOccurrence(occurrence, seances);
  return (
    <Panneau occurrence={occurrence} ecoles={ecoles} nouveau={null} eleves={eleves}
      onChanger={(c) => appliquer(c, 'Activité enregistrée')} onFermer={onFermer}
      onEncoder={(o) => encoderCours(magasin, o, eleves, seances)}
      onDupliquerSeance={seance && peutDupliquer(seance) ? () => onDupliquerSeance(seance) : undefined}
      onCopier={(o) => onGarder(o, 'copie')} onCouper={(o) => onGarder(o, 'coupe')}
      onAnnuler={(o) => { void appliquer(annuler(o, o.statut !== 'annule'), o.statut === 'annule' ? 'Activité rétablie' : 'Activité annulée'); onFermer(); }}
      onRealiser={(o) => { void appliquer(marquerRealisee(o, o.statut !== 'realise')); onFermer(); }}
      onSupprimer={onSupprimer} onMatiere={onMatiere} />
  );
}

/** Panneau d'une nouvelle activité : sa saisie est gardée en brouillon. */
function PanneauDeCreation({ magasin, donnees, brouillon, appliquer, onFermer, onMatiere }: Props) {
  const retrouve = useMagasin(magasin, (s) => s.brouillonActivite);
  const { eleves, seances, ecoles } = donnees;
  return (
    <Panneau occurrence={null} ecoles={ecoles} nouveau={brouillon} eleves={eleves}
      onChanger={(c) => appliquer(c, 'Activité ajoutée')} onFermer={onFermer}
      onEncoder={(o) => encoderCours(magasin, o, eleves, seances)}
      onCopier={rien} onCouper={rien} onAnnuler={rien} onRealiser={rien} onSupprimer={rien} onMatiere={onMatiere}
      brouillon={retrouve} onSaisie={(c) => magasin.enregistrerBrouillonActivite(c)} onEffacerBrouillon={() => { void magasin.effacerBrouillonActivite(); }} />
  );
}

/** Le panneau à côté de l'agenda. La clé fait repartir la saisie de zéro quand on touche une autre case. */
export function PanneauAgenda(props: Props) {
  const { occurrence, brouillon } = props;
  if (occurrence?.seanceId) return <PanneauDeSeance key={occurrence.cle} {...props} occurrence={occurrence} />;
  if (occurrence) return <PanneauDActivite key={occurrence.cle} {...props} occurrence={occurrence} />;
  if (brouillon) return <PanneauDeCreation key={`n-${brouillon.date}-${brouillon.debut}`} {...props} />;
  return null;
}
