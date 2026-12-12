import React, { useState, useMemo } from "react";
import { db, doc, setDoc, deleteDoc, collection, query, where, serverTimestamp } from "./firebase.js";
import { useApp, Btn, Card, Chip, Modal, Vazio, Campo, confirmar } from "./ui.jsx";
import { useCol, uid8, fmtHora, fmtData, hojeISO, tsMillis } from "./util.js";

export const NIVEIS = { info: ["Informação", "azul"], alerta: ["Alerta", "amarelo"], urgente: ["Urgente", "vermelho"] };

function useAvisos(ctx) {
  const [avisos] = useCol(ctx.edId ? collection(db, "edicoes", ctx.edId, "avisos") : null, [ctx.edId]);
  const [ciencias] = useCol(ctx.edId ? (ctx.gestao ? collection(db, "edicoes", ctx.edId, "ciencias") : query(collection(db, "edicoes", ctx.edId, "ciencias"), where("uid", "==", ctx.user.uid))) : null, [ctx.edId, ctx.gestao]);
  const meus = useMemo(() => {
    const hoje = hojeISO();
    return (avisos || []).filter((a) => !a.validade || a.validade >= hoje).filter((a) => {
      const p = a.publico || { tipo: "todos" };
      if (p.tipo === "todos") return true;
      if (p.tipo === "turma") return ctx.gestao || ctx.minhasTurmas.includes(p.valor);
      if (p.tipo === "monitor") return ctx.gestao || p.valor === ctx.user.uid;
      if (p.tipo === "funcao") return ctx.gestao || p.valor === ctx.papel;
      return true;
    }).sort((a, b) => (a.nivel === "urgente" ? -1 : 0) - (b.nivel === "urgente" ? -1 : 0) || (b.criadoLocal || 0) - (a.criadoLocal || 0));
  }, [avisos, ctx.minhasTurmas.join(), ctx.gestao]);
  const cientes = useMemo(() => new Set((ciencias || []).filter((c) => c.uid === ctx.user.uid).map((c) => c.avisoId)), [ciencias]);
  return { avisos: meus, ciencias: ciencias || [], cientes };
}

export function useAvisosNaoLidos(ctx) {
  const { avisos, cientes } = useAvisos(ctx);
  if (ctx.gestao) return 0;
  return avisos.filter((a) => !cientes.has(a.id)).length;
}

function darCiencia(ctx, a) {
  setDoc(doc(db, "edicoes", ctx.edId, "ciencias", `${a.id}_${ctx.user.uid}`), { avisoId: a.id, uid: ctx.user.uid, nome: ctx.perfil.nome, em: serverTimestamp() }).catch((e) => ctx.toast(e.message));
}

