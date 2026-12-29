import { estInstallee } from '../../ui/installation.ts';

/**
 * Mode d'emploi pour installer le Journalier sur l'écran d'accueil. Placé avant la connexion : sur iPhone et iPad,
 * l'application installée a son propre stockage, séparé de Safari. Rien ne s'affiche une fois l'application installée.
 */
export function AideInstallation() {
  if (estInstallee()) return null;
  return (
    <details className="verrou-installation">
      <summary>Installer le Journalier sur cet appareil</summary>
      <ul>
        <li><strong>iPhone ou iPad (Safari)</strong> : touchez Partager, puis « Sur l’écran d’accueil », puis « Ajouter ».</li>
        <li><strong>Android (Chrome)</strong> : ouvrez le menu ⋮, puis touchez « Installer l’application » ou « Ajouter à l’écran d’accueil ».</li>
      </ul>
      <p className="synchro-discret">Sur iPhone et iPad, l’application installée ne voit pas ce que vous avez déjà encodé dans Safari. Synchronisez d’abord avec OneDrive depuis Safari, puis connectez-vous dans l’application.</p>
    </details>
  );
}
