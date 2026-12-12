import { useEffect, useState, useRef } from "react";
import { db, auth, collection, doc, onSnapshot, query, addDoc, serverTimestamp } from "./firebase.js";

export const PAPEIS = { monitor: "Monitor", coordenador: "Coordenador", gestor: "Gestor", admin: "Administrador" };
export const isGestao = (p) => ["coordenador", "gestor", "admin"].includes(p);
export const isGestor = (p) => ["gestor", "admin"].includes(p);

export const ALERTAS = {
  alergia: { icone: "⚠️", nome: "Alergia" },
  medicacao: { icone: "💊", nome: "Medicação" },
  agua: { icone: "🚫💧", nome: "Não entra na água" },
  alimentacao: { icone: "🍽️", nome: "Restrição alimentar" },
  deficiencia: { icone: "🧩", nome: "Deficiência/transtorno" },
  comportamento: { icone: "👀", nome: "Atenção comportamental" },
  nado: { icone: "🏊", nome: "Não nada sozinha" },
};
export const NADO = { autonomia: "Nada com autonomia", supervisao: "Nada, mas precisa de supervisão", aprendizagem: "Em fase de aprendizagem", nao: "Não sabe nadar" };
export const CATEGORIAS = ["Aluno", "Não aluno", "Bolsa funcionário 50%", "Filho(a) de professor(a) — valor de aluno", "Bolsa total — patrocinadora", "Cortesia"];
// Sinal de atenção: nome em vermelho quando a criança tem deficiência/neurodivergência ou alergia.
export const temAtencao = (c) => (c?.alertas || []).some((a) => a === "deficiencia" || a === "alergia");
export const clsAtencao = (c) => (temAtencao(c) ? "atencao" : "");
// Telefone no formato (31) 99999-9999 (limpa "=+55…" e números lidos como 31999999999.0).
export function fmtTel(v) {
  let d = String(v ?? "").replace(/\.0+$/, "").replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return String(v ?? "").trim();
}

export function norm(s) {
  return String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
export function slug(s) { return norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60); }
export function uid8() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

