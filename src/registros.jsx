import React, { useState, useMemo } from "react";
import { db, doc, setDoc, updateDoc, collection, query, where, serverTimestamp } from "./firebase.js";
import { arrayUnion } from "firebase/firestore";
import { useApp, Btn, Card, Chip, Modal, Voltar, Vazio, Campo, confirmar } from "./ui.jsx";
import { uid8, fmtHora, fmtData, telLink, useCol, auditar, minDe, horaAgora } from "./util.js";
import { useEscopo } from "./dados.js";

export const NATUREZAS = {
  ocorrencia: { nome: "Ocorrência", cats: { acidente: "Acidente/lesão", saude: "Saúde (mal-estar, febre)", comportamento: "Comportamento/conflito", naoLocalizada: "Criança não localizada", espaco: "Problema com espaço", material: "Problema com material", outros: "Outros" } },
  solicitacao: { nome: "Solicitação", cats: { apoio: "Preciso de apoio", material: "Material", programacao: "Alterar programação", espaco: "Troca de espaço", outros: "Outros" } },
  dia: { nome: "Registro do dia", cats: { atraso: "Atraso", alteracao: "Alteração de programação feita", sugestao: "Sugestão", destaque: "Destaque positivo" } },
  ajuda: { nome: "Pedido de ajuda", cats: { apoio: "Preciso de apoio", acidente: "Acidente", naoLocalizada: "Criança não localizada" } },
};
const ST = { aberto: ["Aberto", "vermelho"], analise: ["Em análise", "amarelo"], resolvido: ["Resolvido", "verde"], registrado: ["Registrado", ""] };

function criarRegistro(ctx, r) {
  const id = uid8();
  const ag = horaAgora();
  const precisa = r.precisaRetorno;
  const reg = {
    ...r, categoriaNome: NATUREZAS[r.natureza].cats[r.categoria], uid: ctx.user.uid, autorNome: ctx.perfil.nome,
    data: ctx.data, criadoEm: serverTimestamp(), criadoLocal: Date.now(), status: precisa ? "aberto" : "registrado", historico: [],
  };
  setDoc(doc(db, "edicoes", ctx.edId, "registros", id), reg).catch((e) => ctx.toast("Erro: " + e.message));
  return id;
}

export function AjudaModal({ onClose }) {
  const ctx = useApp();
  const { ed, minhasTurmas, gestao } = ctx;
  const tel = telLink(ed?.coordTel);
  const [turmaId, setTurmaId] = useState(minhasTurmas[0]);
  const [enviado, setEnviado] = useState(null);
  function pedir(cat) {
    if (!turmaId) return ctx.toast("Sem turma alocada; ligue para a coordenação");
    criarRegistro(ctx, { natureza: "ajuda", categoria: cat, turmaId, gravidade: "grave", precisaRetorno: true, descricao: "", criancas: [] });
    setEnviado(cat);
  }
  const protocolos = {
    naoLocalizada: ["Mantenha as outras crianças juntas com um adulto.", "Avise a coordenação (já enviado se houver rede).", "Verifique banheiros, último local e caminhos entre espaços.", "Ninguém da turma sai até a criança ser localizada.", "Registre o horário em que percebeu a falta."],
    acidente: ["Afaste as outras crianças e mantenha a calma.", "Não movimente a criança se houver suspeita de lesão grave.", "Chame a coordenação; em emergência, ligue 192 (SAMU).", "Depois, registre a ocorrência com o que foi feito."],
    apoio: ["Mantenha a turma reunida em local seguro.", "A coordenação vai até você."],
  };
  return (
    <Modal titulo="🆘 Ajuda" onClose={onClose}>
      <div className="lista">
        {minhasTurmas.length > 1 && <Campo label="Turma"><select value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>{minhasTurmas.map((t) => <option key={t} value={t}>{ctx.turmaMap[t]?.nome}</option>)}</select></Campo>}
        {!ctx.online && <div className="alerta vermelho">Sem internet: o pedido fica guardado, mas pode não chegar a tempo. Ligue.</div>}
        {!enviado ? <>
          <Btn v="warn" style={{ minHeight: 64 }} onClick={() => pedir("apoio")}>Preciso de apoio</Btn>
          <Btn v="danger" style={{ minHeight: 64 }} onClick={() => pedir("acidente")}>Acidente</Btn>
          <Btn v="danger" style={{ minHeight: 64 }} onClick={() => pedir("naoLocalizada")}>Criança não localizada</Btn>
        </> : <>
          <div className="alerta verde">Pedido enviado à coordenação. {ctx.online ? "" : "(será enviado quando a conexão voltar)"}</div>
          <Card><h3>O que fazer agora</h3><ol style={{ margin: 0, paddingLeft: 20 }}>{protocolos[enviado].map((p) => <li key={p}>{p}</li>)}</ol></Card>
        </>}
        {tel && <a className="btn sec full" href={tel}>📞 Ligar para a coordenação ({ed.coordTel})</a>}
      </div>
    </Modal>
  );
}

