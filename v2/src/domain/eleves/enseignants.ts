import { sansAccents } from '../referentiel/texte.ts';
import type { EnseignantCours, Eleve, Seance } from '../types.ts';

const cle = (matiere: string): string => sansAccents(matiere).trim();

/** Texte d'un champ lu tel quel : chaîne sans espaces autour, sinon vide. */
const texte = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * Relit la liste d'un dossier : espaces retirés, lignes sans enseignant NI manuel écartées, une seule ligne par matière (la première).
 * Une ligne peut ne porter que le manuel (enseignant inconnu) : le titulaire de classe reste alors le nom repris.
 */
export function normaliserEnseignants(brut: unknown): EnseignantCours[] {
  if (!Array.isArray(brut)) return [];
  const vus = new Set<string>();
  const liste: EnseignantCours[] = [];
  for (const x of brut) {
    const o = (x ?? {}) as Record<string, unknown>;
    const matiere = texte(o.matiere);
    const nom = texte(o.nom);
    const manuel = texte(o.manuel);
    if (!matiere || (!nom && !manuel) || vus.has(cle(matiere))) continue;
    vus.add(cle(matiere));
    liste.push({ matiere, nom, ...(manuel ? { manuel } : {}) });
  }
  return liste;
}

/** Enseignant du cours d'après le dossier de l'élève ; sans ligne pour cette matière, le titulaire de classe. */
export function enseignantDuDossier(eleve: Pick<Eleve, 'titulaire' | 'enseignants'> | undefined, matiere: string): string {
  if (!eleve) return '';
  const k = cle(matiere);
  const trouve = k ? eleve.enseignants?.find((x) => cle(x.matiere) === k) : undefined;
  return (trouve?.nom || eleve.titulaire || '').trim();
}

/**
 * Nom à écrire dans la colonne « Titulaire » d'une séance : celui noté dans la séance (remplacement, ou nom gardé
 * à l'encodage), sinon celui du dossier. Les séances encodées avant ce réglage prennent donc le dossier actuel.
 */
export function enseignantDeSeance(seance: Pick<Seance, 'matiere' | 'enseignant'>, eleve: Pick<Eleve, 'titulaire' | 'enseignants'> | undefined): string {
  return seance.enseignant?.trim() || enseignantDuDossier(eleve, seance.matiere);
}

/** Séance à enregistrer : le nom saisi est gardé, sinon celui du dossier est noté dans la séance (l'historique ne bouge plus ensuite). */
export function fixerEnseignant<T extends Pick<Seance, 'matiere' | 'enseignant'>>(seance: T, eleve: Pick<Eleve, 'titulaire' | 'enseignants'> | undefined): T {
  const nom = enseignantDeSeance(seance, eleve);
  const { enseignant: _ancien, ...reste } = seance;
  return (nom ? { ...reste, enseignant: nom } : reste) as T;
}
