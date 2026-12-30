import { lignesSuite, memosDuCreneau } from '../../domain/accueil/index.ts';
import type { Creneau, Memo } from '../../domain/accueil/index.ts';
import { PERIODES_AGENDA, libelleCours } from '../../domain/agenda/index.ts';
import type { Occurrence } from '../../domain/agenda/index.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import { Badge } from '../../ui/Badge.tsx';
import { Button } from '../../ui/Button.tsx';
import { IconeChevron } from '../../ui/icons.tsx';

type LigneSuite = ReturnType<typeof lignesSuite>[number];

/** Ce qu'une ligne de « Ma journée » affiche. */
interface Resume {
  /** Rendez-vous avec un élève du dossier : on peut encoder ou ouvrir sa séance. */
  avecEleve: boolean;
  etat: 'realise' | 'attendu' | 'prevu';
  sousLigne: string;
  /** Rappel de la dernière séance. */
  rappel: LigneSuite[];
  memos: Memo[];
}

function resumer({ occ: o, suite, ecole }: Creneau, memos: readonly Memo[], passe: boolean): Resume {
  const { activite: a } = o;
  const avecEleve = a.type === 'eleve' && Boolean(a.eleveId);
  const realise = o.statut === 'realise';
  const rappel = suite ? lignesSuite(suite) : [];
  const derniere = suite && !rappel.length ? `dernière séance le ${dateFR(suite.date)}` : '';
  const details = [libelleCours(a), a.lieu, derniere].filter(Boolean).join(' · ');
  return {
    avecEleve,
    etat: realise ? 'realise' : avecEleve && passe ? 'attendu' : 'prevu',
    sousLigne: details || (a.type === 'eleve' ? '' : 'Hors accompagnement d’élève'),
    rappel,
    memos: memosDuCreneau(memos, a.eleveId, ecole.id)
  };
}

function Tete({ creneau: c, resume, aDetail, montrerEcole }: { creneau: Creneau; resume: Resume; aDetail: boolean; montrerEcole: boolean }) {
  const { etat, sousLigne, memos } = resume;
  return (
    <>
      <span className="creneau-heure">
        <span className="num">{c.heures || PERIODES_AGENDA[c.occ.debut]?.label}</span>
        {montrerEcole ? <small>{c.ecole.nom}</small> : null}
      </span>
      <span className="creneau-corps">
        <span className="creneau-titre">{c.nom}</span>
        {sousLigne ? <span className="creneau-detail">{sousLigne}</span> : null}
      </span>
      <span className="creneau-signes">
        {etat === 'realise' ? <Badge ton="ok">Séance encodée</Badge> : null}
        {etat === 'attendu' ? <Badge ton="attention">À encoder</Badge> : null}
        {memos.length ? <Badge ton="attention">{memos.length} mémo{memos.length > 1 ? 's' : ''}</Badge> : null}
        {aDetail ? <IconeChevron className="creneau-chevron" /> : null}
      </span>
    </>
  );
}

function Detail({ id, creneau, resume, onBasculerMemo }: { id: string; creneau: Creneau; resume: Resume; onBasculerMemo: (id: string) => void }) {
  const { suite } = creneau;
  const { rappel, memos } = resume;
  return (
    <div className="creneau-ouvert" id={id}>
      {suite && rappel.length ? (
        <div className="creneau-suite">
          <p className="creneau-suite-titre">{`Dernière séance : ${dateFR(suite.date)}${suite.matiere ? ` · ${suite.matiere}` : ''}`}</p>
          {rappel.map((l) => <p key={l.etiquette}><span className="creneau-suite-etiquette">{l.etiquette}</span> {l.texte}</p>)}
        </div>
      ) : null}
      {memos.length ? (
        <ul className="creneau-memos" aria-label="Mémos pour ce rendez-vous">
          {memos.map((m) => (
            <li key={m.id}>
              <label><input type="checkbox" checked={m.fait} onChange={() => onBasculerMemo(m.id)} /> <span>{m.texte}</span></label>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface Props {
  creneau: Creneau;
  memos: readonly Memo[];
  /** Le rendez-vous est terminé : sa séance est attendue. */
  passe: boolean;
  /** Plusieurs écoles : on nomme celle du rendez-vous. */
  montrerEcole: boolean;
  deplie: boolean;
  onDeplier: (deplie: boolean) => void;
  onEncoder: (o: Occurrence) => void;
  onOuvrir: (o: Occurrence) => void;
  onBasculerMemo: (id: string) => void;
}

/** Une ligne de « Ma journée » ; se déplie quand il y a un rappel ou un mémo à lire. */
export function CreneauJournee({ creneau, memos, passe, montrerEcole, deplie, onDeplier, onEncoder, onOuvrir, onBasculerMemo }: Props) {
  const o = creneau.occ;
  const resume = resumer(creneau, memos, passe);
  const aDetail = resume.rappel.length > 0 || resume.memos.length > 0;
  const ouvert = aDetail && deplie;
  const idDetail = `detail-${o.cle}`;
  const tete = <Tete creneau={creneau} resume={resume} aDetail={aDetail} montrerEcole={montrerEcole} />;
  const encoder = <Button variante={resume.etat === 'attendu' ? 'primaire' : 'secondaire'} onClick={() => onEncoder(o)}>Encoder</Button>;
  return (
    <li className="creneau" data-statut={resume.etat} data-ouvert={ouvert}>
      {aDetail ? (
        <button type="button" className="creneau-tete" aria-expanded={ouvert} aria-controls={ouvert ? idDetail : undefined} onClick={() => onDeplier(!ouvert)}>{tete}</button>
      ) : <div className="creneau-tete">{tete}</div>}
      <div className="creneau-action">
        {resume.avecEleve && resume.etat === 'realise' ? <Button onClick={() => onOuvrir(o)}>Ouvrir</Button> : null}
        {resume.avecEleve && resume.etat !== 'realise' ? encoder : null}
      </div>
      {ouvert ? <Detail id={idDetail} creneau={creneau} resume={resume} onBasculerMemo={onBasculerMemo} /> : null}
    </li>
  );
}
