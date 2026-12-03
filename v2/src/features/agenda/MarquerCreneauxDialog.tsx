import { useEffect, useMemo, useState } from 'react';
import { PERIODES_AGENDA, creneauxDesJours, erreurMotifAgent, erreurMotifSuspension, jourComplet } from '../../domain/agenda/index.ts';
import type { Activite, CreneauxAMarquer, Ecole, MarquageSeance, Occurrence } from '../../domain/agenda/index.ts';
import { nomAffiche } from '../../domain/eleves/index.ts';
import { MOTIFS_ABSENCE_AGENT, MOTIFS_SUSPENSION } from '../../domain/types.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { Chips } from '../../ui/Chip.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field, Input } from '../../ui/Field.tsx';

/** Qui manque : l'agent (« Je suis absent(e) ») ou le cours lui-même (« Cours suspendus » par l'école). */
export type GenreMarquage = MarquageSeance['presence'];

/** Ce que la fenêtre ouvre : les jours visés, le genre et, depuis une note de journée, le motif déjà choisi et l'école. */
export interface DemandeMarquage {
  genre: GenreMarquage;
  du: string;
  au: string;
  motif?: string;
  /** École de la note : seuls ses créneaux sont visés (sans école : toutes). */
  ecoleId?: string;
}

export interface ChoixMarquage {
  aMarquer: Occurrence[];
  marquage: MarquageSeance;
}

interface Props {
  demande: DemandeMarquage | null;
  activites: readonly Activite[];
  seances: readonly Seance[];
  eleves: readonly Eleve[];
  ecoles: readonly Ecole[];
  onConfirmer: (choix: ChoixMarquage) => void;
  onFermer: () => void;
}

/** Les mots de chaque genre : titre, explication, motifs proposés, message d'erreur et bouton. */
const TEXTES: Record<GenreMarquage, { titre: string; aide: string; motifs: Readonly<Record<string, string>>; libelleMotif: string; erreur: (m: string | undefined, p: string) => string | undefined }> = {
  absent_agent: {
    titre: 'Je suis absent(e)',
    aide: 'Chaque créneau d’élève de ces jours reçoit une séance « Agent du pôle absent ». Le motif reste dans l’application : il n’apparaît ni dans le Journalier, ni dans le Word, ni dans le PIA.',
    motifs: MOTIFS_ABSENCE_AGENT,
    libelleMotif: 'Motif de l’absence',
    erreur: (m, p) => erreurMotifAgent(m as keyof typeof MOTIFS_ABSENCE_AGENT | undefined, p)
  },
  cours_suspendu: {
    titre: 'Cours suspendus',
    aide: 'Chaque créneau d’élève de ces jours reçoit une séance « Cours suspendu ». Le motif est écrit dans le Journalier, jamais dans l’export sans nom.',
    motifs: MOTIFS_SUSPENSION,
    libelleMotif: 'Motif de la suspension',
    erreur: (m, p) => erreurMotifSuspension(m as keyof typeof MOTIFS_SUSPENSION | undefined, p)
  }
};

/** « lundi 23 novembre, 2e H : Prénom Nom (Mathématiques) » : de quoi reconnaître chaque créneau. */
function decrire(o: Occurrence, eleves: readonly Eleve[]): string {
  const eleve = eleves.find((e) => e.id === o.activite.eleveId);
  const periodes = o.fin > o.debut ? `${PERIODES_AGENDA[o.debut]?.label} à ${PERIODES_AGENDA[o.fin]?.label}` : PERIODES_AGENDA[o.debut]?.label;
  const matiere = o.activite.matiere ? ` (${o.activite.matiere})` : '';
  return `${jourComplet(o.date)}, ${periodes} : ${eleve ? nomAffiche(eleve) : 'élève'}${matiere}`;
}

/** Pluriel simple : « 1 créneau a… » / « 3 créneaux ont… ». */
const selonNombre = (n: number, un: string, plusieurs: string): string => (n === 1 ? un : plusieurs.replace('{n}', String(n)));

/**
 * Ce qui ne sera pas marqué, et pourquoi : les créneaux qui ont déjà leur séance, et ceux annulés dans l'agenda
 * (un cours annulé ne laisse aucune trace au Journalier ; rétabli puis marqué, il y est écrit « Cours suspendu »).
 */
