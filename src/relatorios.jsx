import React, { useState } from "react";
import { db, doc, setDoc, getDocs, collection, query, where, orderBy, limit, serverTimestamp } from "./firebase.js";
import { useApp, Btn, Card, Chip, Voltar, Vazio } from "./ui.jsx";
import { useCol, exportarExcel, fmtData, fmtHora, isGestor, estadoDoDia, esperadoNoDia, presente, ALERTAS, uid8 } from "./util.js";

export function Relatorios() {
  const ctx = useApp();
  const { ed, edId, criancas, turmaMap, papel, voltar } = ctx;
  const [busy, setBusy] = useState("");
  const [envios] = useCol(isGestor(papel) ? collection(db, "edicoes", edId, "enviosSeguradora") : null, [edId]);
  const T = (id) => turmaMap[id]?.nome || id;
  const nomeC = Object.fromEntries((criancas || []).map((c) => [c.id, c]));
  async function rodar(nome, fn) {
    setBusy(nome);
    try { await fn(); } catch (e) { ctx.toast("Erro: " + e.message); }
    setBusy("");
  }
  const todos = async (sub) => (await getDocs(collection(db, "edicoes", edId, sub))).docs.map((d) => ({ id: d.id, ...d.data() }));

  const chamadas = () => rodar("chamadas", async () => {
    const ev = await todos("eventos");
    const linhas = [];
    for (const d of ed.datas || []) {
      const st = estadoDoDia(ev.filter((e) => e.data === d));
      for (const c of (criancas || []).filter((c) => c.ativo !== false)) {
        const s = st[c.id];
        if (!esperadoNoDia(c, d) && !s) continue;
        linhas.push({ Dia: fmtData(d), Turma: T(c.turmaId), Criança: c.nome, Esperada: esperadoNoDia(c, d) ? "sim" : "não", Presença: s?.presenca ? (s.presenca.tipo === "tardia" ? "atrasada" : s.presenca.tipo) : "sem marcação", "Hora entrada": s?.presenca ? fmtHora(s.presenca.horaLocal) : "", Saída: s?.saida ? fmtHora(s.saida.horaLocal) : "", "Retirada por": s?.saida?.responsavel || "" });
      }
    }
    const aus = {}; linhas.filter((l) => l.Presença === "ausente").forEach((l) => (aus[l.Criança] = (aus[l.Criança] || 0) + 1));
    await exportarExcel(`chamadas_${edId}.xlsx`, { Chamadas: linhas, "Ausências recorrentes": Object.entries(aus).filter(([, n]) => n >= 2).map(([k, n]) => ({ Criança: k, Ausências: n })) });
  });
  const saidas = () => rodar("saidas", async () => {
    const ev = await todos("eventos"); const exc = await todos("excecoes");
    const cancel = new Set(ev.filter((e) => e.tipo === "cancela").map((e) => e.refId));
    const linhas = ev.filter((e) => e.tipo === "saida").map((e) => {
      const x = exc.find((x) => x.id === e.excecaoId);
      return { Dia: fmtData(e.data), Hora: fmtHora(e.horaLocal), Turma: T(e.turmaId), Criança: nomeC[e.criancaId]?.nome || e.criancaId, "Retirada por": e.responsavel, Monitor: e.autorNome, Exceção: x ? "sim" : "", "Autorizado por": x?.autorizadorNome || "", "Como confirmou": x?.comoConfirmou || "", Desfeita: cancel.has(e.id) ? "sim" : "" };
    });
    const ex = exc.map((x) => ({ Dia: fmtData(x.data), Hora: fmtHora(x.criadoLocal), Turma: T(x.turmaId), Criança: x.criancaNome, Pessoa: x.pessoa?.nome, Parentesco: x.pessoa?.parentesco, Documento: x.pessoa?.doc, Status: x.status, Decisão: x.autorizadorNome || "", "Como confirmou": x.comoConfirmou || "", Motivo: x.motivo || "", Solicitante: x.solicitanteNome }));
    await exportarExcel(`saidas_${edId}.xlsx`, { Saídas: linhas, Exceções: ex });
  });
  const ocorrencias = () => rodar("ocorrencias", async () => {
    const r = await todos("registros");
    await exportarExcel(`registros_${edId}.xlsx`, { Registros: r.sort((a, b) => (a.criadoLocal || 0) - (b.criadoLocal || 0)).map((x) => ({ Dia: fmtData(x.data), Hora: fmtHora(x.criadoLocal), Turma: T(x.turmaId), Tipo: x.natureza, Categoria: x.categoriaNome, Gravidade: x.gravidade || "", Crianças: (x.criancas || []).map((id) => nomeC[id]?.nome).join(", "), Descrição: x.descricao || "", Providência: x.providencia || "", Status: x.status, Autor: x.autorNome, "Tratado por": x.responsavelGestao || "", Histórico: (x.historico || []).map((h) => `${h.nome}: ${h.texto}`).join(" | ") })) });
  });
  const monitoresTurma = () => rodar("monitores", async () => {
    const al = await todos("alocacoes"); const cads = (await getDocs(collection(db, "monitores"))).docs.map((d) => ({ id: d.id, ...d.data() }));
    const linhas = []; al.forEach((a) => (a.turmas || []).forEach((t) => { const c = cads.find((x) => x.id === a.id); linhas.push({ Turma: T(t), Monitor: a.nome, Papel: a.papelTurma?.[t] === "referencia" ? "Referência" : "Apoio", Celular: c?.celular || "", Email: c?.email || "" }); }));
    await exportarExcel(`monitores_por_turma_${edId}.xlsx`, { "Monitores por turma": linhas.sort((a, b) => a.Turma.localeCompare(b.Turma)) });
  });
  const seguradora = () => rodar("seguradora", async () => {
    const cads = (await getDocs(query(collection(db, "monitores"), where("status", "==", "aprovado")))).docs.map((d) => ({ id: d.id, ...d.data() }));
    const priv = Object.fromEntries((await getDocs(collection(db, "monitoresPrivado"))).docs.map((d) => [d.id, d.data()]));
    const al = await todos("alocacoes");
    const users = Object.fromEntries((await getDocs(collection(db, "usuarios"))).docs.map((d) => [d.id, d.data()]));
    const linhas = cads.map((c) => ({ Nome: c.nome, CPF: priv[c.id]?.cpf || "", Nascimento: c.nascimento ? c.nascimento.split("-").reverse().join("/") : "", Função: users[c.id]?.papel === "monitor" ? "Monitor(a)" : users[c.id]?.papel || "", "Início cobertura": fmtData(ed.datas?.[0], false) + "/" + (ed.datas?.[0] || "").slice(0, 4), "Fim cobertura": fmtData(ed.datas?.[ed.datas.length - 1], false) + "/" + (ed.datas?.[0] || "").slice(0, 4), Projeto: ed.projeto || "", Edição: ed.nome }));
    await exportarExcel(`seguradora_${edId}.xlsx`, { Seguradora: linhas });
    await setDoc(doc(db, "edicoes", edId, "enviosSeguradora", uid8()), { em: serverTimestamp(), emLocal: Date.now(), por: ctx.perfil.nome, pessoas: cads.map((c) => c.id), total: cads.length });
  });
  const contingencia = () => ctx.go("contingencia");
  const aceites = () => rodar("aceites", async () => {
    const a = (await getDocs(collection(db, "manualAceites"))).docs.map((d) => d.data());
    await exportarExcel(`aceites_manual.xlsx`, { Aceites: a.map((x) => ({ Nome: x.nome, Versão: x.versao, Data: x.em?.toDate ? x.em.toDate().toLocaleString("pt-BR") : "" })) });
  });
  const ultimo = (envios || []).sort((a, b) => b.emLocal - a.emLocal)[0];
  const R = ({ n, d, f, gestor }) => (!gestor || isGestor(papel)) && (
    <div className="item"><div style={{ flex: 1 }}><b>{n}</b><div className="sub small">{d}</div></div><Btn v="sec sm" disabled={!!busy} onClick={f}>{busy && busy === n ? "…" : "Baixar"}</Btn></div>
  );
  return (
    <>
      <Voltar onClick={voltar} titulo="Relatórios" />
      <div className="sub">Arquivos em Excel. Toda exportação fica registrada na auditoria.</div>
      <div className="lista">
        <R n="Chamadas" d="Presença por dia, turma e criança; ausências recorrentes" f={chamadas} />
        <R n="Saídas" d="Quem retirou cada criança, quando, e as exceções autorizadas" f={saidas} />
        <R n="Ocorrências e solicitações" d="Todos os registros com status e histórico" f={ocorrencias} />
        <R n="Monitores por turma" d="Referência e apoio, com contatos" f={monitoresTurma} />
        <R n="Seguradora" d={`Monitores aprovados: nome, CPF, nascimento, função, período.${ultimo ? ` Último envio: ${new Date(ultimo.emLocal).toLocaleDateString("pt-BR")} (${ultimo.total} pessoas)` : ""}`} f={seguradora} gestor />
        <R n="Aceites do manual" d="Quem aceitou qual versão" f={aceites} gestor />
        <div className="item click" onClick={contingencia}><div style={{ flex: 1 }}><b>Lista de contingência</b><div className="sub small">Lista impressa da turma com autorizados e alertas</div></div>›</div>
      </div>
    </>
  );
}

export function Auditoria() {
  const ctx = useApp();
  const [log] = useCol(query(collection(db, "auditoria"), orderBy("em", "desc"), limit(300)), []);
  return (
    <>
      <Voltar onClick={ctx.voltar} titulo="Auditoria" />
      <div className="sub">Últimos 300 registros: acessos a fichas de saúde, exportações, exceções, mudanças de papel.</div>
      <div className="scrollx"><table className="t">
        <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Alvo</th></tr></thead>
        <tbody>{(log || []).map((l) => <tr key={l.id}><td>{l.em?.toDate ? l.em.toDate().toLocaleString("pt-BR") : ""}</td><td>{l.email}</td><td>{l.acao}</td><td className="small">{JSON.stringify(l.alvo || {})}{l.novos != null ? ` novos ${l.novos}` : ""}</td></tr>)}</tbody>
      </table></div>
      {log && !log.length && <Vazio>Sem registros.</Vazio>}
    </>
  );
}
