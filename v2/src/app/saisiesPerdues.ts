/* Phrases sur les saisies que l'appareil a refusé d'enregistrer au moment de verrouiller le Journalier. */

export interface MessageVerrou { genre: 'erreur' | 'info'; texte: string }

const lister = (saisies: readonly string[]): string => saisies.join(', ');

/** Bandeau affiché quand le verrouillage demandé est retenu : l'agent choisit quoi faire. */
export const texteVerrouRetenu = (saisies: readonly string[]): string =>
  `Le Journalier n’est pas verrouillé : des modifications n’ont pas pu être enregistrées sur cet appareil (${lister(saisies)}). Verrouiller maintenant les effacerait.`;

/** Message de l'écran verrouillé : la raison du verrouillage, puis ce qui a été perdu s'il y a lieu ; `null` = rien à dire. */
export function avecSaisiesPerdues(info: string | undefined, perdues: readonly string[]): MessageVerrou | null {
  if (!perdues.length) return info ? { genre: 'info', texte: info } : null;
  const perte = `Des modifications n’ont pas pu être enregistrées sur cet appareil et sont perdues : ${lister(perdues)}.`;
  return { genre: 'erreur', texte: info ? `${info} ${perte}` : perte };
}