export function hojeISO(d = new Date()) {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export function fmtData(iso, comDia = true) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return (comDia ? DOW[dt.getDay()] + ", " : "") + `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}
export function fmtHora(t) {
  const d = t?.toDate ? t.toDate() : t instanceof Date ? t : t ? new Date(t) : null;
  if (!d) return "";
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
export function tsMillis(t) { return t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0; }
export function idade(nasc, ref) {
  if (!nasc) return null;
  const [y, m, d] = nasc.split("-").map(Number);
  const [ry, rm, rd] = (ref || hojeISO()).split("-").map(Number);
  let a = ry - y; if (rm < m || (rm === m && rd < d)) a--; return a;
}
export function horaAgora() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
export function minDe(hhmm) { const [h, m] = String(hhmm || "0:0").split(":").map(Number); return h * 60 + (m || 0); }

// Escolhe o dia do evento: hoje se for dia de colônia, senão o próximo (ou o último).
export function diaPadrao(datas = []) {
  const h = hojeISO();
  if (datas.includes(h)) return h;
  const prox = datas.find((d) => d > h);
  return prox || datas[datas.length - 1] || h;
}

export function esperadoNoDia(c, data) {
  if (!c.ativo && c.ativo !== undefined) return false;
  return !c.dias || c.dias.length === 0 || c.dias.includes(data);
}

// Calcula o estado de cada criança no dia a partir dos eventos (somente acréscimo).
export function estadoDoDia(eventos) {
  const cancel = new Set(eventos.filter((e) => e.tipo === "cancela").map((e) => e.refId));
  const val = eventos.filter((e) => e.tipo !== "cancela" && !cancel.has(e.id))
    .sort((a, b) => (a.horaLocal || 0) - (b.horaLocal || 0));
  const st = {};
  for (const e of val) {
    const s = (st[e.criancaId] ||= { presenca: null, saida: null, eventos: [] });
    s.eventos.push(e);
    if (e.tipo === "presente" || e.tipo === "tardia") s.presenca = e;
    if (e.tipo === "ausente" && !s.saida) s.presenca = e;
    if (e.tipo === "saida" && !s.saida) s.saida = e;
  }
  return st;
}
export function presente(s) { return s && s.presenca && (s.presenca.tipo === "presente" || s.presenca.tipo === "tardia"); }

// ---------- Hooks de dados ----------
export function useCol(ref, deps = []) {
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState({ pending: false, fromCache: true, error: null });
  const [tent, setTent] = useState(0);
  useEffect(() => {
    if (!ref) { setData(null); return; }
    let t;
    const un = onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setMeta({ pending: snap.metadata.hasPendingWrites, fromCache: snap.metadata.fromCache, error: null });
    }, (err) => { console.warn("consulta falhou", err.code); setMeta((m) => ({ ...m, error: err.message })); setData((d) => d || []); if (tent < 6) t = setTimeout(() => setTent((x) => x + 1), 1500 * (tent + 1)); });
    return () => { un(); clearTimeout(t); };
  }, [...deps, tent]);
  return [data, meta];
}
export function useDocData(ref, deps = []) {
  const [data, setData] = useState(undefined);
  const [tent, setTent] = useState(0);
  useEffect(() => {
    if (!ref) { setData(null); return; }
    let t;
    const un = onSnapshot(ref, (s) => setData(s.exists() ? { id: s.id, ...s.data() } : null),
      (err) => { console.warn("leitura falhou, tentando de novo", ref.path, err.code); setData((d) => (d === undefined ? null : d)); if (tent < 6) t = setTimeout(() => setTent((x) => x + 1), 1500 * (tent + 1)); });
    return () => { un(); clearTimeout(t); };
  }, [...deps, tent]);
  return data;
}
export function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const a = () => setOn(true), b = () => setOn(false);
    window.addEventListener("online", a); window.addEventListener("offline", b);
    return () => { window.removeEventListener("online", a); window.removeEventListener("offline", b); };
  }, []);
  return on;
}
export function useTick(ms = 30000) {
  const [, s] = useState(0);
  useEffect(() => { const t = setInterval(() => s((x) => x + 1), ms); return () => clearInterval(t); }, [ms]);
}

// ---------- Auditoria ----------
export function auditar(acao, alvo = {}, extra = {}) {
  const u = auth.currentUser;
  if (!u) return;
  addDoc(collection(db, "auditoria"), {
    uid: u.uid, email: u.email || "", acao, alvo, ...extra, em: serverTimestamp(), aparelho: navigator.userAgent.slice(0, 120),
  }).catch((e) => console.warn("auditoria", e));
}

// ---------- Excel (SheetJS sob demanda) ----------
let xlsxP = null;
export function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxP) xlsxP = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "xlsx.full.min.js";
    s.onload = () => res(window.XLSX); s.onerror = () => { xlsxP = null; rej(new Error("Não consegui carregar o leitor de planilhas. Verifique a internet.")); };
    document.head.appendChild(s);
  });
  return xlsxP;
}
export async function exportarExcel(nomeArquivo, abas) {
  const XLSX = await loadXLSX();
  const wb = XLSX.utils.book_new();
  for (const [nome, linhas] of Object.entries(abas)) {
    const ws = XLSX.utils.json_to_sheet(linhas.length ? linhas : [{ "(vazio)": "" }]);
    XLSX.utils.book_append_sheet(wb, ws, nome.slice(0, 31));
  }
  XLSX.writeFile(wb, nomeArquivo);
  auditar("exportacao", { arquivo: nomeArquivo });
}

export function telLink(t) { const d = String(t || "").replace(/\D/g, ""); return d ? `tel:${d.length <= 11 ? "+55" + d : "+" + d}` : null; }
export function usePrevious(v) { const r = useRef(); useEffect(() => { r.current = v; }); return r.current; }
