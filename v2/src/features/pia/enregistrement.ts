import type { StatutPia } from '../../state/store.ts';

/** Onglets du PIA, dans l'ordre du modèle officiel (le bouton du bas d'un onglet mène au suivant). */
export const ONGLETS = [
  { id: 'preparer', libelle: 'Préparer' },
  { id: 'identite', libelle: 'Identité' },
  { id: 'profil', libelle: 'Profil' },
  { id: 'pv1', libelle: 'Procès-verbal 1' },
  { id: 'pv2', libelle: 'Procès-verbal 2' },
  { id: 'amenagements', libelle: 'Aménagements' }
] as const;
export type IdOnglet = (typeof ONGLETS)[number]['id'];
export type Onglet = (typeof ONGLETS)[number];

/** Vrai si la valeur (lue dans l'adresse) est un onglet connu. */
export const estOnglet = (v: string | undefined): v is IdOnglet => ONGLETS.some((o) => o.id === v);

/** Onglet qui suit celui-ci, ou `null` pour le dernier (Aménagements). */
export function ongletSuivant(id: IdOnglet): Onglet | null {
  const i = ONGLETS.findIndex((o) => o.id === id);
  return ONGLETS[i + 1] ?? null;
}

/** Onglet où mène une touche depuis l'onglet de rang `i` : flèches (en boucle), Début et Fin ; `null` pour une autre touche. */
export function ongletAuClavier(touche: string, i: number): IdOnglet | null {
  const rangs: Record<string, number> = {
    ArrowRight: (i + 1) % ONGLETS.length,
    ArrowLeft: (i - 1 + ONGLETS.length) % ONGLETS.length,
    Home: 0,
    End: ONGLETS.length - 1
  };
  const rang = rangs[touche];
  return rang === undefined ? null : ONGLETS[rang]?.id ?? null;
}

/** Libellé du bouton du bas d'un onglet : il enregistre, puis ouvre l'onglet suivant s'il y en a un. */
export const libelleBoutonSuite = (id: IdOnglet): string => {
  const suivant = ongletSuivant(id);
  return suivant ? `Enregistrer · Suivant : ${suivant.libelle} →` : 'Enregistrer le PIA';
};

/** Heure locale lisible : « 14 h 05 ». */
export const heure = (iso: string): string => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Ce que dit la bande des onglets sur l'enregistrement, et si c'est un état sûr (à marquer d'une coche). */
export interface EtatAffiche { texte: string; enregistre: boolean; erreur: boolean }

/**
 * Message d'enregistrement du PIA. Pas de mot « brouillon » : tout est déjà enregistré, rien ne reste à valider.
 * `existe` : le PIA est déjà dans la base (ouvert sans modification depuis l'arrivée sur l'écran).
 */
export function etatEnregistrement(statut: StatutPia, existe: boolean): EtatAffiche {
  if (statut.etat === 'erreur') return { texte: `Enregistrement impossible : ${statut.message}`, enregistre: false, erreur: true };
  if (statut.etat === 'attente') return { texte: 'Enregistrement…', enregistre: false, erreur: false };
  if (statut.le) return { texte: `Enregistré à ${heure(statut.le)}`, enregistre: true, erreur: false };
  if (existe) return { texte: 'Enregistré', enregistre: true, erreur: false };
  return { texte: 'Rien d’enregistré pour l’instant', enregistre: false, erreur: false };
}
