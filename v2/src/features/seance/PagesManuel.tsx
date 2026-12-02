import { useEffect, useState } from 'react';
import { manuelDuDossier, referenceManuel } from '../../domain/eleves/index.ts';
import { placeDeLaPage } from '../../domain/referentiel/index.ts';
import type { PlaceDansLeManuel } from '../../domain/referentiel/index.ts';
import { chapitrageDuManuel } from '../../domain/referentiel/charger.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { Field, Input } from '../../ui/Field.tsx';

interface Props {
  s: Seance;
  maj: (patch: Partial<Seance>) => void;
  eleve: Eleve | undefined;
}

/** Première page citée (« 42-43 » → 42) ; `null` sans nombre. */
function premierePage(pages: string): number | null {
  const m = /\d+/.exec(pages);
  return m ? Number(m[0]) : null;
}

/** Ce que la page apprend du chapitrage : la section trouvée, ou l'erreur de lecture (jamais tue). */
type Lecture = { place: PlaceDansLeManuel | null; erreur: string };

/** La section du manuel qui contient la première page saisie, lue à la demande dans le chapitrage. */
function usePlace(manuel: string, pages: string): Lecture {
  const [lecture, setLecture] = useState<Lecture>({ place: null, erreur: '' });
  const page = premierePage(pages);
  useEffect(() => {
    let actif = true;
    if (!manuel || page === null) { setLecture({ place: null, erreur: '' }); return; }
    chapitrageDuManuel(manuel)
      .then((chapitrage) => { if (actif) setLecture({ place: chapitrage ? placeDeLaPage(chapitrage, manuel, page) : null, erreur: '' }); })
      .catch((e: unknown) => { if (actif) setLecture({ place: null, erreur: `Le chapitrage du manuel n’a pas pu être lu : ${e instanceof Error ? e.message : String(e)}` }); });
    return () => { actif = false; };
  }, [manuel, page]);
  return lecture;
}

/**
 * Case « Page(s) » d'une séance, quand le cours a un manuel au dossier (ou quand la séance a déjà des pages).
 * Avec un chapitrage connu (Croc’Math), la page retrouve sa section : un geste la reprend comme objectif de la leçon,
 * et les pistes de compétences du manuel suivent.
 */
export function PagesManuel({ s, maj, eleve }: Props) {
  const manuel = s.manuel?.trim() || manuelDuDossier(eleve, s.matiere);
  const pages = s.pagesManuel ?? '';
  const { place, erreur } = usePlace(manuel, pages);
  if (!manuel && !pages) return null;
  const coteach = s.presence === 'absent_eleve_coteach';
  const texteVide = coteach ? !s.contenuClasse.trim() : !s.objectifLecon.trim();
  const aide = manuel
    ? `Manuel du cours : ${manuel}. Le Journalier écrit « (${referenceManuel(manuel, '42-43')}) ».`
    : 'Le Journalier écrit « (p. 42-43) ».';
  return (
    <div className="pages-manuel">
      <Field label="Page(s)" optionnel aide={aide}>
        {(id, champ) => <Input id={id} {...champ} value={pages} inputMode="text" placeholder="42-43" onChange={(e) => maj({ pagesManuel: e.target.value })} />}
      </Field>
      {place ? (
        <div className="pages-manuel-place" aria-live="polite">
          <p className="field-hint">Page {premierePage(pages)} : « {place.section} », chapitre « {place.chapitre} ».</p>
          {texteVide ? (
            <Button onClick={() => maj(coteach ? { contenuClasse: place.section } : { objectifLecon: place.section })}>
              {coteach ? 'Reprendre ce titre comme contenu vu en classe' : 'Reprendre ce titre comme objectif de la leçon'}
            </Button>
          ) : null}
        </div>
      ) : null}
      {erreur ? <p className="field-erreur" role="alert">{erreur}</p> : null}
    </div>
  );
}
