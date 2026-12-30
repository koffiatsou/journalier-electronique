import { useState } from 'react';
import type { Aller } from '../../app/useRoute.ts';
import { couleursEleves } from '../../domain/agenda/index.ts';
import { rechercherSeances } from '../../domain/journalier/index.ts';
import type { ResultatBornes } from '../../domain/journalier/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Input } from '../../ui/Field.tsx';
import { LigneSeance } from './LigneSeance.tsx';
import { SuppressionSeanceDialog } from './SuppressionSeanceDialog.tsx';
import { nomEleve } from './textes.ts';

/** Pourquoi la liste est vide, de la cause la plus générale à la plus précise. */
function raisonVide({ aucuneSeance, periodeValide, periodeVide }: { aucuneSeance: boolean; periodeValide: boolean; periodeVide: boolean }): string {
  if (aucuneSeance) return 'Aucune séance enregistrée pour l’instant.';
  if (!periodeValide) return 'Corrigez la période pour voir les séances.';
  if (periodeVide) return 'Aucune séance dans cette période.';
  return 'Aucune séance de cette période ne correspond à la recherche.';
}

interface PropsRecherche { requete: string; active: boolean; trouvees: number; total: number; onRequete: (r: string) => void }

function RechercheSeances({ requete, active, trouvees, total, onRequete }: PropsRecherche) {
  return (
    <div className="journalier-recherche">
      <Input type="search" value={requete} placeholder="Élève, matière, objectif, mot du texte…" aria-label="Rechercher une séance" onChange={(ev) => onRequete(ev.target.value)} />
      {active ? (
        <p className="field-hint" aria-live="polite">
          {`${trouvees} séance${trouvees > 1 ? 's' : ''}`} sur {total} dans la période. L’export Word contient toute la période, pas seulement la recherche.
        </p>
      ) : null}
    </div>
  );
}

interface Props {
  magasin: Magasin;
  onAller: Aller;
  /** Séances de la période, pour l'élève choisi. */
  liste: Seance[];
  resultat: ResultatBornes;
  eleveId: string;
  requete: string;
  onRequete: (requete: string) => void;
  onImporter: () => void;
}

/** Séances de la période : recherche, aperçu, modification et suppression. */
export function ListeSeances({ magasin, onAller, liste, resultat, eleveId, requete, onRequete, onImporter }: Props) {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const seances = useMagasin(magasin, (e) => e.seances);
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<Seance | null>(null);

  const parEleve = new Map<string, Eleve>(eleves.map((e) => [e.id, e]));
  const couleurs = couleursEleves(eleves);
  const eleve = eleveId ? parEleve.get(eleveId) : undefined;
  // La recherche sert à retrouver une séance à l'écran ; l'export garde toujours toute la période.
  const recherche = requete.trim() !== '';
  const affichees = recherche ? rechercherSeances(liste, requete, parEleve) : liste;
  // Aucune séance du tout (pour l'élève choisi, ou pour personne) : le Journalier Word est peut-être la seule trace.
  const sansSeance = eleve ? !seances.some((s) => s.eleveId === eleve.id) : !seances.length;

  const nouvelle = () => {
    if (eleveId) magasin.preparerSeance({ eleveId });
    onAller('seance');
  };
  const modifier = (s: Seance) => {
    magasin.preparerSeance(s);
    onAller('seance');
  };

  return (
    <>
      <section className="liste-carte">
        <div className="liste-entete">
          <h2>{eleve ? nomEleve(eleve) : 'Toutes les séances'}</h2>
          <Button onClick={nouvelle}>Nouvelle séance</Button>
        </div>
        {seances.length ? <RechercheSeances requete={requete} active={recherche} trouvees={affichees.length} total={liste.length} onRequete={onRequete} /> : null}
        {affichees.length ? (
          <ul className="liste journalier-liste">
            {affichees.map((s) => (
              <LigneSeance key={s.id} seance={s} eleve={parEleve.get(s.eleveId)} couleur={eleve ? null : couleurs.get(s.eleveId) ?? 0}
                precedentes={() => seances.filter((x) => x.eleveId === s.eleveId && x.date < s.date)}
                ouverte={ouverte === s.id} onBasculer={() => setOuverte(ouverte === s.id ? null : s.id)}
                onModifier={() => modifier(s)} onSupprimer={() => setASupprimer(s)} />
            ))}
          </ul>
        ) : (
          <div className="journalier-vide">
            <p className="vide-texte">{raisonVide({ aucuneSeance: !seances.length, periodeValide: resultat.ok, periodeVide: !liste.length })}</p>
            {sansSeance ? (
              <p className="field-hint">
                {eleve ? 'Vous avez un Journalier Word pour cet élève ?' : 'Vous avez des Journaliers Word ?'}{' '}
                <Button variante="discret" onClick={onImporter}>Importer un Journalier Word…</Button>
              </p>
            ) : null}
          </div>
        )}
      </section>
      <SuppressionSeanceDialog magasin={magasin} seance={aSupprimer} eleve={aSupprimer ? parEleve.get(aSupprimer.eleveId) : undefined} onFermer={() => setASupprimer(null)} />
    </>
  );
}
