import type { Stockage } from '../synchro/connexion.ts';

/*
 * Verrouillage automatique : sans geste de l'utilisateur pendant un certain temps, le Journalier se verrouille, comme
 * avec le bouton « Verrouiller ». Une tablette oubliée sur une table ne doit pas laisser lire les données des élèves.
 *
 * La décision se prend toujours sur le temps réellement écoulé depuis le dernier geste, jamais sur le seul déclenchement
 * d'un minuteur : une tablette en veille ou un onglet en arrière-plan suspendent les minuteurs, l'horloge, elle, avance.
 */

const MINUTE_MS = 60 * 1000;

/**
 * Attente maximale entre deux regards à l'horloge. Un minuteur ne compte pas le temps passé en veille : posé pour
 * 14 minutes avant la veille, il sonnerait encore longtemps après le réveil.
 */
const VERIFICATION_MAX_MS = 15 * 1000;

/** Temps sans aucun geste après lequel le Journalier se verrouille (même valeur que l'ancienne version). */
export const DELAI_VERROUILLAGE_MS = 15 * MINUTE_MS;

/** Combien de temps avant le verrouillage un avertissement s'affiche. */
export const PREAVIS_VERROUILLAGE_MS = MINUTE_MS;

/** Mémoire de l'onglet (sessionStorage) : moment du dernier geste, relu au rechargement de la page. */
export const CLE_DERNIERE_ACTIVITE = 'journalier-derniere-activite';

/** Phrase affichée sur l'écran verrouillé après un verrouillage automatique. */
export const MESSAGE_VERROUILLAGE_AUTO = `Le Journalier s’est verrouillé après ${DELAI_VERROUILLAGE_MS / MINUTE_MS} minutes sans activité, pour protéger les données.`;

/** Ce dont la surveillance a besoin pour mesurer le temps : injecté pour pouvoir être simulé dans les tests. */
export interface Horloge {
  maintenant(): number;
  planifier(action: () => void, delaiMs: number): unknown;
  annuler(minuteur: unknown): void;
}

export interface OptionsSurveillance {
  horloge: Horloge;
  delaiMs: number;
  preavisMs: number;
  /** Appelé une fois quand il reste moins que le préavis. */
  surPreavis(): void;
  /** Appelé quand un geste survient après le préavis : l'avertissement peut disparaître. */
  surReprise(): void;
  /** Appelé une seule fois, quand le délai est dépassé. */
  surExpiration(): void;
}

export interface Surveillance {
  /** À appeler à chaque geste de l'utilisateur (toucher, clic, touche, molette). */
  signalerActivite(): void;
  /** Recalcule tout de suite (par exemple quand l'onglet redevient visible après une veille). */
  verifier(): void;
  /** Moment du dernier geste connu. */
  derniereActivite(): number;
  /** Arrête la surveillance : plus aucun appel ne suivra. */
  arreter(): void;
}

/**
 * Indique si le délai d'inactivité est dépassé.
 * @param derniere moment du dernier geste (ms), `null` s'il est inconnu : on ne verrouille pas sur une inconnue.
 */
export function inactiviteDepassee(derniere: number | null, maintenant: number, delaiMs: number = DELAI_VERROUILLAGE_MS): boolean {
  if (derniere === null) return false;
  return maintenant - derniere >= delaiMs;
}

/** Démarre la surveillance de l'inactivité, à partir de maintenant. */
export function creerSurveillanceInactivite(options: OptionsSurveillance): Surveillance {
  const { horloge, delaiMs, preavisMs } = options;
  let derniere = horloge.maintenant();
  let preavisDonne = false;
  let termine = false;
  let minuteur: unknown = null;

  const annulerMinuteur = (): void => {
    if (minuteur !== null) horloge.annuler(minuteur);
    minuteur = null;
  };

  const evaluer = (): void => {
    annulerMinuteur();
    if (termine) return;
    const reste = derniere + delaiMs - horloge.maintenant();
    if (reste <= 0) {
      termine = true;
      options.surExpiration();
      return;
    }
    if (reste <= preavisMs && !preavisDonne) {
      preavisDonne = true;
      options.surPreavis();
    }
    // Avant le préavis, on se réveille au moment du préavis ; ensuite, au moment du verrouillage.
    const prochainMs = preavisDonne ? reste : reste - preavisMs;
    minuteur = horloge.planifier(evaluer, Math.min(prochainMs, VERIFICATION_MAX_MS));
  };

  const signalerActivite = (): void => {
    if (termine) return;
    // Premier geste au réveil d'un appareil : le délai est peut-être déjà dépassé. On verrouille avant de le compter,
    // sinon ce geste remettrait les 15 minutes à zéro.
    if (inactiviteDepassee(derniere, horloge.maintenant(), delaiMs)) { evaluer(); return; }
    derniere = horloge.maintenant();
    // Sans préavis en cours, le minuteur déjà posé recalculera à partir de ce nouveau geste : rien à replanifier
    // à chaque touche frappée.
    if (!preavisDonne) return;
    preavisDonne = false;
    options.surReprise();
    evaluer();
  };

  const arreter = (): void => {
    termine = true;
    annulerMinuteur();
  };

  evaluer();
  return { signalerActivite, verifier: evaluer, derniereActivite: () => derniere, arreter };
}

/** Lit le moment du dernier geste gardé pour cet onglet ; `null` s'il est absent ou illisible. */
export function lireDerniereActivite(stockage: Stockage): number | null {
  let texte: string | null;
  try {
    texte = stockage.getItem(CLE_DERNIERE_ACTIVITE);
  } catch {
    // Stockage refusé (navigation privée stricte) : on ne sait pas, donc on ne verrouille pas au rechargement.
    return null;
  }
  if (texte === null) return null;
  const valeur = Number(texte);
  return Number.isFinite(valeur) ? valeur : null;
}

/** Garde le moment du dernier geste pour cet onglet (relu au rechargement). */
export function noterDerniereActivite(stockage: Stockage, moment: number): void {
  try {
    stockage.setItem(CLE_DERNIERE_ACTIVITE, String(moment));
  } catch {
    // Stockage refusé : le verrouillage dans l'onglet ouvert fonctionne quand même, seul le rechargement l'ignore.
  }
}

/** Oublie le moment du dernier geste (session fermée). */
export function oublierDerniereActivite(stockage: Stockage): void {
  try {
    stockage.removeItem(CLE_DERNIERE_ACTIVITE);
  } catch {
    // Stockage refusé : rien n'y avait été écrit.
  }
}
