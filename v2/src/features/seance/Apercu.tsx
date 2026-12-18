import { useMemo, useRef } from 'react';
import type { Eleve, Seance } from '../../domain/types.ts';
import { enseignantDeSeance, fixerManuel } from '../../domain/eleves/index.ts';
import { construireBloc } from '../../domain/redaction/index.ts';
import { IconeFeuille } from '../../ui/icons.tsx';
import { useTiroir } from '../../ui/useTiroir.ts';
import { texteLigne } from '../../ui/LigneEvolution.tsx';
import { TexteRedige } from '../../ui/TexteRedige.tsx';

const dateFr = (iso: string): string => iso.split('-').reverse().join('/');

/** Points notés au moins deux fois lors des séances précédentes (les plus fréquents d'abord, trois au plus). */
function frequents(seance: Seance, precedentes: readonly Seance[]): string[] {
  const compte = new Map<string, number>();
  for (const x of precedentes) {
    if (x.id === seance.id) continue;
    for (const nom of new Set([...x.observations.map((o) => o.texte), ...x.aides.map((a) => a.nom)])) {
      compte.set(nom, (compte.get(nom) ?? 0) + 1);
    }
  }
  return [...compte].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).slice(0, 3).map(([nom]) => nom);
}

/** Dernière séance déjà enregistrée avec cet élève, avant celle en cours. */
function rappel(seance: Seance, precedentes: readonly Seance[]) {
  const derniere = [...precedentes]
    .filter((x) => x.id !== seance.id && x.date <= seance.date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.creeLe.localeCompare(a.creeLe))[0];
  if (!derniere) return null;
  const prevu = derniere.suite.objectif.trim();
  const utiles = derniere.aides.filter((a) => a.effet === 2).map((a) => a.nom);
  if (!prevu && !utiles.length) return null;
  return { date: dateFr(derniere.date), matiere: derniere.matiere, prevu, utiles };
}

interface Props {
  seance: Seance;
  eleve: Eleve | undefined;
  precedentes: readonly Seance[];
  /** Petit écran : la feuille est un tiroir au-dessus de la barre d'action. */
  tiroirOuvert: boolean;
  onFermer: () => void;
}

/** Feuille du Journalier, mise à jour pendant la saisie : ce que contiendra le document Word. */
export function Apercu({ seance, eleve, precedentes, tiroirOuvert, onFermer }: Props) {
  const bloc = useMemo(
    // Le manuel du dossier est montré comme il sera noté à l'enregistrement.
    () => construireBloc(fixerManuel(seance, eleve), { titulaire: enseignantDeSeance(seance, eleve), precedentes }),
    [seance, eleve, precedentes]
  );
  const dernier = useMemo(() => rappel(seance, precedentes), [seance, precedentes]);
  const souvent = useMemo(() => frequents(seance, precedentes), [seance, precedentes]);
  const vide = (v: string) => v || '—';
  const ref = useRef<HTMLElement>(null);
  const recouvre = useTiroir(ref, { actif: tiroirOuvert, onFermer });

  return (
    <aside ref={ref} className="apercu" data-tiroir={tiroirOuvert} id="feuille-apercu" aria-label="Aperçu de la feuille du Journalier"
      {...(recouvre ? { role: 'dialog', 'aria-modal': true } : {})}>
      <header className="apercu-entete">
        <IconeFeuille taille={18} />
        <h2>Feuille du Journalier</h2>
        <button type="button" className="apercu-fermer" onClick={onFermer}>Fermer</button>
      </header>
      <p className="legende-zones">
        <span className="legende-zone" data-zone="peda">Bleu : partie pédagogique</span>
        <span className="legende-zone" data-zone="ortho">Vert-bleu : partie orthopédagogique</span>
      </p>
      <div className="feuille" role="document">
        <p className="feuille-ligne feuille-tete">
          <span>Date : <strong>{vide(bloc.entete.date)}</strong></span>
          <span>Cours : <strong>{vide(bloc.entete.cours)}</strong></span>
          <span>Titulaire : <strong>{vide(bloc.entete.titulaire)}</strong></span>
        </p>

        {bloc.peda ? (
          <section className="feuille-zone" data-zone="peda">
            <h3>Partie pédagogique</h3>
            <p><span className="etiquette">Objectif de la leçon :</span> {vide(bloc.peda.objectifLecon)}</p>
            {bloc.peda.contenuClasse ? <p><span className="etiquette">Contenu vu en classe :</span> {bloc.peda.contenuClasse}</p> : null}
            <p><span className="etiquette">Mon objectif :</span> {vide(bloc.peda.monObjectif)}</p>
            <p><span className="etiquette">Mon intervention :</span> {vide(bloc.peda.monIntervention)}</p>
          </section>
        ) : null}

        <section className="feuille-zone" data-zone="ortho">
          {bloc.peda ? <h3>Partie orthopédagogique</h3> : <h3>Séance</h3>}
          {bloc.ortho.map((b, i) => (
            <div key={`${b.label ?? 'texte'}-${i}`} className="feuille-bloc">
              {b.lignes ? (
                <>
                  <p className="etiquette">{b.label}</p>
                  <ul>{b.lignes.map((l, k) => <li key={l}>{texteLigne(l.replace(/^•\s*/, ''), b.tons?.[k], b.appreciations?.[k])}</li>)}</ul>
                </>
              ) : (
                <>
                  {b.label ? <p className="etiquette">{b.label}</p> : null}
                  <TexteRedige texte={b.texte ?? ''} className={b.label ? 'sous-rubrique' : undefined} />
                </>
              )}
            </div>
          ))}
        </section>
      </div>
      {souvent.length ? (
        <section className="rappel" aria-label="Souvent noté pour cet élève">
          <h3>Souvent noté pour cet élève</h3>
          <ul>{souvent.map((n) => <li key={n}>{n}</li>)}</ul>
        </section>
      ) : null}
      {dernier ? (
        <section className="rappel" aria-label="Rappel de la dernière séance">
          <h3>Dernière séance, le {dernier.date}{dernier.matiere ? ` · ${dernier.matiere}` : ''}</h3>
          {dernier.prevu ? <p><span className="etiquette">Prévu pour la suite :</span> {dernier.prevu}</p> : null}
          {dernier.utiles.length ? (
            <>
              <p className="etiquette">A bien aidé</p>
              <ul>{dernier.utiles.map((n) => <li key={n}>{n}</li>)}</ul>
            </>
          ) : null}
        </section>
      ) : null}
    </aside>
  );
}
