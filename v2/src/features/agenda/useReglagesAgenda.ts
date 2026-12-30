import { useState } from 'react';
import type { Ecole, ErreurEcole, SemaineType } from '../../domain/agenda/index.ts';
import { phraseEchec } from '../../domain/echec.ts';
import type { Magasin } from '../../state/store.ts';
import type { ContexteToast } from '../../ui/Toast.tsx';

interface Options extends ContexteToast {
  magasin: Magasin;
  /** Appelé une fois les écoles écrites : l'école du filtre a pu être retirée. */
  onEcolesChangees: () => void;
}

/** Fenêtres « Horaires » et « Semaine type » : ouverture, fermeture et écriture. */
export function useReglagesAgenda({ magasin, annoncer, annoncerEchec, onEcolesChangees }: Options) {
  const [horairesOuverts, setHorairesOuverts] = useState(false);
  const [semaineTypeOuverte, setSemaineTypeOuverte] = useState(false);

  const enregistrerSemaineType = async (modele: SemaineType | null) => {
    try {
      await magasin.enregistrerSemaineType(modele);
      annoncer(modele ? 'Semaine type enregistrée' : 'Semaine type supprimée');
    } catch (e) {
      // La notification passerait sous la fenêtre ; rien n'y est tapé, la fermer ne perd rien.
      setSemaineTypeOuverte(false);
      annoncerEchec(modele ? 'La semaine type n’est pas enregistrée' : 'La semaine type n’a pas pu être supprimée', e);
    }
  };

  /** Écrit les écoles et leurs horaires. Un échec s'affiche dans la fenêtre, avec les erreurs de saisie : rien n'y est perdu. */
  const enregistrerEcoles = async (liste: readonly Ecole[], minutes: number): Promise<ErreurEcole[]> => {
    let erreurs: ErreurEcole[];
    try {
      erreurs = await magasin.changerEcoles(liste, minutes);
    } catch (e) {
      return [{ ecoleId: '', message: phraseEchec('Les horaires ne sont pas enregistrés', e) }];
    }
    if (!erreurs.length) {
      setHorairesOuverts(false);
      onEcolesChangees();
      annoncer(liste.length > 1 ? 'Écoles et horaires enregistrés' : 'Horaires enregistrés');
    }
    return erreurs;
  };

  return { horairesOuverts, setHorairesOuverts, semaineTypeOuverte, setSemaineTypeOuverte, enregistrerSemaineType, enregistrerEcoles };
}

export type ReglagesAgenda = ReturnType<typeof useReglagesAgenda>;
