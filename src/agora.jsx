import React, { useMemo, useState } from "react";
import { db, collection, query, where } from "./firebase.js";
import { useApp, Btn, Card, Chip, Vazio, Voltar } from "./ui.jsx";
import { useCol, estadoDoDia, presente, esperadoNoDia, fmtData, fmtHora, minDe, horaAgora, hojeISO, useTick, ALERTAS } from "./util.js";
import { ExcecaoCard } from "./registros.jsx";
import { useEscopo } from "./dados.js";
import { autorizadosDoDia } from "./monitor.jsx";

function useDia() {
  const ctx = useApp();
  const { edId, data } = ctx;
  const [chamadas] = useCol(query(collection(db, "edicoes", edId, "chamadas"), where("data", "==", data)), [edId, data]);
  const [contagens] = useCol(query(collection(db, "edicoes", edId, "contagens"), where("data", "==", data)), [edId, data]);
  const [blocos] = useCol(query(collection(db, "edicoes", edId, "blocos"), where("data", "==", data)), [edId, data]);
  const [aloc] = useCol(collection(db, "edicoes", edId, "alocacoes"), [edId]);
  const [regs] = useEscopo(edId, "registros", ctx.minhasTurmas, ctx.gestao, [["status", "in", ["aberto", "analise"]]]);
  const [passeio] = useCol(query(collection(db, "edicoes", edId, "passeio"), where("data", "==", data)), [edId, data]);
  return { chamadas: chamadas || [], contagens: contagens || [], blocos: blocos || [], aloc: aloc || [], regs: regs || [], passeio: passeio || [] };
}

