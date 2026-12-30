import type { Changement } from '../../domain/agenda/index.ts';
import type { Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { DupliquerSeanceDialog } from '../seance/DupliquerSeanceDialog.tsx';
import { HorairesDialog } from './HorairesDialog.tsx';
import { MarquerCreneauxDialog } from './MarquerCreneauxDialog.tsx';
import { NoteJourDialog } from './NoteJourDialog.tsx';
import { allerALaSeance } from './seanceDuCours.ts';
import { SemaineTypeDialog } from './SemaineTypeDialog.tsx';
import { SuppressionCoursDialog } from './SuppressionCoursDialog.tsx';
import type { OccurrencesAgenda } from './useOccurrencesAgenda.ts';
import type { NotesEtMarquage } from './useNotesEtMarquage.ts';
import type { ReglagesAgenda } from './useReglagesAgenda.ts';
import type { SuppressionCours } from './useSuppressionCours.ts';

interface Props {
  magasin: Magasin;
  donnees: OccurrencesAgenda;
  jourCourant: string;
  aujourdhui: string;
  reglages: ReglagesAgenda;
  notes: NotesEtMarquage;
  suppression: SuppressionCours;
  /** Séance à dupliquer pour un autre élève ; `null` : fenêtre fermée. */
  aDupliquer: Seance | null;
  onFermerDuplication: () => void;
  /** Applique une semaine type, avec le message à annoncer. */
  onAppliquer: (c: Changement, message: string) => void;
}

/** Toutes les fenêtres de l'agenda, fermées tant que rien ne les ouvre. */
export function FenetresAgenda({ magasin, donnees, jourCourant, aujourdhui, reglages, notes, suppression, aDupliquer, onFermerDuplication, onAppliquer }: Props) {
  const activites = useMagasin(magasin, (e) => e.activites);
  const trajet = useMagasin(magasin, (e) => e.trajet);
  const semaineType = useMagasin(magasin, (e) => e.semaineType);
  const { eleves, seances, ecoles, horaires } = donnees;
  return (
    <>
      <DupliquerSeanceDialog source={aDupliquer} eleves={eleves} onFermer={onFermerDuplication} onDupliquer={(copie) => allerALaSeance(magasin, copie)} />

      <SemaineTypeDialog ouvert={reglages.semaineTypeOuverte} jour={jourCourant} aujourdhui={aujourdhui} modele={semaineType} periodes={horaires}
        eleves={eleves} activites={activites} seances={seances} onFermer={() => reglages.setSemaineTypeOuverte(false)}
        onEnregistrer={(m) => { void reglages.enregistrerSemaineType(m); }}
        onAppliquer={(c, n) => onAppliquer(c, `${n} activité${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''}`)} />

      <NoteJourDialog demande={notes.noteOuverte} ecoles={ecoles} activites={activites} seances={seances} eleves={eleves}
        onEnregistrer={notes.enregistrerNote} onSupprimer={(n) => notes.supprimerNote(n.id)} onFermer={() => notes.setNoteOuverte(null)}
        onEnregistrerEtMarquer={notes.enregistrerNoteEtMarquer} />

      <MarquerCreneauxDialog demande={notes.marquage} activites={activites} seances={seances} eleves={eleves} ecoles={ecoles}
        onConfirmer={(c) => { void notes.marquerCreneaux(c); }} onFermer={() => notes.setMarquage(null)} />

      <SuppressionCoursDialog demande={suppression.aSupprimer} eleves={eleves} seances={suppression.seancesLiees} serieEntiere={suppression.serieEntiere}
        onConfirmer={() => { void suppression.confirmer(); }} onAnnuler={suppression.abandonner} />

      <HorairesDialog ouvert={reglages.horairesOuverts} ecoles={ecoles} trajet={trajet} eleves={eleves} onFermer={() => reglages.setHorairesOuverts(false)}
        onEnregistrer={reglages.enregistrerEcoles} />
    </>
  );
}
