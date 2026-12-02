import { useEffect, useMemo, useState } from 'react';
import { PERIODES_AGENDA, creneauxAbsence, erreurMotifAgent, jourComplet, occurrencesAgenda } from '../../domain/agenda/index.ts';
import type { Activite, Occurrence } from '../../domain/agenda/index.ts';
import { nomAffiche } from '../../domain/eleves/index.ts';
import { MOTIFS_ABSENCE_AGENT } from '../../domain/types.ts';
import type { Eleve, MotifAbsenceAgent, Seance } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { Chips } from '../../ui/Chip.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field, Input } from '../../ui/Field.tsx';

/** Ce que la fenêtre ouvre : les jours visés et, depuis une note « Grève », le motif déjà choisi. */
export interface DemandeAbsenceAgent {
  du: string;
  au: string;
  motif?: MotifAbsenceAgent;
}

export interface ChoixAbsenceAgent {
  aMarquer: Occurrence[];
  motif?: MotifAbsenceAgent;
  precision?: string;
}

interface Props {
  demande: DemandeAbsenceAgent | null;
  activites: readonly Activite[];
  seances: readonly Seance[];
  eleves: readonly Eleve[];
  onConfirmer: (choix: ChoixAbsenceAgent) => void;
  onFermer: () => void;
}

const CLES_MOTIFS = Object.keys(MOTIFS_ABSENCE_AGENT) as MotifAbsenceAgent[];

/** « lundi 23 novembre, 2e H à 3e H : Prénom Nom (Mathématiques) » : de quoi reconnaître chaque créneau. */
function decrire(o: Occurrence, eleves: readonly Eleve[]): string {
  const eleve = eleves.find((e) => e.id === o.activite.eleveId);
  const periodes = o.fin > o.debut ? `${PERIODES_AGENDA[o.debut]?.label} à ${PERIODES_AGENDA[o.fin]?.label}` : PERIODES_AGENDA[o.debut]?.label;
  const matiere = o.activite.matiere ? ` (${o.activite.matiere})` : '';
  return `${jourComplet(o.date)}, ${periodes} : ${eleve ? nomAffiche(eleve) : 'élève'}${matiere}`;
}

/** « Je suis absent(e) » : marque d'un coup les créneaux d'élèves d'un ou plusieurs jours, avec le motif. */
export function AbsenceAgentDialog({ demande, activites, seances, eleves, onConfirmer, onFermer }: Props) {
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [motif, setMotif] = useState<MotifAbsenceAgent | undefined>();
  const [precision, setPrecision] = useState('');
  const [essai, setEssai] = useState(false);
  useEffect(() => {
    if (!demande) return;
    setDu(demande.du);
    setAu(demande.au);
    setMotif(demande.motif);
    setPrecision('');
    setEssai(false);
  }, [demande]);
  const valides = Boolean(du && au && au >= du);
  const creneaux = useMemo(() => (valides ? creneauxAbsence(occurrencesAgenda([...activites], du, au, [...seances]), seances) : { aMarquer: [], dejaEncodes: [] }), [valides, activites, du, au, seances]);
  const erreurMotif = erreurMotifAgent(motif, precision);
  const raison = !valides ? 'Choisissez des dates.' : creneaux.aMarquer.length === 0 ? 'Aucun créneau d’élève à marquer ces jours-là.' : undefined;
  const confirmer = () => {
    setEssai(true);
    if (raison || erreurMotif) return;
    onConfirmer({ aMarquer: creneaux.aMarquer, ...(motif ? { motif } : {}), ...(precision.trim() ? { precision } : {}) });
  };
  const choisirMotif = (libelle: string | undefined) => {
    setMotif(CLES_MOTIFS.find((k) => MOTIFS_ABSENCE_AGENT[k] === libelle));
    if (libelle !== MOTIFS_ABSENCE_AGENT.autre) setPrecision('');
  };

  return (
    <Dialog ouvert={demande !== null} titre="Je suis absent(e)" onFermer={onFermer}>
      {demande ? (
        <form className="note-jour-form" onSubmit={(e) => { e.preventDefault(); confirmer(); }}>
          <p className="field-hint">Chaque créneau d’élève de ces jours reçoit une séance « Agent du pôle absent ». Le motif reste dans l’application : il n’apparaît ni dans le Journalier, ni dans le Word, ni dans le PIA.</p>
          <div className="note-jour-dates">
            <Field label="Premier jour">
              {(id, champ) => <Input id={id} {...champ} type="date" value={du} onChange={(e) => { setDu(e.target.value); if (!au || au < e.target.value) setAu(e.target.value); }} />}
            </Field>
            <Field label="Dernier jour">
              {(id, champ) => <Input id={id} {...champ} type="date" value={au} min={du} onChange={(e) => setAu(e.target.value)} />}
            </Field>
          </div>
          <div role="group" aria-label="Motif de l’absence">
            <p className="field-label">Motif <span className="opt">facultatif</span></p>
            <Chips options={CLES_MOTIFS.map((k) => MOTIFS_ABSENCE_AGENT[k])} valeurs={motif ? [MOTIFS_ABSENCE_AGENT[motif]] : []} unique onChange={(v) => choisirMotif(v[0])} />
          </div>
          {motif === 'autre' ? (
            <Field label="Précisez le motif" obligatoire {...(essai && erreurMotif ? { erreur: erreurMotif } : {})}>
              {(id, champ) => <Input id={id} {...champ} value={precision} onChange={(e) => setPrecision(e.target.value)} />}
            </Field>
          ) : null}
          <div className="absence-creneaux" aria-live="polite">
            {creneaux.aMarquer.length ? (
              <>
                <p><strong>{creneaux.aMarquer.length === 1 ? '1 créneau sera marqué' : `${creneaux.aMarquer.length} créneaux seront marqués`}</strong> :</p>
                <ul>{creneaux.aMarquer.map((o) => <li key={o.cle}>{decrire(o, eleves)}</li>)}</ul>
              </>
            ) : valides ? <p>Aucun créneau d’élève à marquer ces jours-là.</p> : null}
            {creneaux.dejaEncodes.length ? (
              <p className="field-hint">{creneaux.dejaEncodes.length === 1 ? '1 créneau a déjà sa séance : il ne change pas.' : `${creneaux.dejaEncodes.length} créneaux ont déjà leur séance : ils ne changent pas.`}</p>
            ) : null}
          </div>
          <div className="fiche-actions">
            <Button type="submit" variante="primaire" raison={raison}>Marquer ces créneaux</Button>
            <Button data-focus-initial onClick={onFermer}>Annuler</Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
