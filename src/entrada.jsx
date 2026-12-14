import React, { useState } from "react";
import { db, doc, setDoc } from "./firebase.js";
import { useApp, Btn, Card, Chip, Voltar, Vazio } from "./ui.jsx";
import { ALERTAS, clsAtencao, esperadoNoDia, estadoDoDia, presente, fmtData, norm, useDocData, idade } from "./util.js";

// Conferência geral da entrada (só coordenação): todas as crianças do dia em ordem alfabética,
// independente da chamada dos monitores. Fica em edicoes/{ed}/entrada/{data}: { marcas: { criancaId: horaLocal | null } }.
export function Entrada() {
  const ctx = useApp();
  const { criancas, ed, edId, data, setData, turmaMap, eventos, voltar } = ctx;
  const reg = useDocData(doc(db, "edicoes", edId, "entrada", data), [edId, data]);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("faltam");
  const [local, setLocal] = useState({});
  const marcas = { ...(reg?.marcas || {}), ...local };
  const st = estadoDoDia(eventos || []);
  const doDia = (criancas || []).filter((c) => c.ativo !== false && esperadoNoDia(c, data)).sort((a, b) => a.nome.localeCompare(b.nome));
  const chegou = (c) => !!marcas[c.id];
  const n = doDia.filter(chegou).length;
  const lista = doDia.filter((c) => (!busca || norm(c.nome + " " + (c.apelido || "")).includes(norm(busca)))
    && (filtro === "todas" || (filtro === "faltam" ? !chegou(c) : chegou(c))));
  // divergências com a chamada dos monitores
  const naChamada = (c) => presente(st[c.id]);
  const diverg = doDia.filter((c) => chegou(c) !== !!naChamada(c) && st[c.id]?.presenca);
  function marcar(c) {
    const v = chegou(c) ? null : Date.now();
    if (!v && !confirm(`Desmarcar a entrada de ${c.nome}?`)) return;
    setLocal((m) => ({ ...m, [c.id]: v }));
    setDoc(doc(db, "edicoes", edId, "entrada", data), { data, marcas: { [c.id]: v }, atualizadoPor: ctx.perfil.nome, atualizadoEm: Date.now() }, { merge: true })
      .catch((e) => ctx.toast("Não salvou: " + e.message));
  }
  const hora = (t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <Voltar onClick={voltar} titulo="Entrada · conferência geral" direita={<Btn v="sec sm noprint" onClick={() => window.print()}>Imprimir</Btn>} />
      <div className="row wrap noprint">{(ed.datas || []).map((d) => <Chip key={d} c={d === data ? "on" : ""} style={{ cursor: "pointer", padding: "6px 10px" }} onClick={() => setData(d)}>{fmtData(d, false)}</Chip>)}</div>
      <Card>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
          <div><div className="sub small">Chegaram · {fmtData(data)}</div><div className="zt" style={{ fontSize: 36 }}>{n}/{doDia.length}</div></div>
          <div className="sub small" style={{ textAlign: "right" }}>Lista só da coordenação.<br />Não muda a chamada dos monitores.</div>
        </div>
      </Card>
      {diverg.length > 0 && (
        <div className="alerta amarelo">
          <b>Diferente da chamada dos monitores:</b>
          {diverg.map((c) => <div key={c.id}>• {c.nome}: {chegou(c) ? "você marcou chegada, monitor marcou falta" : "monitor marcou presente, você não marcou chegada"}</div>)}
        </div>
      )}
      <div className="row wrap noprint">
        {[["faltam", `Faltam chegar (${doDia.length - n})`], ["chegaram", `Chegaram (${n})`], ["todas", `Todas (${doDia.length})`]].map(([k, t]) => <Chip key={k} c={filtro === k ? "on" : ""} style={{ cursor: "pointer", padding: "8px 12px" }} onClick={() => setFiltro(k)}>{t}</Chip>)}
      </div>
      <input className="noprint" placeholder="Buscar pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {!lista.length && <Vazio>{filtro === "faltam" && doDia.length ? "Todas as crianças chegaram ✔" : "Nenhuma criança nesta lista."}</Vazio>}
      <div className="lista">
        {lista.map((c) => {
          const on = chegou(c);
          const t = turmaMap[c.turmaId];
          return (
            <div key={c.id} className="item click" onClick={() => marcar(c)} style={{ borderLeft: `6px solid ${t?.cor || "#ccc"}`, background: on ? "#E5F6EF" : "#fff", minHeight: 60 }}>
              <div style={{ flex: 1 }}>
                <b className={clsAtencao(c)}>{c.nome}</b> {(c.alertas || []).map((a) => ALERTAS[a]?.icone).join(" ")}
                <div className="sub small">{t?.nome || "sem turma"}{c.nascimento ? ` · ${idade(c.nascimento, ed.datas?.[0])} anos` : ""}{on ? ` · chegou ${hora(marcas[c.id])}` : ""}</div>
              </div>
              <span style={{ fontSize: 28 }}>{on ? "✅" : "⬜"}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}
