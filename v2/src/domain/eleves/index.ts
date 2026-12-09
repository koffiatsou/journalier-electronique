export {
  LANGUES_MODERNES, anneeSuivante, appliquerPassage, archiver, bilanSeances, classeSuivante, effetSuppression,
  elevesActifs, elevesArchives, elevesProposes, estArchive, initiales, languesDe, motsDeRecherche, niveauSuivant,
  normaliserEleve, planPassage, reactiver, rechercherEleves, texteDossier
} from './eleves.ts';
export { enseignantDeSeance, enseignantDuDossier, fixerEnseignant, normaliserEnseignants } from './enseignants.ts';
export type { ActionPassage, BilanSeances, EffetSuppression, LignePassage, OptionsPassage } from './eleves.ts';
export { MATIERES_COURANTES, avecMatiere } from './matieres.ts';
export { MANUELS_CONNUS, elevesAvecManuelsDeLaClasse, fixerManuel, manuelDuDossier, manuelsProposes, memeClasse, referenceManuel, reprendreManuels } from './manuels.ts';
export { cleDeTri, nomAffiche, nomDeDocument } from './affichage.ts';
