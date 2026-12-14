import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  auth, db, doc, getDoc, setDoc, collection, query, where, serverTimestamp, onSnapshot,
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail
} from "./firebase.js";
import { Ctx, Btn, Card, Campo, Carregando, Vazio, Modal, useToast, CSS, CORES } from "./ui.jsx";
import { PAPEIS, isGestao, isGestor, useDocData, useOnline, diaPadrao, fmtData, telLink, auditar } from "./util.js";
import { useEscopo } from "./dados.js";
import { Hoje, Chamada, Saida, Contagem, TurmaLista, Piscina, Passeio } from "./monitor.jsx";
import { Registrar, MeusRegistros, Pendencias, AjudaModal } from "./registros.jsx";
import { AvisosMonitor, AvisosGestao, useAvisosNaoLidos, AvisosBanner } from "./avisos.jsx";
import { Agora, PainelSaidas, Contingencia } from "./agora.jsx";
import { Criancas, Importar } from "./criancas.jsx";
import { Equipe, CadastroMonitor } from "./equipe.jsx";
import { ProgramacaoGestao, ProgramacaoMonitor } from "./programacao.jsx";
import { Atividades } from "./atividades.jsx";
import { ManualGestao, ManualLeitura, useManualPendente } from "./manual.jsx";
import { Relatorios, Auditoria } from "./relatorios.jsx";
import { ConfigEdicao, Edicoes } from "./config.jsx";
import { Atencao } from "./atencao.jsx";
import { Entrada } from "./entrada.jsx";

function Login() {
  const [modo, setModo] = useState("entrar");
  const [email, setEmail] = useState(""); const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(""); const [ok, setOk] = useState(""); const [busy, setBusy] = useState(false);
  const traduz = (c) => ({
    "auth/invalid-credential": "E-mail ou senha incorretos.", "auth/wrong-password": "Senha incorreta.",
    "auth/user-not-found": "Conta não encontrada. Toque em Criar conta.", "auth/email-already-in-use": "Este e-mail já tem conta. Use Entrar.",
    "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.", "auth/invalid-email": "E-mail inválido.",
    "auth/network-request-failed": "Sem internet. O primeiro acesso precisa de conexão.", "auth/too-many-requests": "Muitas tentativas. Aguarde alguns minutos.",
  }[c] || "Não foi possível: " + c);
  async function go(e) {
    e.preventDefault(); setErro(""); setOk(""); setBusy(true);
    try {
      if (modo === "entrar") await signInWithEmailAndPassword(auth, email.trim(), senha);
      else if (modo === "criar") await createUserWithEmailAndPassword(auth, email.trim(), senha);
      else { await sendPasswordResetEmail(auth, email.trim()); setOk("Enviamos um link para redefinir a senha."); }
    } catch (x) { setErro(traduz(x.code)); }
    setBusy(false);
  }
  return (
    <div className="app" style={{ justifyContent: "center", padding: 16 }}>
      <Card style={{ maxWidth: 420, margin: "0 auto", width: "100%" }}>
        <div className="kicker">ZUM RECREAÇÃO</div>
        <h1 className="zt" style={{ fontSize: 28 }}>Turma Certa</h1>
        <div className="sub">Gestão da colônia de férias</div>
        <form onSubmit={go}>
          <Campo label="E-mail"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Campo>
          {modo !== "senha" && <Campo label="Senha"><input type="password" autoComplete={modo === "criar" ? "new-password" : "current-password"} value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={6} /></Campo>}
          {erro && <div className="alerta vermelho" style={{ marginTop: 10 }}>{erro}</div>}
          {ok && <div className="alerta verde" style={{ marginTop: 10 }}>{ok}</div>}
          <Btn className="full" style={{ marginTop: 14 }} disabled={busy}>{modo === "entrar" ? "Entrar" : modo === "criar" ? "Criar conta" : "Enviar link"}</Btn>
        </form>
        {modo === "criar" && <div className="sub small">Use o mesmo e-mail em que a gestão enviou seu convite.</div>}
        <div className="row wrap" style={{ justifyContent: "center" }}>
          {modo !== "entrar" && <Btn v="ghost" onClick={() => setModo("entrar")}>Já tenho conta</Btn>}
          {modo !== "criar" && <Btn v="ghost" onClick={() => setModo("criar")}>Criar conta (convite)</Btn>}
          {modo !== "senha" && <Btn v="ghost" onClick={() => setModo("senha")}>Esqueci a senha</Btn>}
        </div>
      </Card>
    </div>
  );
}

