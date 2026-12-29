/*
 * Dire simplement pourquoi un enregistrement a échoué. Les navigateurs donnent un nom technique et un texte souvent en
 * anglais : on traduit les cas que l'agent peut comprendre, et on garde le texte d'origine pour les autres.
 */

const RAISONS_CONNUES: Readonly<Record<string, string>> = {
  QuotaExceededError: 'l’espace de stockage de cet appareil est plein',
  InvalidStateError: 'l’accès aux données de cet appareil a été coupé'
};

/** Raison lisible d'un échec, sans majuscule imposée ni point final (à placer après « : »). */
export function raisonEchec(e: unknown): string {
  const nom = typeof e === 'object' && e !== null && 'name' in e ? String(e.name) : '';
  const connue = RAISONS_CONNUES[nom];
  if (connue) return connue;
  const message = e instanceof Error ? e.message.trim().replace(/\.$/, '') : '';
  return message || 'erreur inconnue';
}

/** Phrase complète : ce qui n'a pas pu se faire, puis pourquoi. */
export const phraseEchec = (quoi: string, e: unknown): string => `${quoi} : ${raisonEchec(e)}.`;
