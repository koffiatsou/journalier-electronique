import type { ReactNode } from 'react';
import { NB_COULEURS, NOMS_COULEURS, TYPES_LIBELLES, ecoleParDefaut, infosJour, jourComplet, premiereDateDeClasse } from '../../domain/agenda/index.ts';
import type { Activite, Ecole, Occurrence, TypeActivite } from '../../domain/agenda/index.ts';
import { elevesProposes, languesDe, nomAffiche } from '../../domain/eleves/index.ts';
import type { Eleve } from '../../domain/types.ts';
import { ChampSuggestions } from '../../ui/ChampSuggestions.tsx';
import { Field, Input, Select } from '../../ui/Field.tsx';
import { ChampsRemplacement } from './ChampsRemplacement.tsx';
import { aHeuresLibres, erreurHeures, estRemplacement, optionsPeriodes } from './saisieActivite.ts';
import type { SaisieActivite } from './saisieActivite.ts';

/** La saisie du panneau et la façon de la changer, communes à tous les groupes de champs. */
interface PropsChamps {
  saisie: SaisieActivite;
  maj: (champs: Partial<SaisieActivite>) => void;
}

const TYPES = Object.keys(TYPES_LIBELLES) as TypeActivite[];
/** Pas (secondes) des champs d'heure : de cinq en cinq minutes. */
const PAS_HEURE = 300;

export function ChoixType({ saisie, maj }: PropsChamps) {
  return (
    <div className="field">
      <span className="field-label">Type d’activité</span>
      <div className="chips" role="radiogroup" aria-label="Type d’activité">
        {TYPES.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={saisie.type === t} className="chip" onClick={() => maj({ type: t })}>{TYPES_LIBELLES[t]}</button>
        ))}
      </div>
    </div>
  );
}

interface PropsEleve extends PropsChamps {
  eleves: Eleve[];
  /** École de l'élève, à nommer seulement si l'agent en a plusieurs. */
  ecole: Ecole;
  plusieurs: boolean;
  children: ReactNode;
}

/** Élève accompagné (du dossier ou nom libre) ; `children` : sa matière. */
export function ChampsEleve({ saisie, maj, eleves, ecole, plusieurs, children }: PropsEleve) {
  const { eleveId, nomLibre } = saisie;
  return (
    <>
      <Field label="Élève">
        {(id) => (
          <Select id={id} value={eleveId} onChange={(e) => maj({ eleveId: e.target.value })}>
            <option value="">Autre (nom libre)</option>
            {elevesProposes(eleves, eleveId).map((e) => <option key={e.id} value={e.id}>{nomAffiche(e)}</option>)}
          </Select>
        )}
      </Field>
      {!eleveId ? (
        <Field label="Nom saisi librement">
          {(id) => <Input id={id} value={nomLibre} onChange={(e) => maj({ nomLibre: e.target.value })} placeholder="Prénom ou initiales" />}
        </Field>
      ) : null}
      {plusieurs ? <p className="field-hint">École : {ecole.nom} (celle du dossier de l’élève).</p> : null}
      {children}
    </>
  );
}

interface PropsMatiere extends PropsChamps {
  eleve: Eleve | undefined;
  occurrence: Occurrence | null;
  /** Répétition d'origine : reprise quand le cours est remplacé, car le remplacement ne vaut que pour sa date. */
  repetitionDeBase: Activite['repetition'];
}

/** Matière du cours, ou cours prévu et cours donné quand il est remplacé. */
export function ChampMatiere({ saisie, maj, eleve, occurrence, repetitionDeBase }: PropsMatiere) {
  const remplacement = estRemplacement(saisie);
  const langues = eleve ? languesDe(eleve).filter((l) => !eleve.matieres.includes(l)) : [];
  const matieres = [...(eleve?.matieres ?? []), ...langues];
  return (
    <ChampsRemplacement possible={Boolean(occurrence && occurrence.statut !== 'annule')} prevu={saisie.prevu} motif={saisie.motif} encodee={occurrence?.statut === 'realise'}
      onCommencer={() => maj({ prevu: saisie.matiere, matiere: '', repetition: repetitionDeBase })}
      onRetirer={() => maj({ matiere: saisie.prevu ?? '', prevu: null, motif: '' })}
      onPrevu={(prevu) => maj({ prevu })} onMotif={(motif) => maj({ motif })}>
      <Field label={remplacement ? 'Remplacé par' : 'Matière'} optionnel={!remplacement}>
        {(id) => <ChampSuggestions id={id} value={saisie.matiere} onChange={(matiere) => maj({ matiere })} suggestions={matieres} pastille placeholder="Choisir ou saisir" />}
      </Field>
    </ChampsRemplacement>
  );
}