// Cria o perfil do usuário a partir do convite (ou como admin inicial).
// Convite que já traz a turma: o próprio monitor cria a alocação dele (as regras conferem com o convite).
async function alocarPeloConvite(user, cv) {
  if (!cv?.edicaoId || !cv.turmas?.length) return;
  const ref = doc(db, "edicoes", cv.edicaoId, "alocacoes", user.uid);
  try {
    if ((await getDoc(ref)).exists()) return;
    await setDoc(ref, { nome: cv.nome || "", turmas: cv.turmas, papelTurma: cv.papelTurma || {} });
  } catch (e) { console.warn("alocação pelo convite", e.message); }
}
async function garantirPerfil(user) {
  const ref = doc(db, "usuarios", user.uid);
  const s = await getDoc(ref);
  const email = (user.email || "").toLowerCase();
  if (s.exists()) {
    if (s.data().papel === "monitor") getDoc(doc(db, "convites", email)).then((c) => c.exists() && alocarPeloConvite(user, c.data())).catch(() => {});
    return s.data();
  }
  // A lista de administradores fica só nas regras do Firestore (não vai para o código público):
  // tenta criar o perfil de admin e, se as regras recusarem, segue para o convite.
  try {
    const p = { nome: email.split("@")[0], email, papel: "admin", ativo: true, criadoEm: serverTimestamp() };
    await setDoc(ref, p); auditar("perfil_criado", { uid: user.uid }, { papel: "admin" }); return p;
  } catch (e) { /* não é administrador */ }
  const c = await getDoc(doc(db, "convites", email));
  if (!c.exists()) return null;
  const cv = c.data();
  const p = { nome: cv.nome || email.split("@")[0], email, papel: cv.papel || "monitor", ativo: true, criadoEm: serverTimestamp() };
  if (cv.edicaoId && cv.papel !== "gestor" && cv.papel !== "admin") p.edicoes = [cv.edicaoId];
  await setDoc(ref, p); auditar("perfil_criado", { uid: user.uid }, { papel: p.papel });
  if (p.papel === "monitor") await alocarPeloConvite(user, cv);
  return p;
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [perfilOk, setPerfilOk] = useState(undefined);
  const [erroPerfil, setErroPerfil] = useState("");
  useEffect(() => onAuthStateChanged(auth, (u) => { setUser((old) => { if ((old?.uid || null) !== (u?.uid || null)) setPerfilOk(undefined); return u; }); }), []);
  useEffect(() => {
    if (!user) return;
    garantirPerfil(user).then((p) => setPerfilOk(!!p)).catch((e) => { console.error(e); setErroPerfil(e.message); setPerfilOk(true); });
  }, [user?.uid]);
  return (
    <>
      <style>{CSS}</style>
      {user === undefined ? <Carregando /> : !user ? <Login /> :
        perfilOk === undefined ? <Carregando /> :
          perfilOk === false ? <SemConvite user={user} /> : <Logado user={user} erroPerfil={erroPerfil} />}
    </>
  );
}

function SemConvite({ user }) {
  return (
    <div className="app" style={{ padding: 16, justifyContent: "center" }}>
      <Card style={{ maxWidth: 440, margin: "0 auto" }}>
        <h2>Sem convite para {user.email}</h2>
        <div className="sub">Peça à gestão da colônia para enviar um convite para este e-mail. Depois, entre de novo.</div>
        <Btn onClick={() => signOut(auth)}>Sair</Btn>
      </Card>
    </div>
  );
}

