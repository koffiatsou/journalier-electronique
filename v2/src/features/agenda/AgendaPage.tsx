import { useState } from 'react';
import { libelle, versISO } from '../../domain/agenda/index.ts';
import type { Changement, Occurrence } from '../../domain/agenda/index.ts';
import { nomAffiche } from '../../domain/eleves/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import type { ContexteToast } from '../../ui/Toast.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { BandeauCollage } from './BandeauCollage.tsx';
import { BarreAgenda } from './BarreAgenda.tsx';
import { FenetresAgenda } from './FenetresAgenda.tsx';
import type { Brouillon } from './Panneau.tsx';
import { PanneauAgenda } from './PanneauAgenda.tsx';
import { deplacerFocus, jourDeClasse, plageAffichee, titrePlage } from './plage.ts';
import type { Vue } from './plage.ts';
import { LegendeEleves, LegendeSignes, MessagesAgenda, OngletsJours } from './ReperesAgenda.tsx';
import { useDefaire } from './useDefaire.ts';
import { ETROIT, LARGE, POINTEUR_FIN, useMedia } from './useMedia.ts';
import { useNotesEtMarquage } from './useNotesEtMarquage.ts';
import { useOccurrencesAgenda } from './useOccurrencesAgenda.ts';
import { usePressePapiers } from './usePressePapiers.ts';
import { useReglagesAgenda } from './useReglagesAgenda.ts';
import { useSuppressionCours } from './useSuppressionCours.ts';
import { VueAgenda } from './VueAgenda.tsx';

/** Jour affiché au départ : aujourd'hui, ou le lundi suivant si c'est le week-end. */
const jourDeDepart = (): string => jourDeClasse(versISO(new Date()));

/** Dates affichées : jour visé, vue choisie et déplacements. */
function useNavigation(etroit: boolean) {
  const [focus, setFocus] = useState(jourDeDepart);
  const [choix, setVue] = useState<Vue>('semaine');
  const plage = plageAffichee(focus, choix, etroit);
  const naviguer = (n: number) => setFocus((f) => deplacerFocus(f, plage.vue, n));
  return { focus, setFocus, setVue, plage, naviguer };
}

/** Ce que montre le panneau : une case sélectionnée ou une nouvelle activité, jamais les deux. */
function useChoixPanneau() {
  const [selection, setSelection] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const selectionner = (o: Occurrence) => {
    setBrouillon(null);
    setSelection(o.cle);
  };
  const creer = (b: Brouillon) => {
    setSelection(null);
    setBrouillon(b);
  };
  const fermer = () => {
    setSelection(null);
    setBrouillon(null);
  };
  return { selection, brouillon, selectionner, creer, fermer };
}

/** Écritures du panneau : un échec est annoncé et l'agenda reste tel quel. */
function ecrituresDuPanneau(magasin: Magasin, { annoncer, annoncerEchec }: ContexteToast) {
  const appliquer = async (c: Changement, message?: string): Promise<boolean> => {
    try {
      await magasin.changerAgenda(c);
    } catch (e) {
      annoncerEchec('L’agenda n’a pas changé, l’enregistrement a échoué', e);
      return false;
    }
    if (message) annoncer(message);
    return true;
  };
  const retenirMatiere = (eleveId: string, matiere: string) => {
    void magasin.retenirMatiere(eleveId, matiere)
      .catch((e: unknown) => annoncerEchec('La matière n’a pas pu être ajoutée au dossier de l’élève', e));
  };
  return { appliquer, retenirMatiere };
}

/** Nom de l'activité gardée pour être collée. */
function nomDuCollage(o: Occurrence, eleves: readonly Eleve[]): string {
  const eleve = eleves.find((e) => e.id === o.activite.eleveId);
  return libelle(o.activite, eleve ? nomAffiche(eleve) : undefined);
}

/** Titre imprimé en haut de la page : la période et, s'il y en a un, l'élève filtré. */
function TitreImpression({ titre, filtre, eleves }: { titre: string; filtre: string | null; eleves: readonly Eleve[] }) {
  const eleve = eleves.find((e) => e.id === filtre);
  return (
    <p className="agenda-impression-titre">
      Agenda · {titre}
      {filtre ? ` · ${eleve?.prenom ?? ''} ${eleve?.nom ?? ''}` : ''}
    </p>
  );
}

