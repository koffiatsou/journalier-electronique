import { eleveDepuisIdentite, seanceDepuisBloc } from '../../domain/import/index.ts';
import type { BlocLu, ChoixBloc } from '../../domain/import/index.ts';
import type { Identite } from '../../domain/export/journalier.ts';
import type { Magasin } from '../../state/store.ts';

/** Ce que l'agent a validé dans l'aperçu. `eleveId` vide : créer un nouveau dossier avec `nom` et `prenom`. */
export interface DemandeImport {
  identite: Identite;
  eleveId: string;
  nom: string;
  prenom: string;
  coursParDefaut: string;
  seances: readonly { bloc: BlocLu; choix: ChoixBloc }[];
}

/**
 * Enregistre l'import : crée le dossier de l'élève s'il le faut, puis ajoute chaque séance. Rien n'est remplacé ni supprimé.
 * Une erreur au milieu laisse les séances déjà ajoutées : relancer l'import ne les double pas (voir `dejaImportee`).
 */
export async function enregistrerImport(
  magasin: Pick<Magasin, 'ajouterEleves' | 'enregistrerSeance'>,
  demande: DemandeImport,
  fabrique: { nouvelId: () => string; maintenant: string }
): Promise<{ eleveId: string; nombre: number }> {
  let eleveId = demande.eleveId;
  if (!eleveId) {
    const nouveau = { ...eleveDepuisIdentite(demande.identite, fabrique.nouvelId()), nom: demande.nom.trim(), prenom: demande.prenom.trim() };
    await magasin.ajouterEleves([nouveau]);
    eleveId = nouveau.id;
  }
  for (const { bloc, choix } of demande.seances) {
    await magasin.enregistrerSeance(seanceDepuisBloc(bloc, choix, { eleveId, id: fabrique.nouvelId(), coursParDefaut: demande.coursParDefaut, maintenant: fabrique.maintenant }));
  }
  return { eleveId, nombre: demande.seances.length };
}