// Quais colônias (edições) esta pessoa vê:
// gestor/admin: todas as ativas; coordenador: as do perfil; monitor: as do perfil + onde tem alocação.
export const ED_LEGADO = "sd-dez-2026";
export function edicoesAtivas(cfg) {
  if (!cfg) return [];
  const l = cfg.edicoesAtivas?.length ? cfg.edicoesAtivas : cfg.edicaoAtiva ? [cfg.edicaoAtiva] : [];
  return [...new Set(l)];
}
function useMinhasEdicoes(perfil, cfg, uid) {
  const ativas = edicoesAtivas(cfg);
  const papel = perfil?.papel;
  const doPerfil = perfil ? (perfil.edicoes || (papel === "coordenador" || papel === "monitor" ? [ED_LEGADO] : [])) : [];
  const [comAloc, setComAloc] = useState({});
  const key = papel === "monitor" ? ativas.join() : "";
  useEffect(() => {
    if (papel !== "monitor" || !ativas.length) return;
    const uns = ativas.map((id) => onSnapshot(doc(db, "edicoes", id, "alocacoes", uid), (s) => setComAloc((m) => ({ ...m, [id]: s.exists() })), () => setComAloc((m) => ({ ...m, [id]: false }))));
    return () => uns.forEach((u) => u());
  }, [key, uid]);
  if (!perfil || cfg === undefined) return null;
  if (isGestor(papel)) return ativas;
  if (papel === "coordenador") return doPerfil;
  return [...new Set([...doPerfil.filter((id) => !ativas.length || ativas.includes(id) || id === ED_LEGADO), ...ativas.filter((id) => comAloc[id])])];
}

function Logado({ user, erroPerfil }) {
  const perfil = useDocData(doc(db, "usuarios", user.uid), [user.uid]);
  const cfg = useDocData(doc(db, "config", "app"), []);
  const online = useOnline();
  const lista = useMinhasEdicoes(perfil, cfg, user.uid);
  // guardado no aparelho para abrir sem internet
  const [cache, setCache] = useState(() => { try { return JSON.parse(localStorage.getItem("tc_eds") || "null"); } catch (e) { return null; } });
  useEffect(() => { if (lista && lista.length) { localStorage.setItem("tc_eds", JSON.stringify(lista)); setCache(lista); } }, [lista?.join()]);
  const eds = lista && (lista.length || online) ? lista : cache || lista || [];
  const [escolha, setEscolha] = useState(() => localStorage.getItem("tc_ed") || null);
  const edId = eds.includes(escolha) ? escolha : eds[0] || null;
  const trocar = (id) => { localStorage.setItem("tc_ed", id); setEscolha(id); };
  const ed = useDocData(edId ? doc(db, "edicoes", edId) : null, [edId]);
  const aloc = useDocData(edId ? doc(db, "edicoes", edId, "alocacoes", user.uid) : null, [edId, user.uid]);
  if (perfil === undefined || (lista === null && !cache) || (edId && ed === undefined)) return <Carregando />;
  if (!perfil) return <Vazio>Não consegui carregar seu perfil. {erroPerfil} <Btn v="sec" onClick={() => signOut(auth)}>Sair</Btn></Vazio>;
  if (perfil.ativo === false) return <Vazio>Seu acesso está desativado. Fale com a gestão. <Btn v="sec" onClick={() => signOut(auth)}>Sair</Btn></Vazio>;
  const papel = perfil.papel;
  if (!edId || ed === null) {
    if (isGestor(papel)) return <Shell user={user} perfil={perfil} ed={null} edId={null} aloc={null} forcar="config" eds={eds} trocar={trocar} />;
    return <Vazio>Você ainda não está em nenhuma colônia ativa. Aguarde a gestão. <Btn v="sec" onClick={() => signOut(auth)}>Sair</Btn></Vazio>;
  }
  return <Shell key={edId} user={user} perfil={perfil} ed={{ id: edId, ...ed }} edId={edId} aloc={aloc} eds={eds} trocar={trocar} />;
}

