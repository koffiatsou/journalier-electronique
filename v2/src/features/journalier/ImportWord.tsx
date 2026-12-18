import { useState } from 'react';
import type { RefObject } from 'react';
import { nomAffiche } from '../../domain/eleves/index.ts';
import {
  PRESENCES_IMPORT, casseDeNom, dejaImportee, eleveCorrespondant, lireJournalierWord, presenceDevinee, texteCachePourPresence
} from '../../domain/import/index.ts';
import type { BlocLu, ChoixBloc, JournalierLu } from '../../domain/import/index.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import { PRESENCE_LIBELLES } from '../../domain/types.ts';
import type { Eleve, Presence, Seance } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { Badge } from '../../ui/Badge.tsx';
import { Button } from '../../ui/Button.tsx';
import { Field, Input, Select } from '../../ui/Field.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { nouvelId } from '../seance/brouillon.ts';
import { enregistrerImport } from './enregistrerImport.ts';

/** Valeur du choix « créer un nouveau dossier » dans la liste des élèves. */
const NOUVEL_ELEVE = '';

interface ChoixLigne extends ChoixBloc { importer: boolean }

interface Lecture { lu: JournalierLu; choix: ChoixLigne[]; eleveId: string; nom: string; prenom: string; cours: string }

/** État de départ de l'aperçu : élève retrouvé s'il existe déjà, date et présence lues dans le Word. */
function preparerLecture(lu: JournalierLu, eleves: readonly Eleve[]): Lecture {
  return {
    lu,
    choix: lu.blocs.map((b) => ({ importer: true, date: b.date ?? '', presence: presenceDevinee(b) })),
    eleveId: eleveCorrespondant(lu.identite, eleves)?.id ?? NOUVEL_ELEVE,
    nom: casseDeNom(lu.identite.nom),
    prenom: casseDeNom(lu.identite.prenom),
    cours: ''
  };
}

/** Ce qui empêche d'importer un bloc, à dire à l'agent ; `null` si le bloc partira. `force` : l'agent ne peut pas passer outre. */
function raisonExclusion(b: BlocLu, c: ChoixLigne, eleveId: string, seances: readonly Seance[]): { texte: string; force: boolean } | null {
  if (!c.date) return { texte: 'Date à compléter', force: true };
  if (eleveId && dejaImportee(seances, eleveId, c.date, b)) return { texte: 'Déjà dans le Journalier : ne sera pas importée', force: true };
  if (!c.importer) return { texte: 'Ne sera pas importée', force: false };
  return null;
}
type Exclusion = ReturnType<typeof raisonExclusion>;

/** Une séance du Word dans l'aperçu : case « importer », date, présence et texte repliable. */
function LigneBloc({ b, c, exclusion, cours, onChange }: { b: BlocLu; c: ChoixLigne; exclusion: Exclusion; cours: string; onChange: (p: Partial<ChoixLigne>) => void }) {
  const nom = `la séance ${b.numero}`;
  return (
    <li className="import-ligne">
      <label className="import-case">
        <input type="checkbox" checked={exclusion === null} disabled={exclusion?.force === true} aria-label={`Importer ${nom}`} onChange={(ev) => onChange({ importer: ev.target.checked })} />
      </label>
      <div className="import-champs">
        <Input type="date" value={c.date} aria-label={`Date de ${nom}${b.dateTexte ? ` (écrit : ${b.dateTexte})` : ''}`} onChange={(ev) => onChange({ date: ev.target.value })} />
        <Select value={c.presence} aria-label={`Présence pour ${nom}`} onChange={(ev) => onChange({ presence: ev.target.value as Presence })}>
          {PRESENCES_IMPORT.map((p) => <option key={p} value={p}>{PRESENCE_LIBELLES[p].titre}</option>)}
        </Select>
      </div>
      <details className="import-texte">
        <summary>{b.cours || cours || 'Cours non précisé'}{b.objectifLecon ? ` · ${b.objectifLecon}` : ''}</summary>
        {b.objectifLecon ? <p><strong>Objectif de la leçon :</strong> {b.objectifLecon}</p> : null}
        {b.contenuClasse ? <p><strong>Contenu vu en classe :</strong> {b.contenuClasse}</p> : null}
        {b.monObjectif ? <p><strong>Mon objectif :</strong> {b.monObjectif}</p> : null}
        {c.presence === 'present' ? <p><strong>Mon intervention :</strong> {b.interventions.join(' ; ')}</p> : null}
        {b.observations ? <p className="import-observations"><strong>Mes observations :</strong> {b.observations}</p> : null}
      </details>
      <p className="import-notes">
        {exclusion ? <Badge ton="attention">{exclusion.texte}</Badge> : null}
        {!exclusion && b.interventionParDefaut && c.presence === 'present' ? <span className="field-hint">Rien de surligné : « {b.interventions[0]} » par défaut.</span> : null}
        {!exclusion && texteCachePourPresence(b, c.presence) ? <span className="field-hint">Séance non tenue : son texte reste enregistré mais le Journalier ne l’écrit pas.</span> : null}
      </p>
    </li>
  );
}

