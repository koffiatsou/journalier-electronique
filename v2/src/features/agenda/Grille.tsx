import { useEffect, useMemo, useRef, useState } from 'react';
import { libelleCours, TYPES_LIBELLES, disposer, enMinutes, heuresLibresDe, heuresOccurrence, infosJour, jourMois, libelle, libelleHeures, natureJour, nomJour, teinteDe } from '../../domain/agenda/index.ts';
import type { Ecole, NoteJour, Occurrence, Periode } from '../../domain/agenda/index.ts';
import { PastillesCours } from './PastillesCours.tsx';
import type { Eleve } from '../../domain/types.ts';
import { geometrie, PH, yDeMinutes } from './geometrie.ts';

export interface Cible { date: string; debut: number; fin?: number }
export type ModeGeste = 'deplacer' | 'dupliquer' | 'etirer';

interface Props {
  jours: string[];
  periodes: readonly Periode[];
  occurrences: Occurrence[];
  eleves: Eleve[];
  couleurs: ReadonlyMap<string, number>;
  aujourdhui: string;
  selection: string | null;
  /** École d'une occurrence (heures réelles de la case). */
  ecoleDe: (o: Occurrence) => Ecole;
  /** Plusieurs écoles : chaque case indique l'heure réelle et l'école. */
  plusieurs: boolean;
  /** Clés des occurrences concernées par un avertissement (chevauchement, trajet trop court). */
  alertes: ReadonlySet<string>;
  onSelection: (o: Occurrence) => void;
  /** Création d'une activité : une période (clic) ou plusieurs (glisser sur les cases vides). */
  onCreer: (date: string, debut: number, fin: number) => void;
  onGeste: (o: Occurrence, mode: ModeGeste, cible: Cible) => void;
  /** Notes de journée qui couvrent une date (déjà filtrées par l'école affichée). */
  notesDe: (date: string) => NoteJour[];
  /** Ouvre une note de journée pour la modifier. */
  onNote: (note: NoteJour) => void;
  /** Mode collage (une activité copiée ou à déplacer) : un clic sur un créneau colle au lieu de créer. */
  collage: boolean;
  onColler: (date: string, periode: number) => void;
}

interface Geste { o: Occurrence; mode: ModeGeste; cible: Cible }
/** Sélection en cours sur des cases vides d'un même jour : de la période de départ à la période sous le pointeur. */
interface Selection { date: string; depart: number; courant: number }

const SEUIL = 5;
const APPUI_LONG = 320;

/** Retrouve la case (jour, période) sous le pointeur. */
function caseSous(x: number, y: number): Cible | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const c = (el as HTMLElement).closest?.('[data-date]') as HTMLElement | null;
    if (c?.dataset.date && c.dataset.periode !== undefined) return { date: c.dataset.date, debut: Number(c.dataset.periode) };
  }
  return null;
}

/** Bandeaux des notes de journée en haut d'un jour : un toucher ouvre la note. */
export function NotesDuJour({ notes, onNote }: { notes: readonly NoteJour[]; onNote: (note: NoteJour) => void }) {
  if (!notes.length) return null;
  return (
    <span className="notes-jour">
      {notes.map((n) => (
        <button key={n.id} type="button" className="note-jour" title={n.texte} aria-label={`Note de journée : ${n.texte}. Modifier`} onClick={() => onNote(n)}>{n.texte}</button>
      ))}
    </span>
  );
}

