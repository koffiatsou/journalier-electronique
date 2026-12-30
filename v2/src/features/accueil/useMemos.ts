import { useState } from 'react';
import { basculerMemo, creerMemo, remettreMemo, retirerMemo, viderFaits } from '../../domain/accueil/index.ts';
import type { Memo } from '../../domain/accueil/index.ts';
import type { Magasin } from '../../state/store.ts';
import { useToast } from '../../ui/Toast.tsx';

/** Cible d'un mémo, telle que la liste « Pour qui » l'écrit : `e:<élève>`, `c:<école>` ou vide (pour moi). */
export const cibleEleve = (id: string): string => `e:${id}`;
export const cibleEcole = (id: string): string => `c:${id}`;

function lireCible(cible: string): { eleveId?: string; ecoleId?: string } {
  const [genre, id] = [cible.slice(0, 1), cible.slice(2)];
  if (genre === 'e') return { eleveId: id };
  return genre === 'c' ? { ecoleId: id } : {};
}

/** Mémos de l'accueil : saisie d'un nouveau mémo et changements de la liste. */
export function useMemos(magasin: Magasin) {
  const { annoncer, annoncerEchec } = useToast();
  const [texte, setTexte] = useState('');
  const [cible, setCible] = useState('');

  /** Toujours à partir de la liste du moment (pas de celle de l'écran) : deux gestes rapprochés ne s'écrasent pas. */
  const changer = async (f: (liste: Memo[]) => Memo[]): Promise<boolean> => {
    try {
      await magasin.enregistrerMemos(f(magasin.lire().memos));
      return true;
    } catch (e) {
      annoncerEchec('Le changement dans les mémos n’est pas enregistré', e);
      return false;
    }
  };

  const ajouter = async () => {
    const memo = creerMemo(texte, lireCible(cible));
    if (!memo) return;
    setTexte('');
    setCible('');
    if (await changer((liste) => [memo, ...liste])) return;
    // Le texte revient dans le champ, sauf si un autre mémo y est déjà commencé.
    setTexte((actuel) => actuel || texte);
    setCible((actuelle) => actuelle || cible);
  };

  /** Retire un mémo, puis propose « Annuler » pendant quelques secondes : la croix est petite et se touche sans le vouloir. */
  const supprimer = async (m: Memo) => {
    const position = magasin.lire().memos.findIndex((x) => x.id === m.id);
    if (!(await changer((liste) => retirerMemo(liste, m.id)))) return;
    annoncer('Mémo supprimé', { libelle: 'Annuler', faire: () => { void changer((liste) => remettreMemo(liste, m, position)); } });
  };

  return {
    texte, setTexte, cible, setCible, ajouter, supprimer,
    basculer: (id: string) => { void changer((liste) => basculerMemo(liste, id)); },
    retirerFaits: () => { void changer(viderFaits); }
  };
}

export type GestionMemos = ReturnType<typeof useMemos>;
