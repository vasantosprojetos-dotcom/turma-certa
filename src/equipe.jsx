import React, { useState, useEffect } from "react";
import { db, auth, doc, setDoc, getDoc, updateDoc, deleteDoc, collection, serverTimestamp, signOut } from "./firebase.js";
import { useApp, Btn, Card, Chip, Modal, Voltar, Vazio, Campo, confirmar } from "./ui.jsx";
import { PAPEIS, isGestor, useCol, useDocData, auditar, fmtData } from "./util.js";

const STATUS_CAD = { preenchimento: ["Em preenchimento", ""], enviado: ["Enviado", "amarelo"], ajustes: ["Ajustes solicitados", "vermelho"], aprovado: ["Aprovado", "verde"] };

export function Equipe() {
  const ctx = useApp();
  const [aba, setAba] = useState("pessoas");
  return (
    <>
      <Voltar onClick={ctx.voltar} titulo="Equipe" />
      <div className="row wrap">{[["pessoas", "Pessoas e alocação"], ["convites", "Convites"], ["cadastros", "Cadastros"]].map(([k, n]) => <Chip key={k} c={aba === k ? "on" : ""} style={{ cursor: "pointer", padding: "10px 14px", fontSize: 14 }} onClick={() => setAba(k)}>{n}</Chip>)}</div>
      {aba === "pessoas" && <Pessoas />}
      {aba === "convites" && <Convites />}
      {aba === "cadastros" && <Cadastros />}
    </>
  );
}

function Pessoas() {
  const ctx = useApp();
  const { ed, edId, papel } = ctx;
  const [users] = useCol(collection(db, "usuarios"), []);
  const [aloc] = useCol(collection(db, "edicoes", edId, "alocacoes"), [edId]);
  const [cads] = useCol(collection(db, "monitores"), []);
  const [sel, setSel] = useState(null);
  const [todos, setTodos] = useState(false);
  const am = Object.fromEntries((aloc || []).map((a) => [a.id, a]));
  // Quem é desta colônia: alocado nela, ou com ela no perfil (perfis antigos = Santa Dorotéia).
  const daColonia = (u) => isGestor(u.papel) || am[u.id] || (u.edicoes || ["sd-dez-2026"]).includes(edId);
  const cm = Object.fromEntries((cads || []).map((a) => [a.id, a]));
  const semRef = (ed.turmas || []).filter((t) => !(aloc || []).some((a) => a.papelTurma?.[t.id] === "referencia"));
  return (
    <>
      {semRef.length > 0 && <div className="alerta amarelo">Turmas sem monitor de referência: {semRef.map((t) => t.nome).join(", ")}</div>}
      <label className="row" style={{ color: "inherit", fontSize: 15 }}><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Mostrar pessoas de outras colônias (para trazer alguém para esta)</label>
      <div className="lista">
        {(users || []).filter((u) => todos || daColonia(u)).sort((a, b) => (a.nome || "").localeCompare(b.nome || "")).map((u) => {
          const a = am[u.id]; const c = cm[u.id];
          return (
            <div key={u.id} className="item click" onClick={() => setSel(u)} style={{ opacity: u.ativo === false ? 0.5 : 1 }}>
              <div style={{ flex: 1 }}><b>{u.nome}</b> <Chip>{PAPEIS[u.papel]}</Chip>{u.ativo === false && <Chip c="vermelho">desativado</Chip>}{!daColonia(u) && <Chip c="amarelo">outra colônia</Chip>}
                <div className="sub small">{u.email}{c?.celular ? ` · ${c.celular}` : ""}</div>
                <div className="small">{(a?.turmas || []).map((t) => `${ctx.turmaMap[t]?.nome} (${a.papelTurma?.[t] === "referencia" ? "ref." : "apoio"})`).join(", ") || <span className="sub">sem turma</span>}</div></div>
              {u.papel === "monitor" && <Chip c={STATUS_CAD[c?.status || "preenchimento"][1]}>{STATUS_CAD[c?.status || "preenchimento"][0]}</Chip>}
            </div>
          );
        })}
      </div>
      {sel && <EditarPessoa u={sel} aloc={am[sel.id]} onClose={() => setSel(null)} />}
    </>
  );
}