export function ChampEcole({ saisie, maj, ecoles }: PropsChamps & { ecoles: readonly Ecole[] }) {
  return (
    <Field label="École" aide="Les heures des périodes sont celles de cette école.">
      {(id) => (
        <Select id={id} value={saisie.ecoleId} onChange={(e) => maj({ ecoleId: e.target.value })}>
          <option value="">École par défaut ({ecoleParDefaut(ecoles).nom})</option>
          {ecoles.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
        </Select>
      )}
    </Field>
  );
}

function ChampsHeuresLibres({ saisie, maj }: PropsChamps) {
  const { heureDebut, heureFin } = saisie;
  const erreur = erreurHeures(saisie);
  return (
    <>
      <div className="ligne2">
        <Field label="De">{(id) => <Input id={id} type="time" step={PAS_HEURE} value={heureDebut} onChange={(e) => maj({ heureDebut: e.target.value })} />}</Field>
        <Field label="À">{(id) => <Input id={id} type="time" step={PAS_HEURE} value={heureFin} onChange={(e) => maj({ heureFin: e.target.value })} />}</Field>
      </div>
      {erreur && (heureDebut || heureFin) ? <p className="field-hint" role="alert">{erreur}</p> : null}
    </>
  );
}

function ChampsPeriodes({ saisie, maj, ecole }: PropsChamps & { ecole: Ecole }) {
  const { debut, fin } = saisie;
  const options = optionsPeriodes(ecole, debut, fin);
  // La fin suit le début : une activité ne peut pas finir avant d'avoir commencé.
  const changerDebut = (v: number) => maj({ debut: v, fin: Math.max(fin, v) });
  return (
    <div className="ligne2">
      <Field label="De">
        {(id) => (
          <Select id={id} value={debut} onChange={(e) => changerDebut(Number(e.target.value))}>
            {options.map((p) => <option key={p.i} value={p.i}>{p.texte}</option>)}
          </Select>
        )}
      </Field>
      <Field label="À">
        {(id) => (
          <Select id={id} value={fin} onChange={(e) => maj({ fin: Number(e.target.value) })}>
            {options.filter((p) => p.i >= debut).map((p) => <option key={p.i} value={p.i}>{p.texte}</option>)}
          </Select>
        )}
      </Field>
    </div>
  );
}

/** Jour, lieu et horaire : périodes de l'école, ou heures libres pour une activité sans élève. */
export function ChampsHoraire({ saisie, maj, ecole }: PropsChamps & { ecole: Ecole }) {
  return (
    <>
      <div className="ligne2">
        <Field label="Jour">{(id) => <Input id={id} type="date" value={saisie.date} onChange={(e) => maj({ date: e.target.value })} />}</Field>
        <Field label="Lieu" optionnel>{(id) => <Input id={id} value={saisie.lieu} onChange={(e) => maj({ lieu: e.target.value })} placeholder="Local, visio…" />}</Field>
      </div>
      {saisie.type !== 'eleve' ? (
        <label className="horaire-libre">
          <input type="checkbox" checked={saisie.libre} onChange={(e) => maj({ libre: e.target.checked })} /> Horaire libre (en dehors des périodes)
        </label>
      ) : null}
      {aHeuresLibres(saisie) ? <ChampsHeuresLibres saisie={saisie} maj={maj} /> : <ChampsPeriodes saisie={saisie} maj={maj} ecole={ecole} />}
    </>
  );
}

/** Aide sous « Répétition » : la série saute les congés ; si le jour choisi en est un, on dit quand elle commence. */
function aideRepetition(date: string, jusquau: string): string {
  const regle = 'Les jours fériés et les vacances scolaires sont sautés.';
  const jour = date ? infosJour(date) : undefined;
  if (!jour?.sansClasse) return regle;
  const debut = premiereDateDeClasse({ date, ...(jusquau ? { jusquau } : {}) });
  if (!debut) return `Toutes les dates tombent pendant des congés (${jour.libelle}) : elles seront affichées quand même.`;
  return `${regle} Le jour choisi en fait partie (${jour.libelle}) : la série commencera le ${jourComplet(debut)}.`;
}

/** Répétition et fin de la série. Un cours remplacé n'en a pas : il ne vaut que pour sa date. */
export function ChampsRepetition({ saisie, maj }: PropsChamps) {
  const { repetition, date, jusquau } = saisie;
  const chaqueSemaine = repetition === 'hebdomadaire';
  if (estRemplacement(saisie)) return null;
  return (
    <>
      <Field label="Répétition" {...(chaqueSemaine ? { aide: aideRepetition(date, jusquau) } : {})}>
        {(id) => (
          <Select id={id} value={repetition} onChange={(e) => maj({ repetition: e.target.value as Activite['repetition'] })}>
            <option value="aucune">Une seule fois</option>
            <option value="hebdomadaire">Chaque semaine</option>
          </Select>
        )}
      </Field>
      {chaqueSemaine ? (
        <Field label="Jusqu’au" optionnel aide="Laissez vide pour répéter sans fin.">
          {(id) => <Input id={id} type="date" value={jusquau} min={date} onChange={(e) => maj({ jusquau: e.target.value })} />}
        </Field>
      ) : null}
    </>
  );
}

export function ChoixCouleur({ saisie, maj }: PropsChamps) {
  const { couleur, type } = saisie;
  return (
    <div className="field">
      <span className="field-label">Couleur</span>
      <div className="pastilles-couleur" role="group" aria-label="Couleur">
        <button type="button" className="auto" aria-pressed={couleur === null} onClick={() => maj({ couleur: null })}>{type === 'eleve' ? 'Couleur de l’élève' : 'Automatique'}</button>
        {Array.from({ length: NB_COULEURS }, (_, i) => (
          <button key={i} type="button" className={`c-${i}`} aria-pressed={couleur === i} aria-label={NOMS_COULEURS[i]} onClick={() => maj({ couleur: i })} />
        ))}
      </div>
      <p className="field-hint">Couleur choisie : {couleur === null ? 'automatique' : NOMS_COULEURS[couleur]}</p>
    </div>
  );
}