export function Registrar({ turmaId: tProp, ajuda }) {
  const ctx = useApp();
  const { voltar, minhasTurmas, turmaMap, criancas } = ctx;
  const [turmaId, setTurmaId] = useState(tProp || minhasTurmas[0]);
  const [nat, setNat] = useState(ajuda ? "ocorrencia" : null);
  const [f, setF] = useState({ categoria: ajuda || "", gravidade: "leve", descricao: "", providencia: "", responsavelAvisado: "", item: "", qtd: "", criancas: [] });
  const [precisa, setPrecisa] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const kids = (criancas || []).filter((c) => c.turmaId === turmaId && c.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
  const padraoPrecisa = nat === "solicitacao" || (nat === "ocorrencia" && f.gravidade !== "leve") || f.categoria === "naoLocalizada";
  function salvar() {
    if (!f.categoria) return ctx.toast("Escolha a categoria");
    const pr = precisa ?? padraoPrecisa;
    criarRegistro(ctx, { natureza: f.categoria === "naoLocalizada" ? "ajuda" : nat, ...f, gravidade: f.categoria === "naoLocalizada" ? "grave" : f.gravidade, turmaId, precisaRetorno: f.categoria === "naoLocalizada" ? true : pr });
    ctx.toast("Registro enviado"); voltar();
  }
  if (!nat) return (
    <>
      <Voltar onClick={voltar} titulo="Registrar" />
      <Btn v="xl danger" onClick={() => setNat("ocorrencia")}>⚠️ Ocorrência<span className="small" style={{ fontWeight: 600 }}>acidente, saúde, conflito…</span></Btn>
      <Btn v="xl" onClick={() => setNat("solicitacao")}>🙋 Solicitação<span className="small" style={{ fontWeight: 600 }}>apoio, material, troca de espaço…</span></Btn>
      <Btn v="xl sec" onClick={() => setNat("dia")}>🗒️ Registro do dia<span className="small" style={{ fontWeight: 600 }}>atraso, sugestão, destaque positivo</span></Btn>
    </>
  );
  return (
    <>
      <Voltar onClick={() => (ajuda ? voltar() : setNat(null))} titulo={NATUREZAS[nat].nome} />
      <Card>
        {minhasTurmas.length > 1 && <Campo label="Turma"><select value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>{minhasTurmas.map((t) => <option key={t} value={t}>{turmaMap[t]?.nome}</option>)}</select></Campo>}
        <label>Categoria</label>
        <div className="row wrap">{Object.entries(NATUREZAS[nat].cats).map(([k, v]) => <Chip key={k} c={f.categoria === k ? "on" : ""} style={{ cursor: "pointer", padding: "10px 12px", fontSize: 14 }} onClick={() => set("categoria", k)}>{v}</Chip>)}</div>
        {nat === "ocorrencia" && <>
          <label>Gravidade</label>
          <div className="row">{["leve", "moderada", "grave"].map((g) => <Chip key={g} c={f.gravidade === g ? "on" : ""} style={{ cursor: "pointer", padding: "10px 12px", fontSize: 14 }} onClick={() => set("gravidade", g)}>{g}</Chip>)}</div>
          <label>Crianças envolvidas</label>
          <div className="row wrap">{kids.map((c) => { const on = f.criancas.includes(c.id); return <Chip key={c.id} c={on ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => set("criancas", on ? f.criancas.filter((x) => x !== c.id) : [...f.criancas, c.id])}>{c.apelido || c.nome.split(" ")[0]}</Chip>; })}</div>
        </>}
        <Campo label="O que aconteceu (uma frase basta; use o microfone do teclado)"><textarea value={f.descricao} onChange={(e) => set("descricao", e.target.value)} /></Campo>
        {nat === "ocorrencia" && <>
          <Campo label="Providência tomada"><input value={f.providencia} onChange={(e) => set("providencia", e.target.value)} /></Campo>
          <Campo label="Responsável da criança foi avisado?"><select value={f.responsavelAvisado} onChange={(e) => set("responsavelAvisado", e.target.value)}><option value="">—</option><option>Sim</option><option>Não</option><option>A coordenação vai avisar</option></select></Campo>
        </>}
        {nat === "solicitacao" && f.categoria === "material" && <div className="grid2"><Campo label="Item"><input value={f.item} onChange={(e) => set("item", e.target.value)} /></Campo><Campo label="Quantidade"><input value={f.qtd} onChange={(e) => set("qtd", e.target.value)} /></Campo></div>}
        <label className="row" style={{ color: "inherit", fontSize: 15 }}><input type="checkbox" checked={precisa ?? padraoPrecisa} onChange={(e) => setPrecisa(e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Precisa de retorno da gestão</label>
        <Btn v="ok" onClick={salvar}>Enviar</Btn>
      </Card>
    </>
  );
}

export function MeusRegistros() {
  const ctx = useApp();
  const [regs] = useCol(query(collection(db, "edicoes", ctx.edId, "registros"), where("uid", "==", ctx.user.uid)), [ctx.edId]);
  const lista = (regs || []).sort((a, b) => (b.criadoLocal || 0) - (a.criadoLocal || 0));
  return (
    <>
      <Voltar onClick={ctx.voltar} titulo="Meus registros" />
      {!lista.length && <Vazio>Você ainda não fez registros.</Vazio>}
      <div className="lista">{lista.map((r) => <RegistroItem key={r.id} r={r} />)}</div>
    </>
  );
}

function RegistroItem({ r, gestao, onAbrir }) {
  const { turmaMap } = useApp();
  const st = ST[r.status] || ["", ""];
  return (
    <div className="item click" onClick={onAbrir} style={{ alignItems: "flex-start", borderLeft: r.natureza === "ajuda" || r.gravidade === "grave" ? "6px solid #B42318" : r.gravidade === "moderada" ? "6px solid #F5853F" : "6px solid #E3E6EA" }}>
      <div style={{ flex: 1 }}>
        <div className="row wrap"><b>{r.categoriaNome}</b><Chip c={st[1]}>{st[0]}</Chip>{r.natureza === "ocorrencia" && <Chip>{r.gravidade}</Chip>}</div>
        <div className="sub small">{fmtData(r.data, false)} {fmtHora(r.criadoLocal)} · {turmaMap[r.turmaId]?.nome || ""} · {r.autorNome}</div>
        {r.descricao && <div className="small pre">{r.descricao}</div>}
        {r.item && <div className="small">Material: {r.item} {r.qtd}</div>}
        {(r.historico || []).slice(-1).map((h, i) => <div key={i} className="small" style={{ marginTop: 4 }}>💬 <b>{h.nome}:</b> {h.texto}</div>)}
      </div>
    </div>
  );
}

export function Pendencias() {
  const ctx = useApp();
  const { edId, excecoes, minhasTurmas, gestao, data } = ctx;
  const [regs] = useEscopo(edId, "registros", minhasTurmas, gestao, [["status", "in", ["aberto", "analise"]]]);
  const [todos, setTodos] = useState(false);
  const [recentes] = useEscopo(edId, "registros", minhasTurmas, gestao, [["data", "==", data]], [data]);
  const [sel, setSel] = useState(null);
  const pend = (excecoes || []).filter((x) => x.status === "pendente");
  const peso = (r) => (r.natureza === "ajuda" ? 0 : r.gravidade === "grave" ? 1 : r.gravidade === "moderada" ? 2 : r.natureza === "solicitacao" ? 3 : 4);
  const lista = (regs || []).sort((a, b) => peso(a) - peso(b) || (a.criadoLocal || 0) - (b.criadoLocal || 0));
  return (
    <>
      <h1>Pendências</h1>
      {pend.map((x) => <ExcecaoCard key={x.id} x={x} />)}
      {!pend.length && !lista.length && <Vazio>Nada pendente. 👍</Vazio>}
      <div className="lista">{lista.map((r) => <RegistroItem key={r.id} r={r} gestao onAbrir={() => setSel(r)} />)}</div>
      <Btn v="sec" onClick={() => setTodos(!todos)}>{todos ? "Esconder" : "Ver"} todos os registros de {fmtData(data, false)}</Btn>
      {todos && <div className="lista">{(recentes || []).sort((a, b) => (b.criadoLocal || 0) - (a.criadoLocal || 0)).map((r) => <RegistroItem key={r.id} r={r} gestao onAbrir={() => setSel(r)} />)}</div>}
      {sel && <TratarRegistro r={(regs || []).find((x) => x.id === sel.id) || (recentes || []).find((x) => x.id === sel.id) || sel} onClose={() => setSel(null)} />}
    </>
  );
}

function TratarRegistro({ r, onClose }) {
  const ctx = useApp();
  const [txt, setTxt] = useState("");
  const [comunicado, setComunicado] = useState(r.responsavelComunicadoEm || "");
  const kids = (ctx.criancas || []).filter((c) => (r.criancas || []).includes(c.id));
  async function mudar(status, acao) {
    if (status === "resolvido" && ["acidente", "saude"].includes(r.categoria) && !comunicado) return ctx.toast("Informe quando o responsável da criança foi comunicado");
    const h = { em: Date.now(), uid: ctx.user.uid, nome: ctx.perfil.nome, acao, texto: txt || acao };
    await updateDoc(doc(db, "edicoes", ctx.edId, "registros", r.id), {
      ...(status ? { status } : {}), historico: arrayUnion(h), responsavelGestao: ctx.perfil.nome, atualizadoEm: serverTimestamp(),
      ...(comunicado ? { responsavelComunicadoEm: comunicado } : {}),
    }).catch((e) => ctx.toast(e.message));
    setTxt(""); if (status === "resolvido") onClose();
  }
  return (
    <Modal titulo={r.categoriaNome} onClose={onClose}>
      <div className="lista">
        <Card>
          <div className="sub small">{NATUREZAS[r.natureza]?.nome} · {ctx.turmaMap[r.turmaId]?.nome} · {r.autorNome} · {fmtData(r.data, false)} {fmtHora(r.criadoLocal)}</div>
          {r.gravidade && r.natureza === "ocorrencia" && <div>Gravidade: <b>{r.gravidade}</b></div>}
          {kids.length > 0 && <div>Crianças: {kids.map((c) => c.nome).join(", ")}</div>}
          {r.descricao && <div className="pre">{r.descricao}</div>}
          {r.providencia && <div>Providência: {r.providencia}</div>}
          {r.responsavelAvisado && <div>Responsável avisado: {r.responsavelAvisado}</div>}
          {r.item && <div>Material: {r.item} · {r.qtd}</div>}
        </Card>
        {(r.historico || []).map((h, i) => <div key={i} className="small">🕑 {fmtHora(h.em)} <b>{h.nome}</b> ({h.acao}): {h.texto}</div>)}
        <Campo label="Resposta / comentário"><textarea value={txt} onChange={(e) => setTxt(e.target.value)} /></Campo>
        {["acidente", "saude"].includes(r.categoria) && <Campo label="Responsável da criança comunicado em (data/hora e como)"><input value={comunicado} onChange={(e) => setComunicado(e.target.value)} /></Campo>}
        <div className="row wrap">
          {r.status === "aberto" && <Btn v="warn" onClick={() => mudar("analise", "assumiu")}>Assumir</Btn>}
          <Btn v="sec" onClick={() => mudar(null, "comentou")} disabled={!txt}>Responder</Btn>
          {r.status !== "resolvido" && <Btn v="ok" onClick={() => mudar("resolvido", "resolveu")}>Resolver</Btn>}
        </div>
      </div>
    </Modal>
  );
}

export function ExcecaoCard({ x }) {
  const ctx = useApp();
  const [como, setComo] = useState("Liguei para o responsável principal");
  const [motivo, setMotivo] = useState("");
  const crianca = (ctx.criancas || []).find((c) => c.id === x.criancaId);
  const resp = crianca?.responsavel || x.respPrincipal;
  const tel = telLink(resp?.tel);
  async function decidir(status) {
    if (status === "negada" && !motivo) return ctx.toast("Escreva o motivo da negativa");
    await updateDoc(doc(db, "edicoes", ctx.edId, "excecoes", x.id), { status, comoConfirmou: como, motivo, autorizador: ctx.user.uid, autorizadorNome: ctx.perfil.nome, decididoEm: serverTimestamp() }).catch((e) => ctx.toast(e.message));
    auditar("excecao_" + status, { excecaoId: x.id, criancaId: x.criancaId });
    ctx.toast(status === "autorizada" ? "Retirada autorizada" : "Retirada negada");
  }
  return (
    <Card style={{ border: "2px solid #F5853F" }}>
      <div className="row wrap"><Chip c="amarelo">RETIRADA POR EXCEÇÃO</Chip><span className="sub small">{fmtHora(x.criadoLocal)} · {ctx.turmaMap[x.turmaId]?.nome} · pedido de {x.solicitanteNome}</span></div>
      <div><b>{x.criancaNome}</b></div>
      <div>Quem veio: <b>{x.pessoa?.nome}</b> ({x.pessoa?.parentesco}){x.pessoa?.doc ? ` · doc. ${x.pessoa.doc}` : ""}</div>
      {(crianca?.proibidos || []).map((p, i) => <div key={i} className="alerta vermelho">⛔ NÃO autorizado: {p.nome}</div>)}
      <div>Responsável principal: {resp?.nome || "—"} {tel && <a className="btn sm" href={tel}>📞 Ligar {resp.tel}</a>}</div>
      <Campo label="Como confirmou"><input value={como} onChange={(e) => setComo(e.target.value)} /></Campo>
      <Campo label="Motivo (se negar)"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
      <div className="grid2"><Btn v="ok" onClick={() => decidir("autorizada")}>Autorizar</Btn><Btn v="danger" onClick={() => decidir("negada")}>Negar</Btn></div>
    </Card>
  );
}
