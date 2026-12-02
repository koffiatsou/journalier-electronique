import type { Jeu } from './contexte.ts';
import { entreesDuManuel } from './manuel.ts';
import type { ManuelBrut } from './manuel.ts';
import { IndexReferentiel } from './moteur.ts';
import type { EntreeReferentiel } from './types.ts';

const memoire = new Map<Jeu, Promise<IndexReferentiel>>();

/** Charge à la demande (un fichier par matière, jamais dans le bundle principal) et garde l'index en mémoire. */
export function indexDe(jeu: Jeu): Promise<IndexReferentiel> {
  let p = memoire.get(jeu);
  if (!p) {
    p = lire(jeu).then((e) => new IndexReferentiel(e));
    memoire.set(jeu, p);
  }
  return p;
}

async function lire(jeu: Jeu): Promise<EntreeReferentiel[]> {
  switch (jeu) {
    case 'mathematiques': {
      const [officiel, manuel] = await Promise.all([import('../../data/referentiel/mathematiques.json'), import('../../data/referentiel/manuel-croc-math.json')]);
      return [...(officiel.default as EntreeReferentiel[]), ...entreesDuManuel(manuel.default as ManuelBrut)];
    }
    case 'francais': return (await import('../../data/referentiel/francais.json')).default as EntreeReferentiel[];
    case 'sciences': return (await import('../../data/referentiel/sciences.json')).default as EntreeReferentiel[];
    case 'histoire-geographie': return (await import('../../data/referentiel/histoire-geographie.json')).default as EntreeReferentiel[];
    case 'technique': return (await import('../../data/referentiel/technique.json')).default as EntreeReferentiel[];
    case 'education-physique': return (await import('../../data/referentiel/education-physique.json')).default as EntreeReferentiel[];
    case 'arts': return (await import('../../data/referentiel/arts.json')).default as EntreeReferentiel[];
    case 'philosophie': return (await import('../../data/referentiel/philosophie.json')).default as EntreeReferentiel[];
    case 'langues-anciennes': return (await import('../../data/referentiel/langues-anciennes.json')).default as EntreeReferentiel[];
    case 'economie': return (await import('../../data/referentiel/economie.json')).default as EntreeReferentiel[];
    case 'langues': return (await import('../../data/referentiel/langues.json')).default as EntreeReferentiel[];
  }
}

/**
 * Chapitrage d'un manuel connu, chargé à la demande (jamais dans le bundle principal) ; `null` si l'application ne le connaît pas.
 * Seul Croc’Math a aujourd'hui un chapitrage avec les pages.
 */
export async function chapitrageDuManuel(nomManuel: string): Promise<ManuelBrut | null> {
  if (!/^croc['’]math/i.test(nomManuel.trim())) return null;
  return (await import('../../data/referentiel/manuel-croc-math.json')).default as ManuelBrut;
}
