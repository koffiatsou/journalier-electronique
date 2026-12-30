import { useMemo, useRef } from 'react';
import type { Aller } from '../../app/useRoute.ts';
import { cleDeTri } from '../../domain/eleves/index.ts';
import { anneesDisponibles, bornes, construirePeriode, seancesDuJournalier } from '../../domain/journalier/index.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { aujourdhuiISO } from '../seance/brouillon.ts';
import { ExportJournalier } from './ExportJournalier.tsx';
import { useFiltre } from './useFiltre.ts';
import { FiltresJournalier } from './FiltresJournalier.tsx';
import { ImportWord } from './ImportWord.tsx';
import { ListeSeances } from './ListeSeances.tsx';

interface Props { magasin: Magasin; onAller: Aller; eleveInitial: string | null; essai: boolean }

/** Écran Journalier : import, choix de l'élève et de la période, export Word, liste des séances. */
export function JournalierPage({ magasin, onAller, eleveInitial, essai }: Props) {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const seances = useMagasin(magasin, (e) => e.seances);
  const aujourdhui = aujourdhuiISO();
  const annees = useMemo(() => anneesDisponibles(seances, aujourdhui), [seances, aujourdhui]);
  const [f, maj] = useFiltre(eleveInitial, annees[0] ?? '', aujourdhui);
  const champImport = useRef<HTMLInputElement>(null);

  const periode = construirePeriode(f);
  const resultat = bornes(periode, aujourdhui);
  const liste = resultat.ok ? seancesDuJournalier(seances, f.eleveId, resultat.bornes) : [];
  const triees = [...eleves].sort((a, b) => cleDeTri(a).localeCompare(cleDeTri(b), 'fr'));
  const eleve = f.eleveId ? eleves.find((e) => e.id === f.eleveId) : undefined;

  return (
    <div className="page">
      <header className="page-entete">
        <h1>Journalier</h1>
        <p className="page-sous-titre">Retrouvez les séances, corrigez-les si besoin et téléchargez le Journalier Word pour la période voulue.</p>
      </header>
      <ImportWord
        magasin={magasin}
        essai={essai}
        champ={champImport}
        // Les séances importées sont souvent d'une année passée : on montre toute leur période, pour cet élève.
        onImporte={(eleveId, du, au) => maj({ eleveId, genre: 'dates', du, au: au > aujourdhui ? au : aujourdhui, requete: '' })}
      />
      <section className="liste-carte journalier-filtres" aria-label="Choix des séances">
        <FiltresJournalier filtre={f} eleves={triees} annees={annees} onChange={maj} />
        <ExportJournalier liste={liste} eleve={eleve} eleves={triees} periode={periode} resultat={resultat} aujourdhui={aujourdhui}
          anonyme={f.anonyme} onAnonyme={(anonyme) => maj({ anonyme })} />
      </section>
      <ListeSeances magasin={magasin} onAller={onAller} liste={liste} resultat={resultat} eleveId={f.eleveId}
        requete={f.requete} onRequete={(requete) => maj({ requete })} onImporter={() => champImport.current?.click()} />
    </div>
  );
}
