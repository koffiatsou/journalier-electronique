import { useEffect, useRef, useState } from 'react';
import type { Aller } from '../../app/useRoute.ts';
import { couleurLibre, couleursEleves } from '../../domain/agenda/index.ts';
import { bilanSeances } from '../../domain/eleves/index.ts';
import { anneeScolaire } from '../../domain/export/journalier.ts';
import type { Eleve } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { aujourdhuiISO } from '../seance/brouillon.ts';
import { DossierEleve } from './DossierEleve.tsx';
import { FicheEleve } from './FicheEleve.tsx';
import { ArchivesEleves, CartesEleves, EnteteListe, ListeEleves } from './ListeEleves.tsx';
import type { EtatListe } from './ListeEleves.tsx';
import { PassageAnnee } from './PassageAnnee.tsx';
import { SuppressionEleveDialog } from './SuppressionEleveDialog.tsx';
import { useDossiers } from './useDossiers.ts';

const vide = (autres: readonly Eleve[]): Eleve => ({ id: crypto.randomUUID(), nom: '', prenom: '', classe: '', ecole: '', titulaire: '', dateNaissance: '', matieres: [], couleur: couleurLibre(autres) });

type Vue =
  | { genre: 'liste' }
  | { genre: 'dossier'; id: string }
  | { genre: 'fiche'; eleve: Eleve; retour: Vue }
  | { genre: 'passage' };

const LISTE: Vue = { genre: 'liste' };
const vueDeLAdresse = (id: string): Vue => (id ? { genre: 'dossier', id } : LISTE);

/**
 * Vue affichée. Le dossier ouvert est dans l'adresse (#/eleves?eleve=…) : « Précédent » et le rechargement le retrouvent.
 * Une fiche en cours de saisie n'est jamais fermée par l'adresse.
 */
function useVue(eleveInitial: string, nouveau: boolean, eleves: readonly Eleve[]) {
  const [vue, setVue] = useState<Vue>(() => (nouveau ? { genre: 'fiche', eleve: vide(eleves), retour: LISTE } : vueDeLAdresse(eleveInitial)));
  const premiereLecture = useRef(true);
  useEffect(() => {
    if (premiereLecture.current) {
      premiereLecture.current = false;
      return;
    }
    setVue((v) => (v.genre === 'fiche' || v.genre === 'passage' ? v : vueDeLAdresse(eleveInitial)));
  }, [eleveInitial]);
  return [vue, setVue] as const;
}

interface PropsFiche {
  magasin: Magasin;
  eleve: Eleve;
  eleves: Eleve[];
  couleur: number;
  onEnregistrer: (e: Eleve) => Promise<boolean>;
  onAnnuler: () => void;
}

/** Saisie d'un dossier ; celle d'un nouvel élève est gardée en brouillon. */
function SaisieDossier({ magasin, eleve, eleves, couleur, onEnregistrer, onAnnuler }: PropsFiche) {
  const ecoles = useMagasin(magasin, (s) => s.ecoles);
  const brouillon = useMagasin(magasin, (s) => s.brouillonEleve);
  const existe = eleves.some((x) => x.id === eleve.id);
  const gardeBrouillon = {
    brouillon,
    onSaisie: (e: Eleve) => magasin.enregistrerBrouillonEleve(e),
    onEffacerBrouillon: () => { void magasin.effacerBrouillonEleve(); }
  };
  return (
    <FicheEleve eleve={eleve} eleves={eleves} ecoles={ecoles} couleurParDefaut={couleur} onEnregistrer={onEnregistrer} onAnnuler={onAnnuler} {...(existe ? {} : gardeBrouillon)} />
  );
}

interface Props {
  magasin: Magasin;
  onAller: Aller;
  /** Ouvre tout de suite la fiche d'un nouvel élève (#/eleves?nouveau=1). */
  nouveau?: boolean;
  /** Dossier à ouvrir, d'après l'adresse. */
  eleveInitial?: string;
}

