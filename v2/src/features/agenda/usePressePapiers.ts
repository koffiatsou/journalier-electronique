import { useEffect, useRef, useState } from 'react';
import { coller, peutCopier, raccourciAgenda, remarquesCollage } from '../../domain/agenda/index.ts';
import type { Changement, CibleCollage, ModeCollage, Occurrence, PressePapiers } from '../../domain/agenda/index.ts';

interface Options {
  /** Case sélectionnée : ce que Ctrl/Cmd + C ou X garde. */
  selection: Occurrence | null;
  /** Cases affichées : sert à prévenir d'un créneau déjà occupé. */
  occurrences: readonly Occurrence[];
  /** Applique un changement (annulable : voir `useDefaire`). */
  appliquer: (c: Changement, message: string) => void;
  annoncer: (texte: string) => void;
}

/** Ce que l'écran de l'agenda reçoit : l'activité gardée et les gestes de copie. */
export interface Collage {
  pp: PressePapiers | null;
  garder: (o: Occurrence, mode: ModeCollage) => void;
  collerSur: (cible: CibleCollage) => void;
  terminer: () => void;
}

const SANS_COPIE = 'Une séance encodée sans planification ne se copie pas ici : ouvrez-la et choisissez « Dupliquer pour un autre élève ».';

/** Vrai quand la touche part d'un champ de saisie ou qu'une fenêtre est ouverte : Ctrl+C / V y gardent leur sens habituel. */
export function toucheAilleurs(e: KeyboardEvent): boolean {
  const el = e.target instanceof Element ? e.target : null;
  if (el?.closest('input, textarea, select, [contenteditable="true"]')) return true;
  return document.querySelector('[aria-modal="true"], dialog[open]') !== null;
}

/**
 * Créneau sous le pointeur : une case de la grille (jour et période) ou une case du mois (jour seulement : on garde
 * la période de l'activité). `null` hors de l'agenda.
 */
export function cibleSous(x: number, y: number, debutParDefaut: number): CibleCollage | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const c = el.closest<HTMLElement>('[data-date]');
    if (!c?.dataset.date) continue;
    const periode = c.dataset.periode;
    return { date: c.dataset.date, debut: periode === undefined ? debutParDefaut : Number(periode) };
  }
  return null;
}

/**
 * Copier, couper et coller dans l'agenda (lot P7). Au clavier : Ctrl+C / Ctrl+X sur la case sélectionnée, puis Ctrl+V
 * colle sur le créneau sous la souris (Cmd sur Mac) ; Échap termine. Au doigt ou à la souris : boutons du panneau, puis
 * un toucher sur un créneau (voir le bandeau). Une copie se colle autant de fois que voulu ; un déplacement, une fois.
 */
export function usePressePapiers({ selection, occurrences, appliquer, annoncer }: Options): Collage {
  const [pp, setPp] = useState<PressePapiers | null>(null);
  const pointeur = useRef<{ x: number; y: number } | null>(null);

  const garder = (o: Occurrence, mode: ModeCollage) => {
    if (!peutCopier(o)) { annoncer(SANS_COPIE); return; }
    setPp({ o, mode });
  };

  const collerSur = (cible: CibleCollage) => {
    if (!pp) return;
    const changement = coller(pp, cible);
    if (pp.mode === 'coupe') setPp(null);
    if (!changement) return;
    const remarques = remarquesCollage(pp, cible, occurrences);
    appliquer(changement, [pp.mode === 'copie' ? 'Activité collée.' : 'Activité déplacée.', ...remarques].join(' '));
  };

  const terminer = () => setPp(null);

  // Les écouteurs sont posés une fois : ils lisent toujours l'état le plus récent par cette référence.
  const actuel = useRef({ pp, selection, garder, collerSur, terminer, annoncer });
  actuel.current = { pp, selection, garder, collerSur, terminer, annoncer };

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      const action = raccourciAgenda(e);
      // Ctrl/Cmd+Z est traité par `useDefaire`.
      if (!action || action === 'defaire' || toucheAilleurs(e)) return;
      const a = actuel.current;
      if (action === 'terminer') {
        if (a.pp) { e.preventDefault(); a.terminer(); }
        return;
      }
      if (action === 'coller') {
        if (!a.pp) return;
        e.preventDefault();
        const p = pointeur.current;
        const cible = p ? cibleSous(p.x, p.y, a.pp.o.debut) : null;
        if (cible) a.collerSur(cible);
        else a.annoncer('Placez la souris sur le créneau voulu, puis recommencez (ou cliquez ce créneau).');
        return;
      }
      // Copier un texte sélectionné dans la page reste la copie habituelle.
      if (!a.selection || globalThis.getSelection?.()?.toString()) return;
      e.preventDefault();
      a.garder(a.selection, action === 'copier' ? 'copie' : 'coupe');
    };
    const suivre = (e: PointerEvent) => { pointeur.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('keydown', surTouche);
    window.addEventListener('pointermove', suivre, { passive: true });
    return () => {
      window.removeEventListener('keydown', surTouche);
      window.removeEventListener('pointermove', suivre);
    };
  }, []);

  return { pp, garder, collerSur, terminer };
}
