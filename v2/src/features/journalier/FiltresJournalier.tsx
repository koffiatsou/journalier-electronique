import type { GenrePeriode } from '../../domain/journalier/index.ts';
import type { Eleve } from '../../domain/types.ts';
import { Field, Input, Select } from '../../ui/Field.tsx';
import type { Filtre } from './useFiltre.ts';
import { nomEleve } from './textes.ts';

const GENRES: { genre: GenrePeriode; libelle: string }[] = [
  { genre: 'a-ce-jour', libelle: 'État à ce jour' },
  { genre: 'annee', libelle: 'Année scolaire' },
  { genre: 'dates', libelle: 'Dates libres' }
];

interface Props {
  filtre: Filtre;
  /** Élèves dans l'ordre d'affichage. */
  eleves: Eleve[];
  annees: string[];
  onChange: (p: Partial<Filtre>) => void;
}

/** Choix de l'élève et de la période. */
export function FiltresJournalier({ filtre: f, eleves, annees, onChange }: Props) {
  return (
    <>
      <div className="journalier-grille">
        <Field label="Élève">
          {(id) => (
            <Select id={id} value={f.eleveId} onChange={(ev) => onChange({ eleveId: ev.target.value })}>
              <option value="">Tous les élèves</option>
              {eleves.map((e) => <option key={e.id} value={e.id}>{nomEleve(e)}{e.classe ? ` (${e.classe})` : ''}{e.archiveLe ? ' — archivé' : ''}</option>)}
            </Select>
          )}
        </Field>
        <div className="field">
          <span className="field-label" id="periode-titre">Période</span>
          <div className="chips" role="radiogroup" aria-labelledby="periode-titre">
            {GENRES.map((g) => (
              <button key={g.genre} type="button" role="radio" aria-checked={f.genre === g.genre} className="chip" onClick={() => onChange({ genre: g.genre })}>{g.libelle}</button>
            ))}
          </div>
        </div>
      </div>

      {f.genre === 'annee' ? (
        <div className="journalier-grille">
          <Field label="Année scolaire" aide="Du 1er août au 31 juillet.">
            {(id) => (
              <Select id={id} value={f.annee} onChange={(ev) => onChange({ annee: ev.target.value })}>
                {annees.map((a) => <option key={a} value={a}>{a}</option>)}
              </Select>
            )}
          </Field>
        </div>
      ) : null}
      {f.genre === 'dates' ? (
        <div className="journalier-grille">
          <Field label="Du">{(id) => <Input id={id} type="date" value={f.du} max={f.au || undefined} onChange={(ev) => onChange({ du: ev.target.value })} />}</Field>
          <Field label="Au">{(id) => <Input id={id} type="date" value={f.au} min={f.du || undefined} onChange={(ev) => onChange({ au: ev.target.value })} />}</Field>
        </div>
      ) : null}
    </>
  );
}
