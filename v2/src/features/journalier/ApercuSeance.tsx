import { enseignantDeSeance } from '../../domain/eleves/index.ts';
import { blocEnTexte, construireBloc } from '../../domain/redaction/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { texteLigne } from '../../ui/LigneEvolution.tsx';
import { TexteRedige } from '../../ui/TexteRedige.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { nomBouton } from './textes.ts';

type Bloc = ReturnType<typeof construireBloc>;

function PartiePedagogique({ peda }: { peda: NonNullable<Bloc['peda']> }) {
  return (
    <div className="zone-peda">
      <h4>Partie pédagogique</h4>
      {peda.objectifLecon ? <p><strong>Objectif de la leçon :</strong> {peda.objectifLecon}</p> : null}
      {peda.contenuClasse ? <p><strong>Contenu vu en classe :</strong> {peda.contenuClasse}</p> : null}
      {peda.monObjectif ? <p><strong>Mon objectif :</strong> {peda.monObjectif}</p> : null}
      {peda.interventions.length ? <p><strong>Mon intervention :</strong> {peda.interventions.join(' ; ')}</p> : null}
    </div>
  );
}

function PartieOrthopedagogique({ bloc }: { bloc: Bloc }) {
  return (
    <div className="zone-ortho">
      <h4>{bloc.type === 'absence' ? 'Séance' : 'Partie orthopédagogique'}</h4>
      {bloc.ortho.map((o, i) => (
        <div key={i}>
          {o.label ? <p><strong>{o.label}</strong></p> : null}
          {o.lignes
            ? o.lignes.map((l, k) => <p key={l} className="apercu-ligne">{texteLigne(l, o.tons?.[k], o.appreciations?.[k])}</p>)
            : <TexteRedige texte={o.texte ?? ''} className={o.label ? 'sous-rubrique' : undefined} />}
        </div>
      ))}
    </div>
  );
}

/** Texte de la séance tel qu'il ira dans le Journalier (aperçu repliable). */
export function ApercuSeance({ seance, eleve, precedentes }: { seance: Seance; eleve: Eleve | undefined; precedentes: Seance[] }) {
  const bloc = construireBloc(seance, { titulaire: enseignantDeSeance(seance, eleve), precedentes });
  const { annoncer } = useToast();
  const copier = async () => {
    try {
      await globalThis.navigator.clipboard.writeText(blocEnTexte(bloc));
      annoncer('Texte de la séance copié');
    } catch {
      annoncer('Copie impossible ici : exportez le Journalier en Word');
    }
  };
  return (
    <div className="journalier-apercu" id={`apercu-${seance.id}`}>
      <div className="apercu-outils">
        <Button variante="discret" aria-label={nomBouton('Copier le texte de', seance, eleve)} onClick={() => { void copier(); }}>Copier le texte</Button>
      </div>
      {bloc.peda ? <PartiePedagogique peda={bloc.peda} /> : null}
      <PartieOrthopedagogique bloc={bloc} />
    </div>
  );
}
