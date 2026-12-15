import React, { useState, useMemo } from "react";
import { db, doc, setDoc, getDoc, getDocs, collection, writeBatch, serverTimestamp } from "./firebase.js";
import { useApp, Btn, Card, Chip, Modal, Voltar, Vazio, Campo, confirmar } from "./ui.jsx";
import { ALERTAS, NADO, CATEGORIAS, clsAtencao, fmtTel, norm, slug, uid8, fmtData, idade, loadXLSX, auditar, esperadoNoDia } from "./util.js";

// ---------------- Lista e edição ----------------
export function Criancas() {
  const ctx = useApp();
  const { criancas, ed, turmaMap, voltar } = ctx;
  const [busca, setBusca] = useState(""); const [turma, setTurma] = useState(""); const [filtro, setFiltro] = useState("");
  const [sel, setSel] = useState(null);
  const [trocar, setTrocar] = useState(null);
  const problemas = (c) => [
    !(c.autorizados || []).length && "sem autorizados",
    !c.responsavel?.nome && "sem responsável",
    c.nascimentoOriginal && !c.nascimento && "data de nascimento inválida",
    (c.autorizados || []).some((a) => !a.tel) && "autorizado sem telefone",
    !c.dias?.length && "dias não informados",
    !c.turmaId && "sem turma",
    !c.revisado && "não revisada",
  ].filter(Boolean);
  const diaria = (c) => c.dias?.length > 0 && c.dias.length < (ed.datas || []).length;
  const lista = (criancas || []).filter((c) => (!busca || norm(c.nome).includes(norm(busca))) && (!turma || c.turmaId === turma) && (!filtro || (filtro === "inativas" ? c.ativo === false : filtro === "diárias" ? c.ativo !== false && diaria(c) : problemas(c).includes(filtro))))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  const ativos = (criancas || []).filter((c) => c.ativo !== false);
  const cont = (p) => ativos.filter((c) => problemas(c).includes(p)).length;
  return (
    <>
      <Voltar onClick={voltar} titulo="Crianças" direita={<Btn v="sm" onClick={() => setSel({ novo: true })}>+ Nova</Btn>} />
      <div className="sub">{ativos.length} crianças ativas · {(ed.turmas || []).map((t) => `${t.nome}: ${ativos.filter((c) => c.turmaId === t.id).length}`).join(" · ")}</div>
      <div className="row wrap">
        <Chip c={filtro === "diárias" ? "on" : "azul"} style={{ cursor: "pointer", padding: "6px 10px" }} onClick={() => setFiltro(filtro === "diárias" ? "" : "diárias")}>📅 diárias ({ativos.filter(diaria).length})</Chip>
        {["sem autorizados", "sem responsável", "data de nascimento inválida", "autorizado sem telefone", "dias não informados", "sem turma", "não revisada", "inativas"].map((p) => (
          <Chip key={p} c={filtro === p ? "on" : p === "inativas" ? "" : cont(p) ? "amarelo" : "verde"} style={{ cursor: "pointer", padding: "6px 10px" }} onClick={() => setFiltro(filtro === p ? "" : p)}>{p}{p !== "inativas" ? ` (${cont(p)})` : ""}</Chip>
        ))}
      </div>
      <div className="grid2"><input placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select value={turma} onChange={(e) => setTurma(e.target.value)}><option value="">Todas as turmas</option>{(ed.turmas || []).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></div>
      <div className="lista">
        {lista.map((c) => (
          <div key={c.id} className="item click" onClick={() => setSel(c)} style={{ borderLeft: `6px solid ${turmaMap[c.turmaId]?.cor || "#ccc"}`, opacity: c.ativo === false ? 0.5 : 1 }}>
            <Btn v="sec sm" style={{ order: 2, minHeight: 40, padding: "0 10px", whiteSpace: "nowrap" }} onClick={(e) => { e.stopPropagation(); setTrocar(c); }}>↔ Turma</Btn>
            <div style={{ flex: 1 }}><b className={clsAtencao(c)}>{c.nome}</b> {(c.alertas || []).map((a) => ALERTAS[a]?.icone).join(" ")}{c.categoria ? <span className="sub small"> · {c.categoria}</span> : null}
              <div className="sub small">{turmaMap[c.turmaId]?.nome || "sem turma"} · {c.nascimento ? idade(c.nascimento, ed.datas?.[0]) + " anos" : "?"} · {c.dias?.length ? (diaria(c) ? `diária: ${[...c.dias].sort().map((d) => fmtData(d, false)).join(", ")}` : `${c.dias.length} dia(s)`) : "dias ?"}</div>
              <div className="row wrap">{problemas(c).filter((p) => p !== "não revisada").map((p) => <Chip key={p} c="amarelo">{p === "sem autorizados" && c.responsavel?.nome ? "sem autorizados (sai com o responsável)" : p}</Chip>)}</div></div>
            {c.revisado ? <Chip c="verde">revisada</Chip> : null}
          </div>
        ))}
        {!lista.length && <Vazio>Nenhuma criança.</Vazio>}
      </div>
      {trocar && <TrocarTurma c={trocar} onClose={() => setTrocar(null)} />}
      {sel && <EditarCrianca c={sel} onClose={() => setSel(null)} />}
    </>
  );
}

function EditarCrianca({ c, onClose }) {
  const ctx = useApp();
  const { ed, edId } = ctx;
  const [f, setF] = useState(() => ({ nome: "", apelido: "", nascimento: "", turmaId: ed.turmas?.[0]?.id || "", dias: [], alertas: [], saudeResumo: "", alimentacao: "", agua: true, responsavel: { nome: "", tel: "", email: "" }, autorizados: [], proibidos: [], ativo: true, categoria: "", sabeNadar: "", autorizaPasseio: true, ...c }));
  const [priv, setPriv] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  React.useEffect(() => { if (!c.novo) getDoc(doc(db, "edicoes", edId, "criancasPrivado", c.id)).then((s) => setPriv(s.exists() ? s.data() : {})).catch(() => setPriv({})); else setPriv({}); }, []);
  const tog = (k, v) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]);
  async function salvar(revisar) {
    if (!f.nome.trim()) return ctx.toast("Nome obrigatório");
    const id = c.novo ? slug("manual-" + f.nome) + "-" + uid8().slice(0, 4) : c.id;
    const { novo, id: _i, ...dados } = f;
    const autorizados = dados.autorizados.filter((a) => a.nome.trim());
    if (dados.nascimento) dados.nascimentoOriginal = "";
    dados.responsavel = { ...dados.responsavel, tel: fmtTel(dados.responsavel?.tel) };
    const semNado = (dados.alertas || []).filter((a) => a !== "nado");
    dados.alertas = ["aprendizagem", "nao"].includes(dados.sabeNadar) ? [...semNado, "nado"] : semNado;
    if (c.novo) dados.origem = "manual";
    await setDoc(doc(db, "edicoes", edId, "criancas", id), { ...dados, autorizados, proibidos: dados.proibidos.filter((p) => p.nome.trim()), revisado: revisar ? true : !!f.revisado, atualizadoEm: serverTimestamp(), atualizadoPor: ctx.perfil.nome }, { merge: true });
    await setDoc(doc(db, "edicoes", edId, "criancasPrivado", id), { saudeDetalhe: priv?.saudeDetalhe || "", nota: priv?.nota || "", turmaId: f.turmaId }, { merge: true });
    auditar(c.novo ? "crianca_criada" : "crianca_editada", { criancaId: id });
    ctx.toast("Salvo"); onClose();
  }
  const setAut = (i, k, v) => set("autorizados", f.autorizados.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
  return (
    <Modal titulo={c.novo ? "Nova criança" : f.nome} onClose={onClose} largura={720}>
      <div className="grid2">
        <Campo label="Nome completo"><input value={f.nome} onChange={(e) => set("nome", e.target.value)} /></Campo>
        <Campo label="Como é chamada"><input value={f.apelido || ""} onChange={(e) => set("apelido", e.target.value)} /></Campo>
        <Campo label="Nascimento"><input type="date" value={f.nascimento || ""} onChange={(e) => set("nascimento", e.target.value)} /></Campo>
        <Campo label="Turma"><select value={f.turmaId} onChange={(e) => set("turmaId", e.target.value)}>{(ed.turmas || []).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></Campo>
      </div>
      <label>Dias esperados (nenhum marcado = todos)</label>
      <div className="row wrap">{(ed.datas || []).map((d) => <Chip key={d} c={f.dias.includes(d) ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("dias", d)}>{fmtData(d)}</Chip>)}</div>
      <label>Alertas</label>
      <div className="row wrap">{Object.entries(ALERTAS).map(([k, a]) => <Chip key={k} c={f.alertas.includes(k) ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("alertas", k)}>{a.icone} {a.nome}</Chip>)}</div>
      <Campo label="Resumo de saúde (aparece para o monitor da turma, inclusive offline)"><textarea value={f.saudeResumo || ""} onChange={(e) => set("saudeResumo", e.target.value)} /></Campo>
      <Campo label="Alimentação / lanche"><input value={f.alimentacao || ""} onChange={(e) => set("alimentacao", e.target.value)} /></Campo>
      <label className="row" style={{ color: "inherit" }}><input type="checkbox" checked={f.agua !== false} onChange={(e) => set("agua", e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Autorizada em atividades com água</label>
      <div className="grid2">
        <Campo label="Sabe nadar?"><select value={f.sabeNadar || ""} onChange={(e) => set("sabeNadar", e.target.value)}><option value="">— não informado —</option>{Object.entries(NADO).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        <Campo label="Categoria da inscrição"><select value={f.categoria || ""} onChange={(e) => set("categoria", e.target.value)}><option value="">—</option>{[...new Set([...CATEGORIAS, f.categoria].filter(Boolean))].map((k) => <option key={k}>{k}</option>)}</select></Campo>
      </div>
      {ed.passeio && <label className="row" style={{ color: "inherit" }}><input type="checkbox" checked={f.autorizaPasseio !== false} onChange={(e) => set("autorizaPasseio", e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Autorizada no passeio ({ed.passeio.destino || "atividade externa"})</label>}
      {f.nascimentoOriginal && !f.nascimento && <div className="alerta amarelo small">A data do formulário parece errada ({f.nascimentoOriginal}). Confirme com a família e preencha acima.</div>}
      <Campo label="Ficha de saúde detalhada (cada visualização fica registrada)"><textarea value={priv?.saudeDetalhe || ""} onChange={(e) => setPriv({ ...priv, saudeDetalhe: e.target.value })} /></Campo>
      <div className="sub small">Não guarde CPF, RG ou número de documento da criança no app.</div>
      <Campo label="Observação interna (só gestão)"><textarea value={priv?.nota || ""} onChange={(e) => setPriv({ ...priv, nota: e.target.value })} /></Campo>
      <h3 style={{ marginTop: 12 }}>Responsável principal</h3>
      <div className="grid3">
        <input placeholder="Nome" value={f.responsavel?.nome || ""} onChange={(e) => set("responsavel", { ...f.responsavel, nome: e.target.value })} />
        <input placeholder="Telefone" value={f.responsavel?.tel || ""} onChange={(e) => set("responsavel", { ...f.responsavel, tel: e.target.value })} />
        <input placeholder="E-mail" value={f.responsavel?.email || ""} onChange={(e) => set("responsavel", { ...f.responsavel, email: e.target.value })} />
      </div>
      <h3 style={{ marginTop: 12 }}>Autorizados a buscar</h3>
      {!f.autorizados.length && <div className="alerta azul small">Ninguém cadastrado: na saída, o app oferece o responsável pela inscrição{f.responsavel?.nome ? ` (${f.responsavel.nome})` : ""}.</div>}
      {f.textoAutorizadosOriginal && <div className="alerta azul small">Texto do formulário: “{f.textoAutorizadosOriginal}”</div>}
      {f.autorizados.map((a, i) => (
        <Card key={i} style={{ padding: 10, marginBottom: 6 }}>
          <div className="grid2">
            <input placeholder="Nome" value={a.nome} onChange={(e) => setAut(i, "nome", e.target.value)} />
            <input placeholder="Parentesco" value={a.parentesco || ""} onChange={(e) => setAut(i, "parentesco", e.target.value)} />
            <input placeholder="Telefone" value={a.tel || ""} onChange={(e) => setAut(i, "tel", e.target.value)} />
            <input placeholder="4 últimos dígitos do documento" maxLength={4} value={a.doc4 || ""} onChange={(e) => setAut(i, "doc4", e.target.value.replace(/\D/g, ""))} />
          </div>
          <div className="row wrap small">Só nas datas: {(ed.datas || []).map((d) => <Chip key={d} c={(a.datas || []).includes(d) ? "on" : ""} style={{ cursor: "pointer" }} onClick={() => setAut(i, "datas", (a.datas || []).includes(d) ? a.datas.filter((x) => x !== d) : [...(a.datas || []), d])}>{fmtData(d, false)}</Chip>)}
            <Btn v="ghost sm" onClick={() => set("autorizados", f.autorizados.filter((_, j) => j !== i))}>Remover</Btn></div>
        </Card>
      ))}
      <Btn v="sec sm" onClick={() => set("autorizados", [...f.autorizados, { nome: "", parentesco: "", tel: "" }])}>+ Autorizado</Btn>
      <h3 style={{ marginTop: 12 }}>NÃO autorizados (ordem judicial informada)</h3>
      {f.proibidos.map((p, i) => <div key={i} className="row"><input value={p.nome} onChange={(e) => set("proibidos", f.proibidos.map((x, j) => (j === i ? { nome: e.target.value } : x)))} /><Btn v="ghost sm" onClick={() => set("proibidos", f.proibidos.filter((_, j) => j !== i))}>✕</Btn></div>)}
      <Btn v="sec sm" onClick={() => set("proibidos", [...f.proibidos, { nome: "" }])}>+ Não autorizado</Btn>
      <label className="row" style={{ color: "inherit", marginTop: 12 }}><input type="checkbox" checked={f.ativo !== false} onChange={(e) => set("ativo", e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Inscrição ativa</label>
      <div className="grid2" style={{ marginTop: 12 }}><Btn v="sec" onClick={() => salvar(false)}>Salvar</Btn><Btn v="ok" onClick={() => salvar(true)}>Salvar e marcar revisada</Btn></div>
    </Modal>
  );
}

// ---------------- Importação da planilha do site ----------------
const CAMPOS = [
  ["pedido", "Número do pedido", ["numero do pedido", "pedido", "order"]],
  ["status", "Status do pedido", ["status"]],
  ["respNome", "Nome do responsável", ["nome do responsavel", "nome completo do responsavel", "responsavel", "nome (cobranca)", "nome cobranca", "first name"]],
  ["respEmail", "E-mail do responsável", ["e-mail do responsavel", "email do responsavel", "e-mail", "email"]],
  ["respTel", "Telefone do responsável", ["telefone do responsavel", "telefone", "celular", "whatsapp", "phone"]],
  ["nome", "Nome completo da criança", ["nome completo da crianca", "nome da crianca", "crianca", "participante", "aluno"]],
  ["nascimento", "Data de nascimento", ["data de nascimento", "nascimento"]],
  ["item", "Nome do item (faixa)", ["nome do item", "item", "produto"]],
  ["pacote", "Pacote ou diária", ["pacote ou diaria", "pacote", "plano"]],
  ["dias", "Dias das diárias", ["escolha os dias", "dias das diarias", "dias"]],
  ["alergias", "Alergias (sim/não)", ["alergias", "alergia"]],
  ["quaisAlergias", "Quais alergias", ["quais alergias"]],
  ["deficiencia", "Deficiência/transtorno", ["deficiencia", "transtorno"]],
  ["quaisDeficiencia", "Quais (deficiência)", ["qual(is) deficiencia", "qual deficiencia", "quais deficiencia", "qual transtorno", "quais transtorno"]],
  ["restricao", "Restrição alimentar", ["restricao alimentar", "restricoes alimentares", "restricao", "restricoes"]],
  ["quaisRestricao", "Quais restrições", ["quais restricoes", "qual restricao", "quais restricao"]],
  ["alimentacao", "Observações sobre alimentação", ["observacoes sobre alimentacao", "alimentacao", "lanche"]],
  ["medicacao", "Medicação", ["medicacao", "medicamento", "remedio"]],
  ["agua", "Autoriza atividades com água?", ["agua", "piscina"]],
  ["autorizados", "Pessoas autorizadas a buscar", ["autorizad", "buscar"]],
  ["sabeNadar", "A criança sabe nadar?", ["sabe nadar", "nadar"]],
  ["passeio", "Autoriza passeio / atividade externa?", ["atividade externa", "passeio"]],
  ["aluno", "É aluno da escola?", ["aluno loyola", "aluno da escola", "e aluno"]],
  ["categoria", "Categoria (aluno, bolsa…)", ["categoria"]],
  ["turma", "Turma sugerida", ["turma sugerida", "turma"]],
  ["pendencia", "Pendência (vira observação interna)", ["pendencia"]],
  ["nota", "Nota do cliente", ["nota do cliente", "nota", "observac"]],
];

function adivinhar(headers) {
  const m = {}; const usados = new Set();
  const hs = headers.map((h) => [h, norm(h)]);
  for (const [k, , chaves] of CAMPOS) {
    for (const ch of chaves) {
      const hit = hs.find(([h, n]) => !usados.has(h) && n.includes(ch) && !(k === "alergias" && n.includes("quais")) && !(k === "deficiencia" && n.startsWith("qua")) && !(k === "restricao" && n.startsWith("qua")) && !(k === "respEmail" && n.includes("crianca")) && !(k === "item" && /custo|valor|preco/.test(n)) && !(/^(nome|resp)/.test(k) && n.includes("cpf")));
      if (hit) { m[k] = hit[0]; usados.add(hit[0]); break; }
    }
  }
  return m;
}

function parseData(v) {
  if (v == null || v === "") return "";
  if (typeof v === "number") { const d = new Date(Math.round((v - 25569) * 86400000)); return d.toISOString().slice(0, 10); }
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += y > 30 ? 1900 : 2000; return `${y}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  return "";
}
const sim = (v) => /^s(im)?\b|^yes/i.test(String(v || "").trim());
const nao = (v) => /^n(ao|ão)?\b|^no\b/i.test(norm(v));
const vazioOuNao = (v) => !String(v || "").trim() || /^(nao|não|n\/a|na|nenhuma?|-)\.?$/i.test(norm(v));

function faixaNums(s) { return (String(s).match(/\d{1,2}/g) || []).map(Number).filter((n) => n >= 2 && n <= 15); }
function turmaPorFaixa(ed, item, nasc) {
  const ts = (ed.turmas || []).map((t) => { const n = faixaNums(t.faixa || t.nome); return { t, min: Math.min(...n), max: Math.max(...n) }; }).filter((x) => isFinite(x.min));
  const ref = ed.datas?.[0];
  const a = idade(nasc, ref);
  if (a != null) { const h = ts.find((x) => a >= x.min && a <= x.max); if (h) return h.t.id; }
  const n = faixaNums(item);
  if (n.length) { const lo = Math.min(...n); const h = ts.find((x) => lo >= x.min && lo <= x.max) || ts.find((x) => x.min >= lo); if (h) return h.t.id; }
  if (a != null && ts.length) return (a < ts[0].min ? ts[0] : ts[ts.length - 1]).t.id;
  return "";
}
// "Turma sugerida" da planilha: casa pelo nome da turma ou pelos números da faixa.
function turmaPorTexto(ed, txt) {
  const t = norm(txt); if (!t) return "";
  const n = faixaNums(txt);
  const h = (ed.turmas || []).find((x) => norm(x.nome) === t || norm(x.faixa) === t)
    || (n.length && (ed.turmas || []).find((x) => { const f = faixaNums(x.faixa || x.nome); return f.length && Math.min(...f) === Math.min(...n) && Math.max(...f) === Math.max(...n); }));
  return h ? h.id : "";
}
function nadoDe(v) {
  const t = norm(v); if (!t) return "";
  if (/nao sabe|^nao\b/.test(t)) return "nao";
  if (/aprend/.test(t)) return "aprendizagem";
  if (/supervis|auxilio|ajuda/.test(t)) return "supervisao";
  if (/autonom|^sim\b/.test(t)) return "autonomia";
  return "";
}
function diasEsperados(ed, pacote, dias) {
  const D = ed.datas || [];
  const p = norm(pacote), d = norm(dias), tudo = p + " " + d;
  const datasCitadas = D.filter((x) => { const [, mm, dd] = x.split("-"); return new RegExp(`\\b0?${+dd}\\s*(/\\s*0?${+mm}|de dez)`).test(tudo) || new RegExp(`\\b0?${+dd}\\b`).test(d); });
  if (/6 dias|completo|semana inteira|todos/.test(p)) return D;
  if (/3 dias|pacote de 3|tres dias/.test(p)) {
    const metade = Math.ceil(D.length / 2);
    if (datasCitadas.length) { const segunda = datasCitadas.some((x) => D.indexOf(x) >= metade); return segunda ? D.slice(metade) : D.slice(0, metade); }
    if (/2a|segunda semana|21/.test(tudo)) return D.slice(metade);
    if (/1a|primeira semana|16/.test(tudo)) return D.slice(0, metade);
    return [];
  }
  if (/pacote|semana/.test(p) && !/diaria/.test(p)) return D;
  if (datasCitadas.length) return datasCitadas;
  return [];
}
const PARENTESCOS = ["mãe", "mae", "pai", "avó", "avo", "avô", "tia", "tio", "irmã", "irma", "irmão", "irmao", "madrinha", "padrinho", "babá", "baba", "motorista", "madrasta", "padrasto", "prima", "primo", "vizinha", "vizinho", "bisavó"];
// Nunca guardar número de documento: vira só os 4 últimos dígitos ("documento final 1234").
export function mascararDocs(texto) {
  return String(texto || "").replace(/\b(cpf|rg|identidade|doc(?:umento)?)\s*[:nº°.\-]*\s*([\d.\-\/ ]{6,}\d)/gi, (m, _t, num) => `documento final ${num.replace(/\D/g, "").slice(-4)}`);
}
export function separarAutorizados(texto) {
  if (!texto) return [];
  texto = mascararDocs(texto);
  // "documento final 1234" fica na mesma pessoa da linha anterior
  const linhas = String(texto).split(/\n/).map((l) => l.trim());
  // linha só com telefone ou "documento final 1234" pertence à pessoa da linha anterior
  texto = linhas.filter(Boolean).reduce((acc, l) => ((/^documento final \d{4}$/i.test(l) || !/[a-zA-Zà-úÀ-Ú]/.test(l)) && acc.length ? [...acc.slice(0, -1), acc[acc.length - 1] + " " + l] : [...acc, l]), []).join("\n");
  const partes = String(texto).split(/\n|;|\/|\|| - (?=[A-ZÁÉÍÓÚÂÊÔÃÕ])|,(?=\s*[A-ZÁÉÍÓÚÂÊÔÃÕ][a-zà-ú]+\s)| e (?=[A-ZÁÉÍÓÚÂÊÔÃÕ])/).map((s) => s.trim()).filter((s) => s.length > 1);
  return partes.map((p) => {
    const telM = p.match(/(\+?55\s*)?\(?\d{2}\)?\s*9?\s?\d{4}[-.\s]?\d{4}/);
    const tel = telM ? telM[0].trim() : "";
    let resto = tel ? p.replace(telM[0], " ") : p;
    const dm = resto.match(/documento final (\d{4})/i);
    const doc4 = dm ? dm[1] : "";
    if (dm) resto = resto.replace(dm[0], " ");
    let parentesco = "";
    // sem lookbehind (iPhones antigos não aceitam): borda = início, espaço ou pontuação
    const pm = resto.match(new RegExp(`(?:^|[\\s(\\-,.:;/])(${PARENTESCOS.join("|")})(?=$|[\\s)\\-,.:;/])`, "i"));
    if (pm) { parentesco = pm[1]; resto = resto.replace(pm[0], " "); }
    const nome = resto.replace(/\b(tel|telefone|cel|celular|whats(app)?)\b:?/gi, " ").replace(/[()\-:,.]+/g, " ").replace(/\s+/g, " ").trim();
    return { nome, parentesco: parentesco ? parentesco[0].toUpperCase() + parentesco.slice(1).toLowerCase() : "", tel: fmtTel(tel), ...(doc4 ? { doc4 } : {}) };
  }).filter((a) => a.nome.length > 1 && /[a-zA-Zà-ú]/.test(a.nome));
}

export function Importar() {
  const ctx = useApp();
  const { ed, edId, voltar, criancas } = ctx;
  const [linhas, setLinhas] = useState(null); const [headers, setHeaders] = useState([]); const [map, setMap] = useState({});
  const [abas, setAbas] = useState([]); const [wb, setWb] = useState(null); const [aba, setAba] = useState("");
  const [busy, setBusy] = useState(false); const [erro, setErro] = useState(""); const [feito, setFeito] = useState(null);

  async function abrir(file) {
    setErro(""); setFeito(null);
    try {
      const XLSX = await loadXLSX();
      const buf = await file.arrayBuffer();
      const w = XLSX.read(buf, { type: "array", cellDates: false });
      setWb(w); setAbas(w.SheetNames);
      const pref = w.SheetNames.find((n) => norm(n).includes("pedido")) || w.SheetNames[0];
      lerAba(w, pref, XLSX);
    } catch (e) { setErro(e.message); }
  }
  function lerAba(w, nome, XLSX = window.XLSX) {
    setAba(nome);
    const rows = XLSX.utils.sheet_to_json(w.Sheets[nome], { header: 1, defval: "", raw: true });
    let hi = rows.findIndex((r) => r.filter((x) => String(x).trim()).length >= 3);
    if (hi < 0) hi = 0;
    const hs = rows[hi].map((h, i) => String(h).trim() || `Coluna ${i + 1}`);
    const data = rows.slice(hi + 1).filter((r) => r.some((x) => String(x).trim())).map((r) => Object.fromEntries(hs.map((h, i) => [h, r[i]])));
    setHeaders(hs); setLinhas(data); setMap(adivinhar(hs));
    try { localStorage.setItem("tc_import_map_" + edId, JSON.stringify(adivinhar(hs))); } catch (e) {}
  }

  const previa = useMemo(() => {
    if (!linhas) return null;
    const g = (r, k) => (map[k] ? r[map[k]] : "");
    const out = [];
    for (const r of linhas) {
      const nome = String(g(r, "nome") || "").trim().replace(/\s+/g, " ");
      if (!nome) continue;
      const status = norm(g(r, "status"));
      const ativo = !map.status || !status || status.includes("conclu") || status.includes("complet") || status.includes("pago") || status.includes("process");
      let nasc = parseData(g(r, "nascimento")); let nascimentoOriginal = "";
      const idadeRef = idade(nasc, ed.datas?.[0]);
      if (nasc && (idadeRef == null || idadeRef < 2 || idadeRef > 14)) { nascimentoOriginal = nasc.split("-").reverse().join("/"); nasc = ""; }
      const alergiaTxt = vazioOuNao(g(r, "quaisAlergias")) ? "" : String(g(r, "quaisAlergias")).trim();
      const defTxt = vazioOuNao(g(r, "quaisDeficiencia")) ? (sim(g(r, "deficiencia")) ? "Sim (sem detalhe)" : "") : String(g(r, "quaisDeficiencia")).trim();
      const restTxt = vazioOuNao(g(r, "quaisRestricao")) ? (sim(g(r, "restricao")) ? "Sim (sem detalhe)" : "") : String(g(r, "quaisRestricao")).trim();
      const medTxt = vazioOuNao(g(r, "medicacao")) ? "" : String(g(r, "medicacao")).trim();
      const alim = vazioOuNao(g(r, "alimentacao")) ? "" : String(g(r, "alimentacao")).trim();
      const alertas = [];
      if (alergiaTxt || sim(g(r, "alergias"))) alertas.push("alergia");
      if (defTxt) alertas.push("deficiencia");
      if (restTxt || alim) alertas.push("alimentacao");
      if (medTxt) alertas.push("medicacao");
      const agua = map.agua ? !nao(g(r, "agua")) : true;
      if (!agua) alertas.push("agua");
      const sabeNadar = nadoDe(g(r, "sabeNadar"));
      if (sabeNadar === "aprendizagem" || sabeNadar === "nao") alertas.push("nado");
      const autorizaPasseio = map.passeio && String(g(r, "passeio") || "").trim() ? !nao(g(r, "passeio")) : true;
      const alunoTxt = String(g(r, "aluno") || "").trim();
      const categoria = String(g(r, "categoria") || "").trim() || (sim(alunoTxt) ? "Aluno" : nao(alunoTxt) ? "Não aluno" : alunoTxt);
      const pendencia = String(g(r, "pendencia") || "").trim();
      const saudeResumo = [alergiaTxt && `Alergia: ${alergiaTxt}`, defTxt && `Deficiência/transtorno: ${defTxt}`, restTxt && `Restrição alimentar: ${restTxt}`, medTxt && `Medicação: ${medTxt}`].filter(Boolean).join("\n");
      const autTexto = mascararDocs(String(g(r, "autorizados") || "").trim());
      const pedido = String(g(r, "pedido") || "").trim();
      out.push({
        id: slug(`${pedido || "sem-pedido"}-${nome}`), pedido, nome, nascimento: nasc, nascimentoOriginal, ativo, statusOriginal: String(g(r, "status") || ""),
        turmaId: turmaPorTexto(ed, g(r, "turma")) || (nascimentoOriginal ? "" : turmaPorFaixa(ed, g(r, "item"), nasc)), itemOriginal: String(g(r, "item") || ""),
        sabeNadar, autorizaPasseio, categoria,
        dias: diasEsperados(ed, g(r, "pacote"), g(r, "dias")), pacoteOriginal: [g(r, "pacote"), g(r, "dias")].filter(Boolean).join(" · "),
        alertas, saudeResumo, alimentacao: alim, agua,
        responsavel: { nome: String(g(r, "respNome") || "").trim(), tel: fmtTel(g(r, "respTel")), email: String(g(r, "respEmail") || "").trim().toLowerCase() },
        autorizados: separarAutorizados(autTexto), textoAutorizadosOriginal: autTexto,
        _detalhe: [saudeResumo, alim && `Alimentação: ${alim}`].filter(Boolean).join("\n"), _nota: [vazioOuNao(g(r, "nota")) ? "" : mascararDocs(g(r, "nota")), pendencia && `Pendência: ${pendencia}`].filter(Boolean).join("\n"),
      });
    }
    // irmãos: mesmo pedido
    const porPedido = {}; out.forEach((c) => { if (c.pedido) (porPedido[c.pedido] ||= []).push(c.nome); });
    out.forEach((c) => { c.irmaos = (porPedido[c.pedido] || []).filter((n) => n !== c.nome); });
    return out;
  }, [linhas, map]);

  async function gravar() {
    setBusy(true); setErro("");
    try {
      const existentes = Object.fromEntries((criancas || []).map((c) => [c.id, c]));
      let novos = 0, atualizados = 0, inativados = 0;
      const ops = [];
      for (const c of previa) {
        const ex = existentes[c.id];
        if (!c.ativo && !ex) continue;
        const { _detalhe, _nota, id, ...dados } = c;
        if (!c.ativo) { ops.push([doc(db, "edicoes", edId, "criancas", id), { ativo: false, statusOriginal: c.statusOriginal }]); inativados++; continue; }
        const base = { ...dados, origem: "importacao", importadoEm: serverTimestamp() };
        if (ex?.revisado) { delete base.autorizados; delete base.turmaId; delete base.dias; delete base.alertas; delete base.saudeResumo; delete base.sabeNadar; delete base.autorizaPasseio; delete base.categoria; delete base.nascimento; delete base.nascimentoOriginal; }
        if (!ex) base.revisado = false;
        ops.push([doc(db, "edicoes", edId, "criancas", id), base]);
        ops.push([doc(db, "edicoes", edId, "criancasPrivado", id), { saudeDetalhe: _detalhe, nota: _nota, turmaId: ex?.revisado ? ex.turmaId : c.turmaId }]);
        ex ? atualizados++ : novos++;
      }
      for (let i = 0; i < ops.length; i += 400) {
        const b = writeBatch(db);
        ops.slice(i, i + 400).forEach(([ref, d]) => b.set(ref, d, { merge: true }));
        await b.commit();
      }
      auditar("importacao_inscricoes", { arquivo: aba }, { novos, atualizados, inativados });
      setFeito({ novos, atualizados, inativados });
    } catch (e) { setErro(e.message); }
    setBusy(false);
  }

  const turmaMap = ctx.turmaMap;
  return (
    <>
      <Voltar onClick={voltar} titulo="Importar inscrições" />
      <Card>
        <div className="sub">Envie o relatório exportado do site de inscrição (Excel ou CSV). Pode reimportar quantas vezes quiser: crianças já importadas só são atualizadas, sem duplicar. Crianças marcadas como revisadas mantêm turma, dias e autorizados que a gestão ajustou.</div>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => e.target.files[0] && abrir(e.target.files[0])} />
        {abas.length > 1 && <Campo label="Aba da planilha"><select value={aba} onChange={(e) => lerAba(wb, e.target.value)}>{abas.map((a) => <option key={a}>{a}</option>)}</select></Campo>}
        {erro && <div className="alerta vermelho">{erro}</div>}
      </Card>
      {linhas && <Card>
        <h3>Colunas</h3>
        <div className="sub small">Conferi automaticamente qual coluna é cada informação. Ajuste se algo estiver errado.</div>
        <div className="grid2">
          {CAMPOS.map(([k, nome]) => (
            <Campo key={k} label={nome}><select value={map[k] || ""} onChange={(e) => setMap({ ...map, [k]: e.target.value })}><option value="">— não tem —</option>{headers.map((h) => <option key={h} value={h}>{h}</option>)}</select></Campo>
          ))}
        </div>
      </Card>}
      {previa && <Card>
        <h3>Prévia: {previa.filter((c) => c.ativo).length} crianças ativas ({previa.filter((c) => !c.ativo).length} canceladas/outras)</h3>
        <div className="row wrap small">{(ed.turmas || []).map((t) => <Chip key={t.id}>{t.nome}: {previa.filter((c) => c.ativo && c.turmaId === t.id).length}</Chip>)}<Chip c="amarelo">sem turma: {previa.filter((c) => c.ativo && !c.turmaId).length}</Chip></div>
        <div className="row wrap small">
          <Chip c="amarelo">sem autorizados: {previa.filter((c) => c.ativo && !c.autorizados.length).length}</Chip>
          <Chip c="amarelo">dias não identificados: {previa.filter((c) => c.ativo && !c.dias.length).length}</Chip>
          <Chip c="amarelo">sem nascimento ou data inválida: {previa.filter((c) => c.ativo && !c.nascimento).length}</Chip>
          <Chip c="vermelho">não sabem nadar: {previa.filter((c) => c.ativo && c.sabeNadar === "nao").length}</Chip>
          <Chip>aprendendo a nadar: {previa.filter((c) => c.ativo && c.sabeNadar === "aprendizagem").length}</Chip>
          {ed.passeio && <Chip c="amarelo">sem autorização de passeio: {previa.filter((c) => c.ativo && !c.autorizaPasseio).length}</Chip>}
        </div>
        <div className="scrollx"><table className="t">
          <thead><tr><th>Criança</th><th>Turma</th><th>Dias</th><th>Alertas</th><th>Autorizados</th></tr></thead>
          <tbody>{previa.slice(0, 300).map((c) => (
            <tr key={c.id} style={{ opacity: c.ativo ? 1 : 0.4 }}>
              <td><b className={clsAtencao(c)}>{c.nome}</b><br /><span className="sub small">{c.nascimento ? fmtData(c.nascimento, false) + "/" + c.nascimento.slice(0, 4) : c.nascimentoOriginal ? <span style={{ color: "#B42318" }}>data inválida {c.nascimentoOriginal}</span> : "?"} · ped. {c.pedido}{c.irmaos.length ? ` · irmão(s): ${c.irmaos.join(", ")}` : ""}{!c.ativo ? ` · ${c.statusOriginal}` : ""}</span></td>
              <td>{turmaMap[c.turmaId]?.nome || <span style={{ color: "#B42318" }}>?</span>}<br /><span className="sub small">{c.itemOriginal}</span></td>
              <td>{c.dias.length ? c.dias.map((d) => d.slice(8)).join(", ") : <span style={{ color: "#B42318" }}>?</span>}<br /><span className="sub small">{c.pacoteOriginal}</span></td>
              <td>{c.alertas.map((a) => ALERTAS[a]?.icone).join(" ")}</td>
              <td>{c.autorizados.map((a, i) => <div key={i}>{a.nome}{a.parentesco ? ` (${a.parentesco})` : ""} {a.tel}</div>)}{!c.autorizados.length && <span style={{ color: "#B42318" }}>nenhum</span>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {feito ? <div className="alerta verde">Importação concluída: {feito.novos} novas, {feito.atualizados} atualizadas, {feito.inativados} inativadas. Revise as crianças com pendência em Mais › Crianças.</div> :
          <Btn v="ok" disabled={busy} onClick={gravar}>{busy ? "Gravando…" : `Importar ${previa.filter((c) => c.ativo).length} crianças`}</Btn>}
      </Card>}
    </>
  );
}

// Troca rápida de turma: mostra a turma atual e as outras; um toque muda.
export function TrocarTurma({ c, onClose }) {
  const ctx = useApp();
  const { ed, edId } = ctx;
  const [salvando, setSalvando] = useState(false);
  async function mudar(t) {
    if (t.id === c.turmaId) return onClose();
    setSalvando(true);
    try {
      const quem = ctx.perfil?.nome || "";
      // não espera o servidor (funciona com sinal fraco); a ficha de saúde acompanha a turma
      setDoc(doc(db, "edicoes", edId, "criancas", c.id), { turmaId: t.id, revisado: true, atualizadoEm: serverTimestamp(), atualizadoPor: quem }, { merge: true }).catch((e) => ctx.toast("Não salvou: " + e.message));
      setDoc(doc(db, "edicoes", edId, "criancasPrivado", c.id), { turmaId: t.id }, { merge: true }).catch(() => {});
      auditar("turma_trocada", { criancaId: c.id }, { de: c.turmaId || "", para: t.id });
      ctx.toast(`${c.apelido || c.nome.split(" ")[0]} agora está em ${t.nome}`);
      onClose();
    } finally { setSalvando(false); }
  }
  return (
    <Modal titulo={<>Trocar turma<div className="sub small" style={{ fontWeight: 400 }}>{c.nome}{c.nascimento ? ` · ${idade(c.nascimento, ed.datas?.[0])} anos` : ""}</div></>} onClose={onClose}>
      <div className="lista">
        {(ed.turmas || []).map((t) => {
          const atual = t.id === c.turmaId;
          return (
            <button key={t.id} disabled={salvando} className="item click" onClick={() => mudar(t)}
              style={{ borderLeft: `8px solid ${t.cor || "#ccc"}`, background: atual ? "#EAF3F8" : "#fff", minHeight: 64, width: "100%", textAlign: "left", font: "inherit", cursor: "pointer" }}>
              <div style={{ flex: 1 }}><b>{t.nome}</b><div className="sub small">{t.faixa}</div></div>
              {atual ? <Chip c="on">turma atual</Chip> : <span style={{ fontSize: 22 }}>→</span>}
            </button>
          );
        })}
      </div>
      <div className="sub small" style={{ marginTop: 8 }}>A criança passa na hora para a chamada e a saída da turma nova.</div>
    </Modal>
  );
}
