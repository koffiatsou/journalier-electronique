/**
 * Lecture du texte d'un document Word (document.xml) sans dépendance ni DOMParser : fonctions pures, testables sous Node.
 * On ne cherche qu'à retrouver le texte des tableaux, ligne par ligne et cellule par cellule.
 */

/** Un paragraphe d'une cellule : son texte et s'il porte un surlignage (ou une trame de couleur). */
export interface ParagrapheWord { texte: string; surligne: boolean }

/** Une cellule : ses paragraphes dans l'ordre. */
export interface CelluleWord { paragraphes: ParagrapheWord[] }

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };
/** Fonds qui ne comptent pas comme un surlignage : pas de couleur, ou blanc. */
const FONDS_NEUTRES = new Set(['', 'auto', 'ffffff', 'none']);

/** Décode les entités XML (`&amp;`, `&#233;`, `&#xE9;`). */
export function decoderEntites(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (tout, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : tout;
    }
    return ENTITES[code.toLowerCase()] ?? tout;
  });
}

/**
 * Retire ce qui n'est pas du texte lisible du document : texte supprimé en suivi des modifications, codes de champ,
 * dessins et zones de texte (leur texte est souvent présent deux fois : version moderne et version de repli).
 */
export function nettoyerXml(xml: string): string {
  return xml
    .replace(/<mc:AlternateContent\b[\s\S]*?<\/mc:AlternateContent>/g, '')
    .replace(/<w:drawing\b[\s\S]*?<\/w:drawing>/g, '')
    .replace(/<w:pict\b[\s\S]*?<\/w:pict>/g, '')
    // Une marque `<w:del …/>` sans contenu existe aussi : la retirer d'abord, sinon elle avalerait le texte jusqu'au `</w:del>` suivant.
    .replace(/<w:del\b[^>]*\/>/g, '')
    .replace(/<w:del\b[^>]*>[\s\S]*?<\/w:del>/g, '')
    .replace(/<w:instrText\b[\s\S]*?<\/w:instrText>/g, '');
}

/** Vrai si le paragraphe porte un surlignage ou une trame de couleur (sur le paragraphe ou sur un de ses morceaux). */
export function estSurligne(paragraphe: string): boolean {
  for (const m of paragraphe.matchAll(/<w:highlight\s+w:val="([^"]*)"/g)) {
    if (!FONDS_NEUTRES.has((m[1] ?? '').toLowerCase())) return true;
  }
  for (const m of paragraphe.matchAll(/<w:shd\b[^>]*\bw:fill="([^"]*)"/g)) {
    if (!FONDS_NEUTRES.has((m[1] ?? '').toLowerCase())) return true;
  }
  return false;
}

/** Texte d'un paragraphe : morceaux de texte, retours à la ligne et tabulations, dans l'ordre. */
export function texteParagraphe(paragraphe: string): string {
  let out = '';
  // `<w:t>` seul ou avec attributs ; jamais `<w:tbl>`, `<w:tc>` ni `<w:tab w:val=…>` (taquets de tabulation).
  for (const m of paragraphe.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:br\b[^>]*\/>|<w:cr\/>|<w:tab\/>/g)) {
    if (m[1] !== undefined) out += decoderEntites(m[1]);
    else out += m[0].startsWith('<w:tab') ? ' ' : '\n';
  }
  return out;
}

/** Les lignes de tableau du document, dans l'ordre (tous tableaux confondus : Word peut fusionner ou couper des tableaux). */
export const lignesTableaux = (xml: string): string[] => xml.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) ?? [];

/** Les cellules d'une ligne de tableau, avec le texte de leurs paragraphes. */
export function cellulesLigne(ligne: string): CelluleWord[] {
  const cellules = ligne.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) ?? [];
  return cellules.map((tc) => ({
    paragraphes: (tc.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? []).map((p) => ({ texte: texteParagraphe(p), surligne: estSurligne(p) }))
  }));
}

/** Texte complet d'une cellule, un paragraphe par ligne. */
export const texteCellule = (c: CelluleWord): string => c.paragraphes.map((p) => p.texte).join('\n');

/** Minuscules, sans accents, espaces insécables et répétés ramenés à un espace : pour comparer des libellés. */
export function normaliser(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[  \s]+/g, ' ').replace(/[’`]/g, '\'').trim().toLowerCase();
}
