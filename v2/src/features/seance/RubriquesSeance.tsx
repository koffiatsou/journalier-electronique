import type { ReactNode } from 'react';
import type { Ecole } from '../../domain/agenda/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { texteSansObjet } from './brouillon.ts';
import type { ErreursChamps } from './brouillon.ts';
import { Etape } from './Etape.tsx';
import { FormulaireAides, FormulaireCompetence, FormulaireCreneau, FormulaireFonctionnement, FormulaireSuite } from './formulaires.tsx';
import type { Rubrique } from './useRubriques.ts';

interface Props {
  s: Seance;
  maj: (patch: Partial<Seance>) => void;
  eleve: Eleve | undefined;
  eleves: Eleve[];
  ecoles: Ecole[];
  erreurs: ErreursChamps;
  visibles: Rubrique[];
  ouvert: number;
  onAller: (i: number) => void;
  onBascule: (i: number) => void;
}

/** Les rubriques de la feuille, repliables, avec le bouton vers la suivante. */
export function RubriquesSeance({ s, maj, eleve, eleves, ecoles, erreurs, visibles, ouvert, onAller, onBascule }: Props) {
  /** Dans l'ordre des cinq rubriques : `origine` y retrouve la sienne. */
  const formulaires: ReactNode[] = [
    <FormulaireCreneau key="1" s={s} maj={maj} eleves={eleves} ecoles={ecoles} erreurs={erreurs} />,
    <FormulaireCompetence key="2" s={s} maj={maj} eleve={eleve} />,
    <FormulaireFonctionnement key="3" s={s} maj={maj} />,
    <FormulaireAides key="4" s={s} maj={maj} />,
    <FormulaireSuite key="5" s={s} maj={maj} />
  ];
  return (
    <div className="seance-formulaire">
      {visibles.map((e, i) => (
        <Etape key={e.titre} numero={i + 1} titre={e.titre} zone={e.zone} etat={e.etat} resume={e.resume}
          ouvert={ouvert === i} onBascule={() => onBascule(i)}>
          {/* Rubrique sans objet : pas de formulaire, rien n'en irait au Journalier (sa saisie passée reste gardée). */}
          {e.etat === 'sans-objet' ? <p className="etape-sans-objet">{texteSansObjet(s, e.origine)}</p> : formulaires[e.origine]}
          {i < visibles.length - 1 ? (
            <div className="etape-pied">
              <Button onClick={() => onAller(i + 1)}>Étape suivante : {i + 2} {visibles[i + 1]?.titre} ↓</Button>
            </div>
          ) : null}
        </Etape>
      ))}
    </div>
  );
}
