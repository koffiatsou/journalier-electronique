import { useMemo } from 'react';
import { cleDeTri } from '../../domain/eleves/index.ts';
import type { Eleve } from '../../domain/types.ts';
import { Field, Select } from '../../ui/Field.tsx';
import type { AnneeProposee } from './annees.ts';
import { nomEleve } from './contexte.ts';

interface Props {
  eleves: Eleve[];
  eleveId: string;
  annees: AnneeProposee[];
  annee: string;
  onEleve: (id: string) => void;
  onAnnee: (annee: string) => void;
}

/** Choix de l'élève et de l'année scolaire du PIA. */
export function ChoixPia({ eleves, eleveId, annees, annee, onEleve, onAnnee }: Props) {
  const triees = useMemo(() => [...eleves].sort((a, b) => cleDeTri(a).localeCompare(cleDeTri(b), 'fr')), [eleves]);
  return (
    <section className="liste-carte pia-choix" aria-label="Choix de l’élève et de l’année">
      <div className="reunion-grille">
        <Field label="Élève">
          {(id) => (
            <Select id={id} value={eleveId} onChange={(ev) => onEleve(ev.target.value)}>
              <option value="">Choisir un élève…</option>
              {triees.map((e) => <option key={e.id} value={e.id}>{nomEleve(e)}{e.classe ? ` (${e.classe})` : ''}{e.archiveLe ? ' — archivé' : ''}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Année scolaire">
          {(id) => (
            <Select id={id} value={annee} onChange={(ev) => onAnnee(ev.target.value)}>
              {annees.map((a) => <option key={a.annee} value={a.annee}>{a.nouvelle ? `${a.annee} (nouvelle année)` : a.annee}</option>)}
            </Select>
          )}
        </Field>
      </div>
    </section>
  );
}
