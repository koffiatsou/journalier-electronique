import { archiver, nomAffiche, reactiver } from '../../domain/eleves/index.ts';
import type { Eleve } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useToast } from '../../ui/Toast.tsx';
import { pluriel } from './textes.ts';

/** Écritures des dossiers d'élèves. Chacune renvoie `false` après un échec (déjà annoncé) : l'écran reste alors tel quel, avec la saisie. */
export function useDossiers(magasin: Magasin, aujourdhui: string) {
  const { annoncer, annoncerEchec } = useToast();

  const ecrire = async (dossiers: Eleve[], quoi: string): Promise<boolean> => {
    try {
      await magasin.ajouterEleves(dossiers);
      return true;
    } catch (err) {
      annoncerEchec(quoi, err);
      return false;
    }
  };

  const enregistrer = async (e: Eleve): Promise<boolean> => {
    if (!(await ecrire([e], `Le dossier de ${nomAffiche(e)} n’est pas enregistré`))) return false;
    annoncer(`${nomAffiche(e)} enregistré`);
    return true;
  };

  const basculerArchive = async (e: Eleve): Promise<void> => {
    if (e.archiveLe) {
      if (await ecrire([reactiver(e)], `${nomAffiche(e)} n’a pas pu être réactivé`)) annoncer(`${nomAffiche(e)} est de nouveau suivi`);
      return;
    }
    if (await ecrire([archiver(e, aujourdhui)], `${nomAffiche(e)} n’a pas pu être archivé`)) {
      annoncer(`${nomAffiche(e)} archivé : son historique reste au Journalier`);
    }
  };

  const appliquerPassage = async (modifies: Eleve[], cible: string): Promise<boolean> => {
    if (!(await ecrire(modifies, `Le passage à ${cible} n’est pas appliqué, aucun dossier n’a changé`))) return false;
    annoncer(`Passage à ${cible} appliqué (${pluriel(modifies.length, 'dossier')} modifié${modifies.length > 1 ? 's' : ''})`);
    return true;
  };

  return { enregistrer, basculerArchive, appliquerPassage };
}
