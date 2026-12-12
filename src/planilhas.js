// Leitura das planilhas de programação e de materiais (formato da colônia).
import { norm } from "./util.js";

function nums(s) { return (String(s).match(/\d{1,2}/g) || []).map(Number).filter((n) => n >= 2 && n <= 15); }
export function turmaDaAba(turmas, nomeAba) {
  const n = nums(nomeAba); if (!n.length) return null;
  const lo = Math.min(...n), hi = Math.max(...n);
  const t = turmas.find((t) => { const m = nums(t.faixa || t.nome); return m.length && Math.min(...m) === lo && Math.max(...m) === hi; })
    || turmas.find((t) => { const m = nums(t.faixa || t.nome); return m.length && lo >= Math.min(...m) && lo <= Math.max(...m); });
  return t ? t.id : null;
}
function hora(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number" && v < 1) { const m = Math.round(v * 1440); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }
  const m = String(v).match(/(\d{1,2})\s*[h:]\s*(\d{2})?/i);
  return m ? `${m[1].padStart(2, "0")}:${(m[2] || "00").padStart(2, "0")}` : null;
}
function dataDe(txt, ano) { const m = String(txt).match(/(\d{1,2})\/(\d{1,2})/); return m ? `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null; }

// Retorna { blocos: [{turmaId,data,inicio,fim,titulo,tema}], avisos: [] }
export function lerProgramacao(XLSX, wb, turmas, ano) {
  const blocos = []; const avisos = [];
  for (const nome of wb.SheetNames) {
    if (/geral/i.test(nome)) continue;
    const turmaId = turmaDaAba(turmas, nome);
    if (!turmaId) { avisos.push(`Aba “${nome}” ignorada (não achei a turma).`); continue; }
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: "", raw: true });
    const hi = rows.findIndex((r) => r.some((c) => norm(c) === "hora"));
    if (hi < 0) { avisos.push(`Aba “${nome}”: sem linha HORA.`); continue; }
    const head = rows[hi];
    const pares = [];
    head.forEach((c, i) => { if (norm(c) === "hora") { const d = dataDe(head[i + 1], ano); if (d) pares.push([i, i + 1, d]); } });
    for (const [ch, ca, data] of pares) {
      const lin = []; let tema = "";
      for (let r = hi + 1; r < rows.length; r++) {
        const row = rows[r];
        if (row.some((c) => /legenda/i.test(String(c)))) break;
        const a = String(row[ca] ?? "").trim(); const h = hora(row[ch]);
        if (!h && a.includes("★")) { tema = a.replace(/★/g, "").trim(); continue; }
        if (h) lin.push({ h, a });
      }
      lin.sort((x, y) => x.h.localeCompare(y.h));
      for (let i = 0; i < lin.length; i++) {
        const { h, a } = lin[i];
        if (!a || /^sa[ií]da$/i.test(a)) continue;
        const fim = lin.slice(i + 1).find((x) => x.h > h)?.h || "18:00";
        blocos.push({ turmaId, data, inicio: h, fim, titulo: a, tema });
      }
    }
  }
  return { blocos, avisos };
}

// Retorna [{turmaId, data, brincadeira, item, qtd}]
export function lerMateriais(XLSX, wb, turmas, ano) {
  const out = []; const avisos = [];
  for (const nome of wb.SheetNames) {
    if (/compras|estoque/i.test(nome)) continue;
    const turmaId = turmaDaAba(turmas, nome);
    if (!turmaId) { avisos.push(`Aba “${nome}” ignorada.`); continue; }
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: "", raw: true });
    let data = null, brinc = "";
    for (const row of rows) {
      const a = String(row[0] ?? "").trim(), b = String(row[1] ?? "").trim(), c = row[2];
      const d = /feira|s[aá]bado|domingo/i.test(a) && !b ? dataDe(a, ano) : null;
      if (d) { data = d; brinc = ""; continue; }
      if (!data || norm(a) === "brincadeira") continue;
      if (a) brinc = a;
      if (!b) continue;
      out.push({ turmaId, data, brincadeira: brinc, item: b, qtd: typeof c === "number" ? String(Math.round(c * 100) / 100) : String(c ?? "").trim() });
    }
  }
  return { materiais: out, avisos };
}

// Liga cada material ao bloco mais parecido do mesmo dia/turma.
export function casarMateriais(blocos, materiais) {
  const tok = (s) => new Set(norm(s).replace(/[^a-z0-9 ]/g, " ").split(" ").filter((w) => w.length > 2 && !["da", "das", "dos", "the", "estelar", "estrela"].includes(w)));
  const sim = (a, b) => { const A = tok(a), B = tok(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach((w) => B.has(w) && n++); return n / Math.min(A.size, B.size); };
  return materiais.map((m) => {
    const cands = blocos.filter((b) => b.turmaId === m.turmaId && b.data === m.data);
    let best = null, bs = 0;
    for (const b of cands) { const s = sim(m.brincadeira, b.titulo); if (s > bs) { bs = s; best = b; } }
    return { ...m, blocoKey: best && bs >= 0.3 ? `${best.turmaId}|${best.data}|${best.inicio}` : null, blocoTitulo: best && bs >= 0.3 ? best.titulo : null, blocoData: best && bs >= 0.3 ? best.data : null };
  });
}
