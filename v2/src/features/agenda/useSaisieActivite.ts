import { useEffect, useMemo, useRef, useState } from 'react';
import { creer, ecoleDeEleve, ecoleParDefaut } from '../../domain/agenda/index.ts';
import type { Activite, Changement, Portee } from '../../domain/agenda/index.ts';
import { activiteSaisie } from '../../domain/brouillons/index.ts';
import type { ChampsActivite } from '../../domain/brouillons/index.ts';
import type { PropsPanneau } from './Panneau.tsx';
import { champsDuBrouillon, changementDeLaSaisie, estRemplacement, raisonInvalide, saisieDepuis } from './saisieActivite.ts';
import type { SaisieActivite } from './saisieActivite.ts';

type Options = Pick<PropsPanneau, 'occurrence' | 'nouveau' | 'eleves' | 'ecoles' | 'onChanger' | 'onFermer' | 'onMatiere' | 'brouillon' | 'onSaisie' | 'onEffacerBrouillon'>;

/**
 * Brouillon d'une nouvelle activité : on garde la saisie, jamais avant la première frappe ni avant la réponse à la
 * proposition de reprise.
 */
function useBrouillonActivite(saisie: SaisieActivite, reprendreSaisie: (c: ChampsActivite) => void, { occurrence, brouillon = null, onSaisie, onEffacerBrouillon }: Options) {
  const [proposition, setProposition] = useState(brouillon);
  const ouverture = useRef(true);
  const empreinte = JSON.stringify(saisie);
  useEffect(() => {
    if (ouverture.current) {
      ouverture.current = false;
      return;
    }
    if (occurrence || proposition || !onSaisie) return;
    const champs = champsDuBrouillon(saisie);
    if (activiteSaisie(champs)) onSaisie(champs);
  }, [empreinte]); // eslint-disable-line react-hooks/exhaustive-deps
  const reprendre = () => {
    if (proposition) reprendreSaisie(proposition.donnees);
    setProposition(null);
  };
  const repartir = () => {
    onEffacerBrouillon?.();
    setProposition(null);
  };
  return { proposition, reprendre, repartir };
}

/** Écrit un changement à la fois : un second toucher créerait une deuxième activité. */
function useEcritureUnique(onChanger: (c: Changement) => Promise<boolean>) {
  const enCours = useRef(false);
  return async (c: Changement): Promise<boolean> => {
    if (enCours.current) return false;
    enCours.current = true;
    try {
      return await onChanger(c);
    } finally {
      enCours.current = false;
    }
  };
}

/** Saisie du panneau d'une activité : champs, brouillon, vérification, enregistrement et fermeture. */
export function useSaisieActivite(options: Options) {
  const { occurrence, nouveau, eleves, ecoles, onChanger, onFermer, onMatiere, onEffacerBrouillon } = options;
  const activite = occurrence?.activite ?? null;
  const base = useMemo<Activite>(
    () => activite ?? creer({ type: 'eleve', date: nouveau?.date ?? '', debut: nouveau?.debut ?? 0, fin: nouveau?.fin ?? 0 }),
    [activite, nouveau]
  );
  const [saisie, setSaisie] = useState(() => saisieDepuis(base, occurrence));
  const maj = (champs: Partial<SaisieActivite>) => setSaisie((s) => ({ ...s, ...champs }));
  const [portee, setPortee] = useState<Portee>('occurrence');
  const brouillon = useBrouillonActivite(saisie, (c) => maj({ ...c, eleveId: eleves.some((e) => e.id === c.eleveId) ? c.eleveId : '' }), options);

  const eleve = eleves.find((e) => e.id === saisie.eleveId);
  // Les heures affichées sont celles de l'école de l'élève (ou de l'école choisie pour une autre activité).
  const ecole = saisie.type === 'eleve' ? ecoleDeEleve(eleve, ecoles) : (ecoles.find((e) => e.id === saisie.ecoleId) ?? ecoleParDefaut(ecoles));
  const remplacement = estRemplacement(saisie);
  const porteeEffective: Portee = remplacement ? 'occurrence' : portee;
  const raison = raisonInvalide(saisie);

  // Quitter sans enregistrer : on ne demande que si quelque chose a changé depuis l'ouverture.
  const empreinte = JSON.stringify(saisie);
  const empreinteInitiale = useRef(empreinte);
  const [abandonDemande, setAbandonDemande] = useState(false);
  const fermer = () => {
    if (empreinte !== empreinteInitiale.current) setAbandonDemande(true);
    else onFermer();
  };

  const ecrire = useEcritureUnique(onChanger);
  const enregistrer = async () => {
    if (raison) return;
    if (!(await ecrire(changementDeLaSaisie(saisie, ecole, occurrence, porteeEffective)))) return;
    const matiereChangee = saisie.matiere.trim() !== (base.matiere ?? '') || saisie.eleveId !== (base.eleveId ?? '');
    if (saisie.type === 'eleve' && saisie.eleveId && matiereChangee) onMatiere(saisie.eleveId, saisie.matiere);
    onEffacerBrouillon?.();
    onFermer();
  };

  return {
    base, saisie, maj, eleve, ecole, remplacement, portee, setPortee, porteeEffective, raison, brouillon, enregistrer, fermer,
    abandonDemande, continuer: () => setAbandonDemande(false)
  };
}
