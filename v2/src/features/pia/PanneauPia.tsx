import { useMemo, useRef, useState } from 'react';
import type { Aller } from '../../app/useRoute.ts';
import { bornesAnnee, seancesDuJournalier } from '../../domain/journalier/index.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { nomEleve } from './contexte.ts';
import type { PropsOnglet } from './contexte.ts';
import { libelleBoutonSuite, ongletSuivant } from './enregistrement.ts';
import type { IdOnglet } from './enregistrement.ts';
import { OngletAmenagements } from './OngletAmenagements.tsx';
import { OngletIdentite } from './OngletIdentite.tsx';
import { OngletProfil } from './OngletProfil.tsx';
import { OngletPv1 } from './OngletPv1.tsx';
import { OngletPv2 } from './OngletPv2.tsx';
import { Preparer } from './Preparer.tsx';
import type { FiltrePreparer } from './Preparer.tsx';

interface PropsPanneau extends Pick<PropsOnglet, 'eleve' | 'pia' | 'changer'> {
  magasin: Magasin;
  annee: string;
  onglet: IdOnglet;
  /** Période de l'onglet « Préparer », gardée par l'écran. */
  filtre: FiltrePreparer;
  onFiltre: (f: FiltrePreparer) => void;
  onOnglet: (id: IdOnglet) => void;
  onAller: Aller;
}

/** Le formulaire de l'onglet ouvert. */
function ContenuOnglet({ magasin, eleve, pia, changer, annee, onglet, filtre, onFiltre, onOnglet, onAller }: PropsPanneau) {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const toutes = useMagasin(magasin, (e) => e.seances);
  const pias = useMagasin(magasin, (e) => e.pias);
  const seancesEleve = useMemo(() => toutes.filter((s) => s.eleveId === eleve.id), [toutes, eleve]);
  const seances = useMemo(() => {
    const b = bornesAnnee(annee);
    return b ? seancesDuJournalier(toutes, eleve.id, b) : [];
  }, [toutes, eleve, annee]);
  // Réunions des autres élèves : on y reprend la liste des personnes présentes (souvent la même équipe).
  const autres = useMemo(() => pias.filter((p) => p.eleveId !== eleve.id), [pias, eleve]);
  const nomDe = (id: string): string => nomEleve(eleves.find((e) => e.id === id));
  const versProfil = () => onOnglet('profil');
  const commun: PropsOnglet = { eleve, pia, seances, changer };

  switch (onglet) {
    case 'preparer': return <Preparer eleve={eleve} pia={pia} changer={changer} seancesEleve={seancesEleve} filtre={{ ...filtre, annee }} onFiltre={onFiltre} onAller={onAller} onProfil={versProfil} />;
    case 'identite': return <OngletIdentite {...commun} />;
    case 'profil': return <OngletProfil {...commun} />;
    case 'pv1': return <OngletPv1 {...commun} autres={autres} nomDe={nomDe} onProfil={versProfil} />;
    case 'pv2': return <OngletPv2 {...commun} autres={autres} nomDe={nomDe} />;
    case 'amenagements': return <OngletAmenagements {...commun} />;
  }
}

/** Panneau de l'onglet ouvert, avec en bas « Enregistrer et passer à la suite ». */
export function PanneauPia(props: PropsPanneau) {
  const { magasin, onglet, onOnglet } = props;
  const { annoncer, annoncerEchec } = useToast();
  const panneau = useRef<HTMLDivElement>(null);
  const [enCours, setEnCours] = useState(false);

  /**
   * Bouton du bas de chaque onglet : tout est déjà enregistré tout seul, mais l'agent veut un geste de fin.
   * On écrit tout de suite ce qui attend ; si l'écriture échoue, on reste sur l'onglet et on le dit.
   */
  const enregistrerEtSuivre = async () => {
    setEnCours(true);
    try {
      await magasin.viderEnregistrements();
      const apres = magasin.lire().statutPia;
      if (apres.etat === 'erreur') {
        annoncerEchec('Le PIA n’est pas enregistré, votre saisie reste à l’écran', new Error(apres.message));
        return;
      }
      const suivant = ongletSuivant(onglet);
      annoncer(suivant ? `PIA enregistré · ${suivant.libelle}` : 'PIA enregistré');
      if (!suivant) return;
      onOnglet(suivant.id);
      // Le bouton est en bas : l'onglet suivant s'ouvre en haut, sous la bande des onglets.
      panneau.current?.scrollIntoView({ block: 'start' });
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div id="pia-panneau" ref={panneau} role="tabpanel" aria-labelledby={`pia-onglet-${onglet}`} className="pia-panneau">
      <ContenuOnglet {...props} />
      <div className="pia-suite">
        <Button variante="primaire" disabled={enCours} onClick={() => { void enregistrerEtSuivre(); }}>{enCours ? 'Enregistrement…' : libelleBoutonSuite(onglet)}</Button>
        <p className="field-hint">Tout ce que vous écrivez s’enregistre aussi tout seul, au fil de la frappe.</p>
      </div>
    </div>
  );
}
