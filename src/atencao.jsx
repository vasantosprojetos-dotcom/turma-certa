import React, { useState } from "react";
import { useApp, Btn, Card, Chip, Voltar, Vazio } from "./ui.jsx";
import { ALERTAS, idade, exportarExcel } from "./util.js";

// Relatório rápido: crianças com deficiência/neurodivergência e com alergia (e, à parte, restrição alimentar e natação).
const GRUPOS = [
  ["deficiencia", "Deficiência / neurodivergência", "vermelho"],
  ["alergia", "Alergias", "vermelho"],
  ["alimentacao", "Restrição alimentar", "amarelo"],
  ["nado", "Não sabem nadar ou estão aprendendo", "azul"],
];

function detalhe(c, k) {
  const linhas = String(c.saudeResumo || "").split("\n");
  if (k === "deficiencia") return linhas.find((l) => /defici|transtorno/i.test(l))?.replace(/^.*?:\s*/, "") || "";
  if (k === "alergia") return linhas.find((l) => /alergia/i.test(l))?.replace(/^.*?:\s*/, "") || "";
  if (k === "alimentacao") return [linhas.find((l) => /restri/i.test(l))?.replace(/^.*?:\s*/, ""), c.alimentacao].filter(Boolean).join(" · ");
  if (k === "nado") return { aprendizagem: "Em fase de aprendizagem", nao: "Não sabe nadar" }[c.sabeNadar] || "";
  return "";
}

export function Atencao() {
  const ctx = useApp();
  const { criancas, ed, turmaMap, voltar, gestao, minhasTurmas } = ctx;
  const [turma, setTurma] = useState("");
  const base = (criancas || []).filter((c) => c.ativo !== false && minhasTurmas.includes(c.turmaId) && (!turma || c.turmaId === turma));
  const ordem = Object.fromEntries((ed.turmas || []).map((t, i) => [t.id, i]));
  const por = (k) => base.filter((c) => (c.alertas || []).includes(k)).sort((a, b) => (ordem[a.turmaId] ?? 9) - (ordem[b.turmaId] ?? 9) || a.nome.localeCompare(b.nome));
  function excel() {
    const abas = {};
    for (const [k, nome] of GRUPOS) abas[nome.split(" ")[0]] = por(k).map((c) => ({ Turma: turmaMap[c.turmaId]?.nome || "", Criança: c.nome, Idade: idade(c.nascimento, ed.datas?.[0]) ?? "", Detalhe: detalhe(c, k), "Resumo de saúde": c.saudeResumo || "", Responsável: c.responsavel?.nome || "", Telefone: c.responsavel?.tel || "" }));
    exportarExcel(`atencao-${ed.id}.xlsx`, abas);
  }
  return (
    <>
      <Voltar onClick={voltar} titulo="Atenção: deficiências e alergias" direita={<Btn v="sec sm noprint" onClick={() => window.print()}>Imprimir</Btn>} />
      <div className="sub noprint">Crianças com nome em vermelho no app têm deficiência/neurodivergência ou alergia. Converse com a coordenação antes de atividades que mexam com isso (lanche, água, barulho, mudanças de rotina).</div>
      {(gestao || minhasTurmas.length > 1) && (
        <div className="row wrap noprint">
          <Chip c={!turma ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => setTurma("")}>Todas</Chip>
          {(ed.turmas || []).filter((t) => minhasTurmas.includes(t.id)).map((t) => <Chip key={t.id} c={turma === t.id ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => setTurma(t.id)}>{t.nome}</Chip>)}
        </div>
      )}
      <div className="row wrap">{GRUPOS.map(([k, nome, cor]) => <Chip key={k} c={cor}>{ALERTAS[k]?.icone} {nome}: {por(k).length}</Chip>)}</div>
      {GRUPOS.map(([k, nome]) => {
        const l = por(k);
        return (
          <Card key={k}>
            <h3 className={k === "deficiencia" || k === "alergia" ? "atencao" : ""}>{ALERTAS[k]?.icone} {nome} ({l.length})</h3>
            {!l.length && <div className="sub">Nenhuma criança.</div>}
            {l.length > 0 && <div className="scrollx"><table className="t">
              <thead><tr><th>Criança</th><th>Turma</th><th>Detalhe</th></tr></thead>
              <tbody>{l.map((c) => (
                <tr key={c.id}>
                  <td><b className={k === "deficiencia" || k === "alergia" ? "atencao" : ""}>{c.nome}</b>{c.apelido ? ` (${c.apelido})` : ""}<br /><span className="sub small">{idade(c.nascimento, ed.datas?.[0]) ?? "?"} anos</span></td>
                  <td><span style={{ borderLeft: `5px solid ${turmaMap[c.turmaId]?.cor || "#ccc"}`, paddingLeft: 6 }}>{turmaMap[c.turmaId]?.nome || "sem turma"}</span></td>
                  <td>{detalhe(c, k) || <span className="sub">sem detalhe no formulário</span>}</td>
                </tr>
              ))}</tbody>
            </table></div>}
          </Card>
        );
      })}
      {!base.length && <Vazio>Nenhuma criança carregada.</Vazio>}
      {gestao && <Btn v="sec" className="full noprint" onClick={excel}>Baixar em Excel</Btn>}
    </>
  );
}
