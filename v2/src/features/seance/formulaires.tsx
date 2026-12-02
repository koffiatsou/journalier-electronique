import { useEffect, useState } from 'react';
import {
  ACTIONS_SUITE_SUGGEREES, AIDES_SUGGEREES, COLLABORATIONS_SUGGEREES, EFFETS_LIBELLES,
  FILIERES_LIBELLES, interventionsAffichees, modalitesAffichees, NIVEAUX_LIBELLES, NIVEAUX_VIGILANCE, NIVEAU_MIN, OBSERVATIONS_SUGGEREES, PERIODES_DEFAUT, MOTIFS_ABSENCE_AGENT, MOTIFS_SUSPENSION, PRESENCE_LIBELLES, PRESENCE_PROF_ABSENT_VU, SITUATION_AIDE_LIBELLES, VIGILANCES_SUGGEREES, estVigilance
} from '../../domain/types.ts';
import { CLIMAT_LIBELLES } from '../../domain/types.ts';
import type { Aide, ClimatClasse, Eleve, Effet, MotifAbsenceAgent, MotifSuspension, Niveau, Observation, Presence, Seance, SituationAide } from '../../domain/types.ts';
import { LEXIQUE_ACCOMPAGNEMENTS, LEXIQUE_AIDES, LEXIQUE_NIVEAUX } from '../../domain/lexique.ts';
import { Button } from '../../ui/Button.tsx';
import { BoutonLexique } from '../../ui/Lexique.tsx';
import { Chips } from '../../ui/Chip.tsx';
import { Groupe, compteDe } from '../../ui/Groupe.tsx';
import { ChampSuggestions } from '../../ui/ChampSuggestions.tsx';
import { Field, Input, Select, Textarea } from '../../ui/Field.tsx';
import { anneeDeNiveau, cibleDeSeance, defautsSeance, formeDeFiliere, rentreeDeDate } from '../../domain/referentiel/index.ts';
import { elevesProposes, enseignantDuDossier, languesDe, nomAffiche } from '../../domain/eleves/index.ts';
import { ecoleDeEleve, nbPeriodesUtilisees } from '../../domain/agenda/index.ts';
import type { Ecole } from '../../domain/agenda/index.ts';
import type { Piste } from '../../domain/referentiel/index.ts';
import { indexDe } from '../../domain/referentiel/charger.ts';
import { ListeColonnes } from '../../ui/ListeColonnes.tsx';
import type { ErreursChamps } from './brouillon.ts';
import { Point, TEINTES_EFFET, TEINTES_NIVEAU, TEINTES_VIGILANCE } from '../../ui/Point.tsx';

export interface PropsFormulaire {
  s: Seance;
  maj: (patch: Partial<Seance>) => void;
}

/** Messages d'erreur à écrire sous les champs de l'étape 1 (vide tant que la personne n'a pas essayé d'enregistrer). */
interface PropsCreneau extends PropsFormulaire { eleves: Eleve[]; ecoles?: readonly Ecole[]; erreurs?: ErreursChamps }

const niveau = (n: number): Niveau => n as Niveau;
const effet = (n: number): Effet => n as Effet;

/* ───────── 1. Créneau et partie pédagogique ───────── */
/*
 * Présence en deux temps (lot P3a) : « Que s'est-il passé ? », puis une précision seulement si besoin.
 * Les valeurs enregistrées ne changent pas : « Professeur absent, élève vu en individuel » reste une séance tenue
 * (`present` + `profAbsent`), jamais une nouvelle valeur de présence.
 */
type Situation = 'normale' | 'eleve' | 'prof' | 'suspendu' | 'agent';

const SITUATIONS: readonly { cle: Situation; titre: string }[] = [
  { cle: 'normale', titre: 'Séance normale' },
  { cle: 'eleve', titre: 'Élève absent' },
  { cle: 'prof', titre: 'Professeur absent' },
  { cle: 'suspendu', titre: 'Cours suspendu / annulé' },
  { cle: 'agent', titre: 'Je suis absent(e)' }
];

