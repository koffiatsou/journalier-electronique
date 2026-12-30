import { useState } from 'react';
import { seancesDuCours, supprimer } from '../../domain/agenda/index.ts';
import type { Occurrence, Portee } from '../../domain/agenda/index.ts';
import type { Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import type { ContexteToast } from '../../ui/Toast.tsx';

interface Options extends ContexteToast {
  magasin: Magasin;
  seances: readonly Seance[];
  /** Referme le panneau de l'activité supprimée. */
  fermerPanneau: () => void;
}

/** Suppression en deux temps : le bouton ouvre une confirmation (même geste que dans le Journalier), jamais de suppression d'un seul toucher. */
export function useSuppressionCours({ magasin, seances, fermerPanneau, annoncer, annoncerEchec }: Options) {
  const [aSupprimer, setASupprimer] = useState<{ occ: Occurrence; portee: Portee } | null>(null);
  const demander = (o: Occurrence, portee: Portee) => setASupprimer({ occ: o, portee });
  /** Série entière : les séances encodées restent au Journalier ; un seul geste n'efface jamais des semaines de travail. */
  const serieEntiere = aSupprimer?.portee === 'serie' && aSupprimer.occ.activite.repetition === 'hebdomadaire';
  const seancesLiees = aSupprimer ? seancesDuCours(aSupprimer.occ, seances) : [];

  const confirmer = async () => {
    if (!aSupprimer) return;
    const { occ, portee } = aSupprimer;
    const aRetirer = serieEntiere ? [] : seancesLiees;
    setASupprimer(null);
    fermerPanneau();
    try {
      for (const s of aRetirer) await magasin.supprimerSeance(s.id);
      // Un cours venu du Journalier n'a rien d'enregistré dans l'agenda.
      if (!occ.seanceId) await magasin.changerAgenda(supprimer(occ, portee));
      annoncer(aRetirer.length ? 'Cours et séance supprimés' : 'Activité supprimée');
    } catch (e) {
      annoncerEchec('La suppression n’a pas pu être faite en entier', e);
    }
  };

  return { aSupprimer, serieEntiere, seancesLiees, demander, confirmer, abandonner: () => setASupprimer(null) };
}

export type SuppressionCours = ReturnType<typeof useSuppressionCours>;
