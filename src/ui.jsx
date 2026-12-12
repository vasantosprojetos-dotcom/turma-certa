import React, { useState, useEffect, createContext, useContext } from "react";

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export const CORES = ["#1B8A6B", "#1E7299", "#C8578E", "#F5853F", "#06B1CE", "#FBA841", "#7A5BC7", "#B42318"];

export const CSS = `
:root{--azul:#1E7299;--azul2:#15536F;--verde:#177A5E;--laranja:#F5853F;--vermelho:#B42318;--txt:#22334A;--sub:#56657A;--borda:#E3E6EA;--fundo:#F7F7F7}
*{box-sizing:border-box}
html,body{margin:0;background:var(--fundo);color:var(--txt);font-family:'Nunito',system-ui,-apple-system,sans-serif;font-size:16px;-webkit-text-size-adjust:100%}
.zt,h1,h2,h3,button{font-family:'Fredoka','Nunito',system-ui,sans-serif}
h1{font-size:22px;margin:0}h2{font-size:19px;margin:0 0 8px}h3{font-size:16px;margin:0 0 6px}
a{color:var(--azul)}
button{cursor:pointer;letter-spacing:.01em}
button:disabled{opacity:.5;cursor:not-allowed}
input,select,textarea{font:inherit;color:inherit;width:100%;padding:12px;border:1px solid #C8CFD8;border-radius:12px;background:#fff;min-height:48px}
textarea{min-height:90px}
label{display:block;font-size:13px;font-weight:700;color:var(--sub);margin:10px 0 4px}
.app{max-width:900px;margin:0 auto;min-height:100vh;display:flex;flex-direction:column}
.top{background:#fff;position:sticky;top:0;z-index:20;box-shadow:0 1px 0 var(--borda)}
.topin{padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.faixa{height:5px;display:grid;grid-template-columns:repeat(6,1fr)}
.kicker{font-size:11px;font-weight:800;letter-spacing:.08em;color:var(--azul)}
.titulo{font-size:20px;font-weight:700}
.sync{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;padding:6px 10px;border-radius:999px;white-space:nowrap}
.sync i{width:8px;height:8px;border-radius:50%;display:inline-block}
.main{flex:1;padding:16px;padding-bottom:170px;display:flex;flex-direction:column;gap:12px}
.card{background:#fff;border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:8px}
.row{display:flex;gap:10px;align-items:center}
.wrap{flex-wrap:wrap}
.between{justify-content:space-between}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.sub{color:var(--sub);font-size:14px}
.small{font-size:13px}
.big{font-size:28px;font-weight:700}
.btn{min-height:48px;border:none;border-radius:14px;padding:0 16px;font-size:16px;font-weight:700;background:var(--azul);color:#fff;display:inline-flex;align-items:center;justify-content:center;gap:8px}
.btn.sec{background:#fff;color:var(--azul);border:1px solid #C8CFD8}
.btn.ok{background:var(--verde)}
.btn.warn{background:var(--laranja);color:#20324A}
.btn.danger{background:var(--vermelho)}
.btn.ghost{background:transparent;color:var(--azul);padding:0 8px}
.btn.xl{min-height:96px;border-radius:20px;font-size:18px;flex-direction:column}
.btn.full{width:100%}
.btn.sm{min-height:36px;font-size:14px;padding:0 12px;border-radius:10px}
.atencao,.atencao b{color:var(--vermelho)!important;font-weight:800}
.edsel{border:none;background:transparent;padding:0;min-height:0;width:auto;font-family:inherit;cursor:pointer}
.chip{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:800;padding:4px 8px;border-radius:8px;background:#EEF1F4;color:var(--txt)}
.chip.on{background:var(--azul);color:#fff}
.chip.verde{background:#E5F6EF;color:#14614B}.chip.amarelo{background:#FFF3DF;color:#8A3D06}.chip.vermelho{background:#FDE7E5;color:#8E1B12}.chip.azul{background:#D5F2F8;color:#0B5868}
.lista{display:flex;flex-direction:column;gap:8px}
.item{background:#fff;border-radius:14px;padding:12px 14px;display:flex;align-items:center;gap:10px;border:1px solid transparent}
.item.click{cursor:pointer}
.item.sel{border-color:var(--azul)}
.nav{position:fixed;bottom:0;left:0;right:0;background:#fff;border-top:1px solid var(--borda);display:flex;justify-content:center;z-index:30;padding-bottom:env(safe-area-inset-bottom)}
.nav .in{max-width:900px;width:100%;display:flex}
.nav button{flex:1;background:none;border:none;padding:8px 2px 10px;font-size:12px;font-weight:700;color:var(--sub);display:flex;flex-direction:column;align-items:center;gap:2px;position:relative}
.nav button.on{color:var(--azul)}
.nav .ic{font-size:20px;line-height:1}
.badge{position:absolute;top:4px;right:calc(50% - 22px);background:var(--vermelho);color:#fff;border-radius:999px;font-size:10px;padding:1px 5px;min-width:16px}
.alerta{border-radius:14px;padding:12px 14px;font-weight:600;display:block}
.alerta.row{display:flex;gap:10px;align-items:center}
.alerta.amarelo{background:#FFF3DF;border:1px solid #FBC27A;color:#5c2a05}
.alerta.vermelho{background:#FDE7E5;border:1px solid #F4A29A;color:#6d150e}
.alerta.verde{background:#E3F4EA;border:1px solid #8FCFA9;color:#14532D}
.alerta.azul{background:#E6F3F9;border:1px solid #9CCDE3;color:#0f3f55}
.toast{position:fixed;left:50%;transform:translateX(-50%);bottom:90px;background:#22334A;color:#fff;padding:12px 18px;border-radius:12px;font-weight:700;z-index:60;max-width:90vw;box-shadow:0 8px 24px rgba(0,0,0,.2)}
.modalfundo{position:fixed;inset:0;background:rgba(20,30,45,.5);z-index:50;display:flex;align-items:flex-end;justify-content:center}
.modal{background:var(--fundo);width:100%;max-width:640px;max-height:92vh;overflow:auto;border-radius:22px 22px 0 0;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom))}
@media(min-width:700px){.modalfundo{align-items:center}.modal{border-radius:22px}}
.sticky{position:sticky;top:64px;z-index:10;background:var(--fundo);padding:8px 0}
table.t{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;font-size:14px}
table.t th,table.t td{padding:8px 10px;border-bottom:1px solid var(--borda);text-align:left;vertical-align:top}
table.t th{background:#F0F3F6;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--sub)}
.scrollx{overflow-x:auto}
.ajuda{position:fixed;right:16px;bottom:86px;z-index:35;background:var(--vermelho);color:#fff;border:none;border-radius:999px;min-height:56px;padding:0 18px;font-weight:800;font-size:16px;box-shadow:0 6px 18px rgba(180,35,24,.4)}
.urgente{background:var(--vermelho);color:#fff;padding:10px 16px;font-weight:800;display:flex;gap:10px;align-items:center;justify-content:space-between}
.hc{filter:contrast(1.15)}
.pre{white-space:pre-wrap}
@media print{.top,.nav,.ajuda,.noprint{display:none!important}.main{padding:0}body{background:#fff}.card{break-inside:avoid;border:1px solid #ccc}.pb{page-break-after:always}}
`;

