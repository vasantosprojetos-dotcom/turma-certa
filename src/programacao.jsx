import React, { useState, useMemo } from "react";
import { db, doc, setDoc, deleteDoc, collection, query, where, writeBatch, serverTimestamp, getDocs } from "./firebase.js";
import { useApp, Btn, Card, Chip, Modal, Voltar, Vazio, Campo, confirmar } from "./ui.jsx";
import { useCol, slug, uid8, fmtData, loadXLSX, auditar, hojeISO, norm } from "./util.js";
import { lerProgramacao, lerMateriais, casarMateriais } from "./planilhas.js";

const STATUS_BL = { previsto: ["Previsto", ""], alterado: ["Alterado", "amarelo"], cancelado: ["Cancelado", "vermelho"], realizado: ["Realizado", "verde"] };
export const idBloco = (b) => slug(`${b.turmaId}-${b.data}-${b.inicio}`);

function useProg(turmaFiltro) {
  const { edId } = useApp();
  const [blocos] = useCol(turmaFiltro ? query(collection(db, "edicoes", edId, "blocos"), where("turmaId", "==", turmaFiltro)) : collection(db, "edicoes", edId, "blocos"), [edId, turmaFiltro]);
  const [mats] = useCol(turmaFiltro ? query(collection(db, "edicoes", edId, "materiais"), where("turmaId", "==", turmaFiltro)) : collection(db, "edicoes", edId, "materiais"), [edId, turmaFiltro]);
  return [blocos, mats];
}

function MateriaisLista({ itens }) {
  if (!itens?.length) return null;
  return <ul style={{ margin: "4px 0 0", paddingLeft: 18 }} className="small">{itens.map((m, i) => <li key={i}>{m.item}{m.qtd ? <> — <b>{m.qtd}</b></> : ""}</li>)}</ul>;
}

export function ProgramacaoMonitor() {
  const ctx = useApp();
  const { ed, minhasTurmas, turmaMap, voltar, data } = ctx;
  const [turmaId, setTurmaId] = useState(minhasTurmas[0]);
  const [dia, setDia] = useState(data);
  const [blocos, mats] = useProg(turmaId);
  const doDia = (blocos || []).filter((b) => b.data === dia).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const soltos = (mats || []).filter((m) => m.data === dia && !m.blocoId);
  return (
    <>
      <Voltar onClick={voltar} titulo="Programação" />
      {minhasTurmas.length > 1 && <div className="row wrap">{minhasTurmas.map((t) => <Chip key={t} c={t === turmaId ? "on" : ""} style={{ cursor: "pointer", padding: "8px 12px" }} onClick={() => setTurmaId(t)}>{turmaMap[t]?.nome}</Chip>)}</div>}
      <div className="row wrap">{(ed.datas || []).map((d) => <Chip key={d} c={d === dia ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => setDia(d)}>{fmtData(d)}</Chip>)}</div>
      {doDia[0]?.tema && <div className="kicker">★ {doDia[0].tema}</div>}
      <div className="lista">
        {doDia.map((b) => {
          const ms = (mats || []).filter((m) => m.blocoId === b.id);
          return (
            <Card key={b.id} style={{ opacity: b.status === "cancelado" ? 0.5 : 1 }}>
              <div className="row between"><b>{b.inicio}–{b.fim}</b>{b.status && b.status !== "previsto" && <Chip c={STATUS_BL[b.status][1]}>{STATUS_BL[b.status][0]}</Chip>}</div>
              <div className="zt" style={{ fontSize: 18, fontWeight: 700, textDecoration: b.status === "cancelado" ? "line-through" : "none" }}>{b.titulo}</div>
              {b.local && <div className="sub small">📍 {b.local}</div>}
              {b.obs && <div className="small pre">{b.obs}</div>}
              {ms.length > 0 && <details><summary className="small" style={{ cursor: "pointer" }}>🎒 Materiais ({ms.length})</summary><MateriaisLista itens={ms} /></details>}
            </Card>
          );
        })}
        {!doDia.length && <Vazio>Sem programação lançada para este dia.</Vazio>}
        {soltos.length > 0 && <Card><b>🎒 Outros materiais lançados para o dia</b><MateriaisLista itens={soltos.map((m) => ({ ...m, item: `${m.brincadeira}: ${m.item}` }))} /></Card>}
      </div>
    </>
  );
}

