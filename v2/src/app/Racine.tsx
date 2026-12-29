import { useCallback, useEffect, useRef, useState } from 'react';
import { ClePerdue, ErreurOuverture, Ouverture, Verrou } from '../features/verrou/Verrou.tsx';
import { CLE_MODE_SYNCHRO, messageErreur } from '../synchro/service.ts';
import { FiletErreur } from '../ui/FiletErreur.tsx';
import { App } from './App.tsx';
import { MESSAGE_VERROUILLAGE_AUTO, inactiviteDepassee, lireDerniereActivite, oublierDerniereActivite } from './inactivite.ts';
import { JournalierPlante } from './Plantage.tsx';
import { avecSaisiesPerdues } from './saisiesPerdues.ts';
import { useVerrouillageAuto } from './useVerrouillageAuto.ts';
import { CLE_ESSAI, chiffrementDisponible, donneesNonChiffreesPresentes, ouvrirSession, reinitialiserEspace } from './session.ts';
import type { Environnement, Nature, SessionOuverte } from './session.ts';

type Phase =
  | { nom: 'demarrage' }
  | { nom: 'verrou' }
  | { nom: 'ouverture' }
  | { nom: 'ouvert'; session: SessionOuverte }
  | { nom: 'cle-perdue'; nature: Nature; proprietaire: string; message: string }
  | { nom: 'erreur'; nature: Nature; message: string };

const sans = (f: () => void): void => { try { f(); } catch { /* stockage refusé : sans importance ici */ } };

/**
 * Racine de l'application : décide ce qu'on voit. Verrouillée tant qu'aucune session n'est ouverte ; ouverte par la
 * connexion Microsoft (espace du compte) ou par le mode essai (espace fictif). Se reverrouille quand on se déconnecte.
 */