export function RemarquesCreneaux({ creneaux }: { creneaux: CreneauxAMarquer }) {
  const encodes = creneaux.dejaEncodes.length;
  const annules = creneaux.annules.length;
  return (
    <>
      {encodes ? <p className="field-hint">{selonNombre(encodes, '1 créneau a déjà sa séance : il ne change pas.', '{n} créneaux ont déjà leur séance : ils ne changent pas.')}</p> : null}
      {annules ? (
        <p className="field-hint">
          {selonNombre(annules, '1 créneau est annulé dans l’agenda : il ne change pas. Rétablissez-le pour le marquer.', '{n} créneaux sont annulés dans l’agenda : ils ne changent pas. Rétablissez-les pour les marquer.')}
        </p>
      ) : null}
    </>
  );
}

/** Le marquage enregistré, avec le motif du bon genre. */
function marquageDe(genre: GenreMarquage, motif: string | undefined, precision: string): MarquageSeance {
  const reste = { ...(precision.trim() ? { precision } : {}) };
  if (genre === 'absent_agent') return { presence: genre, ...(motif ? { motif: motif as keyof typeof MOTIFS_ABSENCE_AGENT } : {}), ...reste };
  return { presence: genre, ...(motif ? { motif: motif as keyof typeof MOTIFS_SUSPENSION } : {}), ...reste };
}

/** Marque d'un coup les créneaux d'élèves d'un ou plusieurs jours, avec le motif. */
export function MarquerCreneauxDialog({ demande, activites, seances, eleves, ecoles, onConfirmer, onFermer }: Props) {
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [motif, setMotif] = useState<string | undefined>();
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
  const genre = demande?.genre ?? 'absent_agent';
  const textes = TEXTES[genre];
  const ecole = demande?.ecoleId ? ecoles.find((e) => e.id === demande.ecoleId) : undefined;
  const valides = Boolean(du && au && au >= du);
  const creneaux = useMemo(() => creneauxDesJours({ activites, seances, eleves, ecoles, du, au, ecoleId: ecole?.id }), [activites, du, au, seances, ecole, eleves, ecoles]);
  const cles = Object.keys(textes.motifs);
  const erreurMotif = textes.erreur(motif, precision);
  const raison = !valides ? 'Choisissez des dates.' : creneaux.aMarquer.length === 0 ? 'Aucun créneau d’élève à marquer ces jours-là.' : undefined;
  const confirmer = () => {
    setEssai(true);
    if (raison || erreurMotif) return;
    onConfirmer({ aMarquer: creneaux.aMarquer, marquage: marquageDe(genre, motif, precision) });
  };
  const choisirMotif = (libelle: string | undefined) => {
    setMotif(cles.find((k) => textes.motifs[k] === libelle));
    if (libelle !== textes.motifs.autre) setPrecision('');
  };

  return (
    <Dialog ouvert={demande !== null} titre={textes.titre} onFermer={onFermer}>
      {demande ? (
        <form className="note-jour-form" onSubmit={(e) => { e.preventDefault(); confirmer(); }}>
          <p className="field-hint">{textes.aide}{ecole ? ` Seuls les créneaux de « ${ecole.nom} » sont visés.` : ''}</p>
          <div className="note-jour-dates">
            <Field label="Premier jour">
              {(id, champ) => <Input id={id} {...champ} type="date" value={du} onChange={(e) => { setDu(e.target.value); if (!au || au < e.target.value) setAu(e.target.value); }} />}
            </Field>
            <Field label="Dernier jour">
              {(id, champ) => <Input id={id} {...champ} type="date" value={au} min={du} onChange={(e) => setAu(e.target.value)} />}
            </Field>
          </div>
          <div role="group" aria-label={textes.libelleMotif}>
            <p className="field-label">Motif <span className="opt">facultatif</span></p>
            <Chips options={cles.map((k) => textes.motifs[k]!)} valeurs={motif ? [textes.motifs[motif]!] : []} unique onChange={(v) => choisirMotif(v[0])} />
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
            ) : null}
            <RemarquesCreneaux creneaux={creneaux} />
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
