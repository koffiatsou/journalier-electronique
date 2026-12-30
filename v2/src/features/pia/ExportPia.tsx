import { PARTIES_PIA } from '../../domain/export/index.ts';
import type { Pia } from '../../domain/pia/index.ts';
import type { Eleve } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import type { ExportDuPia } from './useExportPia.ts';

/** Boutons « Exporter en Word » et « Imprimer / PDF », puis le volet des parties à inclure. */
export function ExportPia({ export_, pia, eleve }: { export_: ExportDuPia; pia: Pia; eleve: Eleve }) {
  const { enCours, parties, rienChoisi, deidentifie, basculerPartie, setDeidentifie, exporter, imprimer } = export_;
  return (
    <>
      <div className="pia-barre">
        <div className="pia-actions">
          <Button variante="primaire" disabled={enCours || rienChoisi} onClick={() => { void exporter(pia, eleve); }}>{enCours ? 'Création du fichier…' : 'Exporter en Word'}</Button>
          <Button disabled={rienChoisi} onClick={imprimer}>Imprimer / PDF</Button>
        </div>
      </div>
      <details className="liste-carte pia-export">
        <summary>Choisir les parties à exporter</summary>
        <div className="pia-export-corps">
          <p className="field-hint">L’identité (première page) est toujours incluse. Les parties décochées sont retirées du fichier.</p>
          {PARTIES_PIA.map((p) => (
            <label key={p.id} className="reunion-choix"><input type="checkbox" checked={parties.has(p.id)} onChange={() => basculerPartie(p.id)} /><span>{p.libelle}</span></label>
          ))}
          <label className="reunion-choix">
            <input type="checkbox" checked={deidentifie} onChange={(ev) => setDeidentifie(ev.target.checked)} />
            <span>Version dé-identifiée (sans nom ni coordonnées : pour partager hors de l’équipe)<small className="reunion-raison">Le nom de l’élève est remplacé par « l’élève » dans les textes ; des personnes présentes, seule la fonction est gardée.</small></span>
          </label>
          <p className="field-hint">« Imprimer / PDF » imprime les mêmes parties dans une mise en page simple (ce n’est pas le modèle officiel). Pour le PDF du modèle officiel, exportez en Word puis enregistrez en PDF depuis Word. Le texte de réunion (onglet « Préparer ») ne fait pas partie de ces exports : utilisez son bouton « Copier le texte ».</p>
        </div>
      </details>
    </>
  );
}
