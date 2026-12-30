import { useEffect, useRef, useState } from 'react';
import { heuresLibresDe } from '../../domain/agenda/index.ts';
import type { Occurrence } from '../../domain/agenda/index.ts';

export interface Cible { date: string; debut: number; fin?: number }
export type ModeGeste = 'deplacer' | 'dupliquer' | 'etirer';

/** Activité en cours de déplacement, de copie ou d'étirement, et l'endroit visé. */
export interface Geste { o: Occurrence; mode: ModeGeste; cible: Cible }
/** Sélection en cours sur des cases vides d'un même jour : de la période de départ à la période sous le pointeur. */
export interface SelectionCases { date: string; depart: number; courant: number }

/** Ce qu'il faut d'un `pointerdown`, qu'il vienne de React ou du navigateur. */
export interface AppuiPointeur { button: number; pointerType: string; clientX: number; clientY: number; stopPropagation(): void }

export interface RappelsGrille {
  onCreer: (date: string, debut: number, fin: number) => void;
  onGeste: (o: Occurrence, mode: ModeGeste, cible: Cible) => void;
}

/** À la souris, un geste commence après ce déplacement (px) : en dessous, c'est un clic. */
const SEUIL = 5;
/** Au doigt, un geste commence après cet appui (ms) ; un déplacement plus tôt fait défiler la page. */
const APPUI_LONG = 320;
/** Au doigt, déplacement (px) au-delà duquel l'appui est un défilement. */
const TOLERANCE_APPUI = 10;
/** Petite vibration (ms) quand l'appui long est reconnu. */
const VIBRATION = 15;

/** Appui en cours : pas encore un geste tant que `actif` est faux. */
interface Appui { x: number; y: number; actif: boolean; tactile: boolean; minuteur: number | undefined }
type SuiviGeste = Appui & { o: Occurrence; mode: ModeGeste };
type SuiviCreation = Appui & SelectionCases;

/** État des gestes, hors de React : lu et écrit par les écouteurs de la fenêtre, posés une seule fois. */
interface Suivi {
  geste: SuiviGeste | null;
  creation: SuiviCreation | null;
  /** Dernière cible valable du geste : c'est elle qui compte quand le pointeur est relâché hors de la grille. */
  dernier: Geste | null;
}

type EtatAppui = 'attente' | 'annule' | 'actif';

function nouvelAppui(e: AppuiPointeur): Appui {
  return { x: e.clientX, y: e.clientY, actif: false, tactile: e.pointerType === 'touch', minuteur: undefined };
}

/** Au doigt, `actif` passe à vrai après l'appui long, si l'appui est toujours en cours. */
function attendreAppuiLong(appui: Appui, enCours: () => boolean, commence?: () => void): void {
  if (!appui.tactile) return;
  appui.minuteur = window.setTimeout(() => {
    if (!enCours()) return;
    appui.actif = true;
    navigator.vibrate?.(VIBRATION);
    commence?.();
  }, APPUI_LONG);
}

/** Dit si le pointeur a assez bougé pour un geste (souris), ou trop tôt pour un appui long (doigt). */
function suivreAppui(appui: Appui, e: PointerEvent): EtatAppui {
  if (appui.actif) return 'actif';
  const distance = Math.hypot(e.clientX - appui.x, e.clientY - appui.y);
  if (appui.tactile) {
    if (distance <= TOLERANCE_APPUI) return 'attente';
    window.clearTimeout(appui.minuteur);
    return 'annule';
  }
  if (distance < SEUIL) return 'attente';
  appui.actif = true;
  return 'actif';
}

/** Retrouve la case (jour, période) sous le pointeur. */
function caseSous(x: number, y: number): Cible | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const c = el.closest<HTMLElement>('[data-date]');
    if (c?.dataset.date && c.dataset.periode !== undefined) return { date: c.dataset.date, debut: Number(c.dataset.periode) };
  }
  return null;
}

/** Geste correspondant à la case sous le pointeur ; Alt, Ctrl ou ⌘ copie au lieu de déplacer. */
function gesteVers(s: SuiviGeste, c: Cible, e: PointerEvent): Geste {
  if (s.mode === 'etirer') {
    return { o: s.o, mode: 'etirer', cible: { date: s.o.date, debut: s.o.debut, fin: Math.max(s.o.debut, c.debut) } };
  }
  return { o: s.o, mode: e.altKey || e.ctrlKey || e.metaKey ? 'dupliquer' : 'deplacer', cible: c };
}

/** Vrai quand le geste ramène l'activité là où elle était : rien à écrire. */
function sansEffet({ o, mode, cible }: Geste): boolean {
  if (mode === 'dupliquer') return false;
  return cible.date === o.date && cible.debut === o.debut && (mode !== 'etirer' || cible.fin === o.fin);
}

/**
 * Un écouteur « touchmove » non passif oblige le navigateur à attendre le script avant chaque défilement : on ne le pose
 * que pendant un geste au doigt (`armer`), jamais en permanence sur la page.
 */
function creerBlocageDefilement(suivi: Suivi): { armer: () => void; desarmer: () => void } {
  const bloquer = (e: TouchEvent) => {
    if (suivi.geste?.actif || suivi.creation?.actif) e.preventDefault();
  };
  return {
    armer: () => window.addEventListener('touchmove', bloquer, { passive: false }),
    desarmer: () => window.removeEventListener('touchmove', bloquer)
  };
}

