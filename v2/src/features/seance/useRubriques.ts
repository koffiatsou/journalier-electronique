import { useEffect, useState } from 'react';
import type { Seance } from '../../domain/types.ts';
import { competenceMasqueeEnregistree, retenirCompetenceMasquee } from '../../ui/competenceMasquee.ts';
import { aCompetenceSaisie, etatsEtapes, INDEX_COMPETENCE, progression, resumesEtapes } from './brouillon.ts';
import { annulerCorrection, attendreFinRepli, programmerCorrection } from './defilement.ts';

/** `zone` : bleu = partie pédagogique (1 et 2), vert-bleu = partie orthopédagogique (3, 4 et 5) ; `court` : nom dans la barre d'étapes. */
const ETAPES = [
  { titre: 'Créneau et partie pédagogique', court: 'Créneau', zone: 'peda' },
  { titre: 'Compétence travaillée', court: 'Compétence', zone: 'peda' },
  { titre: 'Fonctionnement observé', court: 'Fonctionnement', zone: 'ortho' },
  { titre: 'Ce qui a aidé', court: 'Ce qui a aidé', zone: 'ortho' },
  { titre: 'Suite', court: 'Suite', zone: 'ortho' }
] as const;

/** Rubriques affichées, dans l'ordre. `origine` : leur place parmi les cinq, que gardent les tableaux de `brouillon.ts`. */
export function rubriquesVisibles(s: Seance, competenceMasquee: boolean) {
  const etats = etatsEtapes(s, competenceMasquee);
  const resumes = resumesEtapes(s, competenceMasquee);
  return ETAPES
    .map((e, origine) => ({ ...e, origine, etat: etats[origine] ?? 'vide', resume: resumes[origine] ?? null }))
    .filter((e) => !(competenceMasquee && e.origine === INDEX_COMPETENCE));
}

export type Rubrique = ReturnType<typeof rubriquesVisibles>[number];

const reduireMouvement = (): boolean => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const viserEtape = (i: number, behavior: ScrollBehavior): void => {
  document.getElementById(`etape-${i + 1}`)?.scrollIntoView({ block: 'start', behavior });
};

/** Rubriques de la feuille : lesquelles sont affichées, laquelle est ouverte, et le défilement de l'une à l'autre. */
export function useRubriques(s: Seance) {
  const [ouvert, setOuvert] = useState(0);
  const [competenceMasquee, setCompetenceMasquee] = useState(competenceMasqueeEnregistree);
  /** Rubrique Compétence cachée au choix de la personne ; jamais quand la séance contient déjà une compétence (aucune donnée cachée). */
  const masquer = competenceMasquee && !aCompetenceSaisie(s);
  const basculerCompetence = () => {
    retenirCompetenceMasquee(!competenceMasquee);
    setCompetenceMasquee(!competenceMasquee);
    setOuvert(0);
  };

  /** Seconde visée en attente : annulée dès qu'une autre navigation commence (sinon elle tirerait la page vers une ancienne rubrique). */
  useEffect(() => annulerCorrection, []);

  const aller = (i: number) => {
    annulerCorrection();
    // Une rubrique ouverte AU-DESSUS de la cible se referme : on attend la fin du repli, sinon la cible bouge pendant le défilement.
    const precedente = ouvert >= 0 && ouvert < i ? document.getElementById(`etape-corps-${ouvert + 1}`) : null;
    setOuvert(i);
    void attendreFinRepli(precedente).then(() => {
      requestAnimationFrame(() => {
        viserEtape(i, reduireMouvement() ? 'auto' : 'smooth');
        // Sur une machine chargée (WebKit sur la CI), le repli peut ne pas être fini quand la position est calculée : la cible
        // remonte ensuite et le titre se retrouve hors de l'écran. Une seconde visée, sans animation, rattrape l'écart ;
        // si la position est déjà bonne, elle ne change rien.
        programmerCorrection(() => viserEtape(i, 'auto'));
      });
    });
  };

  return {
    ouvert, competenceMasquee, basculerCompetence, aller,
    visibles: rubriquesVisibles(s, masquer),
    progression: progression(s, masquer),
    ouvrirPremiere: () => setOuvert(0),
    basculer: (i: number) => { if (ouvert === i) setOuvert(-1); else aller(i); }
  };
}
