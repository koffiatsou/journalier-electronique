import type { Changement } from './planning.ts';
import type { Activite } from './types.ts';

/**
 * De quoi défaire le dernier changement de l'agenda (collage, déplacement, copie, durée) : les versions d'avant à remettre,
 * les activités créées à retirer, et l'état laissé par le changement (pour refuser si l'agenda a bougé depuis).
 */
export interface Defaire {
  /** Message du changement, repris pour dire ce qui a été annulé. */
  libelle: string;
  restaurer: Activite[];
  retirer: string[];
  /** Date de modification attendue de chaque activité touchée ; `null` : elle doit avoir disparu. */
  attendu: Readonly<Record<string, string | null>>;
}

/** Prépare l'annulation d'un changement, à partir des activités telles qu'elles étaient JUSTE avant lui. */
export function preparerDefaire(c: Changement, avant: readonly Activite[], libelle: string): Defaire {
  const anciennes = new Map(avant.map((a) => [a.id, a]));
  const restaurer: Activite[] = [];
  const retirer: string[] = [];
  const attendu: Record<string, string | null> = {};
  for (const a of c.enregistrer) {
    const ancienne = anciennes.get(a.id);
    if (ancienne) restaurer.push(ancienne);
    else retirer.push(a.id);
    attendu[a.id] = a.modifieLe;
  }
  for (const id of c.supprimer) {
    const ancienne = anciennes.get(id);
    if (ancienne) restaurer.push(ancienne);
    attendu[id] = null;
  }
  return { libelle, restaurer, retirer, attendu };
}

/** Vrai quand chaque activité touchée est encore telle que le changement l'a laissée. */
function inchangeDepuis(d: Defaire, actuelles: readonly Activite[]): boolean {
  const parId = new Map(actuelles.map((a) => [a.id, a]));
  return Object.entries(d.attendu).every(([id, modifieLe]) => (modifieLe === null ? !parId.has(id) : parId.get(id)?.modifieLe === modifieLe));
}

/**
 * Le changement qui défait : versions d'avant remises (avec la date de modification d'aujourd'hui, sinon la synchronisation
 * garderait la version plus récente) et copies retirées. `null` si l'agenda a changé depuis (autre modification, synchronisation) :
 * défaire écraserait ce changement-là.
 */
export function changementDefaire(d: Defaire, actuelles: readonly Activite[], maintenant: string): Changement | null {
  if (!inchangeDepuis(d, actuelles)) return null;
  return { enregistrer: d.restaurer.map((a) => ({ ...a, modifieLe: maintenant })), supprimer: [...d.retirer] };
}