/** Écran Agenda : assemble la barre, la vue (mois ou grille), le panneau et les fenêtres. */
export function AgendaPage({ magasin }: { magasin: Magasin }) {
  const toast = useToast();
  const etroit = useMedia(ETROIT);
  const large = useMedia(LARGE);
  const pointeurFin = useMedia(POINTEUR_FIN);
  const { focus, setFocus, setVue, plage, naviguer } = useNavigation(etroit);
  const donnees = useOccurrencesAgenda(magasin, plage.du, plage.au);
  const { selection, brouillon, selectionner, creer, fermer } = useChoixPanneau();
  /** Séance dont la fenêtre « Dupliquer pour un autre élève » est ouverte. */
  const [aDupliquer, setADupliquer] = useState<Seance | null>(null);

  const reglages = useReglagesAgenda({ magasin, ...toast, onEcolesChangees: () => donnees.filtrerEcole('') });
  const notes = useNotesEtMarquage({ magasin, ...toast });
  const suppression = useSuppressionCours({ magasin, ...toast, seances: donnees.seances, fermerPanneau: fermer });
  const { appliquer, retenirMatiere } = ecrituresDuPanneau(magasin, toast);
  /** Gestes de la grille et collages : annulables par « Annuler » ou Ctrl/⌘+Z (lot P8). */
  const appliquerAnnulable = useDefaire({ magasin, ...toast });
  const occurrence = selection ? donnees.toutes.find((o) => o.cle === selection) ?? null : null;
  const collage = usePressePapiers({ selection: occurrence, occurrences: donnees.toutes, appliquer: appliquerAnnulable, annoncer: toast.annoncer });
  /** Garde l'activité du panneau et le referme : la grille reste visible pour choisir le créneau. */
  const garderDuPanneau = (o: Occurrence, mode: 'copie' | 'coupe') => {
    collage.garder(o, mode);
    fermer();
  };
  const ouvrirJour = (date: string) => {
    fermer();
    setFocus(date);
    setVue('jour');
  };

  const { jourCourant } = plage;
  const titre = titrePlage(focus, plage);
  const aujourdhui = versISO(new Date());
  const panneauACote = large && Boolean(occurrence || brouillon);

  return (
    <div className="page agenda">
      <header className="page-entete"><h1>Agenda</h1></header>
      <TitreImpression titre={titre} filtre={donnees.filtre} eleves={donnees.eleves} />
      <BarreAgenda titre={titre} vue={plage.vue} etroit={etroit} ecoles={donnees.ecoles} ecoleFiltree={donnees.ecoleFiltree}
        onNaviguer={naviguer} onAujourdhui={() => setFocus(jourDeDepart())} onVue={setVue} onEcole={donnees.filtrerEcole}
        onNote={() => notes.setNoteOuverte({ date: jourCourant })}
        onAbsent={() => notes.setMarquage({ genre: 'absent_agent', du: jourCourant, au: jourCourant })}
        onHoraires={() => reglages.setHorairesOuverts(true)} onSemaineType={() => reglages.setSemaineTypeOuverte(true)}
        onNouvelle={() => creer({ date: jourCourant, debut: 0, fin: 0 })} />
      <MessagesAgenda plage={plage} donnees={donnees} />
      {etroit && plage.vue === 'jour' ? <OngletsJours focus={focus} jour={jourCourant} onJour={setFocus} /> : null}
      <LegendeEleves eleves={donnees.elevesAffiches} couleurs={donnees.couleurs} filtre={donnees.filtre} onFiltrer={donnees.filtrerEleve} />
      {collage.pp ? <BandeauCollage pp={collage.pp} nom={nomDuCollage(collage.pp.o, donnees.eleves)} onTerminer={collage.terminer} /> : null}

      <div className={`agenda-corps ${panneauACote ? 'avec-panneau' : ''}`}>
        <VueAgenda focus={focus} plage={plage} donnees={donnees} aujourdhui={aujourdhui} etroit={etroit} selection={occurrence?.cle ?? null}
          collage={collage} appliquerAnnulable={appliquerAnnulable} onSelection={selectionner} onCreer={creer} onJour={ouvrirJour}
          onNote={(note) => notes.setNoteOuverte({ note, date: note.du })} />
        <PanneauAgenda magasin={magasin} donnees={donnees} occurrence={occurrence} brouillon={brouillon} appliquer={appliquer} onFermer={fermer}
          onGarder={garderDuPanneau} onDupliquerSeance={setADupliquer} onSupprimer={suppression.demander} onMatiere={retenirMatiere} />
      </div>
      <LegendeSignes aideGestes={pointeurFin && !etroit} />

      <FenetresAgenda magasin={magasin} donnees={donnees} jourCourant={jourCourant} aujourdhui={aujourdhui} reglages={reglages} notes={notes}
        suppression={suppression} aDupliquer={aDupliquer} onFermerDuplication={() => setADupliquer(null)}
        onAppliquer={(c, message) => { void appliquer(c, message); }} />
    </div>
  );
}