interface PropsImport {
  magasin: Magasin;
  essai: boolean;
  /** Champ de fichier caché : la page le reçoit aussi, pour ouvrir le choix du document depuis une liste de séances vide. */
  champ: RefObject<HTMLInputElement | null>;
  onImporte: (eleveId: string, du: string, au: string) => void;
}

/**
 * Carte « Reprendre un Journalier Word », toujours visible dans l'écran Journalier (repérable sans chercher un petit lien).
 * L'agent choisit un Journalier rempli sur le modèle papier, relit et corrige l'aperçu, puis importe.
 * Rien n'est remplacé : un dossier existant reçoit seulement les nouvelles séances, et une séance déjà présente est écartée.
 */
export function ImportWord({ magasin, essai, champ, onImporte }: PropsImport) {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const seances = useMagasin(magasin, (e) => e.seances);
  const { annoncer } = useToast();
  const [lecture, setLecture] = useState<Lecture | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const choisir = async (fichier: File | undefined) => {
    if (!fichier) return;
    setErreur(null);
    setLecture(null);
    try {
      setLecture(preparerLecture(await lireJournalierWord(new Uint8Array(await fichier.arrayBuffer())), eleves));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Lecture du document impossible.');
    } finally {
      if (champ.current) champ.current.value = '';
    }
  };
  const abandonner = () => {
    setLecture(null);
    setErreur(null);
  };
  const maj = (p: Partial<Lecture>) => setLecture((l) => (l ? { ...l, ...p } : l));
  const majLigne = (i: number, p: Partial<ChoixLigne>) => setLecture((l) => (l ? { ...l, choix: l.choix.map((c, k) => (k === i ? { ...c, ...p } : c)) } : l));

  const retenus = lecture ? lecture.lu.blocs.filter((b, i) => raisonExclusion(b, lecture.choix[i]!, lecture.eleveId, seances) === null) : [];
  const datesRetenues = lecture ? retenus.map((b) => lecture.choix[b.numero - 1]!.date).sort() : [];
  const nomManquant = lecture !== null && lecture.eleveId === NOUVEL_ELEVE && !lecture.nom.trim() && !lecture.prenom.trim();

  const importer = async () => {
    if (!lecture || essai || !retenus.length || nomManquant) return;
    setOccupe(true);
    try {
      const demande = {
        identite: lecture.lu.identite, eleveId: lecture.eleveId, nom: lecture.nom, prenom: lecture.prenom, coursParDefaut: lecture.cours,
        seances: retenus.map((b) => ({ bloc: b, choix: lecture.choix[b.numero - 1]! }))
      };
      const { eleveId } = await enregistrerImport(magasin, demande, { nouvelId, maintenant: new Date().toISOString() });
      annoncer(`${retenus.length} séance${retenus.length > 1 ? 's' : ''} importée${retenus.length > 1 ? 's' : ''}`);
      setLecture(null);
      onImporte(eleveId, datesRetenues[0]!, datesRetenues.at(-1)!);
    } catch (err) {
      setErreur(`Import interrompu : ${err instanceof Error ? err.message : 'erreur inconnue'}. Les séances déjà importées sont gardées ; relancez l’import, elles ne seront pas doublées.`);
    } finally {
      setOccupe(false);
    }
  };

  return (
    <section className="liste-carte import-word" aria-labelledby="import-word-titre">
      <div className="import-corps">
        <div className="import-accroche">
          <div>
            <h2 id="import-word-titre">Reprendre un Journalier Word</h2>
            <p className="field-hint">Vous avez commencé l’année sur le modèle papier ? Importez-le : rien n’est remplacé, et une séance déjà présente n’est pas reprise une deuxième fois. Rien n’est enregistré avant que vous ayez relu l’aperçu.</p>
          </div>
          <Button onClick={() => champ.current?.click()}>{lecture ? 'Choisir un autre document…' : 'Choisir le document Word…'}</Button>
        </div>
        <input ref={champ} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden aria-label="Choisir un Journalier Word" onChange={(e) => { void choisir(e.target.files?.[0]); }} />
        {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
        {lecture ? (
          <>
            <div className="journalier-grille">
              <Field label="Élève" aide={lecture.eleveId ? 'Les séances s’ajoutent à ce dossier ; rien n’y est remplacé.' : `Nouveau dossier${lecture.lu.identite.classe ? `, classe ${lecture.lu.identite.classe}` : ''}.`}>
                {(id) => (
                  <Select id={id} value={lecture.eleveId} onChange={(ev) => maj({ eleveId: ev.target.value })}>
                    <option value={NOUVEL_ELEVE}>Nouvel élève</option>
                    {eleves.map((e) => <option key={e.id} value={e.id}>{nomAffiche(e)}{e.classe ? ` (${e.classe})` : ''}</option>)}
                  </Select>
                )}
              </Field>
              {lecture.eleveId === NOUVEL_ELEVE ? (
                <>
                  <Field label="Prénom">{(id) => <Input id={id} value={lecture.prenom} onChange={(ev) => maj({ prenom: ev.target.value })} />}</Field>
                  <Field label="Nom">{(id) => <Input id={id} value={lecture.nom} onChange={(ev) => maj({ nom: ev.target.value })} />}</Field>
                </>
              ) : null}
              <Field label="Cours des séances sans cours" optionnel aide="La case « Cours » est souvent vide dans les Journaliers papier.">
                {(id) => <Input id={id} value={lecture.cours} onChange={(ev) => maj({ cours: ev.target.value })} />}
              </Field>
            </div>
            <p className="field-hint">
              {lecture.lu.blocs.length} séance{lecture.lu.blocs.length > 1 ? 's' : ''} trouvée{lecture.lu.blocs.length > 1 ? 's' : ''}.
              {' '}Les observations sont reprises telles quelles. Les heures de cours ne sont pas dans le Word : ajoutez-les en modifiant la séance si vous voulez la voir dans l’agenda.
            </p>
            <ul className="import-liste">
              {lecture.lu.blocs.map((b, i) => (
                <LigneBloc key={b.numero} b={b} c={lecture.choix[i]!} cours={lecture.cours} exclusion={raisonExclusion(b, lecture.choix[i]!, lecture.eleveId, seances)} onChange={(p) => majLigne(i, p)} />
              ))}
            </ul>
            {essai ? <p className="erreur" role="note">Mode essai : l’import est désactivé, pour ne jamais mettre de vrais noms dans l’espace d’essai. Connectez-vous avec votre compte pour importer.</p> : null}
            {nomManquant ? <p className="erreur" role="note">Indiquez au moins le nom ou le prénom de l’élève.</p> : null}
            <div className="fiche-actions">
              <Button variante="primaire" disabled={essai || occupe || !retenus.length || nomManquant} onClick={() => { void importer(); }}>
                {occupe ? 'Import…' : `Importer ${retenus.length} séance${retenus.length > 1 ? 's' : ''}`}
              </Button>
              <Button onClick={abandonner}>Annuler</Button>
            </div>
            {datesRetenues.length ? <p className="field-hint">Du {dateFR(datesRetenues[0]!)} au {dateFR(datesRetenues.at(-1)!)}.</p> : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
