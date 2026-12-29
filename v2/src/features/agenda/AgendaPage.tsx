import { useEffect, useMemo, useState } from 'react';
import {
  PERIODES_AGENDA, ajouterJours, ajouterMois, annuler, avertissementsEcoles, avertissementsVacances, calendrierConnu, couleursEleves, deplacer, dupliquer, ecoleDeOccurrence,
  ecoleParDefaut, heuresDe, horairesReference, indexJour, jourMois, libelle, libelleHeures, lundiDe, marquerRealisee, nomJour,
  notesDuJour, occurrencesAgenda as calculer, seancesMarquees, poserNoteJour, redimensionner, retirerNoteJour, seanceDuCreneau, seancesDuCours, semaine, semainesDuMois, supprimer, titreMois, titreSemaine, versISO
} from '../../domain/agenda/index.ts';
import type { Changement, Ecole, ErreurEcole, Occurrence, Portee, SemaineType } from '../../domain/agenda/index.ts';
import { phraseEchec } from '../../domain/echec.ts';
import { nomAffiche } from '../../domain/eleves/index.ts';
import { defautsSeance } from '../../domain/referentiel/index.ts';
import { seanceVide } from '../seance/brouillon.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { Grille } from './Grille.tsx';
import { HorairesDialog } from './HorairesDialog.tsx';
import { MarquerCreneauxDialog } from './MarquerCreneauxDialog.tsx';
import type { ChoixMarquage, DemandeMarquage } from './MarquerCreneauxDialog.tsx';
import { Mois } from './Mois.tsx';
import { NoteJourDialog } from './NoteJourDialog.tsx';
import type { DemandeNoteJour, SaisieNoteJour } from './NoteJourDialog.tsx';
import { SemaineTypeDialog } from './SemaineTypeDialog.tsx';
import { SuppressionCoursDialog } from './SuppressionCoursDialog.tsx';
import type { Cible, ModeGeste } from './Grille.tsx';
import { Panneau } from './Panneau.tsx';
import { PanneauSeance } from './PanneauSeance.tsx';
import { BandeauCollage } from './BandeauCollage.tsx';
import { usePressePapiers } from './usePressePapiers.ts';
import { useDefaire } from './useDefaire.ts';
import { DupliquerSeanceDialog } from '../seance/DupliquerSeanceDialog.tsx';
import type { Eleve, Seance } from '../../domain/types.ts';
import { peutDupliquer } from '../../domain/journalier/index.ts';
import type { Brouillon } from './Panneau.tsx';

const ETROIT = '(max-width: 759px)';
const LARGE = '(min-width: 1100px)';
/** Souris ou pavé tactile : l'aide sur le glisser et les raccourcis ne sert à rien au doigt. */
const POINTEUR_FIN = '(pointer: fine)';

