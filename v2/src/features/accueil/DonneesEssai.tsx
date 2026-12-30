import { useState } from 'react';
import { exempleDemo } from '../../data/demo.ts';
import type { Magasin } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { useToast } from '../../ui/Toast.tsx';

/** Charge les données d'essai (deux élèves, des séances, un agenda et un PIA). */
export function useChargerEssai(magasin: Magasin, aujourdhui: string): () => Promise<void> {
  const { annoncer, annoncerEchec } = useToast();
  return async () => {
    try {
      await magasin.chargerExemple(exempleDemo(aujourdhui));
      annoncer('Données d’essai chargées');
    } catch (e) {
      annoncerEchec('Les données d’essai n’ont pas pu être toutes chargées', e);
    }
  };
}

/** Bandeau affiché tant que des données d'essai sont présentes ; les effacer demande une confirmation. */
export function BandeauEssai({ magasin, onSynchro }: { magasin: Magasin; onSynchro: () => void }) {
  const { annoncer, annoncerEchec } = useToast();
  const [confirmer, setConfirmer] = useState(false);
  const effacer = async () => {
    if (!confirmer) {
      setConfirmer(true);
      return;
    }
    setConfirmer(false);
    try {
      const b = await magasin.effacerDemo();
      annoncer(`Données d’essai effacées : ${b.eleves} élèves, ${b.seances} séances, ${b.activites} rendez-vous`);
    } catch (e) {
      annoncerEchec('Les données d’essai n’ont pas pu être toutes effacées', e);
    }
  };
  return (
    <section className="bandeau-demo" aria-label="Données d’essai">
      <p><strong>Des données d’essai sont présentes.</strong> Elles ne sont pas réelles, n’iront jamais vers votre vrai compte Microsoft, et vous pouvez les effacer sans toucher à vos vraies données.</p>
      <div className="bandeau-demo-actions">
        <Button onClick={onSynchro}>Essayer la synchronisation</Button>
        <Button variante={confirmer ? 'primaire' : 'discret'} onClick={() => { void effacer(); }}>{confirmer ? 'Oui, effacer les données d’essai' : 'Effacer les données d’essai'}</Button>
        {confirmer ? <Button variante="discret" onClick={() => setConfirmer(false)}>Garder</Button> : null}
      </div>
    </section>
  );
}