export function Grille({ jours, periodes, occurrences, eleves, couleurs, aujourdhui, selection, ecoleDe, plusieurs, alertes, onSelection, onCreer, onGeste, notesDe, onNote, collage, onColler }: Props) {
  const geo = useMemo(() => geometrie(periodes), [periodes]);
  const disp = useMemo(() => disposer(occurrences), [occurrences]);
  // Une activité à heures libres peut finir après la dernière période : la grille se prolonge pour la montrer en entier.
  const total = useMemo(() => {
    let bas = geo.total;
    for (const o of occurrences) {
      const h = heuresLibresDe(o.activite);
      if (h) bas = Math.max(bas, Math.ceil(yDeMinutes(geo, periodes, enMinutes(h.fin))) + 4);
    }
    return bas;
  }, [geo, periodes, occurrences]);
  const [geste, setGeste] = useState<Geste | null>(null);
  const [creation, setCreation] = useState<Selection | null>(null);
  const suiviCreation = useRef<{ date: string; depart: number; courant: number; x: number; y: number; actif: boolean; tactile: boolean; minuteur: number | undefined } | null>(null);
  const suivi = useRef<{ o: Occurrence; mode: ModeGeste; x: number; y: number; actif: boolean; tactile: boolean; minuteur: number | undefined } | null>(null);
  const dernier = useRef<Geste | null>(null);
  const clicIgnore = useRef(false);
  /** Pose l'écouteur qui empêche la page de défiler pendant un geste au doigt (défini dans l'effet, appelé au début d'un geste tactile). */
  const armerDefilement = useRef<() => void>(() => undefined);
  const rappel = useRef({ onGeste, onSelection, onCreer });
  rappel.current = { onGeste, onSelection, onCreer };

  const nomDe = (o: Occurrence): string => eleves.find((e) => e.id === o.activite.eleveId) ? `${eleves.find((e) => e.id === o.activite.eleveId)!.prenom} ${eleves.find((e) => e.id === o.activite.eleveId)!.nom}` : '';

  useEffect(() => {
    // Un écouteur « touchmove » non passif oblige le navigateur à attendre le script avant chaque défilement : on ne le pose
    // que pendant un geste au doigt (début : `commencer*`), jamais en permanence sur la page.
    const bloquerDefilement = (e: TouchEvent) => { if (suivi.current?.actif || suiviCreation.current?.actif) e.preventDefault(); };
    const desarmer = () => window.removeEventListener('touchmove', bloquerDefilement);
    armerDefilement.current = () => window.addEventListener('touchmove', bloquerDefilement, { passive: false });
    const bouger = (e: PointerEvent) => {
      const n = suiviCreation.current;
      if (n) {
        if (!n.actif) {
          const d = Math.hypot(e.clientX - n.x, e.clientY - n.y);
          if (n.tactile) { if (d > 10) { window.clearTimeout(n.minuteur); suiviCreation.current = null; desarmer(); } return; }
          if (d < SEUIL) return;
          n.actif = true;
        }
        e.preventDefault();
        const c = caseSous(e.clientX, e.clientY);
        // On reste dans la colonne du jour de départ ; hors de la colonne, la sélection garde sa dernière taille.
        if (c && c.date === n.date) { n.courant = c.debut; setCreation({ date: n.date, depart: n.depart, courant: c.debut }); }
        return;
      }
      const s = suivi.current;
      if (!s) return;
      if (!s.actif) {
        const d = Math.hypot(e.clientX - s.x, e.clientY - s.y);
        if (s.tactile) { if (d > 10) { window.clearTimeout(s.minuteur); suivi.current = null; desarmer(); } return; }
        if (d < SEUIL) return;
        s.actif = true;
      }
      e.preventDefault();
      const c = caseSous(e.clientX, e.clientY);
      if (!c) return;
      const mode: ModeGeste = s.mode === 'etirer' ? 'etirer' : (e.altKey || e.ctrlKey || e.metaKey ? 'dupliquer' : 'deplacer');
      const g: Geste = { o: s.o, mode, cible: s.mode === 'etirer' ? { date: s.o.date, debut: s.o.debut, fin: Math.max(s.o.debut, c.debut) } : c };
      dernier.current = g;
      setGeste(g);
    };
    const finir = () => {
      desarmer();
      const n = suiviCreation.current;
      if (n) {
        window.clearTimeout(n.minuteur);
        suiviCreation.current = null;
        setCreation(null);
        if (n.actif) {
          clicIgnore.current = true;
          setTimeout(() => { clicIgnore.current = false; }, 0);
          rappel.current.onCreer(n.date, Math.min(n.depart, n.courant), Math.max(n.depart, n.courant));
        }
        return;
      }
      const s = suivi.current;
      window.clearTimeout(s?.minuteur);
      suivi.current = null;
      const g = dernier.current;
      dernier.current = null;
      if (s?.actif && g) {
        clicIgnore.current = true;
        setTimeout(() => { clicIgnore.current = false; }, 0);
        const identique = g.mode !== 'dupliquer' && g.cible.date === g.o.date && g.cible.debut === g.o.debut && (g.mode !== 'etirer' || g.cible.fin === g.o.fin);
        if (!identique) rappel.current!.onGeste(g.o, g.mode, g.cible);
      }
      setGeste(null);
    };
    window.addEventListener('pointermove', bouger, { passive: false });
    window.addEventListener('pointerup', finir);
    window.addEventListener('pointercancel', finir);
    return () => {
      desarmer();
      window.removeEventListener('pointermove', bouger);
      window.removeEventListener('pointerup', finir);
      window.removeEventListener('pointercancel', finir);
    };
  }, []);

  const commencer = (e: { button: number; pointerType: string; clientX: number; clientY: number; stopPropagation(): void }, o: Occurrence, mode: ModeGeste) => {
    if (e.button !== 0 || o.seanceId || heuresLibresDe(o.activite)) return; // une séance sans planification suit la séance ; des heures libres se changent dans le panneau
    const tactile = e.pointerType === 'touch';
    if (tactile) armerDefilement.current();
    const s = { o, mode, x: e.clientX, y: e.clientY, actif: false, tactile, minuteur: undefined as number | undefined };
    if (tactile) s.minuteur = window.setTimeout(() => { if (suivi.current === s) { s.actif = true; navigator.vibrate?.(15); } }, APPUI_LONG);
    suivi.current = s;
    if (mode === 'etirer') e.stopPropagation();
  };

  const commencerCreation = (e: React.PointerEvent, date: string, periode: number) => {
    if (e.button !== 0) return;
    const tactile = e.pointerType === 'touch';
    if (tactile) armerDefilement.current();
    const s = { date, depart: periode, courant: periode, x: e.clientX, y: e.clientY, actif: false, tactile, minuteur: undefined as number | undefined };
    if (tactile) s.minuteur = window.setTimeout(() => { if (suiviCreation.current === s) { s.actif = true; navigator.vibrate?.(15); setCreation({ date, depart: periode, courant: periode }); } }, APPUI_LONG);
    suiviCreation.current = s;
  };

  const style = (o: Occurrence, yDeb: number, yFin: number): Record<string, string | number> => {
    const d = disp.get(o.cle) ?? { colonne: 0, colonnes: 1 };
    return { top: yDeb + 2, height: Math.max(28, yFin - yDeb - 4), left: `calc(${(d.colonne * 100) / d.colonnes}% + 2px)`, width: `calc(${100 / d.colonnes}% - 4px)` };
  };
  const finY = (i: number): number => geo.y[i]! + PH;

  return (
    <div className={`grille ${collage ? 'collage' : ''} ${geste?.mode === 'dupliquer' ? 'copie-en-cours' : ''}`.trim()} style={{ '--nb-jours': jours.length } as Record<string, number>}>
      <div className="grille-entete">
        <div />
        {jours.map((j) => {
          const infos = infosJour(j);
          const nature = natureJour(infos);
          return (
            <div key={j} className={`${j === aujourdhui ? 'aujourdhui' : ''} ${nature ? `jour-${nature}` : ''}`.trim()}>
              {nomJour(j).slice(0, 3)}.<strong>{Number(j.slice(8))}</strong>
              <span className="sr-only"> {jourMois(j)}</span>
              {infos.libelle ? <small className="marque-jour">{infos.libelle}</small> : null}
              <NotesDuJour notes={notesDe(j)} onNote={onNote} />
            </div>
          );
        })}
      </div>
      <div className="grille-corps">
        <div className="axe" style={{ height: total }} aria-hidden="true">
          {periodes.map((p, i) => (
            <div key={p.label}>
              <b style={{ position: 'absolute', top: geo.y[i]! + 4 }}>{p.label}</b>
              <span style={{ top: geo.y[i]! + 4 + 22, right: 6, transform: 'none', background: 'none' }}>{p.debut}</span>
            </div>
          ))}
          {geo.pauses.map((p) => <div key={p.y} className="pause-axe" style={{ top: p.y, height: p.h }}>{p.libelle}</div>)}
        </div>
        {jours.map((j) => (
          <div key={j} className={`colonne ${natureJour(infosJour(j)) ? `jour-${natureJour(infosJour(j))}` : ''}`.trim()} style={{ height: total }} role="group" aria-label={`${nomJour(j)} ${jourMois(j)}`}>
            {geo.pauses.map((p) => <div key={p.y} className="pause" style={{ top: p.y, height: p.h }} />)}
            {/* Cases de création : geste à la souris et au doigt (glisser pour créer), hors de l'ordre de Tab et cachées aux lecteurs d'écran (40 arrêts n'apportaient rien).
                Au clavier et au lecteur d'écran, « Nouvelle activité » (barre d'outils) crée une activité à la date voulue. */}
            {periodes.map((p, i) => (
              <button key={p.label} type="button" className="cellule" data-date={j} data-periode={i} tabIndex={-1} aria-hidden="true"
                style={{ top: geo.y[i]!, height: finY(i) - geo.y[i]! }}
                onPointerDown={collage ? undefined : (e) => commencerCreation(e, j, i)}
                onClick={() => { if (clicIgnore.current) return; if (collage) onColler(j, i); else onCreer(j, i, i); }} />
            ))}
            {occurrences.filter((o) => o.date === j).map((o) => {
              const t = teinteDe(o.activite, couleurs);
              const cls = t.kind === 'couleur' ? `c-${t.index}` : `t-${t.type}`;
              const enCours = geste?.o.cle === o.cle;
              const nom = nomDe(o);
              const etire = enCours && geste?.mode === 'etirer' ? geste.cible.fin ?? o.fin : o.fin;
              const ecole = plusieurs ? ecoleDe(o) : null;
              const libres = heuresLibresDe(o.activite);
              const heures = libres ? libelleHeures(libres) : ecole ? libelleHeures(heuresOccurrence(ecole, o)) : '';
              const yDeb = libres ? yDeMinutes(geo, periodes, enMinutes(libres.debut)) : geo.y[o.debut]!;
              const yFin = libres ? yDeMinutes(geo, periodes, enMinutes(libres.fin)) : finY(etire);
              const alerte = alertes.has(o.cle);
              const remplace = Boolean(o.activite.matierePrevue && o.activite.matiere);
              // Une période n'a que trois lignes : pour un cours remplacé, l'école passe à côté du cours donné.
              const ecoleACote = remplace && !libres && ecole !== null && etire === o.debut;
              const repereEcole = ecole ? `${heures && !libres ? `${heures} · ` : ''}${ecole.nom}` : '';
              return (
                <button key={o.cle} type="button" aria-pressed={selection === o.cle}
                  className={`evt ${cls} ${alerte ? 'alerte' : ''} ${o.statut === 'annule' ? 'annule' : ''} ${o.statut === 'realise' ? 'realise' : ''} ${o.absence ? 'absence' : ''} ${o.activite.matierePrevue ? 'remplacement' : ''} ${enCours && geste?.mode !== 'etirer' ? 'glisse' : ''}`}
                  style={style(o, yDeb, yFin)}
                  {...(remplace ? { title: [libelleCours(o.activite), ecoleACote ? repereEcole : ''].filter(Boolean).join(', ') } : {})}
                  aria-label={`${libelle(o.activite, nom || undefined)}, ${nomJour(o.date)} ${jourMois(o.date)}, ${libres ? '' : `${periodes[o.debut]!.label}${o.fin > o.debut ? ` à ${periodes[o.fin]!.label}` : ''}`}${heures ? `${libres ? '' : ', '}${heures}` : ''}${ecole ? `, ${ecole.nom}` : ''}${o.activite.matierePrevue ? `, ${libelleCours(o.activite)}` : ''}${o.statut === 'annule' ? ', annulé' : o.absence ? ', absence : séance non tenue' : o.statut === 'realise' ? ', réalisé' : ''}${alerte ? ', attention : chevauchement ou trajet trop court' : ''}`}
                  onPointerDown={(e) => commencer(e, o, 'deplacer')}
                  onClick={() => { if (!clicIgnore.current) rappel.current!.onSelection(o); }}>
                  <strong>{libelle(o.activite, nom || undefined)}</strong>
                  {o.activite.matierePrevue && o.activite.matiere ? (
                    <PastillesCours donne={o.activite.matiere} prevu={o.activite.matierePrevue}
                      apres={[o.absence ? 'absence' : '', ecoleACote ? repereEcole : '', o.activite.lieu].filter(Boolean).join(' · ')} />
                  ) : (
                    <small>{libres ? heures : `${periodes[o.debut]!.label}${o.fin > o.debut ? `–${periodes[o.fin]!.label}` : ''}`}{o.activite.matiere ? ` · ${o.activite.matiere}` : ''}{o.activite.lieu ? ` · ${o.activite.lieu}` : ''}{o.activite.type !== 'eleve' ? ` · ${TYPES_LIBELLES[o.activite.type]}` : ''}{o.absence ? ' · absence' : ''}</small>
                  )}
                  {ecole && !ecoleACote ? <small className="evt-ecole">{repereEcole}</small> : null}
                  {o.seanceId || libres ? null : <span className="evt-poignee" onPointerDown={(e) => commencer(e, o, 'etirer')} aria-hidden="true" />}
                </button>
              );
            })}
            {creation && creation.date === j ? (() => {
              const d = Math.min(creation.depart, creation.courant);
              const f = Math.max(creation.depart, creation.courant);
              return <div className="fantome creation c-0" aria-hidden="true" style={{ left: 2, right: 2, top: geo.y[d]! + 2, height: finY(f) - geo.y[d]! - 4 }} />;
            })() : null}
            {geste && geste.mode !== 'etirer' && geste.cible.date === j ? (() => {
              const t = teinteDe(geste.o.activite, couleurs);
              const longueur = geste.o.fin - geste.o.debut;
              const d = Math.max(0, Math.min(periodes.length - 1 - longueur, geste.cible.debut));
              return <div className={`fantome ${geste.mode === 'dupliquer' ? 'copie' : ''} ${t.kind === 'couleur' ? `c-${t.index}` : `t-${t.type}`}`} style={{ left: 2, right: 2, top: geo.y[d]! + 2, height: finY(d + longueur) - geo.y[d]! - 4 }} />;
            })() : null}
          </div>
        ))}
      </div>
    </div>
  );
}