function useMedia(requete: string): boolean {
  const [v, setV] = useState(() => globalThis.matchMedia?.(requete).matches ?? false);
  useEffect(() => {
    const m = globalThis.matchMedia?.(requete);
    if (!m) return undefined;
    const f = () => setV(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [requete]);
  return v;
}

/** Jour affiché au départ : aujourd'hui, ou le lundi suivant si c'est le week-end. */
function jourDeDepart(): string {
  const t = versISO(new Date());
  return indexJour(t) > 4 ? lundiDe(ajouterJours(t, 7)) : t;
}

/** Nom affiché de l'élève d'une activité (vide pour une activité sans élève). */
function nomEleveDe(eleves: readonly Eleve[], id: string | undefined): string | undefined {
  const e = eleves.find((x) => x.id === id);
  return e ? nomAffiche(e) : undefined;
}

/** Séance encodée que montre une case : la séance elle-même (sans planification) ou celle du créneau d'un cours d'élève. */
function seanceDeOccurrence(o: Occurrence, seances: readonly Seance[]): Seance | undefined {
  if (o.seanceId) return seances.find((x) => x.id === o.seanceId);
  if (o.activite.type !== 'eleve') return undefined;
  return seanceDuCreneau(o.activite, o.date, o.debut, o.fin, seances);
}

export function AgendaPage({ magasin }: { magasin: Magasin }) {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const activites = useMagasin(magasin, (e) => e.activites);
  const seances = useMagasin(magasin, (e) => e.seances);
  const ecoles = useMagasin(magasin, (e) => e.ecoles);
  const trajet = useMagasin(magasin, (e) => e.trajet);
  const semaineType = useMagasin(magasin, (e) => e.semaineType);
  const notesJour = useMagasin(magasin, (e) => e.notesJour);
  const { annoncer, annoncerEchec } = useToast();
  const brouillonActivite = useMagasin(magasin, (s) => s.brouillonActivite);
  const etroit = useMedia(ETROIT);
  const large = useMedia(LARGE);
  const pointeurFin = useMedia(POINTEUR_FIN);
  const [focus, setFocus] = useState(jourDeDepart);
  const [vue, setVue] = useState<'semaine' | 'jour' | 'mois'>('semaine');
  const [horairesOuverts, setHorairesOuverts] = useState(false);
  const [semaineTypeOuverte, setSemaineTypeOuverte] = useState(false);
  const [selection, setSelection] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [filtre, setFiltre] = useState<string | null>(null);
  const [filtreEcole, setFiltreEcole] = useState('');
  const [aSupprimer, setASupprimer] = useState<{ occ: Occurrence; portee: Portee } | null>(null);
  const [noteOuverte, setNoteOuverte] = useState<DemandeNoteJour | null>(null);
  const [marquage, setMarquage] = useState<DemandeMarquage | null>(null);

  // Sur téléphone, la semaine est trop large : on affiche le jour.
  const vueEffective = etroit && vue === 'semaine' ? 'jour' : vue;
  const mois = vueEffective === 'mois';
  const jourCourant = indexJour(focus) > 4 ? lundiDe(ajouterJours(focus, 7)) : focus;
  const jours = vueEffective === 'semaine' ? semaine(focus) : [jourCourant];
  const couleurs = useMemo(() => couleursEleves(eleves), [eleves]);
  const du = mois ? semainesDuMois(focus)[0]![0]! : jours[0]!;
  const au = mois ? semainesDuMois(focus).at(-1)![4]! : jours[jours.length - 1]!;
  const toutes = useMemo(() => calculer(activites, du, au, seances), [activites, du, au, seances]);
  const plusieurs = ecoles.length > 1;
  const ecoleFiltree = plusieurs ? ecoles.find((e) => e.id === filtreEcole) : undefined;
  const ecoleDe = useMemo(() => (o: Occurrence) => ecoleDeOccurrence(o, eleves, ecoles), [eleves, ecoles]);
  const deLEcole = ecoleFiltree ? toutes.filter((o) => ecoleDe(o).id === ecoleFiltree.id) : toutes;
  const visibles = filtre ? deLEcole.filter((o) => o.activite.eleveId === filtre) : deLEcole;
  // Les lignes de la grille : les périodes de l'école choisie, sinon celles de toutes les écoles (heures de l'école par défaut d'abord).
  const jusqua = Math.max(0, ...visibles.map((o) => o.fin));
  const horaires = useMemo(() => horairesReference(ecoleFiltree ? [ecoleFiltree] : ecoles, jusqua), [ecoleFiltree, ecoles, jusqua]);
  const avertissements = useMemo(() => [
    ...avertissementsEcoles(toutes, eleves, ecoles, trajet),
    ...avertissementsVacances(toutes, (o) => { const e = eleves.find((x) => x.id === o.activite.eleveId); return e ? nomAffiche(e) : undefined; })
  ], [toutes, eleves, ecoles, trajet]);
  const alertes = useMemo(() => new Set(avertissements.flatMap((a) => a.cles)), [avertissements]);
  const notesDe = (date: string) => notesDuJour(notesJour, date, ecoleFiltree?.id);
  const occSelection = selection ? toutes.find((o) => o.cle === selection) ?? null : null;
  const seanceSelection = occSelection ? seanceDeOccurrence(occSelection, seances) : undefined;
  const seanceADupliquer = seanceSelection && peutDupliquer(seanceSelection) ? seanceSelection : undefined;
  /** Séance dont la fenêtre « Dupliquer pour un autre élève » est ouverte. */
  const [aDupliquer, setADupliquer] = useState<Seance | null>(null);
  const panneauOuvert = Boolean(occSelection || brouillon);
  const aujourdhui = versISO(new Date());

  const vacancesInconnues = !calendrierConnu(du) || !calendrierConnu(au);

  const elevesAffiches = useMemo(() => {
    const ids = new Set(deLEcole.map((o) => o.activite.eleveId).filter((x): x is string => Boolean(x)));
    return eleves.filter((e) => ids.has(e.id));
  }, [deLEcole, eleves]);

  /** Gestes de la grille et collages : annulables par « Annuler » ou Ctrl/⌘+Z (lot P8). */
  const appliquerAnnulable = useDefaire({ magasin, annoncer, annoncerEchec });
  /** Écrit un changement ; un échec est annoncé et renvoie `false` : l'agenda est alors resté tel quel. */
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
  const enregistrerSemaineType = async (modele: SemaineType | null) => {
    try {
      await magasin.enregistrerSemaineType(modele);
      annoncer(modele ? 'Semaine type enregistrée' : 'Semaine type supprimée');
    } catch (e) {
      // La notification passerait sous la fenêtre ; rien n'y est tapé, la fermer ne perd rien.
      setSemaineTypeOuverte(false);
      annoncerEchec(modele ? 'La semaine type n’est pas enregistrée' : 'La semaine type n’a pas pu être supprimée', e);
    }
  };
  /** Écrit les écoles et leurs horaires. Un échec s'affiche dans la fenêtre, avec les erreurs de saisie : rien n'y est perdu. */
  const enregistrerEcoles = async (liste: readonly Ecole[], minutes: number): Promise<ErreurEcole[]> => {
    let erreurs: ErreurEcole[];
    try {
      erreurs = await magasin.changerEcoles(liste, minutes);
    } catch (e) {
      return [{ ecoleId: '', message: phraseEchec('Les horaires ne sont pas enregistrés', e) }];
    }
    if (!erreurs.length) {
      setHorairesOuverts(false);
      setFiltreEcole('');
      annoncer(liste.length > 1 ? 'Écoles et horaires enregistrés' : 'Horaires enregistrés');
    }
    return erreurs;
  };
  const naviguer = (n: number) => setFocus((f) => (mois ? ajouterMois(f, n) : ajouterJours(f, vueEffective === 'jour' ? n : n * 7)));
  const fermer = () => { setSelection(null); setBrouillon(null); };
  const collage = usePressePapiers({ selection: occSelection, occurrences: toutes, appliquer: appliquerAnnulable, annoncer });
  /** Garde l'activité du panneau et le referme : la grille reste visible pour choisir le créneau. */
  const garderDuPanneau = (o: Occurrence, mode: 'copie' | 'coupe') => { collage.garder(o, mode); fermer(); };
  const nomCollage = collage.pp ? libelle(collage.pp.o.activite, nomEleveDe(eleves, collage.pp.o.activite.eleveId)) : '';

  const geste = (o: Occurrence, mode: ModeGeste, c: Cible) => {
    if (o.seanceId) return;
    if (mode === 'etirer') appliquerAnnulable(redimensionner(o, c.fin ?? o.fin), 'Durée modifiée');
    else if (mode === 'dupliquer') appliquerAnnulable(dupliquer(o, c.date, c.debut), 'Activité dupliquée');
    else appliquerAnnulable(deplacer(o, c.date, c.debut), 'Activité déplacée');
  };

  const encoder = (o: Occurrence) => {
    const existante = seanceDuCreneau(o.activite, o.date, o.debut, o.fin, seances);
    if (existante) {
      magasin.preparerSeance(existante);
      globalThis.location.hash = '/seance';
      return;
    }
    const el = eleves.find((e) => e.id === o.activite.eleveId);
    magasin.preparerSeance({
      eleveId: o.activite.eleveId ?? '', date: o.date, periodeDebut: PERIODES_AGENDA[o.debut]!.label, periodeFin: PERIODES_AGENDA[o.fin]!.label,
      matiere: o.activite.matiere ?? '', ...(o.activite.matierePrevue ? { coursRemplace: o.activite.matierePrevue } : {}), ...defautsSeance(el)
    });
    globalThis.location.hash = '/seance';
  };

  const ouvrirSeance = (o: Occurrence) => {
    const s = seances.find((x) => x.id === o.seanceId);
    if (!s) return;
    magasin.preparerSeance(s);
    globalThis.location.hash = '/seance';
  };

  /** Les notes sont relues dans le magasin au moment d'écrire : une copie tenue par l'écran effacerait un changement reçu entre-temps. */
  /**
   * Enregistre la note et ferme sa fenêtre. En cas d'échec, renvoie la phrase à montrer dans la fenêtre, qui reste ouverte
   * avec la saisie ; `null` quand la note est écrite.
   */
  const enregistrerNote = async (saisie: SaisieNoteJour): Promise<string | null> => {
    const liste = poserNoteJour(magasin.lire().notesJour, saisie);
    if (!liste) return 'La note n’est pas complète.';
    try {
      await magasin.enregistrerNotesJour(liste);
    } catch (e) {
      return phraseEchec('La note de journée n’est pas enregistrée', e);
    }
    setNoteOuverte(null);
    annoncer('Note de journée enregistrée');
    return null;
  };
  const enregistrerNoteEtMarquer = async (saisie: SaisieNoteJour, demande: DemandeMarquage): Promise<string | null> => {
    const echec = await enregistrerNote(saisie);
    if (!echec) setMarquage(demande);
    return echec;
  };
  const supprimerNote = (id: string) => {
    setNoteOuverte(null);
    void magasin.enregistrerNotesJour(retirerNoteJour(magasin.lire().notesJour, id))
      .then(() => annoncer('Note de journée supprimée'))
      .catch((e: unknown) => annoncerEchec('La note de journée n’a pas pu être supprimée', e));
  };

  /** « Je suis absent(e) » : une séance « Agent du pôle absent » par créneau d'élève, avec le motif choisi. */
  const marquerCreneaux = async (choix: ChoixMarquage) => {
    setMarquage(null);
    const nouvelles = seancesMarquees(choix.aMarquer, eleves, choix.marquage, seanceVide);
    const quoi = choix.marquage.presence === 'absent_agent' ? '« Agent du pôle absent »' : '« Cours suspendu »';
    let marques = 0;
    try {
      for (const s of nouvelles) {
        await magasin.enregistrerSeance(s);
        marques += 1;
      }
      annoncer(nouvelles.length === 1 ? `1 créneau marqué ${quoi}` : `${nouvelles.length} créneaux marqués ${quoi}`);
    } catch (e) {
      annoncerEchec(`${marques} créneau${marques > 1 ? 'x' : ''} sur ${nouvelles.length} marqué${marques > 1 ? 's' : ''} seulement`, e);
    }
  };

  /** Suppression en deux temps : le bouton ouvre une confirmation (même geste que dans le Journalier), jamais de suppression d'un seul toucher. */
  const demanderSuppression = (o: Occurrence, portee: Portee) => setASupprimer({ occ: o, portee });
  /** Série entière : les séances encodées restent au Journalier ; un seul geste n'efface jamais des semaines de travail. */
  const serieEntiere = aSupprimer?.portee === 'serie' && aSupprimer.occ.activite.repetition === 'hebdomadaire';
  const seancesLiees = aSupprimer ? seancesDuCours(aSupprimer.occ, seances) : [];
  const confirmerSuppression = async () => {
    if (!aSupprimer) return;
    const { occ, portee } = aSupprimer;
    const aRetirer = serieEntiere ? [] : seancesLiees;
    setASupprimer(null);
    fermer();
    try {
      for (const s of aRetirer) await magasin.supprimerSeance(s.id);
      // Un cours venu du Journalier n'a rien d'enregistré dans l'agenda.
      if (!occ.seanceId) await magasin.changerAgenda(supprimer(occ, portee));
      annoncer(aRetirer.length ? 'Cours et séance supprimés' : 'Activité supprimée');
    } catch (e) {
      annoncerEchec('La suppression n’a pas pu être faite en entier', e);
    }
  };

  return (
    <div className="page agenda">
      <header className="page-entete"><h1>Agenda</h1></header>

      <p className="agenda-impression-titre">
        Agenda · {mois ? titreMois(focus) : vueEffective === 'jour' ? `${nomJour(jours[0]!)} ${jourMois(jours[0]!)}` : titreSemaine(focus)}
        {filtre ? ` · ${eleves.find((e) => e.id === filtre)?.prenom ?? ''} ${eleves.find((e) => e.id === filtre)?.nom ?? ''}` : ''}
      </p>

      <div className="agenda-barre">
        <div className="agenda-nav">
          <Button onClick={() => naviguer(-1)} aria-label={mois ? 'Mois précédent' : vueEffective === 'jour' ? 'Jour précédent' : 'Semaine précédente'}>‹</Button>
          <Button onClick={() => setFocus(jourDeDepart())}>Aujourd’hui</Button>
          <Button onClick={() => naviguer(1)} aria-label={mois ? 'Mois suivant' : vueEffective === 'jour' ? 'Jour suivant' : 'Semaine suivante'}>›</Button>
        </div>
        <h2 className="agenda-titre" aria-live="polite">{mois ? titreMois(focus) : vueEffective === 'jour' ? `${nomJour(jours[0]!)} ${jourMois(jours[0]!)}` : titreSemaine(focus)}</h2>
        <span className="espace" />
        <div className="bascule" role="group" aria-label="Affichage">
          {!etroit ? <button type="button" aria-pressed={vueEffective === 'semaine'} onClick={() => setVue('semaine')}>Semaine</button> : null}
          <button type="button" aria-pressed={vueEffective === 'jour'} onClick={() => setVue('jour')}>Jour</button>
          <button type="button" aria-pressed={vueEffective === 'mois'} onClick={() => setVue('mois')}>Mois</button>
        </div>
        {plusieurs ? (
          <label className="agenda-ecole-filtre">
            <span className="sr-only">École affichée</span>
            <select className="select" aria-label="École affichée" value={ecoleFiltree?.id ?? ''} onChange={(e) => setFiltreEcole(e.target.value)}>
              <option value="">Toutes les écoles</option>
              {ecoles.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
            </select>
          </label>
        ) : null}
        <div className="agenda-outils">
          <Button variante="discret" onClick={() => setNoteOuverte({ date: jourCourant })}>Note du jour</Button>
          <Button variante="discret" onClick={() => setMarquage({ genre: 'absent_agent', du: jourCourant, au: jourCourant })}>Je suis absent(e)</Button>
          <Button variante="discret" onClick={() => setHorairesOuverts(true)}>Horaires</Button>
          <Button variante="discret" onClick={() => setSemaineTypeOuverte(true)}>Semaine type</Button>
          <Button variante="discret" onClick={() => globalThis.print()}>Imprimer</Button>
        </div>
        <Button variante="primaire" onClick={() => { setSelection(null); setBrouillon({ date: jourCourant, debut: 0, fin: 0 }); }}>Nouvelle activité</Button>
      </div>

      {vacancesInconnues ? (
        <p className="agenda-note" role="note">Les vacances scolaires de cette période ne sont pas encore dans l’application : seuls les jours fériés et les vacances d’été sont indiqués.</p>
      ) : null}

      {plusieurs && !ecoleFiltree && !mois ? (
        <p className="agenda-note" role="note">La colonne de gauche montre les heures de « {ecoleParDefaut(ecoles).nom} » ; chaque case indique l’heure réelle de l’école de l’élève.</p>
      ) : null}

      {avertissements.length ? (
        <div className="agenda-alertes" role="status">
          <strong>{avertissements.length === 1 ? 'Un point à vérifier' : `${avertissements.length} points à vérifier`}</strong>
          <ul>
            {avertissements.slice(0, 4).map((a) => <li key={a.cles.join('|')}>{a.texte}</li>)}
          </ul>
          {avertissements.length > 4 ? <small>et {avertissements.length - 4} autre{avertissements.length - 4 > 1 ? 's' : ''} dans les semaines affichées.</small> : null}
        </div>
      ) : null}

      {etroit && vueEffective === 'jour' ? (
        <div className="jours-onglets" role="group" aria-label="Jour de la semaine">
          {semaine(focus).map((j) => (
            <button key={j} type="button" aria-pressed={j === jours[0]} onClick={() => setFocus(j)}>
              {nomJour(j).slice(0, 1).toUpperCase()}<small>{Number(j.slice(8))}</small>
            </button>
          ))}
        </div>
      ) : null}

      {elevesAffiches.length ? (
        <div className="legende" role="group" aria-label="Filtrer par élève">
          {elevesAffiches.map((e) => (
            <button key={e.id} type="button" className={`c-${couleurs.get(e.id) ?? 0}`} aria-pressed={filtre === e.id} onClick={() => setFiltre(filtre === e.id ? null : e.id)}>
              <i />{e.prenom} {e.nom}
            </button>
          ))}
        </div>
      ) : null}



      {collage.pp ? <BandeauCollage pp={collage.pp} nom={nomCollage} onTerminer={collage.terminer} /> : null}

      <div className={`agenda-corps ${panneauOuvert && large ? 'avec-panneau' : ''}`}>
        {mois ? (
          <Mois jour={focus} periodes={horaires} alertes={alertes} occurrences={visibles} eleves={eleves} couleurs={couleurs} aujourdhui={aujourdhui}
            selection={occSelection?.cle ?? null} etroit={etroit}
            onSelection={(o) => { setBrouillon(null); setSelection(o.cle); }}
            onJour={(date) => { fermer(); setFocus(date); setVue('jour'); }}
            onCreer={(date) => { setSelection(null); setBrouillon({ date, debut: 0, fin: 0 }); }}
            notesDe={notesDe} onNote={(note) => setNoteOuverte({ note, date: note.du })}
            collage={collage.pp !== null} onColler={(date) => collage.collerSur({ date, debut: collage.pp?.o.debut ?? 0 })}
            onDeplacer={(o, date, copier) => (o.seanceId ? undefined : copier
              ? appliquerAnnulable(dupliquer(o, date, o.debut), 'Activité dupliquée')
              : appliquerAnnulable(deplacer(o, date, o.debut), 'Activité déplacée'))} />
        ) : (
          <Grille jours={jours} periodes={horaires} occurrences={visibles} eleves={eleves} couleurs={couleurs} aujourdhui={aujourdhui}
            selection={occSelection?.cle ?? null} ecoleDe={ecoleDe} plusieurs={plusieurs} alertes={alertes}
            onSelection={(o) => { setBrouillon(null); setSelection(o.cle); }}
            onCreer={(date, debut, fin) => { setSelection(null); setBrouillon({ date, debut, fin }); }}
            onGeste={geste} collage={collage.pp !== null} onColler={(date, debut) => collage.collerSur({ date, debut })} notesDe={notesDe} onNote={(note) => setNoteOuverte({ note, date: note.du })} />
        )}
        {occSelection?.seanceId ? (
          <PanneauSeance key={occSelection.cle} occurrence={occSelection} periodes={horaires} heures={plusieurs ? libelleHeures(heuresDe(ecoleDe(occSelection), occSelection.debut, occSelection.fin)) : undefined} eleves={eleves} seance={seanceSelection} onOuvrir={ouvrirSeance} onDupliquer={seanceADupliquer ? () => setADupliquer(seanceADupliquer) : undefined} onSupprimer={(o) => demanderSuppression(o, 'occurrence')} onFermer={fermer} />
        ) : occSelection ? (
          <Panneau key={occSelection.cle} occurrence={occSelection} ecoles={ecoles} nouveau={null} eleves={eleves}
            onChanger={(c) => appliquer(c, 'Activité enregistrée')} onFermer={fermer} onEncoder={encoder}
            onDupliquerSeance={seanceADupliquer ? () => setADupliquer(seanceADupliquer) : undefined}
            onCopier={(o) => garderDuPanneau(o, 'copie')} onCouper={(o) => garderDuPanneau(o, 'coupe')}
            onAnnuler={(o) => { void appliquer(annuler(o, o.statut !== 'annule'), o.statut === 'annule' ? 'Activité rétablie' : 'Activité annulée'); fermer(); }}
            onRealiser={(o) => { void appliquer(marquerRealisee(o, o.statut !== 'realise')); fermer(); }}
            onSupprimer={demanderSuppression} onMatiere={retenirMatiere} />
        ) : brouillon ? (
          <Panneau key={`n-${brouillon.date}-${brouillon.debut}`} occurrence={null} ecoles={ecoles} nouveau={brouillon} eleves={eleves}
            onChanger={(c) => appliquer(c, 'Activité ajoutée')} onFermer={fermer} onEncoder={encoder}
            onCopier={() => undefined} onCouper={() => undefined} onAnnuler={() => undefined} onRealiser={() => undefined} onSupprimer={() => undefined} onMatiere={retenirMatiere}
            brouillon={brouillonActivite} onSaisie={(c) => magasin.enregistrerBrouillonActivite(c)} onEffacerBrouillon={() => { void magasin.effacerBrouillonActivite(); }} />
        ) : null}
      </div>

      <p className="legende-signes" aria-label="Légende des signes">
        <span>✓ séance réalisée</span> · <span>✕ absence (séance non tenue)</span> · <span>barré et hachuré : annulé</span> · <span>fond uni : jour férié</span> · <span>fond hachuré : vacances</span>
      </p>
      {pointeurFin && !etroit ? (
        <p className="aide-gestes">
          Souris : glissez une case pour la déplacer ; avec Alt ou Ctrl (⌥ ou ⌘ sur Mac) pour la copier. Clavier : sélectionnez une case,
          Ctrl+C pour la copier ou Ctrl+X pour la déplacer, puis Ctrl+V sur le créneau sous la souris (⌘ sur Mac) ; Échap pour terminer ;
          Ctrl+Z annule le dernier déplacement, copie ou collage.
        </p>
      ) : null}

      <DupliquerSeanceDialog source={aDupliquer} eleves={eleves} onFermer={() => setADupliquer(null)}
        onDupliquer={(copie) => { magasin.preparerSeance(copie); globalThis.location.hash = '/seance'; }} />

      <SemaineTypeDialog ouvert={semaineTypeOuverte} jour={jourCourant} aujourdhui={aujourdhui} modele={semaineType} periodes={horaires}
        eleves={eleves} activites={activites} seances={seances} onFermer={() => setSemaineTypeOuverte(false)}
        onEnregistrer={(m) => { void enregistrerSemaineType(m); }}
        onAppliquer={(c, n) => { void appliquer(c, `${n} activité${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''}`); }} />

      <NoteJourDialog demande={noteOuverte} ecoles={ecoles} activites={activites} seances={seances} eleves={eleves}
        onEnregistrer={enregistrerNote} onSupprimer={(n) => supprimerNote(n.id)} onFermer={() => setNoteOuverte(null)}
        onEnregistrerEtMarquer={enregistrerNoteEtMarquer} />

      <MarquerCreneauxDialog demande={marquage} activites={activites} seances={seances} eleves={eleves} ecoles={ecoles}
        onConfirmer={(c) => { void marquerCreneaux(c); }} onFermer={() => setMarquage(null)} />

      <SuppressionCoursDialog demande={aSupprimer} eleves={eleves} seances={seancesLiees} serieEntiere={serieEntiere}
        onConfirmer={() => { void confirmerSuppression(); }} onAnnuler={() => setASupprimer(null)} />

      <HorairesDialog ouvert={horairesOuverts} ecoles={ecoles} trajet={trajet} eleves={eleves} onFermer={() => setHorairesOuverts(false)}
        onEnregistrer={enregistrerEcoles} />
    </div>
  );
}