function EditarPessoa({ u, aloc, onClose }) {
  const ctx = useApp();
  const { ed, edId, papel } = ctx;
  const [turmas, setTurmas] = useState(aloc?.turmas || []);
  const [pt, setPt] = useState(aloc?.papelTurma || {});
  const [p, setP] = useState(u.papel);
  const [nome, setNome] = useState(u.nome);
  const [eds, setEds] = useState(u.edicoes || (["coordenador", "monitor"].includes(u.papel) ? ["sd-dez-2026"] : []));
  const [nomesEd, setNomesEd] = useState({});
  useEffect(() => { (ctx.eds || []).forEach((id) => getDoc(doc(db, "edicoes", id)).then((s) => s.exists() && setNomesEd((m) => ({ ...m, [id]: s.data().projeto }))).catch(() => {})); }, []);
  async function salvar() {
    if (isGestor(papel) && ["coordenador", "monitor"].includes(p)) {
      const nov = [...new Set(turmas.length ? [...eds, edId] : eds)];
      if (nov.join() !== (u.edicoes || []).join()) { await updateDoc(doc(db, "usuarios", u.id), { edicoes: nov }); auditar("colonias_alteradas", { uid: u.id }, { edicoes: nov }); }
    }
    if (turmas.length) await setDoc(doc(db, "edicoes", edId, "alocacoes", u.id), { nome, turmas, papelTurma: Object.fromEntries(turmas.map((t) => [t, pt[t] || "apoio"])), atualizadoEm: serverTimestamp() });
    else if (aloc) await deleteDoc(doc(db, "edicoes", edId, "alocacoes", u.id));
    if (isGestor(papel) && (p !== u.papel || nome !== u.nome)) { await updateDoc(doc(db, "usuarios", u.id), { papel: p, nome }); auditar("papel_alterado", { uid: u.id }, { de: u.papel, para: p }); }
    if (turmas.length && p !== "monitor" && !isGestor(papel)) {}
    ctx.toast("Salvo"); onClose();
  }
  async function ativar(v) {
    if (!v && !confirmar(`Desativar ${u.nome}? A pessoa perde o acesso imediatamente (logout remoto).`)) return;
    await updateDoc(doc(db, "usuarios", u.id), { ativo: v }); auditar(v ? "usuario_reativado" : "usuario_desativado", { uid: u.id }); onClose();
  }
  return (
    <Modal titulo={u.nome} onClose={onClose}>
      <div className="sub">{u.email}</div>
      {isGestor(papel) && <>
        <Campo label="Nome"><input value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
        <Campo label="Papel"><select value={p} onChange={(e) => setP(e.target.value)}>{Object.entries(PAPEIS).filter(([k]) => k !== "admin" || papel === "admin").map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        {["coordenador", "monitor"].includes(p) && <>
          <label>Colônias em que atua</label>
          <div className="row wrap">{(ctx.eds || []).map((id) => <Chip key={id} c={eds.includes(id) ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => setEds(eds.includes(id) ? eds.filter((x) => x !== id) : [...eds, id])}>{nomesEd[id] || id}</Chip>)}</div>
          <div className="sub small">{p === "coordenador" ? "A coordenação só vê e decide nas colônias marcadas." : "O monitor também passa a ver a colônia quando é colocado em uma turma dela."}</div>
        </>}
      </>}
      <label>Turmas nesta edição</label>
      <div className="lista">{(ed.turmas || []).map((t) => {
        const on = turmas.includes(t.id);
        return (
          <div key={t.id} className="item" style={{ borderLeft: `6px solid ${t.cor}` }}>
            <label className="row" style={{ flex: 1, margin: 0, color: "inherit", fontSize: 15 }}><input type="checkbox" checked={on} onChange={() => setTurmas(on ? turmas.filter((x) => x !== t.id) : [...turmas, t.id])} style={{ width: 22, minHeight: 22 }} /> {t.nome}</label>
            {on && <select value={pt[t.id] || "apoio"} onChange={(e) => setPt({ ...pt, [t.id]: e.target.value })} style={{ width: "auto" }}><option value="referencia">Referência</option><option value="apoio">Apoio</option></select>}
          </div>
        );
      })}</div>
      <div className="sub small">O monitor só vê as crianças das turmas marcadas aqui. O de referência pode corrigir a chamada do dia.</div>
      <Btn v="ok" className="full" style={{ marginTop: 12 }} onClick={salvar}>Salvar</Btn>
      {isGestor(papel) && u.id !== ctx.user.uid && (u.ativo === false ? <Btn v="sec" className="full" style={{ marginTop: 8 }} onClick={() => ativar(true)}>Reativar acesso</Btn> : <Btn v="danger" className="full" style={{ marginTop: 8 }} onClick={() => ativar(false)}>Desativar acesso (celular perdido / saiu da equipe)</Btn>)}
    </Modal>
  );
}

function Convites() {
  const ctx = useApp();
  const [convsTodos] = useCol(collection(db, "convites"), []);
  const convs = (convsTodos || []).filter((c) => !c.edicaoId || c.edicaoId === ctx.edId || ["gestor", "admin"].includes(c.papel));
  const [users] = useCol(collection(db, "usuarios"), []);
  const [lote, setLote] = useState(""); const [papel, setPapel] = useState("monitor");
  const [turmasCv, setTurmasCv] = useState([]); const [papelT, setPapelT] = useState("referencia");
  const emails = new Set((users || []).map((u) => (u.email || "").toLowerCase()));
  const url = location.origin + location.pathname;
  async function criar() {
    const linhas = lote.split(/\n/).map((l) => l.trim()).filter(Boolean);
    let n = 0;
    for (const l of linhas) {
      const m = l.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
      if (!m) continue;
      const email = m[0].toLowerCase();
      const nome = l.replace(m[0], "").replace(/[,;<>\t]+/g, " ").trim();
      const extra = papel === "monitor" && turmasCv.length ? { turmas: turmasCv, papelTurma: Object.fromEntries(turmasCv.map((t) => [t, papelT])) } : {};
      await setDoc(doc(db, "convites", email), { email, nome, papel, edicaoId: ctx.edId, ...extra, criadoPor: ctx.perfil.nome, criadoEm: serverTimestamp() });
      n++;
    }
    auditar("convites_criados", { edicaoId: ctx.edId }, { n, papel });
    ctx.toast(`${n} convite(s) criado(s)`); setLote("");
  }
  const msg = `Olá! Você foi convidado(a) para o app Turma Certa da colônia ${ctx.ed?.projeto || ""}.\n1. Abra ${url} no celular\n2. Toque em "Criar conta (convite)" e use este mesmo e-mail\n3. Preencha seu cadastro\nNo iPhone, adicione à Tela de Início (Compartilhar › Adicionar à Tela de Início).`;
  return (
    <>
      <Card>
        <h3>Novos convites · {ctx.ed?.projeto}</h3>
        <div className="alerta azul small">Quem for convidado aqui entra na colônia <b>{ctx.ed?.projeto}</b> e só vê esta colônia. Para convidar para outra, troque a colônia no topo do app.</div>
        <div className="sub small">Um por linha: nome e e-mail. Ex.: “Ana Souza ana@gmail.com”.</div>
        <textarea value={lote} onChange={(e) => setLote(e.target.value)} placeholder={"Ana Souza ana@gmail.com\nBruno Lima bruno@gmail.com"} />
        {isGestor(ctx.papel) && <Campo label="Papel"><select value={papel} onChange={(e) => setPapel(e.target.value)}>{Object.entries(PAPEIS).filter(([k]) => k !== "admin" || ctx.papel === "admin").map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>}
        {papel === "monitor" && <>
          <label>Turma (opcional: o monitor já entra nela ao criar a conta)</label>
          <div className="row wrap">{(ctx.ed?.turmas || []).map((t) => <Chip key={t.id} c={turmasCv.includes(t.id) ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => setTurmasCv(turmasCv.includes(t.id) ? turmasCv.filter((x) => x !== t.id) : [...turmasCv, t.id])}>{t.nome}</Chip>)}</div>
          {turmasCv.length > 0 && <Campo label="Papel na turma"><select value={papelT} onChange={(e) => setPapelT(e.target.value)}><option value="referencia">Referência</option><option value="apoio">Apoio</option></select></Campo>}
        </>}
        <Btn onClick={criar} disabled={!lote.trim() || !isGestor(ctx.papel)}>Criar convites</Btn>
        {!isGestor(ctx.papel) && <div className="sub small">Só gestores criam convites.</div>}
      </Card>
      <Card>
        <h3>Mensagem para enviar no WhatsApp</h3>
        <div className="pre small" style={{ background: "#F0F3F6", padding: 10, borderRadius: 10 }}>{msg}</div>
        <div className="row wrap"><Btn v="sec sm" onClick={() => { navigator.clipboard?.writeText(msg); ctx.toast("Copiado"); }}>Copiar</Btn>
          <a className="btn sec sm" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a></div>
      </Card>
      <div className="lista">
        {(convs || []).map((c) => ((c.turmasNome = (c.turmas || []).map((t) => ctx.turmaMap?.[t]?.nome || t).join(", ")), c)).map((c) => (
          <div key={c.id} className="item">
            <div style={{ flex: 1 }}><b>{c.nome || c.email}</b> <Chip>{PAPEIS[c.papel]}</Chip><div className="sub small">{c.email}{c.turmasNome ? ` · ${c.turmasNome}` : ""}</div></div>
            {emails.has(c.email) ? <Chip c="verde">conta criada</Chip> : <Chip c="amarelo">aguardando</Chip>}
            {isGestor(ctx.papel) && <Btn v="ghost sm" onClick={() => confirmar("Apagar convite?") && deleteDoc(doc(db, "convites", c.id))}>✕</Btn>}
          </div>
        ))}
      </div>
    </>
  );
}

function Cadastros() {
  const ctx = useApp();
  const [cads] = useCol(collection(db, "monitores"), []);
  const [sel, setSel] = useState(null);
  const ord = ["enviado", "ajustes", "preenchimento", "aprovado"];
  return (
    <>
      <div className="lista">{(cads || []).sort((a, b) => ord.indexOf(a.status) - ord.indexOf(b.status)).map((c) => (
        <div key={c.id} className="item click" onClick={() => setSel(c)}>
          <div style={{ flex: 1 }}><b>{c.nome}</b><div className="sub small">{c.celular} · {c.formacao?.curso || ""}</div></div>
          <Chip c={STATUS_CAD[c.status || "preenchimento"][1]}>{STATUS_CAD[c.status || "preenchimento"][0]}</Chip>
        </div>
      ))}</div>
      {!cads?.length && <Vazio>Nenhum cadastro ainda.</Vazio>}
      {sel && <VerCadastro c={sel} onClose={() => setSel(null)} />}
    </>
  );
}

function VerCadastro({ c, onClose }) {
  const ctx = useApp();
  const gestor = isGestor(ctx.papel);
  const priv = useDocData(gestor ? doc(db, "monitoresPrivado", c.id) : null, [c.id]);
  const [com, setCom] = useState("");
  useEffect(() => { if (gestor) auditar("ver_dados_monitor", { uid: c.id }); }, []);
  async function decidir(status) {
    if (status === "ajustes" && !com) return ctx.toast("Escreva o que precisa ajustar");
    await updateDoc(doc(db, "monitores", c.id), { status, comentarioGestao: com, decididoPor: ctx.perfil.nome, decididoEm: serverTimestamp() });
    auditar("cadastro_" + status, { uid: c.id }); ctx.toast(status === "aprovado" ? "Cadastro aprovado" : "Ajustes solicitados"); onClose();
  }
  const L = ({ k, v }) => v ? <div className="small"><b>{k}:</b> {v}</div> : null;
  return (
    <Modal titulo={c.nome} onClose={onClose}>
      <Card>
        <L k="Nome social" v={c.nomeSocial} /><L k="Nascimento" v={c.nascimento} /><L k="Celular" v={c.celular} /><L k="Uniforme" v={c.uniforme} />
        <L k="Formação" v={[c.formacao?.escolaridade, c.formacao?.curso, c.formacao?.instituicao, c.formacao?.periodo, c.formacao?.cref && "CREF " + c.formacao.cref].filter(Boolean).join(" · ")} />
        <L k="Primeiros socorros" v={c.certificacoes?.primeirosSocorros} /><L k="Salva-vidas" v={c.certificacoes?.salvaVidas} /><L k="Outras" v={c.certificacoes?.outras} />
      </Card>
      {gestor ? priv ? <Card>
        <L k="CPF" v={priv.cpf} /><L k="RG" v={priv.rg} /><L k="Endereço" v={[priv.endereco, priv.numero, priv.complemento, priv.cep].filter(Boolean).join(", ")} />
        <L k="Emergência" v={[priv.emergNome, priv.emergParentesco, priv.emergTel].filter(Boolean).join(" · ")} />
        <L k="PIX" v={[priv.pixTipo, priv.pixChave].filter(Boolean).join(": ")} /><L k="Banco" v={[priv.banco, priv.agencia && "ag. " + priv.agencia, priv.conta && "cc " + priv.conta].filter(Boolean).join(" · ")} />
        <L k="Saúde" v={priv.saude} />
      </Card> : <div className="sub">Carregando dados pessoais…</div> : <div className="sub small">Dados pessoais (CPF, banco, PIX) só para gestores.</div>}
      {gestor && <>
        <Campo label="Comentário (para ajustes)"><input value={com} onChange={(e) => setCom(e.target.value)} /></Campo>
        <div className="grid2" style={{ marginTop: 10 }}><Btn v="warn" onClick={() => decidir("ajustes")}>Pedir ajustes</Btn><Btn v="ok" onClick={() => decidir("aprovado")}>Aprovar</Btn></div>
      </>}
    </Modal>
  );
}

// ---------------- Cadastro do próprio monitor ----------------
const PASSOS = ["Privacidade", "Identificação", "Contato e endereço", "Emergência", "Pagamento", "Formação", "Revisão"];
export function CadastroMonitor({ bloqueante }) {
  const ctx = useApp();
  const uid = ctx.user.uid;
  const pub = useDocData(doc(db, "monitores", uid), [uid]);
  const priv = useDocData(doc(db, "monitoresPrivado", uid), [uid]);
  const [f, setF] = useState(null); const [p, setP] = useState(null); const [passo, setPasso] = useState(0); const [tentou, setTentou] = useState(false);
  useEffect(() => { if (pub !== undefined && priv !== undefined && !f) { setF({ nome: ctx.perfil.nome, formacao: {}, certificacoes: {}, ...(pub || {}) }); setP(priv || {}); if (pub?.termoAceitoEm) setPasso(1); } }, [pub, priv]);
  if (!f) return <Vazio>Carregando…</Vazio>;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setPr = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const setSub = (g, k, v) => setF((x) => ({ ...x, [g]: { ...(x[g] || {}), [k]: v } }));
  // Grava sem esperar o servidor: com sinal fraco o passo avança e o cache envia depois.
  function guardar(status) {
    const st = status || (f.status === "aprovado" ? "aprovado" : f.status === "enviado" ? "enviado" : "preenchimento");
    const erro = (e) => { console.error(e); ctx.toast("Não consegui salvar: " + (e.code === "permission-denied" ? "sem permissão. Fale com a coordenação." : e.message)); };
    setDoc(doc(db, "monitores", uid), { ...f, status: st, email: ctx.user.email, atualizadoEm: serverTimestamp() }, { merge: true }).catch(erro);
    setDoc(doc(db, "monitoresPrivado", uid), { ...p, atualizadoEm: serverTimestamp() }, { merge: true }).catch(erro);
  }
  function prox() { guardar(); setPasso((x) => Math.min(PASSOS.length - 1, x + 1)); window.scrollTo(0, 0); }
  // campo obrigatório → passo onde ele fica
  const OBRIG = [["nome", "Nome", 1, () => f.nome], ["cpf", "CPF", 1, () => p.cpf], ["nasc", "Data de nascimento", 1, () => f.nascimento], ["unif", "Tamanho do uniforme", 1, () => f.uniforme], ["cel", "Celular", 2, () => f.celular], ["emerg", "Telefone de emergência", 3, () => p.emergTel], ["pix", "Chave PIX", 4, () => p.pixChave]];
  const faltando = OBRIG.filter(([, , , ok]) => !String(ok() || "").trim());
  function enviar() {
    setTentou(true);
    if (faltando.length) { window.scrollTo(0, 0); return ctx.toast("Falta preencher: " + faltando.map((x) => x[1]).join(", ")); }
    guardar(f.status === "aprovado" ? "aprovado" : "enviado"); setF((x) => ({ ...x, status: x.status === "aprovado" ? "aprovado" : "enviado" }));
    ctx.toast("Cadastro enviado para aprovação ✔");
    if (!bloqueante) ctx.voltar();
  }
  const I = (k, label, props = {}) => <Campo label={label}><input value={f[k] || ""} onChange={(e) => set(k, e.target.value)} {...props} /></Campo>;
  const IP = (k, label, props = {}) => <Campo label={label}><input value={p[k] || ""} onChange={(e) => setPr(k, e.target.value)} {...props} /></Campo>;
  return (
    <>
      {bloqueante ? <h1>Seu cadastro</h1> : <Voltar onClick={ctx.voltar} titulo="Meu cadastro" />}
      {f.status === "ajustes" && <div className="alerta vermelho">A gestão pediu ajustes: {f.comentarioGestao}</div>}
      {f.status === "enviado" && <div className="alerta amarelo">Cadastro enviado. Aguardando aprovação da gestão.</div>}
      {f.status === "aprovado" && <div className="alerta verde">Cadastro aprovado. Mudanças aqui ficam registradas.</div>}
      <div className="row" style={{ gap: 4 }}>{PASSOS.map((n, i) => <div key={n} style={{ flex: 1, height: 6, borderRadius: 3, background: i <= passo ? "#1E7299" : "#D9DEE4" }} />)}</div>
      <div className="sub small">Passo {passo + 1} de {PASSOS.length}: <b>{PASSOS[passo]}</b> · dá para salvar e continuar depois</div>
      {(tentou || passo === PASSOS.length - 1) && faltando.length > 0 && (
        <div className="alerta vermelho">
          <b>Para enviar, falta preencher:</b>
          {faltando.map(([k, n, ps]) => <div key={k} className="row" style={{ justifyContent: "space-between" }}>• {n} <Btn v="sec sm" onClick={() => { setPasso(ps); window.scrollTo(0, 0); }}>Ir para “{PASSOS[ps]}”</Btn></div>)}
        </div>
      )}
      <Card>
        {passo === 0 && <>
          <h3>Como usamos seus dados</h3>
          <div className="small">A Zum Recreação coleta seus dados para contrato, seguro, pagamento e para a segurança das crianças. Dados bancários, CPF e endereço só são vistos pelos gestores. Seu acesso ao app termina com o fim da edição. Você pode pedir a correção ou exclusão dos seus dados à gestão.</div>
          <div className="small">Durante a colônia você verá dados de crianças da sua turma, inclusive de saúde. Eles são confidenciais: não tire print, não compartilhe e não comente fora da equipe.</div>
          <label className="row" style={{ color: "inherit", fontSize: 15 }}><input type="checkbox" checked={!!f.termoAceitoEm} onChange={(e) => set("termoAceitoEm", e.target.checked ? new Date().toISOString() : null)} style={{ width: 22, minHeight: 22 }} /> Li e concordo</label>
        </>}
        {passo === 1 && <>{I("nome", "Nome completo")}{I("nomeSocial", "Nome social (opcional)")}{IP("cpf", "CPF", { inputMode: "numeric" })}{IP("rg", "RG / órgão emissor")}{I("nascimento", "Data de nascimento", { type: "date" })}
          <Campo label="Tamanho do uniforme"><select value={f.uniforme || ""} onChange={(e) => set("uniforme", e.target.value)}><option value="">—</option>{["PP", "P", "M", "G", "GG", "XG"].map((x) => <option key={x}>{x}</option>)}</select></Campo></>}
        {passo === 2 && <>{I("celular", "Celular (WhatsApp)", { inputMode: "tel" })}{IP("cep", "CEP", { inputMode: "numeric" })}{IP("endereco", "Rua / bairro / cidade")}<div className="grid2">{IP("numero", "Número")}{IP("complemento", "Complemento")}</div></>}
        {passo === 3 && <>{IP("emergNome", "Contato de emergência: nome")}{IP("emergParentesco", "Parentesco")}{IP("emergTel", "Telefone", { inputMode: "tel" })}
          <Campo label="Saúde (opcional): alergias ou condições que a equipe deve saber em emergência"><textarea value={p.saude || ""} onChange={(e) => setPr("saude", e.target.value)} /></Campo>
          {p.saude && <label className="row" style={{ color: "inherit" }}><input type="checkbox" checked={!!p.saudeConsentimento} onChange={(e) => setPr("saudeConsentimento", e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Autorizo a gestão a usar essa informação em emergência</label>}</>}
        {passo === 4 && <><Campo label="Tipo de chave PIX"><select value={p.pixTipo || ""} onChange={(e) => setPr("pixTipo", e.target.value)}><option value="">—</option>{["CPF", "Celular", "E-mail", "Aleatória"].map((x) => <option key={x}>{x}</option>)}</select></Campo>
          {IP("pixChave", "Chave PIX")}{IP("banco", "Banco")}<div className="grid2">{IP("agencia", "Agência")}{IP("conta", "Conta")}</div>{IP("titular", "Titular da conta (se não for você)")}</>}
        {passo === 5 && <>
          <Campo label="Escolaridade"><select value={f.formacao?.escolaridade || ""} onChange={(e) => setSub("formacao", "escolaridade", e.target.value)}><option value="">—</option>{["Ensino médio", "Superior em andamento", "Superior completo", "Pós-graduação"].map((x) => <option key={x}>{x}</option>)}</select></Campo>
          <div className="grid2"><Campo label="Curso"><input value={f.formacao?.curso || ""} onChange={(e) => setSub("formacao", "curso", e.target.value)} /></Campo><Campo label="Instituição"><input value={f.formacao?.instituicao || ""} onChange={(e) => setSub("formacao", "instituicao", e.target.value)} /></Campo>
            <Campo label="Período"><input value={f.formacao?.periodo || ""} onChange={(e) => setSub("formacao", "periodo", e.target.value)} /></Campo><Campo label="CREF (se tiver)"><input value={f.formacao?.cref || ""} onChange={(e) => setSub("formacao", "cref", e.target.value)} /></Campo></div>
          <Campo label="Primeiros socorros: validade do certificado"><input type="date" value={f.certificacoes?.primeirosSocorros || ""} onChange={(e) => setSub("certificacoes", "primeirosSocorros", e.target.value)} /></Campo>
          <Campo label="Salva-vidas: validade"><input type="date" value={f.certificacoes?.salvaVidas || ""} onChange={(e) => setSub("certificacoes", "salvaVidas", e.target.value)} /></Campo>
          <Campo label="Outras certificações"><input value={f.certificacoes?.outras || ""} onChange={(e) => setSub("certificacoes", "outras", e.target.value)} /></Campo></>}
        {passo === 6 && <div className="small">
          <div><b>{f.nome}</b> {f.nomeSocial ? `(${f.nomeSocial})` : ""} · CPF {p.cpf ? "***" + String(p.cpf).slice(-3) : "—"} · {f.nascimento || "—"}</div>
          <div>📱 {f.celular || "—"} · 🏠 {[p.endereco, p.numero].filter(Boolean).join(", ") || "—"}</div>
          <div>🚑 {p.emergNome || "—"} {p.emergTel}</div><div>💸 PIX {p.pixTipo} {p.pixChave ? "informado" : "—"}</div>
          <div>🎓 {[f.formacao?.escolaridade, f.formacao?.curso].filter(Boolean).join(" · ") || "—"} · 👕 {f.uniforme || "—"}</div>
        </div>}
      </Card>
      <div className="grid2">
        <Btn v="sec" disabled={passo === 0} onClick={() => setPasso(passo - 1)}>Voltar</Btn>
        {passo < PASSOS.length - 1 ? <Btn disabled={passo === 0 && !f.termoAceitoEm} onClick={prox}>Salvar e continuar</Btn> : <Btn v="ok" onClick={enviar}>Enviar cadastro</Btn>}
      </div>
      {bloqueante && <Btn v="ghost" onClick={() => signOut(auth)}>Sair</Btn>}
    </>
  );
}