function Shell({ user, perfil, ed, edId, aloc, forcar, eds = [], trocar }) {
  const papel = perfil.papel;
  const gestao = isGestao(papel);
  const [data, setData] = useState(() => diaPadrao(ed?.datas || []));
  useEffect(() => { if (ed && !ed.datas?.includes(data)) setData(diaPadrao(ed.datas || [])); }, [ed?.datas?.join()]);
  const minhasTurmas = gestao ? (ed?.turmas || []).map((t) => t.id) : (aloc?.turmas || []);
  const [nav, setNav] = useState({ tab: forcar || (gestao ? "agora" : "hoje"), tela: null, p: {} });
  const [toastEl, toast] = useToast();
  const [ajuda, setAjuda] = useState(false);
  const [hc, setHc] = useState(() => localStorage.getItem("tc_hc") === "1");
  const online = useOnline();

  const [criancas, pc] = useEscopo(edId, "criancas", minhasTurmas, gestao);
  const [eventos, pe] = useEscopo(edId, "eventos", minhasTurmas, gestao, [["data", "==", data]], [data]);
  const [excecoes] = useEscopo(edId, "excecoes", minhasTurmas, gestao, [["data", "==", data]], [data]);
  const pendentes = pc || pe;

  const turmaMap = useMemo(() => Object.fromEntries((ed?.turmas || []).map((t) => [t.id, t])), [ed?.turmas]);
  const go = (tela, p = {}) => { setNav((n) => ({ ...n, tela, p })); window.scrollTo(0, 0); };
  const tab = (t) => { setNav({ tab: t, tela: null, p: {} }); window.scrollTo(0, 0); };
  const voltar = () => go(null);

  const ctx = { user, perfil, papel, gestao, ed, edId, aloc, eds, trocar, data, setData, minhasTurmas, turmaMap, criancas, eventos, excecoes, go, tab, voltar, toast, online, nav };

  // bloqueios: cadastro do monitor e manual
  const cad = useDocData(papel === "monitor" ? doc(db, "monitores", user.uid) : null, [user.uid, papel]);
  const manualPend = useManualPendente(user.uid);
  const naoLidos = useAvisosNaoLidos(ctx);

  // alertas urgentes (gestão): exceções pendentes e pedidos de ajuda abertos
  const [urgReg] = useEscopo(edId, "registros", minhasTurmas, gestao, [["status", "in", ["aberto", "analise"]]]);
  const urgentes = gestao ? [
    ...(excecoes || []).filter((x) => x.status === "pendente").map((x) => ({ id: x.id, txt: `Retirada por exceção: ${x.criancaNome}`, tipo: "exc" })),
    ...(urgReg || []).filter((r) => r.natureza === "ajuda" || r.gravidade === "grave").map((r) => ({ id: r.id, txt: `${r.categoriaNome || r.categoria} · ${turmaMap[r.turmaId]?.nome || ""}`, tipo: "reg" })),
  ] : [];
  const ultimos = useRef(new Set());
  useEffect(() => {
    const novos = urgentes.filter((u) => !ultimos.current.has(u.id));
    if (novos.length && ultimos.current.size >= 0 && urgReg && excecoes) {
      if (ultimos.current.__init) bip();
      if (navigator.vibrate) navigator.vibrate(300);
    }
    ultimos.current = new Set(urgentes.map((u) => u.id)); ultimos.current.__init = true;
  }, [urgentes.map((u) => u.id).join()]);

  if (forcar === "config") return <Ctx.Provider value={ctx}><div className="app"><main className="main"><ConfigEdicao primeira /></main></div></Ctx.Provider>;

  if (papel === "monitor") {
    if (cad === undefined) return <Carregando />;
    if (!cad || ["preenchimento", "ajustes"].includes(cad.status) || !cad.status) {
      return <Ctx.Provider value={ctx}><div className="app"><Topo ed={ed} pendentes={pendentes} online={online} eds={eds} trocar={trocar} /><main className="main"><CadastroMonitor bloqueante /></main></div></Ctx.Provider>;
    }
    if (manualPend) {
      return <Ctx.Provider value={ctx}><div className="app"><Topo ed={ed} pendentes={pendentes} online={online} eds={eds} trocar={trocar} /><main className="main"><ManualLeitura versao={manualPend} bloqueante /></main></div></Ctx.Provider>;
    }
  }

  const tabsMon = [["hoje", "🏠", "Hoje"], ["turma", "👧", "Turma"], ["atividades", "🎯", "Atividades"], ["avisos", "📣", "Avisos"], ["mais", "☰", "Mais"]];
  const tabsGes = [["agora", "📊", "Agora"], ["pendencias", "🛎️", "Pendências"], ["saidas", "🚪", "Saídas"], ["avisos", "📣", "Avisos"], ["mais", "☰", "Mais"]];
  const tabs = gestao ? tabsGes : tabsMon;
  const nPend = gestao ? urgentes.length : 0;

  let tela;
  const T = nav.tela;
  if (T === "chamada") tela = <Chamada {...nav.p} />;
  else if (T === "saida") tela = <Saida {...nav.p} />;
  else if (T === "contagem") tela = <Contagem {...nav.p} />;
  else if (T === "piscina") tela = <Piscina {...nav.p} />;
  else if (T === "passeio") tela = <Passeio {...nav.p} />;
  else if (T === "registrar") tela = <Registrar {...nav.p} />;
  else if (T === "hojeTurma") tela = <Hoje {...nav.p} />;
  else if (T === "turmaLista") tela = <TurmaLista {...nav.p} />;
  else if (T === "programacao") tela = gestao ? <ProgramacaoGestao /> : <ProgramacaoMonitor />;
  else if (T === "manual") tela = gestao && isGestor(papel) ? <ManualGestao /> : <ManualLeitura />;
  else if (T === "perfil") tela = <CadastroMonitor />;
  else if (T === "meusRegistros") tela = <MeusRegistros />;
  else if (T === "criancas") tela = <Criancas />;
  else if (T === "importar") tela = <Importar />;
  else if (T === "equipe") tela = <Equipe />;
  else if (T === "atividades") tela = <Atividades />;
  else if (T === "relatorios") tela = <Relatorios />;
  else if (T === "auditoria") tela = <Auditoria />;
  else if (T === "config") tela = <ConfigEdicao />;
  else if (T === "edicoes") tela = <Edicoes />;
  else if (T === "novaEdicao") tela = <ConfigEdicao nova={nav.p.modelo || "loyola"} />;
  else if (T === "atencao") tela = <Atencao />;
  else if (T === "entrada") tela = <Entrada />;
  else if (T === "contingencia") tela = <Contingencia {...nav.p} />;
  else if (T === "turmasGestao") tela = <TurmasGestao />;
  else {
    const t = nav.tab;
    if (t === "hoje") tela = <Hoje />;
    else if (t === "turma") tela = <TurmaLista />;
    else if (t === "atividades") tela = <Atividades />;
    else if (t === "avisos") tela = gestao ? <AvisosGestao /> : <AvisosMonitor />;
    else if (t === "agora") tela = <Agora />;
    else if (t === "pendencias") tela = <Pendencias />;
    else if (t === "saidas") tela = <PainelSaidas />;
    else if (t === "mais") tela = <Mais hc={hc} setHc={(v) => { setHc(v); localStorage.setItem("tc_hc", v ? "1" : "0"); }} />;
  }

  return (
    <Ctx.Provider value={ctx}>
      <div className={"app" + (hc ? " hc" : "")}>
        <Topo ed={ed} pendentes={pendentes} online={online} eds={eds} trocar={trocar} />
        {gestao && urgentes.length > 0 && (
          <div className="urgente noprint" onClick={() => tab("pendencias")} role="alert">
            <span>🚨 {urgentes.length === 1 ? urgentes[0].txt : `${urgentes.length} alertas urgentes`}</span><span>Abrir ›</span>
          </div>
        )}
        <main className="main">{!gestao && <AvisosBanner />}{tela}</main>
        {!gestao && <button className="ajuda noprint" onClick={() => setAjuda(true)}>🆘 Ajuda</button>}
        {gestao && <button className="ajuda noprint" style={{ background: "#1E7299", boxShadow: "none" }} onClick={() => setAjuda(true)}>🆘</button>}
        <nav className="nav noprint"><div className="in">
          {tabs.map(([k, ic, nome]) => (
            <button key={k} className={nav.tab === k && !nav.tela ? "on" : ""} onClick={() => tab(k)}>
              <span className="ic">{ic}</span>{nome}
              {k === "avisos" && naoLidos > 0 && <span className="badge">{naoLidos}</span>}
              {k === "pendencias" && nPend > 0 && <span className="badge">{nPend}</span>}
            </button>
          ))}
        </div></nav>
        {ajuda && <AjudaModal onClose={() => setAjuda(false)} />}
        {toastEl}
      </div>
    </Ctx.Provider>
  );
}

