import { useCallback, useMemo, useState } from 'react';
import type { Aller } from '../../app/useRoute.ts';
import { peutDupliquer } from '../../domain/journalier/index.ts';
import type { SeanceDupliquee } from '../../domain/journalier/index.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import type { Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { ConfirmerAbandon } from '../../ui/ConfirmerAbandon.tsx';
import { Apercu } from './Apercu.tsx';
import { BandeauBrouillon, DupliquerSeanceOuverte, PropositionDupliquer, ReglageCompetence } from './BandeauxSeance.tsx';
import { BarreActionSeance } from './BarreActionSeance.tsx';
import { useBarreSousClavier } from './barreClavier.ts';
import { BarreEtapes } from './BarreEtapes.tsx';
import { champsEnErreur, verifier } from './brouillon.ts';
import { ConfirmationsSeance } from './ConfirmationsSeance.tsx';
import { DupliquerSeanceDialog } from './DupliquerSeanceDialog.tsx';
import { GROUPES_FONCTIONNEMENT } from './formulaires.tsx';
import { RubriquesSeance } from './RubriquesSeance.tsx';
import { useEnregistrementSeance } from './useEnregistrementSeance.ts';
import { useRubriques } from './useRubriques.ts';
import { useSaisieSeance } from './useSaisieSeance.ts';

interface PropsSeance { magasin: Magasin; onAller: Aller }

/**
 * Écran Séance. Dupliquer une séance pour un autre élève ouvre une NOUVELLE séance sur ce même écran :
 * la clé fait repartir l'écran de zéro (mode édition, brouillon, rubrique ouverte), comme une arrivée depuis l'agenda.
 */
export function SeancePage({ magasin, onAller }: PropsSeance) {
  const [cle, setCle] = useState(0);
  const ouvrirCopie = useCallback((copie: SeanceDupliquee) => {
    magasin.preparerSeance(copie);
    setCle((c) => c + 1);
    window.scrollTo({ top: 0 });
  }, [magasin]);
  return <EcranSeance key={cle} magasin={magasin} onAller={onAller} onOuvrirCopie={ouvrirCopie} />;
}

function EnteteSeance({ edition, date }: { edition: boolean; date: string }) {
  return (
    <header className="page-entete">
      <h1>{edition ? `Modifier la séance du ${dateFR(date)}` : 'Nouvelle séance'}</h1>
      <p className="page-sous-titre">{edition
        ? 'Corrigez ce qui doit l’être, puis enregistrez : vous reviendrez au Journalier.'
        : 'Remplissez la feuille comme sur le Journalier papier : la partie pédagogique, puis la partie orthopédagogique.'}</p>
    </header>
  );
}

const montrerPremiereErreur = (): void => {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>('.seance-formulaire [aria-invalid="true"]')?.focus({ preventScroll: false });
  });
};

