import React, { useState, useMemo } from "react";
import { db, doc, setDoc, deleteDoc, collection, serverTimestamp, writeBatch } from "./firebase.js";
import { useApp, Btn, Card, Chip, Modal, Voltar, Vazio, Campo, confirmar } from "./ui.jsx";
import { useCol, norm, slug, uid8, isGestao } from "./util.js";
import { ATIVIDADES_SEED } from "./seed-atividades.js";

const TIPOS = ["Integração", "Movimento", "Cooperação", "Estratégia", "Investigação", "Arte/construção", "Água/sensorial", "Eventos", "Calmo/volta à calma"];
const ESPACOS = ["Quadra", "Quadra coberta", "Campo", "Gramado", "Sala", "Auditório", "Área coberta", "Piscina", "Pátio", "Qualquer"];
const FAIXAS = ["3–5", "6–7", "8–9", "10–12"];
const MOTIVOS = ["Chuva/espaço coberto", "Sem material", "Tempo curto", "Espera/fila", "Volta à calma"];

export function Atividades() {
  const ctx = useApp();
  const { gestao, nav } = ctx;
  const [ativs] = useCol(collection(db, "atividades"), []);
  const [busca, setBusca] = useState(""); const [f, setF] = useState({});
  const [sel, setSel] = useState(null); const [edit, setEdit] = useState(null);
  const [favs, setFavs] = useState(() => JSON.parse(localStorage.getItem("tc_favs") || "[]"));
  const togFav = (id) => { const n = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id]; setFavs(n); localStorage.setItem("tc_favs", JSON.stringify(n)); };
  const tog = (k, v) => setF((x) => ({ ...x, [k]: x[k] === v ? undefined : v }));
  const lista = (ativs || []).filter((a) =>
    (!busca || norm(a.nome + " " + (a.materiais || []).map((m) => m.item).join(" ")).includes(norm(busca))) &&
    (!f.faixa || (a.faixas || []).includes(f.faixa)) && (!f.coberto || a.coberto) && (!f.semMaterial || !(a.materiais || []).length) &&
    (!f.coringa || a.coringa) && (!f.fav || favs.includes(a.id)) && (!f.tipo || a.tipo === f.tipo)
  ).sort((a, b) => a.nome.localeCompare(b.nome));
  const voltar = nav.tela ? ctx.voltar : null;
  async function carregarSeed() {
    if (!confirmar(`Carregar ${ATIVIDADES_SEED.length} fichas do Guia do Monitor? Fichas já existentes com o mesmo nome são atualizadas.`)) return;
    for (let i = 0; i < ATIVIDADES_SEED.length; i += 400) {
      const b = writeBatch(db);
      ATIVIDADES_SEED.slice(i, i + 400).forEach((a) => b.set(doc(db, "atividades", slug(a.nome)), { ...a, origem: "guia-dez-2026" }, { merge: true }));
      await b.commit();
    }
    ctx.toast("Fichas carregadas");
  }
  return (
    <>
      {voltar ? <Voltar onClick={voltar} titulo="Banco de atividades" direita={gestao && <Btn v="sm" onClick={() => setEdit({})}>+ Nova</Btn>} /> :
        <div className="row between"><h1>Atividades</h1>{gestao && <Btn v="sm" onClick={() => setEdit({})}>+ Nova</Btn>}</div>}
      <input placeholder="Buscar por nome ou material" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="row wrap">
        <Chip c={f.coringa ? "on" : "amarelo"} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("coringa", true)}>🃏 Coringas</Chip>
        <Chip c={f.fav ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("fav", true)}>★ Favoritas</Chip>
        <Chip c={f.coberto ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("coberto", true)}>☂️ Coberto</Chip>
        <Chip c={f.semMaterial ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("semMaterial", true)}>Sem material</Chip>
        {FAIXAS.map((x) => <Chip key={x} c={f.faixa === x ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("faixa", x)}>{x}</Chip>)}
      </div>
      <div className="row wrap">{TIPOS.map((t) => <Chip key={t} c={f.tipo === t ? "on" : ""} style={{ cursor: "pointer" }} onClick={() => tog("tipo", t)}>{t}</Chip>)}</div>
      <div className="sub small">{lista.length} de {(ativs || []).length} atividades</div>
      <div className="lista">
        {lista.map((a) => (
          <div key={a.id} className="item click" onClick={() => setSel(a)}>
            <div style={{ flex: 1 }}><b>{a.nome}</b> {a.coringa && "🃏"}<div className="sub small">{[a.tipo, (a.faixas || []).join(", "), a.espaco, a.duracao].filter(Boolean).join(" · ")}</div></div>
            <span onClick={(e) => { e.stopPropagation(); togFav(a.id); }} style={{ fontSize: 22, color: favs.includes(a.id) ? "#FBA841" : "#C8CFD8" }}>★</span>
          </div>
        ))}
        {ativs && !ativs.length && <Card><Vazio>O banco está vazio.</Vazio>{gestao && <Btn onClick={carregarSeed}>Carregar as {ATIVIDADES_SEED.length} fichas do Guia do Monitor</Btn>}</Card>}
      </div>
      {gestao && ativs?.length > 0 && <Btn v="ghost sm" onClick={carregarSeed}>Recarregar fichas do Guia do Monitor</Btn>}
      {sel && <Ficha a={sel} onClose={() => setSel(null)} onEdit={gestao ? () => { setEdit(sel); setSel(null); } : null} />}
      {edit && <EditarAtividade a={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function Ficha({ a, onClose, onEdit }) {
  const ctx = useApp();
  function usarAgora() {
    const turmaId = ctx.minhasTurmas[0];
    if (!turmaId) return;
    setDoc(doc(db, "edicoes", ctx.edId, "registros", uid8()), {
      natureza: "dia", categoria: "alteracao", categoriaNome: "Alteração de programação feita", descricao: `Troca para a coringa “${a.nome}”`, atividadeId: a.id,
      turmaId, uid: ctx.user.uid, autorNome: ctx.perfil.nome, data: ctx.data, criadoEm: serverTimestamp(), criadoLocal: Date.now(), status: "registrado", precisaRetorno: false, historico: [],
    });
    ctx.toast("Troca registrada"); onClose();
  }
  const S = ({ t, v }) => v ? <div><h3 style={{ marginTop: 8 }}>{t}</h3><div className="pre small">{v}</div></div> : null;
  return (
    <Modal titulo={a.nome} onClose={onClose} largura={720}>
      <div className="row wrap">{a.coringa && <Chip c="amarelo">🃏 Coringa{a.motivosCoringa?.length ? ": " + a.motivosCoringa.join(", ") : ""}</Chip>}{a.tipo && <Chip>{a.tipo}</Chip>}{(a.faixas || []).map((x) => <Chip key={x} c="azul">{x} anos</Chip>)}</div>
      <div className="small sub" style={{ marginTop: 6 }}>{[a.espaco && "📍 " + a.espaco, a.coberto && "☂️ coberto", a.duracao && "⏱ " + a.duracao, a.participantes && "👥 " + a.participantes, a.intensidade && "⚡ " + a.intensidade].filter(Boolean).join(" · ")}</div>
      <S t="Resumo" v={a.resumo} /><S t="Objetivo" v={a.objetivo} /><S t="Quando acontece (Guia)" v={a.quando} /><S t="Onde" v={a.espacoDetalhe} />
      {(a.materiais || []).length > 0 && <><h3 style={{ marginTop: 8 }}>Materiais</h3><ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{a.materiais.map((m, i) => <li key={i}>{m.item}{m.qtd ? ` — ${m.qtd}` : ""}</li>)}</ul></>}
      <S t="Antes de começar" v={a.preparo} /><S t="Como jogar" v={a.descricao} /><S t="Regras de ouro" v={a.regras} /><S t="Variações por idade" v={a.variacoes} /><S t="Segurança" v={a.seguranca} /><S t="Dica do monitor" v={a.dica} /><S t="Origem" v={a.fonte} />
      <div className="row wrap" style={{ marginTop: 12 }}>
        {!ctx.gestao && a.coringa && <Btn v="warn" onClick={usarAgora}>Usar agora (registra a troca)</Btn>}
        {onEdit && <Btn v="sec" onClick={onEdit}>Editar</Btn>}
      </div>
    </Modal>
  );
}

function EditarAtividade({ a, onClose }) {
  const ctx = useApp();
  const [f, setF] = useState({ nome: "", tipo: "", faixas: [], espaco: "", coberto: false, duracao: "", participantes: "", intensidade: "", resumo: "", objetivo: "", preparo: "", descricao: "", regras: "", variacoes: "", seguranca: "", dica: "", coringa: false, motivosCoringa: [], materiais: [], ...a });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const tog = (k, v) => set(k, (f[k] || []).includes(v) ? f[k].filter((x) => x !== v) : [...(f[k] || []), v]);
  const [matTxt, setMatTxt] = useState((f.materiais || []).map((m) => (m.qtd ? `${m.item} | ${m.qtd}` : m.item)).join("\n"));
  async function salvar() {
    if (!f.nome.trim()) return ctx.toast("Nome obrigatório");
    const materiais = matTxt.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [item, qtd] = l.split("|").map((x) => x.trim()); return { item, qtd: qtd || "" }; });
    const { id, ...r } = f;
    await setDoc(doc(db, "atividades", id || slug(f.nome)), { ...r, materiais, atualizadoEm: serverTimestamp(), atualizadoPor: ctx.perfil.nome });
    ctx.toast("Salvo"); onClose();
  }
  const T = (k, l) => <Campo label={l}><textarea value={f[k] || ""} onChange={(e) => set(k, e.target.value)} /></Campo>;
  return (
    <Modal titulo={a.id ? "Editar atividade" : "Nova atividade"} onClose={onClose} largura={720}>
      <Campo label="Nome"><input value={f.nome} onChange={(e) => set("nome", e.target.value)} /></Campo>
      <div className="grid2">
        <Campo label="Tipo"><select value={f.tipo} onChange={(e) => set("tipo", e.target.value)}><option value="">—</option>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select></Campo>
        <Campo label="Espaço"><input list="esp" value={f.espaco} onChange={(e) => set("espaco", e.target.value)} /><datalist id="esp">{ESPACOS.map((x) => <option key={x} value={x} />)}</datalist></Campo>
        <Campo label="Duração"><input value={f.duracao} onChange={(e) => set("duracao", e.target.value)} /></Campo>
        <Campo label="Participantes (mín–ideal–máx)"><input value={f.participantes} onChange={(e) => set("participantes", e.target.value)} /></Campo>
        <Campo label="Intensidade"><select value={f.intensidade} onChange={(e) => set("intensidade", e.target.value)}><option value="">—</option>{["Baixa", "Média", "Alta"].map((x) => <option key={x}>{x}</option>)}</select></Campo>
      </div>
      <label>Faixas etárias</label><div className="row wrap">{FAIXAS.map((x) => <Chip key={x} c={f.faixas.includes(x) ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("faixas", x)}>{x}</Chip>)}</div>
      <label className="row" style={{ color: "inherit" }}><input type="checkbox" checked={!!f.coberto} onChange={(e) => set("coberto", e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Pode ser em local coberto</label>
      <label className="row" style={{ color: "inherit" }}><input type="checkbox" checked={!!f.coringa} onChange={(e) => set("coringa", e.target.checked)} style={{ width: 22, minHeight: 22 }} /> 🃏 Coringa</label>
      {f.coringa && <div className="row wrap">{MOTIVOS.map((x) => <Chip key={x} c={(f.motivosCoringa || []).includes(x) ? "on" : ""} style={{ cursor: "pointer" }} onClick={() => tog("motivosCoringa", x)}>{x}</Chip>)}</div>}
      <Campo label="Materiais (um por linha; quantidade depois de |)"><textarea value={matTxt} onChange={(e) => setMatTxt(e.target.value)} placeholder={"Bambolê | 10\nFita crepe (rolo) | 2"} /></Campo>
      {T("resumo", "Resumo")}{T("objetivo", "Objetivo")}{T("preparo", "Antes de começar")}{T("descricao", "Como jogar (passo a passo)")}{T("regras", "Regras de ouro")}{T("variacoes", "Variações por idade")}{T("seguranca", "Segurança")}{T("dica", "Dica do monitor")}
      <div className="grid2" style={{ marginTop: 12 }}>
        {a.id ? <Btn v="danger" onClick={async () => { if (confirmar("Apagar atividade?")) { await deleteDoc(doc(db, "atividades", a.id)); onClose(); } }}>Apagar</Btn> : <span />}
        <Btn v="ok" onClick={salvar}>Salvar</Btn>
      </div>
    </Modal>
  );
}
