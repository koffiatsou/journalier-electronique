import type { Annee, EntreeReferentiel } from './types.ts';

/** Une compétence rédigée pour une section d'un manuel : son type (Connaître, Appliquer, Transférer) et sa phrase. */
export interface CompetenceDeManuel {
  t: EntreeReferentiel['t'];
  a: string;
}

export interface SectionDeManuel {
  titre: string;
  page: number;
  /** Le référentiel officiel ne contient pas cette notion (PGCD, division euclidienne…) : les compétences sont rédigées sans équivalent officiel. */
  horsReferentiel?: boolean;
  competences: CompetenceDeManuel[];
}

export interface ChapitreDeManuel {
  titre: string;
  /** Ce que l'élève sait faire à la fin du chapitre, en une phrase : affiché à côté du titre du chapitre. */
  competence: string;
  sections: SectionDeManuel[];
}

export interface AnneeDeManuel {
  annee: Annee;
  /** Nom de la classe dans le manuel (« 2e »). */
  classe: string;
  chapitres: ChapitreDeManuel[];
}

/** Chapitrage d'un manuel, avec les compétences rédigées pour chaque section (voir `src/data/referentiel/manuel-*.json`). */
export interface ManuelBrut {
  manuel: string;
  matiere: string;
  source: string;
  annees: AnneeDeManuel[];
}

/**
 * Transforme le chapitrage d'un manuel en lignes du référentiel, que le moteur traite comme les autres :
 * - `i` = titre de la section et `u` = titre du chapitre : l'objectif d'un enseignant reprend ces titres, ils servent à retrouver la section ;
 * - `sq` = « Croc’Math 2e · Autour de la divisibilité » : le moteur le nomme et range ses pistes en Connaître → Appliquer → Transférer ;
 * - `cd` = compétence du chapitre, affichée après le titre ;
 * - `f` = « MAN » : toujours en vigueur, jamais confondu avec le texte officiel (`r` le dit).
 */
export function entreesDuManuel(manuel: ManuelBrut): EntreeReferentiel[] {
  const lignes: EntreeReferentiel[] = [];
  for (const annee of manuel.annees) {
    const origine = `${manuel.manuel} ${annee.classe}`;
    for (const chapitre of annee.chapitres) {
      for (const section of chapitre.sections) {
        for (const competence of section.competences) {
          lignes.push({
            m: manuel.matiere,
            n: annee.annee,
            f: 'MAN',
            t: competence.t,
            u: chapitre.titre,
            i: section.titre,
            a: competence.a,
            p: section.page,
            r: `${origine} (compétences rédigées d’après le manuel)`,
            sq: `${origine} · ${chapitre.titre}`,
            cd: chapitre.competence
          });
        }
      }
    }
  }
  return lignes;
}

/** Au-delà de ce nombre de pages après la dernière section d'une année, une page n'est plus rattachée à rien (fin du volume). */
const PAGES_APRES_DERNIERE_SECTION = 25;

/** Où se trouve une page du manuel : le chapitre et la section qui la contiennent. */
export interface PlaceDansLeManuel {
  chapitre: string;
  section: string;
}

/** Nom comparé sans distinguer l'apostrophe droite de la courbe ni les majuscules (« Croc'Math 2e » = « Croc’Math 2e »). */
const nomCompare = (s: string): string => s.replace(/['’]/g, '’').trim().toLowerCase();

/**
 * La section qui contient une page : la dernière section qui commence à cette page ou avant, dans l'année nommée par
 * `nomManuel` (« Croc’Math 2e »). `null` si le manuel ou l'année ne correspond pas, ou si la page est hors des sections.
 */
export function placeDeLaPage(manuel: ManuelBrut, nomManuel: string, page: number): PlaceDansLeManuel | null {
  const annee = manuel.annees.find((a) => nomCompare(`${manuel.manuel} ${a.classe}`) === nomCompare(nomManuel));
  if (!annee || !Number.isInteger(page) || page <= 0) return null;
  let place: PlaceDansLeManuel | null = null;
  let derniere = 0;
  for (const chapitre of annee.chapitres) {
    for (const section of chapitre.sections) {
      if (section.page <= page && section.page >= derniere) {
        place = { chapitre: chapitre.titre, section: section.titre };
        derniere = section.page;
      }
    }
  }
  return place && page - derniere <= PAGES_APRES_DERNIERE_SECTION ? place : null;
}
