import type { Ecole } from '../../domain/agenda/index.ts';
import { Button } from '../../ui/Button.tsx';
import type { Vue } from './plage.ts';

/** « Semaine précédente », « Mois suivant »… : nom accessible des flèches. */
const NOMS_FLECHES: Record<Vue, { avant: string; apres: string }> = {
  semaine: { avant: 'Semaine précédente', apres: 'Semaine suivante' },
  jour: { avant: 'Jour précédent', apres: 'Jour suivant' },
  mois: { avant: 'Mois précédent', apres: 'Mois suivant' }
};

const VUES: { vue: Vue; libelle: string }[] = [
  { vue: 'semaine', libelle: 'Semaine' },
  { vue: 'jour', libelle: 'Jour' },
  { vue: 'mois', libelle: 'Mois' }
];

interface PropsNavigation {
  vue: Vue;
  onNaviguer: (n: number) => void;
  onAujourdhui: () => void;
}

function Navigation({ vue, onNaviguer, onAujourdhui }: PropsNavigation) {
  return (
    <div className="agenda-nav">
      <Button onClick={() => onNaviguer(-1)} aria-label={NOMS_FLECHES[vue].avant}>‹</Button>
      <Button onClick={onAujourdhui}>Aujourd’hui</Button>
      <Button onClick={() => onNaviguer(1)} aria-label={NOMS_FLECHES[vue].apres}>›</Button>
    </div>
  );
}

function ChoixVue({ vue, etroit, onVue }: { vue: Vue; etroit: boolean; onVue: (vue: Vue) => void }) {
  return (
    <div className="bascule" role="group" aria-label="Affichage">
      {VUES.filter((v) => !(etroit && v.vue === 'semaine')).map((v) => (
        <button key={v.vue} type="button" aria-pressed={vue === v.vue} onClick={() => onVue(v.vue)}>{v.libelle}</button>
      ))}
    </div>
  );
}

function FiltreEcole({ ecoles, choisie, onChoisir }: { ecoles: readonly Ecole[]; choisie: Ecole | undefined; onChoisir: (id: string) => void }) {
  return (
    <label className="agenda-ecole-filtre">
      <span className="sr-only">École affichée</span>
      <select className="select" aria-label="École affichée" value={choisie?.id ?? ''} onChange={(e) => onChoisir(e.target.value)}>
        <option value="">Toutes les écoles</option>
        {ecoles.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
      </select>
    </label>
  );
}

interface PropsOutils {
  onNote: () => void;
  onAbsent: () => void;
  onHoraires: () => void;
  onSemaineType: () => void;
}

function Outils({ onNote, onAbsent, onHoraires, onSemaineType }: PropsOutils) {
  return (
    <div className="agenda-outils">
      <Button variante="discret" onClick={onNote}>Note du jour</Button>
      <Button variante="discret" onClick={onAbsent}>Je suis absent(e)</Button>
      <Button variante="discret" onClick={onHoraires}>Horaires</Button>
      <Button variante="discret" onClick={onSemaineType}>Semaine type</Button>
      <Button variante="discret" onClick={() => globalThis.print()}>Imprimer</Button>
    </div>
  );
}

interface Props extends PropsNavigation, PropsOutils {
  titre: string;
  etroit: boolean;
  onVue: (vue: Vue) => void;
  /** Écoles proposées dans le filtre ; affiché seulement s'il y en a plusieurs. */
  ecoles: readonly Ecole[];
  ecoleFiltree: Ecole | undefined;
  onEcole: (id: string) => void;
  onNouvelle: () => void;
}

/** Barre du haut de l'agenda : navigation, titre, vue, filtre par école, outils et « Nouvelle activité ». */
export function BarreAgenda({ titre, vue, etroit, ecoles, ecoleFiltree, onNaviguer, onAujourdhui, onVue, onEcole, onNouvelle, ...outils }: Props) {
  return (
    <div className="agenda-barre">
      <Navigation vue={vue} onNaviguer={onNaviguer} onAujourdhui={onAujourdhui} />
      <h2 className="agenda-titre" aria-live="polite">{titre}</h2>
      <span className="espace" />
      <ChoixVue vue={vue} etroit={etroit} onVue={onVue} />
      {ecoles.length > 1 ? <FiltreEcole ecoles={ecoles} choisie={ecoleFiltree} onChoisir={onEcole} /> : null}
      <Outils {...outils} />
      <Button variante="primaire" onClick={onNouvelle}>Nouvelle activité</Button>
    </div>
  );
}
