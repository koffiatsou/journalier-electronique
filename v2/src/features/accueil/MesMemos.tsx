import type { FormEvent } from 'react';
import type { Memo } from '../../domain/accueil/index.ts';
import type { Ecole } from '../../domain/agenda/index.ts';
import type { Eleve } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { Input, Select } from '../../ui/Field.tsx';
import { nomEleve } from './noms.ts';
import { cibleEcole, cibleEleve } from './useMemos.ts';
import type { GestionMemos } from './useMemos.ts';

interface Props {
  memos: readonly Memo[];
  eleves: readonly Eleve[];
  ecoles: readonly Ecole[];
  gestion: GestionMemos;
}

/** Longueur maximale d'un mémo (caractères) : une phrase, pas un compte rendu. */
const LONGUEUR_MEMO = 180;

function AjoutMemo({ eleves, ecoles, gestion }: Omit<Props, 'memos'>) {
  const { texte, setTexte, cible, setCible, ajouter } = gestion;
  const actifs = eleves.filter((e) => !e.archiveLe).sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
  const envoyer = (ev: FormEvent) => {
    ev.preventDefault();
    void ajouter();
  };
  return (
    <form className="memo-ajout" onSubmit={envoyer}>
      <label className="sr-only" htmlFor="memo-texte">Nouveau mémo</label>
      <Input id="memo-texte" value={texte} maxLength={LONGUEUR_MEMO} placeholder="À ne pas oublier…" onChange={(e) => setTexte(e.target.value)} />
      <label className="sr-only" htmlFor="memo-cible">Pour qui</label>
      <Select id="memo-cible" value={cible} onChange={(e) => setCible(e.target.value)}>
        <option value="">Pour moi</option>
        <optgroup label="Rappeler à la prochaine séance avec">
          {actifs.map((e) => <option key={e.id} value={cibleEleve(e.id)}>{e.prenom} {e.nom}</option>)}
        </optgroup>
        {ecoles.length > 1 ? (
          <optgroup label="Rappeler dans l’école">{ecoles.map((e) => <option key={e.id} value={cibleEcole(e.id)}>{e.nom}</option>)}</optgroup>
        ) : null}
      </Select>
      <Button type="submit" variante="primaire" raison={texte.trim() ? undefined : 'Écrivez d’abord le mémo.'}>Ajouter</Button>
    </form>
  );
}

function LigneMemo({ memo: m, cible, gestion }: { memo: Memo; cible: string; gestion: GestionMemos }) {
  return (
    <li data-fait={m.fait}>
      <label>
        <input type="checkbox" checked={m.fait} onChange={() => gestion.basculer(m.id)} />
        <span className="memo-texte">{m.texte}{cible ? <small>{cible}</small> : null}</span>
      </label>
      <button type="button" className="memo-retirer" aria-label={`Supprimer le mémo : ${m.texte}`} onClick={() => { void gestion.supprimer(m); }}>×</button>
    </li>
  );
}

/** Carte « Mes mémos » : ajout, liste (les mémos faits en bas) et nettoyage. */
export function MesMemos({ memos, eleves, ecoles, gestion }: Props) {
  const tries = [...memos].sort((a, b) => Number(a.fait) - Number(b.fait));
  const nbFaits = memos.filter((m) => m.fait).length;
  const cibleDe = (m: Memo): string => {
    if (m.eleveId) return nomEleve(eleves, m.eleveId);
    return m.ecoleId ? (ecoles.find((e) => e.id === m.ecoleId)?.nom ?? 'École') : '';
  };
  return (
    <section className="liste-carte memos" aria-labelledby="titre-memos">
      <div className="liste-entete"><h2 id="titre-memos">Mes mémos</h2></div>
      <AjoutMemo eleves={eleves} ecoles={ecoles} gestion={gestion} />
      {tries.length ? (
        <ul className="memo-liste">
          {tries.map((m) => <LigneMemo key={m.id} memo={m} cible={cibleDe(m)} gestion={gestion} />)}
        </ul>
      ) : (
        <p className="vide-texte memo-vide">Aucun mémo. Un mémo rattaché à un élève réapparaît dans « Ma journée », sur son prochain rendez-vous.</p>
      )}
      {nbFaits ? <div className="memo-pied"><Button variante="discret" onClick={gestion.retirerFaits}>Retirer les mémos faits ({nbFaits})</Button></div> : null}
    </section>
  );
}