interface Affichage {
  suivi: Suivi;
  desarmer: () => void;
  montrerGeste: (g: Geste | null) => void;
  montrerCreation: (s: SelectionCases | null) => void;
  /** Le navigateur envoie un clic après le relâchement : il ne doit rien ouvrir. */
  ignorerClic: () => void;
  rappels: () => RappelsGrille;
}

function bougerCreation(n: SuiviCreation, e: PointerEvent, { suivi, desarmer, montrerCreation }: Affichage): void {
  const etat = suivreAppui(n, e);
  if (etat === 'annule') {
    suivi.creation = null;
    desarmer();
  }
  if (etat !== 'actif') return;
  e.preventDefault();
  const c = caseSous(e.clientX, e.clientY);
  // On reste dans la colonne du jour de départ ; hors de la colonne, la sélection garde sa dernière taille.
  if (c?.date !== n.date) return;
  n.courant = c.debut;
  montrerCreation({ date: n.date, depart: n.depart, courant: c.debut });
}

function bougerGeste(s: SuiviGeste, e: PointerEvent, { suivi, desarmer, montrerGeste }: Affichage): void {
  const etat = suivreAppui(s, e);
  if (etat === 'annule') {
    suivi.geste = null;
    desarmer();
  }
  if (etat !== 'actif') return;
  e.preventDefault();
  const c = caseSous(e.clientX, e.clientY);
  if (!c) return;
  suivi.dernier = gesteVers(s, c, e);
  montrerGeste(suivi.dernier);
}

function finirCreation(n: SuiviCreation, { suivi, montrerCreation, ignorerClic, rappels }: Affichage): void {
  window.clearTimeout(n.minuteur);
  suivi.creation = null;
  montrerCreation(null);
  if (!n.actif) return;
  ignorerClic();
  rappels().onCreer(n.date, Math.min(n.depart, n.courant), Math.max(n.depart, n.courant));
}

function finirGeste({ suivi, montrerGeste, ignorerClic, rappels }: Affichage): void {
  const { geste: s, dernier: g } = suivi;
  window.clearTimeout(s?.minuteur);
  suivi.geste = null;
  suivi.dernier = null;
  if (s?.actif && g) {
    ignorerClic();
    if (!sansEffet(g)) rappels().onGeste(g.o, g.mode, g.cible);
  }
  montrerGeste(null);
}

/** Suit le pointeur sur toute la fenêtre ; renvoie la fonction qui retire les écouteurs. */
function ecouterPointeur(a: Affichage): () => void {
  const bouger = (e: PointerEvent) => {
    if (a.suivi.creation) bougerCreation(a.suivi.creation, e, a);
    else if (a.suivi.geste) bougerGeste(a.suivi.geste, e, a);
  };
  const finir = () => {
    a.desarmer();
    if (a.suivi.creation) finirCreation(a.suivi.creation, a);
    else finirGeste(a);
  };
  window.addEventListener('pointermove', bouger, { passive: false });
  window.addEventListener('pointerup', finir);
  window.addEventListener('pointercancel', finir);
  return () => {
    a.desarmer();
    window.removeEventListener('pointermove', bouger);
    window.removeEventListener('pointerup', finir);
    window.removeEventListener('pointercancel', finir);
  };
}

/** Gestes de la grille : glisser une activité, étirer sa poignée, glisser sur des cases vides pour créer. */
export function useGestesGrille(rappels: RappelsGrille) {
  const [geste, montrerGeste] = useState<Geste | null>(null);
  const [creation, montrerCreation] = useState<SelectionCases | null>(null);
  const suivi = useRef<Suivi>({ geste: null, creation: null, dernier: null }).current;
  const [defilement] = useState(() => creerBlocageDefilement(suivi));
  const clicIgnore = useRef(false);
  const actuels = useRef(rappels);
  actuels.current = rappels;

  useEffect(() => ecouterPointeur({
    suivi,
    desarmer: defilement.desarmer,
    montrerGeste,
    montrerCreation,
    ignorerClic: () => {
      clicIgnore.current = true;
      setTimeout(() => { clicIgnore.current = false; }, 0);
    },
    rappels: () => actuels.current
  }), [suivi, defilement]);

  const commencer = (e: AppuiPointeur, o: Occurrence, mode: ModeGeste) => {
    // Une séance sans planification suit la séance ; des heures libres se changent dans le panneau.
    if (e.button !== 0 || o.seanceId || heuresLibresDe(o.activite)) return;
    const s: SuiviGeste = { ...nouvelAppui(e), o, mode };
    if (s.tactile) defilement.armer();
    attendreAppuiLong(s, () => suivi.geste === s);
    suivi.geste = s;
    if (mode === 'etirer') e.stopPropagation();
  };

  const commencerCreation = (e: AppuiPointeur, date: string, periode: number) => {
    if (e.button !== 0) return;
    const depart: SelectionCases = { date, depart: periode, courant: periode };
    const s: SuiviCreation = { ...nouvelAppui(e), ...depart };
    if (s.tactile) defilement.armer();
    attendreAppuiLong(s, () => suivi.creation === s, () => montrerCreation(depart));
    suivi.creation = s;
  };

  return { geste, creation, commencer, commencerCreation, clicIgnore };
}

export type GestesGrille = ReturnType<typeof useGestesGrille>;
