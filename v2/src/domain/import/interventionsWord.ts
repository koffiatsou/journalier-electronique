/**
 * Case « Mon intervention » d'un Journalier Word. Sur le modèle papier, l'agent surligne la ou les façons d'intervenir
 * dans une liste imprimée ; l'export de l'application, lui, n'écrit que les interventions choisies.
 */
import { normaliser } from './xmlWord.ts';
import type { CelluleWord, ParagrapheWord } from './xmlWord.ts';

/** Ce que l'on met quand rien n'est lisible (demande de l'utilisateur : l'agent corrigera la séance si besoin). */
export const INTERVENTION_PAR_DEFAUT = 'Accompagnement collectif (en classe)';

/**
 * Mots du modèle papier qui ont un équivalent sûr dans l'application. Les autres (« Aide individuelle », « Ateliers »,
 * « Travail en sous-groupes », « Groupe de besoins ») sont gardés tels quels : leur sens ne recouvre pas exactement
 * un mot de l'application, et le formulaire montre et laisse décocher les anciens mots.
 */
const EQUIVALENTS: Record<string, string> = {
  'aide au groupe classe': 'Accompagnement collectif (en classe)',
  cointervention: 'Co-intervention',
  coenseignement: 'Co-enseignement'
};

/** Les lignes imprimées du modèle papier, sans « Autre » (traité à part). */
const LISTE_DU_MODELE = ['aide individuelle', 'aide au groupe classe', 'ateliers', 'travail en sous-groupes', 'groupe de besoins', 'cointervention', 'coenseignement'];

/** « Autre : ……… » : le texte libre après les deux-points, sans les pointillés ; `null` si la ligne n'est pas « Autre ». */
function texteAutre(ligne: string): string | null {
  if (!normaliser(ligne).startsWith('autre')) return null;
  const apres = ligne.includes(':') ? ligne.slice(ligne.indexOf(':') + 1) : ligne.slice('autre'.length);
  return apres.replace(/[.…_\s]+/g, ' ').trim();
}

/** Le mot de l'application pour une ligne de la case (vide pour un « Autre » sans précision). */
function versMotApplication(ligne: string): string {
  const autre = texteAutre(ligne);
  if (autre !== null) return autre;
  return EQUIVALENTS[normaliser(ligne)] ?? ligne.trim();
}

/** Les lignes utiles de la case : le texte écrit après « Mon intervention : » puis chaque paragraphe suivant. */
function lignesDeLaCase(c: CelluleWord): ParagrapheWord[] {
  const [premier, ...suite] = c.paragraphes.filter((p) => p.texte.trim() !== '');
  if (!premier) return [];
  const apres = premier.texte.includes(':') ? premier.texte.slice(premier.texte.indexOf(':') + 1).trim() : '';
  const lignes = apres ? [{ texte: apres, surligne: premier.surligne }, ...suite] : suite;
  return lignes.flatMap((p) => p.texte.split('\n').map((t) => ({ texte: t.trim(), surligne: p.surligne }))).filter((p) => p.texte !== '');
}

/** Vrai si la case contient encore toute la liste imprimée, sans précision à « Autre » : l'agent n'a rien choisi par effacement. */
function listeIntacte(lignes: readonly ParagrapheWord[]): boolean {
  const vues = new Set(lignes.map((l) => normaliser(l.texte)));
  const autres = lignes.map((l) => texteAutre(l.texte)).filter((t): t is string => t !== null);
  return LISTE_DU_MODELE.every((m) => vues.has(m)) && autres.every((t) => t === '');
}

const sansDoublon = (mots: readonly string[]): string[] => [...new Set(mots.filter((m) => m !== ''))];

/**
 * Interventions d'une case « Mon intervention » :
 *  1. les lignes surlignées, s'il y en a ;
 *  2. sinon, si la liste imprimée a été raccourcie (ou écrite par l'application), les lignes restantes ;
 *  3. sinon, l'intervention par défaut (`parDefaut` vrai, pour le signaler à l'agent avant l'import).
 */
export function interventionsDuWord(c: CelluleWord): { interventions: string[]; parDefaut: boolean } {
  const lignes = lignesDeLaCase(c);
  const surlignees = sansDoublon(lignes.filter((l) => l.surligne).map((l) => versMotApplication(l.texte)));
  if (surlignees.length) return { interventions: surlignees, parDefaut: false };
  const restantes = listeIntacte(lignes) ? [] : sansDoublon(lignes.map((l) => versMotApplication(l.texte)));
  if (restantes.length) return { interventions: restantes, parDefaut: false };
  return { interventions: [INTERVENTION_PAR_DEFAUT], parDefaut: true };
}
