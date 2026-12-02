import { MOTIFS_ABSENCE_AGENT, MOTIFS_ABSENCE_ELEVE, MOTIFS_SUSPENSION, PRESENCE_LIBELLES, PRESENCE_PROF_ABSENT_VU } from '../../domain/types.ts';
import type { Eleve, MissionAgent, Presence, Seance } from '../../domain/types.ts';
import { elevesProposes, nomAffiche } from '../../domain/eleves/index.ts';
import { Chips } from '../../ui/Chip.tsx';
import { Field, Input, Select } from '../../ui/Field.tsx';
import { Groupe } from '../../ui/Groupe.tsx';
import type { ErreursChamps } from './brouillon.ts';

/*
 * Présence en deux temps (lots P3a et P3b) : « Que s'est-il passé ? », puis une précision seulement si besoin.
 * Les valeurs enregistrées ne changent pas : « Professeur absent, élève vu en individuel » reste une séance tenue
 * (`present` + `profAbsent`) ; « Autre mission » et « Réattribué » restent « Élève absent — séance non tenue »
 * (`absent_eleve` + `missionAgent`) : le taux de présence de l'élève ne bouge pas.
 */
type Situation = 'normale' | 'eleve' | 'prof' | 'suspendu' | 'agent';

const SITUATIONS: readonly { cle: Situation; titre: string }[] = [
  { cle: 'normale', titre: 'Séance normale' },
  { cle: 'eleve', titre: 'Élève absent' },
  { cle: 'prof', titre: 'Professeur absent' },
  { cle: 'suspendu', titre: 'Cours suspendu / annulé' },
  { cle: 'agent', titre: 'Je suis absent(e)' }
];

/** La question posée en second, selon la situation. */
const SECONDE_QUESTION: Readonly<Record<Situation, string>> = {
  normale: 'Précisez', eleve: 'Et vous ?', prof: 'Précisez', suspendu: 'Précisez', agent: 'Précisez'
};

/** Une précision de la deuxième question : la présence enregistrée, la mission de l'agent et le libellé court. */
interface Precision { cle: string; presence: Presence; profAbsent: boolean; mission?: MissionAgent; titre: string; aide: string }

/** Les précisions proposées pour chaque situation ; la première est choisie d'office. */
const PRECISIONS: Readonly<Record<Situation, readonly Precision[]>> = {
  normale: [{ cle: 'present', presence: 'present', profAbsent: false, titre: 'Séance normale', aide: PRESENCE_LIBELLES.present.aide }],
  eleve: [
    { cle: 'absent_eleve', presence: 'absent_eleve', profAbsent: false, titre: 'Séance non tenue', aide: PRESENCE_LIBELLES.absent_eleve.aide },
    { cle: 'absent_eleve_coteach', presence: 'absent_eleve_coteach', profAbsent: false, titre: 'Co-intervention (je reste en classe)', aide: PRESENCE_LIBELLES.absent_eleve_coteach.aide },
    {
      cle: 'autre_mission', presence: 'absent_eleve', profAbsent: false, mission: 'autre_mission', titre: 'Autre mission',
      aide: 'Vous avez assuré une autre mission. Elle reste dans l’application : le Journalier écrit seulement « Élève absent — séance non tenue ».'
    },
    {
      cle: 'reattribution', presence: 'absent_eleve', profAbsent: false, mission: 'reattribution', titre: 'Réattribué à un autre élève',
      aide: 'Vous avez vu un autre élève en IPT à la place : après l’enregistrement, sa séance s’ouvre au même créneau. Son nom n’apparaît jamais dans le Journalier de cet élève-ci.'
    }
  ],
  prof: [
    { cle: 'absent_prof', presence: 'absent_prof', profAbsent: false, titre: 'Cours annulé', aide: PRESENCE_LIBELLES.absent_prof.aide },
    { cle: 'present-prof-absent', presence: 'present', profAbsent: true, titre: 'Élève vu en individuel', aide: PRESENCE_PROF_ABSENT_VU.aide }
  ],
  suspendu: [{ cle: 'cours_suspendu', presence: 'cours_suspendu', profAbsent: false, titre: 'Cours suspendu', aide: PRESENCE_LIBELLES.cours_suspendu.aide }],
  agent: [{ cle: 'absent_agent', presence: 'absent_agent', profAbsent: false, titre: 'Agent du pôle absent', aide: PRESENCE_LIBELLES.absent_agent.aide }]
};

