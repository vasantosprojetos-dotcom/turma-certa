import XLSX from "xlsx";
import fs from "fs";
import { lerProgramacao, lerMateriais, casarMateriais } from "../src/planilhas.js";
const turmas = [
  { id: "t35", nome: "3–5 anos · Vaga-lumes", faixa: "3 a 5 anos" },
  { id: "t67", nome: "6–7 anos · Cometas", faixa: "6 e 7 anos" },
  { id: "t89", nome: "8–9 anos · Exploradores", faixa: "8 e 9 anos" },
  { id: "t1012", nome: "10–12 anos · Navegadores", faixa: "10 a 12 anos" },
];
const p = lerProgramacao(XLSX, XLSX.read(fs.readFileSync(process.argv[2])), turmas, 2026);
const m = lerMateriais(XLSX, XLSX.read(fs.readFileSync(process.argv[3])), turmas, 2026);
console.log("blocos", p.blocos.length, p.avisos);
for (const t of turmas) console.log(t.id, p.blocos.filter(b=>b.turmaId===t.id && b.data==="2026-12-18").map(b=>`${b.inicio}-${b.fim} ${b.titulo}`).join(" | "));
console.log("materiais", m.materiais.length, m.avisos);
const c = casarMateriais(p.blocos, m.materiais);
const sem = c.filter(x=>!x.blocoKey);
console.log("sem bloco:", [...new Set(sem.map(x=>x.turmaId+" "+x.data+" "+x.brincadeira))]);
const outroDia = c.filter(x=>x.blocoKey && x.blocoData!==x.data);
console.log("casou em outro dia:", [...new Set(outroDia.map(x=>x.turmaId+" "+x.data+" "+x.brincadeira+" -> "+x.blocoData+" "+x.blocoTitulo))]);
fs.writeFileSync("/tmp/seed.json", JSON.stringify({ blocos: p.blocos, materiais: c }, null, 1));
