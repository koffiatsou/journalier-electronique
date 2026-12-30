import type { NoteJour } from '../../domain/agenda/index.ts';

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
