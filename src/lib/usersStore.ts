import { collection, onSnapshot, type DocumentData, type Unsubscribe } from 'firebase/firestore';
import { db } from '../firebase';

export type StoreUser = Record<string, unknown> & { id: string };

type Listener = (users: StoreUser[]) => void;

let users: StoreUser[] = [];
let ready = false;
let unsub: Unsubscribe | null = null;
let errored = false;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((l) => l(users));
}

function attach() {
  if (unsub) {
    try { unsub(); } catch { /* listener already dead */ }
  }
  errored = false;
  unsub = onSnapshot(
    collection(db, 'users'),
    (snap) => {
      users = snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) } as StoreUser));
      ready = true;
      errored = false;
      emit();
    },
    () => {
      // Permission/network failure must not leave consumers on a loading spinner.
      // A dead listener (e.g. after sign-out the auth principal it captured is
      // gone) is marked errored so the next subscriber re-attaches it under the
      // current credentials — otherwise the next admin on this tab sees nothing.
      errored = true;
      ready = true;
      emit();
    }
  );
}

/**
 * ONE shared live listener on the whole `users` collection, fanned out to every
 * consumer.
 *
 * Before this, each admin page opened its own `onSnapshot(collection(db,'users'))`
 * — and Dashboard opened it twice (its own effect plus useCustomerNames). With
 * ~1,819 user docs, every page mount and every navigation billed a full
 * collection read: ~15,000 reads for one pass through the admin app, which was
 * the single largest Firestore cost in the project.
 *
 * The listener is deliberately kept alive across navigation rather than torn
 * down on unmount. Route changes unmount and remount components; tearing down
 * there would re-attach and re-read the collection on every route change, which
 * is the exact cost being removed. Keeping it attached costs nothing extra —
 * reads only accrue when a user document actually changes.
 *
 * Consumers filter client-side (role, phone merging), as the per-page queries did.
 */
export function subscribeUsers(cb: Listener): () => void {
  listeners.add(cb);
  if (ready) cb(users);
  if (!unsub || errored) attach();

  return () => {
    listeners.delete(cb);
  };
}
