import { initializeApp } from "firebase/app";
import { connectFirestoreEmulator } from "firebase/firestore";
import { connectAuthEmulator } from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentSingleTabManager,
  collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc,
  onSnapshot, query, where, orderBy, limit, serverTimestamp, writeBatch, Timestamp
} from "firebase/firestore";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, setPersistence, browserLocalPersistence
} from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyANe-k5MF3o9aU2Lu1n4T1VOL7FYFF4hho",
  authDomain: "turma-certa-zum.firebaseapp.com",
  projectId: "turma-certa-zum",
  storageBucket: "turma-certa-zum.firebasestorage.app",
  messagingSenderId: "283196343617",
  appId: "1:283196343617:web:c2f851fb255ec5e9bf0dc0"
};

export const app = initializeApp(firebaseConfig);
let _db;
try {
  _db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager({}) }) });
} catch (e) {
  console.warn("Cache offline indisponível", e);
  _db = initializeFirestore(app, {});
}
export const db = _db;
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {});
// Ambiente de teste local (emulador): abra com ?emu=1 em localhost.
export const EMU = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("emu");
if (EMU) { window.__tc = { db: _db, doc, getDoc, getDocFromServer: null }; connectFirestoreEmulator(db, "127.0.0.1", 8085); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); }

export {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc,
  onSnapshot, query, where, orderBy, limit, serverTimestamp, writeBatch, Timestamp,
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail
};

// Endereços (e-mails) com acesso de Administrador antes de qualquer cadastro.
// Precisa ser igual à lista em firestore.rules.
