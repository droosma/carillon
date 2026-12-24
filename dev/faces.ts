// Everybody's portrait on one page: the crew, people from Earth, all peoples and every enemy.
import { CREW } from '../src/content/crew.ts';
import { FOES } from '../src/content/foes.ts';
import { newGame } from '../src/core/game.ts';
import { GRIET, named, recruitFromEarth } from '../src/core/people.ts';
import type { CrewId } from '../src/core/ids.ts';
import { ambient, Film } from '../src/view/film.ts';
import { loadPack } from '../src/view/models.ts';
import { loadMoves } from '../src/view/moves.ts';
import { Portraits } from '../src/view/portraits.ts';
import { loadFaces, loadSurfaces } from '../src/view/surface.ts';
import * as THREE from 'three';

const get = (f: string): Promise<Blob> => fetch(`/art/${f}`).then(r => r.blob());
const film = new Film(document.getElementById('c') as HTMLCanvasElement, new THREE.Scene(), new THREE.PerspectiveCamera());
await Promise.all([loadSurfaces(get), get('faces.webp').then(loadFaces), get('moves.bin').then(loadMoves), ...['people', 'reign', 'cultures', 'aliens', 'beasts'].map(p => get(`${p}.bin`).then(loadPack))]);
const take = new Portraits(film.renderer, ambient(film.renderer)), s = newGame(4);
const show = (name: string, src: string): void => { const f = document.createElement('figure'), i = new Image(); i.src = src; f.append(i, name); document.body.append(f); };
for (const id of Object.keys(CREW) as CrewId[]) show(id, take.of(named(id)));
show('griet', take.of(GRIET));
for (let i = 0; i < 8; i++) { const c = recruitFromEarth(s); show(`${c.short} (${c.role})`, take.of(c)); }
for (const id of ['escheat', 'longtow', 'colloquy', 'stillwright', 'quittance', 'wake', 'moths', 'moss', 'saltmothers', 'anvil', 'garrison', 'shepherds', 'handfast', 'griet', 'amerce', 'docket', ...Object.keys(FOES)]) show(id, take.face(id));
(window as unknown as { __ready: boolean }).__ready = true;
