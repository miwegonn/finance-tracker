// Where entries live. One document per month (plus "inv" and "settings"), one key per entry,
// so two devices adding entries at the same time never overwrite each other.
import * as F from './libs.js';

export function firebaseStore(config) {
  const app = F.initializeApp(config);
  const auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence], popupRedirectResolver: F.browserPopupRedirectResolver });
  const db = F.initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  let uid = null, pending = false;
  const book = id => F.doc(db, 'users', uid, 'books', id);
  return {
    onUser: cb => F.onAuthStateChanged(auth, u => { uid = u?.uid || null; cb(u && { name: u.displayName || '', email: u.email || '' }); }),
    login: () => F.signInWithPopup(auth, Object.assign(new F.GoogleAuthProvider(), {}).setCustomParameters({ prompt: 'select_account' })),
    // Leaves nothing behind on the device. Refuses while entries are still waiting to sync.
    async logout() {
      if (pending) throw { code: 'pending' };
      await F.signOut(auth); await F.terminate(db); await F.clearIndexedDbPersistence(db).catch(() => {});
    },
    open: (cb, err) => F.onSnapshot(F.collection(db, 'users', uid, 'books'), { includeMetadataChanges: true }, s => {
      pending = s.metadata.hasPendingWrites;
      cb({ docs: s.docs.map(d => ({ id: d.id, data: d.data() })), changed: s.docChanges().length > 0, fromCache: s.metadata.fromCache, pending });
    }, err),
    write(books) { const b = F.writeBatch(db); for (const [id, items] of books) b.set(book(id), { items }, { merge: true }); return b.commit(); },
    // Month and capital totals for the iPhone widget, at an address only the owner can create or change.
    publish: (key, text) => F.setDoc(F.doc(db, 'users', uid, 'pub', key), { j: text }),
    unpublish: key => F.writeBatch(db).delete(F.doc(db, 'users', uid, 'pub', key)).commit(),
    link: key => `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/(default)/documents/users/${uid}/pub/${key}`,
    settings: data => F.setDoc(book('settings'), data, { merge: true }),
  };
}

// Kept in memory only: used for ?demo and by the tests.
export function memoryStore(books = {}) {
  let cb = null;
  const merge = (a, b) => { for (const k in b) if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else a[k] = structuredClone(b[k]); };
  const fire = () => cb?.({ docs: Object.keys(books).map(id => ({ id, data: structuredClone(books[id]) })), changed: true, fromCache: false, pending: false });
  const put = (id, d) => merge(books[id] ??= {}, d);
  return {
    books, onUser: f => f({ name: 'Sample data', email: 'Nothing you change here is saved' }), login: async () => {}, logout: async () => {},
    open(f) { cb = f; setTimeout(fire); },
    async write(l) { for (const [id, items] of l) put(id, { items }); fire(); },
    async settings(d) { put('settings', d); fire(); },
    pub: {}, async publish(k, t) { this.pub[k] = t; }, async unpublish(k) { delete this.pub[k]; }, link: k => 'https://example.com/' + k,
  };
}

export function sampleBooks() {
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, books = {}, p2 = n => String(n).padStart(2, '0'); let k = 1;
  const put = (id, x) => ((books[id] ??= { items: {} }).items['s' + k++] = { ...x, k });
  const now = new Date(), D = [['Coffee', 'COFFEE', 35], ['Lunch', 'FOOD', 65], ['Dinner', 'FOOD', 70], ['Snack', 'SNACK/BEVERAGE', 20], ['Bus', 'TRANSPORT', 25]];
  for (let i = 13; i >= 0; i--) {
    const f = new Date(now.getFullYear(), now.getMonth() - i, 1), m = f.getFullYear() + '-' + p2(f.getMonth() + 1), last = i ? new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate() : now.getDate(), mid = d => m + '-' + p2(Math.min(d, last)), b = 'm-' + m;
    put(b, { n: 'Allowance', a: 10000, t: 'i', c: 'Salary', b: 'Bank', d: mid(1) });
    put(b, { n: 'Dime', a: 2000, t: 'e', c: 'INVEST', b: 'Bank', d: mid(3) }); put('inv', { p: 'dime', t: 'd', n: 'Monthly', a: 2000, d: mid(3) });
    put(b, { n: 'BTC', a: 300, t: 'e', c: 'INVEST', b: 'Bank', d: mid(4) }); put('inv', { p: 'btc', t: 'd', n: 'Monthly', a: 300, d: mid(4) });
    if (i % 3 === 0) put(b, { n: 'Bond', a: 145, t: 'i', c: 'Gov Bond', b: 'Bank', d: mid(9) });
    if (i % 2) put(b, { n: 'Books', a: 300 + Math.round(R() * 600), t: 'e', c: 'BOOK', b: 'Card', d: mid(15) });
    for (let d = 1; d <= last; d++) for (const [n, c, a] of D) if (R() < .52) put(b, { n, a: a + Math.round(R() * 18 - 6), t: 'e', c, b: R() < .6 ? 'Bank' : 'Card', d: mid(d) });
  }
  const y = now.getFullYear() - 1;
  put('inv', { p: 'bond', t: 'd', n: 'Savings bond', a: 20000, d: y + '-11-20' });
  for (const [n, t, a, q, bp, sp, d] of [['AAA', 's', 812.4, 500, 7.4, 9.05, y + '-10-08'], ['BBB', 's', -1460.2, 300, 21.5, 16.75, y + '-12-02'], ['AAA', 'v', 240, 500, , , y + '-05-19']]) put('inv', { p: 'th', t, n, a, q, bp, sp, d });
  books.settings = { bank: ['Bank', 'Card', 'Cash'], val: { dime: { v: 31250, d: iso(now) } } };
  function iso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  return books;
}
