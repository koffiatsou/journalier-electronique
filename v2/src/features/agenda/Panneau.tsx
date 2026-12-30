import { useRef } from 'react';
import { jourComplet, libelle } from '../../domain/agenda/index.ts';
import type { Changement, Ecole, Occurrence, Portee } from '../../domain/agenda/index.ts';
import type { BrouillonFormulaire, ChampsActivite } from '../../domain/brouillons/index.ts';
import type { Eleve } from '../../domain/types.ts';
import { BrouillonRetrouve } from '../../ui/BrouillonRetrouve.tsx';
import { Button } from '../../ui/Button.tsx';
import { ConfirmerAbandon } from '../../ui/ConfirmerAbandon.tsx';
import { Field, Input, Textarea } from '../../ui/Field.tsx';
import { useTiroir } from '../../ui/useTiroir.ts';
import { AnnulerOuSupprimer } from './AnnulerOuSupprimer.tsx';
import { ChampEcole, ChampMatiere, ChampsEleve, ChampsHoraire, ChampsRepetition, ChoixCouleur, ChoixType } from './ChampsActivite.tsx';
import { useSaisieActivite } from './useSaisieActivite.ts';

export interface Brouillon { date: string; debut: number; fin: number }

export interface PropsPanneau {
  occurrence: Occurrence | null;
  ecoles: readonly Ecole[];
  nouveau: Brouillon | null;
  eleves: Eleve[];
  /** Résout `true` quand le changement est écrit ; `false` après un échec (déjà annoncé) : le panneau reste alors ouvert avec la saisie. */
  onChanger: (c: Changement) => Promise<boolean>;
  onFermer: () => void;
  onEncoder: (o: Occurrence) => void;
  /** Cours dont la séance est encodée : ouvre la fenêtre « Dupliquer pour un autre élève ». Absent : pas de séance à dupliquer. */
  onDupliquerSeance?: (() => void) | undefined;
  /** Garde l'activité pour la coller ailleurs : copie (plusieurs fois) ou déplacement (une fois). */
  onCopier: (o: Occurrence) => void;
  onCouper: (o: Occurrence) => void;
  onAnnuler: (o: Occurrence) => void;
  onRealiser: (o: Occurrence) => void;
  onSupprimer: (o: Occurrence, portee: Portee) => void;
  /** Matière ajoutée ou changée pour un élève du dossier : à garder dans ses matières. */
  onMatiere: (eleveId: string, matiere: string) => void;
  /** Nouvelle activité seulement : brouillon retrouvé (proposé, jamais appliqué sans accord), garde de la saisie, effacement. */
  brouillon?: BrouillonFormulaire<ChampsActivite> | null;
  onSaisie?: (c: ChampsActivite) => void;
  onEffacerBrouillon?: () => void;
}

const ETATS: Record<Occurrence['statut'], string> = { annule: 'Annulé', realise: 'Réalisé', prevu: 'Prévu' };

/** Haut du panneau d'une activité existante : encoder, annuler ou supprimer, date et état. */
function ActionsOccurrence({ occurrence: o, repetee, onEncoder, onDupliquerSeance, onAnnuler, onSupprimer }:
  Pick<PropsPanneau, 'onEncoder' | 'onDupliquerSeance' | 'onAnnuler' | 'onSupprimer'> & { occurrence: Occurrence; repetee: boolean }) {
  return (
    <>
      {o.activite.type === 'eleve' && o.statut !== 'annule' ? (
        <div className="actions encoder-haut">
          <Button variante="primaire" onClick={() => onEncoder(o)}>{o.statut === 'realise' ? 'Ouvrir la séance' : 'Encoder la séance'}</Button>
          {onDupliquerSeance ? <Button onClick={onDupliquerSeance}>Dupliquer pour un autre élève</Button> : null}
        </div>
      ) : null}
      <div className="actions">
        <AnnulerOuSupprimer occurrence={o} serie={repetee} onAnnuler={onAnnuler} onSupprimer={onSupprimer} />
      </div>
      <p className="liste-detail">{jourComplet(o.date)} · {ETATS[o.statut]}</p>
    </>
  );
}

function ChoixPortee({ portee, onPortee }: { portee: Portee; onPortee: (p: Portee) => void }) {
  return (
    <fieldset className="portee">
      <legend>Cette activité se répète chaque semaine : appliquer à…</legend>
      <label><input type="radio" name="portee" checked={portee === 'occurrence'} onChange={() => onPortee('occurrence')} /> cette date seulement</label>
      <label><input type="radio" name="portee" checked={portee === 'serie'} onChange={() => onPortee('serie')} /> toute la série</label>
    </fieldset>
  );
}

function libelleEnregistrer(occurrence: Occurrence | null, portee: Portee): string {
  if (!occurrence) return 'Ajouter à l’agenda';
  if (occurrence.activite.repetition !== 'hebdomadaire') return 'Enregistrer';
  return portee === 'serie' ? 'Enregistrer toute la série' : 'Enregistrer cette date';
}

interface PropsBas extends Pick<PropsPanneau, 'occurrence' | 'onRealiser' | 'onCopier' | 'onCouper'> {
  portee: Portee;
  /** Pourquoi on ne peut pas encore enregistrer. */
  raison: string | undefined;
  onEnregistrer: () => void;
}