/** Écran Élèves : la liste, un dossier, une fiche à remplir ou le passage d'année. */
export function ElevesPage({ magasin, onAller, nouveau = false, eleveInitial = '' }: Props) {
  const eleves = useMagasin(magasin, (s) => s.eleves);
  const seances = useMagasin(magasin, (s) => s.seances);
  const aujourdhui = aujourdhuiISO();
  const anneeCourante = anneeScolaire(aujourdhui);
  const [vue, setVue] = useVue(eleveInitial, nouveau, eleves);
  const [etatListe, setEtatListe] = useState<EtatListe>({ requete: '', archivesOuvertes: false });
  const majListe = (p: Partial<EtatListe>) => setEtatListe((x) => ({ ...x, ...p }));
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const dossiers = useDossiers(magasin, aujourdhui);
  const couleurs = couleursEleves(eleves);
  /** Un dossier est « à mettre à jour » quand il date d'une année scolaire passée. */
  const estAJour = (e: Eleve): boolean => !e.anneeDossier || e.anneeDossier >= anneeCourante;

  const enregistrer = async (e: Eleve, retour: Vue): Promise<boolean> => {
    const ecrit = await dossiers.enregistrer(e);
    if (ecrit) setVue(retour.genre === 'dossier' ? { genre: 'dossier', id: e.id } : LISTE);
    return ecrit;
  };
  const appliquerPassage = async (modifies: Eleve[], cible: string) => {
    if (await dossiers.appliquerPassage(modifies, cible)) setVue(LISTE);
  };
  const revenirALaListe = () => {
    setVue(LISTE);
    onAller('eleves');
  };

  const ouvert = vue.genre === 'dossier' ? eleves.find((x) => x.id === vue.id) : undefined;
  const seancesOuvert = ouvert ? seances.filter((s) => s.eleveId === ouvert.id).sort((a, b) => (a.date < b.date ? 1 : -1)) : [];
  const cartes = (liste: Eleve[]) => (
    <CartesEleves liste={liste} bilans={bilanSeances(seances)} couleurs={couleurs} estAJour={estAJour} onOuvrir={(id) => onAller('eleves', { eleve: id })} />
  );

  /** Carte de la vue ouverte : sa classe, son en-tête et son contenu. */
  const carte = () => {
    if (vue.genre === 'fiche') {
      const { eleve, retour } = vue;
      return {
        classe: 'liste-carte fiche-carte', classeEntete: 'liste-entete',
        entete: <h2>{eleves.some((x) => x.id === eleve.id) ? 'Modifier le dossier' : 'Nouvel élève'}</h2>,
        contenu: (
          <SaisieDossier magasin={magasin} eleve={eleve} eleves={eleves} couleur={couleurs.get(eleve.id) ?? 0}
            onEnregistrer={(e) => enregistrer(e, retour)} onAnnuler={() => setVue(retour)} />
        )
      };
    }
    if (ouvert) {
      return {
        classe: 'liste-carte dossier', classeEntete: 'dossier-entete',
        entete: <Button variante="discret" onClick={() => onAller('eleves')}>← Tous les élèves</Button>,
        contenu: (
          <DossierEleve eleve={ouvert} seances={seancesOuvert} couleur={couleurs.get(ouvert.id) ?? 0} aJour={estAJour(ouvert)} onAller={onAller}
            onModifier={() => setVue({ genre: 'fiche', eleve: ouvert, retour: vue })}
            onArchiver={() => { void dossiers.basculerArchive(ouvert); }} onSupprimer={() => setASupprimer(ouvert.id)} />
        )
      };
    }
    return {
      classe: 'liste-carte', classeEntete: 'liste-entete',
      entete: <EnteteListe eleves={eleves} onNouveau={() => setVue({ genre: 'fiche', eleve: vide(eleves), retour: LISTE })} onPassage={() => setVue({ genre: 'passage' })} />,
      contenu: <ListeEleves eleves={eleves} requete={etatListe.requete} cartes={cartes} onRequete={(requete) => majListe({ requete })} />
    };
  };
  const { classe, classeEntete, entete, contenu } = carte();
  const enListe = !ouvert && (vue.genre === 'liste' || vue.genre === 'dossier');

  return (
    <div className="page">
      <header className="page-entete">
        <h1>Élèves</h1>
        <p className="page-sous-titre">Le dossier sert à préremplir les séances : classe, niveau d’étude, matières, langues.</p>
      </header>
      {/* Une seule carte et un seul en-tête, dont le contenu change : la recréer à chaque vue ferait sauter le défilement au téléphone. */}
      {vue.genre === 'passage' ? (
        <PassageAnnee eleves={eleves} couleurs={couleurs} aujourdhui={aujourdhui} onAnnuler={() => setVue(LISTE)}
          onAppliquer={(modifies, cible) => { void appliquerPassage(modifies, cible); }} />
      ) : (
        <section className={classe}>
          <div className={classeEntete}>{entete}</div>
          {contenu}
        </section>
      )}
      {enListe ? <ArchivesEleves eleves={eleves} etat={etatListe} cartes={cartes} onOuvertes={(archivesOuvertes) => majListe({ archivesOuvertes })} /> : null}
      {ouvert ? (
        <SuppressionEleveDialog key={ouvert.id} magasin={magasin} eleve={ouvert} seances={seancesOuvert} ouvert={aSupprimer === ouvert.id}
          onFermer={() => setASupprimer(null)} onSupprime={revenirALaListe} />
      ) : null}
    </div>
  );
}
