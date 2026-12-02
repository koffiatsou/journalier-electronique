/*
 * Notes de journée de l'agenda (comme les « événements sur toute la journée » d'Outlook) : « Jour de grève »,
 * « Journée pédagogique »… Une note explique un jour (horaires changés, cours suspendus) sans occuper de créneau.
 * Elle couvre un ou plusieurs jours de suite, pour toutes les écoles ou pour une seule.
 * Enregistrées comme un réglage partagé (« agenda-notes-jour ») : elles suivent l'agent d'un appareil à l'autre via OneDrive.
 * Aucune donnée d'élève ici.
 */
export interface NoteJour {
  id: string;
  texte: string;
  /** Premier jour couvert (AAAA-MM-JJ). */
  du: string;
  /** Dernier jour couvert, inclus (AAAA-MM-JJ) ; égal à `du` pour un seul jour. */
  au: string;
  /** École visée ; absente = toutes les écoles (une grève, par exemple). */
  ecoleId?: string;
  creeLe: string;
  modifieLe: string;
}

export const REGLAGE_NOTES_JOUR = 'agenda-notes-jour';
/** Garde-fou : au-delà, les plus anciennes notes reçues sont ignorées (le réglage tient dans un seul fichier). */
export const NOTES_JOUR_MAXI = 500;
export const NOTE_JOUR_TEXTE_MAXI = 120;
/** Une note couvre au plus deux mois : au-delà, c'est presque toujours une erreur de date. */
export const NOTE_JOUR_DUREE_MAXI_JOURS = 62;
/** Textes proposés d'un toucher ; tout autre texte reste possible. */
export const RACCOURCIS_NOTE_JOUR = ['Grève', 'Journée pédagogique', 'Examens', 'Bureau en ligne', 'Congé'] as const;

const MS_PAR_JOUR = 86_400_000;
const FORMAT_DATE = /^\d{4}-\d{2}-\d{2}$/;

const texte = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Vrai pour une date AAAA-MM-JJ qui existe au calendrier. */
function dateValide(d: string): boolean {
  if (!FORMAT_DATE.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

/** Nombre de jours couverts, bornes comprises. */
const dureeJours = (du: string, au: string): number => Math.round((Date.parse(`${au}T00:00:00Z`) - Date.parse(`${du}T00:00:00Z`)) / MS_PAR_JOUR) + 1;

/** Ce qui empêche d'enregistrer une note, en clair ; `undefined` quand elle est complète. */
export function erreurNoteJour(saisie: { texte: string; du: string; au: string }): string | undefined {
  if (!saisie.texte.trim()) return 'Écrivez la note (ou touchez un raccourci).';
  if (!dateValide(saisie.du)) return 'Indiquez le premier jour.';
  if (!dateValide(saisie.au)) return 'Indiquez le dernier jour.';
  if (saisie.au < saisie.du) return 'Le dernier jour ne peut pas précéder le premier.';
  if (dureeJours(saisie.du, saisie.au) > NOTE_JOUR_DUREE_MAXI_JOURS) return 'Une note couvre au plus deux mois.';
  return undefined;
}

/** Notes lisibles à partir d'une valeur enregistrée ou reçue : ce qui est abîmé est écarté, le reste est gardé. */
export function normaliserNotesJour(brut: unknown): NoteJour[] {
  if (!Array.isArray(brut)) return [];
  const vues = new Set<string>();
  const sortie: NoteJour[] = [];
  for (const x of brut) {
    const note = lireNote(x);
    if (!note || vues.has(note.id)) continue;
    vues.add(note.id);
    sortie.push(note);
    if (sortie.length >= NOTES_JOUR_MAXI) break;
  }
  return sortie;
}

/** Une note lue à partir d'une valeur quelconque, ou `null` si elle est inutilisable. */
function lireNote(x: unknown): NoteJour | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const id = texte(o.id).trim();
  const t = texte(o.texte).trim().slice(0, NOTE_JOUR_TEXTE_MAXI);
  const du = texte(o.du);
  const au = texte(o.au) || du;
  if (!id || erreurNoteJour({ texte: t, du, au })) return null;
  const ecoleId = texte(o.ecoleId).trim();
  return { id, texte: t, du, au, ...(ecoleId ? { ecoleId } : {}), creeLe: texte(o.creeLe), modifieLe: texte(o.modifieLe) || texte(o.creeLe) };
}

export const nouvelIdNoteJour = (): string => globalThis.crypto?.randomUUID?.() ?? `n-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Enregistre une note dans la liste : la remplace si elle existe déjà (même identifiant), sinon l'ajoute.
 * Renvoie `null` si la saisie est incomplète (voir `erreurNoteJour`).
 */
export function poserNoteJour(
  notes: readonly NoteJour[],
  saisie: { id?: string; texte: string; du: string; au: string; ecoleId?: string },
  maintenant = new Date().toISOString()
): NoteJour[] | null {
  if (erreurNoteJour(saisie)) return null;
  const ancienne = saisie.id ? notes.find((n) => n.id === saisie.id) : undefined;
  const note: NoteJour = {
    id: ancienne?.id ?? nouvelIdNoteJour(),
    texte: saisie.texte.trim().slice(0, NOTE_JOUR_TEXTE_MAXI),
    du: saisie.du,
    au: saisie.au,
    ...(saisie.ecoleId ? { ecoleId: saisie.ecoleId } : {}),
    creeLe: ancienne?.creeLe ?? maintenant,
    modifieLe: maintenant
  };
  return ancienne ? notes.map((n) => (n.id === note.id ? note : n)) : [...notes, note];
}

export const retirerNoteJour = (notes: readonly NoteJour[], id: string): NoteJour[] => notes.filter((n) => n.id !== id);

/**
 * Notes qui couvrent une date, dans l'ordre de leur premier jour.
 * Avec une école affichée, on garde les notes de toutes les écoles et celles de cette école ; sans, toutes les notes.
 */
export function notesDuJour(notes: readonly NoteJour[], date: string, ecoleAffichee?: string): NoteJour[] {
  return notes
    .filter((n) => n.du <= date && date <= n.au)
    .filter((n) => !ecoleAffichee || !n.ecoleId || n.ecoleId === ecoleAffichee)
    .sort((a, b) => a.du.localeCompare(b.du) || a.texte.localeCompare(b.texte));
}
