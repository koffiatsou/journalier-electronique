import { useState } from 'react';
import type { Aller } from '../../app/useRoute.ts';
import { fixerEnseignant, fixerManuel, nomAffiche } from '../../domain/eleves/index.ts';
import { peutDupliquer, sansPointNote, seanceEnDoublon } from '../../domain/journalier/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useToast } from '../../ui/Toast.tsx';
import { seanceDeLEleveVu, seanceVide, verifier } from './brouillon.ts';

interface Contexte {
  magasin: Magasin;
  s: Seance;
  /** Vrai quand on modifie une séance déjà au Journalier. */
  edition: boolean;
  eleves: readonly Eleve[];
  seances: readonly Seance[];
  onAller: Aller;
  /** Il manque une information obligatoire. */
  onRefus: () => void;
  /** Nouvelle séance enregistrée : la feuille passe à `suivante` ; `aDupliquer` est à proposer pour un autre élève. */
  onEnregistree: (suivante: Seance, aDupliquer: Seance | null) => void;
}

/** Enregistrement de la séance : vérifications, avertissements à confirmer, écriture, puis ce qui vient après. */
export function useEnregistrementSeance({ magasin, s, edition, eleves, seances, onAller, onRefus, onEnregistree }: Contexte) {
  const { annoncer, annoncerEchec } = useToast();
  const [doublon, setDoublon] = useState<Seance | null>(null);
  const [videAConfirmer, setVideAConfirmer] = useState(false);

  /** Écrit la séance ; renvoie `null` après un échec. */
  const ecrire = async (): Promise<Seance | null> => {
    const eleve = eleves.find((e) => e.id === s.eleveId);
    const avant = seances.find((x) => x.id === s.id);
    const aEnregistrer = fixerManuel(fixerEnseignant(s, eleve), eleve);
    try {
      await magasin.enregistrerSeance(aEnregistrer);
    } catch (e) {
      // On s'arrête là : la saisie et son brouillon restent, l'agent peut réessayer.
      annoncerEchec('La séance n’est pas enregistrée, votre saisie reste à l’écran', e);
      return null;
    }
    // Une matière ajoutée ou changée ici est gardée au dossier ; une ancienne, retirée du dossier depuis, n'y revient pas.
    if (s.matiere !== avant?.matiere || s.eleveId !== avant?.eleveId) {
      try {
        await magasin.retenirMatiere(s.eleveId, s.matiere);
      } catch (e) {
        annoncerEchec('La séance est enregistrée, mais sa matière n’a pas pu être ajoutée au dossier de l’élève', e);
      }
    }
    await magasin.effacerBrouillonSeance();
    return aEnregistrer;
  };

  const terminer = (enregistree: Seance) => {
    // Élève absent, un autre élève vu à la place : sa séance est préparée au même créneau.
    const suivante = seanceDeLEleveVu(s, eleves, seances);
    const nomSuivant = suivante ? nomAffiche(eleves.find((e) => e.id === suivante.eleveId) ?? { prenom: '', nom: '' }) : '';
    const voirJournalier = () => onAller('journalier', { eleve: s.eleveId });
    if (edition) {
      const encoder = suivante ? { libelle: `Encoder la séance de ${nomSuivant}`, faire: () => { magasin.preparerSeance(suivante); onAller('seance'); } } : undefined;
      annoncer('Séance modifiée', encoder);
      voirJournalier();
      return;
    }
    annoncer(suivante ? `Séance enregistrée. Séance de ${nomSuivant} à encoder, même créneau.` : 'Séance enregistrée', { libelle: 'Voir dans le Journalier', faire: voirJournalier });
    // Élève vu à la place : l'écran tient déjà sa séance préparée ; une duplication la jetterait sans prévenir.
    onEnregistree(suivante ?? seanceVide(s.eleveId, s.date), suivante || !peutDupliquer(enregistree) ? null : enregistree);
  };

  /** `acquis` : ce que l'agent a déjà confirmé après avertissement (séance sans point noté, doublon) : on ne le lui redemande pas. */
  const enregistrer = async (acquis: { vide?: boolean; doublon?: boolean } = {}) => {
    if (!verifier(s).ok) { onRefus(); return; }
    if (sansPointNote(s) && !acquis.vide) { setVideAConfirmer(true); return; }
    setVideAConfirmer(false);
    const enConflit = seanceEnDoublon(seances, s);
    if (enConflit && !acquis.doublon) { setDoublon(enConflit); return; }
    setDoublon(null);
    const enregistree = await ecrire();
    if (enregistree) terminer(enregistree);
  };

  return { enregistrer, doublon, videAConfirmer, fermerDoublon: () => setDoublon(null), fermerVide: () => setVideAConfirmer(false) };
}

export type Enregistrement = ReturnType<typeof useEnregistrementSeance>;