export function Agora() {
  const ctx = useApp();
  const { ed, data, setData, criancas, eventos, excecoes, go } = ctx;
  useTick(30000);
  const d = useDia();
  const ag = horaAgora();
  const ehHoje = data === hojeISO();
  const limite = minDe(ed.horaInicio || "13:00") + (ed.limiteChamadaMin || 30);
  const st = useMemo(() => estadoDoDia((eventos || []).filter((e) => e.data === data)), [eventos, data]);
  const turmas = (ed.turmas || []).map((t) => {
    const kids = (criancas || []).filter((c) => c.turmaId === t.id && c.ativo !== false);
    const esp = kids.filter((c) => esperadoNoDia(c, data) || st[c.id]?.presenca);
    const pres = esp.filter((c) => presente(st[c.id]));
    const sairam = pres.filter((c) => st[c.id]?.saida);
    const cham = d.chamadas.find((c) => c.turmaId === t.id && c.momento === "entrada");
    const cont = d.contagens.filter((c) => c.turmaId === t.id).sort((a, b) => b.horaLocal - a.horaLocal)[0];
    const bl = d.blocos.filter((b) => b.turmaId === t.id).find((b) => minDe(b.inicio) <= ag && ag < minDe(b.fim));
    const ref = d.aloc.filter((a) => (a.turmas || []).includes(t.id));
    // todos os monitores da turma: referência primeiro, depois apoio
    const primeiro = (n) => (n || "").trim().split(/\s+/)[0];
    const refs = ref.filter((a) => a.papelTurma?.[t.id] !== "apoio").map((a) => primeiro(a.nome));
    const apoios = ref.filter((a) => a.papelTurma?.[t.id] === "apoio").map((a) => primeiro(a.nome));
    const refNome = [refs.join(" e "), apoios.length ? `apoio: ${apoios.join(", ")}` : ""].filter(Boolean).join(" · ");
    const regsT = d.regs.filter((r) => r.turmaId === t.id);
    const pas = d.passeio.filter((p) => p.turmaId === t.id).sort((a, b) => (b.emLocal || 0) - (a.emLocal || 0))[0];
    const critico = regsT.some((r) => r.natureza === "ajuda" || r.gravidade === "grave");
    const atencao = (!cham && ehHoje && ag > limite) || (cont && !cont.ok) || regsT.length > 0 || !ref.length || (pas && pas.faltam?.length > 0);
    const motivos = [pas && `passeio: ${{ "embarque-ida": "embarcou", chegada: "chegou ao destino", "embarque-volta": "embarcou na volta", "chegada-escola": "voltou à escola" }[pas.etapa]} ${pas.faltam?.length ? "COM FALTA" : "✔"}`, !cham && ehHoje && ag > limite && "chamada atrasada", cont && !cont.ok && "contagem divergente", regsT.length && `${regsT.length} registro(s) aberto(s)`, !ref.length && "sem monitor"].filter(Boolean);
    return { t, esp, pres, sairam, cham, cont, bl, refNome, status: critico ? 2 : atencao ? 1 : 0, motivos };
  }).sort((a, b) => b.status - a.status);
  const tot = turmas.reduce((s, x) => ({ esp: s.esp + x.esp.length, pres: s.pres + x.pres.length, sai: s.sai + x.sairam.length }), { esp: 0, pres: 0, sai: 0 });
  const pendExc = (excecoes || []).filter((x) => x.status === "pendente");
  const ajudas = d.regs.filter((r) => r.natureza === "ajuda");
  const STC = [["OK", "verde", "#1B8A6B"], ["Atenção", "amarelo", "#F5853F"], ["Crítico", "vermelho", "#B42318"]];
  return (
    <>
      <div className="row between"><h1>Agora · {fmtData(data)}</h1>
        <select value={data} onChange={(e) => setData(e.target.value)} style={{ width: "auto", minHeight: 36 }}>{(ed.datas || []).map((x) => <option key={x} value={x}>{fmtData(x, false)}</option>)}</select></div>
      {ajudas.map((r) => <div key={r.id} className="alerta vermelho" onClick={() => ctx.tab("pendencias")} style={{ cursor: "pointer" }}>🚨 {r.categoriaNome} · {ctx.turmaMap[r.turmaId]?.nome} · {r.autorNome} · {fmtHora(r.criadoLocal)}</div>)}
      {pendExc.map((x) => <ExcecaoCard key={x.id} x={x} />)}
      <div className="grid3">
        <Card><div className="sub small">Presentes</div><div className="big zt">{tot.pres}<span className="sub">/{tot.esp}</span></div></Card>
        <Card><div className="sub small">Retiradas</div><div className="big zt">{tot.sai}<span className="sub">/{tot.pres}</span></div></Card>
        <Card onClick={() => ctx.tab("pendencias")} style={{ cursor: "pointer" }}><div className="sub small">Pendências</div><div className="big zt">{d.regs.length + pendExc.length}</div></Card>
      </div>
      {criancas && !criancas.length && <div className="alerta azul">Nenhuma criança cadastrada ainda. Use Mais › Importar inscrições.</div>}
      <div className="lista">
        {turmas.map((x) => (
          <Card key={x.t.id} style={{ borderLeft: `8px solid ${STC[x.status][2]}`, cursor: "pointer" }} onClick={() => go("hojeTurma", { turmaId: x.t.id })}>
            <div className="row between"><div><b className="zt" style={{ fontSize: 18 }}>{x.t.nome}</b> <span className="sub small">{x.t.faixa} · {x.refNome || "sem monitor"}</span></div><Chip c={STC[x.status][1]}>{STC[x.status][0]}</Chip></div>
            {x.bl && <div className="small">{x.bl.inicio}–{x.bl.fim} · <b>{x.bl.atividadeNome || x.bl.titulo}</b> · {x.bl.local}</div>}
            <div className="row wrap small">
              <span>👧 <b>{x.pres.length}/{x.esp.length}</b> presentes</span>
              <span>🚪 {x.sairam.length} saíram</span>
              <span>{x.cham ? `✅ chamada ${fmtHora(x.cham.concluidaEm)}` : "⏳ sem chamada"}</span>
              {x.cont && <span>👥 {fmtHora(x.cont.horaLocal)} · {x.cont.contado} {x.cont.ok ? "✔" : `✕ (esperado ${x.cont.esperado})`}</span>}
            </div>
            {x.motivos.length > 0 && <div className="small" style={{ color: "#8A3D06" }}>{x.motivos.join(" · ")}</div>}
          </Card>
        ))}
      </div>
    </>
  );
}

