import { useEffect, useState } from 'react';
import { PARTIES_PIA } from '../../domain/export/index.ts';
import type { PartiePia } from '../../domain/export/index.ts';
import { telechargerPia } from '../../domain/export/telecharger.ts';
import type { Pia } from '../../domain/pia/index.ts';
import type { Eleve } from '../../domain/types.ts';
import type { Magasin } from '../../state/store.ts';
import { useToast } from '../../ui/Toast.tsx';

/** Export Word et impression du PIA : parties choisies et version dé-identifiée, gardées quand on change d'élève. */
export function useExportPia(magasin: Magasin) {
  const { annoncer } = useToast();
  const [enCours, setEnCours] = useState(false);
  const [parties, setParties] = useState<ReadonlySet<PartiePia>>(() => new Set(PARTIES_PIA.map((p) => p.id)));
  const [deidentifie, setDeidentifie] = useState(false);
  const [enImpression, setEnImpression] = useState(false);
  /** Dans l'ordre du modèle, quel que soit l'ordre des clics. */
  const choisies = PARTIES_PIA.map((p) => p.id).filter((id) => parties.has(id));

  // L'impression se lance une fois la version imprimable affichée ; le navigateur propose « Enregistrer en PDF ».
  useEffect(() => {
    if (!enImpression) return;
    globalThis.print();
    setEnImpression(false);
  }, [enImpression]);

  const basculerPartie = (id: PartiePia) => setParties((x) => {
    const n = new Set(x);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  const exporter = async (pia: Pia, eleve: Eleve) => {
    setEnCours(true);
    try {
      await magasin.viderEnregistrements();
      const nom = await telechargerPia(pia, eleve, { parties: choisies, deidentifie });
      annoncer(`PIA Word créé : ${nom}`);
    } catch (e) {
      annoncer(e instanceof Error ? e.message : 'Export impossible');
    } finally {
      setEnCours(false);
    }
  };

  return { enCours, parties, rienChoisi: choisies.length === 0, deidentifie, enImpression, basculerPartie, setDeidentifie, exporter, imprimer: () => setEnImpression(true) };
}

export type ExportDuPia = ReturnType<typeof useExportPia>;