function EcranSeance({ magasin, onAller, onOuvrirCopie }: PropsSeance & { onOuvrirCopie: (copie: SeanceDupliquee) => void }) {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const ecoles = useMagasin(magasin, (e) => e.ecoles);
  const seances = useMagasin(magasin, (e) => e.seances);
  const erreurBrouillon = useMagasin(magasin, (e) => e.erreurBrouillon);
  const saisie = useSaisieSeance(magasin);
  const { s, edition, modifie, proposition, modifier } = saisie;
  const rubriques = useRubriques(s);
  // Barre « Enregistrer » : toujours visible, cachée seulement quand le clavier virtuel est ouvert (barreClavier.ts).
  useBarreSousClavier();
  // Vrai après un essai d'enregistrement refusé : les erreurs s'affichent alors, et disparaissent d'elles-mêmes une fois corrigées.
  const [tentative, setTentative] = useState(false);
  const [feuilleOuverte, setFeuilleOuverte] = useState(false);
  const [confirmerAnnulation, setConfirmerAnnulation] = useState(false);
  /** Séance qui vient d'être enregistrée : on propose de la dupliquer jusqu'à ce que la saisie suivante commence. */
  const [enregistree, setEnregistree] = useState<Seance | null>(null);
  /** Séance dont la fenêtre « Dupliquer pour un autre élève » est ouverte. */
  const [aDupliquer, setADupliquer] = useState<Seance | null>(null);

  const eleve = eleves.find((e) => e.id === s.eleveId);
  const precedentes = useMemo(() => seances.filter((x) => x.eleveId === s.eleveId), [seances, s.eleveId]);
  /** Version enregistrée de la séance ouverte : la copie part d'elle, jamais d'une saisie en cours. */
  const enregistreeAvant = edition ? seances.find((x) => x.id === s.id) : undefined;

  const maj = useCallback((patch: Partial<Seance>) => {
    modifier(patch);
    setTentative(false);
    setEnregistree(null);
  }, [modifier]);

  const enregistrement = useEnregistrementSeance({
    magasin, s, edition, eleves, seances, onAller,
    /** Montre les erreurs et amène le focus sur le premier champ en erreur (rubrique 1 d'abord, ouverte si besoin). */
    onRefus: () => {
      setTentative(true);
      if (Object.keys(champsEnErreur(s)).length === 0) return;
      rubriques.ouvrirPremiere();
      montrerPremiereErreur();
    },
    onEnregistree: (suivante, copiable) => {
      saisie.commencer(suivante);
      setEnregistree(copiable);
      rubriques.ouvrirPremiere();
      window.scrollTo({ top: 0 });
    }
  });

  const quitter = () => onAller('journalier', { eleve: s.eleveId });
  /** Annuler la modification d'une séance : on ne demande que si quelque chose a été changé. */
  const annuler = () => { if (modifie) setConfirmerAnnulation(true); else quitter(); };

  return (
    <div className="page seance">
      <EnteteSeance edition={edition} date={s.date} />
      {proposition ? <BandeauBrouillon proposition={proposition} onReprendre={saisie.reprendre} onRepartir={saisie.repartir} /> : null}
      {enregistreeAvant && peutDupliquer(enregistreeAvant) ? <DupliquerSeanceOuverte modifie={modifie} onDupliquer={() => setADupliquer(enregistreeAvant)} /> : null}
      {enregistree ? <PropositionDupliquer onDupliquer={() => setADupliquer(enregistree)} onRefuser={() => setEnregistree(null)} /> : null}
      {erreurBrouillon ? <p className="field-hint" role="alert">Votre saisie n’a pas pu être gardée sur cet appareil : {erreurBrouillon}</p> : null}
      <ReglageCompetence masquee={rubriques.competenceMasquee} onBasculer={rubriques.basculerCompetence} />

      <BarreEtapes etapes={rubriques.visibles} etats={rubriques.visibles.map((e) => e.etat)} ouvert={rubriques.ouvert} progression={rubriques.progression} onAller={rubriques.aller}
        groupes={rubriques.visibles[rubriques.ouvert]?.court === 'Fonctionnement' ? GROUPES_FONCTIONNEMENT : []} />
      <div className="seance-colonnes">
        <RubriquesSeance s={s} maj={maj} eleve={eleve} eleves={eleves} ecoles={ecoles} erreurs={tentative ? champsEnErreur(s) : {}}
          visibles={rubriques.visibles} ouvert={rubriques.ouvert} onAller={rubriques.aller} onBascule={rubriques.basculer} />
        <Apercu seance={s} eleve={eleve} precedentes={precedentes} tiroirOuvert={feuilleOuverte} onFermer={() => setFeuilleOuverte(false)} />
      </div>
      <BarreActionSeance s={s} edition={edition} raisons={tentative ? verifier(s).raisons : []} feuilleOuverte={feuilleOuverte}
        onFeuille={() => setFeuilleOuverte((v) => !v)} onAnnuler={annuler} onEnregistrer={() => { void enregistrement.enregistrer(); }} />

      <ConfirmationsSeance enregistrement={enregistrement} eleve={eleve} />
      <DupliquerSeanceDialog source={aDupliquer} eleves={eleves} onFermer={() => setADupliquer(null)} onDupliquer={onOuvrirCopie} />
      <ConfirmerAbandon ouvert={confirmerAnnulation} perte="Les changements faits à cette séance ne sont pas enregistrés." onContinuer={() => setConfirmerAnnulation(false)} onAbandonner={quitter} />
    </div>
  );
}
