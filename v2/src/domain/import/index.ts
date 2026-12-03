/** Import d'un Journalier Word existant (modèle papier) : lecture du fichier, puis préparation des séances. */
import { lireZip } from '../export/zip.ts';
import { lireJournalierXml } from './journalierWord.ts';
import type { JournalierLu } from './journalierWord.ts';

export { lireJournalierXml, lireDate, blocVide, presenceDuTexte } from './journalierWord.ts';
export type { BlocLu, JournalierLu } from './journalierWord.ts';
export { INTERVENTION_PAR_DEFAUT, interventionsDuWord } from './interventionsWord.ts';
export { PRESENCES_IMPORT, casseDeNom, dejaImportee, eleveCorrespondant, eleveDepuisIdentite, presenceDevinee, seanceDepuisBloc, texteCachePourPresence } from './preparer.ts';
export type { ChoixBloc, OptionsSeance } from './preparer.ts';

/** Lit un fichier .docx : refuse ce qui n'est pas un document Word, ou un Word sans aucune séance du Journalier. */
export async function lireJournalierWord(octets: Uint8Array): Promise<JournalierLu> {
  const entrees = await lireZip(octets);
  const doc = entrees['word/document.xml'];
  if (!doc) throw new Error('Ce fichier n’est pas un document Word (.docx).');
  const lu = lireJournalierXml(new TextDecoder().decode(doc));
  if (!lu.blocs.length) throw new Error('Aucune séance trouvée : ce document ne suit pas le modèle du Journalier, ou il est vide.');
  return lu;
}
