import { useEffect, useRef } from 'react';
import { changementDefaire, preparerDefaire, raccourciAgenda } from '../../domain/agenda/index.ts';
import type { Changement, Defaire } from '../../domain/agenda/index.ts';
import type { Magasin } from '../../state/store.ts';
import type { ActionToast } from '../../ui/Toast.tsx';
import { toucheAilleurs } from './usePressePapiers.ts';

interface Options {
  magasin: Magasin;
  annoncer: (texte: string, action?: ActionToast) => void;
  annoncerEchec: (quoi: string, erreur: unknown) => void;
}

const DEJA_CHANGE = 'Impossible d’annuler : cette activité a été modifiée depuis (ou synchronisée). Rien n’a été changé.';

/**
 * Annuler le dernier collage, déplacement, copie ou changement de durée de l'agenda (lot P8) : bouton « Annuler » du
 * message, ou Ctrl+Z (⌘+Z sur Mac). Une seule action se défait ; une modification faite ailleurs entre-temps l'empêche.
 * Renvoie la fonction qui applique un changement en le rendant annulable.
 */
export function useDefaire({ magasin, annoncer, annoncerEchec }: Options): (c: Changement, message: string) => void {
  const dernier = useRef<Defaire | null>(null);

  const defaire = () => {
    const d = dernier.current;
    dernier.current = null;
    if (!d) { annoncer('Rien à annuler dans l’agenda.'); return; }
    const retour = changementDefaire(d, magasin.lire().activites, new Date().toISOString());
    if (!retour) { annoncer(DEJA_CHANGE); return; }
    void magasin.changerAgenda(retour)
      .then(() => annoncer(`Annulé : ${(d.libelle.split('.')[0] ?? '').toLowerCase()}.`))
      .catch((e: unknown) => {
        // Rien n'a été écrit : Ctrl+Z peut être réessayé, sauf si un autre geste a eu lieu entre-temps.
        dernier.current ??= d;
        annoncerEchec('L’annulation n’a pas pu être enregistrée', e);
      });
  };

  const appliquerAnnulable = (c: Changement, message: string) => {
    const d = preparerDefaire(c, magasin.lire().activites, message);
    void magasin.changerAgenda(c).then(() => {
      dernier.current = d;
      annoncer(message, { libelle: 'Annuler', faire: defaire });
    }).catch((e: unknown) => annoncerEchec('L’agenda n’a pas changé, le geste n’a pas pu être enregistré', e));
  };

  const actuel = useRef(defaire);
  actuel.current = defaire;
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (raccourciAgenda(e) !== 'defaire' || toucheAilleurs(e)) return;
      e.preventDefault();
      actuel.current();
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, []);

  return appliquerAnnulable;
}
