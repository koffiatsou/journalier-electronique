import type { Aller } from '../../app/useRoute.ts';
import { exempleDemo } from '../../data/demo.ts';
import { anneeScolaire } from '../../domain/export/journalier.ts';
import type { Magasin } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { useToast } from '../../ui/Toast.tsx';

/** Aucun élève choisi : l'invitation à en choisir un, ou à charger un exemple d'essai. */
export function SansEleve({ magasin, aujourdhui, onAller }: { magasin: Magasin; aujourdhui: string; onAller: Aller }) {
  const { annoncer, annoncerEchec } = useToast();
  const chargerExemple = async () => {
    try {
      await magasin.chargerExemple(exempleDemo(aujourdhui));
    } catch (e) {
      annoncerEchec('L’exemple d’essai n’a pas pu être chargé en entier', e);
      return;
    }
    annoncer('Exemple d’essai chargé : élèves Alpha et Bêta, leurs séances et un PIA');
    onAller('pia', { eleve: 'demo-alpha', annee: anneeScolaire(aujourdhui), onglet: 'preparer' });
  };
  return (
    <section className="liste-carte pia-demo">
      <p className="vide-texte reunion-vide">Choisissez un élève pour ouvrir ou commencer son PIA.</p>
      <div className="pia-demo-corps">
        <p className="field-hint">Pour essayer sans données réelles : deux élèves d’essai (Alpha et Bêta), leurs séances et un PIA d’Alpha à moitié rempli. Vous pourrez les supprimer ensuite depuis l’écran Élèves.</p>
        <div><Button onClick={() => { void chargerExemple(); }}>Charger un exemple d’essai</Button></div>
      </div>
    </section>
  );
}
