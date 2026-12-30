import type { ReactNode } from 'react';
import { useSynchro } from '../../synchro/service.ts';
import type { Synchro } from '../../synchro/service.ts';
import { Badge } from '../../ui/Badge.tsx';
import { Button } from '../../ui/Button.tsx';

function quand(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return 'date inconnue';
  return d.toLocaleString('fr-BE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function phraseConflits(n: number): string {
  return n > 1 ? `${n} éléments ont été modifiés ici et sur OneDrive.` : `${n} élément a été modifié ici et sur OneDrive.`;
}

/** Pied de l'accueil : où en est la synchronisation, et le geste utile s'il y en a un. */
export function EtatSynchro({ synchro, onConfigurer }: { synchro: Synchro; onConfigurer: () => void }) {
  const etat = useSynchro(synchro, (x) => x);
  const { mode, reconnexion, conflits, derniere, enCours } = etat;
  let contenu: ReactNode;
  if (mode === 'aucun') {
    contenu = (
      <>
        <p>Pas de synchronisation : vos données restent sur cet appareil.</p>
        <Button variante="discret" onClick={onConfigurer}>Configurer</Button>
      </>
    );
  } else if (reconnexion) {
    contenu = (
      <>
        <p><Badge ton="attention">Session expirée</Badge> Reconnectez-vous à Microsoft pour continuer à synchroniser.</p>
        <Button onClick={onConfigurer}>Se reconnecter</Button>
      </>
    );
  } else if (conflits.length) {
    contenu = (
      <>
        <p><Badge ton="attention">À décider</Badge> {phraseConflits(conflits.length)}</p>
        <Button variante="primaire" onClick={onConfigurer}>Décider</Button>
      </>
    );
  } else {
    contenu = (
      <>
        <p>
          {mode === 'demonstration' ? 'Synchronisation d’essai. ' : ''}
          {derniere ? <>Dernière synchronisation : {quand(derniere.le)}.</> : 'Pas encore synchronisé depuis cet appareil.'}
          {derniere?.erreurs.length ? <> <Badge ton="danger">{derniere.erreurs.length} en erreur</Badge></> : null}
        </p>
        <Button variante="discret" disabled={enCours !== null} onClick={() => { void synchro.synchroniser(); }}>
          {enCours === 'synchronisation' ? 'Synchronisation…' : 'Synchroniser maintenant'}
        </Button>
      </>
    );
  }
  return <section className="accueil-synchro" aria-label="État de la synchronisation">{contenu}</section>;
}