function bip() {
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach((t) => { const o = a.createOscillator(); const g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.value = 0.2; o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.15); });
  } catch (e) {}
}

function Topo({ ed, pendentes, online, eds = [], trocar }) {
  const cor = !online ? ["#FDE7E5", "#8E1B12", "#B42318", "Sem conexão"] : pendentes ? ["#FFF3DF", "#8A3D06", "#D9661F", "Enviando…"] : ["#E5F6EF", "#14614B", "#177A5E", "Sincronizado"];
  const [nomes, setNomes] = useState({});
  useEffect(() => {
    if (eds.length < 2) return;
    eds.forEach((id) => getDoc(doc(db, "edicoes", id)).then((s) => s.exists() && setNomes((m) => ({ ...m, [id]: s.data().projeto || s.data().nome }))).catch(() => {}));
  }, [eds.join()]);
  return (
    <header className="top">
      <div className="topin">
        <div style={{ minWidth: 0 }}>
          {eds.length > 1 ? (
            <select className="kicker edsel noprint" value={ed?.id || ""} onChange={(e) => trocar(e.target.value)} aria-label="Trocar de colônia" style={{ color: ed?.cor || "#1E7299" }}>
              {eds.map((id) => <option key={id} value={id}>{(nomes[id] || id).toUpperCase()}</option>)}
            </select>
          ) : <div className="kicker" style={{ color: ed?.cor || undefined }}>{(ed?.projeto || "Colônia").toUpperCase()}</div>}
          <div className="titulo zt">{ed?.nome || "Turma Certa"}</div>
        </div>
        <div className="sync" style={{ background: cor[0], color: cor[1] }}><i style={{ background: cor[2] }} />{cor[3]}</div>
      </div>
      <div className="faixa">{["#06B1CE", "#C8578E", "#FBA841", "#F5853F", "#1B8A6B", "#1E7299"].map((c) => <span key={c} style={{ background: c }} />)}</div>
    </header>
  );
}

