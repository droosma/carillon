// A second home for saves. Where the game is hosted, every signed-in player has a private corner; saves are kept there too, so that
// they survive another browser or another computer. Everywhere else this does nothing.
import { cloud, importSave, type SlotName } from './session.ts';

interface Doc { id?: string; data(): Record<string, unknown> | undefined; exists?: boolean }
interface Db { collection(path: string): { get(): Promise<{ docs: Doc[] }> }; doc(path: string): { set(v: unknown): Promise<unknown>; delete(): Promise<unknown> } }
interface User { id(): Promise<string | null> }
interface Host { use?: (name: string) => Promise<unknown> }

/** Saves are long and repeat themselves; packed they are a tenth of the size. */
async function pack(text: string): Promise<string> { const b = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }
async function unpack(text: string): Promise<string> { const raw = atob(text), b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
const SLOTS: SlotName[] = ['auto', 'one', 'two', 'three'], /** The automatic save goes up at most this often. */ EVERY = 25000;

/** Called once, after the start. Never throws, never makes anybody wait. */
export async function connect(): Promise<void> {
  try {
    const host = (window as unknown as { claude?: Host }).claude; if (!host?.use) return; const [db, user] = (await Promise.all([host.use('db'), host.use('user')])) as [Db | null, User | null]; if (!db || !user) return; const id = await user.id(); if (!id) return; const home = `data/users/${id}`;
    const found = await db.collection(home).get(); for (const d of found.docs) { const v = d.data(), slot = SLOTS.find(k => v?.slot === k); if (slot && typeof v?.packed === 'string') try { importSave(slot, await unpack(v.packed)); } catch { /* a damaged copy is no reason to stop */ } }
    const waiting = new Map<SlotName, string>(), last = new Map<SlotName, number>(); let busy = false, timer = 0;
    const send = async (): Promise<void> => { clearTimeout(timer); timer = 0; if (busy) return; busy = true; try { for (const [slot, text] of [...waiting]) { const wait = slot === 'auto' ? (last.get(slot) ?? 0) + EVERY - Date.now() : 0; if (wait > 0) { timer ||= window.setTimeout(() => void send(), wait); continue; } waiting.delete(slot); last.set(slot, Date.now()); await db.doc(`${home}/save-${slot}`).set({ slot, when: Date.now(), packed: await pack(text) }); } } catch (e) { console.warn('The online copy of the save did not go through. The one in this browser is fine.', e); } finally { busy = false; } };
    cloud.put = (slot, text) => { waiting.set(slot, text); void send(); }; addEventListener('visibilitychange', () => { if (document.hidden) { last.clear(); void send(); } });
  } catch (e) { console.warn('No online saves here.', e); }
}
