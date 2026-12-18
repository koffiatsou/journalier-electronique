import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  ajouterPresent, ajouterPresentPv2, changerPresent, changerPresentPv2, presentsDe, reprendrePresents, retirerPresent, retirerPresentPv2,
  sourcesDePresents, suggestionsDuDossier
} from '../../domain/pia/index.ts';
import type { Pia, QuelPv, SourcePresents } from '../../domain/pia/index.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import type { Eleve } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { Field, Input, Select } from '../../ui/Field.tsx';

interface Gestes {
  ajouter: (p: Pia) => Pia;
  changer: (p: Pia, i: number, v: string) => Pia;
  retirer: (p: Pia, i: number) => Pia;
  /** Noms accessibles de la ligne `n` (comptée à partir de 1) et de son bouton « Retirer ». */
  nomLigne: (n: number) => string;
  nomRetirer: (n: number) => string;
}

/** Gestes sur une ligne de présents, propres à chaque procès-verbal. */
const GESTES: Record<QuelPv, Gestes> = {
  pv1: { ajouter: (p) => ajouterPresent(p), changer: changerPresent, retirer: retirerPresent, nomLigne: (n) => `Personne présente ${n}`, nomRetirer: (n) => `Retirer la personne ${n}` },
  pv2: {
    ajouter: (p) => ajouterPresentPv2(p), changer: changerPresentPv2, retirer: retirerPresentPv2,
    nomLigne: (n) => `Personne présente au PV 2, ${n}`, nomRetirer: (n) => `Retirer la personne ${n} du PV 2`
  }
};

const pluriel = (n: number): string => `${n} personne${n > 1 ? 's' : ''}`;

interface Props {
  quel: QuelPv;
  eleve: Eleve;
  pia: Pia;
  changer: (modification: (p: Pia) => Pia) => void;
  /** PIA des autres élèves (toutes années : le tri garde la même année). */
  autres: readonly Pia[];
  /** Nom affiché d'un élève, pour dire de qui on reprend la liste. */
  nomDe: (eleveId: string) => string;
  aide: string;
  /** Gestes en plus, propres à ce procès-verbal (PV 2 : « Reprendre les présents du PV 1 »). */
  actions?: ReactNode;
}

/** « Élève Alpha, réunion du 12/10/2026 (7 personnes) ». */
const libelleSource = (s: SourcePresents, nom: string): string => `${nom}${s.date ? `, réunion du ${dateFR(s.date)}` : ''} (${pluriel(s.presents.length)})`;

/**
 * Personnes présentes à la réunion. Plusieurs élèves passent souvent devant la même équipe : on reprend la liste
 * d'un autre élève (proposée d'office tant que la liste est vide), puis on retire les absents et on ajoute,
 * d'un toucher, les personnes du dossier (titulaires, enseignants, responsable) qui changent d'un élève à l'autre.
 */
export function PresentsReunion({ quel, eleve, pia, changer, autres, nomDe, aide, actions }: Props) {
  const gestes = GESTES[quel];
  const titreId = `pia-presents-${quel}-titre`;
  const sources = sourcesDePresents(pia, autres, quel);
  const [choisie, setChoisie] = useState('');
  const source = sources.find((s) => s.eleveId === choisie) ?? sources[0];
  const vide = presentsDe(pia, quel).length === 0;
  const suggestions = suggestionsDuDossier(eleve, pia, quel);
  const reprendre = (s: SourcePresents) => changer((p) => reprendrePresents(p, quel, s.presents));
  const proposee = vide ? sources[0] : undefined;

  return (
    <div className="field">
      <span className="field-label" id={titreId}>Personnes présentes</span>
      <p className="field-hint">{aide}</p>
      {proposee ? (
        <div className="pia-reprise" role="group" aria-label="Même réunion qu’un autre élève ?">
          <p>Même réunion que <strong>{nomDe(proposee.eleveId)}</strong>{proposee.date ? ` (${dateFR(proposee.date)})` : ''} ? Reprenez sa liste, puis retirez les absents et ajoutez les personnes qui manquent.</p>
          <div><Button variante="primaire" onClick={() => reprendre(proposee)}>Reprendre ses {pluriel(proposee.presents.length)}</Button></div>
        </div>
      ) : null}
      <ul className="pia-lignes" aria-labelledby={titreId}>
        {pia[quel].presents.map((x, i) => (
          <li key={i}>
            <Input value={x} aria-label={gestes.nomLigne(i + 1)} placeholder="Nom, fonction" onChange={(ev) => changer((p) => gestes.changer(p, i, ev.target.value))} />
            <Button variante="discret" aria-label={gestes.nomRetirer(i + 1)} onClick={() => changer((p) => gestes.retirer(p, i))}>Retirer</Button>
          </li>
        ))}
      </ul>
      {suggestions.length ? (
        <div className="pia-suggestions" role="group" aria-label="Ajouter depuis le dossier de l’élève">
          <span className="field-hint">Ajouter depuis le dossier :</span>
          {suggestions.map((s) => (
            <Button key={s} onClick={() => changer((p) => reprendrePresents(p, quel, [s]))} aria-label={`Ajouter ${s}`}>+ {s}</Button>
          ))}
        </div>
      ) : null}
      <div className="pia-actions">
        <Button onClick={() => changer((p) => gestes.ajouter(p))}>Ajouter une personne</Button>
        {actions}
      </div>
      {sources.length && source ? (
        <div className="pia-reprise-autre">
          <div className="pia-reprise-ligne">
            <Field label="Reprendre la liste d’un autre élève" optionnel>
              {(id) => (
                <Select id={id} value={source.eleveId} aria-describedby={`${titreId}-reprise`} onChange={(ev) => setChoisie(ev.target.value)}>
                  {sources.map((s) => <option key={s.eleveId} value={s.eleveId}>{libelleSource(s, nomDe(s.eleveId))}</option>)}
                </Select>
              )}
            </Field>
            <Button onClick={() => reprendre(source)}>Reprendre</Button>
          </div>
          <p className="field-hint" id={`${titreId}-reprise`}>Seules les personnes qui manquent sont ajoutées ; rien n’est retiré, et la liste de l’autre élève ne change pas.</p>
        </div>
      ) : null}
    </div>
  );
}