export function AvisosBanner() {
  const ctx = useApp();
  const { avisos, cientes } = useAvisos(ctx);
  const pend = avisos.filter((a) => (a.nivel === "urgente" || a.nivel === "alerta") && !cientes.has(a.id));
  return pend.map((a) => (
    <div key={a.id} className={"alerta " + (a.nivel === "urgente" ? "vermelho" : "amarelo")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div><b>{a.nivel === "urgente" ? "🚨 URGENTE" : "⚠️ ALERTA DA GESTÃO"}:</b> {a.titulo}</div>
      {a.texto && <div className="pre small">{a.texto}</div>}
      <Btn v="sec sm" style={{ alignSelf: "flex-end" }} onClick={() => darCiencia(ctx, a)}>Ciente</Btn>
    </div>
  ));
}

export function AvisosMonitor() {
  const ctx = useApp();
  const { avisos, cientes } = useAvisos(ctx);
  return (
    <>
      <div className="row between"><h1>Avisos</h1><Btn v="sec sm" onClick={() => ctx.go("meusRegistros")}>Meus registros</Btn></div>
      {!avisos.length && <Vazio>Nenhum aviso.</Vazio>}
      <div className="lista">
        {avisos.map((a) => (
          <Card key={a.id} style={{ borderLeft: `6px solid ${a.nivel === "urgente" ? "#B42318" : a.nivel === "alerta" ? "#F5853F" : "#1E7299"}` }}>
            <div className="row wrap"><Chip c={NIVEIS[a.nivel]?.[1]}>{NIVEIS[a.nivel]?.[0]}</Chip><span className="sub small">{fmtData(a.dataISO, false)} {fmtHora(a.criadoLocal)} · {a.autorNome}</span></div>
            <b>{a.titulo}</b>
            {a.texto && <div className="pre">{a.texto}</div>}
            {cientes.has(a.id) ? <span className="sub small">✔ Ciente</span> : <Btn v="sec sm" style={{ alignSelf: "flex-start" }} onClick={() => darCiencia(ctx, a)}>{a.nivel === "info" ? "Marcar como lido" : "Ciente"}</Btn>}
          </Card>
        ))}
      </div>
    </>
  );
}

export function AvisosGestao() {
  const ctx = useApp();
  const { avisos, ciencias } = useAvisos(ctx);
  const [novo, setNovo] = useState(false);
  const [aloc] = useCol(collection(db, "edicoes", ctx.edId, "alocacoes"), [ctx.edId]);
  const destinatarios = (a) => {
    const p = a.publico || { tipo: "todos" };
    const l = (aloc || []).filter((x) => p.tipo === "todos" || (p.tipo === "turma" && (x.turmas || []).includes(p.valor)) || (p.tipo === "monitor" && x.id === p.valor));
    return l;
  };
  return (
    <>
      <div className="row between"><h1>Avisos</h1><Btn onClick={() => setNovo(true)}>+ Novo aviso</Btn></div>
      <div className="lista">
        {avisos.map((a) => {
          const dest = destinatarios(a);
          const cs = new Set(ciencias.filter((c) => c.avisoId === a.id).map((c) => c.uid));
          const faltam = dest.filter((d) => !cs.has(d.id));
          return (
            <Card key={a.id}>
              <div className="row wrap between"><div className="row wrap"><Chip c={NIVEIS[a.nivel]?.[1]}>{NIVEIS[a.nivel]?.[0]}</Chip><span className="sub small">{fmtData(a.dataISO, false)} {fmtHora(a.criadoLocal)} · {a.autorNome} · para {a.publicoNome || "todos"}</span></div>
                <Btn v="ghost sm" onClick={() => confirmar("Apagar este aviso?") && deleteDoc(doc(db, "edicoes", ctx.edId, "avisos", a.id))}>Apagar</Btn></div>
              <b>{a.titulo}</b>{a.texto && <div className="pre small">{a.texto}</div>}
              <div className="small">✔ {cs.size} ciente(s){faltam.length ? <> · <span style={{ color: "#B42318" }}>faltam: {faltam.map((f) => f.nome).join(", ")}</span></> : ""}</div>
            </Card>
          );
        })}
        {!avisos.length && <Vazio>Nenhum aviso enviado.</Vazio>}
      </div>
      {novo && <NovoAviso aloc={aloc || []} onClose={() => setNovo(false)} />}
    </>
  );
}

export function NovoAviso({ aloc, onClose, inicial }) {
  const ctx = useApp();
  const [f, setF] = useState(inicial || { titulo: "", texto: "", nivel: "info", tipo: "todos", valor: "", validade: "" });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  function enviar() {
    if (!f.titulo.trim()) return ctx.toast("Escreva o título");
    if (f.nivel === "urgente" && !confirmar("Enviar aviso URGENTE? Todos os destinatários verão uma faixa vermelha até confirmar.")) return;
    const publicoNome = f.tipo === "todos" ? "todos" : f.tipo === "turma" ? ctx.turmaMap[f.valor]?.nome : f.tipo === "monitor" ? aloc.find((a) => a.id === f.valor)?.nome : f.valor;
    setDoc(doc(db, "edicoes", ctx.edId, "avisos", uid8()), {
      titulo: f.titulo.trim(), texto: f.texto.trim(), nivel: f.nivel, publico: { tipo: f.tipo, valor: f.valor || null }, publicoNome,
      validade: f.validade || null, autor: ctx.user.uid, autorNome: ctx.perfil.nome, criadoEm: serverTimestamp(), criadoLocal: Date.now(), dataISO: hojeISO(),
    }).catch((e) => ctx.toast(e.message));
    ctx.toast("Aviso enviado"); onClose();
  }
  return (
    <Modal titulo="Novo aviso" onClose={onClose}>
      <Campo label="Título"><input value={f.titulo} onChange={(e) => set("titulo", e.target.value)} /></Campo>
      <Campo label="Texto"><textarea value={f.texto} onChange={(e) => set("texto", e.target.value)} /></Campo>
      <label>Nível</label>
      <div className="row">{Object.entries(NIVEIS).map(([k, [n, c]]) => <Chip key={k} c={f.nivel === k ? "on" : c} style={{ cursor: "pointer", padding: "10px 12px" }} onClick={() => set("nivel", k)}>{n}</Chip>)}</div>
      <div className="sub small">Informação: sem destaque. Alerta: muda o que a pessoa faz hoje, pede “Ciente”. Urgente: segurança, faixa vermelha até “Ciente”.</div>
      <Campo label="Para quem"><select value={f.tipo} onChange={(e) => { set("tipo", e.target.value); set("valor", ""); }}>
        <option value="todos">Todos</option><option value="turma">Uma turma</option><option value="monitor">Um monitor</option>
      </select></Campo>
      {f.tipo === "turma" && <select value={f.valor} onChange={(e) => set("valor", e.target.value)}><option value="">—</option>{(ctx.ed.turmas || []).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>}
      {f.tipo === "monitor" && <select value={f.valor} onChange={(e) => set("valor", e.target.value)}><option value="">—</option>{aloc.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select>}
      <Campo label="Válido até (opcional)"><input type="date" value={f.validade} onChange={(e) => set("validade", e.target.value)} /></Campo>
      <Btn v={f.nivel === "urgente" ? "danger" : ""} className="full" style={{ marginTop: 12 }} onClick={enviar}>Enviar aviso</Btn>
    </Modal>
  );
}
