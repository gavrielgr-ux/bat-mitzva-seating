// One place for the Firebase connection. The web API key identifies the project and is not a secret;
// access is decided by the database rules plus knowing a record's unguessable id.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import { getDatabase, onValue, ref, update } from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-database.js';

const app = initializeApp({
  apiKey: 'AIzaSyBTNbSh9PgI9cTc67YyLjEuULkg6ACB6SA',
  authDomain: 'shopping-list-27ffd.firebaseapp.com',
  databaseURL: 'https://shopping-list-27ffd-default-rtdb.firebaseio.com',
  projectId: 'shopping-list-27ffd',
  appId: '1:512815948415:web:9e2b3d8d8e13d2dd44954a'
});
const auth = getAuth(app), db = getDatabase(app);
// The project's rules grant access to children of this node only.
const ROOT = 'shared-lists';

export async function signIn() {
  await auth.authStateReady();
  if (!auth.currentUser) await signInAnonymously(auth);
}
export const watch = (id, onData, onError) => onValue(ref(db, `${ROOT}/${id}`), s => onData(s.val()), onError);
export const watchConnection = fn => onValue(ref(db, '.info/connected'), s => fn(s.val() === true));
// `patch` maps paths below ROOT to values (null deletes). All of it lands, or none of it does.
export const write = patch => update(ref(db, ROOT), patch);