export function PainelSaidas() {
  const ctx = useApp();
  const { ed, data, criancas, eventos, turmaMap } = ctx;
  useTick(30000);
  const st = useMemo(() => estadoDoDia((eventos || []).filter((e) => e.data === data)), [eventos, data]);
  const [filtro, setFiltro] = useState("aqui");
  const passou = data === hojeISO() && horaAgora() > minDe(ed.horaFim || "18:00");
  const pres = (criancas || []).filter((c) => presente(st[c.id]));
  const aqui = pres.filter((c) => !st[c.id].saida);
  const sairam = pres.filter((c) => st[c.id].saida).sort((a, b) => st[b.id].saida.horaLocal - st[a.id].saida.horaLocal);
  const lista = filtro === "aqui" ? aqui : sairam;
  return (
    <>
      <h1>Saídas · {fmtData(data)}</h1>
      <div className="grid2">
        <Card onClick={() => setFiltro("aqui")} style={{ cursor: "pointer", outline: filtro === "aqui" ? "2px solid #1E7299" : 0 }}><div className="sub">Ainda aqui</div><div className="big zt" style={{ color: passou && aqui.length ? "#B42318" : undefined }}>{aqui.length}</div></Card>
        <Card onClick={() => setFiltro("sairam")} style={{ cursor: "pointer", outline: filtro === "sairam" ? "2px solid #1E7299" : 0 }}><div className="sub">Já saíram</div><div className="big zt">{sairam.length}</div></Card>
      </div>
      {passou && aqui.length > 0 && <div className="alerta vermelho">Passou do horário de saída ({ed.horaFim}) e {aqui.length} criança(s) ainda estão aqui.</div>}
      <div className="lista">
        {lista.map((c) => {
          const s = st[c.id].saida;
          return (
            <div key={c.id} className="item" style={{ borderLeft: `6px solid ${turmaMap[c.turmaId]?.cor || "#ccc"}` }}>
              <div style={{ flex: 1 }}><b>{c.nome}</b><div className="sub small">{turmaMap[c.turmaId]?.nome}{s ? ` · ${fmtHora(s.horaLocal)} com ${s.responsavel}${s.excecaoId ? " (exceção)" : ""} · por ${s.autorNome}` : ` · responsável: ${c.responsavel?.nome || "—"} ${c.responsavel?.tel || ""}`}</div></div>
            </div>
          );
        })}
        {!lista.length && <Vazio>Ninguém aqui.</Vazio>}
      </div>
    </>
  );
}

export function Contingencia() {
  const ctx = useApp();
  const { ed, criancas, data, voltar, setData } = ctx;
  const [turma, setTurma] = useState("todas");
  const ts = (ed.turmas || []).filter((t) => turma === "todas" || t.id === turma);
  return (
    <>
      <div className="noprint">
        <Voltar onClick={voltar} titulo="Lista de contingência" />
        <div className="sub">Imprima todo dia antes da entrada. Se o app ou a internet falharem, a turma segue no papel.</div>
        <div className="grid2" style={{ marginTop: 8 }}>
          <select value={data} onChange={(e) => setData(e.target.value)}>{(ed.datas || []).map((x) => <option key={x} value={x}>{fmtData(x)}</option>)}</select>
          <select value={turma} onChange={(e) => setTurma(e.target.value)}><option value="todas">Todas as turmas</option>{(ed.turmas || []).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
        </div>
        <Btn style={{ marginTop: 8 }} onClick={() => window.print()}>🖨️ Imprimir</Btn>
      </div>
      {ts.map((t) => {
        const kids = (criancas || []).filter((c) => c.turmaId === t.id && c.ativo !== false && esperadoNoDia(c, data)).sort((a, b) => a.nome.localeCompare(b.nome));
        return (
          <div key={t.id} className="pb" style={{ background: "#fff", padding: 12, borderRadius: 12 }}>
            <h2 style={{ marginBottom: 2 }}>{t.nome} · {t.faixa}</h2>
            <div className="small">{ed.nome} · {fmtData(data)} · {kids.length} crianças esperadas · Coordenação: {ed.coordTel || "—"}</div>
            <table className="t" style={{ marginTop: 8, fontSize: 12 }}>
              <thead><tr><th>#</th><th>Criança</th><th>Alertas</th><th>Entrada</th><th>Autorizados a buscar</th><th>Saída (quem/hora)</th></tr></thead>
              <tbody>{kids.map((c, i) => (
                <tr key={c.id}>
                  <td>{i + 1}</td>
                  <td><b>{c.nome}</b>{c.apelido ? ` (${c.apelido})` : ""}<br />Resp.: {c.responsavel?.nome} {c.responsavel?.tel}</td>
                  <td>{(c.alertas || []).map((a) => ALERTAS[a]?.nome).join(", ")}{c.saudeResumo ? <><br />{c.saudeResumo}</> : null}</td>
                  <td style={{ width: 50 }}>☐</td>
                  <td>{autorizadosDoDia(c, data).map((a) => `${a.nome}${a.parentesco ? " (" + a.parentesco + ")" : ""}`).join("; ")}{(c.proibidos || []).map((p) => <div key={p.nome}><b>NÃO: {p.nome}</b></div>)}</td>
                  <td style={{ width: 110 }}></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}
