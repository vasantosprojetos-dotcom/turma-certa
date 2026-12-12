import * as esbuild from "esbuild";
import fs from "fs";
const r = await esbuild.build({
  entryPoints: ["src/main.jsx"], bundle: true, minify: true, write: false, format: "iife", target: ["es2019", "safari13"],
  jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, logLevel: "warning", legalComments: "none",
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#1E7299"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Turma Certa"><title>Turma Certa</title>
<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet">
</head><body><div id="root"></div><script>${js}</script>
<script>if("serviceWorker" in navigator){addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}))}</script>
</body></html>`;
const out = process.env.OUT || "dist";
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(out + "/index.html", html);
fs.copyFileSync("node_modules/xlsx/dist/xlsx.full.min.js", out + "/xlsx.full.min.js");
for (const f of fs.readdirSync("public")) fs.copyFileSync("public/" + f, out + "/" + f);
const versao = new Date().toISOString().replace(/\D/g, "").slice(0, 12);
fs.writeFileSync(out + "/sw.js", fs.readFileSync("public/sw.js", "utf8").replace("__VERSAO__", versao));
console.log("dist/index.html", (html.length / 1024).toFixed(0) + " KB");
