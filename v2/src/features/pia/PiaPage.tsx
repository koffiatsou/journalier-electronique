import { useEffect, useMemo, useState } from 'react';
import type { Aller } from '../../app/useRoute.ts';
import { deIdentifierPia } from '../../domain/export/index.ts';
import { anneeScolaire } from '../../domain/export/journalier.ts';
import { idPia, piaVierge } from '../../domain/pia/index.ts';
import type { Pia } from '../../domain/pia/index.ts';
import type { Eleve } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { aujourdhuiISO } from '../seance/brouillon.ts';
import { anneesProposees } from './annees.ts';
import { BandeOnglets } from './BandeOnglets.tsx';
import { ChoixPia } from './ChoixPia.tsx';
import { estOnglet, etatEnregistrement } from './enregistrement.ts';
import type { IdOnglet } from './enregistrement.ts';
import { ExportPia } from './ExportPia.tsx';
import { ImpressionPia } from './ImpressionPia.tsx';
import { PanneauPia } from './PanneauPia.tsx';
import { filtreInitial } from './Preparer.tsx';
import type { FiltrePreparer } from './Preparer.tsx';
import { SansEleve } from './SansEleve.tsx';
import { useExportPia } from './useExportPia.ts';

/** PIA enregistré de l'élève pour cette année, ou un PIA vierge tant que rien n'est écrit. */
const piaDe = (pias: readonly Pia[], eleve: Eleve, annee: string): Pia =>
  pias.find((p) => p.id === idPia(eleve.id, annee)) ?? piaVierge(eleve.id, annee, new Date().toISOString());

interface Props { magasin: Magasin; onAller: Aller; parametres: Record<string, string> }

/** Écran PIA. L'élève, l'année et l'onglet ouverts sont dans l'adresse. */
export function PiaPage({ magasin, onAller, parametres }: Props) {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const seances = useMagasin(magasin, (e) => e.seances);
  const pias = useMagasin(magasin, (e) => e.pias);
  const statut = useMagasin(magasin, (e) => e.statutPia);
  const aujourdhui = aujourdhuiISO();
  const eleveId = parametres.eleve ?? '';
  const annee = parametres.annee || anneeScolaire(aujourdhui);
  const onglet: IdOnglet = estOnglet(parametres.onglet) ? parametres.onglet : 'preparer';
  const eleve = eleves.find((e) => e.id === eleveId);
  const pia = eleve ? piaDe(pias, eleve, annee) : null;

  // Écrit tout de suite ce qui attend quand on quitte l'écran.
  useEffect(() => () => { void magasin.viderEnregistrements(); }, [magasin]);

  const [filtre, setFiltre] = useState<FiltrePreparer>(() => filtreInitial(annee, aujourdhui));
  const export_ = useExportPia(magasin);
  const annees = useMemo(() => anneesProposees(seances, pias, annee, aujourdhui), [seances, pias, annee, aujourdhui]);

  const aller = (suite: Partial<{ eleve: string; annee: string; onglet: IdOnglet }>) => {
    const remplis = Object.entries({ eleve: eleveId, annee, onglet, ...suite }).filter(([, valeur]) => valeur);
    onAller('pia', Object.fromEntries(remplis));
  };
  const versOnglet = (id: IdOnglet) => aller({ onglet: id });

  const changer = (modification: (p: Pia) => Pia) => {
    if (!eleve) return;
    const base = piaDe(magasin.lire().pias, eleve, annee);
    magasin.enregistrerPia({ ...modification(base), modifieLe: new Date().toISOString() });
  };

  return (
    <div className="page">
      <header className="page-entete">
        <h1>PIA</h1>
        <p className="page-sous-titre">Le plan individuel d’apprentissage de l’élève, rempli pas à pas, puis exporté dans le modèle Word officiel.</p>
      </header>
      <ChoixPia eleves={eleves} eleveId={eleveId} annees={annees} annee={annee} onEleve={(id) => aller({ eleve: id })} onAnnee={(a) => aller({ annee: a })} />

      {!eleve || !pia ? <SansEleve magasin={magasin} aujourdhui={aujourdhui} onAller={onAller} /> : (
        <>
          <ExportPia export_={export_} pia={pia} eleve={eleve} />
          <BandeOnglets onglet={onglet} etat={etatEnregistrement(statut, pias.some((p) => p.id === pia.id))} onOnglet={versOnglet} />
          <PanneauPia magasin={magasin} eleve={eleve} pia={pia} changer={changer} annee={annee} onglet={onglet}
            filtre={filtre} onFiltre={setFiltre} onOnglet={versOnglet} onAller={onAller} />
        </>
      )}
      {export_.enImpression && eleve && pia ? (
        <ImpressionPia pia={export_.deidentifie ? deIdentifierPia(pia, eleve) : pia} eleve={eleve} parties={export_.parties} deidentifie={export_.deidentifie} />
      ) : null}
    </div>
  );
}
