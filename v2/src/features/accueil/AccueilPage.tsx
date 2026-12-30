import { useMemo } from 'react';
import { aEncoder } from '../../domain/accueil/index.ts';
import { jourComplet, libelleCours } from '../../domain/agenda/index.ts';
import type { Occurrence } from '../../domain/agenda/index.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import { estDemo } from '../../domain/synchro/cles.ts';
import type { Eleve } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import type { Synchro } from '../../synchro/service.ts';
import { Badge } from '../../ui/Badge.tsx';
import { Button } from '../../ui/Button.tsx';
import type { Aller } from '../../app/useRoute.ts';
import { preparationDuCours, seanceDeOccurrence } from '../agenda/seanceDuCours.ts';
import { aujourdhuiISO } from '../seance/brouillon.ts';
import { BandeauEssai, useChargerEssai } from './DonneesEssai.tsx';
import { EtatSynchro } from './EtatSynchro.tsx';
import { MaJournee } from './MaJournee.tsx';
import { MesMemos } from './MesMemos.tsx';
import { majuscule, nomEleve } from './noms.ts';
import { useMemos } from './useMemos.ts';

/** Premier démarrage : ajouter un élève, ou essayer sans données réelles. */
function AucunEleve({ onNouveau, onEssai }: { onNouveau: () => void; onEssai: () => void }) {
  return (
    <section className="vide">
      <h2>Aucun élève pour l’instant</h2>
      <p>Commencez par ajouter un élève : ses séances, son agenda et son PIA se rangent ensuite autour de son dossier.</p>
      <Button variante="primaire" onClick={onNouveau}>Ajouter mon premier élève</Button>
      <p className="synchro-discret">Pour tout essayer sans données réelles (deux élèves d’essai, des séances, un agenda et un PIA ; rien ne quitte votre appareil) :</p>
      <Button variante="secondaire" onClick={onEssai}>Charger les données d’essai</Button>
    </section>
  );
}

/** Séances passées pas encore encodées, repliées sous leur nombre. */
function SeancesEnRetard({ retard, eleves, onEncoder }: { retard: readonly Occurrence[]; eleves: readonly Eleve[]; onEncoder: (o: Occurrence) => void }) {
  if (!retard.length) return null;
  return (
    <details className="rattrapage">
      <summary>
        <Badge ton="attention">{retard.length}</Badge>
        <span>{retard.length > 1 ? 'séances passées pas encore encodées' : 'séance passée pas encore encodée'}</span>
      </summary>
      <ul className="rattrapage-liste">
        {retard.map((o) => (
          <li key={o.cle}>
            <span className="num">{dateFR(o.date)}</span>
            <span>{nomEleve(eleves, o.activite.eleveId ?? '')}{o.activite.matiere ? ` — ${libelleCours(o.activite)}` : ''}</span>
            <Button onClick={() => onEncoder(o)}>Encoder</Button>
          </li>
        ))}
      </ul>
    </details>
  );
}

interface PropsAccueil { magasin: Magasin; synchro: Synchro; onAller: Aller }

/** Accueil : séances en retard, journée, mémos et état de la synchronisation. */
export function Accueil({ magasin, synchro, onAller }: PropsAccueil) {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const seances = useMagasin(magasin, (e) => e.seances);
  const activites = useMagasin(magasin, (e) => e.activites);
  const ecoles = useMagasin(magasin, (e) => e.ecoles);
  const trajet = useMagasin(magasin, (e) => e.trajet);
  const memos = useMagasin(magasin, (e) => e.memos);
  const aujourdhui = aujourdhuiISO();
  const gestionMemos = useMemos(magasin);
  const chargerEssai = useChargerEssai(magasin, aujourdhui);
  const retard = useMemo(() => aEncoder(aujourdhui, activites, seances), [aujourdhui, activites, seances]);
  const essaiPresent = eleves.some((e) => estDemo(e.id)) || activites.some((a) => estDemo(a.id));

  const encoder = (o: Occurrence) => {
    magasin.preparerSeance(preparationDuCours(o, eleves));
    onAller('seance');
  };
  const ouvrir = (o: Occurrence) => {
    const seance = seanceDeOccurrence(o, seances);
    if (!seance) return;
    magasin.preparerSeance(seance);
    onAller('seance');
  };
  const versSynchro = () => onAller('synchro');

  return (
    <div className="page">
      <header className="page-entete">
        <h1>Bonjour</h1>
        <p className="page-sous-titre">{majuscule(jourComplet(aujourdhui))}</p>
      </header>

      {!eleves.length ? <AucunEleve onNouveau={() => onAller('eleves', { nouveau: '1' })} onEssai={() => { void chargerEssai(); }} /> : (
        <>
          <SeancesEnRetard retard={retard} eleves={eleves} onEncoder={encoder} />
          <div className="accueil-grille">
            <MaJournee aujourdhui={aujourdhui} activites={activites} seances={seances} eleves={eleves} ecoles={ecoles} trajet={trajet} memos={memos}
              onAgenda={() => onAller('agenda')} onEncoder={encoder} onOuvrir={ouvrir} onBasculerMemo={gestionMemos.basculer} />
            <MesMemos memos={memos} eleves={eleves} ecoles={ecoles} gestion={gestionMemos} />
          </div>
          <EtatSynchro synchro={synchro} onConfigurer={versSynchro} />
        </>
      )}

      {essaiPresent ? <BandeauEssai magasin={magasin} onSynchro={versSynchro} /> : null}
      {!essaiPresent && eleves.length ? (
        <p className="page-sous-titre"><Button variante="discret" onClick={() => { void chargerEssai(); }}>Ajouter des données d’essai</Button></p>
      ) : null}
    </div>
  );
}
