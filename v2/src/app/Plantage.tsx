import { raisonEchec } from '../domain/echec.ts';
import { Cadre } from '../features/verrou/Verrou.tsx';
import { Button } from '../ui/Button.tsx';

/* Ce qu'on voit à la place d'un écran qui a planté (voir `ui/FiletErreur.tsx`) : ce qui se passe, et comment continuer. */

const RASSURER = 'Ce qui est déjà enregistré n’est pas touché. Une saisie que vous n’aviez pas encore enregistrée peut être à refaire.';

const recharger = (): void => { globalThis.location.reload(); };

/** Le message d'origine, replié : inutile à l'agent, utile à la personne qui l'aide. */
function DetailTechnique({ erreur }: { erreur: unknown }) {
  return (
    <details className="synchro-aide">
      <summary>Détail pour la personne qui vous aide</summary>
      <p><code>{raisonEchec(erreur)}</code></p>
    </details>
  );
}

/** Un seul écran a planté : le menu reste là, le reste du Journalier fonctionne. */
export function EcranPlante({ erreur, onReessayer, onAccueil }: {
  erreur: unknown;
  onReessayer: () => void;
  /** Absent quand c'est l'accueil lui-même qui a planté. */
  onAccueil?: (() => void) | undefined;
}) {
  return (
    <div className="page">
      <section className="vide" role="alert">
        <h1>Cet écran n’a pas pu s’afficher</h1>
        <p>{RASSURER} Les autres écrans restent utilisables par le menu.</p>
        <div className="fiche-actions">
          <Button variante="primaire" onClick={onReessayer}>Réessayer</Button>
          {onAccueil ? <Button onClick={onAccueil}>Retour à l’accueil</Button> : null}
          <Button variante="discret" onClick={recharger}>Recharger le Journalier</Button>
        </div>
        <DetailTechnique erreur={erreur} />
      </section>
    </div>
  );
}

/** Le cadre lui-même a planté : il ne reste qu'à recharger. */
export function JournalierPlante({ erreur }: { erreur: unknown }) {
  return (
    <Cadre titre="Le Journalier s’est arrêté">
      <p className="synchro-message synchro-message-erreur" role="alert">Un problème empêche l’affichage. {RASSURER}</p>
      <div className="verrou-actions">
        <Button variante="primaire" onClick={recharger}>Recharger le Journalier</Button>
      </div>
      <DetailTechnique erreur={erreur} />
    </Cadre>
  );
}
