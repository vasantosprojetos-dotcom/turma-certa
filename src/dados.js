import { useEffect, useState } from "react";
import { db, collection, query, where, onSnapshot } from "./firebase.js";

// Assina uma subcoleção da edição. Gestão: tudo (com filtros extras).
// Monitor: uma consulta por turma (as regras só liberam a própria turma).
export function useEscopo(edId, sub, turmas, gestao, extras = [], deps = []) {
  const [data, setData] = useState(null);
  const [pending, setPending] = useState(false);
  const [tent, setTent] = useState(0);
  const key = JSON.stringify([edId, sub, turmas, gestao, extras, ...deps, tent]);
  useEffect(() => {
    if (!edId) { setData(null); return; }
    const base = collection(db, "edicoes", edId, sub);
    const mk = (t) => {
      const cs = extras.map(([f, op, v]) => where(f, op, v));
      if (t) cs.push(where("turmaId", "==", t));
      return query(base, ...cs);
    };
    const qs = gestao ? [mk(null)] : (turmas || []).map(mk);
    if (!qs.length) { setData([]); return; }
    let tt;
    const parts = qs.map(() => null), pend = qs.map(() => false);
    const uns = qs.map((q, i) => onSnapshot(q, { includeMetadataChanges: true }, (s) => {
      parts[i] = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      pend[i] = s.metadata.hasPendingWrites;
      if (parts.every((p) => p)) { setData(parts.flat()); setPending(pend.some(Boolean)); }
    }, (e) => { console.warn(sub, e.code); parts[i] = []; if (parts.every((p) => p)) setData(parts.flat()); if (tent < 6) tt = setTimeout(() => setTent((x) => x + 1), 1500 * (tent + 1)); }));
    return () => { uns.forEach((u) => u()); clearTimeout(tt); };
  }, [key]);
  return [data, pending];
}