/** Bas du panneau : enregistrer (barre collée), marquer réalisé, copier et déplacer. */
function ActionsBas({ occurrence: o, portee, raison, onEnregistrer, onRealiser, onCopier, onCouper }: PropsBas) {
  return (
    <>
      <div className="actions barre-fixe">
        <Button variante="primaire" raison={raison} onClick={onEnregistrer}>{libelleEnregistrer(o, portee)}</Button>
        {o && o.activite.type !== 'eleve' && o.statut !== 'annule' ? (
          <Button onClick={() => onRealiser(o)}>{o.statut === 'realise' ? 'Remettre à prévu' : 'Marquer réalisé'}</Button>
        ) : null}
      </div>
      {o ? (
        <div className="actions">
          <Button onClick={() => onCopier(o)}>Copier</Button>
          <Button onClick={() => onCouper(o)}>Déplacer</Button>
        </div>
      ) : null}
    </>
  );
}

type Formulaire = ReturnType<typeof useSaisieActivite>;

/** Tous les champs de l'activité, du type à la couleur. */
function ChampsPanneau({ formulaire, occurrence, eleves, ecoles }: Pick<PropsPanneau, 'occurrence' | 'eleves' | 'ecoles'> & { formulaire: Formulaire }) {
  const { saisie, maj, eleve, ecole, base } = formulaire;
  const pourEleve = saisie.type === 'eleve';
  const plusieurs = ecoles.length > 1;
  return (
    <>
      <ChoixType saisie={saisie} maj={maj} />
      {pourEleve ? (
        <ChampsEleve saisie={saisie} maj={maj} eleves={eleves} ecole={ecole} plusieurs={plusieurs}>
          <ChampMatiere saisie={saisie} maj={maj} eleve={eleve} occurrence={occurrence} repetitionDeBase={base.repetition} />
        </ChampsEleve>
      ) : null}
      {!pourEleve && plusieurs ? <ChampEcole saisie={saisie} maj={maj} ecoles={ecoles} /> : null}
      <Field label={pourEleve ? 'Précision' : 'Titre'} optionnel={pourEleve}>
        {(id) => (
          <Input id={id} value={saisie.titre} onChange={(e) => maj({ titre: e.target.value })}
            placeholder={pourEleve ? 'Ex. : remédiation fractions' : 'Ex. : concertation avec la titulaire'} />
        )}
      </Field>
      <ChampsHoraire saisie={saisie} maj={maj} ecole={ecole} />
      <ChampsRepetition saisie={saisie} maj={maj} />
      <Field label="Note" optionnel>{(id) => <Textarea id={id} value={saisie.note} onChange={(e) => maj({ note: e.target.value })} rows={2} />}</Field>
      <ChoixCouleur saisie={saisie} maj={maj} />
    </>
  );
}

/** Panneau d'une activité : création et modification, sans fenêtre modale. */
export function Panneau(props: PropsPanneau) {
  const { occurrence, ecoles, eleves, onFermer, onEffacerBrouillon } = props;
  const formulaire = useSaisieActivite(props);
  const { base, eleve, brouillon, fermer } = formulaire;
  const racine = useRef<HTMLElement>(null);
  const recouvre = useTiroir(racine, { actif: true, onFermer: fermer });
  const repetee = occurrence?.activite.repetition === 'hebdomadaire' && !formulaire.remplacement;
  const nom = eleve ? `${eleve.prenom} ${eleve.nom}` : undefined;
  const abandonner = () => {
    onEffacerBrouillon?.();
    onFermer();
  };
  return (
    <section ref={racine} className="panneau feuille-bas" aria-label={occurrence ? 'Modifier l’activité' : 'Nouvelle activité'}
      {...(recouvre ? { role: 'dialog', 'aria-modal': true } : {})}>
      <div className="en-tete">
        <h2>{occurrence ? libelle(base, nom) : 'Nouvelle activité'}</h2>
        <Button onClick={fermer} aria-label="Fermer le panneau">Fermer</Button>
      </div>
      {brouillon.proposition ? (
        <BrouillonRetrouve quoi="Une activité" enregistreLe={brouillon.proposition.enregistreLe} onReprendre={brouillon.reprendre} onRepartir={brouillon.repartir} />
      ) : null}
      {occurrence ? <ActionsOccurrence {...props} occurrence={occurrence} repetee={repetee} /> : null}
      <ChampsPanneau formulaire={formulaire} occurrence={occurrence} eleves={eleves} ecoles={ecoles} />
      {repetee ? <ChoixPortee portee={formulaire.portee} onPortee={formulaire.setPortee} /> : null}
      <ActionsBas {...props} portee={formulaire.porteeEffective} raison={formulaire.raison} onEnregistrer={() => { void formulaire.enregistrer(); }} />
      <ConfirmerAbandon ouvert={formulaire.abandonDemande} perte="Les changements faits dans ce panneau ne sont pas enregistrés."
        onContinuer={formulaire.continuer} onAbandonner={abandonner} />
    </section>
  );
}
