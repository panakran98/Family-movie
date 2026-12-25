// Where the data lives. Both stores offer the same small interface:
//   set/update/remove(collection, id, data)   save one record
//   watch(collection, next, error)            next([{id, data}], confirmed), returns a stop function
import { firebaseConfig } from './config.js';

export const cloud = Boolean(firebaseConfig.apiKey);

/* This browser only */
export function localStore() {
  const KEY = 'family-movie-shelf', watchers = [];
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  let all = read(), pending = null;
  const tell = c => watchers.filter(w => w.c === c).forEach(w => w.next(Object.entries(all[c] || {}).map(([id, data]) => ({ id, data })), true));
  // Many changes made together are written to disk once.
  const save = () => pending ||= new Promise((ok, no) => setTimeout(() => {
    pending = null;
    try { localStorage.setItem(KEY, JSON.stringify(all)); ok(); }
    catch { all = read(); tell('movies'); tell('places'); no({ code: 'local-full' }); }
  }, 0));
  addEventListener('storage', e => { if (e.key === KEY) { all = read(); tell('movies'); tell('places'); } });
  const change = (c, id, data) => { all[c] = { ...all[c] }; if (data) all[c][id] = data; else delete all[c][id]; tell(c); return save(); };
  return {
    set: (c, id, data) => change(c, id, { ...data }),
    update: (c, id, data) => change(c, id, { ...all[c]?.[id], ...data }),
    remove: (c, id) => change(c, id, null),
    watch(c, next) { watchers.push({ c, next }); tell(c); return () => {}; }
  };
}

/* Your Firebase project */
export async function cloudStore(onLateError) {
  const [A, F] = await Promise.all([import('./vendor/firebase-app.js'), import('./vendor/firebase-firestore.js')]);
  const app = A.getApps()[0] || A.initializeApp(firebaseConfig);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  // Firestore keeps a change on the device at once and sends it when it can. Its promise waits
  // for the server, so offline we stop waiting; a refusal that arrives later is still reported.
  const send = p => {
    let late = false;
    p.catch(e => { if (late) onLateError(e); });
    return Promise.race([p, new Promise(ok => setTimeout(() => { late = true; ok(); }, navigator.onLine ? 4000 : 0))]);
  };
  return {
    set: (c, id, data) => send(F.setDoc(F.doc(db, c, id), data)),
    update: (c, id, data) => send(F.updateDoc(F.doc(db, c, id), data)),
    remove: (c, id) => send(F.deleteDoc(F.doc(db, c, id))),
    watch: (c, next, error) => F.onSnapshot(F.collection(db, c), { includeMetadataChanges: true },
      s => next(s.docs.map(d => ({ id: d.id, data: d.data() })), !s.metadata.fromCache), error)
  };
}

export async function cloudAuth(onUser) {
  const [A, U] = await Promise.all([import('./vendor/firebase-app.js'), import('./vendor/firebase-auth.js')]);
  const auth = U.getAuth(A.getApps()[0] || A.initializeApp(firebaseConfig));
  U.onAuthStateChanged(auth, onUser);
  const google = new U.GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  return { signIn: () => U.signInWithPopup(auth, google), signOut: () => U.signOut(auth) };
}
