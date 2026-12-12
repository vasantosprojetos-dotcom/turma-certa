import React, { useState } from "react";
import { db, doc, setDoc, getDoc, collection, serverTimestamp } from "./firebase.js";
import { useApp, Btn, Card, Chip, Voltar, Campo, CORES, confirmar } from "./ui.jsx";
import { fmtData, slug, auditar, useCol, useDocData } from "./util.js";

const PADRAO = {
  id: "sd-dez-2026", nome: "Colônia Dez 2026", projeto: "Santa Dorotéia",
  datas: ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21", "2026-12-22", "2026-12-23"],
  turmas: [
    { id: "t35", nome: "3–5 · Vaga-lumes", faixa: "3 a 5 anos", cor: "#06B1CE" },
    { id: "t67", nome: "6–7 · Cometas", faixa: "6 e 7 anos", cor: "#C8578E" },
    { id: "t89", nome: "8–9 · Exploradores", faixa: "8 e 9 anos", cor: "#F5853F" },
    { id: "t1012", nome: "10–12 · Navegadores", faixa: "10 a 12 anos", cor: "#1B8A6B" },
  ],
  horaInicio: "13:00", horaFim: "18:00", limiteChamadaMin: 30, coordTel: "",
  locais: ["Quadra coberta (QC)", "Quadra externa", "Auditório (AG)", "Sala de artes (SA)", "Gramado", "Piscina", "Parquinho", "Refeitório", "Corredores/áreas externas"],
};

// Modelo da colônia do Loyola (dezembro de 2026). Locais ficam para a gestão preencher.
const LOYOLA = {
  id: "loyola-dez-2026", nome: "Colônia Dez 2026", projeto: "Colégio Loyola", cor: "#1B8A6B",
  datas: ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"],
  turmas: [
    { id: "t35", nome: "3–5 · Vaga-lumes", faixa: "3 a 5 anos", cor: "#06B1CE" },
    { id: "t67", nome: "6–7 · Cometas", faixa: "6 e 7 anos", cor: "#C8578E" },
    { id: "t812", nome: "8–12 · Exploradores", faixa: "8 a 12 anos", cor: "#F5853F" },
  ],
  horaInicio: "13:00", horaFim: "18:00", limiteChamadaMin: 30, coordTel: "",
  locais: [],
  passeio: { data: "2026-12-18", destino: "Complexo Esportivo da PUC Minas", saida: "", retorno: "" },
};
const MODELOS = { loyola: LOYOLA, doroteia: PADRAO };

// Liga ou desliga uma edição na lista de colônias ativas (sem perder as que já estavam).
export async function marcarAtiva(id, ativa) {
  const s = await getDoc(doc(db, "config", "app"));
  const c = s.exists() ? s.data() : {};
  const atual = c.edicoesAtivas?.length ? c.edicoesAtivas : c.edicaoAtiva ? [c.edicaoAtiva] : [];
  const lista = ativa ? [...new Set([...atual, id])] : atual.filter((x) => x !== id);
  await setDoc(doc(db, "config", "app"), { edicoesAtivas: lista, edicaoAtiva: lista[0] || null }, { merge: true });
}