function TurmasGestao() {
  const { ed, go, voltar } = React.useContext(Ctx);
  return (
    <>
      <div className="row"><Btn v="ghost" onClick={voltar}>‹</Btn><h1>Turmas</h1></div>
      <div className="sub">Abra a visão de monitor de qualquer turma: chamada, saída e contagem.</div>
      <div className="lista">
        {(ed.turmas || []).map((t) => (
          <div key={t.id} className="item click" onClick={() => go("hojeTurma", { turmaId: t.id })} style={{ borderLeft: `6px solid ${t.cor}` }}>
            <div style={{ flex: 1 }}><b>{t.nome}</b><div className="sub small">{t.faixa}</div></div>›
          </div>
        ))}
      </div>
    </>
  );
}

function Mais({ hc, setHc }) {
  const { perfil, papel, gestao, go, user, ed, data, setData } = React.useContext(Ctx);
  const itensMon = [["atencao", "❗", "Atenção: deficiências e alergias"], ["programacao", "📅", "Programação da semana"], ["meusRegistros", "📝", "Meus registros"], ["manual", "📘", "Manual do monitor"], ["perfil", "👤", "Meu cadastro"]];
  const itensGes = [
    ["entrada", "✅", "Entrada: conferência geral (A–Z)"],
    ["turmasGestao", "👧", "Turmas (chamada e saída)"], ["criancas", "🧒", "Crianças e responsáveis"], ["importar", "📥", "Importar inscrições"],
    ["programacao", "📅", "Programação"], ["equipe", "🧑‍🤝‍🧑", "Equipe: convites, cadastros, alocação"], ["atividades", "🎯", "Banco de atividades"],
    ["manual", "📘", "Manual e aceites"], ["relatorios", "📊", "Relatórios (Excel)"], ["contingencia", "🖨️", "Lista de contingência (imprimir)"],
    ["atencao", "❗", "Atenção: deficiências e alergias"],
    ...(isGestor(papel) ? [["auditoria", "🔍", "Auditoria"], ["config", "⚙️", "Edição, datas e turmas"], ["edicoes", "🗂️", "Colônias (edições)"]] : []),
  ];
  return (
    <>
      <Card>
        <div className="row between"><div><b>{perfil.nome}</b><div className="sub small">{user.email} · {PAPEIS[papel]}</div></div>
          <Btn v="sec sm" onClick={() => signOut(auth)}>Sair</Btn></div>
      </Card>
      <Card>
        <label style={{ margin: 0 }}>Dia exibido</label>
        <select value={data} onChange={(e) => setData(e.target.value)}>
          {(ed.datas || []).map((d) => <option key={d} value={d}>{fmtData(d)}</option>)}
        </select>
        <label className="row" style={{ margin: 0, fontSize: 15, color: "inherit" }}><input type="checkbox" checked={hc} onChange={(e) => setHc(e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Alto contraste (uso ao sol)</label>
      </Card>
      <div className="lista">
        {(gestao ? itensGes : itensMon).map(([k, ic, nome]) => (
          <div key={k} className="item click" onClick={() => go(k)}><span style={{ fontSize: 22 }}>{ic}</span><b style={{ flex: 1 }}>{nome}</b>›</div>
        ))}
      </div>
      <div className="sub small" style={{ textAlign: "center" }}>Turma Certa · {ed.projeto} · {ed.nome}</div>
    </>
  );
}
