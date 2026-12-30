import { useState } from 'react';
import { poserNoteJour, retirerNoteJour, seancesMarquees } from '../../domain/agenda/index.ts';
import { phraseEchec } from '../../domain/echec.ts';
import type { Magasin } from '../../state/store.ts';
import type { ContexteToast } from '../../ui/Toast.tsx';
import { seanceVide } from '../seance/brouillon.ts';
import type { ChoixMarquage, DemandeMarquage } from './MarquerCreneauxDialog.tsx';
import type { DemandeNoteJour, SaisieNoteJour } from './NoteJourDialog.tsx';

interface Options extends ContexteToast { magasin: Magasin }

/** Fenêtre « Note du jour ». Les notes sont relues dans le magasin au moment d'écrire : une copie tenue par l'écran effacerait un changement reçu entre-temps. */
function useNoteJour({ magasin, annoncer, annoncerEchec }: Options) {
  const [noteOuverte, setNoteOuverte] = useState<DemandeNoteJour | null>(null);

  /**
   * Enregistre la note et ferme sa fenêtre. En cas d'échec, renvoie la phrase à montrer dans la fenêtre, qui reste ouverte
   * avec la saisie ; `null` quand la note est écrite.
   */
  const enregistrerNote = async (saisie: SaisieNoteJour): Promise<string | null> => {
    const liste = poserNoteJour(magasin.lire().notesJour, saisie);
    if (!liste) return 'La note n’est pas complète.';
    try {
      await magasin.enregistrerNotesJour(liste);
    } catch (e) {
      return phraseEchec('La note de journée n’est pas enregistrée', e);
    }
    setNoteOuverte(null);
    annoncer('Note de journée enregistrée');
    return null;
  };

  const supprimerNote = (id: string) => {
    setNoteOuverte(null);
    void magasin.enregistrerNotesJour(retirerNoteJour(magasin.lire().notesJour, id))
      .then(() => annoncer('Note de journée supprimée'))
      .catch((e: unknown) => annoncerEchec('La note de journée n’a pas pu être supprimée', e));
  };

  return { noteOuverte, setNoteOuverte, enregistrerNote, supprimerNote };
}

/** Fenêtre « Je suis absent(e) » / « Cours suspendus » : une séance par créneau d'élève, avec le motif choisi. */
function useMarquage({ magasin, annoncer, annoncerEchec }: Options) {
  const [marquage, setMarquage] = useState<DemandeMarquage | null>(null);

  const marquerCreneaux = async (choix: ChoixMarquage) => {
    setMarquage(null);
    const nouvelles = seancesMarquees(choix.aMarquer, magasin.lire().eleves, choix.marquage, seanceVide);
    const quoi = choix.marquage.presence === 'absent_agent' ? '« Agent du pôle absent »' : '« Cours suspendu »';
    let marques = 0;
    try {
      for (const s of nouvelles) {
        await magasin.enregistrerSeance(s);
        marques += 1;
      }
      annoncer(nouvelles.length === 1 ? `1 créneau marqué ${quoi}` : `${nouvelles.length} créneaux marqués ${quoi}`);
    } catch (e) {
      annoncerEchec(`${marques} créneau${marques > 1 ? 'x' : ''} sur ${nouvelles.length} marqué${marques > 1 ? 's' : ''} seulement`, e);
    }
  };

  return { marquage, setMarquage, marquerCreneaux };
}

/** Notes de journée et créneaux marqués d'un coup : une note peut mener au marquage. */
export function useNotesEtMarquage(options: Options) {
  const note = useNoteJour(options);
  const marquage = useMarquage(options);
  const enregistrerNoteEtMarquer = async (saisie: SaisieNoteJour, demande: DemandeMarquage): Promise<string | null> => {
    const echec = await note.enregistrerNote(saisie);
    if (!echec) marquage.setMarquage(demande);
    return echec;
  };
  return { ...note, ...marquage, enregistrerNoteEtMarquer };
}

export type NotesEtMarquage = ReturnType<typeof useNotesEtMarquage>;