export function Racine({ env, adresseRetour }: { env: Environnement; adresseRetour: string }) {
  const [phase, setPhase] = useState<Phase>({ nom: 'demarrage' });
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ genre: 'erreur' | 'info'; texte: string } | null>(null);
  const [ancienneBase, setAncienneBase] = useState(false);
  /** Saisies que l'appareil refuse d'écrire : elles retiennent le verrouillage demandé jusqu'au choix de l'agent. */
  const [verrouRetenu, setVerrouRetenu] = useState<readonly string[]>([]);
  const session = useRef<SessionOuverte | null>(null);
  const ouverture = useRef(false);
  const demarre = useRef(false);

  const montrerVerrou = useCallback(async (info: { genre: 'erreur' | 'info'; texte: string } | null) => {
    setMessage(info);
    setAncienneBase(await donneesNonChiffreesPresentes());
    setPhase({ nom: 'verrou' });
  }, []);

  const ouvrir = useCallback(async (nature: Nature) => {
    if (ouverture.current) return;
    ouverture.current = true;
    setPhase({ nom: 'ouverture' });
    try {
      const r = await ouvrirSession(nature, env);
      if (r.ok) { session.current = r.session; setPhase({ nom: 'ouvert', session: r.session }); }
      else if (r.raison === 'cle-perdue') setPhase({ nom: 'cle-perdue', nature, proprietaire: r.proprietaire, message: r.message });
      else setPhase({ nom: 'erreur', nature, message: r.message });
    } catch (e) {
      setPhase({ nom: 'erreur', nature, message: `Ouverture impossible : ${e instanceof Error ? e.message : 'erreur inconnue'}.` });
    } finally { ouverture.current = false; }
  }, [env]);

  /** Ferme la session (en écrivant d'abord ce qui attend), oublie le compte de cet onglet, affiche le verrou. */
  const verrouiller = useCallback(async (info?: string, natureSansSession?: Nature) => {
    const s = session.current;
    session.current = null;
    setVerrouRetenu([]);
    let perdues: readonly string[] = [];
    if (s) {
      // Ne lève jamais d'erreur : ce qui n'a pas pu être écrit se lit juste après.
      await s.magasin.viderEnregistrements();
      perdues = s.magasin.saisiesNonEcrites();
      s.fermer();
    }
    sans(() => env.session.removeItem(CLE_ESSAI));
    oublierDerniereActivite(env.session);
    if ((s?.nature ?? natureSansSession) === 'compte' && env.connexion.compte()) env.connexion.deconnecter();
    await montrerVerrou(avecSaisiesPerdues(info, perdues));
  }, [env, montrerVerrou]);

  /**
   * Bouton « Verrouiller » : la personne est devant l'écran, donc on ne ferme pas une saisie que l'appareil refuse
   * d'écrire sans lui demander. Le verrouillage automatique, lui, protège d'abord les données : il ferme et le dit.
   */
  const demanderVerrouillage = useCallback(async () => {
    const magasin = session.current?.magasin;
    if (magasin) {
      await magasin.viderEnregistrements();
      const saisies = magasin.saisiesNonEcrites();
      setVerrouRetenu(saisies);
      if (saisies.length) {
        globalThis.scrollTo({ top: 0 });
        return;
      }
    }
    await verrouiller();
  }, [verrouiller]);

  /** Rouvre la session de cet onglet, sauf si elle est restée trop longtemps sans activité (onglet en veille puis rechargé). */
  const reprendre = useCallback((nature: Nature) => {
    if (inactiviteDepassee(lireDerniereActivite(env.session), Date.now())) {
      void verrouiller(MESSAGE_VERROUILLAGE_AUTO, nature);
      return;
    }
    void ouvrir(nature);
  }, [env, ouvrir, verrouiller]);

  // Démarrage : une session déjà ouverte dans cet onglet (rechargement) se rouvre toute seule, sinon verrou.
  useEffect(() => {
    if (demarre.current) return;
    demarre.current = true;
    if (env.connexion.compte()) { reprendre('compte'); return; }
    let essai: string | null = null;
    try { essai = env.session.getItem(CLE_ESSAI); } catch { essai = null; }
    if (essai === '1') { reprendre('essai'); return; }
    void montrerVerrou(null);
  }, [env, reprendre, montrerVerrou]);

  // Un brouillon de PIA ne doit pas se perdre si l'on ferme l'onglet ou change d'application.
  const ouverte = phase.nom === 'ouvert' ? phase.session : null;
  // Sans activité pendant un moment, le Journalier se verrouille comme avec le bouton « Verrouiller ».
  const preavisVerrou = useVerrouillageAuto(ouverte !== null, env.session, () => { void verrouiller(MESSAGE_VERROUILLAGE_AUTO); });
  useEffect(() => {
    if (!ouverte) return;
    const vider = () => { void ouverte.magasin.viderEnregistrements(); };
    const visibilite = () => { if (document.visibilityState === 'hidden') vider(); };
    document.addEventListener('visibilitychange', visibilite);
    globalThis.addEventListener('pagehide', vider);
    return () => { document.removeEventListener('visibilitychange', visibilite); globalThis.removeEventListener('pagehide', vider); };
  }, [ouverte]);

  // Se déconnecter de Microsoft (depuis l'écran Synchro, ou la session expire côté navigateur) verrouille aussi le Journalier.
  useEffect(() => env.connexion.abonner(() => {
    const s = session.current;
    if (s && s.nature === 'compte' && !env.connexion.compte()) void verrouiller('Vous êtes déconnecté : le Journalier s’est verrouillé.');
  }), [env, verrouiller]);

  const seConnecter = async () => {
    if (occupe) return;
    setOccupe(true); setMessage(null);
    try {
      await env.connexion.connecter(['fichiers']);
      // Se connecter ici, c'est aussi choisir de synchroniser avec le OneDrive du compte (modifiable dans l'écran Synchro).
      sans(() => env.local.setItem(CLE_MODE_SYNCHRO, 'microsoft'));
      await ouvrir('compte');
    } catch (e) { setMessage({ genre: 'erreur', texte: messageErreur(e) }); } finally { setOccupe(false); }
  };

  const essayer = () => { sans(() => env.session.setItem(CLE_ESSAI, '1')); void ouvrir('essai'); };

  const repartir = async (p: Extract<Phase, { nom: 'cle-perdue' }>) => {
    setOccupe(true);
    try { await reinitialiserEspace(p.proprietaire); await ouvrir(p.nature); }
    catch (e) { setPhase({ nom: 'erreur', nature: p.nature, message: `Remise à zéro impossible : ${e instanceof Error ? e.message : 'erreur inconnue'}.` }); }
    finally { setOccupe(false); }
  };

  switch (phase.nom) {
    case 'demarrage':
    case 'ouverture':
      return <Ouverture />;
    case 'verrou':
      return <Verrou occupe={occupe} message={message} ancienneBase={ancienneBase} chiffrementOk={chiffrementDisponible()}
        onConnecter={() => { void seConnecter(); }} onAnnuler={() => env.connexion.annuler()} onEssai={essayer} />;
    case 'cle-perdue':
      return <ClePerdue message={phase.message} occupe={occupe} onRepartir={() => { void repartir(phase); }} onRetour={() => { void verrouiller(undefined, phase.nature); }} />;
    case 'erreur':
      return <ErreurOuverture message={phase.message} onReessayer={() => { void ouvrir(phase.nature); }} onRetour={() => { void verrouiller(undefined, phase.nature); }} />;
    case 'ouvert':
      // Le filet est ICI, pas seulement plus haut : la session et le verrouillage automatique continuent après un plantage.
      return (
        <FiletErreur repere={phase.session.proprietaire} secours={(erreur) => <JournalierPlante erreur={erreur} />}>
          <App key={phase.session.proprietaire} magasin={phase.session.magasin} synchro={phase.session.synchro} adresseRetour={adresseRetour}
            essai={phase.session.nature === 'essai'} notices={phase.session.notices} preavisVerrou={preavisVerrou} onVerrouiller={() => { void demanderVerrouillage(); }}
            verrouRetenu={verrouRetenu} onVerrouillerQuandMeme={() => { void verrouiller(); }} onRester={() => setVerrouRetenu([])} />
        </FiletErreur>
      );
  }
}
