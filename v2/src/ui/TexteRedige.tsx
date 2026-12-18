import { NBSP, paragraphes } from '../domain/redaction/index.ts';
import type { Paragraphe } from '../domain/redaction/index.ts';

/** Paragraphes qui se suivent, les puces voisines réunies dans une même liste. */
type Groupe = { puces: false; p: Paragraphe } | { puces: true; items: Paragraphe[] };

function grouper(liste: readonly Paragraphe[]): Groupe[] {
  const out: Groupe[] = [];
  for (const p of liste) {
    const dernier = out.at(-1);
    if (p.puce && dernier?.puces) dernier.items.push(p);
    else out.push(p.puce ? { puces: true, items: [p] } : { puces: false, p });
  }
  return out;
}

/** Contenu d'un paragraphe : l'intitulé connu en gras, puis le texte. */
const Contenu = ({ p }: { p: Paragraphe }) => (
  <>{p.intitule ? <strong>{`${p.intitule}${NBSP}:${p.texte ? ' ' : ''}`}</strong> : null}{p.texte}</>
);

/**
 * Texte rédigé du Journalier (remarque, précisions…) tel qu'il ira dans le Word : un paragraphe par ligne,
 * de vraies listes pour les puces, les intitulés connus en gras.
 */
export function TexteRedige({ texte, className }: { texte: string; className?: string }) {
  return (
    <div className={['texte-redige', className].filter(Boolean).join(' ')}>
      {grouper(paragraphes(texte)).map((g, i) => (g.puces
        ? <ul key={i}>{g.items.map((p, k) => <li key={k}><Contenu p={p} /></li>)}</ul>
        : <p key={i}><Contenu p={g.p} /></p>))}
    </div>
  );
}
