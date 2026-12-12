import React, { useState, useMemo } from "react";
import { db, doc, setDoc, collection, query, where, serverTimestamp } from "./firebase.js";
import { useApp, Btn, Card, Chip, Modal, Voltar, Vazio, Campo, confirmar } from "./ui.jsx";
import { useCol, fmtHora, auditar } from "./util.js";
import { MANUAL_INICIAL } from "./seed-manual.js";

function useVersoes() {
  const [v] = useCol(collection(db, "manual"), []);
  return (v || []).sort((a, b) => b.versao - a.versao);
}
// Retorna a versão que o usuário precisa aceitar, ou null.
export function useManualPendente(uid) {
  const versoes = useVersoes();
  const [aceites] = useCol(query(collection(db, "manualAceites"), where("uid", "==", uid)), [uid]);
  if (!aceites || !versoes.length) return null;
  const exigida = versoes.find((v) => v.exigeAceite);
  if (!exigida) return null;
  const maior = Math.max(0, ...aceites.map((a) => a.versao));
  return maior >= exigida.versao ? null : versoes[0];
}

function Conteudo({ texto }) {
  const blocos = String(texto || "").split(/\n(?=## )/);
  return blocos.map((b, i) => {
    const [t, ...r] = b.split("\n");
    if (t.startsWith("## ")) return <details key={i} open={i < 1}><summary className="zt" style={{ fontWeight: 700, fontSize: 17, cursor: "pointer", padding: "8px 0" }}>{t.slice(3)}</summary><div className="pre small">{r.join("\n").trim()}</div></details>;
    return <div key={i} className="pre small">{b}</div>;
  });
}

export function ManualLeitura({ versao, bloqueante }) {
  const ctx = useApp();
  const versoes = useVersoes();
  const v = versao || versoes[0];
  const [ok, setOk] = useState(false);
  const [aceites] = useCol(query(collection(db, "manualAceites"), where("uid", "==", ctx.user.uid)), [ctx.user.uid]);
  const jaAceitou = (aceites || []).some((a) => a.versao === v?.versao);
  async function aceitar() {
    await setDoc(doc(db, "manualAceites", `${ctx.user.uid}_${v.versao}`), { uid: ctx.user.uid, nome: ctx.perfil.nome, versao: v.versao, em: serverTimestamp(), aparelho: navigator.userAgent.slice(0, 120) });
    auditar("manual_aceito", { versao: v.versao }); ctx.toast("Obrigado!");
  }
  if (!v) return <>{!bloqueante && <Voltar onClick={ctx.voltar} titulo="Manual" />}<Vazio>Manual ainda não publicado.</Vazio></>;
  return (
    <>
      {bloqueante ? <h1>Manual do monitor · v{v.versao}</h1> : <Voltar onClick={ctx.voltar} titulo={`Manual · v${v.versao}`} />}
      {bloqueante && <div className="alerta azul">Leia o manual e confirme para entrar no app.{v.resumo ? ` O que mudou: ${v.resumo}` : ""}</div>}
      <Card><Conteudo texto={v.conteudo} /></Card>
      {(bloqueante || !jaAceitou) && <Card>
        <label className="row" style={{ color: "inherit", fontSize: 15 }}><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Li e estou ciente</label>
        <Btn v="ok" disabled={!ok} onClick={aceitar}>Confirmar</Btn>
      </Card>}
      {jaAceitou && !bloqueante && <div className="sub small">✔ Você aceitou esta versão.</div>}
    </>
  );
}

export function ManualGestao() {
  const ctx = useApp();
  const versoes = useVersoes();
  const [aceites] = useCol(collection(db, "manualAceites"), []);
  const [users] = useCol(collection(db, "usuarios"), []);
  const atual = versoes[0];
  const [txt, setTxt] = useState(null); const [resumo, setResumo] = useState(""); const [exige, setExige] = useState(true);
  const editando = txt !== null;
  async function publicar() {
    const versao = (atual?.versao || 0) + 1;
    await setDoc(doc(db, "manual", `v${versao}`), { versao, conteudo: txt, resumo, exigeAceite: exige, publicadoEm: serverTimestamp(), publicadoPor: ctx.perfil.nome });
    auditar("manual_publicado", { versao }); ctx.toast(`Versão ${versao} publicada`); setTxt(null); setResumo("");
  }
  const monitores = (users || []).filter((u) => u.papel === "monitor" && u.ativo !== false);
  const exigida = versoes.find((v) => v.exigeAceite)?.versao || 0;
  const aceitou = (uid) => (aceites || []).filter((a) => a.uid === uid).reduce((m, a) => Math.max(m, a.versao), 0);
  return (
    <>
      <Voltar onClick={ctx.voltar} titulo="Manual e aceites" />
      {!editando && <div className="row wrap"><Btn onClick={() => setTxt(atual?.conteudo || MANUAL_INICIAL)}>{atual ? "Editar e publicar nova versão" : "Escrever o manual (modelo pronto)"}</Btn></div>}
      {editando && <Card>
        <div className="sub small">Cada seção começa com “## Título”. Ao publicar, gera uma nova versão; as anteriores ficam guardadas.</div>
        <textarea value={txt} onChange={(e) => setTxt(e.target.value)} style={{ minHeight: 360, fontFamily: "monospace", fontSize: 13 }} />
        <Campo label="Resumo do que mudou"><input value={resumo} onChange={(e) => setResumo(e.target.value)} /></Campo>
        <label className="row" style={{ color: "inherit" }}><input type="checkbox" checked={exige} onChange={(e) => setExige(e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Mudança relevante: exige novo aceite antes de entrar no app</label>
        <div className="grid2"><Btn v="sec" onClick={() => setTxt(null)}>Cancelar</Btn><Btn v="ok" onClick={publicar}>Publicar versão {(atual?.versao || 0) + 1}</Btn></div>
      </Card>}
      {atual && !editando && <>
        <Card><h3>Aceites da versão exigida (v{exigida})</h3>
          {monitores.map((u) => { const v = aceitou(u.id); return <div key={u.id} className="row between small"><span>{u.nome}</span>{v >= exigida ? <Chip c="verde">aceitou v{v}</Chip> : <Chip c="vermelho">pendente</Chip>}</div>; })}
          {!monitores.length && <div className="sub small">Nenhum monitor com conta ainda.</div>}
        </Card>
        <Card><div className="row wrap"><b>Versão atual: v{atual.versao}</b><span className="sub small">{atual.resumo}</span></div><Conteudo texto={atual.conteudo} /></Card>
        <div className="sub small">Versões anteriores: {versoes.slice(1).map((v) => `v${v.versao}`).join(", ") || "—"}</div>
      </>}
    </>
  );
}