/** La situation d'une séance, d'après sa présence enregistrée. */
function situationDe(s: Pick<Seance, 'presence' | 'profAbsent'>): Situation {
  if (s.presence === 'present') return s.profAbsent ? 'prof' : 'normale';
  if (s.presence === 'absent_eleve' || s.presence === 'absent_eleve_coteach') return 'eleve';
  if (s.presence === 'absent_prof') return 'prof';
  if (s.presence === 'cours_suspendu') return 'suspendu';
  return 'agent';
}

/** La précision d'une séance parmi celles de sa situation (la première à défaut). */
function precisionDe(s: Seance, precisions: readonly Precision[]): Precision {
  const choisie = precisions.find((p) => p.presence === s.presence && p.profAbsent === (s.profAbsent === true) && p.mission === s.missionAgent);
  return choisie ?? precisions[0]!;
}

const SANS_MOTIF_AGENT: Partial<Seance> = { motifAbsenceAgent: undefined, precisionAbsenceAgent: undefined };
const SANS_MOTIF_SUSPENSION: Partial<Seance> = { motifSuspension: undefined, precisionSuspension: undefined };
const SANS_MOTIF_ELEVE: Partial<Seance> = { motifAbsenceEleve: undefined, precisionAbsenceEleve: undefined };

/** Changer de présence efface ce qui ne la concerne plus (motifs, mission) : rien ne doit rester caché dans la séance. */
function changementDePresence(p: Precision): Partial<Seance> {
  const eleveAbsent = p.presence === 'absent_eleve' || p.presence === 'absent_eleve_coteach';
  return {
    presence: p.presence,
    profAbsent: p.profAbsent,
    missionAgent: p.mission,
    ...(p.mission === 'autre_mission' ? {} : { precisionMission: undefined }),
    ...(p.mission === 'reattribution' ? {} : { reattribueA: undefined }),
    ...(p.presence === 'absent_agent' ? {} : SANS_MOTIF_AGENT),
    ...(p.presence === 'cours_suspendu' ? {} : SANS_MOTIF_SUSPENSION),
    ...(eleveAbsent ? {} : SANS_MOTIF_ELEVE)
  };
}