/** Une précision de la deuxième question : la présence enregistrée et son libellé court. */
interface Precision { cle: string; presence: Presence; profAbsent: boolean; titre: string; aide: string }

/** Les précisions proposées pour chaque situation ; la première est choisie d'office. */
const PRECISIONS: Readonly<Record<Situation, readonly Precision[]>> = {
  normale: [{ cle: 'present', presence: 'present', profAbsent: false, titre: 'Séance normale', aide: PRESENCE_LIBELLES.present.aide }],
  eleve: [
    { cle: 'absent_eleve', presence: 'absent_eleve', profAbsent: false, titre: 'Séance non tenue', aide: PRESENCE_LIBELLES.absent_eleve.aide },
    { cle: 'absent_eleve_coteach', presence: 'absent_eleve_coteach', profAbsent: false, titre: 'Co-intervention (je reste en classe)', aide: PRESENCE_LIBELLES.absent_eleve_coteach.aide }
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

/** Changer de présence efface les motifs qui ne la concernent plus : ils ne doivent jamais rester cachés dans la séance. */
function changementDePresence(p: Precision): Partial<Seance> {
  return {
    presence: p.presence,
    profAbsent: p.profAbsent,
    ...(p.presence === 'absent_agent' ? {} : SANS_MOTIF_AGENT),
    ...(p.presence === 'cours_suspendu' ? {} : SANS_MOTIF_SUSPENSION)
  };
}

/** Pastilles d'un choix unique (radio) : la présence d'une séance, en deux questions. */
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

/** Quitter « Agent du pôle absent » efface le motif : il ne doit jamais rester caché dans une séance tenue. */
const SANS_MOTIF_AGENT: Partial<Seance> = { motifAbsenceAgent: undefined, precisionAbsenceAgent: undefined };
/** Même règle pour le motif d'un cours suspendu. */
const SANS_MOTIF_SUSPENSION: Partial<Seance> = { motifSuspension: undefined, precisionSuspension: undefined };

/** Motif d'un cours suspendu : pastilles, précision obligatoire pour « Autre ». Écrit au Journalier, jamais dans l'export sans nom. */
function MotifSuspensionChamp({ s, maj, erreur }: PropsFormulaire & { erreur?: string | undefined }) {
  const cles = Object.keys(MOTIFS_SUSPENSION) as MotifSuspension[];
  const choisi = s.motifSuspension ? MOTIFS_SUSPENSION[s.motifSuspension] : undefined;
  const choisir = (libelle: string | undefined) => {
    const cle = cles.find((k) => MOTIFS_SUSPENSION[k] === libelle);
    maj(cle ? { motifSuspension: cle, ...(cle === 'autre' ? {} : { precisionSuspension: undefined }) } : SANS_MOTIF_SUSPENSION);
  };
  return (
    <div className="motif-absence">
      <Groupe titre="Pourquoi le cours n’a pas lieu" mention="facultatif">
        <p className="field-hint">Le Journalier l’écrit : « Cours suspendu (conseil de classe) ». L’export sans nom ne l’écrit pas.</p>
        <Chips options={cles.map((k) => MOTIFS_SUSPENSION[k])} valeurs={choisi ? [choisi] : []} unique onChange={(v) => choisir(v[0])} />
      </Groupe>
      {s.motifSuspension === 'autre' ? (
        <Field label="Précisez le motif" obligatoire {...(erreur ? { erreur } : {})}>
          {(id, champ) => <Input id={id} {...champ} value={s.precisionSuspension ?? ''} onChange={(e) => maj({ precisionSuspension: e.target.value })} />}
        </Field>
      ) : null}
    </div>
  );
}

/** Motif de l'absence de l'agent : pastilles (un toucher), précision obligatoire pour « Autre ». Reste dans l'application. */
function MotifAbsenceAgentChamp({ s, maj, erreur }: PropsFormulaire & { erreur?: string | undefined }) {
  const cles = Object.keys(MOTIFS_ABSENCE_AGENT) as MotifAbsenceAgent[];
  const choisi = s.motifAbsenceAgent ? MOTIFS_ABSENCE_AGENT[s.motifAbsenceAgent] : undefined;
  const choisir = (libelle: string | undefined) => {
    const cle = cles.find((k) => MOTIFS_ABSENCE_AGENT[k] === libelle);
    maj(cle ? { motifAbsenceAgent: cle, ...(cle === 'autre' ? {} : { precisionAbsenceAgent: undefined }) } : SANS_MOTIF_AGENT);
  };
  return (
    <div className="motif-absence">
      <Groupe titre="Motif de votre absence" mention="facultatif">
        <p className="field-hint">Il reste dans l’application : il n’apparaît ni dans le Journalier, ni dans le Word, ni dans le PIA.</p>
        <Chips options={cles.map((k) => MOTIFS_ABSENCE_AGENT[k])} valeurs={choisi ? [choisi] : []} unique onChange={(v) => choisir(v[0])} />
      </Groupe>
      {s.motifAbsenceAgent === 'autre' ? (
        <Field label="Précisez le motif" obligatoire {...(erreur ? { erreur } : {})}>
          {(id, champ) => <Input id={id} {...champ} value={s.precisionAbsenceAgent ?? ''} onChange={(e) => maj({ precisionAbsenceAgent: e.target.value })} />}
        </Field>
      ) : null}
    </div>
  );
}

/** Choix du climat de classe, dans l'ordre d'affichage. */
const CLIMATS: readonly string[] = Object.values(CLIMAT_LIBELLES);

export function FormulaireCreneau({ s, maj, eleves, ecoles = [], erreurs = {} }: PropsCreneau) {
  const eleve = eleves.find((e) => e.id === s.eleveId);
  // Les périodes proposées sont celles de l'école de l'élève (neuf au plus) ; on garde toujours celles déjà choisies.
  const nbPeriodes = ecoles.length
    ? Math.max(nbPeriodesUtilisees(ecoleDeEleve(eleve, ecoles).periodes), PERIODES_DEFAUT.indexOf(s.periodeDebut as never) + 1, PERIODES_DEFAUT.indexOf(s.periodeFin as never) + 1)
    : PERIODES_DEFAUT.length;
  const periodesProposees = PERIODES_DEFAUT.slice(0, nbPeriodes);
  // Les langues du dossier sont proposées comme matières (Anglais, Néerlandais…), après les matières suivies.
  const matieres = eleve ? [...eleve.matieres, ...languesDe(eleve).filter((l) => !eleve.matieres.includes(l))] : [];
  const absent = s.presence !== 'present';
  const coteach = s.presence === 'absent_eleve_coteach';
  const classeSeule = absent && !coteach;
  /** Un seul climat à la fois ; retoucher le choix actif l'efface (et sa précision avec lui). */
  const choisirClimat = (libelle: string | undefined) => {
    const cle = (Object.keys(CLIMAT_LIBELLES) as ClimatClasse[]).find((k) => CLIMAT_LIBELLES[k] === libelle);
    maj(cle ? { climat: cle } : { climat: undefined, precisionClimat: '' });
  };
  const situation = situationDe(s);
  const precisions = PRECISIONS[situation];
  const precision = precisions.find((p) => p.presence === s.presence && p.profAbsent === (s.profAbsent === true)) ?? precisions[0]!;

  return (
    <>
      <div className="presence-deux-temps">
        <ChoixRadio nom="situation" legende="Que s’est-il passé ?" choix={SITUATIONS} actif={situation}
          teinte={(c) => c.cle} onChoisir={(c) => { if (c.cle !== situation) maj(changementDePresence(PRECISIONS[c.cle][0]!)); }} />
        {precisions.length > 1 ? (
          <ChoixRadio nom="presence" legende="Précisez" choix={precisions} actif={precision.cle}
            teinte={(p) => p.presence} onChoisir={(p) => maj(changementDePresence(p))} />
        ) : null}
        <p className="field-hint presence-aide">{precision.aide}</p>
      </div>
      {s.presence === 'absent_agent' ? <MotifAbsenceAgentChamp s={s} maj={maj} erreur={erreurs.motifAgent} /> : null}
      {s.presence === 'cours_suspendu' ? <MotifSuspensionChamp s={s} maj={maj} erreur={erreurs.motifSuspension} /> : null}

      <hr className="separateur" />
      <div className="champs champs-3">
        <Field label="Élève accompagné" {...(erreurs.eleve ? { erreur: erreurs.eleve } : {})}>
          {(id, champ) => (
            <Select id={id} {...champ} value={s.eleveId} onChange={(e) => {
              const el = eleves.find((x) => x.id === e.target.value);
              maj({ eleveId: e.target.value, matiere: '', coursRemplace: '', ...defautsSeance(el) });
            }}>
              <option value="">Choisir un élève</option>
              {elevesProposes(eleves, s.eleveId).map((e) => <option key={e.id} value={e.id}>{nomAffiche(e)}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Date" {...(erreurs.date ? { erreur: erreurs.date } : {})}>
          {(id, champ) => <Input id={id} {...champ} type="date" value={s.date} onChange={(e) => maj({ date: e.target.value })} />}
        </Field>
        <Field label="Période">
          {(id) => (
            <div className="periodes">
              <Select id={id} value={s.periodeDebut} aria-label="Première période" onChange={(e) => maj({ periodeDebut: e.target.value, periodeFin: e.target.value })}>
                {periodesProposees.map((p) => <option key={p}>{p}</option>)}
              </Select>
              <span aria-hidden="true">→</span>
              <Select value={s.periodeFin} aria-label="Dernière période" onChange={(e) => maj({ periodeFin: e.target.value })}>
                {periodesProposees.map((p) => <option key={p}>{p}</option>)}
              </Select>
            </div>
          )}
        </Field>
      </div>

      <div className="champs champs-3">
        <Field label="Matière" aide={matieres.length ? 'Les matières du dossier de l’élève sont proposées en priorité.' : undefined} {...(erreurs.matiere ? { erreur: erreurs.matiere } : {})}>
          {(id, champ) => (
            <ChampSuggestions id={id} {...champ} value={s.matiere} placeholder="Choisir ou écrire" suggestions={matieres} pastille onChange={(matiere) => maj({ matiere })} />
          )}
        </Field>
        <Field label="Cours remplacé" optionnel aide="Si ce cours en remplace un autre, notez celui qui était prévu : le Journalier l’indique.">
          {(id) => <Input id={id} value={s.coursRemplace ?? ''} placeholder="Ex. : Mathématiques" onChange={(e) => maj({ coursRemplace: e.target.value })} />}
        </Field>
        <Field label="Enseignant du cours" optionnel aide="Laissez vide : le nom du dossier de l’élève sera gardé. Écrivez un nom pour un remplacement.">
          {(id) => <Input id={id} value={s.enseignant ?? ''} placeholder={enseignantDuDossier(eleve, s.matiere) || 'Nom de l’enseignant'} onChange={(e) => maj({ enseignant: e.target.value })} />}
        </Field>
        <Field label="Classe ou niveau" optionnel>
          {(id) => <Input id={id} value={s.niveauScolaire} placeholder="3CB, 4TQ, S2…" onChange={(e) => maj({ niveauScolaire: e.target.value })} />}
        </Field>
        <Field label="Niveau d’étude" optionnel>
          {(id) => (
            <Select id={id} value={s.forme} onChange={(e) => maj({ forme: e.target.value })}>
              <option value="">Non précisée</option>
              {Object.entries(FILIERES_LIBELLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          )}
        </Field>
      </div>

      {!classeSeule ? (
        <>
          <hr className="separateur" />
          {coteach ? (
            <Field label="Contenu vu en classe" aide="L’élève est absent : notez ce qui a été travaillé en classe.">
              {(id) => <Textarea id={id} value={s.contenuClasse} onChange={(e) => maj({ contenuClasse: e.target.value })} />}
            </Field>
          ) : (
            <Field label="Objectif de la leçon">
              {(id) => <Input id={id} value={s.objectifLecon} placeholder="Ce que l’élève est censé apprendre" onChange={(e) => maj({ objectifLecon: e.target.value })} />}
            </Field>
          )}
          <Field label="Mon objectif">
            {(id) => <Input id={id} value={s.monObjectif} placeholder="Ce que vous visez durant cette séance" onChange={(e) => maj({ monObjectif: e.target.value })} />}
          </Field>
          <Groupe titre="Mon intervention" compte={compteDe(s.interventions.length, 'choisi')} actions={<BoutonLexique titre="Lexique des types d’accompagnement" entrees={LEXIQUE_ACCOMPAGNEMENTS} />}>
            <Chips options={interventionsAffichees(s.interventions)} valeurs={s.interventions} onChange={(interventions) => maj({ interventions })} />
          </Groupe>
          {!coteach ? (
            <Groupe titre="Climat de classe" mention="facultatif">
              <p className="field-hint">L’ambiance générale pendant la séance : elle aide à comprendre ce qui a été observé.</p>
              <Chips unique options={CLIMATS} valeurs={s.climat ? [CLIMAT_LIBELLES[s.climat]] : []} onChange={(v) => choisirClimat(v[0])} />
              {s.climat ? (
                <Input aria-label="Précision sur le climat de classe" value={s.precisionClimat ?? ''} placeholder="Précision (facultatif)" onChange={(e) => maj({ precisionClimat: e.target.value })} />
              ) : null}
            </Groupe>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/* ───────── 2. Fonctionnement observé ───────── */
/** Groupes de la rubrique, dans l'ordre d'affichage : la barre d'étapes (collée en haut) en fait des raccourcis. */
export const GROUPES_FONCTIONNEMENT: readonly string[] = [...OBSERVATIONS_SUGGEREES.map((g) => g.rubrique), 'Points de vigilance'];

export function FormulaireFonctionnement({ s, maj }: PropsFormulaire) {
  const [libre, setLibre] = useState('');
  const [libreVigilance, setLibreVigilance] = useState('');
  const trouve = (texte: string) => s.observations.find((o) => o.texte === texte);
  const retire = (texte: string) => maj({ observations: s.observations.filter((o) => o.texte !== texte) });
  const fixe = (texte: string, n: number, vigilance: boolean) =>
    maj({ observations: trouve(texte)
      ? s.observations.map((o): Observation => (o.texte === texte ? { ...o, niveau: niveau(n) } : o))
      : [...s.observations, { texte, niveau: niveau(n), ...(vigilance ? { vigilance: true } : {}) }] });
  const connus = new Set([...OBSERVATIONS_SUGGEREES.flatMap((g) => g.items), ...VIGILANCES_SUGGEREES]);
  const perso = s.observations.filter((o) => !connus.has(o.texte) && !estVigilance(o));
  const persoVigilance = s.observations.filter((o) => !connus.has(o.texte) && estVigilance(o));
  const ajouterLibre = (texte: string, vigilance: boolean, vider: () => void) => {
    const t = texte.trim();
    if (!t || trouve(t)) return;
    maj({ observations: [...s.observations, { texte: t, niveau: null, ...(vigilance ? { vigilance: true } : {}) }] });
    vider();
  };

  const carte = (texte: string, personnalise = false, vigilance = false) => (
    <Point key={texte} nom={texte} libelles={vigilance ? NIVEAUX_VIGILANCE : NIVEAUX_LIBELLES} valeurMin={vigilance ? 0 : NIVEAU_MIN} teintes={vigilance ? TEINTES_VIGILANCE : TEINTES_NIVEAU}
      valeur={trouve(texte)?.niveau} onChoisir={(n) => fixe(texte, n, vigilance)} onRetirer={retire.bind(null, texte)}
      libelleRetirer={personnalise ? 'Retirer' : 'Pas observé'} />
  );

  return (
    <>
      <div className="rubrique-entete">
        <p className="etape-aide">Pour chaque point observé, choisissez le niveau. Laissez de côté ce qui n’a pas été observé.</p>
        <BoutonLexique titre="Lexique des niveaux" entrees={LEXIQUE_NIVEAUX} />
      </div>
      {OBSERVATIONS_SUGGEREES.map((g, rang) => {
        const dernier = rang === OBSERVATIONS_SUGGEREES.length - 1;
        const observes = g.items.filter((i) => trouve(i)).length + (dernier ? perso.length : 0);
        return (
          <Groupe key={g.rubrique} titre={g.rubrique} compte={compteDe(observes, 'observé')}>
            <ul className="points">
              {g.items.map((i) => carte(i))}
              {dernier ? perso.map((o) => carte(o.texte, true)) : null}
            </ul>
            {dernier ? (
              <form className="ajout" onSubmit={(e) => { e.preventDefault(); ajouterLibre(libre, false, () => setLibre('')); }}>
                <Input value={libre} placeholder="Une autre observation qui n’est pas dans la liste" aria-label="Autre observation" onChange={(e) => setLibre(e.target.value)} />
                <Button type="submit">Ajouter</Button>
              </form>
            ) : null}
          </Groupe>
        );
      })}
      <Groupe titre="Points de vigilance" compte={compteDe(s.observations.filter((o) => estVigilance(o)).length, 'noté')}>
        <p className="etape-aide">Une difficulté observée : indiquez à quelle fréquence, et non si c’est acquis.</p>
        <ul className="points">
          {VIGILANCES_SUGGEREES.map((v) => carte(v, false, true))}
          {persoVigilance.map((o) => carte(o.texte, true, true))}
        </ul>
        <form className="ajout" onSubmit={(e) => { e.preventDefault(); ajouterLibre(libreVigilance, true, () => setLibreVigilance('')); }}>
          <Input value={libreVigilance} placeholder="Une autre difficulté observée" aria-label="Autre point de vigilance" onChange={(e) => setLibreVigilance(e.target.value)} />
          <Button type="submit">Ajouter</Button>
        </form>
      </Groupe>
      <Field label="Remarque" optionnel aide="Astuce : le micro du clavier de la tablette dicte directement dans ce champ.">
        {(id) => <Textarea id={id} value={s.remarque} placeholder="Ce qui a été observé, en quelques mots" onChange={(e) => maj({ remarque: e.target.value })} />}
      </Field>
    </>
  );
}

/* ───────── 3. Compétence travaillée ───────── */
/** Pistes tirées du référentiel officiel à partir de l'objectif, de la matière et du niveau. */
function usePistes(s: Seance, eleve: Eleve | undefined, nombre: number): { pistes: Piste[]; langueAmbigue: boolean } {
  const [pistes, setPistes] = useState<Piste[]>([]);
  const objectif = `${s.objectifLecon} ${s.monObjectif}`.trim();
  const clefLangues = eleve ? languesDe(eleve).join('|') : '';
  const { cible, ambigu } = cibleDeSeance(s.matiere, clefLangues ? clefLangues.split('|') : []);
  const jeu = cible?.jeu;
  const langue = cible?.langue;
  useEffect(() => {
    if (!jeu || !objectif) { setPistes([]); return; }
    let actif = true;
    const t = setTimeout(() => {
      void indexDe(jeu).then((index) => {
        if (actif) setPistes(index.suggerer({ objectif, annee: anneeDeNiveau(s.niveauScolaire), forme: formeDeFiliere(s.forme), langue, rentree: rentreeDeDate(s.date) }, nombre));
      }).catch(() => { if (actif) setPistes([]); });
    }, 300);
    return () => { actif = false; clearTimeout(t); };
  }, [jeu, langue, s.niveauScolaire, s.forme, s.date, objectif, nombre]);
  return { pistes: jeu && objectif ? pistes : [], langueAmbigue: ambigu };
}

export function FormulaireCompetence({ s, maj, eleve }: PropsFormulaire & { eleve?: Eleve | undefined }) {
  const [texte, setTexte] = useState('');
  const [plus, setPlus] = useState(false);
  const { pistes: brutes, langueAmbigue } = usePistes(s, eleve, plus ? 8 : 4);
  const pistes = brutes.filter((p) => !s.competences.some((c) => c.texte === p.entree.a));
  /** Séquence ou module du programme dont viennent les premières pistes (le reste, s'il y en a, n'est pas de ce module). */
  const sequence = brutes[0]?.sequence;
  /** Pistes qui ne sont pas du module nommé au-dessus : proposées après lui, sans titre. */
  const autresPistes = sequence ? pistes.filter((p) => !p.sequence) : [];
  const listeDePistes = (liste: Piste[]) => (
    <ListeColonnes elements={liste.map((p) => {
      const nom = p.ecartAnnee ? `${p.entree.a} (programme de ${p.ecartAnnee})` : p.entree.a;
      return {
        cle: `${p.entree.n ?? ''}${p.entree.a}`,
        longueur: nom.length,
        noeud: <Point nom={nom} libelles={NIVEAUX_LIBELLES} valeurMin={NIVEAU_MIN} teintes={TEINTES_NIVEAU} valeur={null} niveauFacultatif
          onGarder={() => prendre(p)} onChoisir={(n) => prendre(p, n)} />
      };
    })} />
  );
  /** `n` absent : la piste est gardée sans niveau (le niveau reste facultatif pour une compétence). */
  const prendre = (p: Piste, n?: number) =>
    maj({ competences: [...s.competences, { texte: p.entree.a, niveau: n === undefined ? null : niveau(n) }] });
  const ajouter = () => {
    const t = texte.trim();
    if (!t || s.competences.some((c) => c.texte === t)) return;
    maj({ competences: [...s.competences, { texte: t, niveau: null }] });
    setTexte('');
  };
  return (
    <>
      {langueAmbigue && !pistes.length ? (
        <p className="field-hint">Cet élève suit plusieurs langues : choisissez la langue précise (Anglais, Néerlandais…) comme matière à l’étape 1 pour voir des pistes.</p>
      ) : null}
      {pistes.length ? (
        <Groupe titre="Pistes d’après l’objectif de la leçon">
          {sequence ? (
            <p className="sequence-programme">
              <span className="sequence-titre">{sequence.titre}</span>
              {sequence.competence ? <span className="sequence-competence"> : {sequence.competence}</span> : null}
            </p>
          ) : null}
          <p className="etape-aide">Touchez « Garder » pour retenir une piste (le niveau est facultatif), ou saisissez la vôtre.</p>
          {listeDePistes(sequence ? pistes.filter((p) => p.sequence) : pistes)}
          {sequence && autresPistes.length ? (
            <>
              <p className="etape-aide">Autres pistes proches de l’objectif</p>
              {listeDePistes(autresPistes)}
            </>
          ) : null}
          {!plus ? <Button type="button" variante="secondaire" onClick={() => setPlus(true)}>Voir d’autres pistes</Button> : null}
        </Groupe>
      ) : null}
      <form className="ajout" onSubmit={(e) => { e.preventDefault(); ajouter(); }}>
        <Field label="Compétence travaillée" className="ajout-champ">
          {(id) => <Input id={id} value={texte} placeholder="Ex. : résoudre un problème à une opération" onChange={(e) => setTexte(e.target.value)} />}
        </Field>
        <Button type="submit">Garder</Button>
      </form>
      {s.competences.length ? (
        <ul className="points">
          {s.competences.map((c) => (
            <Point key={c.texte} nom={c.texte} libelles={NIVEAUX_LIBELLES} valeurMin={NIVEAU_MIN} teintes={TEINTES_NIVEAU} valeur={c.niveau} niveauFacultatif
              onChoisir={(n) => maj({ competences: s.competences.map((x) => (x.texte === c.texte ? { ...x, niveau: niveau(n) } : x)) })}
              onRetirer={() => maj({ competences: s.competences.filter((x) => x.texte !== c.texte) })} />
          ))}
        </ul>
      ) : null}
      <Field label="Précision" optionnel>
        {(id) => <Textarea id={id} value={s.precisionCompetence} onChange={(e) => maj({ precisionCompetence: e.target.value })} />}
      </Field>
    </>
  );
}

/* ───────── 4. Ce qui a aidé ───────── */
export function FormulaireAides({ s, maj }: PropsFormulaire) {
  const trouve = (nom: string) => s.aides.find((a) => a.nom === nom);
  const retire = (nom: string) => maj({ aides: s.aides.filter((a) => a.nom !== nom) });
  const fixe = (nom: string, n: number) =>
    maj({ aides: trouve(nom) ? s.aides.map((a): Aide => (a.nom === nom ? { ...a, effet: effet(n) } : a)) : [...s.aides, { nom, effet: effet(n) }] });
  const connues = new Set<string>(AIDES_SUGGEREES);
  const autres = s.aides.filter((a) => !connues.has(a.nom));

  return (
    <>
      <Groupe titre="Ces aides sont…">
        <div className="chips" role="radiogroup" aria-label="Statut des aides">
          {(Object.keys(SITUATION_AIDE_LIBELLES) as SituationAide[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={s.situationAide === k} className="chip"
              onClick={() => maj({ situationAide: k })}>{SITUATION_AIDE_LIBELLES[k]}</button>
          ))}
        </div>
      </Groupe>
      <Groupe titre="Aides utilisées" compte={compteDe(s.aides.length, 'utilisée')} actions={<BoutonLexique titre="Lexique des aides" entrees={LEXIQUE_AIDES} />}>
        <p className="etape-aide">Pour chaque aide utilisée, choisissez son effet. Laissez de côté ce qui n’a pas servi.</p>
        <ul className="points points-trois">
          {[...AIDES_SUGGEREES, ...autres.map((a) => a.nom)].map((nom) => (
            <Point key={nom} nom={nom} libelles={EFFETS_LIBELLES} teintes={TEINTES_EFFET} valeur={trouve(nom)?.effet}
              onChoisir={(n) => fixe(nom, n)} onRetirer={() => retire(nom)} libelleRetirer="Pas utilisée" />
          ))}
        </ul>
      </Groupe>
      <Field label="Précision" optionnel>
        {(id) => <Textarea id={id} value={s.precisionAide} placeholder="Ce qui a été fait et ce qui a été observé ensuite" onChange={(e) => maj({ precisionAide: e.target.value })} />}
      </Field>
    </>
  );
}

/* ───────── 5. Suite ───────── */
export function FormulaireSuite({ s, maj }: PropsFormulaire) {
  const suite = s.suite;
  const set = (patch: Partial<Seance['suite']>) => maj({ suite: { ...suite, ...patch } });
  return (
    <>
      <Groupe titre="Suite de l’accompagnement" compte={compteDe(suite.actions.length, 'choisie')}>
        <Chips options={ACTIONS_SUITE_SUGGEREES} valeurs={suite.actions} onChange={(actions) => set({ actions })} />
      </Groupe>
      <Field label="Format de la prochaine séance" optionnel>
        {(id) => (
          <Select id={id} value={suite.modalite} onChange={(e) => set({ modalite: e.target.value })}>
            <option value="">Sans changement</option>
            {modalitesAffichees(suite.modalite).map((m) => <option key={m}>{m}</option>)}
          </Select>
        )}
      </Field>
      <Field label="Objectif pour la prochaine séance" optionnel>
        {(id) => <Input id={id} value={suite.objectif} onChange={(e) => set({ objectif: e.target.value })} />}
      </Field>
      <Groupe titre="Collaboration et concertation" mention="si nécessaire" compte={compteDe(suite.collaborations.length, 'choisie')}>
        <Chips options={COLLABORATIONS_SUGGEREES} valeurs={suite.collaborations} onChange={(collaborations) => set({ collaborations })} />
      </Groupe>
      <Field label="Précision" optionnel>
        {(id) => <Textarea id={id} value={suite.precision} onChange={(e) => set({ precision: e.target.value })} />}
      </Field>
    </>
  );
}
