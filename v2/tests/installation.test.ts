import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';

const lirePublic = (nom: string) => readFile(new URL(`../public/${nom}`, import.meta.url));

/** Largeur et hauteur écrites dans l'en-tête d'un fichier PNG. */
function taillePng(octets: Buffer): string {
  const LARGEUR = 16;
  const HAUTEUR = 20;
  return `${octets.readUInt32BE(LARGEUR)}x${octets.readUInt32BE(HAUTEUR)}`;
}

interface Icone { src: string; sizes: string; purpose: string }

describe('application installable', () => {
  it('ne contient que des adresses relatives, pour vivre à n’importe quelle adresse', async () => {
    const m = JSON.parse((await lirePublic('manifest.webmanifest')).toString()) as { start_url: string; scope: string; icons: Icone[] };
    for (const adresse of [m.start_url, m.scope, ...m.icons.map((i) => i.src)]) assert.match(adresse, /^\.\//);
  });

  it('annonce la vraie taille de chaque icône, avec une icône « maskable » pour Android', async () => {
    const { icons } = JSON.parse((await lirePublic('manifest.webmanifest')).toString()) as { icons: Icone[] };
    for (const icone of icons) assert.equal(taillePng(await lirePublic(icone.src)), icone.sizes, icone.src);
    assert.ok(icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  });

  it('a une icône de 180 px pour iPhone et iPad', async () => {
    assert.equal(taillePng(await lirePublic('apple-touch-icon.png')), '180x180');
  });
});