export function Btn({ v = "", className = "", ...p }) {
  return <button className={`btn ${v} ${className}`} {...p} />;
}
export function Card({ children, style, className = "", ...p }) { return <div className={"card " + className} style={style} {...p}>{children}</div>; }
export function Chip({ c = "", children, ...p }) { return <span className={"chip " + c} {...p}>{children}</span>; }

export function Modal({ titulo, onClose, children, largura }) {
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f);
  }, []);
  return (
    <div className="modalfundo" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" style={largura ? { maxWidth: largura } : null}>
        <div className="row between" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>{titulo}</h2>
          {onClose && <Btn v="ghost" onClick={onClose} aria-label="Fechar">✕</Btn>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Voltar({ onClick, titulo, direita }) {
  return (
    <div className="row between" style={{ marginBottom: 4 }}>
      <div className="row">
        <Btn v="ghost" onClick={onClick} aria-label="Voltar" style={{ fontSize: 22, minWidth: 44 }}>‹</Btn>
        <h1>{titulo}</h1>
      </div>
      {direita}
    </div>
  );
}

export function Campo({ label, children }) { return <div><label>{label}</label>{children}</div>; }

export function Vazio({ children }) { return <div className="sub" style={{ textAlign: "center", padding: 24 }}>{children}</div>; }

export function Carregando() { return <Vazio>Carregando…</Vazio>; }

export function useToast() {
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(t); } }, [msg]);
  return [msg ? <div className="toast" role="status">{msg}</div> : null, setMsg];
}

export function confirmar(texto) { return window.confirm(texto); }