export function ConfigEdicao({ primeira, nova }) {
  const ctx = useApp();
  const ed = nova ? MODELOS[nova] || LOYOLA : ctx.ed || LOYOLA;
  const [f, setF] = useState({ ...(nova || !ctx.ed ? {} : PADRAO), ...ed });
  const [novaData, setNovaData] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setT = (i, k, v) => set("turmas", f.turmas.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  async function salvar() {
    const id = (!nova && ctx.edId) || f.id || slug(f.projeto + "-" + f.nome);
    if (!f.coordTel && !confirmar("O telefone da coordenação está vazio. O botão Ajuda do monitor usa esse número. Salvar mesmo assim?")) return;
    const { id: _x, ...dados } = f;
    if (nova) { const ja = await getDoc(doc(db, "edicoes", id)); if (ja.exists() && !confirmar("Já existe uma colônia com o código " + id + ". Atualizar os dados dela?")) return; }
    await setDoc(doc(db, "edicoes", id), { ...dados, locais: (dados.locais || []).map((l) => l.trim()).filter(Boolean), datas: [...dados.datas].sort(), atualizadoEm: serverTimestamp() }, { merge: true });
    if (nova || !ctx.edId) await marcarAtiva(id, true);
    auditar("edicao_salva", { edicaoId: id });
    ctx.toast("Colônia salva");
    if (nova && ctx.trocar) ctx.trocar(id); else if (!primeira) ctx.voltar();
  }
  return (
    <>
      {primeira ? <><h1>Configurar a edição</h1><div className="alerta azul">Primeiro acesso: confira os dados da colônia e salve. Já deixei preenchido com a colônia do Loyola (14 a 18/12). Preencha o telefone da coordenação.</div></> : <Voltar onClick={ctx.voltar} titulo={nova ? "Nova colônia" : "Edição, datas e turmas"} />}
      {nova && <div className="alerta azul">Já deixei preenchido com o {f.projeto}. Confira, preencha o telefone da coordenação e os espaços da escola, e salve. A colônia nova fica ativa junto com as outras.</div>}
      <Card>
        <div className="grid2">
          <Campo label="Projeto (unidade)"><input value={f.projeto} onChange={(e) => set("projeto", e.target.value)} /></Campo>
          <Campo label="Nome da edição"><input value={f.nome} onChange={(e) => set("nome", e.target.value)} /></Campo>
          {nova && <Campo label="Código (não muda depois)"><input value={f.id || ""} onChange={(e) => set("id", slug(e.target.value))} /></Campo>}
          <Campo label="Cor da colônia (topo do app)"><input type="color" value={f.cor || "#1E7299"} onChange={(e) => set("cor", e.target.value)} style={{ padding: 4 }} /></Campo>
          <Campo label="Início das atividades"><input type="time" value={f.horaInicio} onChange={(e) => set("horaInicio", e.target.value)} /></Campo>
          <Campo label="Saída"><input type="time" value={f.horaFim} onChange={(e) => set("horaFim", e.target.value)} /></Campo>
          <Campo label="Chamada atrasada após (min)"><input type="number" value={f.limiteChamadaMin} onChange={(e) => set("limiteChamadaMin", Number(e.target.value))} /></Campo>
          <Campo label="Telefone da coordenação (botão Ajuda)"><input inputMode="tel" value={f.coordTel} onChange={(e) => set("coordTel", e.target.value)} placeholder="(31) 9…" /></Campo>
        </div>
      </Card>
      <Card>
        <h3>Dias da colônia</h3>
        <div className="row wrap">{f.datas.slice().sort().map((d) => <Chip key={d} c="on" style={{ padding: "8px 10px" }}>{fmtData(d)} <span style={{ cursor: "pointer" }} onClick={() => set("datas", f.datas.filter((x) => x !== d))}>✕</span></Chip>)}</div>
        <div className="row"><input type="date" value={novaData} onChange={(e) => setNovaData(e.target.value)} /><Btn v="sec" onClick={() => { if (novaData && !f.datas.includes(novaData)) set("datas", [...f.datas, novaData]); setNovaData(""); }}>Adicionar</Btn></div>
      </Card>
      <Card>
        <h3>Turmas</h3>
        {f.turmas.map((t, i) => (
          <div key={t.id} className="row" style={{ alignItems: "flex-end" }}>
            <Campo label="Nome"><input value={t.nome} onChange={(e) => setT(i, "nome", e.target.value)} /></Campo>
            <Campo label="Faixa"><input value={t.faixa} onChange={(e) => setT(i, "faixa", e.target.value)} /></Campo>
            <input type="color" value={t.cor} onChange={(e) => setT(i, "cor", e.target.value)} style={{ width: 52, padding: 4 }} />
            <Btn v="ghost" onClick={() => confirmar("Remover turma? Crianças dessa turma ficarão sem turma.") && set("turmas", f.turmas.filter((_, j) => j !== i))}>✕</Btn>
          </div>
        ))}
        <Btn v="sec sm" onClick={() => set("turmas", [...f.turmas, { id: "t" + Date.now().toString(36), nome: "Nova turma", faixa: "", cor: CORES[f.turmas.length % CORES.length] }])}>+ Turma</Btn>
        <div className="sub small">A faixa (ex.: “6 e 7 anos”) é usada para colocar cada criança na turma certa ao importar as inscrições.</div>
      </Card>
      <Card>
        <h3>Espaços da escola</h3>
        <div className="sub small">Um por linha (ex.: Quadra coberta, Piscina, Auditório). Aparecem como sugestão na programação e servem para avisar quando duas turmas marcam o mesmo espaço no mesmo horário. Se um espaço tiver “piscina” no nome, o app mostra o cartão de piscina para o monitor.</div>
        <textarea value={(f.locais || []).join("\n")} onChange={(e) => set("locais", e.target.value.split("\n"))} />
      </Card>
      <Card>
        <h3>Passeio (opcional)</h3>
        <label className="row" style={{ color: "inherit" }}><input type="checkbox" checked={!!f.passeio} onChange={(e) => set("passeio", e.target.checked ? { data: f.datas[f.datas.length - 1] || "", destino: "", saida: "", retorno: "" } : null)} style={{ width: 22, minHeight: 22 }} /> Esta colônia tem passeio</label>
        {f.passeio && <div className="grid2">
          <Campo label="Dia"><select value={f.passeio.data} onChange={(e) => set("passeio", { ...f.passeio, data: e.target.value })}>{f.datas.slice().sort().map((d) => <option key={d} value={d}>{fmtData(d)}</option>)}</select></Campo>
          <Campo label="Destino"><input value={f.passeio.destino} onChange={(e) => set("passeio", { ...f.passeio, destino: e.target.value })} /></Campo>
          <Campo label="Saída da escola"><input type="time" value={f.passeio.saida} onChange={(e) => set("passeio", { ...f.passeio, saida: e.target.value })} /></Campo>
          <Campo label="Retorno à escola"><input type="time" value={f.passeio.retorno} onChange={(e) => set("passeio", { ...f.passeio, retorno: e.target.value })} /></Campo>
        </div>}
      </Card>
      <Btn v="ok" className="full" onClick={salvar}>Salvar edição</Btn>
    </>
  );
}

// Lista de colônias: liga/desliga, abre e cria nova.
export function Edicoes() {
  const ctx = useApp();
  const [eds] = useCol(collection(db, "edicoes"), []);
  const cfg = useDocData(doc(db, "config", "app"), []);
  const ativas = cfg?.edicoesAtivas?.length ? cfg.edicoesAtivas : cfg?.edicaoAtiva ? [cfg.edicaoAtiva] : [];
  return (
    <>
      <Voltar onClick={ctx.voltar} titulo="Colônias (edições)" direita={<Btn v="sm" onClick={() => ctx.go("novaEdicao", { modelo: "loyola" })}>+ Nova</Btn>} />
      <div className="sub">As colônias ativas rodam ao mesmo tempo. Cada coordenador e cada monitor só vê a colônia em que foi convidado ou alocado.</div>
      <div className="lista">
        {(eds || []).sort((a, b) => (a.datas?.[0] || "").localeCompare(b.datas?.[0] || "")).map((e) => {
          const on = ativas.includes(e.id);
          return (
            <div key={e.id} className="item" style={{ borderLeft: `6px solid ${e.cor || "#1E7299"}` }}>
              <div style={{ flex: 1 }}><b>{e.projeto}</b> · {e.nome}<div className="sub small">{(e.datas || []).map((d) => fmtData(d, false)).join(", ")} · {(e.turmas || []).length} turmas · código {e.id}</div></div>
              <Chip c={on ? "verde" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={async () => { if (!on || confirmar("Desativar esta colônia? Ninguém mais a vê no app (os dados ficam guardados).")) { await marcarAtiva(e.id, !on); auditar(on ? "edicao_desativada" : "edicao_ativada", { edicaoId: e.id }); } }}>{on ? "ativa" : "inativa"}</Chip>
              {on && e.id !== ctx.edId && <Btn v="sec sm" onClick={() => ctx.trocar(e.id)}>Abrir</Btn>}
            </div>
          );
        })}
      </div>
      {!(eds || []).some((e) => e.id === "loyola-dez-2026") && <Btn v="ok" className="full" onClick={() => ctx.go("novaEdicao", { modelo: "loyola" })}>Criar a colônia do Loyola (14 a 18/12)</Btn>}
    </>
  );
}