export function ProgramacaoGestao() {
  const ctx = useApp();
  const { ed, edId, turmaMap, voltar, data } = ctx;
  const [blocos, mats] = useProg(null);
  const [dia, setDia] = useState(data);
  const [aba, setAba] = useState("grade");
  const [edit, setEdit] = useState(null);
  const turmas = ed.turmas || [];
  const doDia = (blocos || []).filter((b) => b.data === dia);
  const horas = [...new Set(doDia.map((b) => b.inicio))].sort();
  async function duplicarDia() {
    const destino = prompt(`Copiar a programação de ${fmtData(dia)} para qual dia? (dd/mm)`);
    if (!destino) return;
    const m = destino.match(/(\d{1,2})\/(\d{1,2})/); if (!m) return;
    const alvo = `${dia.slice(0, 4)}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (!(ed.datas || []).includes(alvo)) return ctx.toast("Esse dia não está na edição");
    const b = writeBatch(db);
    doDia.forEach((x) => { const { id, ...r } = x; const n = { ...r, data: alvo, status: "previsto", editadoManual: true }; b.set(doc(db, "edicoes", edId, "blocos", idBloco(n)), n); });
    await b.commit(); ctx.toast("Dia copiado"); setDia(alvo);
  }
  return (
    <>
      <Voltar onClick={voltar} titulo="Programação" />
      <div className="row wrap">{[["grade", "Grade"], ["materiais", "Materiais do dia"], ["importar", "Importar planilhas"]].map(([k, n]) => <Chip key={k} c={aba === k ? "on" : ""} style={{ cursor: "pointer", padding: "10px 14px", fontSize: 14 }} onClick={() => setAba(k)}>{n}</Chip>)}</div>
      {aba !== "importar" && <div className="row wrap">{(ed.datas || []).map((d) => <Chip key={d} c={d === dia ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => setDia(d)}>{fmtData(d)}</Chip>)}</div>}
      {aba === "grade" && <>
        <div className="row wrap"><Btn v="sm" onClick={() => setEdit({ data: dia, turmaId: turmas[0]?.id, inicio: "13:00", fim: "13:45", titulo: "", local: "", status: "previsto" })}>+ Bloco</Btn><Btn v="sec sm" onClick={duplicarDia}>Copiar este dia para…</Btn></div>
        <div className="scrollx"><table className="t">
          <thead><tr><th>Hora</th>{turmas.map((t) => <th key={t.id} style={{ borderTop: `4px solid ${t.cor}` }}>{t.nome}</th>)}</tr></thead>
          <tbody>{horas.map((h) => (
            <tr key={h}><td><b>{h}</b></td>{turmas.map((t) => {
              const bs = doDia.filter((b) => b.turmaId === t.id && b.inicio === h);
              return <td key={t.id}>{bs.map((b) => (
                <div key={b.id} onClick={() => setEdit(b)} style={{ cursor: "pointer", opacity: b.status === "cancelado" ? 0.5 : 1 }}>
                  <b>{b.titulo}</b><div className="sub small">até {b.fim}{b.local ? ` · ${b.local}` : ""}</div>
                  {b.status && b.status !== "previsto" && <Chip c={STATUS_BL[b.status][1]}>{STATUS_BL[b.status][0]}</Chip>}
                  {(mats || []).some((m) => m.blocoId === b.id) && <span className="small"> 🎒{(mats || []).filter((m) => m.blocoId === b.id).length}</span>}
                </div>))}</td>;
            })}</tr>
          ))}</tbody>
        </table></div>
        {!horas.length && <Vazio>Sem programação neste dia. Use “Importar planilhas”.</Vazio>}
        <Conflitos blocos={doDia} />
      </>}
      {aba === "materiais" && <MateriaisDia mats={(mats || []).filter((m) => m.data === dia)} blocos={blocos || []} />}
      {aba === "importar" && <ImportarPlanilhas blocos={blocos || []} />}
      {edit && <EditarBloco b={edit} mats={(mats || []).filter((m) => m.blocoId === edit.id)} onClose={() => setEdit(null)} />}
    </>
  );
}

function Conflitos({ blocos }) {
  const { turmaMap } = useApp();
  const conf = [];
  const comLocal = blocos.filter((b) => b.local && b.status !== "cancelado");
  for (let i = 0; i < comLocal.length; i++) for (let j = i + 1; j < comLocal.length; j++) {
    const a = comLocal[i], b = comLocal[j];
    if (a.turmaId !== b.turmaId && norm(a.local) === norm(b.local) && a.inicio < b.fim && b.inicio < a.fim && !a.conjunta && !b.conjunta) conf.push(`${a.local}: ${turmaMap[a.turmaId]?.nome} (${a.inicio}) e ${turmaMap[b.turmaId]?.nome} (${b.inicio})`);
  }
  return conf.length ? <div className="alerta amarelo">Conflito de local: {conf.join(" · ")}</div> : null;
}

function MateriaisDia({ mats, blocos }) {
  const { turmaMap, ed } = useApp();
  const total = {};
  mats.forEach((m) => { const k = norm(m.item); (total[k] ||= { item: m.item, linhas: [] }).linhas.push(m); });
  return (
    <>
      <div className="sub">Lista de separação: tudo que as turmas lançaram para o dia, por turma e brincadeira.</div>
      <Btn v="sec sm" className="noprint" onClick={() => window.print()}>🖨️ Imprimir</Btn>
      {(ed.turmas || []).map((t) => {
        const ms = mats.filter((m) => m.turmaId === t.id);
        if (!ms.length) return null;
        const porB = {}; ms.forEach((m) => (porB[m.brincadeira || "—"] ||= []).push(m));
        return (
          <Card key={t.id} style={{ borderLeft: `6px solid ${t.cor}` }}>
            <h3>{t.nome}</h3>
            {Object.entries(porB).map(([b, l]) => <div key={b}><b>{b}</b>{!l[0].blocoId && <Chip c="amarelo">não está na programação deste dia</Chip>}<MateriaisLista itens={l} /></div>)}
          </Card>
        );
      })}
      {!mats.length && <Vazio>Nenhum material lançado para este dia.</Vazio>}
    </>
  );
}

function EditarBloco({ b, mats, onClose }) {
  const ctx = useApp();
  const { ed, edId } = ctx;
  const [f, setF] = useState({ ...b });
  const [ativs] = useCol(collection(db, "atividades"), []);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  async function salvar() {
    if (!f.titulo.trim()) return ctx.toast("Escreva a atividade");
    const { id, ...r } = f;
    const novoId = id || idBloco(r);
    const mudou = id && (b.inicio !== f.inicio || b.fim !== f.fim || b.local !== f.local || b.titulo !== f.titulo || b.status !== f.status);
    const status = mudou && f.status === "previsto" ? "alterado" : f.status;
    await setDoc(doc(db, "edicoes", edId, "blocos", novoId), { ...r, status, atividadeNome: r.titulo, editadoManual: true, atualizadoEm: serverTimestamp() });
    if (mudou && f.data >= hojeISO()) {
      await setDoc(doc(db, "edicoes", edId, "avisos", uid8()), {
        titulo: `Programação alterada · ${fmtData(f.data)}`, texto: `${b.inicio} ${b.titulo}${b.local ? " (" + b.local + ")" : ""} → ${status === "cancelado" ? "CANCELADO" : `${f.inicio}–${f.fim} ${f.titulo}${f.local ? " (" + f.local + ")" : ""}`}`,
        nivel: f.data === hojeISO() ? "alerta" : "info", publico: { tipo: "turma", valor: f.turmaId }, publicoNome: ctx.turmaMap[f.turmaId]?.nome,
        autor: ctx.user.uid, autorNome: ctx.perfil.nome, criadoEm: serverTimestamp(), criadoLocal: Date.now(), dataISO: hojeISO(), automatico: true,
      });
    }
    ctx.toast(mudou ? "Salvo; monitores da turma avisados" : "Salvo"); onClose();
  }
  return (
    <Modal titulo={b.id ? "Editar bloco" : "Novo bloco"} onClose={onClose}>
      <div className="grid2">
        <Campo label="Turma"><select value={f.turmaId} onChange={(e) => set("turmaId", e.target.value)} disabled={!!b.id}>{(ed.turmas || []).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></Campo>
        <Campo label="Dia"><select value={f.data} onChange={(e) => set("data", e.target.value)} disabled={!!b.id}>{(ed.datas || []).map((d) => <option key={d} value={d}>{fmtData(d)}</option>)}</select></Campo>
        <Campo label="Início"><input type="time" value={f.inicio} onChange={(e) => set("inicio", e.target.value)} /></Campo>
        <Campo label="Fim"><input type="time" value={f.fim} onChange={(e) => set("fim", e.target.value)} /></Campo>
      </div>
      <Campo label="Atividade"><input list="ativs" value={f.titulo} onChange={(e) => set("titulo", e.target.value)} /><datalist id="ativs">{(ativs || []).map((a) => <option key={a.id} value={a.nome} />)}</datalist></Campo>
      <Campo label="Local"><input list="locais" value={f.local || ""} onChange={(e) => set("local", e.target.value)} /><datalist id="locais">{(ed.locais || []).map((l) => <option key={l} value={l} />)}</datalist></Campo>
      <Campo label="Status"><select value={f.status || "previsto"} onChange={(e) => set("status", e.target.value)}>{Object.entries(STATUS_BL).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
      <label className="row" style={{ color: "inherit" }}><input type="checkbox" checked={!!f.conjunta} onChange={(e) => set("conjunta", e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Atividade conjunta (pode dividir local com outra turma)</label>
      <Campo label="Observações"><textarea value={f.obs || ""} onChange={(e) => set("obs", e.target.value)} /></Campo>
      {mats.length > 0 && <Card><b>🎒 Materiais lançados</b><MateriaisLista itens={mats} /></Card>}
      <div className="grid2" style={{ marginTop: 12 }}>
        {b.id ? <Btn v="danger" onClick={async () => { if (confirmar("Apagar este bloco?")) { await deleteDoc(doc(db, "edicoes", edId, "blocos", b.id)); onClose(); } }}>Apagar</Btn> : <span />}
        <Btn v="ok" onClick={salvar}>Salvar</Btn>
      </div>
    </Modal>
  );
}

function ImportarPlanilhas({ blocos }) {
  const ctx = useApp();
  const { ed, edId } = ctx;
  const [prog, setProg] = useState(null); const [mat, setMat] = useState(null); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const ano = Number((ed.datas?.[0] || hojeISO()).slice(0, 4));
  async function ler(file, tipo) {
    setMsg("");
    try {
      const XLSX = await loadXLSX();
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      if (tipo === "prog") setProg(lerProgramacao(XLSX, wb, ed.turmas || [], ano));
      else setMat(lerMateriais(XLSX, wb, ed.turmas || [], ano));
    } catch (e) { setMsg(e.message); }
  }
  async function gravarProg() {
    setBusy(true);
    try {
      const manuais = new Set(blocos.filter((b) => b.editadoManual).map((b) => b.id));
      const novos = new Set(prog.blocos.map(idBloco));
      const ops = [];
      blocos.filter((b) => !b.editadoManual && !novos.has(b.id)).forEach((b) => ops.push(["del", doc(db, "edicoes", edId, "blocos", b.id)]));
      prog.blocos.forEach((b) => { const id = idBloco(b); if (!manuais.has(id)) ops.push(["set", doc(db, "edicoes", edId, "blocos", id), { ...b, atividadeNome: b.titulo, status: "previsto", origem: "planilha" }]); });
      for (let i = 0; i < ops.length; i += 400) { const w = writeBatch(db); ops.slice(i, i + 400).forEach(([t, r, d]) => (t === "del" ? w.delete(r) : w.set(r, d))); await w.commit(); }
      auditar("importar_programacao", {}, { blocos: prog.blocos.length });
      setMsg(`Programação gravada: ${prog.blocos.length} blocos. ${manuais.size ? `${manuais.size} bloco(s) editados à mão foram mantidos.` : ""}`); setProg(null);
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  }
  async function gravarMat() {
    setBusy(true);
    try {
      const atuais = blocos.map((b) => ({ ...b }));
      const casados = casarMateriais(atuais, mat.materiais);
      const idPorKey = Object.fromEntries(atuais.map((b) => [`${b.turmaId}|${b.data}|${b.inicio}`, b.id]));
      const antigos = await getDocs(collection(db, "edicoes", edId, "materiais"));
      const ops = [];
      antigos.docs.forEach((d) => ops.push(["del", d.ref]));
      casados.forEach((m, i) => ops.push(["set", doc(db, "edicoes", edId, "materiais", `m${String(i).padStart(4, "0")}`), { turmaId: m.turmaId, data: m.data, brincadeira: m.brincadeira, item: m.item, qtd: m.qtd, blocoId: m.blocoKey ? idPorKey[m.blocoKey] || null : null }]));
      for (let i = 0; i < ops.length; i += 400) { const w = writeBatch(db); ops.slice(i, i + 400).forEach(([t, r, d]) => (t === "del" ? w.delete(r) : w.set(r, d))); await w.commit(); }
      const sem = casados.filter((m) => !m.blocoKey);
      auditar("importar_materiais", {}, { itens: casados.length });
      setMsg(`Materiais gravados: ${casados.length} itens. ${sem.length ? `${new Set(sem.map((m) => m.turmaId + m.data + m.brincadeira)).size} brincadeira(s) da lista não batem com a programação do mesmo dia (aparecem como “não está na programação”).` : ""}`); setMat(null);
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  }
  return (
    <>
      <Card>
        <h3>Programação (planilha das famílias)</h3>
        <div className="sub small">Uma aba por turma, com colunas HORA + dia. Blocos editados à mão no app são mantidos.</div>
        <input type="file" accept=".xlsx" onChange={(e) => e.target.files[0] && ler(e.target.files[0], "prog")} />
        {prog && <>
          <div className="small">{prog.blocos.length} blocos · {(ed.turmas || []).map((t) => `${t.nome}: ${prog.blocos.filter((b) => b.turmaId === t.id).length}`).join(" · ")}</div>
          {prog.avisos.map((a) => <div key={a} className="alerta amarelo small">{a}</div>)}
          <Btn v="ok" disabled={busy} onClick={gravarProg}>Gravar programação</Btn>
        </>}
      </Card>
      <Card>
        <h3>Lista de materiais (preenchida pelos monitores)</h3>
        <div className="sub small">Uma aba por turma, com Brincadeira / Material / Quantidade por dia. Reimportar substitui a lista anterior.</div>
        <input type="file" accept=".xlsx" onChange={(e) => e.target.files[0] && ler(e.target.files[0], "mat")} />
        {mat && <>
          <div className="small">{mat.materiais.length} itens · {(ed.turmas || []).map((t) => `${t.nome}: ${mat.materiais.filter((b) => b.turmaId === t.id).length}`).join(" · ")}</div>
          <Btn v="ok" disabled={busy} onClick={gravarMat}>Gravar materiais</Btn>
        </>}
      </Card>
      {msg && <div className="alerta azul">{msg}</div>}
    </>
  );
}
