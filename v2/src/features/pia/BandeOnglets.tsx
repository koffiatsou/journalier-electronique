import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { positionCentree } from '../seance/defilement.ts';
import { ONGLETS, ongletAuClavier } from './enregistrement.ts';
import type { EtatAffiche, IdOnglet } from './enregistrement.ts';

interface Props { onglet: IdOnglet; etat: EtatAffiche; onOnglet: (id: IdOnglet) => void }

/** Onglets du PIA (flèches, Début et Fin au clavier) et état de l'enregistrement automatique. */
export function BandeOnglets({ onglet, etat, onOnglet }: Props) {
  const boutons = useRef<Record<string, HTMLButtonElement | null>>({});
  // Téléphone : la liste d'onglets défile ; l'onglet actif est ramené dans la bande (sans jamais faire défiler la page elle-même).
  useEffect(() => {
    const actif = boutons.current[onglet];
    const bande = actif?.parentElement;
    if (!actif || !bande) return;
    const gauche = actif.getBoundingClientRect().left - bande.getBoundingClientRect().left + bande.scrollLeft;
    bande.scrollTo({ left: positionCentree(gauche, actif.offsetWidth, bande.clientWidth, bande.scrollWidth), behavior: 'auto' });
  }, [onglet]);

  const touche = (ev: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const cible = ongletAuClavier(ev.key, i);
    if (!cible) return;
    ev.preventDefault();
    onOnglet(cible);
    boutons.current[cible]?.focus();
  };

  return (
    <div className="pia-bande">
      <div className="pia-onglets" role="tablist" aria-label="Parties du PIA">
        {ONGLETS.map((o, i) => (
          <button
            key={o.id}
            ref={(el) => { boutons.current[o.id] = el; }}
            type="button"
            role="tab"
            id={`pia-onglet-${o.id}`}
            aria-selected={onglet === o.id}
            aria-controls="pia-panneau"
            tabIndex={onglet === o.id ? 0 : -1}
            className="pia-onglet"
            onClick={() => onOnglet(o.id)}
            onKeyDown={(ev) => touche(ev, i)}
          >{o.libelle}</button>
        ))}
      </div>
      <p className={`pia-statut${etat.erreur ? ' pia-statut-erreur' : ''}${etat.enregistre ? ' pia-statut-ok' : ''}`} role="status" aria-live="polite">{etat.texte}</p>
    </div>
  );
}
