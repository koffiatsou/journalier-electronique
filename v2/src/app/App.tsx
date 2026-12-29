import { useEffect, useState } from 'react';
import type { Magasin } from '../state/store.ts';
import { useMagasin } from '../state/store.ts';
import { Button } from '../ui/Button.tsx';
import { phraseEchec } from '../domain/echec.ts';
import { FiletErreur } from '../ui/FiletErreur.tsx';
import { FournisseurToast } from '../ui/Toast.tsx';
import { AgendaPage } from '../features/agenda/AgendaPage.tsx';
import { ElevesPage } from '../features/eleves/ElevesPage.tsx';
import { JournalierPage } from '../features/journalier/JournalierPage.tsx';
import { PiaPage } from '../features/pia/PiaPage.tsx';
import { SynchroPage } from '../features/synchro/SynchroPage.tsx';
import type { Synchro } from '../synchro/service.ts';
import { SeancePage } from '../features/seance/SeancePage.tsx';
import { Accueil } from '../features/accueil/AccueilPage.tsx';
import { EcranPlante } from './Plantage.tsx';
import { texteVerrouRetenu } from './saisiesPerdues.ts';
import { Shell } from './Shell.tsx';
import { useRoute } from './useRoute.ts';

/** Avertissement affiché une minute avant le verrouillage automatique. */
export const TEXTE_PREAVIS_VERROU = 'Sans activité, le Journalier se verrouillera dans une minute pour protéger les données. Touchez l’écran pour continuer.';

interface Props {
  magasin: Magasin;
  synchro: Synchro;
  adresseRetour: string;
  /** Mode essai (données fictives) : un bandeau le rappelle en permanence. */
  essai: boolean;
  /** Phrases à montrer une fois à l'ouverture (anciennes données chiffrées, enregistrement impossible…). */
  notices: readonly string[];
  /** Le verrouillage automatique est proche : un avertissement invite à toucher l'écran pour continuer. */
  preavisVerrou: boolean;
  onVerrouiller: () => void;
  /** Saisies que l'appareil refuse d'enregistrer et qui ont arrêté le verrouillage demandé ; vide = rien à signaler. */
  verrouRetenu: readonly string[];
  /** L'agent choisit : verrouiller en perdant ces saisies, ou continuer. */
  onVerrouillerQuandMeme: () => void;
  onRester: () => void;
}

export function App({ magasin, synchro, adresseRetour, essai, notices, preavisVerrou, onVerrouiller, verrouRetenu, onVerrouillerQuandMeme, onRester }: Props) {
  const [page, aller, parametres] = useRoute();
  const pret = useMagasin(magasin, (e) => e.pret);
  const erreur = useMagasin(magasin, (e) => e.erreur);
  const illisibles = useMagasin(magasin, (e) => e.illisibles);
  const statutPia = useMagasin(magasin, (e) => e.statutPia);
  const [lues, setLues] = useState(0);
  const [ecarte, setEcarte] = useState(false);
  const [echecEcarter, setEchecEcarter] = useState<string | null>(null);
  useEffect(() => { void magasin.charger().then(() => synchro.demarrer()); }, [magasin, synchro]);

  const ecarter = async () => {
    setEcarte(true);
    setEchecEcarter(null);
    try {
      await synchro.ecarterIllisibles();
    } catch (e) {
      setEchecEcarter(phraseEchec('Rien n’a pu être écarté', e));
    } finally {
      setEcarte(false);
    }
  };

  return (
    <FournisseurToast>
      <Shell page={page} onAller={aller} essai={essai} onVerrouiller={onVerrouiller}>
        {preavisVerrou ? (
          <p className="synchro-message synchro-message-info bandeau" role="status">
            <span>{TEXTE_PREAVIS_VERROU}</span>
          </p>
        ) : null}
        {verrouRetenu.length ? (
          <div className="synchro-message synchro-message-erreur bandeau" role="alert">
            <p>{texteVerrouRetenu(verrouRetenu)}</p>
            <div className="fiche-actions">
              <Button variante="primaire" onClick={onVerrouiller}>Réessayer</Button>
              <Button onClick={onRester}>Continuer sans verrouiller</Button>
              <Button variante="discret" onClick={onVerrouillerQuandMeme}>Verrouiller et perdre ces modifications</Button>
            </div>
          </div>
        ) : statutPia.etat === 'erreur' && page !== 'pia' ? (
          <p className="synchro-message synchro-message-erreur bandeau" role="alert">
            <span>Les dernières modifications du PIA ne sont pas enregistrées sur cet appareil : {statutPia.message}. Gardez le Journalier ouvert.</span>{' '}
            <Button onClick={() => { void magasin.viderEnregistrements(); }}>Réessayer</Button>
          </p>
        ) : null}
        {notices.slice(lues).map((n) => (
          <p key={n} className="synchro-message synchro-message-info bandeau" role="status">
            <span>{n}</span> <Button variante="discret" onClick={() => setLues(notices.length)}>Compris</Button>
          </p>
        ))}
        {pret && illisibles > 0 ? (
          <p className="synchro-message synchro-message-erreur bandeau" role="alert">
            <span>{illisibles} élément{illisibles > 1 ? 's' : ''} enregistré{illisibles > 1 ? 's' : ''} sur cet appareil {illisibles > 1 ? 'sont' : 'est'} illisible{illisibles > 1 ? 's' : ''} (abîmé{illisibles > 1 ? 's' : ''}). Rien n’est supprimé tout seul, et la synchronisation reste en pause. Si vos données sont dans OneDrive, écartez-{illisibles > 1 ? 'les' : 'le'} : {illisibles > 1 ? 'ils seront renvoyés' : 'il sera renvoyé'} à la prochaine synchronisation.</span>{' '}
            <Button disabled={ecarte} onClick={() => { void ecarter(); }}>Écarter {illisibles > 1 ? 'ces éléments' : 'cet élément'}</Button>
            {echecEcarter ? <span> {echecEcarter}</span> : null}
          </p>
        ) : null}
        {!pret ? <p className="chargement" role="status">Chargement…</p> : null}
        {pret && erreur ? <p className="erreur" role="alert">Les données locales n’ont pas pu être lues : {erreur}</p> : null}
        <FiletErreur repere={JSON.stringify([page, parametres])}
          secours={(e, reessayer) => <EcranPlante erreur={e} onReessayer={reessayer} onAccueil={page === 'accueil' ? undefined : () => aller('accueil')} />}>
          {pret && page === 'accueil' ? <Accueil magasin={magasin} synchro={synchro} onAller={aller} /> : null}
          {pret && page === 'seance' ? <SeancePage magasin={magasin} onAller={aller} /> : null}
          {pret && page === 'agenda' ? <AgendaPage magasin={magasin} /> : null}
          {pret && page === 'journalier' ? <JournalierPage key={parametres.eleve ?? ''} magasin={magasin} onAller={aller} eleveInitial={parametres.eleve ?? null} essai={essai} /> : null}
          {pret && page === 'eleves' ? <ElevesPage key={parametres.nouveau ?? ''} magasin={magasin} onAller={aller} nouveau={parametres.nouveau === '1'} eleveInitial={parametres.eleve ?? ''} /> : null}
          {pret && page === 'synchro' ? <SynchroPage synchro={synchro} adresseRetour={adresseRetour} /> : null}
          {pret && page === 'pia' ? <PiaPage key={`${parametres.eleve ?? ''}|${parametres.annee ?? ''}`} magasin={magasin} onAller={aller} parametres={parametres} /> : null}
        </FiletErreur>
      </Shell>
    </FournisseurToast>
  );
}