/** Pastilles d'un choix unique (radio) : une des deux questions de la présence. */
function ChoixRadio<T extends { cle: string; titre: string }>({ nom, legende, choix, actif, teinte, onChoisir }: {
  nom: string; legende: string; choix: readonly T[]; actif: string; teinte: (c: T) => string; onChoisir: (c: T) => void;
}) {
  return (
    <fieldset className="presence">
      <legend className="presence-question">{legende}</legend>
      {choix.map((c) => (
        <label key={c.cle} className="presence-choix" data-actif={actif === c.cle} data-presence={teinte(c)}>
          <input type="radio" name={nom} value={c.cle} checked={actif === c.cle} onChange={() => onChoisir(c)} />
          <span>{c.titre}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Ce qu'un champ de motif reçoit : la liste, le choix, la précision de « Autre » et où écrire. */
interface PropsMotif<K extends string> {
  titre: string;
  aide: string;
  motifs: Readonly<Record<K, string>>;
  valeur: K | undefined;
  precision: string | undefined;
  erreur: string | undefined;
  onChoisir: (cle: K | undefined) => void;
  onPreciser: (texte: string) => void;
}

/** Motif en pastilles (un toucher, facultatif) ; « Autre » demande une précision. */
function MotifChamp<K extends string>({ titre, aide, motifs, valeur, precision, erreur, onChoisir, onPreciser }: PropsMotif<K>) {
  const cles = Object.keys(motifs) as K[];
  const choisi = valeur ? motifs[valeur] : undefined;
  return (
    <div className="motif-absence">
      <Groupe titre={titre} mention="facultatif">
        <p className="field-hint">{aide}</p>
        <Chips options={cles.map((k) => motifs[k])} valeurs={choisi ? [choisi] : []} unique onChange={(v) => onChoisir(cles.find((k) => motifs[k] === v[0]))} />
      </Groupe>
      {valeur === 'autre' ? (
        <Field label="Précisez le motif" obligatoire {...(erreur ? { erreur } : {})}>
          {(id, champ) => <Input id={id} {...champ} value={precision ?? ''} onChange={(e) => onPreciser(e.target.value)} />}
        </Field>
      ) : null}
    </div>
  );
}

interface PropsPresence {
  s: Seance;
  maj: (patch: Partial<Seance>) => void;
  eleves: readonly Eleve[];
  erreurs: ErreursChamps;
}

/** Motif de l'absence de l'élève : écrit au Journalier, jamais dans l'export sans nom. */
function MotifEleve({ s, maj, erreurs }: PropsPresence) {
  return (
    <MotifChamp titre="Pourquoi l’élève est absent" aide="Le Journalier l’écrit : « Élève absent (maladie) ». L’export sans nom ne l’écrit pas."
      motifs={MOTIFS_ABSENCE_ELEVE} valeur={s.motifAbsenceEleve} precision={s.precisionAbsenceEleve} erreur={erreurs.motifEleve}
      onChoisir={(cle) => maj(cle ? { motifAbsenceEleve: cle, ...(cle === 'autre' ? {} : { precisionAbsenceEleve: undefined }) } : SANS_MOTIF_ELEVE)}
      onPreciser={(texte) => maj({ precisionAbsenceEleve: texte })} />
  );
}

/** Autre mission (précision facultative) ou élève vu à la place (obligatoire) : reste dans l'application. */
function MissionChamp({ s, maj, eleves, erreurs }: PropsPresence) {
  if (s.missionAgent === 'autre_mission') {
    return (
      <Field label="Quelle mission" optionnel>
        {(id, champ) => <Input id={id} {...champ} value={s.precisionMission ?? ''} onChange={(e) => maj({ precisionMission: e.target.value })} />}
      </Field>
    );
  }
  if (s.missionAgent !== 'reattribution') return null;
  const autres = elevesProposes([...eleves], s.reattribueA ?? '').filter((e) => e.id !== s.eleveId);
  return (
    <Field label="Élève vu à la place" obligatoire {...(erreurs.reattribution ? { erreur: erreurs.reattribution } : {})}>
      {(id, champ) => (
        <Select id={id} {...champ} value={s.reattribueA ?? ''} onChange={(e) => maj({ reattribueA: e.target.value || undefined })}>
          <option value="">Choisir un élève</option>
          {autres.map((e) => <option key={e.id} value={e.id}>{nomAffiche(e)}</option>)}
        </Select>
      )}
    </Field>
  );
}

/** Les deux questions de la présence, puis les motifs et la mission qui en dépendent. */
export function ChoixPresence(props: PropsPresence) {
  const { s, maj, erreurs } = props;
  const situation = situationDe(s);
  const precisions = PRECISIONS[situation];
  const precision = precisionDe(s, precisions);
  return (
    <>
      <div className="presence-deux-temps">
        <ChoixRadio nom="situation" legende="Que s’est-il passé ?" choix={SITUATIONS} actif={situation}
          teinte={(c) => c.cle} onChoisir={(c) => { if (c.cle !== situation) maj(changementDePresence(PRECISIONS[c.cle][0]!)); }} />
        {situation === 'eleve' ? <MotifEleve {...props} /> : null}
        {precisions.length > 1 ? (
          <ChoixRadio nom="presence" legende={SECONDE_QUESTION[situation]} choix={precisions} actif={precision.cle}
            teinte={(p) => p.presence} onChoisir={(p) => maj(changementDePresence(p))} />
        ) : null}
        <p className="field-hint presence-aide">{precision.aide}</p>
        <MissionChamp {...props} />
      </div>
      {s.presence === 'absent_agent' ? (
        <MotifChamp titre="Motif de votre absence" aide="Il reste dans l’application : il n’apparaît ni dans le Journalier, ni dans le Word, ni dans le PIA."
          motifs={MOTIFS_ABSENCE_AGENT} valeur={s.motifAbsenceAgent} precision={s.precisionAbsenceAgent} erreur={erreurs.motifAgent}
          onChoisir={(cle) => maj(cle ? { motifAbsenceAgent: cle, ...(cle === 'autre' ? {} : { precisionAbsenceAgent: undefined }) } : SANS_MOTIF_AGENT)}
          onPreciser={(texte) => maj({ precisionAbsenceAgent: texte })} />
      ) : null}
      {s.presence === 'cours_suspendu' ? (
        <MotifChamp titre="Pourquoi le cours n’a pas lieu" aide="Le Journalier l’écrit : « Cours suspendu (conseil de classe) ». L’export sans nom ne l’écrit pas."
          motifs={MOTIFS_SUSPENSION} valeur={s.motifSuspension} precision={s.precisionSuspension} erreur={erreurs.motifSuspension}
          onChoisir={(cle) => maj(cle ? { motifSuspension: cle, ...(cle === 'autre' ? {} : { precisionSuspension: undefined }) } : SANS_MOTIF_SUSPENSION)}
          onPreciser={(texte) => maj({ precisionSuspension: texte })} />
      ) : null}
    </>
  );
}
