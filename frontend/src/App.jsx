/**
 * Sistema de Gestión de Prácticas Profesionales · Politécnico Colombiano Jaime Isaza Cadavid
 * Componente único de React (sin dependencias externas, React 18+).
 *
 * USO (ejemplo con Vite):
 *   1. Copia este archivo a  src/App.jsx
 *   2. Copia la carpeta  assets/  (escudo.png, banner1.jpg, banner2.jpg) a  public/assets/
 *   3. npm run dev
 *
 * NOTA: los datos viven en memoria (se pierden al recargar). Por ahora hay un único home:
 * la vista del coordinador (const role). Cuando exista el inicio de sesión, el rol vendrá de la sesión.
 */
import { useState, useEffect, useRef, useCallback } from "react";
import PROG from "../../backend/utils/programas.json";
import { fechaHoyColombia, fechaInicioPredeterminada } from "./fechasOferta.js";
import { agruparHojasPorOferta } from "./hojasRecibidas.js";
import { leerRespuestaJson } from "./respuestaJson.js";
import { formatearNit, insertarTexto, limitarDigitos, normalizarNit } from "./entradaIdentificadores.js";
import { mostrarGrupoMenu } from "./menuRoles.js";

const normalizarTelefono = (value) => {
  const input = String(value ?? "").trim();
  if (!/^\+?[\d\s().-]+$/.test(input)) return null;
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("57")) digits = digits.slice(2);
  return /^\d{7,10}$/.test(digits) ? digits : null;
};

const soloTelefono = (value) => {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("57")) digits = digits.slice(2);
  return digits.slice(0, 10);
};

const fechaISOValida = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const CSS = `@import url('https://fonts.googleapis.com/css2?family=Fraunces:wght@600;700&family=Figtree:wght@400;500;600&display=swap');
:root{color-scheme:light;--bg:#f6f3ec;--card:#fff;--ink:#1c2b24;--mute:#66736c;--line:#e7e2d6;--green:#0f3b2e;--green2:#17543f;--gold:#e3b23c;--chip:#eef2ee;
box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
*{box-sizing:inherit}html{background:#f6f3ec}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 Figtree,system-ui,sans-serif}
h1,h2,h3{font-family:Fraunces,Georgia,serif;margin:0}
.app{display:grid;grid-template-columns:220px 1fr;min-height:100vh}
/* Frame 1: sidebar */
.side{background:var(--green);color:#dfe9e3;padding:20px 14px;position:sticky;top:0;height:100vh;overflow-y:auto}
.brand{display:flex;gap:10px;align-items:center;margin-bottom:24px;font-family:Fraunces,serif;font-weight:700;color:#fff;line-height:1.1}
.brand b{display:grid;place-items:center;width:36px;height:36px;border-radius:8px;background:var(--gold);color:var(--green)}
.brand img{width:40px;height:auto;flex:none}.brand div{font-size:13px;letter-spacing:.2px}.brand small{display:block;color:var(--gold);font:500 11px Figtree,sans-serif}
.side a{display:block;padding:10px 12px;border-radius:9px;color:inherit;text-decoration:none;margin-bottom:4px}
.side a.on{background:var(--gold);color:var(--green);font-weight:600}
.side a:hover:not(.on){background:rgba(255,255,255,.08)}
.side hr{border:0;border-top:1px solid rgba(255,255,255,.14);margin:14px 0}
.main{padding:20px 24px;display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:18px;align-content:start}
.top{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center}
.top h1{font-size:22px}.top span{color:var(--mute);font-size:12px}
.user{display:flex;gap:10px;align-items:center;font-size:12px}
.user i{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--green);color:#fff;font-style:normal;font-weight:600}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}
/* Frame 2: banner carrusel */
.banner{grid-column:1/-1;position:relative;height:260px;border-radius:16px;overflow:hidden;background:var(--green)}
.track{display:flex;height:100%;transition:transform .7s ease}
.slide{min-width:100%;height:100%;padding:30px 36px;color:#fff;display:flex;flex-direction:column;justify-content:center;gap:8px}
.slide h2{font-size:30px;max-width:520px}.slide h2 em{color:var(--gold);font-style:normal}
.slide p{margin:0;max-width:460px;opacity:.9}
.s1{background:linear-gradient(100deg,rgba(15,59,46,.92) 8%,rgba(15,59,46,.15) 75%),url(/assets/banner1.jpg) center 40%/cover}
.s2{align-items:flex-end;text-align:right;background:linear-gradient(260deg,rgba(15,59,46,.92) 8%,rgba(15,59,46,.2) 75%),url(/assets/banner2.jpg) center 30%/cover}
.btn{background:var(--gold);color:var(--green);border:0;border-radius:10px;padding:0 16px;font:600 13px Figtree,sans-serif;cursor:pointer}
.nav{position:absolute;top:50%;transform:translateY(-50%);width:34px;height:34px;border-radius:50%;border:0;background:rgba(255,255,255,.2);color:#fff;font-size:18px;cursor:pointer;z-index:2}
.prev{left:10px}.next{right:10px}
.dots{position:absolute;right:20px;bottom:16px;display:flex;gap:6px;z-index:2}
.dots button{width:9px;height:9px;border-radius:50%;border:0;background:rgba(255,255,255,.45);cursor:pointer;padding:0}
.dots button.on{background:var(--gold);width:22px;border-radius:6px}
/* Frame 3: contenido central */
.center{display:grid;gap:18px;align-content:start}
.row{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.row h3{font-size:16px}.row a{color:#b88a12;font-size:12px;text-decoration:none;font-weight:600}
.item{display:flex;gap:12px;align-items:center;padding:11px 0;border-top:1px solid var(--line)}
.logo{width:38px;height:38px;border-radius:9px;background:var(--chip);display:grid;place-items:center;font-weight:600;color:var(--green2);flex:none}
.item div{flex:1;min-width:0}.item b{display:block}.item small{color:var(--mute)}
.tag{font-size:11px;padding:4px 10px;border-radius:99px;background:var(--chip);white-space:nowrap}
.tag.hi{background:#e3b23c33}
.promo{background:var(--green);color:#fff;display:flex;flex-direction:column;gap:8px;justify-content:center}
.promo h3{font-size:20px}.promo p{margin:0;opacity:.85}.promo .btn{align-self:flex-start;padding:9px 16px}
.duo{display:grid;grid-template-columns:1.3fr 1fr;gap:18px}
.news li{list-style:none;padding:9px 0;border-top:1px solid var(--line);display:flex;gap:10px}
.news{margin:0;padding:0}.news time{color:var(--mute);font-size:12px;white-space:nowrap}
/* Frames 4 y 5: columna derecha */
.right{display:grid;gap:18px;align-content:start}
.quick a{display:flex;gap:10px;align-items:center;padding:11px;border-radius:10px;background:var(--chip);color:inherit;text-decoration:none;margin-top:8px;font-weight:500}
.quick a:hover{outline:2px solid var(--gold)}
.quick i{width:12px;height:12px;border-radius:3px;background:var(--green)}
.steps{margin:0;padding:0;list-style:none}
.steps li{display:flex;gap:12px;padding-bottom:14px;position:relative}
.steps li:not(:last-child)::before{content:"";position:absolute;left:11px;top:26px;bottom:2px;width:2px;background:var(--line)}
.steps b{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--green);color:#fff;font-size:11px;flex:none}
.steps li:last-child b{background:var(--gold);color:var(--green)}
.steps strong{display:block}.steps small{color:var(--mute)}

.center>*{animation:in .25s ease}@keyframes in{from{opacity:0;transform:translateY(6px)}}
.chips{display:flex;gap:6px;flex-wrap:wrap}.chips button{border:1px solid var(--line);background:var(--card);color:var(--ink);padding:5px 12px;border-radius:99px;font:500 12px Figtree,sans-serif;cursor:pointer}
.chips button.on{background:var(--green);color:#fff;border-color:var(--green)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.grid .card{padding:14px}.grid b{display:block}.grid small{color:var(--mute);display:block;margin:2px 0 10px}
.bar{height:6px;border-radius:9px;background:var(--chip);margin-top:6px;overflow:hidden}.bar i{display:block;height:100%;background:var(--gold)}
.set label{display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
.set input[type=checkbox]{width:18px;height:18px;accent-color:var(--green)}
.set input[type=text]{padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:inherit}

.f{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mute);font-weight:500}
.f input,.f select,.f textarea,.user select{padding:9px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:14px Figtree,sans-serif}
.frm{display:grid;grid-template-columns:1fr 1fr;gap:12px}.frm .w{grid-column:1/-1}
.ok{background:#2c6b4f22;color:var(--green2);padding:9px 12px;border-radius:9px;margin-bottom:12px;font-weight:500}
.empty{color:var(--mute);padding:12px 0}
.mbox.resume-modal{width:min(820px,100%);max-height:90vh;overflow:auto;padding:0;gap:0;background:#f6f3ec}
.resume-hero{position:relative;display:flex;align-items:center;gap:22px;padding:34px;background:linear-gradient(125deg,#0f3b2e,#205b45);color:#fff}
.resume-hero:before{content:"";position:absolute;left:0;top:0;bottom:0;width:6px;background:var(--gold)}
.resume-identity{flex:1;min-width:0}.resume-eyebrow{display:block;color:#f4d781;font-size:11px;letter-spacing:.13em;text-transform:uppercase;font-weight:600}
.resume-identity h3{margin:8px 0;font-size:clamp(22px,4vw,32px);line-height:1.15;overflow-wrap:anywhere}.resume-identity p{margin:0;color:#e0eae4;overflow-wrap:anywhere}
.resume-photo{width:112px;height:112px;flex:none;object-fit:cover;border-radius:50%;border:3px solid #e3b23c}
.resume-avatar{display:grid;place-items:center;background:rgba(255,255,255,.12);font:700 36px Fraunces,Georgia,serif;color:#fff}
.resume-close{position:absolute;right:16px;top:16px;padding:8px 12px;background:#fff;color:var(--green)}
.resume-body{padding:24px;display:grid;gap:16px}.resume-section{background:#fff;border:1px solid var(--line);border-radius:14px;padding:20px;min-width:0}
.resume-heading{display:flex;align-items:center;gap:10px;margin:0 0 15px;color:var(--green);font:700 18px Fraunces,Georgia,serif}
.resume-heading:before{content:"";width:6px;height:22px;border-radius:6px;background:var(--gold);flex:none}
.resume-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px 20px}.resume-detail{min-width:0;overflow-wrap:anywhere}
.resume-detail small,.resume-entry small{display:block;color:var(--mute);font-size:11px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:3px}
.resume-detail b{font-weight:600}.resume-profile{display:grid;gap:10px}.resume-profile p{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.resume-entry{border:1px solid #e7e2d6;border-left:3px solid #e3b23c;border-radius:9px;padding:13px;margin-top:10px;background:#fbfaf7;overflow-wrap:anywhere}
.resume-entry .resume-details{gap:10px 18px}.resume-entry-value{white-space:pre-wrap}.resume-footer{color:var(--mute);font-size:12px;padding:0 4px 4px}
.offer-detail{width:min(820px,100%);max-height:90vh;overflow:auto;padding:0;gap:0;background:#f6f3ec}
.offer-detail .resume-hero{padding:64px 34px 26px}.offer-detail .resume-hero h3{margin:8px 0;color:#fff}.offer-detail .resume-body{padding:20px}
.offer-detail .resume-entry{white-space:pre-wrap}.offer-title{background:#e8f4e9;color:var(--green2);padding:4px 8px;border-radius:6px;display:inline-block}
.offer-form-buttons{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin:12px 0 0}
@media (max-width:560px){.resume-hero{padding:56px 22px 24px;flex-direction:column;align-items:flex-start}.resume-photo{width:88px;height:88px}.resume-body{padding:14px}.resume-section{padding:16px}.resume-details{grid-template-columns:1fr}}
@media (max-width:560px){.frm{grid-template-columns:1fr}}
.err{background:#b4232322;color:#b42323}
.side .gh{display:flex;justify-content:space-between}.gh span{transition:transform .2s;font-size:11px;align-self:center}
.grp.open .gh span{transform:rotate(180deg)}
.sub{display:none;margin:0 0 4px 12px;padding-left:8px;border-left:2px solid rgba(255,255,255,.18)}
.grp.open .sub{display:block}.side .sub a{padding:8px 10px;font-size:13px}
.side .grp.act .gh{color:var(--gold);font-weight:600}
@media (max-width:720px){.grp{display:flex;gap:6px}.sub{display:flex!important;gap:6px;margin:0;padding:0;border:0}.gh span{display:none}}
.main:not(.home){grid-template-columns:minmax(0,1fr)}.main:not(.home) .banner,.main:not(.home) .right{display:none}
.formc .row{justify-content:center;text-align:center}
.formc .row h3{width:100%;margin:0;font-size:28px;text-align:center}
.compacto{padding-top:8px;gap:8px}
.compacto .formc{padding:12px 16px}
.compacto .formc .row{margin-bottom:4px}
.compacto .formc .row h3{font-size:22px}
.compacto .sec{padding:12px;margin-bottom:10px}
.compacto .sh{margin-bottom:8px}
.compacto .frm1,.compacto .frm{gap:8px}
.compacto .frm1 .f{gap:3px;font-size:12px}
.compacto .f input,.compacto .f select{padding:7px 9px}
.formc{background:#fff!important;color:#1c2b24;border-color:#e2e5e1}
.formc .f{color:#5b6760}.formc input,.formc select,.formc textarea,.formc .set input[type=text]{background:#fff;color:#1c2b24;border-color:#cfd6d1}
.formc .tag{background:#eef2ee;color:#1c2b24}.formc .row a{color:#b88a12}.formc .set label{border-color:#e7e2d6}
.bd{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(250px,1fr);gap:18px;align-items:start}
.cvp{position:sticky;top:12px;max-height:calc(100vh - 32px);overflow:auto}
.ogrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px}
.oc{border:2px dashed var(--line);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;transition:.15s}
.oc.over{border-color:var(--gold);background:#e3b23c1f}
.oh{display:flex;gap:10px;align-items:center}.oh div{flex:1;min-width:0}.oh small{color:var(--mute);display:block}
.od{margin:0;color:var(--mute);font-size:13px}
.as{display:flex;flex-wrap:wrap;gap:6px;min-height:28px;align-items:center}
.chip{display:inline-flex;gap:6px;align-items:center;background:var(--chip);border-radius:99px;padding:4px 6px 4px 10px;font-size:12px}
.chip small{color:var(--mute)}.chip button{border:0;background:#0000001a;border-radius:50%;width:18px;height:18px;cursor:pointer;color:inherit;line-height:1;padding:0}
.btn.sm{padding:7px 12px;align-self:flex-start}
.cv{display:flex;gap:10px;align-items:center;padding:9px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;cursor:grab;background:var(--card)}
.cv:active{cursor:grabbing}.cv div{flex:1;min-width:0}.cv small{display:block;color:var(--mute);font-size:12px}
.cv input{width:17px;height:17px;accent-color:var(--green)}
.hint{margin:0 0 10px;color:var(--mute);font-size:12px}
.toast{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);background:var(--green);color:#fff;padding:11px 18px;border-radius:12px;opacity:0;pointer-events:none;transition:.25s;z-index:60;max-width:90vw;text-align:center}
.toast.on{opacity:1;transform:translate(-50%,0)}
.modal{position:fixed;inset:0;background:#0009;display:grid;place-items:center;z-index:50;padding:16px}.modal[hidden]{display:none}
.mbox{width:min(420px,100%);display:flex;flex-direction:column;gap:12px}
.offerlayout{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;width:min(100%,900px);min-width:0;margin-inline:auto;align-items:start}
.offerlayout.has-offers{grid-template-columns:minmax(0,2fr) minmax(280px,1fr);width:100%;margin-inline:0}
.offerlayout > *,.offerlayout .f,.offerlayout .f input,.offerlayout .f select,.offerlayout .f textarea{min-width:0}
.offerlayout .frm{grid-template-columns:repeat(2,minmax(0,1fr))}
@media (max-width:560px){.offerlayout .frm{grid-template-columns:minmax(0,1fr)}}
.offerlist{position:sticky;top:16px;max-height:calc(100vh - 32px);overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--gold) #edf0ed}
.offerlist .item{display:grid;grid-template-columns:38px minmax(0,1fr);gap:8px 12px;align-items:start}
.offerlist .item .logo{grid-row:1 / 4}
.offerlist .item > div,.offerlist .item > .tag,.offerlist .offeractions{grid-column:2}
.offerlist .item > div{overflow-wrap:anywhere}
.offerlist .item > .tag{justify-self:start;white-space:normal}
.offeractions{display:flex;flex-wrap:wrap;gap:6px}
.offerlist::-webkit-scrollbar{width:8px}.offerlist::-webkit-scrollbar-track{background:#edf0ed;border-radius:8px}.offerlist::-webkit-scrollbar-thumb{background:var(--gold);border-radius:8px;border:2px solid #edf0ed}
@media (max-width:1000px){.bd{grid-template-columns:1fr}.cvp{position:static;max-height:none}.offerlayout.has-offers{grid-template-columns:1fr}.offerlist{position:static;max-height:none;overflow-y:visible}}
[hidden]{display:none!important}
.sec{border:1px solid #e7e2d6;border-radius:14px;padding:18px;margin-bottom:16px}
.sh{display:flex;gap:12px;align-items:center;margin-bottom:14px}
.sh b{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--green);color:#fff;font-size:12px;flex:none}
.sh h4{margin:0;font:600 16px Fraunces,Georgia,serif;color:#1c2b24}.sh small{color:#66736c;font-size:12px}
.frm1{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;max-width:none}
.frm1 .f{gap:5px;font-size:13px;color:#33423a;font-weight:600}
.regcols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.company-registration,.regcols .sec,.regcols .frm1,.regcols .f,.regcols .f input{min-width:0}
.regcols .sec{margin-bottom:0}
.regcols .frm1{grid-template-columns:1fr}
.regbtn{display:flex;justify-content:center;flex-wrap:nowrap;gap:8px;width:min(560px,100%);max-width:none;margin:10px auto 0;padding:5px;border:2px solid var(--gold);border-radius:12px}
.regbtn .btn{flex:1;min-width:0;padding:9px 10px;font-size:14px;white-space:nowrap}
.regcols .rq{display:inline}
@media (max-width:900px){.regcols{grid-template-columns:1fr}}
@media (max-width:560px){.company-registration .regbtn{flex-wrap:wrap}.company-registration .regbtn .btn{flex:1 1 130px}}
.rq{color:#c0392b;font-style:normal}.op{color:#8a958f;font-weight:400;font-size:12px}.hp{color:#7a8680;font-weight:400;font-size:12px}
.up,.up::placeholder{text-transform:uppercase}
.formc input:disabled{background:#f1f3f1!important;color:#5b6760;cursor:not-allowed}
.fbar{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-top:4px}
.fbar small{color:#66736c;max-width:560px}
a:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
@media (max-width:1000px){.main{grid-template-columns:1fr}.duo{grid-template-columns:1fr}}
@media (max-width:720px){.app{grid-template-columns:1fr}.side{position:static;height:auto;display:flex;gap:6px;overflow-x:auto;padding:10px}.brand,.side hr{display:none}.side a{white-space:nowrap;margin:0}.main{padding:14px}.slide{padding:22px 20px}.slide h2{font-size:22px}.banner{height:260px}.dots{display:none}.frm1{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.track{transition:none}}`;

/* ───────────── Datos y utilidades ───────────── */
const PROGO = ["Cualquier programa", ...PROG];
const PROGRAMA_PREDETERMINADO = "Tecnología en Sistematización de Datos";
const NIVELES = ["Técnico", "Tecnólogo", "Profesional"];
const lvl = (p) => {
  const programa = (p || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (programa.startsWith("tecnic")) return "Técnico";
  if (programa.startsWith("tecnolog")) return "Tecnólogo";
  if (programa.startsWith("ingenier")) return "Profesional";
  return "Sin clasificar";
};
const nivelHoja = (hoja) => hoja.nivel || lvl(hoja.pr);
const hoy = () => new Date().toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric" });

const ACT = ["Desarrollo de software", "Comercio al por menor", "Actividades financieras", "Telecomunicaciones", "Servicios públicos", "Salud", "Educación", "Manufactura", "Construcción", "Transporte y logística", "Alimentos y bebidas", "Consultoría y servicios profesionales"];

const seedOfe = [];

const ROLE_BY_ID = { 1: "coordinador", 2: "empresa", 3: "estudiante", 4: "asesor" };
const normalizarEmpresa = (empresa) => ({
  id: empresa.id_empresa,
  n: empresa.razon_social,
  nit: empresa.nit,
  act: empresa.sector || "",
  tel: empresa.telefono || "",
  dir: empresa.direccion || "",
  dep: "",
  ciu: "",
 web: empresa.pagina_web || "",
c1: {
  n: empresa.lider || "",
  c: empresa.cargo_lider || "",
  m: empresa.correo_lider || empresa.correo,
  t: empresa.telefono_lider || empresa.telefono || "",
},
  mail: empresa.correo,
  ced: empresa.cedula || "",
  fecha: empresa.fecha_activacion || "",
  e: empresa.estado === "Activa" ? "habilitada" : "pendiente",
  first: false,
});
const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000/api";
  if (API_URL.includes("ngrok")) {
  const fetchOriginal = window.fetch.bind(window);
  window.fetch = (url, options = {}) =>
    fetchOriginal(url, {
      ...options,
      headers: { ...(options.headers || {}), "ngrok-skip-browser-warning": "1" },
    });
}

const obtenerEmpresas = async () => {
  const response = await fetch(`${API_URL}/empresas`);
  const data = await leerRespuestaJson(response);
  if (!response.ok) throw new Error(data.error || "No fue posible cargar las empresas.");
  return data.map(normalizarEmpresa);
};
const obtenerOfertas = async (usuario) => {
  const esEmpresa = usuario?.id_rol === 2;
  const response = await fetch(
    `${API_URL}/ofertas${esEmpresa ? "/mis-ofertas" : ""}`,
    {
      headers: esEmpresa && usuario.token
        ? { Authorization: "Bearer " + usuario.token }
        : {},
    },
  );
  const data = await leerRespuestaJson(response);
  if (!response.ok) throw new Error(data.error || "No fue posible cargar las ofertas.");
    return data.map((oferta) => ({
    id: `api-${oferta.id_oferta}`,
    idArea: oferta.id_area,
    c: oferta.empresa,
    t: oferta.titulo,
    perfil: oferta.perfil || oferta.area || "Sin perfil definido",
    d: oferta.descripcion || "Sin descripción.",
    du: oferta.fecha_inicio ? String(oferta.fecha_inicio).slice(0, 10) : "Sin fecha definida",
    inicio: oferta.fecha_inicio
      ? String(oferta.fecha_inicio).slice(0, 10)
      : "",
    pg: oferta.programa_academico || "Cualquier programa",
    p: oferta.prioridad,
    w: oferta.fecha_publicacion || "publicada",
    ciu: oferta.ciudad || "",
    cupos: oferta.cupos,
    experiencia: oferta.experiencia || "",
    herramientas: oferta.herramientas || "",
    genero: oferta.genero || "No aplica",
    funciones: oferta.funciones || oferta.descripcion || "",
    estado: oferta.estado || "Disponible",
    segundosVigencia: oferta.segundos_vigencia == null ? null : Number(oferta.segundos_vigencia),
    motivoCierre: oferta.motivo_cierre,
    as: [],
  }));
};

const obtenerPostulaciones = async (usuario) => {
  const headers = usuario?.token
    ? { Authorization: "Bearer " + usuario.token }
    : {};
  const endpoint = usuario?.id_rol === 2
    ? `${API_URL}/postulaciones/mis-postulantes`
    : `${API_URL}/postulaciones`;
  const response = await fetch(endpoint, { headers });
  const data = await leerRespuestaJson(response);
  if (!response.ok) throw new Error(data.error || "No fue posible cargar las postulaciones.");
  return data;
};
const obtenerHojasRecibidas = async (usuario) => {
  const headers = usuario?.token
    ? { Authorization: "Bearer " + usuario.token }
    : {};
  const response = await fetch(`${API_URL}/envios/empresa/hojas-vida`, { headers });
  const data = await leerRespuestaJson(response);
  if (!response.ok) throw new Error(data.error || "No fue posible cargar las hojas de vida recibidas.");
  return data;
};
const CLAVE_BORRADORES_ENVIO = "borradoresEnvio";
const PLAZO_BORRADOR_CERRADO_MS = 30_000;
const leerBorradoresEnvio = () => {
  const guardado = localStorage.getItem(CLAVE_BORRADORES_ENVIO);
  if (!guardado) return {};

  const datos = JSON.parse(guardado);
  if (datos.cerradoEn && Date.now() - datos.cerradoEn >= PLAZO_BORRADOR_CERRADO_MS) {
    localStorage.removeItem(CLAVE_BORRADORES_ENVIO);
    return {};
  }
  return datos.borradores || {};
};

const obtenerSeguimiento = async (usuario) => {
  const headers = usuario?.token
    ? { Authorization: "Bearer " + usuario.token }
    : {};
  const response = await fetch(`${API_URL}/seguimiento`, { headers });
  const data = await leerRespuestaJson(response);
  if (!response.ok) throw new Error(data.error || "No fue posible cargar el seguimiento.");
  return data;
};

const obtenerNotificaciones = async (usuario) => {
  const headers = usuario?.token
    ? { Authorization: "Bearer " + usuario.token }
    : {};
  const endpoint = usuario?.token && usuario.id_usuario
    ? `${API_URL}/notificaciones/usuario/${usuario.id_usuario}`
    : `${API_URL}/notificaciones`;
  const response = await fetch(endpoint, { headers });
  const data = await leerRespuestaJson(response);
  if (!response.ok) throw new Error(data.error || "No fue posible cargar las notificaciones.");
  return data;
};
const MENU = [
  { id: "emp", t: "Empresas", items: [["empresas", "Registro de empresas"], ["ofertas", "Crear oferta"], ["hojas-recibidas", "Hojas de vida recibidas"], ["seguimiento", "Seguimiento de candidatos"]] },
  { id: "est", t: "Estudiantes", items: [["hojas", "Registro hoja de vida"], ["notificaciones-estudiante", "Notificaciones"]] },
  { id: "coo", t: "Coordinador", items: [["base", "Estudiantes habilitados"], ["lista", "Activar empresas"], ["asesores", "Administrar asesores"], ["revision-hojas", "Hojas de vida"], ["revision-ofertas", "Revisar ofertas"], ["tablero", "Ofertas de empleo"], ["postulaciones", "Postulaciones"], ["seguimiento", "Seguimiento"], ["notificaciones-coordinacion", "Notificaciones"]] },
];
const SOLO = <span className="tag">Solo coordinación y asesores</span>;

function AdministrarAsesores({ token }) {
  const [asesores, setAsesores] = useState([]);
  const [form, setForm] = useState({ nombres: "", correo: "", cedula: "", puede_editar: false });
  const [estado, setEstado] = useState("cargando");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [editando, setEditando] = useState(null);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const cargar = useCallback(async () => {
    const response = await fetch(`${API_URL}/asesores`, { headers: { Authorization: `Bearer ${token}` } });
    const data = await leerRespuestaJson(response);
    if (!response.ok) throw new Error(data.error || "No fue posible consultar los asesores.");
    setAsesores(data);
    setEstado("listo");
  }, [token]);
  useEffect(() => {
    let activo = true;
    fetch(`${API_URL}/asesores`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        const data = await leerRespuestaJson(response);
        if (!response.ok) throw new Error(data.error || "No fue posible consultar los asesores.");
        if (activo) { setAsesores(data); setEstado("listo"); }
      })
      .catch((err) => { if (activo) { setEstado("error"); setError(err.message); } });
    return () => { activo = false; };
  }, [token]);
  const enviar = async (path, method, body) => {
    setOcupado(true);
    setError("");
    setMensaje("");
    try {
      const response = await fetch(`${API_URL}/asesores${path}`, {
        method, headers, ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible guardar los cambios.");
      setMensaje(data.mensaje);
      await cargar();
      return true;
    } catch (err) {
      setError(err.name === "TypeError" ? "No se pudo conectar con el servidor." : err.message);
      return false;
    } finally {
      setOcupado(false);
    }
  };
  return <>
    <Card h="Administrar asesores" cls="formc">
      <p>La consulta es obligatoria. El permiso de edición también permite aprobar, enviar y eliminar registros.</p>
      <form onSubmit={async (event) => {
        event.preventDefault();
        if (await enviar("", "POST", form)) setForm({ nombres: "", correo: "", cedula: "", puede_editar: false });
      }}>
        <div className="frm">
          <label className="f"><span>Nombres y apellidos</span><input required maxLength={100} value={form.nombres} onChange={(e) => setForm({ ...form, nombres: e.target.value })} /></label>
          <label className="f"><span>Correo electrónico</span><input type="email" required maxLength={150} value={form.correo} onChange={(e) => setForm({ ...form, correo: e.target.value })} /></label>
          <label className="f"><span>Cédula</span><input required inputMode="numeric" pattern="[0-9]{5,10}" maxLength={10} value={form.cedula} onChange={(e) => setForm({ ...form, cedula: e.target.value })} /></label>
        </div>
        <label><input type="checkbox" checked={form.puede_editar} onChange={(e) => setForm({ ...form, puede_editar: e.target.checked })} /> Permitir editar</label>
        <p>La contraseña inicial será la cédula y deberá cambiarse al ingresar.</p>
        <button className="btn" type="submit" disabled={ocupado}>Agregar asesor</button>
      </form>
      {error && <div className="ok err" role="alert">{error}</div>}
      {mensaje && <div className="ok" role="status">{mensaje}</div>}
    </Card>
    <Card h="Asesores registrados">
      {estado === "cargando" && <div className="empty">Cargando asesores...</div>}
      {estado === "error" && <button className="btn" type="button" onClick={() => { setEstado("cargando"); cargar().catch((err) => { setEstado("error"); setError(err.message); }); }}>Reintentar</button>}
      {estado === "listo" && !asesores.length && <div className="empty">No hay asesores registrados.</div>}
      {asesores.map((asesor) => <Item key={asesor.id_usuario} l={asesor.nombres?.[0] || "A"} t={asesor.nombres} s={asesor.correo} s2={`${asesor.activo ? "Activo" : "Inactivo"} · ${asesor.puede_editar ? "Consulta y edición" : "Solo consulta"}`}>
        <button className="btn" type="button" disabled={ocupado} onClick={() => setEditando({ id: asesor.id_usuario, nombres: asesor.nombres, correo: asesor.correo, cedula: asesor.cedula || "" })}>Editar datos</button>
        <button className="btn" type="button" disabled={ocupado} onClick={() => {
          if (window.confirm("Se cerrará la sesión del asesor. ¿Deseas cambiar su permiso de edición?")) enviar(`/${asesor.id_usuario}`, "PATCH", { activo: Boolean(asesor.activo), puede_editar: !asesor.puede_editar });
        }}>{asesor.puede_editar ? "Quitar edición" : "Permitir edición"}</button>
        <button className="btn" type="button" disabled={ocupado} onClick={() => {
          if (window.confirm(`¿Deseas ${asesor.activo ? "desactivar" : "reactivar"} este asesor?`)) enviar(`/${asesor.id_usuario}`, "PATCH", { activo: !asesor.activo, puede_editar: Boolean(asesor.puede_editar) });
        }}>{asesor.activo ? "Desactivar" : "Reactivar"}</button>
        <button className="btn" type="button" disabled={ocupado} onClick={() => {
          if (window.confirm("Se cerrará su sesión y la contraseña volverá a ser su cédula. ¿Continuar?")) enviar(`/${asesor.id_usuario}/restablecer`, "POST");
        }}>Restablecer contraseña</button>
      </Item>)}
    </Card>
    {editando && <div className="modal"><form className="card mbox formc" role="dialog" aria-modal="true" aria-label="Editar asesor" onSubmit={async (event) => {
      event.preventDefault();
      const { id, ...datos } = editando;
      if (await enviar(`/${id}/datos`, "PATCH", datos)) setEditando(null);
    }}>
      <h3>Editar datos del asesor</h3>
      <p>Actualizar la cédula no cambia la contraseña. Para restablecerla, usa el botón correspondiente.</p>
      <label className="f"><span>Nombres y apellidos</span><input required maxLength={100} value={editando.nombres} onChange={(e) => setEditando({ ...editando, nombres: e.target.value })} /></label>
      <label className="f"><span>Correo electrónico</span><input type="email" required maxLength={150} value={editando.correo} onChange={(e) => setEditando({ ...editando, correo: e.target.value })} /></label>
      <label className="f"><span>Cédula</span><input required inputMode="numeric" pattern="[0-9]{5,10}" maxLength={10} value={editando.cedula} onChange={(e) => setEditando({ ...editando, cedula: e.target.value })} /></label>
      {error && <div className="err" role="alert">{error}</div>}
      <div><button className="btn" type="submit" disabled={ocupado}>Guardar</button> <button className="btn" type="button" disabled={ocupado} onClick={() => setEditando(null)}>Cancelar</button></div>
    </form></div>}
  </>;
}

/* ───────────── Componentes pequeños ───────────── */
const Card = ({ h, x, cls = "", children }) => (
  <section className={`card ${cls}`}>
    <div className="row"><h3>{h}</h3>{x}</div>
    {children}
  </section>
);
const Item = ({ l, t, s, s2, tag, hi, children }) => (
  <div className="item">
    <span className="logo">{l}</span>
    <div><b>{t}</b><small>{s}</small>{s2 && <small>{s2}</small>}</div>
    {tag && <span className={`tag${hi ? " hi" : ""}`}>{tag}</span>}
    {children}
  </div>
);
function SeguimientoCandidato({
  candidato,
  oferta,
  asignacion,
  estadoActual,
  porcentaje,
  historial,
  puedeEditar,
  onActualizar,
}) {
  const [estado, setEstado] = useState(estadoActual);
  const [observacion, setObservacion] = useState("");
  const [guardando, setGuardando] = useState(false);
  const observacionActual = historial[0]?.observacion;
  const estados = [
    "Pendiente",
    "En revisión",
    "Entrevista",
    "Proceso de contratación",
    "Exámenes médicos",
    "Contratado",
    "Práctica iniciada",
    "Completada",
    "Rechazada",
  ];
  const submit = async (event) => {
    event.preventDefault();
    setGuardando(true);
    try {
      const actualizado = await onActualizar(asignacion.pid, estado, observacion.trim());
      if (actualizado) setObservacion("");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="item" key={`${oferta.id}-${asignacion.pid || asignacion.s}`}>
      <span className="logo">{candidato.n[0]}</span>
      <div style={{ flex: 1 }}>
        <b>{candidato.n}</b>
        <small>{oferta.t} · {oferta.c} · {porcentaje}% completado</small>
        <div className="bar"><i style={{ width: `${porcentaje}%` }} /></div>
        <small style={{ display: "block", marginTop: 8 }}>
          Estado actual: <b>{estadoActual}</b>
          {observacionActual && <> · Observación: {observacionActual}</>}
        </small>
        {puedeEditar && !["Rechazada", "Completada"].includes(estadoActual) && (
          <form onSubmit={submit} style={{ display: "grid", gap: 8, marginTop: 10 }}>
            <label className="f">
              <span>Actualizar estado</span>
              <select value={estado} onChange={(event) => setEstado(event.target.value)}>
                {estados
                  .filter((opcion) => opcion === estadoActual || opcion !== "Pendiente")
                  .map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
              </select>
            </label>
            <label className="f">
              <span>Observación</span>
              <textarea
                rows={2}
                maxLength={1000}
                value={observacion}
                onChange={(event) => setObservacion(event.target.value)}
                placeholder="Agrega una nota para coordinación (opcional)"
              />
            </label>
            <button className="btn" type="submit" disabled={guardando}>
              {guardando ? "Actualizando..." : "Actualizar"}
            </button>
          </form>
        )}
        {historial.map((item) => (
          <small key={item.id_seguimiento} style={{ display: "block", marginTop: 6 }}>
            {new Date(item.fecha_cambio).toLocaleString("es-CO")} · {item.estado}
            {item.responsable_nombre ? ` · Responsable: ${item.responsable_nombre}` : ""}
            {item.observacion ? ` · ${item.observacion}` : ""}
          </small>
        ))}
      </div>
    </div>
  );
}
const Promo = ({ h, p, b, onClick }) => (
  <section className="card promo"><h3>{h}</h3><p>{p}</p><button className="btn" onClick={onClick}>{b}</button></section>
);
const Field = ({ label, req, opt, hint, children }) => (
  <label className="f">
    <span>{label}{req && <em className="rq"> *</em>}{opt && <span className="op"> (opcional)</span>}</span>
    {children}
    {hint && <small className="hp">{hint}</small>}
  </label>
);
const Txt = ({ label, k, f, set, up, req, opt, hint, type = "text", ph, list, disabled, value, maxDigits, sinNumeros, minLength, maxLength, min, max, step }) => (
  <Field label={label} req={req} opt={opt} hint={hint}>
    <input
      type={maxDigits ? "text" : type} required={req && !disabled} minLength={minLength} inputMode={maxDigits ? "numeric" : undefined}
      maxLength={maxDigits || maxLength} min={min} max={max} step={step} className={up ? "up" : ""} placeholder={ph} list={list} disabled={disabled} autoComplete="off"
      value={value ?? f[k]} onChange={(e) => {
        e.target.setCustomValidity("");
        let nextValue = e.target.value;
        if (sinNumeros) nextValue = nextValue.replace(/\p{N}/gu, "");
        if (maxDigits) {
          nextValue = limitarDigitos(nextValue, maxDigits);
        } else if (k === "nit") {
          nextValue = formatearNit(nextValue);
        } else if (maxLength && nextValue.length > maxLength) {
          nextValue = nextValue.slice(0, maxLength);
        }
        const formattedValue = up ? nextValue.toUpperCase() : nextValue;
        set(k, maxLength && formattedValue.length > maxLength ? formattedValue.slice(0, maxLength) : formattedValue);
      }}
      onPaste={(e) => {
        if (!maxDigits && k !== "nit") return;
        e.preventDefault();
        const input = e.currentTarget;
        const texto = insertarTexto(input.value, input.selectionStart, input.selectionEnd, e.clipboardData.getData("text"));
        if (texto.replace(/\D/g, "").length > (maxDigits || 10)) {
          input.setCustomValidity(`No puedes pegar más de ${maxDigits || 10} dígitos.`);
          input.reportValidity();
          input.setCustomValidity("");
          return;
        }
        input.setCustomValidity("");
        set(k, maxDigits ? limitarDigitos(texto, maxDigits) : formatearNit(texto));
      }}
    />
  </Field>
);
const Sel = ({ label, k, f, set, req, opts, ph, disabled }) => (
  <Field label={label} req={req}>
    <select required={req && !disabled} value={f[k]} disabled={disabled} onChange={(e) => set(k, e.target.value)}>
      {ph && <option value="">{ph}</option>}
      {opts.map((o) => <option key={o}>{o}</option>)}
    </select>
  </Field>
);
const Sec = ({ n, t, s, children }) => (
  <div className="sec">
    <div className="sh"><b>{n}</b><div><h4>{t}</h4>{s && <small>{s}</small>}</div></div>
    <div className="frm1">{children}</div>
  </div>
);
const Err = ({ m }) => (m ? <div className="ok err">{m}</div> : null);
function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }) {
  return (
    <div className="modal">
      <section className="mbox card formc" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <h3 id="confirm-title">{title}</h3>
        <p style={{ margin: 0, color: "#5b6760" }}>{message}</p>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn"
            style={{ padding: "10px 18px", background: "var(--chip)", color: "var(--ink)" }}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button type="button" className="btn" style={{ padding: "10px 18px" }} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
function EstudiantesHabilitados({ estudiantes, semestre, token, puedeRetirar, onRetirados }) {
  const [seleccion, setSeleccion] = useState([]);
  const [confirmando, setConfirmando] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const seleccionados = estudiantes.filter((estudiante) => seleccion.includes(estudiante.id));
  const todos = estudiantes.length > 0 && seleccionados.length === estudiantes.length;

  const retirar = async () => {
    setCargando(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/estudiantes/retirar`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ semestre, ids: seleccionados.map((estudiante) => estudiante.id) }),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible retirar los estudiantes.");
      onRetirados(seleccionados.map((estudiante) => estudiante.id), data.mensaje);
      setSeleccion([]);
      setConfirmando(false);
    } catch (requestError) {
      setError(requestError.name === "TypeError" ? "No se pudo conectar con el servidor." : requestError.message);
    } finally {
      setCargando(false);
    }
  };

  return <>
    <Card h={`Estudiantes habilitados · ${estudiantes.length}`}>
      {puedeRetirar && estudiantes.length > 0 && <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <label><input type="checkbox" checked={todos} onChange={(event) => setSeleccion(event.target.checked ? estudiantes.map((estudiante) => estudiante.id) : [])} /> Seleccionar todos los de {semestre}</label>
        <button type="button" className="btn" disabled={!seleccionados.length || seleccionados.length > 5000} onClick={() => { setError(""); setConfirmando(true); }} style={{ padding: "9px 14px" }}>Retirar seleccionados ({seleccionados.length})</button>
        {seleccionados.length > 5000 && <span role="alert">Selecciona como máximo 5000 estudiantes por retiro.</span>}
      </div>}
      {[...NIVELES, ...(estudiantes.some((student) => !NIVELES.includes(student.nivel)) ? ["Otro nivel"] : [])].map((level) => {
        const students = estudiantes.filter((student) => level === "Otro nivel" ? !NIVELES.includes(student.nivel) : student.nivel === level);
        return <section key={level} aria-label={`Estudiantes ${level.toLowerCase()}`}>
          <h3 style={{ fontSize: 16, margin: "14px 0 6px" }}>{level}s ({students.length})</h3>
          {students.map((student) => <div key={student.id} style={{ display: "flex", gap: 10, alignItems: "center" }}>
            {puedeRetirar && <input type="checkbox" aria-label={`Seleccionar a ${student.n}`} checked={seleccion.includes(student.id)} onChange={(event) => setSeleccion((actual) => event.target.checked ? [...actual, student.id] : actual.filter((id) => id !== student.id))} />}
            <div style={{ flex: 1, minWidth: 0 }}><Item l={student.n[0]} t={student.n} s={`${student.m} · Doc. ${student.d}`} s2={`Programa: ${student.pr} · Datos completos`} tag={student.cv ? "Hoja enviada" : "Hoja pendiente"} hi={!!student.cv} /></div>
          </div>)}
          {!students.length && <div className="empty">No hay estudiantes cargados en este grupo.</div>}
        </section>;
      })}
    </Card>
    {confirmando && <div className="modal"><section className="mbox card formc" role="dialog" aria-modal="true" aria-labelledby="retirar-estudiantes-title">
      <h3 id="retirar-estudiantes-title">Confirmar retiro de {seleccionados.length} estudiante(s)</h3>
      <p>Se bloqueará su acceso en todos los semestres y se cerrarán sus sesiones. Sus hojas de vida y su historial se conservarán. Al cargarlos nuevamente en una lista, ingresarán con su cédula y deberán cambiar la contraseña otra vez.</p>
      <p>Algunos estudiantes pueden tener hojas de vida, postulaciones o seguimiento asociados.</p>
      <ul style={{ maxHeight: 180, overflowY: "auto", margin: 0 }}>{seleccionados.map((student) => <li key={student.id}>{student.n} · {student.d}</li>)}</ul>
      {error && <div role="alert" style={{ color: "#b42323" }}>{error}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
        <button type="button" className="btn" disabled={cargando} onClick={() => setConfirmando(false)} style={{ padding: "10px 18px", background: "var(--chip)", color: "var(--ink)" }}>Cancelar</button>
        <button type="button" className="btn" disabled={cargando || !seleccionados.length} onClick={retirar} style={{ padding: "10px 18px" }}>{cargando ? "Retirando..." : "Confirmar retiro"}</button>
      </div>
    </section></div>}
  </>;
}
const fechaPublicacionVisible = (fecha) => {
  const partes = typeof fecha === "string" && fecha.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : fecha;
};
const OfertaRows = ({ list, onEdit, onDelete, onToggleState, onRepublicar, puedeEditar = true }) =>
  list.length ? list.map((o) => (
    <Item
      key={o.id}
      l={o.c[0]}
      t={<span className="offer-title">{o.t}</span>}
      s={[o.c, o.ciu, `Prioridad ${o.p.toLowerCase()}`, fechaPublicacionVisible(o.w), o.segundosVigencia != null && ["Disponible", "Publicada", "Pausada"].includes(o.estado) ? `${o.estado === "Pausada" ? "Tiempo pausado" : "Vigencia restante"}: ${Math.ceil(o.segundosVigencia / 86400)} día(s)` : "", o.estado === "Cerrada" && o.motivoCierre ? `Cerrada por ${o.motivoCierre.toLowerCase()}` : ""].filter(Boolean).join(" · ")}
      tag={o.estado === "Pendiente de aprobación"
        ? "Esperando aprobación"
        : o.estado === "Disponible" || o.estado === "Publicada"
          ? "Aprobada"
          : o.estado}
      hi={o.estado === "Disponible" || o.estado === "Publicada"}
    >
      {puedeEditar && <span className="offeractions">
        {["Disponible", "Publicada", "Pausada"].includes(o.estado) && <button
          type="button"
          className="btn"
          style={{ padding: "7px 12px" }}
          onClick={() => onToggleState(o)}
        >
          {o.estado === "Pausada" ? "Reactivar" : "Pausar"}
        </button>}
        <button
          type="button"
          className="btn"
          style={{ padding: "7px 12px" }}
          onClick={() => onEdit(o)}
        >
          Editar
        </button>
        {o.estado === "Cerrada" && <button type="button" className="btn" style={{ padding: "7px 12px" }} onClick={() => onRepublicar(o)}>
          Volver a publicar
        </button>}
        <button
          type="button"
          className="btn"
          style={{ padding: "7px 12px", background: "#b42318", color: "#fff" }}
          onClick={() => onDelete(o)}
        >
          Eliminar
        </button>
      </span>}
    </Item>
  )) : <div className="empty">Aún no hay ofertas.</div>;
const News = () => (
  <Card h="Noticias y avisos">
    <ul className="news">
      <li><time>15 abr 2026</time>Inicio de la convocatoria 2026-2</li>
      <li><time>10 abr 2026</time>Taller de entrevistas laborales</li>
      <li><time>09 abr 2026</time>Nuevos lineamientos de prácticas</li>
    </ul>
  </Card>
);
const OfferDetailModal = ({ oferta, onClose, onApprove, onReject, puedeEditar }) => (
  <div className="modal">
    <section className="card mbox offer-detail" role="dialog" aria-modal="true" aria-label="Detalle de la oferta">
      <header className="resume-hero">
        <div className="resume-identity"><span className="resume-eyebrow">Oferta de práctica</span><h3>{oferta.titulo}</h3><p>{oferta.empresa} · {oferta.area}</p></div>
        <button className="btn resume-close" type="button" onClick={onClose}>Cerrar</button>
      </header>
      <div className="resume-body">
      <section className="resume-section"><h4 className="resume-heading">Información de la oferta</h4><div className="resume-details">
        {[["Perfil", oferta.perfil], ["Programa académico", oferta.programa_academico], ["Prioridad", oferta.prioridad], ["Cupos", oferta.cupos], ["Ciudad", oferta.ciudad], ["Experiencia", oferta.experiencia], ["Herramientas", oferta.herramientas], ["Género", oferta.genero], ["Fecha de inicio del contrato", oferta.fecha_inicio ? String(oferta.fecha_inicio).slice(0, 10) : ""], ["Contacto", oferta.contacto], ["Correo", oferta.correo_contacto]].map(([label, value]) => (
          <div className="resume-detail" key={label}><small>{label}</small><b>{value || "No informado"}</b></div>
        ))}
      </div></section>
      <section className="resume-section"><h4 className="resume-heading">Descripción</h4><div className="resume-entry">{oferta.descripcion || "Sin descripción."}</div></section>
      <section className="resume-section"><h4 className="resume-heading">Funciones</h4><div className="resume-entry">{oferta.funciones || "Sin funciones registradas."}</div></section>
      <div className="offer-form-buttons">
        {puedeEditar && ["Pendiente de aprobación", "Rechazada"].includes(oferta.estado) && <button className="btn" type="button" onClick={onApprove}>Aprobar y publicar</button>}
        {puedeEditar && ["Pendiente de aprobación", "Disponible", "Publicada", "Pausada"].includes(oferta.estado) && <button className="btn" type="button" style={{ background: "var(--chip)", color: "var(--ink)" }} onClick={onReject}>Rechazar</button>}
      </div>
      </div>
    </section>
  </div>
);
const ResumeDetailModal = ({ hoja, onClose, token }) => {
  const [fotoSrc, setFotoSrc] = useState(null);
  const [errorFoto, setErrorFoto] = useState(false);
  useEffect(() => {
    if (!hoja.tiene_foto || !hoja.foto_url || !token) return undefined;
    let activa = true;
    let temporalUrl = null;

    fetch(hoja.foto_url, { headers: { Authorization: "Bearer " + token } })
      .then(async (response) => {
        if (!response.ok) throw new Error("No fue posible cargar la foto.");
        const blob = await response.blob();
        temporalUrl = URL.createObjectURL(blob);
        if (activa) setFotoSrc(temporalUrl);
      })
      .catch(() => {
        if (activa) setErrorFoto(true);
      });

    return () => {
      activa = false;
      if (temporalUrl) URL.revokeObjectURL(temporalUrl);
    };
  }, [hoja.tiene_foto, hoja.foto_url, token]);
  const datos = (() => {
    try {
      return typeof hoja?.datos_formulario === "object"
        ? hoja.datos_formulario
        : JSON.parse(hoja?.datos_formulario || "{}");
    } catch {
      return {};
    }
  })();
  const general = datos.informacion_general || {};
  const perfil = datos.perfil_practicante || {};
  const rows = [
    ["Otros estudios", datos.otros_estudios, [["curso", "Curso"], ["institucion", "Institución"], ["anio_terminacion", "Año"]]],
    ["Experiencia laboral e investigativa", datos.experiencias, [["empresa", "Empresa"], ["cargo", "Cargo"], ["funciones", "Funciones"], ["tiempo_laborado", "Tiempo laborado"], ["jefe_inmediato", "Jefe inmediato"], ["telefono", "Teléfono"]]],
    ["Referencias laborales", datos.referencias_laborales, [["nombre", "Nombre"], ["entidad", "Entidad"], ["cargo", "Cargo"], ["telefono", "Teléfono"], ["email", "Correo electrónico"]]],
    ["Referencias personales", datos.referencias_personales, [["nombre", "Nombre"], ["parentesco", "Parentesco"], ["telefono", "Teléfono"]]],
    ["Idiomas", datos.idiomas, [["idioma", "Idioma"], ["lee", "Lee"], ["escribe", "Escribe"], ["habla", "Habla"]]],
  ];
  const nombre = `${general.nombres || ""} ${general.apellidos || ""}`.trim() || hoja.nombres || "Estudiante";
  const camposGenerales = [["Documento", general.documento], ["Fecha de nacimiento", general.fecha_nacimiento], ["Estado civil", general.estado_civil], ["Dirección", general.direccion], ["Teléfono", general.telefono], ["Celular", general.celular], ["Correo", general.correo], ["Programa", general.programa_academico]];
  const competencias = [["Competencias personales", perfil.competencias_personales], ["Competencias académicas", perfil.competencias_academicas], ["Competencias laborales", perfil.competencias_laborales]];
  return (
    <div className="modal">
      <section className="card mbox resume-modal" role="dialog" aria-modal="true" aria-label={`Hoja de vida de ${nombre}`}>
        <div className="resume-hero">
          <button className="btn resume-close" type="button" onClick={onClose}>Cerrar</button>
          {hoja.tiene_foto && fotoSrc
            ? <img className="resume-photo" src={fotoSrc} alt={`Foto de ${nombre}`} loading="lazy" />
            : <div className="resume-photo resume-avatar" aria-hidden="true">{nombre.charAt(0).toUpperCase()}</div>}
          <div className="resume-identity">
            <span className="resume-eyebrow">Hoja de vida institucional</span>
            <h3>{nombre}</h3>
            <p>{general.programa_academico || "Programa académico no informado"}</p>
            {errorFoto && <small>No fue posible cargar la foto.</small>}
          </div>
        </div>
        <div className="resume-body">
          <section className="resume-section">
            <h4 className="resume-heading">Información general</h4>
            <div className="resume-details">{camposGenerales.map(([label, value]) => (
              <div className="resume-detail" key={label}><small>{label}</small><b>{value || "No informado"}</b></div>
            ))}</div>
          </section>
          <section className="resume-section">
            <h4 className="resume-heading">Perfil del practicante</h4>
            <div className="resume-profile">{competencias.map(([label, value]) => (
              <div className="resume-detail" key={label}><small>{label}</small><p>{value || "No informado"}</p></div>
            ))}</div>
          </section>
          {rows.map(([title, items, fields]) => {
            const registros = Array.isArray(items) ? items.filter((item) => item && fields.some(([key]) => item[key])) : [];
            return <section className="resume-section" key={title}>
              <h4 className="resume-heading">{title}</h4>
              {registros.length ? registros.map((item, index) => (
                <div className="resume-entry" key={index}>
                  <div className="resume-details">{fields.filter(([key]) => item[key]).map(([key, label]) => (
                    <div className="resume-detail" key={key}><small>{label}</small><div className="resume-entry-value">{item[key]}</div></div>
                  ))}</div>
                </div>
              )) : <div className="empty">No informado</div>}
            </section>;
          })}
          <div className="resume-footer">Fecha de elaboración: {datos.fecha_elaboracion || "No informada"}</div>
          </div>
      </section>
    </div>
  );
};
const Chips = ({ opts, v, set }) => (
  <div className="chips" style={{ marginBottom: 10 }}>
    {opts.map((o) => <button key={o} className={o === v ? "on" : ""} onClick={() => set(o)}>{o}</button>)}
  </div>
);

/* ───────────── Banner (solo en Inicio) ───────────── */
const SLIDES = [
  { cls: "s1", h: <>Centralizamos la gestión de <em>prácticas profesionales</em></>, p: "Solicitudes, hojas de vida y trazabilidad en un solo lugar." },
  { cls: "s2", h: <>Conectamos talento con <em>oportunidades</em></>, p: "Registra tu empresa y publica tus ofertas de practicante." },
];
function Banner() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 4500);
    return () => clearInterval(t);
  }, [i]);
  const go = (x) => setI((x + SLIDES.length) % SLIDES.length);
  return (
    <section className="banner" aria-roledescription="carrusel" aria-label="Novedades">
      <div className="track" style={{ transform: `translateX(-${i * 100}%)` }}>
        {SLIDES.map((s) => (
          <div key={s.cls} className={`slide ${s.cls}`}><h2>{s.h}</h2><p>{s.p}</p></div>
        ))}
      </div>
      <button className="nav prev" onClick={() => go(i - 1)} aria-label="Anterior">‹</button>
      <button className="nav next" onClick={() => go(i + 1)} aria-label="Siguiente">›</button>
      <div className="dots">
        {SLIDES.map((s, x) => <button key={s.cls} className={x === i ? "on" : ""} onClick={() => go(x)} aria-label={`Imagen ${x + 1}`} />)}
      </div>
    </section>
  );
}

/* ───────────── Registro de empresa ───────────── */
/* ───────────── Registro de empresa ───────────── */
const EMPTY_REG = { nit: "", n: "", act: "", tel: "", web: "", dir: "", cn: "", cc: "", cm: "", ct: "", ced: "" };
const normalizarPaginaEmpresa = (valor) => {
  let web = valor.trim();
  if (!web) return "";
  if (!/^https?:\/\//i.test(web)) web = "https://" + web;
  if (web.length > 255) throw new Error("La página web no puede superar 255 caracteres.");
  try {
    const url = new URL(web);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".") || url.username || url.password) throw new Error();
  } catch {
    throw new Error("Escribe una página web válida, por ejemplo empresa.com.");
  }
  return web;
};

const confirmarPaginaEmpresa = async (web) => {
  if (!web) return true;
  let accesible = false;
  try {
    const response = await fetch(`${API_URL}/empresas/verificar-pagina-web`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pagina_web: web }),
    });
    const data = await leerRespuestaJson(response);
    if (!response.ok) throw new Error(data.error || "No fue posible verificar la página web.");
    accesible = data.accesible === true;
  } catch (error) {
    console.error("No fue posible verificar la página web:", error);
  }
  return accesible || window.confirm("No se pudo comprobar que la página web abra. Puede estar caída o bloquear la verificación. ¿Deseas guardar de todos modos?");
};

function RegistroEmpresa({ comps, onSubmit, onUpdate }) {
  const [f, setF] = useState(EMPTY_REG);
  const [error, setError] = useState("");
  const [updateOpen, setUpdateOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const guardandoRef = useRef(false);

  const cancelUpdate = () => {
    setEditingCompany(null);
    setF(EMPTY_REG);
    setError("");
  };

  const saveUpdate = async () => {
    if (!editingCompany) return;

    const nit = f.nit.replace(/[^\d-]/g, "");
    const obligatorios = {
      "NIT": nit,
      "Razón social": f.n,
      "Actividad económica": f.act,
      "Teléfono de la empresa": f.tel,
      "Dirección": f.dir,
      "Nombre del contacto": f.cn,
      "Cargo del contacto": f.cc,
      "Teléfono del contacto": f.ct,
    };
    const faltantes = Object.entries(obligatorios)
      .filter(([, valor]) => !String(valor ?? "").trim())
      .map(([nombre]) => nombre);
    if (faltantes.length) {
      return setError(`Completa los siguientes campos: ${faltantes.join(", ")}.`);
    }
    const limites = [
      ["Razón social", f.n, 2, 150],
      ["Actividad económica", f.act, 3, 150],
      ["Dirección", f.dir, 5, 200],
      ["Nombre del contacto", f.cn, 3, 120],
      ["Cargo del contacto", f.cc, 2, 70],
    ];
    const fueraDeLimite = limites.find(([, valor, minimo, maximo]) => valor.trim().length < minimo || valor.trim().length > maximo);
    if (fueraDeLimite) {
      return setError(`${fueraDeLimite[0]} debe tener entre ${fueraDeLimite[2]} y ${fueraDeLimite[3]} caracteres.`);
    }
    if (/\p{N}/u.test(f.cn) || /\p{N}/u.test(f.cc)) return setError("El nombre y el cargo del contacto no pueden contener números.");
    const telefono = normalizarTelefono(f.tel);
    const telefonoContacto = normalizarTelefono(f.ct);
    if (!telefono || !telefonoContacto) return setError("Los teléfonos deben tener entre 7 y 10 dígitos.");

    if (guardandoRef.current) return;
    guardandoRef.current = true;
    setGuardando(true);
    try {
      const web = normalizarPaginaEmpresa(f.web);
      if (!await confirmarPaginaEmpresa(web)) return;
      await onUpdate({
        id: editingCompany.id,
        updateToken: editingCompany.updateToken,
        nit,
        n: f.n.trim(),
        act: f.act.trim(),
        tel: telefono,
        web,
        dir: f.dir.trim(),
        c1: {
          n: f.cn.trim(),
          c: f.cc.trim(),
          m: f.cm.trim(),
          t: telefonoContacto,
        },
      });
      cancelUpdate();
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  };
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const submit = async (event) => {
    event?.preventDefault();
    const nit = normalizarNit(f.nit);
    const ced = f.ced;
    const camposObligatorios = [
      ["NIT", f.nit], ["Razón social", f.n], ["Actividad económica", f.act],
      ["Teléfono de la empresa", f.tel], ["Dirección", f.dir],
      ["Nombre del contacto", f.cn], ["Cargo del contacto", f.cc],
      ["Correo electrónico", f.cm], ["Teléfono del contacto", f.ct], ["Cédula", ced],
    ];
    const faltantes = camposObligatorios.filter(([, value]) => !String(value).trim()).map(([label]) => label);
    if (faltantes.length) return setError(`Completa los siguientes campos: ${faltantes.join(", ")}.`);
    if (!nit) return setError("El NIT debe tener entre 1 y 10 números; el guion es opcional.");
    const limites = [
      ["Razón social", f.n, 2, 150],
      ["Actividad económica", f.act, 3, 150],
      ["Dirección", f.dir, 5, 200],
      ["Nombre del contacto", f.cn, 3, 120],
      ["Cargo del contacto", f.cc, 2, 70],
    ];
    const fueraDeLimite = limites.find(([, valor, minimo, maximo]) => valor.trim().length < minimo || valor.trim().length > maximo);
    if (fueraDeLimite) {
      return setError(`${fueraDeLimite[0]} debe tener entre ${fueraDeLimite[2]} y ${fueraDeLimite[3]} caracteres.`);
    }
    if (/\p{N}/u.test(f.cn) || /\p{N}/u.test(f.cc)) return setError("El nombre y el cargo del contacto no pueden contener números.");
    if (f.cm.trim().length < 5 || f.cm.trim().length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.cm.trim())) return setError("Escribe un correo válido de entre 5 y 150 caracteres.");
    if (!/^\d{5,10}$/.test(ced)) return setError("La cédula debe tener entre 5 y 10 números.");
    const telefono = normalizarTelefono(f.tel);
    const telefonoContacto = normalizarTelefono(f.ct);
    if (!telefono || !telefonoContacto) return setError("Los teléfonos deben tener entre 7 y 10 dígitos.");
    if (comps.some((c) => c.nit.replace(/\D/g, "") === nit.replace(/\D/g, ""))) return setError("Ya hay una empresa registrada con ese NIT.");
    if (guardandoRef.current) return;
    guardandoRef.current = true;
    setGuardando(true);
    try {
      const web = normalizarPaginaEmpresa(f.web);
      if (!await confirmarPaginaEmpresa(web)) return;
      await onSubmit({ nit, n: f.n.trim(), act: f.act.trim(), tel: telefono, dir: f.dir.trim(), web, c1: { n: f.cn.trim(), c: f.cc.trim(), m: f.cm.trim(), t: telefonoContacto }, mail: f.cm.trim(), ced });
      setF(EMPTY_REG);
      setError("");
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  };
  const p = { f, set };
  return (
    <>
      <Card h="Registro de Empresa" cls="formc company-registration">
      <Err m={error} />
      <datalist id="dl_act">{ACT.map((a) => <option key={a} value={a.toUpperCase()} />)}</datalist>
      <form onSubmit={editingCompany ? (event) => { event.preventDefault(); saveUpdate(); } : submit}>
      <div className="regcols">
        <Sec n={1} t="Datos de la empresa" s="Completa los datos de la empresa.">
          <Txt {...p} k="nit" label="NIT" req disabled={Boolean(editingCompany)} minLength={1} maxLength={11} ph="900123456-8" hint="Ingresa el NIT con o sin guion, por ejemplo 900123456-8. No se verifica el dígito de control." />
          <Txt {...p} k="n" label="Razón social" req up minLength={2} maxLength={150} ph="NOMBRE LEGAL DE LA EMPRESA" />
          <Txt {...p} k="act" label="Actividad económica" req up minLength={3} maxLength={150} list="dl_act" ph="ELIGE O ESCRIBE" />
          <Txt {...p} k="tel" label="Teléfono" req maxDigits={10} minLength={7} ph="6040000000" />
          <Txt {...p} k="web" label="Página web" opt minLength={3} maxLength={255} ph="https://www.empresa.com" />
          <Txt {...p} k="dir" label="Dirección" req up minLength={5} maxLength={200} ph="CALLE 10 # 20-30" />
        </Sec>
        <Sec n={2} t="Contacto" s="Persona que atenderá a coordinación.">
          <Txt {...p} k="cn" label="Nombre completo" req up sinNumeros minLength={3} maxLength={120} />
          <Txt {...p} k="cc" label="Cargo" req up sinNumeros minLength={2} maxLength={70} />
          <Txt {...p} k="cm" label="Correo electrónico" req type="email" minLength={5} maxLength={150} disabled={Boolean(editingCompany)} ph="nombre@empresa.com" />
          <Txt {...p} k="ct" label="celular" req maxDigits={10} minLength={7} />
          {!editingCompany && <Txt {...p} k="ced" label="Cédula" req maxDigits={10} minLength={5} maxLength={10} ph="SOLO NÚMEROS" />}
          <Txt {...p} label="Fecha de registro" disabled value={hoy()} />
        </Sec>
      </div>
      <div className="regbtn">
        {editingCompany ? (
          <>
            <button type="submit" className="btn" disabled={guardando}>
              {guardando ? "Verificando..." : "Guardar cambios"}
            </button>
            <button type="button" className="btn" style={{ background: "var(--chip)", color: "var(--green2)" }} onClick={cancelUpdate}>
              Cancelar
            </button>
          </>
        ) : (
          <>
            <button type="submit" className="btn" disabled={guardando}>
              {guardando ? "Verificando..." : "Registrar empresa"}
            </button>
            <button
              type="button"
              className="btn"
              style={{ background: "var(--chip)", color: "var(--green2)" }}
              onClick={() => setUpdateOpen(true)}
            >
              Actualizar empresa
            </button>
            <button
              type="button"
              className="btn"
              style={{ background: "var(--chip)", color: "var(--ink)" }}
              onClick={() => {
                setF({ ...EMPTY_REG });
                setError("");
              }}
            >
              Limpiar
            </button>
          </>
        )}
      </div>
      </form>

         </Card>

      {updateOpen && (
        <ActualizacionEmpresaModal
          onSuccess={(data) => {
            setEditingCompany({ id: data.id_empresa, updateToken: data.updateToken });
            setF({
              nit: data.nit ? String(data.nit) : "",
              n: data.razon_social ? String(data.razon_social) : "",
              act: data.sector ? String(data.sector) : "",
              tel: data.telefono ? String(data.telefono) : "",
              web: data.pagina_web ? String(data.pagina_web) : "",
              dir: data.direccion ? String(data.direccion) : "",
              cn: data.contacto ? String(data.contacto) : "",
              cc: data.cargo_contacto ? String(data.cargo_contacto) : "",
              cm: data.correo_contacto ? String(data.correo_contacto) : (data.correo ? String(data.correo) : ""),
              ct: data.telefono_contacto ? String(data.telefono_contacto) : "",
              ced: "",
            });
            setUpdateOpen(false);
          }}
          onClose={() => setUpdateOpen(false)}
        />
      )}
    </>
  );
}

function ActualizarEmpresa({ company, onSubmit, onCancel }) {
  const [f, setF] = useState({
    n: company.n || "",
    act: company.act || "",
    tel: company.tel || "",
    web: company.web || "",
    dir: company.dir || "",
    cn: company.c1?.n || "",
    cc: company.c1?.c || "",
    ct: company.c1?.t || "",
  });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const guardandoRef = useRef(false);

  const set = (key, value) =>
    setF((previous) => ({ ...previous, [key]: value }));

  const submit = async () => {
    if ([f.n, f.act, f.tel, f.dir, f.cn, f.cc, f.ct]
      .some((value) => !String(value).trim())) {
      return setError("Completa los campos obligatorios (*).");
    }
    const limites = [
      ["Razón social", f.n, 2, 150],
      ["Actividad económica", f.act, 3, 150],
      ["Dirección", f.dir, 5, 200],
      ["Nombre completo", f.cn, 3, 120],
      ["Cargo", f.cc, 2, 70],
    ];
    const fueraDeLimite = limites.find(([, value, min, max]) => value.trim().length < min || value.trim().length > max);
    if (fueraDeLimite) {
      return setError(`${fueraDeLimite[0]} debe tener entre ${fueraDeLimite[2]} y ${fueraDeLimite[3]} caracteres.`);
    }
    if (/\p{N}/u.test(f.cn) || /\p{N}/u.test(f.cc)) return setError("El nombre y el cargo del contacto no pueden contener números.");
    const telefono = normalizarTelefono(f.tel);
    const telefonoContacto = normalizarTelefono(f.ct);
    if (!telefono || !telefonoContacto) return setError("Los teléfonos deben tener entre 7 y 10 dígitos.");

    if (guardandoRef.current) return;
    guardandoRef.current = true;
    setGuardando(true);
    try {
      const web = normalizarPaginaEmpresa(f.web);
      if (!await confirmarPaginaEmpresa(web)) return;
      await onSubmit({
        id: company.id,
        updateToken: company.updateToken,
        n: f.n.trim(),
        act: f.act.trim(),
        tel: telefono,
        web,
        dir: f.dir.trim(),
        c1: {
          n: f.cn.trim(),
          c: f.cc.trim(),
          m: company.c1.m,
          t: telefonoContacto,
        },
      });
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  };

  const p = { f, set };

  return (
    <Card h="Actualizar empresa" cls="formc">
      <Err m={error} />
      <datalist id="dl_act_update">
        {ACT.map((activity) => (
          <option key={activity} value={activity.toUpperCase()} />
        ))}
      </datalist>

      <div className="regcols">
        <Sec n={1} t="Datos de la empresa" s="El NIT se mantiene como identificador de la empresa.">
          <Txt label="NIT" disabled value={company.nit} />
          <Txt {...p} k="n" label="Razón social" req up minLength={2} maxLength={150} hint="Entre 2 y 150 caracteres." />
          <Txt {...p} k="act" label="Actividad económica" req up list="dl_act_update" minLength={3} maxLength={150} hint="Entre 3 y 150 caracteres." />
          <Txt {...p} k="tel" label="Teléfono" req maxDigits={10} minLength={7} hint="Solo números, entre 7 y 10 dígitos, sin indicativo de país." />
          <Txt {...p} k="web" label="Página web" opt minLength={3} maxLength={255} ph="https://www.empresa.com" hint="Opcional; máximo 255 caracteres." />
          <Txt {...p} k="dir" label="Dirección" req up minLength={5} maxLength={200} hint="Entre 5 y 200 caracteres." />
        </Sec>

        <Sec n={2} t="Contacto" s="Puedes actualizar los datos editables del contacto.">
          <Txt {...p} k="cn" label="Nombre completo" req up sinNumeros minLength={3} maxLength={120} hint="Entre 3 y 120 caracteres, sin números." />
          <Txt {...p} k="cc" label="Cargo" req up sinNumeros minLength={2} maxLength={70} hint="Entre 2 y 70 caracteres, sin números." />
          <Txt label="Correo electrónico" disabled value={company.c1?.m || ""} />
          <Txt {...p} k="ct" label="celular" req maxDigits={10} minLength={7} hint="Solo números, entre 7 y 10 dígitos, sin indicativo de país." />
        </Sec>
      </div>

      <div className="regbtn" style={{ width: "min(430px, 100%)", maxWidth: "none", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn" onClick={submit} disabled={guardando}>
          {guardando ? "Verificando..." : "Guardar cambios"}
        </button>
        <button type="button" className="btn" style={{ background: "var(--chip)", color: "var(--green2)" }} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </Card>
  );
}

function ActualizarEmpresaVerificada({ company, onSubmit, onCancel }) {
  const [verificada, setVerificada] = useState(null);
  const [error, setError] = useState("");

  if (!verificada) return (
    <ActualizacionEmpresaModal
      errorExterno={error}
      onClose={onCancel}
      onSuccess={(data) => {
        if (String(data.id_empresa) !== String(company.id)) {
          setError("El dato ingresado no corresponde a la empresa de tu sesión.");
          return;
        }
        setVerificada({
          id: data.id_empresa,
          nit: data.nit,
          n: data.razon_social,
          act: data.sector,
          tel: data.telefono,
          web: data.pagina_web,
          dir: data.direccion,
          c1: { n: data.contacto, c: data.cargo_contacto, m: data.correo_contacto || data.correo, t: data.telefono_contacto },
          updateToken: data.updateToken,
        });
      }}
    />
  );
  return <ActualizarEmpresa company={verificada} onSubmit={onSubmit} onCancel={onCancel} />;
}

/* ───────────── Crear oferta ───────────── */
function CrearOferta({ staff, guest, hab, onSubmit, goRegistro, editingOffer, onCancelEdit }) {
  const [fechaModificada, setFechaModificada] = useState(false);
  const [f, setF] = useState(() => ({
    emp: editingOffer?.c || "",
    prog: editingOffer ? (PROGO.includes(editingOffer.pg) ? editingOffer.pg : "") : PROGRAMA_PREDETERMINADO,
    perfil: editingOffer?.perfil || "",
    perfilOtro: "",
    cant: editingOffer ? String(editingOffer.cupos ?? "") : "1",
    ciu: editingOffer ? editingOffer.ciu || "" : "Medellín",
    p: editingOffer ? editingOffer.p || "" : "Normal",
    d: editingOffer?.d || "",
    experiencia: editingOffer ? editingOffer.experiencia || "" : "No se requiere",
    herramientas: editingOffer ? editingOffer.herramientas || "" : "No se requiere",
    genero: editingOffer?.genero || "No aplica",
    inicio: editingOffer ? editingOffer.inicio || "" : fechaInicioPredeterminada(),
  }));
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const set = (k, v) => {
    if (k === "inicio") setFechaModificada(true);
    setF((x) => ({ ...x, [k]: v }));
  };
  const limpiar = () => {
    if (editingOffer && !window.confirm("¿Limpiar todos los campos? Los cambios no guardados se perderán.")) return;
    setF({
      emp: editingOffer?.c || "",
      prog: editingOffer && editingOffer.pg === "Cualquier programa" ? "Cualquier programa" : PROGRAMA_PREDETERMINADO,
      perfil: "",
      perfilOtro: "",
      cant: editingOffer ? String(editingOffer.cupos ?? "") : "1",
      ciu: editingOffer ? editingOffer.ciu || "" : "Medellín",
      p: "Normal",
      d: "",
      experiencia: "No se requiere",
      herramientas: "No se requiere",
      genero: "No aplica",
      inicio: fechaInicioPredeterminada(),
    });
    setFechaModificada(false);
    setError("");
  };
  const submit = () => {
    const c = staff ? f.emp || hab[0]?.n : null;
    const perfil = f.perfil === "Otro perfil" ? f.perfilOtro.trim() : f.perfil;
    if (!perfil || !(PROG.includes(f.prog) || (editingOffer?.pg === "Cualquier programa" && f.prog === "Cualquier programa")) || !f.p || (staff && !c)) return setError("Completa los campos obligatorios y selecciona sus opciones.");
    if (perfil.length < 3 || perfil.length > 100) return setError("El perfil solicitado debe tener entre 3 y 100 caracteres.");
    if (f.perfil === "Otro perfil" && (f.perfilOtro.trim().length < 3 || f.perfilOtro.trim().length > 100)) {
      return setError("El perfil personalizado debe tener entre 3 y 100 caracteres.");
    }
    if ((!editingOffer || f.cant) && (!/^\d+$/.test(f.cant) || !Number.isSafeInteger(Number(f.cant)) || Number(f.cant) < 1 || Number(f.cant) > 2147483647)) {
      return setError("La cantidad de practicantes debe ser un número entero positivo.");
    }
    if ((!editingOffer || f.ciu) && (f.ciu.trim().length < 2 || f.ciu.trim().length > 100)) return setError("La ciudad debe tener entre 2 y 100 caracteres.");
    if ((!editingOffer || f.inicio) && !fechaISOValida(f.inicio)) return setError("Indica una fecha de inicio válida en formato AAAA-MM-DD.");
    if (f.inicio && f.inicio < fechaHoyColombia() && f.inicio !== editingOffer?.inicio) return setError("La fecha de inicio del contrato no puede estar en el pasado.");
    if (f.d.trim() && (f.d.trim().length < 3 || f.d.trim().length > 3000)) return setError("La descripción debe tener entre 3 y 3000 caracteres.");
    if (f.experiencia.trim() && (f.experiencia.trim().length < 2 || f.experiencia.trim().length > 150)) return setError("La experiencia requerida debe tener entre 2 y 150 caracteres.");
    if (f.herramientas.trim() && (f.herramientas.trim().length < 2 || f.herramientas.trim().length > 255)) return setError("Las herramientas deben tener entre 2 y 255 caracteres.");
    if (!["Normal", "Alta", "Baja"].includes(f.p)) return setError("Selecciona una prioridad válida.");
    setError("");
    if (!editingOffer) {
      setConfirming(true);
      return;
    }
    guardarOferta(c, perfil);
  };
  const guardarOferta = async (c, perfil) => {
    setSubmitting(true);
    try {
      await onSubmit({ c, t: perfil, perfil, d: f.d.trim() || "Sin descripción.", funciones: f.d.trim(), experiencia: f.experiencia.trim(), herramientas: f.herramientas.trim(), genero: f.genero, inicio: !editingOffer && !fechaModificada ? fechaInicioPredeterminada() : f.inicio, pg: f.prog, p: f.p, ciu: f.ciu.trim(), cant: f.cant });
      setF((x) => ({ ...x, perfil: "", perfilOtro: "", cant: "1", ciu: "Medellín", p: "Normal", d: "", experiencia: "No se requiere", herramientas: "No se requiere", genero: "No aplica", inicio: fechaInicioPredeterminada() }));
      setFechaModificada(false);
      setError("");
      setConfirming(false);
    } catch (submitError) {
      setError(submitError.message);
      setConfirming(false);
    } finally {
      setSubmitting(false);
    }
  };
  const p = { f, set };
  return (
      <Card h={editingOffer ? "Editar oferta de práctica" : "Ofertas de práctica"} cls="formc">
      {!editingOffer && <p style={{ color: "#b42318", margin: "0 0 12px" }}>Una vez aprobada, la oferta estará disponible durante 15 días. El plazo se detiene si la pausas.</p>}
      <Err m={error} />
      {editingOffer && !PROGO.includes(editingOffer.pg) && <div className="ok err">El programa anterior de esta oferta no está en la lista actual. Selecciona un programa admitido para guardar los cambios.</div>}
      {staff && (
        <p style={{ margin: "0 0 12px", color: "#5b6760" }}>
          {guest ? <>Inicia sesión para consultar las empresas autorizadas y publicar la oferta.</> : <>Solo aparecen empresas ya registradas y activas. ¿No está? <a href="#" style={{ color: "#b88a12", fontWeight: 600 }} onClick={(e) => { e.preventDefault(); goRegistro(); }}>Regístrala primero</a>.</>}
        </p>
      )}
      <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <div className="frm">
        {staff && <Sel {...p} k="emp" label="Empresa" req ph="SELECCIONE…" opts={hab.map((c) => c.n)} />}
        <Sel {...p} k="perfil" label="Perfil solicitado" req ph="SELECCIONE…" opts={["Programador", "Documentador", "Pruebas de software", "Mantenimiento y soporte", "Otro perfil"]} />
        {f.perfil === "Otro perfil" && <Txt {...p} k="perfilOtro" label="Escriba el perfil solicitado" req up minLength={3} maxLength={100} ph="EJEMPLO: ANALISTA DE DATOS" hint="Entre 3 y 100 caracteres." />}
        <Sel {...p} k="prog" label="Programa académico" req ph="SELECCIONE…" opts={editingOffer?.pg === "Cualquier programa" ? PROGO : PROG} />
        <Field label="Cantidad de practicantes" hint={editingOffer ? "Valor registrado en la oferta." : "Cada oferta corresponde a un practicante."}>
          <input value={f.cant || "Sin registrar"} readOnly />
        </Field>
        <div className="ok" style={{ gridColumn: "1/-1", margin: 0 }}>
          <b>Duración de la práctica:</b> 6 meses, según la modalidad institucional de contrato de aprendizaje.
        </div>
        <Field label="Ciudad" hint={editingOffer ? "Ciudad registrada en la oferta." : "Las ofertas nuevas corresponden a Medellín."}>
          <input value={f.ciu || "Sin registrar"} readOnly />
        </Field>
        <Txt {...p} k="inicio" label="Fecha de inicio del contrato" type="date" min={editingOffer?.inicio && editingOffer.inicio < fechaHoyColombia() ? editingOffer.inicio : fechaHoyColombia()} req={!editingOffer} />
        <label className="f" style={{ gridColumn: "1/-1" }}>
          <span>Descripción de funciones del cargo<span className="op"> (opcional)</span></span>
          <textarea rows={3} minLength={3} maxLength={3000} value={f.d} onChange={(e) => set("d", e.target.value)} />
          <small className="hp">Entre 3 y 3000 caracteres si la diligencias.</small>
        </label>
        <Txt {...p} k="experiencia" label="Experiencia requerida" opt minLength={2} maxLength={150} />
        <Txt {...p} k="herramientas" label="Herramientas específicas" opt minLength={2} maxLength={255} />
        <Sel {...p} k="genero" label="Preferencia de género" ph="SELECCIONE…" opts={["No aplica", "Mujer", "Hombre"]} />
        <Sel {...p} k="p" label="Prioridad" req ph="SELECCIONE…" opts={["Normal", "Alta", "Baja"]} />
      </div>
      <p className="offer-form-buttons">
  <button type="submit" className="btn" style={{ padding: "10px 18px" }} disabled={submitting}>
    {editingOffer ? "Guardar cambios" : "Publicar oferta"}
  </button>
  <button type="button" className="btn" style={{ padding: "10px 18px", background: "var(--chip)", color: "var(--ink)" }} onClick={limpiar} disabled={submitting}>
    Limpiar
  </button>
  {editingOffer && (
    <button
      type="button"
      className="btn"
      style={{ padding: "10px 18px", background: "var(--chip)", color: "var(--ink)" }}
      onClick={onCancelEdit}
    >
      Cancelar
    </button>
  )}
</p>
      {confirming && (
        <ConfirmDialog
          title="Confirmar creación de oferta"
          message="¿Deseas enviar esta oferta a Coordinación para su revisión? La empresa podrá consultar el estado desde «Mis ofertas»."
          confirmLabel={submitting ? "Enviando..." : "Confirmar oferta"}
          onConfirm={() => {
            if (submitting) return;
            const c = staff ? f.emp || hab[0]?.n : null;
            const perfil = f.perfil === "Otro perfil" ? f.perfilOtro.trim() : f.perfil;
            guardarOferta(c, perfil);
          }}
          onCancel={() => {
            if (!submitting) setConfirming(false);
          }}
        />
      )}
      </form>
    </Card>
  );
}

/* ───────────── Hoja de vida (estudiante) ───────────── */
function HojaForm({ usuario, onSubmit, initialData, editing = false, onCancel }) {
  const emptyForm = {
    informacion_general: {
      nombres: "",
      apellidos: "",
      documento: usuario.documento || "",
      fecha_nacimiento: "",
      estado_civil: "",
      direccion: "",
      telefono: "",
      celular: "",
      correo: usuario.correo,
      programa_academico: usuario.programa || "",
    },
    perfil_practicante: {
      competencias_personales: "",
      competencias_academicas: "",
      competencias_laborales: "",
    },
    otros_estudios: Array.from({ length: 3 }, () => ({ curso: "", institucion: "", anio_terminacion: "" })),
    experiencias: Array.from({ length: 2 }, () => ({
      empresa: "", cargo: "", funciones: "", tiempo_laborado: "", jefe_inmediato: "", telefono: "",
    })),
    referencias_laborales: Array.from({ length: 2 }, () => ({
      nombre: "", entidad: "", cargo: "", telefono: "", email: "",
    })),
    referencias_personales: Array.from({ length: 2 }, () => ({ nombre: "", parentesco: "", telefono: "" })),
    idiomas: Array.from({ length: 2 }, () => ({ idioma: "", lee: "", escribe: "", habla: "" })),
    fecha_elaboracion: new Date().toISOString().slice(0, 10),
  };
  const [f, setF] = useState(() => {
    if (!initialData) return emptyForm;
    return {
      ...emptyForm,
      ...initialData,
      informacion_general: { ...emptyForm.informacion_general, ...initialData.informacion_general },
      perfil_practicante: { ...emptyForm.perfil_practicante, ...initialData.perfil_practicante },
    };
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [foto, setFoto] = useState(null);
  const [fotoInputKey, setFotoInputKey] = useState(0);
  const [fotoSrc, setFotoSrc] = useState(null);
  const [verFoto, setVerFoto] = useState(false);
  const fotoGuardada = editing && initialData?.tiene_foto ? initialData.foto_url : null;
  useEffect(() => {
    let activa = true;
    let temporalUrl = null;
    const mostrar = (url) => { if (activa) setFotoSrc(url); };
    if (foto) {
      temporalUrl = URL.createObjectURL(foto);
      mostrar(temporalUrl);
    } else if (fotoGuardada && usuario?.token) {
      fetch(fotoGuardada, { headers: { Authorization: "Bearer " + usuario.token } })
        .then(async (response) => {
          if (!response.ok) throw new Error("sin foto");
          temporalUrl = URL.createObjectURL(await response.blob());
          mostrar(temporalUrl);
        })
        .catch(() => mostrar(null));
    } else {
      mostrar(null);
    }
    return () => {
      activa = false;
      if (temporalUrl) URL.revokeObjectURL(temporalUrl);
    };
  }, [foto, fotoGuardada, usuario?.token]);
  const setGeneral = (key, value) => setF((current) => ({
    ...current,
    informacion_general: { ...current.informacion_general, [key]: ["nombres", "apellidos"].includes(key) ? value.replace(/\p{N}/gu, "") : value },
  }));
  const setProfile = (key, value) => setF((current) => ({
    ...current,
    perfil_practicante: { ...current.perfil_practicante, [key]: value },
  }));
  const camposSinNumeros = {
    experiencias: ["cargo", "jefe_inmediato"],
    referencias_laborales: ["nombre", "cargo"],
    referencias_personales: ["nombre", "parentesco"],
    idiomas: ["idioma"],
  };
  const setRow = (section, index, key, value) => setF((current) => ({
    ...current,
    [section]: current[section].map((row, rowIndex) => (
      rowIndex === index ? { ...row, [key]: camposSinNumeros[section]?.includes(key) ? value.replace(/\p{N}/gu, "") : value } : row
    )),
  }));
  const telefonoProps = (valor, cambiar) => ({
    inputMode: "tel",
    maxLength: 10,
    value: valor,
    onChange: (event) => cambiar(soloTelefono(event.target.value)),
    onPaste: (event) => {
      event.preventDefault();
      const input = event.currentTarget;
      const pegado = event.clipboardData.getData("text");
      const texto = insertarTexto(input.value, input.selectionStart, input.selectionEnd, pegado);
      cambiar(soloTelefono(texto));
    },
  });
  const limpiar = () => {
    if (editing && !window.confirm("¿Limpiar todos los campos? Los cambios no guardados se perderán.")) return;
    setF(emptyForm);
    setFoto(null);
    setFotoInputKey((key) => key + 1);
    setError("");
  };
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    const camposTexto = [
      ["Nombres", f.informacion_general.nombres, 2, 100],
      ["Apellidos", f.informacion_general.apellidos, 2, 100],
      ["Dirección", f.informacion_general.direccion, 5, 200],
      ["Competencias personales", f.perfil_practicante.competencias_personales, 3, 3000],
      ["Competencias académicas", f.perfil_practicante.competencias_academicas, 3, 3000],
      ["Competencias laborales", f.perfil_practicante.competencias_laborales, 3, 3000],
    ];
    const camposOpcionales = [
      ...f.otros_estudios.flatMap((row, index) => [
        [`Curso ${index + 1}`, row.curso, 2, 150],
        [`Institución del curso ${index + 1}`, row.institucion, 2, 150],
      ]),
      ...f.experiencias.flatMap((row, index) => [
        [`Empresa de experiencia ${index + 1}`, row.empresa, 2, 150],
        [`Cargo de experiencia ${index + 1}`, row.cargo, 2, 100],
        [`Funciones de experiencia ${index + 1}`, row.funciones, 3, 2000],
        [`Tiempo laborado ${index + 1}`, row.tiempo_laborado, 2, 50],
        [`Jefe inmediato ${index + 1}`, row.jefe_inmediato, 2, 100],
      ]),
      ...f.referencias_laborales.flatMap((row, index) => [
        [`Nombre de referencia laboral ${index + 1}`, row.nombre, 2, 150],
        [`Entidad de referencia laboral ${index + 1}`, row.entidad, 2, 150],
        [`Cargo de referencia laboral ${index + 1}`, row.cargo, 2, 100],
      ]),
      ...f.referencias_personales.flatMap((row, index) => [
        [`Nombre de referencia personal ${index + 1}`, row.nombre, 2, 150],
        [`Parentesco de referencia personal ${index + 1}`, row.parentesco, 2, 50],
      ]),
      ...f.idiomas.map((row, index) => [`Idioma ${index + 1}`, row.idioma, 2, 50]),
    ];
    const invalido = [...camposTexto, ...camposOpcionales].find(([, value, min, max]) => {
      const trimmed = value.trim();
      return trimmed && (trimmed.length < min || trimmed.length > max);
    });
    if (invalido) {
      setError(`${invalido[0]} debe tener entre ${invalido[2]} y ${invalido[3]} caracteres.`);
      return;
    }
    if (!f.informacion_general.nombres.trim() || !f.informacion_general.apellidos.trim() || !f.informacion_general.direccion.trim()) {
      setError("Completa los nombres, apellidos y dirección.");
      return;
    }
    const camposPersonales = [
      f.informacion_general.nombres, f.informacion_general.apellidos,
      ...f.experiencias.flatMap((row) => [row.cargo, row.jefe_inmediato]),
      ...f.referencias_laborales.flatMap((row) => [row.nombre, row.cargo]),
      ...f.referencias_personales.flatMap((row) => [row.nombre, row.parentesco]),
      ...f.idiomas.map((row) => row.idioma),
    ];
    if (camposPersonales.some((valor) => /\p{N}/u.test(valor))) {
      setError("Los nombres, cargos, parentescos e idiomas no pueden contener números.");
      return;
    }
    if (!/^\d{1,10}$/.test(f.informacion_general.documento)) {
      setError("La cédula debe contener solo números y máximo 10 dígitos.");
      return;
    }
    if (f.informacion_general.correo.length < 5 || f.informacion_general.correo.length > 150
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.informacion_general.correo)) {
      setError("El correo electrónico debe ser válido y tener entre 5 y 150 caracteres.");
      return;
    }
    const nacimiento = f.informacion_general.fecha_nacimiento;
    if (nacimiento < "1940-01-01" || nacimiento > new Date().toISOString().slice(0, 10)) {
      setError("La fecha de nacimiento debe estar entre 1940 y hoy.");
      return;
    }
    if (f.otros_estudios.some((row) => row.anio_terminacion && !/^\d{4}$/.test(row.anio_terminacion))) {
      setError("El año de terminación debe tener 4 dígitos.");
      return;
    }
    const emailsReferencias = f.referencias_laborales.map((row) => row.email.trim()).filter(Boolean);
    if (emailsReferencias.some((email) => email.length < 5 || email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      setError("Cada correo de referencia debe ser válido y tener entre 5 y 150 caracteres.");
      return;
    }
    if (f.idiomas.some((row) => [row.lee, row.escribe, row.habla].some((grade) => grade && !["E", "B", "R"].includes(grade)))) {
      setError("Selecciona un nivel de idioma válido: excelente, bueno o regular.");
      return;
    }
    if (!normalizarTelefono(f.informacion_general.celular)
      || (f.informacion_general.telefono && !normalizarTelefono(f.informacion_general.telefono))
      || [...f.experiencias, ...f.referencias_laborales, ...f.referencias_personales]
        .some((row) => row.telefono && !normalizarTelefono(row.telefono))) {
      setError("Cada teléfono debe tener entre 7 y 10 dígitos.");
      return;
    }
    setLoading(true);
    try {
      await onSubmit(f, foto);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <form onSubmit={submit}>
      <Card h={editing ? "Editar hoja de vida institucional" : "Hoja de vida institucional"} cls="formc">
      <Err m={error} />
        <p style={{ margin: "0 0 12px", color: "#5b6760" }}>
          Diligencia las secciones del formato institucional. El nombre de usuario, documento, correo y programa se relacionan con la lista de clase.
        </p>
        <section className="card" style={{ marginBottom: 14 }}>
          <div className="sh"><h4>Información general</h4></div>
          <div className="frm">
            <Field label="Nombres" req hint="Entre 2 y 100 caracteres, sin números."><input required minLength={2} maxLength={100} value={f.informacion_general.nombres} onChange={(e) => setGeneral("nombres", e.target.value)} /></Field>
            <Field label="Apellidos" req hint="Entre 2 y 100 caracteres, sin números."><input required minLength={2} maxLength={100} value={f.informacion_general.apellidos} onChange={(e) => setGeneral("apellidos", e.target.value)} /></Field>
            <Field label="Cédula de ciudadanía" req><input readOnly minLength={1} maxLength={10} value={f.informacion_general.documento} /></Field>
            <Field label="Fecha de nacimiento" req><input required type="date" min="1940-01-01" max={new Date().toISOString().slice(0, 10)} value={f.informacion_general.fecha_nacimiento} onChange={(e) => setGeneral("fecha_nacimiento", e.target.value)} /></Field>
            <Field label="Estado civil" req><select required value={f.informacion_general.estado_civil} onChange={(e) => setGeneral("estado_civil", e.target.value)}><option value="">Seleccione…</option>{["Soltero(a)", "Casado(a)", "Unión libre", "Divorciado(a)", "Viudo(a)"].map((value) => <option key={value}>{value}</option>)}</select></Field>
            <Field label="Dirección" req hint="Entre 5 y 200 caracteres."><input required minLength={5} maxLength={200} value={f.informacion_general.direccion} onChange={(e) => setGeneral("direccion", e.target.value)} /></Field>
            <Field label="Teléfono" hint="Opcional; entre 7 y 10 dígitos."><input minLength={7} {...telefonoProps(f.informacion_general.telefono, (valor) => setGeneral("telefono", valor))} /></Field>
            <Field label="Celular" req hint="Entre 7 y 10 dígitos."><input required minLength={7} {...telefonoProps(f.informacion_general.celular, (valor) => setGeneral("celular", valor))} /></Field>
            <Field label="Correo electrónico" req><input type="email" required minLength={5} maxLength={150} readOnly value={f.informacion_general.correo} /></Field>
            <Field label="Programa académico" req><input required minLength={2} maxLength={150} readOnly value={f.informacion_general.programa_academico} /></Field>
          </div>
          <div style={{ marginTop: 10 }}>
            <Field label="Foto de perfil" opt hint="Las empresas valoran que incluyas una foto. Formatos permitidos: JPG o PNG, máximo 5 MB.">
              <input
                key={fotoInputKey}
                type="file"
                accept="image/jpeg,image/png"
                            onChange={(e) => {
                              const archivo = e.target.files?.[0] || null;
                              if (archivo && archivo.size > 5 * 1024 * 1024) {
                                alert("La foto no puede superar los 5 MB. Selecciona una más liviana.");
                                e.target.value = "";
                                setFoto(null);
                                return;
                              }
                              setFoto(archivo);
                            }}
                          />
            </Field>
            {editing && initialData?.tiene_foto && !foto && <small className="hp">Ya hay una foto registrada. Puedes reemplazarla si seleccionas otra.</small>}
            {fotoSrc && (
              <button type="button" className="btn" title="Ver foto" aria-label="Ver foto en vista previa" style={{ marginTop: 6, padding: "4px 10px", background: "var(--chip)", color: "var(--ink)" }} onClick={() => setVerFoto(true)}>
                👁 Ver foto
              </button>
            )}
            {verFoto && fotoSrc && (
              <div className="modal" role="dialog" aria-label="Vista previa de la foto" onClick={() => setVerFoto(false)}>
                <section className="card mbox" style={{ width: "min(420px, 100%)", textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
                  <img src={fotoSrc} alt="Vista previa de la foto de perfil" style={{ maxWidth: "100%", maxHeight: "60vh", borderRadius: 8 }} />
                  <div style={{ marginTop: 10 }}><button type="button" className="btn" onClick={() => setVerFoto(false)}>Cerrar</button></div>
                </section>
              </div>
            )}
          </div>
        </section>

        <section className="card" style={{ marginBottom: 14 }}>
          <div className="sh"><h4>Perfil del practicante</h4></div>
          <div className="frm">
            {[
              ["competencias_personales", "Competencias personales"],
              ["competencias_academicas", "Competencias académicas"],
              ["competencias_laborales", "Competencias laborales"],
            ].map(([key, label]) => <Field key={key} label={label} hint="Opcional; entre 3 y 3000 caracteres si se diligencia."><textarea rows={3} minLength={3} maxLength={3000} value={f.perfil_practicante[key]} onChange={(e) => setProfile(key, e.target.value)} /></Field>)}
          </div>
        </section>

        <section className="card" style={{ marginBottom: 14 }}>
          <div className="sh"><h4>Otros estudios realizados</h4><small>Cursos, seminarios, simposios y diplomados</small></div>
          {f.otros_estudios.map((row, index) => <div className="frm" key={`study-${index}`} style={{ marginTop: 10 }}>
            <Field label={`Curso ${index + 1}`} hint="Opcional; entre 2 y 150 caracteres si se diligencia."><input minLength={2} maxLength={150} value={row.curso} onChange={(e) => setRow("otros_estudios", index, "curso", e.target.value)} /></Field>
            <Field label="Institución" hint="Opcional; entre 2 y 150 caracteres si se diligencia."><input minLength={2} maxLength={150} value={row.institucion} onChange={(e) => setRow("otros_estudios", index, "institucion", e.target.value)} /></Field>
            <Field label="Año de terminación" hint="Opcional; ingresa 4 dígitos."><input inputMode="numeric" maxLength={4} value={row.anio_terminacion} onChange={(e) => setRow("otros_estudios", index, "anio_terminacion", limitarDigitos(e.target.value, 4))} /></Field>
          </div>)}
        </section>

        <section className="card" style={{ marginBottom: 14 }}>
          <div className="sh"><h4>Experiencia laboral e investigativa</h4><small>Incluye empleos, prácticas, proyectos, semilleros o monitorías</small></div>
          {f.experiencias.map((row, index) => <div key={`experience-${index}`} style={{ borderTop: "1px solid var(--line)", marginTop: 10, paddingTop: 10 }}>
            <b>Experiencia {index + 1}</b>
            <div className="frm" style={{ marginTop: 8 }}>
              <Field label="Empresa o institución" hint="Opcional; entre 2 y 150 caracteres si se diligencia."><input minLength={2} maxLength={150} value={row.empresa} onChange={(e) => setRow("experiencias", index, "empresa", e.target.value)} /></Field>
              <Field label="Cargo" hint="Opcional; entre 2 y 100 caracteres, sin números."><input minLength={2} maxLength={100} value={row.cargo} onChange={(e) => setRow("experiencias", index, "cargo", e.target.value)} /></Field>
              <Field label="Funciones" hint="Opcional; entre 3 y 2000 caracteres si se diligencia."><textarea rows={2} minLength={3} maxLength={2000} value={row.funciones} onChange={(e) => setRow("experiencias", index, "funciones", e.target.value)} /></Field>
              <Field label="Tiempo laborado" hint="Opcional; entre 2 y 50 caracteres si se diligencia."><input minLength={2} maxLength={50} value={row.tiempo_laborado} onChange={(e) => setRow("experiencias", index, "tiempo_laborado", e.target.value)} /></Field>
              <Field label="Jefe inmediato" hint="Opcional; entre 2 y 100 caracteres, sin números."><input minLength={2} maxLength={100} value={row.jefe_inmediato} onChange={(e) => setRow("experiencias", index, "jefe_inmediato", e.target.value)} /></Field>
              <Field label="Teléfono" hint="Opcional; entre 7 y 10 dígitos."><input minLength={7} {...telefonoProps(row.telefono, (valor) => setRow("experiencias", index, "telefono", valor))} /></Field>
            </div>
          </div>)}
        </section>

        <section className="card" style={{ marginBottom: 14 }}>
          <div className="sh"><h4>Referencias laborales</h4></div>
          {f.referencias_laborales.map((row, index) => <div className="frm" key={`work-ref-${index}`} style={{ marginTop: 10 }}>
            <Field label="Nombre del jefe inmediato" hint="Opcional; entre 2 y 150 caracteres, sin números."><input minLength={2} maxLength={150} value={row.nombre} onChange={(e) => setRow("referencias_laborales", index, "nombre", e.target.value)} /></Field>
            <Field label="Entidad" hint="Opcional; entre 2 y 150 caracteres si se diligencia."><input minLength={2} maxLength={150} value={row.entidad} onChange={(e) => setRow("referencias_laborales", index, "entidad", e.target.value)} /></Field>
            <Field label="Cargo desempeñado" hint="Opcional; entre 2 y 100 caracteres, sin números."><input minLength={2} maxLength={100} value={row.cargo} onChange={(e) => setRow("referencias_laborales", index, "cargo", e.target.value)} /></Field>
            <Field label="Teléfono" hint="Opcional; entre 7 y 10 dígitos."><input minLength={7} {...telefonoProps(row.telefono, (valor) => setRow("referencias_laborales", index, "telefono", valor))} /></Field>
            <Field label="Correo electrónico" hint="Opcional; entre 5 y 150 caracteres si se diligencia."><input type="email" minLength={5} maxLength={150} value={row.email} onChange={(e) => setRow("referencias_laborales", index, "email", e.target.value)} /></Field>
          </div>)}
        </section>

        <section className="card" style={{ marginBottom: 14 }}>
          <div className="sh"><h4>Referencias personales</h4></div>
          {f.referencias_personales.map((row, index) => <div className="frm" key={`personal-ref-${index}`} style={{ marginTop: 10 }}>
            <Field label="Nombres y apellidos" hint="Opcional; entre 2 y 150 caracteres, sin números."><input minLength={2} maxLength={150} value={row.nombre} onChange={(e) => setRow("referencias_personales", index, "nombre", e.target.value)} /></Field>
            <Field label="Parentesco" hint="Opcional; entre 2 y 50 caracteres, sin números."><input minLength={2} maxLength={50} value={row.parentesco} onChange={(e) => setRow("referencias_personales", index, "parentesco", e.target.value)} /></Field>
            <Field label="Teléfono" hint="Opcional; entre 7 y 10 dígitos."><input minLength={7} {...telefonoProps(row.telefono, (valor) => setRow("referencias_personales", index, "telefono", valor))} /></Field>
          </div>)}
        </section>

        <section className="card" style={{ marginBottom: 14 }}>
          <div className="sh"><h4>Competencias en segunda lengua</h4><small>Selecciona E: excelente, B: bueno o R: regular.</small></div>
          {f.idiomas.map((row, index) => <div className="frm" key={`language-${index}`} style={{ marginTop: 10 }}>
            <Field label={`Idioma ${index + 1}`} hint="Opcional; entre 2 y 50 caracteres, sin números."><input minLength={2} maxLength={50} value={row.idioma} onChange={(e) => setRow("idiomas", index, "idioma", e.target.value)} /></Field>
            {["lee", "escribe", "habla"].map((key) => <Field key={key} label={key[0].toUpperCase() + key.slice(1)}><select value={row[key]} onChange={(e) => setRow("idiomas", index, key, e.target.value)}><option value="">Seleccione…</option>{["E", "B", "R"].map((grade) => <option key={grade}>{grade}</option>)}</select></Field>)}
          </div>)}
        </section>

        <div className="frm">
          <Field label="Fecha de elaboración" req><input required type="date" value={f.fecha_elaboracion} onChange={(e) => setF((current) => ({ ...current, fecha_elaboracion: e.target.value }))} /></Field>
        </div>
        <p style={{ margin: "12px 0 0", display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn" type="submit" style={{ padding: "10px 18px" }} disabled={loading}>
            {loading ? "Guardando..." : editing ? "Guardar correcciones" : "Guardar hoja de vida"}
          </button>
          <button className="btn" type="button" style={{ padding: "10px 18px", background: "var(--chip)", color: "var(--ink)" }} onClick={limpiar} disabled={loading}>
            Limpiar
          </button>
          {editing && (
            <button className="btn" type="button" style={{ padding: "10px 18px", marginLeft: 8 }} onClick={onCancel}>
              Cancelar
            </button>
          )}
        </p>
      </Card>
    </form>
  );
}

/* ───────────── Carga de la base de estudiantes (Polidinámico) ───────────── */
function PendientesSeleccion({ pendientes, estado, semestre, token, puedeEliminar, puedeEditar, onEdit, onEliminados, loading }) {
  const [seleccion, setSeleccion] = useState([]);
  const [confirmando, setConfirmando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState("");
  const seleccionados = pendientes.filter((item) => seleccion.includes(item.id_pendiente));
  const todos = pendientes.length > 0 && seleccionados.length === pendientes.length;

  const eliminar = async () => {
    setEliminando(true);
    setError("");
    try {
      const ids = seleccionados.map((item) => item.id_pendiente);
      const response = await fetch(`${API_URL}/estudiantes/pendientes/eliminar`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ semestre, ids }),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible eliminar los registros pendientes.");
      onEliminados(ids, semestre, data.mensaje);
      setSeleccion([]);
      setConfirmando(false);
    } catch (requestError) {
      setError(requestError.name === "TypeError" ? "No se pudo conectar con el servidor." : requestError.message);
    } finally {
      setEliminando(false);
    }
  };

  return <Card h={`Estudiantes incompletos · ${pendientes.length}`}>
    {puedeEliminar && pendientes.length > 0 && <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
      <label><input type="checkbox" checked={todos} onChange={(event) => setSeleccion(event.target.checked ? pendientes.map((item) => item.id_pendiente) : [])} /> Seleccionar todos los incompletos de {semestre}</label>
      <button type="button" className="btn" disabled={loading || !seleccionados.length || seleccionados.length > 5000} onClick={() => { setError(""); setConfirmando(true); }} style={{ padding: "9px 14px" }}>Eliminar incompletos seleccionados ({seleccionados.length})</button>
      {seleccionados.length > 5000 && <span role="alert">Selecciona como máximo 5000 registros por eliminación.</span>}
    </div>}
    {estado === "cargando" && <div className="empty">Cargando estudiantes incompletos...</div>}
    {estado === "error" && <div className="empty">No fue posible consultar los estudiantes incompletos. Inténtalo nuevamente.</div>}
    {estado === "listo" && !pendientes.length && <div className="empty">No hay estudiantes pendientes para este semestre.</div>}
    {pendientes.map((item) => <div className="item" key={item.id_pendiente}>
      {puedeEliminar && <input type="checkbox" aria-label={`Seleccionar incompleto ${item.nombres || "Sin nombre"} (${item.id_pendiente})`} checked={seleccion.includes(item.id_pendiente)} onChange={(event) => setSeleccion((actual) => event.target.checked ? [...actual, item.id_pendiente] : actual.filter((id) => id !== item.id_pendiente))} />}
      <div style={{ flex: 1, minWidth: 0 }}><b>{item.nombres || "Sin nombre"}</b><small>Incompleto: {item.errores.join(", ") || "Revisar datos"}</small></div>
      {puedeEditar && <button className="btn" type="button" onClick={() => onEdit(item)} disabled={loading}>Editar</button>}
    </div>)}
    {confirmando && <div className="modal"><section className="mbox card formc" role="dialog" aria-modal="true" aria-labelledby="eliminar-pendientes-title">
      <h3 id="eliminar-pendientes-title">Eliminar {seleccionados.length} registro(s) incompleto(s)</h3>
      <p>Se eliminarán definitivamente los datos incompletos seleccionados del semestre {semestre}. Las cuentas, hojas de vida y demás registros existentes no se modificarán.</p>
      <ul style={{ maxHeight: 180, overflowY: "auto", margin: 0 }}>{seleccionados.map((item) => <li key={item.id_pendiente}>{item.nombres || "Sin nombre"}{item.documento ? ` · ${item.documento}` : ""} · Registro {item.id_pendiente}</li>)}</ul>
      {error && <div role="alert" style={{ color: "#b42323" }}>{error}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
        <button type="button" className="btn" disabled={eliminando} onClick={() => setConfirmando(false)} style={{ padding: "10px 18px", background: "var(--chip)", color: "var(--ink)" }}>Cancelar</button>
        <button type="button" className="btn" disabled={eliminando || !seleccionados.length} onClick={eliminar} style={{ padding: "10px 18px" }}>{eliminando ? "Eliminando..." : "Confirmar eliminación"}</button>
      </div>
    </section></div>}
  </Card>;
}

function BaseCarga({ onLoad, onPendingSaved, semester, setSemester, token, puedeEliminar, puedeEditar }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [listaPendientes, setListaPendientes] = useState({ semestre: "", items: [], estado: "cargando" });
  const [editando, setEditando] = useState(null);
  const [aviso, setAviso] = useState("");
  const cargarPendientes = useCallback(async () => {
    const response = await fetch(`${API_URL}/estudiantes/pendientes?semestre=${encodeURIComponent(semester)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await leerRespuestaJson(response);
    if (!response.ok) throw new Error(data.error || "No fue posible consultar los pendientes.");
    setListaPendientes({ semestre: semester, items: data, estado: "listo" });
  }, [semester, token]);
  useEffect(() => {
    if (!semester.trim() || !token) return;
    let vigente = true;
    fetch(`${API_URL}/estudiantes/pendientes?semestre=${encodeURIComponent(semester)}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(async (response) => {
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible consultar los pendientes.");
      if (vigente) setListaPendientes({ semestre: semester, items: data, estado: "listo" });
    }).catch((err) => {
      if (vigente) {
        setListaPendientes({ semestre: semester, items: [], estado: "error" });
        setError(err.message);
      }
    });
    return () => { vigente = false; };
  }, [semester, token]);
  const submit = async () => {
    if (!file) return setError("Selecciona una planilla antes de cargarla.");
    setError("");
    setLoading(true);
    try {
      await onLoad(file, semester);
      await cargarPendientes();
    } catch (uploadError) {
      setError(uploadError.message);
    } finally {
      setLoading(false);
    }
  };
  const guardarPendiente = async () => {
    setError("");
    setAviso("");
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/estudiantes/pendientes/${editando.id_pendiente}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(Object.fromEntries(["nombres", "correo", "documento", "programa", "nivel", "celular", "semestre"].map((key) => [key, String(editando[key] || "")]))),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible guardar el estudiante.");
      setEditando(null);
      await cargarPendientes();
      if (data.guardado) {
        await onPendingSaved();
        setAviso("Estudiante completo y guardado.");
      } else {
        setAviso(`Datos guardados como incompletos: ${data.errores.join(", ")}.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <>
    <Card h={`Cargar base de estudiantes · semestre ${semester}`} x={SOLO} cls="formc">
      {puedeEditar && <p style={{ margin: "0 0 10px", color: "#5b6760" }}>
        Sube la lista de clase en formato Excel (.xlsx) o CSV. Las cuentas nuevas o reactivadas ingresan con el correo institucional y el documento como contraseña inicial; deberán cambiarla al entrar. Las cuentas ya activas conservan su contraseña. Usa el nombre oficial del programa para que coincida con las ofertas.
      </p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label className="f"><span>Semestre</span><input value={semester} maxLength={10} onChange={(e) => setSemester(e.target.value)} /></label>
        {puedeEditar && <label className="f"><span>Lista de clase (.xlsx o .csv)</span><input type="file" accept=".xlsx,.csv" onChange={(e) => setFile(e.target.files[0] || null)} /></label>}
        {puedeEditar && <button className="btn" style={{ padding: "9px 16px", alignSelf: "end" }} onClick={submit} disabled={loading}>{loading ? "Cargando..." : "Cargar planilla"}</button>}
      </div>
      {error && <div className="ok err" style={{ marginTop: 12 }}>{error}</div>}
      {aviso && <div className="ok" style={{ marginTop: 12 }}>{aviso}</div>}
    </Card>
    <PendientesSeleccion key={semester} pendientes={listaPendientes.semestre === semester ? listaPendientes.items : []} estado={listaPendientes.semestre === semester ? listaPendientes.estado : "cargando"} semestre={semester} token={token} puedeEliminar={puedeEliminar} puedeEditar={puedeEditar} loading={loading} onEdit={setEditando} onEliminados={(ids, semestre, mensaje) => {
      setListaPendientes((actual) => actual.semestre === semestre ? { ...actual, items: actual.items.filter((item) => !ids.includes(item.id_pendiente)) } : actual);
      setAviso(mensaje);
    }} />
      {editando && <div className="modal">
        <section className="card mbox" role="dialog" aria-modal="true" aria-label="Editar estudiante pendiente" style={{ maxHeight: "90vh", overflow: "auto" }}>
          <h3>Editar estudiante pendiente</h3>
          <p>Completa los datos para crear o actualizar su cuenta. También puedes guardar y terminar después.</p>
          {[
            ["nombres", "Nombres y apellidos"], ["correo", "Correo electrónico"], ["documento", "Documento"],
            ["programa", "Programa académico"], ["nivel", "Nivel (si no se deduce del programa)"],
            ["celular", "Celular (opcional)"], ["semestre", "Semestre"],
          ].map(([key, label]) => <label className="f" key={key}><span>{label}</span>
            <input value={editando[key] || ""} maxLength={key === "semestre" ? 10 : 1000}
              onChange={(event) => setEditando((actual) => ({ ...actual, [key]: event.target.value }))} />
          </label>)}
          <button type="button" className="btn" onClick={guardarPendiente} disabled={loading}>Guardar</button>
          <button type="button" className="btn" onClick={() => setEditando(null)} disabled={loading}>Cancelar</button>
        </section>
      </div>}
    </>
  );
}

/* ───────────── Ofertas de empleo: arrastrar hojas de vida ───────────── */
function Tablero({ ofe, cvs, sel, setSel, borradores, cvf, setCvf, assign, sendOffer, unassign, removeDraft, say, puedeEditar }) {
  const [over, setOver] = useState(null);
  const cv = (id) => cvs.find((c) => c.id === id);
  const nOf = (id) => ofe.filter((o) => o.as.some((a) => a.s === id)).length;
  const picked = () => Object.keys(sel).filter((k) => sel[k]).map(Number);
  const shown = cvs.filter((c) => cvf === "Todos" || nivelHoja(c) === cvf);
  return (
    <div className="bd">
      <Card h="Ofertas de empleo" x={SOLO}>
        <div className="ogrid">
          {ofe.map((o) => (
            <div
              key={o.id} className={`oc${over === o.id ? " over" : ""}`}
              onDragOver={(e) => { if (puedeEditar) { e.preventDefault(); setOver(o.id); } }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); const t = e.dataTransfer.getData("text/plain"); if (puedeEditar && t) assign(o.id, t.split(",").map(Number)); }}
            >
              <div className="oh">
                <span className="logo">{(o.c || "?")[0]}</span>
                <div><b className="offer-title">{o.t}</b><small>{[o.c, o.ciu, o.du].filter(Boolean).join(" · ")}</small></div>
                <span className="tag">{o.pg === "Cualquier programa" ? "Todos" : lvl(o.pg)}</span>
              </div>
              <p className="od">{o.d}</p>
              <small>Programa solicitado: {o.pg}</small>
              <div className="as">
                {o.as.map((a) => {
                  const hoja = cv(a.s);
                  return (
                  <span className="chip" key={a.s}>{hoja?.n || "Hoja de vida en revisión"} <small>{hoja ? `${nivelHoja(hoja)} · ` : ""}{a.enviado_empresa ? "Enviado" : "Pendiente de envío"}</small>
                    {puedeEditar && <button
                      onClick={() => unassign(o.id, a.s)}
                      aria-label="Quitar"
                      disabled={a.enviado_empresa}
                      title={a.enviado_empresa ? "La hoja ya fue enviada a la empresa" : "Quitar"}
                    >×</button>}
                  </span>
                  );
                })}
                {puedeEditar && (borradores[o.id] || []).map((idHoja) => (
                  <span className="chip" key={`borrador-${idHoja}`}>
                    {cv(idHoja)?.n || "Hoja de vida"} <small>{cv(idHoja) ? nivelHoja(cv(idHoja)) : ""} · Selección sin guardar</small>
                    <button onClick={() => removeDraft(o.id, idHoja)} aria-label={`Quitar ${cv(idHoja)?.n || "hoja"} de la selección`}>×</button>
                  </span>
                ))}
                {!o.as.length && !(borradores[o.id] || []).length && <span className="empty" style={{ padding: 0 }}>Arrastra hojas de vida aquí</span>}
              </div>
              {puedeEditar && (o.estado === "Pausada"
                ? <button className="btn sm" disabled>Oferta pausada: no acepta hojas de vida</button>
                : <button className="btn sm" onClick={() => (picked().length ? assign(o.id, picked()) : say("Primero marca una o más hojas de vida."))}>Agregar seleccionados</button>)}
              {puedeEditar && <button
                className="btn sm"
                disabled={o.estado === "Pausada" || (!o.as.some((a) => !a.enviado_empresa) && !(borradores[o.id] || []).length)}
                onClick={() => sendOffer(o.id, [...o.as.filter((a) => !a.enviado_empresa).map((a) => a.s), ...(borradores[o.id] || [])])}
              >
                {o.estado === "Pausada"
                  ? "Oferta pausada"
                  : o.as.some((a) => !a.enviado_empresa) || (borradores[o.id] || []).length
                    ? `Enviar ${o.as.filter((a) => !a.enviado_empresa).length + (borradores[o.id] || []).length} hoja(s) a la empresa`
                    : "Todos enviados"}
              </button>}
            </div>
          ))}
        </div>
      </Card>
      <section className="card cvp">
        <div className="row"><h3>Hojas de vida</h3></div>
        <Chips opts={["Todos", ...NIVELES]} v={cvf} set={setCvf} />
        {puedeEditar && <p className="hint">Marca una o varias y arrástralas hasta una oferta.</p>}
        {shown.map((c) => (
          <div
            key={c.id} className="cv" draggable={puedeEditar}
            onDragStart={(e) => { const ids = sel[c.id] ? picked() : [c.id]; e.dataTransfer.setData("text/plain", ids.join(",")); e.dataTransfer.effectAllowed = "copy"; }}
          >
            {puedeEditar && <input type="checkbox" checked={!!sel[c.id]} onChange={(e) => setSel((s) => ({ ...s, [c.id]: e.target.checked }))} aria-label={`Seleccionar a ${c.n}`} />}
            <div><b>{c.n}</b><small>{c.pr}</small></div>
            <span className={`tag ${nivelHoja(c) === "Técnico" ? "" : "hi"}`}>{nivelHoja(c)}{nOf(c.id) ? ` · ${nOf(c.id)} of.` : ""}</span>
          </div>
        ))}
        {!shown.length && <div className="empty">Sin hojas de vida.</div>}
      </section>
    </div>
  );
}

/* ───────────── Primer ingreso: cambio de contraseña ───────────── */
function LoginModal({ onSuccess, onClose, tipo = "empresa" }) {
  const [form, setForm] = useState({ correo: "", contrasena: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [recuperar, setRecuperar] = useState(false);
  if (recuperar) return <RecuperarContrasena correoInicial={form.correo} onBack={() => setRecuperar(false)} />;
  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/usuarios/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          rol_permitido: tipo === "estudiante" ? 3 : tipo === "empresa" ? 2 : tipo === "coordinacion" ? [1, 4] : undefined,
        }),
      });
      const data = await leerRespuestaJson(response, "No fue posible iniciar sesión. Inténtalo nuevamente más tarde.");
      if (!response.ok) throw new Error(data.error || "No fue posible iniciar sesión.");
      onSuccess(data);
    } catch (loginError) {
      setError(loginError.name === "TypeError" ? "No se pudo conectar con el servidor. Verifica que el backend esté ejecutándose." : loginError.message);
    } finally {
      setLoading(false);
    }
  };
  return (
  <div className="modal">
    <form
    onSubmit={submit}
    role="dialog"
    aria-modal="true"
    aria-labelledby="login-title"
    style={{
      width: "min(390px, calc(100vw - 32px))",
      padding: "28px 28px 24px",
      borderRadius: 18,
      background: "#fff",
      borderTop: "10px solid var(--green)",
      boxShadow: "0 18px 50px rgba(0,0,0,.32)",
      display: "flex",
      flexDirection: "column",
      gap: 12,
      position: "relative",
    }}
  >
    <div style={{
      width: 82,
      height: 82,
      margin: "-72px auto 4px",
      borderRadius: "50%",
      border: "5px solid rgba(255,255,255,.92)",
      background: "var(--chip)",
      color: "var(--green)",
      display: "grid",
      placeItems: "center",
      fontSize: 44,
      fontWeight: 700,
      boxShadow: "0 6px 16px rgba(0,0,0,.24)",
    }} aria-hidden="true">
      <svg width="52" height="52" viewBox="0 0 24 24" fill="var(--green)">
        <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm-8 10c0-4.42 3.58-8 8-8s8 3.58 8 8H4Z" />
      </svg>
    </div>

    <h3 id="login-title" style={{ color: "var(--green)", textAlign: "center", fontSize: 24 }}>
      {tipo === "estudiante" ? "Ingreso estudiante" : tipo === "empresa" ? "Ingreso empresa" : "Ingreso de coordinación"}
    </h3>
    <p style={{ margin: "0 0 8px", color: "var(--mute)", textAlign: "center", fontSize: 13 }}>
      {tipo === "estudiante"
        ? "Acceso para registrar tu hoja de vida"
        : tipo === "empresa"
          ? "Acceso para crear ofertas"
          : "Acceso para coordinación y asesoría"}
    </p>

    <div style={{ display: "grid", gridTemplateColumns: "42px 1fr", background: "#fff", border: "1px solid #dfe4e1", borderRadius: 8, overflow: "hidden" }}>
      <span style={{ background: "var(--gold)", color: "var(--green)", display: "grid", placeItems: "center", fontSize: 18 }}>@</span>
      <input
        type="email"
        required
        value={form.correo}
        onChange={(e) => setForm({ ...form, correo: e.target.value })}
        placeholder="Correo electrónico"
        style={{ border: 0, padding: "12px 10px", font: "500 14px Figtree, sans-serif", outline: "none" }}
      />
    </div>

    <div style={{ display: "grid", gridTemplateColumns: "42px 1fr 72px", background: "#fff", border: "1px solid #dfe4e1", borderRadius: 8, overflow: "hidden" }}>
      <span style={{ background: "var(--gold)", color: "var(--green)", display: "grid", placeItems: "center", fontSize: 17 }}>•••</span>
      <input
        type={showPassword ? "text" : "password"}
        required
        value={form.contrasena}
        onChange={(e) => setForm({ ...form, contrasena: e.target.value })}
        placeholder="Contraseña"
        style={{ border: 0, padding: "12px 10px", font: "500 14px Figtree, sans-serif", outline: "none", minWidth: 0 }}
      />
      <button
        type="button"
        onClick={() => setShowPassword((visible) => !visible)}
        style={{ border: 0, background: "#fff", color: "var(--green)", cursor: "pointer", font: "600 11px Figtree, sans-serif" }}
      >
        {showPassword ? "Ocultar" : "Mostrar"}
      </button>
    </div>

    {tipo === "empresa" && <p style={{ margin: 0, color: "var(--mute)", fontSize: 13 }}>En el primer ingreso usa tu cédula como contraseña. Después usa la contraseña que creaste.</p>}

    {tipo !== "coordinacion" && <button type="button" onClick={() => setRecuperar(true)} style={{ border: 0, background: "transparent", color: "var(--green)", cursor: "pointer", fontWeight: 600 }}>¿Olvidaste tu contraseña?</button>}

    <div style={{ color: "#b42323", minHeight: 18, fontSize: 13, textAlign: "center" }}>
      {error}
    </div>

    <button
      className="btn"
      type="submit"
      style={{ minHeight: 44, padding: "11px 18px", fontSize: 15 }}
      disabled={loading}
    >
      {loading ? "Ingresando..." : "Ingresar"}
    </button>

    <button
      type="button"
      onClick={onClose}
      style={{ border: 0, background: "transparent", color: "var(--green)", padding: "4px", cursor: "pointer", fontWeight: 600 }}
    >
      Cancelar
    </button>
  </form>
</div>
);
}

function RecuperarContrasena({ correoInicial = "", onBack }) {
  const [correo, setCorreo] = useState(correoInicial);
  const [codigo, setCodigo] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [etapa, setEtapa] = useState("solicitar");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (etapa === "confirmar" && nueva !== confirmacion) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/recuperacion/${etapa}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(etapa === "solicitar" ? { correo } : { correo, codigo, nueva_contrasena: nueva }),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible completar la solicitud.");
      setMensaje(data.mensaje);
      setEtapa(etapa === "solicitar" ? "confirmar" : "listo");
      setNueva("");
      setConfirmacion("");
      setCodigo("");
    } catch (requestError) {
      setError(requestError.name === "TypeError" ? "No se pudo conectar con el servidor." : requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return <div className="modal"><form className="mbox card formc" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="recuperacion-title">
    <h3 id="recuperacion-title">Recuperar contraseña</h3>
    {etapa === "solicitar" && <p>Ingresa el correo registrado. Si tu cuenta está habilitada, recibirás un código de 8 dígitos válido por 15 minutos. Espera al menos un minuto antes de solicitar otro.</p>}
    {mensaje && <p role="status">{mensaje}</p>}
    {etapa !== "listo" && <Field label="Correo electrónico" req><input type="email" required maxLength={150} value={correo} onChange={(e) => setCorreo(e.target.value)} readOnly={etapa === "confirmar"} /></Field>}
    {etapa === "confirmar" && <>
      <Field label="Código de 8 dígitos" req><input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} autoComplete="one-time-code" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 8))} /></Field>
      <Field label="Nueva contraseña" req><input type="password" required minLength={6} maxLength={15} autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} /></Field>
      <Field label="Confirmar contraseña" req><input type="password" required minLength={6} maxLength={15} autoComplete="new-password" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} /></Field>
      <small>La contraseña debe tener entre 6 y 15 caracteres.</small>
    </>}
    {error && <div role="alert" style={{ color: "#b42323", fontSize: 13 }}>{error}</div>}
    {etapa !== "listo" && <button className="btn" type="submit" disabled={loading}>{loading ? "Procesando..." : etapa === "solicitar" ? "Enviar código" : "Cambiar contraseña"}</button>}
    {etapa === "confirmar" && <button type="button" className="btn" style={{ background: "var(--chip)", color: "var(--green2)" }} onClick={() => { setEtapa("solicitar"); setMensaje(""); setError(""); }}>Solicitar otro código o cambiar correo</button>}
    <button type="button" className="btn" style={{ background: "var(--chip)", color: "var(--green2)" }} onClick={onBack}>Volver al ingreso</button>
  </form></div>;
}

function ActualizacionEmpresaModal({ onSuccess, onClose, errorExterno = "" }) {
  const [tipo, setTipo] = useState("nit");
  const [valor, setValor] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/empresas/verificar-actualizacion`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tipo, valor }),
        },
      );

      const data = await leerRespuestaJson(response);

      if (!response.ok) {
        throw new Error(
          data.error || "No fue posible verificar la empresa.",
        );
      }

      onSuccess(data);
    } catch (verificationError) {
      setError(verificationError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal">
      <form
        className="mbox card formc"
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-company-title"
      >
        <h3 id="update-company-title">Actualizar empresa</h3>

        <p style={{ margin: 0, color: "#5b6760" }}>
          ¿Con cuál dato deseas verificar la empresa? Elige NIT, correo electrónico o cédula y escribe el dato registrado.
        </p>

        <Field label="Buscar por" req>
          <select value={tipo} onChange={(e) => { setTipo(e.target.value); setValor(""); setError(""); }}>
            <option value="nit">NIT</option>
            <option value="correo">Correo electrónico</option>
            <option value="cedula">Cédula</option>
          </select>
        </Field>

        <Field label={tipo === "nit" ? "NIT" : tipo === "correo" ? "Correo electrónico" : "Cédula"} req>
          <input
            required
            type={tipo === "correo" ? "email" : "text"}
            inputMode={tipo === "cedula" ? "numeric" : undefined}
            maxLength={tipo === "cedula" ? 10 : tipo === "correo" ? 150 : 20}
            value={valor}
            onChange={(e) => setValor(tipo === "cedula" ? limitarDigitos(e.target.value, 10) : e.target.value)}
            placeholder={tipo === "nit" ? "900123456-7" : tipo === "correo" ? "correo@empresa.com" : "Solo números"}
          />
        </Field>

        <div style={{ color: "#b42323", minHeight: 18 }}>
          {error || errorExterno}
        </div>

        <button className="btn" type="submit" disabled={loading}>
          {loading ? "Verificando..." : "Continuar"}
        </button>

        <button
          type="button"
          className="btn"
          style={{ background: "var(--chip)", color: "var(--green2)" }}
          onClick={onClose}
        >
          Cancelar
        </button>
      </form>
    </div>
  );
}
function ContactoOfertaModal({ onSuccess, onClose }) {
  const [form, setForm] = useState({ nit: "", correo: "", contrasena: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [recuperar, setRecuperar] = useState(false);
  if (recuperar) return <RecuperarContrasena correoInicial={form.correo} onBack={() => setRecuperar(false)} />;
  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/contactos/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible autenticar el contacto.");
      onSuccess(data);
    } catch (contactError) {
      setError(contactError.name === "TypeError" ? "No se pudo conectar con el servidor." : contactError.message);
    } finally {
      setLoading(false);
    }
  };
  return <div className="modal"><form className="mbox card formc" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="contact-title"><span className="tag hi" style={{ alignSelf: "flex-start" }}>Acceso para crear ofertas</span><h3 id="contact-title">Autenticar contacto</h3><p style={{ margin: 0, color: "#5b6760" }}>Ingresa el NIT de la empresa, el correo y la contraseña del contacto autorizado.</p><Field label="NIT de la empresa" req><input required value={form.nit} onChange={(e) => setForm({ ...form, nit: e.target.value })} /></Field><Field label="Correo del contacto" req><input type="email" required value={form.correo} onChange={(e) => setForm({ ...form, correo: e.target.value })} /></Field><Field label="Contraseña" req><input type="password" required value={form.contrasena} onChange={(e) => setForm({ ...form, contrasena: e.target.value })} /></Field><button type="button" onClick={() => setRecuperar(true)} style={{ border: 0, background: "transparent", color: "var(--green)", cursor: "pointer", fontWeight: 600 }}>¿Olvidaste tu contraseña?</button><div style={{ color: "#b42323", minHeight: 18, fontSize: 13 }}>{error}</div><button className="btn" type="submit" style={{ padding: "11px 18px" }} disabled={loading}>{loading ? "Validando..." : "Continuar"}</button><button className="btn" type="button" onClick={onClose} style={{ padding: "10px 18px", background: "var(--chip)", color: "var(--green2)" }}>Cancelar</button></form></div>;
}

function ContactosEmpresa({ idEmpresa, token }) {
  const [contactos, setContactos] = useState([]);
  const [form, setForm] = useState({ nombres: "", cargo: "", correo: "", telefono: "", cedula: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const cargar = async () => {
    const response = await fetch(`${API_URL}/contactos/empresa/${idEmpresa}`, {
      headers: { Authorization: "Bearer " + token },
    });
    const data = await leerRespuestaJson(response);
    if (!response.ok) throw new Error(data.error || "No fue posible cargar los contactos.");
    setContactos(data);
  };

  useEffect(() => {
    if (!token) return undefined;
    let activo = true;
    fetch(`${API_URL}/contactos/empresa/${idEmpresa}`, {
      headers: { Authorization: "Bearer " + token },
    })
      .then(async (response) => {
        const data = await leerRespuestaJson(response);
        if (!response.ok) throw new Error(data.error || "No fue posible cargar los contactos.");
        if (activo) setContactos(data);
      })
      .catch((loadError) => {
        if (activo) setError(loadError.message);
      });
    return () => { activo = false; };
  }, [idEmpresa, token]);

  const submit = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!token) {
      setError("Inicia sesión con una cuenta de empresa para administrar contactos.");
      return;
    }
    const nombreContacto = form.nombres.trim();
    const cargoContacto = form.cargo.trim();
    if (nombreContacto.length < 3 || nombreContacto.length > 120 || /\p{N}/u.test(nombreContacto)
      || (cargoContacto && (cargoContacto.length < 2 || cargoContacto.length > 70 || /\p{N}/u.test(cargoContacto)))) {
      setError("El nombre debe tener entre 3 y 120 caracteres y el cargo, si se diligencia, entre 2 y 70; sin números.");
      return;
    }
    if (!/^\d{1,10}$/.test(form.cedula)) {
      setError("La cédula debe contener solo números y máximo 10 dígitos.");
      return;
    }
    const telefono = form.telefono ? normalizarTelefono(form.telefono) : null;
    if (form.telefono && !telefono) {
      setError("El teléfono debe tener entre 7 y 10 dígitos.");
      return;
    }
    try {
      const response = await fetch(`${API_URL}/contactos`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ id_empresa: idEmpresa, ...form, telefono }),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible registrar el contacto.");
      setForm({ nombres: "", cargo: "", correo: "", telefono: "", cedula: "" });
      setMessage(data.mensaje);
      await cargar();
    } catch (contactError) {
      setError(contactError.message);
    }
  };

  return <Card h="Contactos de la empresa" cls="formc">
    <p style={{ margin: "0 0 12px", color: "#5b6760" }}>Cada contacto podrá autenticarse con su correo y cédula para crear ofertas propias.</p>
    <div className="grid" style={{ marginBottom: 16 }}>{contactos.map((contacto) => <div className="card" key={contacto.id_lider}><b>{contacto.nombres}</b><small>{contacto.cargo || "Sin cargo"}</small><small>{contacto.correo} · Doc. {contacto.cedula}</small></div>)}</div>
    <form className="frm" onSubmit={submit}>
      <Txt f={form} set={(k, v) => setForm((x) => ({ ...x, [k]: v }))} k="nombres" label="Nombre completo" sinNumeros minLength={3} maxLength={120} hint="Entre 3 y 120 caracteres, sin números." />
      <Txt f={form} set={(k, v) => setForm((x) => ({ ...x, [k]: v }))} k="cargo" label="Cargo" sinNumeros minLength={2} maxLength={70} hint="Opcional; entre 2 y 70 caracteres, sin números." />
      <Txt f={form} set={(k, v) => setForm((x) => ({ ...x, [k]: v }))} k="correo" label="Correo" type="email" />
      <Txt f={form} set={(k, v) => setForm((x) => ({ ...x, [k]: v }))} k="telefono" label="Teléfono" />
      <Txt f={form} set={(k, v) => setForm((x) => ({ ...x, [k]: v }))} k="cedula" label="Cédula" maxDigits={10} hint="Solo números, máximo 10 dígitos." />
      <button className="btn" type="submit" style={{ padding: "10px 18px", alignSelf: "end" }}>Agregar contacto</button>
    </form>
    {message && <div className="ok" style={{ marginTop: 12 }}>{message}</div>}
    {error && <div className="ok err" style={{ marginTop: 12 }}>{error}</div>}
  </Card>;
}

function PwModal({ usuario, onDone }) {
  const [f, setF] = useState({ a: "", n: "", r: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    const m = !f.a ? "Ingresa tu cédula como contraseña actual."
      : f.a.length > 10 ? "La cédula debe tener máximo 10 caracteres."
      : f.n.length < 6 || f.n.length > 15 ? "La nueva contraseña debe tener entre 6 y 15 caracteres."
      : f.n === f.a ? "La nueva contraseña debe ser distinta a la cédula."
      : f.n !== f.r ? "Las contraseñas no coinciden." : "";
    if (m) return setError(m);
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/usuarios/${usuario.id_usuario}/contrasena`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + usuario.token,
        },
        body: JSON.stringify({ contrasena_actual: f.a, nueva_contrasena: f.n }),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible cambiar la contraseña.");
      onDone({ ...usuario, primer_ingreso: false });
    } catch (passwordError) {
      setError(passwordError.message);
    } finally {
      setLoading(false);
    }
  };
  const inp = (k, label, ac, maxLength, hint) => (
    <label className="f">
      <span>{label}</span>
      <input type="password" autoComplete={ac} maxLength={maxLength} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value.slice(0, maxLength) })} />
      <small>{hint}</small>
    </label>
  );
  return (
    <div className="modal">
      <div className="mbox card formc" role="dialog" aria-modal="true" aria-labelledby="mt">
        <h3 id="mt">Primer ingreso: cambia tu contraseña</h3>
        <p style={{ margin: 0, color: "#5b6760" }}>En tu primer ingreso, usa tu documento de identidad como clave actual y crea una nueva para continuar.</p>
        {inp("a", "Contraseña actual (tu cédula)", "current-password", 10, "Escribe tu cédula registrada, máximo 10 caracteres.")}
        {inp("n", "Nueva contraseña", "new-password", 15, "Entre 6 y 15 caracteres.")}
        {inp("r", "Confirmar contraseña", "new-password", 15, "Repite la nueva contraseña, máximo 15 caracteres.")}
        <div style={{ color: "#b42323", minHeight: 18, fontSize: 13 }}>{error}</div>
        <button className="btn" style={{ padding: "11px 18px" }} onClick={submit} disabled={loading}>{loading ? "Guardando..." : "Guardar y entrar"}</button>
      </div>
    </div>
  );
}

/* ───────────── Aplicación ───────────── */
export default function App() {
  const [usuario, setUsuario] = useState(() => {
    const guardado = sessionStorage.getItem("usuario");
    return guardado ? JSON.parse(guardado) : null;
  });
  const role = usuario ? ROLE_BY_ID[usuario.id_rol] || "visitante" : "visitante";
  const staff = role === "coordinador" || role === "asesor";
  const puedeEditarStaff = role === "coordinador" || (role === "asesor" && usuario?.puede_editar === true);
  const [view, setView] = useState(() => sessionStorage.getItem("vistaActiva") || "inicio");
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [flash, setFlash] = useState("");
  const [comp, setComp] = useState([]);
  const [ofe, setOfe] = useState(seedOfe);
  const [base, setBase] = useState([]);
  const [baseSemester, setBaseSemester] = useState("2026-2");
  const [notif, setNotif] = useState([]);
  const [editingOffer, setEditingOffer] = useState(null);
  const [myComp, setMyComp] = useState(() => {
    const guardado = sessionStorage.getItem("usuario");
    return guardado ? JSON.parse(guardado).id_empresa || null : null;
  });
  const [contactoOferta, setContactoOferta] = useState(() => {
    const guardado = sessionStorage.getItem("contactoOferta");
    return guardado ? JSON.parse(guardado) : null;
  });
  const [myHv, setMyHv] = useState([]);
  const [hojasRevision, setHojasRevision] = useState([]);
  const [cargandoHojasRevision, setCargandoHojasRevision] = useState(false);
  const [editingHoja, setEditingHoja] = useState(false);
  const [hojaSeleccionada, setHojaSeleccionada] = useState(null);
  const [ofertasRevision, setOfertasRevision] = useState([]);
  const [ofertaSeleccionada, setOfertaSeleccionada] = useState(null);
  const [seguimiento, setSeguimiento] = useState([]);
  const [postulacionesApi, setPostulacionesApi] = useState([]);
  const [borradoresEnvio, setBorradoresEnvio] = useState(leerBorradoresEnvio);
  const [hojasRecibidas, setHojasRecibidas] = useState([]);
  const [sel, setSel] = useState({});
  const [cvf, setCvf] = useState("Todos");
  const [open, setOpen] = useState({ emp: true, est: true, coo: true });
  const [toast, setToast] = useState("");
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginTipo, setLoginTipo] = useState("empresa");
  const [contactoOpen, setContactoOpen] = useState(false);
  const tt = useRef();
  const oid = useRef(6);

  useEffect(() => {
    try {
      if (Object.keys(borradoresEnvio).length) {
        localStorage.setItem(CLAVE_BORRADORES_ENVIO, JSON.stringify({
          borradores: borradoresEnvio,
          cerradoEn: null,
        }));
      } else {
        localStorage.removeItem(CLAVE_BORRADORES_ENVIO);
      }
    } catch (error) {
      queueMicrotask(() => setFlash(`No fue posible guardar la selección temporal: ${error.message}`));
    }
  }, [borradoresEnvio]);

  useEffect(() => {
    const marcarCierre = () => {
      try {
        const guardado = localStorage.getItem(CLAVE_BORRADORES_ENVIO);
        if (!guardado) return;
        const datos = JSON.parse(guardado);
        localStorage.setItem(CLAVE_BORRADORES_ENVIO, JSON.stringify({
          ...datos,
          cerradoEn: Date.now(),
        }));
      } catch (error) {
        console.error("No fue posible registrar el cierre de la selección temporal:", error);
      }
    };

    window.addEventListener("pagehide", marcarCierre);
    return () => window.removeEventListener("pagehide", marcarCierre);
  }, []);

  useEffect(() => {
    obtenerEmpresas()
      .then(setComp)
      .catch((error) => setFlash(error.message));
  }, []);

  useEffect(() => {
    if (role === "empresa" && (!usuario?.token || usuario.primer_ingreso)) return;
    let vigente = true;
    obtenerOfertas(usuario)
      .then((ofertas) => vigente && setOfe((actuales) => {
        const unicas = new Map([...actuales, ...ofertas].map((oferta) => [String(oferta.id), oferta]));
        return [...unicas.values()];
      }))
      .catch((error) => vigente && setFlash(error.message));
    return () => { vigente = false; };
  }, [role, usuario]);

  useEffect(() => {
    if ((!staff && role !== "empresa") || !usuario?.token || usuario.primer_ingreso) return undefined;
    let vigente = true;
    const refrescar = () => {
      if (document.visibilityState !== "visible") return;
      obtenerOfertas(usuario)
        .then((nuevas) => {
          if (!vigente) return;
          setOfe((actuales) => nuevas.map((oferta) => ({
            ...oferta,
            as: actuales.find((actual) => actual.id === oferta.id)?.as || [],
          })));
        })
        .catch((error) => { if (vigente) console.error("No fue posible actualizar las ofertas:", error); });
    };
    const intervalo = setInterval(refrescar, 30000);
    window.addEventListener("focus", refrescar);
    return () => { vigente = false; clearInterval(intervalo); window.removeEventListener("focus", refrescar); };
  }, [staff, role, usuario]);

  useEffect(() => {
    if ((!staff && role !== "empresa") || !usuario?.token || usuario.primer_ingreso) return;

    let vigente = true;
    obtenerPostulaciones(usuario)
      .then((postulaciones) => {
        if (!vigente) return;
        setPostulacionesApi(postulaciones);
        if (staff) {
          setOfe((ofertas) => ofertas.map((oferta) => {
            const ofertaId = Number(String(oferta.id).replace(/^api-/, ""));
            return {
              ...oferta,
              as: postulaciones
                .filter((postulacion) => Number(postulacion.id_oferta) === ofertaId)
                .map((postulacion) => ({
                  s: Number(postulacion.id_hv),
                  pid: Number(postulacion.id_postulacion),
                  st: postulacion.estado,
                  enviado_empresa: Number(postulacion.enviado_empresa) === 1,
                })),
            };
          }));
        }
      })
      .catch((error) => vigente && setFlash(error.message));
    return () => { vigente = false; };
  }, [staff, role, usuario]);

  useEffect(() => {
    if (role !== "empresa" || !usuario?.token || usuario.primer_ingreso) return;

    let vigente = true;
    obtenerHojasRecibidas(usuario)
      .then((hojas) => vigente && setHojasRecibidas(hojas))
      .catch((error) => vigente && setFlash(error.message));
    return () => { vigente = false; };
  }, [role, usuario]);

  const cvs = hojasRevision
    .filter((hoja) => hoja.estado_revision === "Aprobada" && hoja.hoja_completa !== false)
    .map((hoja) => ({
      id: hoja.id_hv,
      n: hoja.nombres,
      pr: hoja.programa,
      nivel: hoja.nivel,
      perfil: hoja.perfil || "Hoja institucional",
      estado: hoja.estado_revision,
    }));

  useEffect(() => {
    if ((!staff && role !== "empresa") || !usuario?.token || usuario.primer_ingreso) return;

    let vigente = true;
    Promise.all([
      obtenerSeguimiento(usuario),
      obtenerNotificaciones(usuario),
    ])
      .then(([historial, notificaciones]) => {
        if (!vigente) return;
        setSeguimiento(historial);
        setNotif(notificaciones.map((item) => [
          item.mensaje,
          item.fecha ? String(item.fecha).slice(0, 10) : "ahora",
        ]));
      })
      .catch((error) => vigente && setFlash(error.message));
    return () => { vigente = false; };
  }, [staff, role, usuario]);

  useEffect(() => {
    if ((role !== "coordinador" && role !== "asesor") || usuario?.primer_ingreso || !baseSemester.trim()) return;
    let vigente = true;
    fetch(`${API_URL}/estudiantes?semestre=${encodeURIComponent(baseSemester)}`, {
      headers: usuario?.token
        ? { Authorization: 'Bearer ' + usuario.token }
        : {},
    })
      .then(async (response) => {
        const data = await leerRespuestaJson(response);
        if (!response.ok) throw new Error(data.error || "No fue posible cargar la lista de estudiantes.");
        if (!vigente) return;
        if (!vigente) return;
        setBase(data.map((student) => ({
          n: student.nombres,
          m: student.correo,
          d: student.documento,
          pr: student.programa,
          pf: "",
          cv: Number(student.hoja_registrada),
          nivel: student.nivel,
          orden: student.orden_lista,
          id: student.id_estudiante,
        })));
      })
      .catch((error) => vigente && setFlash(error.message));
    return () => { vigente = false; };
  }, [role, usuario, baseSemester]);

  const cargarHojasRevision = useCallback(async () => {
    const headers = usuario?.token
      ? { Authorization: "Bearer " + usuario.token }
      : {};
    setCargandoHojasRevision(true);
    try {
      const response = await fetch(`${API_URL}/hojas-vida`, { headers });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible cargar las hojas de vida.");
      setHojasRevision(Array.isArray(data) ? data : []);
    } finally {
      setCargandoHojasRevision(false);
    }
  }, [usuario]);

  useEffect(() => {
    if (!staff || usuario?.primer_ingreso) return;
    cargarHojasRevision().catch((error) => setFlash(error.message));
  }, [cargarHojasRevision, staff, usuario?.primer_ingreso]);

  const cargarOfertasRevision = useCallback(async () => {
    const headers = usuario?.token
      ? { Authorization: "Bearer " + usuario.token }
      : {};
    const response = await fetch(`${API_URL}/ofertas/revision`, { headers });
    const data = await leerRespuestaJson(response);
    if (!response.ok) throw new Error(data.error || "No fue posible cargar las ofertas.");
    setOfertasRevision(data);
  }, [usuario]);

  useEffect(() => {
    if (!staff || usuario?.primer_ingreso) return;
    cargarOfertasRevision().catch((error) => setFlash(error.message));
  }, [cargarOfertasRevision, staff, usuario?.primer_ingreso]);

  const editingHojaRef = useRef(false);
  useEffect(() => { editingHojaRef.current = editingHoja; }, [editingHoja]);
  const [refrescoEstudiante, setRefrescoEstudiante] = useState(0);
  useEffect(() => {
    if (role !== "estudiante" || !usuario?.token) return undefined;
    const refrescar = () => {
      if (document.visibilityState === "visible" && !editingHojaRef.current) {
        setRefrescoEstudiante((valor) => valor + 1);
      }
    };
    const intervalo = setInterval(refrescar, 15000);
    document.addEventListener("visibilitychange", refrescar);
    window.addEventListener("focus", refrescar);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", refrescar);
      window.removeEventListener("focus", refrescar);
    };
  }, [role, usuario?.token]);

  useEffect(() => {
    if (role !== "estudiante" || !usuario?.token || usuario.primer_ingreso) return;
    let vigente = true;
    fetch(`${API_URL}/hojas-vida/mia`, {
      headers: { Authorization: "Bearer " + usuario.token },
    })
      .then(async (response) => {
        const data = await leerRespuestaJson(response);
        if (response.status === 404) return;
        if (!response.ok) throw new Error(data.error || "No fue posible consultar tu hoja de vida.");
        if (!vigente || editingHojaRef.current) return;
        const hoja = {
          id: data.id_hv,
  n: data.nombres,
  pr: data.programa,
  perfil: data.perfil,
  estado: data.estado_revision,
  observaciones: data.observaciones_revision,
  fecha: data.fecha_revision,
  datos: data.datos_formulario,
  tiene_foto: Number(data.tiene_foto) === 1,
  foto_url: `${API_URL}/hojas-vida/mia/foto`,
        };
        setMyHv([hoja]);
      })
      .catch((error) => vigente && refrescoEstudiante === 0 && setFlash(error.message));
    return () => { vigente = false; };
  }, [role, usuario, refrescoEstudiante]);

  useEffect(() => {
    if (role !== "estudiante" || !usuario?.token || usuario.primer_ingreso) return;
    let vigente = true;
    obtenerNotificaciones(usuario)
      .then((notificaciones) => {
        if (!vigente) return;
        setNotif(notificaciones.map((item) => [
          item.mensaje,
          item.fecha ? String(item.fecha).slice(0, 10) : "ahora",
        ]));
      })
      .catch((error) => vigente && refrescoEstudiante === 0 && setFlash(error.message));
    return () => { vigente = false; };
  }, [role, usuario, refrescoEstudiante]);

  const mine = comp.find((c) => c.id === myComp) || null;
  const hab = comp.filter((c) => c.e === "habilitada");
  const pend = comp.filter((c) => c.e === "pendiente").length;
  const can = (k) => {
    if (k === "asesores") return role === "coordinador";
    if (k === "config") return false;
    if (k === "hojas-recibidas") {
      return role === "empresa" && Boolean(usuario?.token) && !usuario.primer_ingreso;
    }
    if (k === "postulaciones") {
      return Boolean(usuario && staff);
    }
    if (k === "seguimiento") {
      return Boolean(usuario?.token && !usuario.primer_ingreso && (staff || role === "empresa"));
    }
    if (k === "base") return role === "coordinador" || role === "asesor";
    if (k === "notificaciones-estudiante" || k === "notificaciones-coordinacion") {
      return role === "estudiante"
        ? k === "notificaciones-estudiante"
        : staff && k === "notificaciones-coordinacion";
    }
    if (role === "estudiante") return ["inicio", "hojas", "notificaciones-estudiante"].includes(k);
    if (staff) {
      const opcionesCoordinacion = [
        "inicio",
        "base",
        "lista",
        "revision-hojas",
        "revision-ofertas",
        "tablero",
        "postulaciones",
        "seguimiento",
        "notificaciones-coordinacion",
      ];
      if (role === "asesor" && k === "lista") return false;
      return opcionesCoordinacion.includes(k);
    }

    return (
      k === "inicio" ||
      !usuario ||
      k === "empresas" ||
      staff ||
      (role === "empresa" &&
        (k === "ofertas" || k === "actualizar-empresa" || k === "hojas-recibidas"))
    );
  };
  const menuItemVisible = (groupId, viewId) => {
    if (!can(viewId)) return false;
    if (groupId !== "coo") return true;
    if (!staff) return false;
    if (role === "asesor" && viewId === "lista") return false;
    return true;
  };
  const k = can(view) ? view : "inicio";
  const sinTitulo = k !== "inicio";
  // Una empresa que pudo iniciar sesión ya fue habilitada por Coordinación.
  // No debe bloquearse solo porque la lista pública tarde en recargarse.
  const locked = role === "empresa" && usuario.activo === false;
  const showPw = usuario?.primer_ingreso === true;

const go = (v, m = "") => {
  setView(v);
  sessionStorage.setItem("vistaActiva", v);

  if (!usuario && (v === "ofertas" || v === "hojas")) {
    setLoginTipo(v === "hojas" ? "estudiante" : "empresa");
    setLoginOpen(true);
    return;
  }

  if (v === "revision-hojas" && usuario?.token && !usuario.primer_ingreso) {
    cargarHojasRevision().catch((error) => setFlash(error.message));
  }

  setFlash(m);
};
const abrirCoordinacion = () => {
  if (staff) {
    setOpen((actual) => ({ ...actual, coo: !actual.coo }));
    return;
  }

  setView("inicio");
  setLoginTipo("coordinacion");
  setLoginOpen(true);
};
const closeLogin = () => {
  setLoginOpen(false);
  setLoginTipo("empresa");
  setView("inicio");
  sessionStorage.setItem("vistaActiva", "inicio");
  setFlash("");
};
  const say = (m) => { setToast(m); clearTimeout(tt.current); tt.current = setTimeout(() => setToast(""), 4200); };
  const limpiarDatosDeSesion = () => {
    setMyHv([]);
    setEditingHoja(false);
    setHojasRevision([]);
    setHojaSeleccionada(null);
    setOfertasRevision([]);
    setOfertaSeleccionada(null);
    setSeguimiento([]);
    setPostulacionesApi([]);
    setHojasRecibidas([]);
    setBase([]);
    setNotif([]);
    setOfe(seedOfe);
    setEditingOffer(null);
    setSel({});
    setMyComp(null);
    setBorradoresEnvio({});
  };
  const login = (data) => {
    sessionStorage.setItem("usuario", JSON.stringify(data));
    limpiarDatosDeSesion();
    setUsuario(data);
    setLoginOpen(false);
    const initialView = data.id_rol === 3 ? "hojas" : data.id_rol === 2 ? "ofertas" : "inicio";
    setView(initialView);
    sessionStorage.setItem("vistaActiva", initialView);
    setFlash(`Sesión iniciada como ${data.rol}.`);
  };
  const logout = async () => {
    if (usuario?.token) {
      try {
        await fetch(`${API_URL}/usuarios/sesion`, {
          method: "DELETE",
          headers: { Authorization: "Bearer " + usuario.token },
        });
      } catch (error) {
        setFlash(`No fue posible invalidar la sesión en el servidor: ${error.message}`);
      }
    }
    sessionStorage.removeItem("usuario");
    sessionStorage.removeItem("contactoOferta");
    sessionStorage.removeItem("vistaActiva");
    localStorage.removeItem(CLAVE_BORRADORES_ENVIO);
    setUsuario(null);
    limpiarDatosDeSesion();
    setContactoOferta(null);
    setHojasRecibidas([]);
    setView("inicio");
    setConfirmLogoutOpen(false);
    setFlash("Sesión cerrada.");
  };

  /* Empresas */
  const registerCompany = async (data) => {
    const mensajeConexion = "No pudimos confirmar el registro. Antes de intentarlo de nuevo, consulta con coordinación si la empresa quedó registrada.";
    let response;
    try {
      response = await fetch(`${API_URL}/empresas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nit: data.nit,
          razon_social: data.n,
          sector: data.act,
          direccion: data.dir,
          telefono: data.tel,
          telefono_lider: data.c1.t,
          nombres_lider: data.c1.n,
          correo_lider: data.c1.m,
          correo: data.mail,
          cedula: data.ced,
          pagina_web: data.web,
          cargo_lider: data.c1.c,
        }),
      });
    } catch (error) {
      console.error("No se pudo completar la solicitud de registro de empresa", error);
      throw new Error(mensajeConexion, { cause: error });
    }
    const result = await leerRespuestaJson(response, mensajeConexion);
    if (!response.ok) {
      throw new Error(result.error || "No fue posible registrar la empresa.");
    }

    const co = { ...data, id: result.id_empresa, fecha: hoy(), e: "pendiente", first: false };
    setComp((cs) => [...cs, co]);
    if (role === "empresa") {
      setMyComp(co.id);
      go("empresas", result.mensaje);
    } else {
      go(role === "visitante" ? "empresas" : "lista", result.mensaje);
    }
  };
  const updateCompany = async (data) => {
  const response = await fetch(`${API_URL}/empresas/${data.id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: "CompanyUpdate " + data.updateToken,
    },
    body: JSON.stringify({
      razon_social: data.n,
      sector: data.act,
      direccion: data.dir,
      telefono: data.tel,
      pagina_web: data.web,
      contacto: {
        nombres: data.c1.n,
        cargo: data.c1.c,
        telefono: data.c1.t,
      },
    }),
  });

  const result = await leerRespuestaJson(response);
  if (!response.ok) {
    throw new Error(result.error || "No fue posible actualizar la empresa.");
  }

  setComp((companies) =>
    companies.map((company) =>
      company.id === data.id
        ? {
            ...company,
            n: data.n,
            act: data.act,
            dir: data.dir,
            tel: data.tel,
            web: data.web,
            c1: data.c1,
          }
        : company,
    ),
  );

  go("empresas", result.mensaje);
};
  const activate = async (c) => {
    try {
      const response = await fetch(`${API_URL}/empresas/${c.id}/activar`, {
        method: "PATCH",
        headers: usuario?.token ? { Authorization: "Bearer " + usuario.token } : {},
      });
      const result = await leerRespuestaJson(response);
      if (!response.ok) {
        throw new Error(result.error || "No fue posible activar la empresa.");
      }
      setComp((cs) => cs.map((x) => (x.id === c.id ? { ...x, e: "habilitada", pass: x.ced, first: true } : x)));
      go("lista", result.mensaje);
    } catch (activationError) {
      say(activationError.message);
    }
  };
  const reenviarCorreoEmpresa = async (c) => {
    try {
      const response = await fetch(`${API_URL}/empresas/${c.id}/reenviar-habilitacion`, {
        method: "POST",
        headers: usuario?.token ? { Authorization: "Bearer " + usuario.token } : {},
      });
      const result = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(result.error || "No fue posible reenviar el correo.");
      go("lista", result.mensaje);
    } catch (error) {
      go("lista", error.message);
    }
  };
  const reject = (c) => {
    setComp((cs) => cs.filter((x) => x.id !== c.id));
    if (c.id === myComp) setMyComp(null);
    go("lista", "Registro rechazado.");
  };
  const changePw = (data) => {
    sessionStorage.setItem("usuario", JSON.stringify(data));
    setUsuario(data);
    say("Contraseña actualizada. Bienvenido.");
  };

  /* Ofertas */
    const addOferta = async (o) => {
    const c = o.c || mine?.n;
    if (!usuario) throw new Error("Inicia sesión antes de publicar una oferta.");

    if (role === "empresa") {
      const areaPorPerfil = {
        Programador: 1,
        Documentador: 2,
        "Pruebas de software": 3,
        "Mantenimiento y soporte": 4,
      };

      const idOferta = editingOffer
        ? String(editingOffer.id).replace(/^api-/, "")
        : null;

      const datosOferta = {
        id_area: editingOffer?.idArea || areaPorPerfil[o.perfil] || 1,
        titulo: o.t,
        perfil: o.perfil,
        programa_academico: o.pg,
        prioridad: o.p,
        descripcion: o.d,
        funciones: o.funciones,
        experiencia: o.experiencia,
        herramientas: o.herramientas,
        genero: o.genero,
        cupos: o.cant ? Number(o.cant) : null,
        ciudad: o.ciu || null,
        estado: editingOffer?.estado || "Disponible",
        fecha_inicio: o.inicio || null,
      };

      const response = await fetch(
        editingOffer
          ? `${API_URL}/ofertas/${idOferta}`
          : `${API_URL}/ofertas`,
        {
          method: editingOffer ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(usuario?.token ? { Authorization: "Bearer " + usuario.token } : {}),
          },
          body: JSON.stringify(
            editingOffer
              ? datosOferta
              : {
                  ...datosOferta,
                  id_empresa: contactoOferta.id_empresa,
                  id_lider: contactoOferta.id_lider,
                }
          ),
        }
      );

      const result = await leerRespuestaJson(response);
      if (!response.ok) {
        throw new Error(
          result.error ||
          (editingOffer
            ? "No fue posible actualizar la oferta."
            : "No fue posible publicar la oferta.")
        );
      }

      const ofertasActualizadas = await obtenerOfertas(usuario);
      setOfe(ofertasActualizadas);
      setEditingOffer(null);
      go(
        "ofertas",
        editingOffer
          ? "Oferta actualizada."
          : "Oferta enviada a revisión. Estado actual: Esperando aprobación."
      );
      return;
    }

    if (editingOffer) {
      const idOferta = String(editingOffer.id).replace(/^api-/, "");
      setOfe((ofertas) => ofertas.map((oferta) =>
        String(oferta.id).replace(/^api-/, "") === idOferta
          ? { ...oferta, ...o, c }
          : oferta
      ));
      setEditingOffer(null);
      go("ofertas", "Oferta actualizada.");
      return;
    }

    setOfe((ofertas) => [
      { ...o, c, id: oid.current++, w: "ahora", as: [] },
      ...ofertas,
    ]);
    go("ofertas", "Oferta publicada.");
  };
      const editOferta = (oferta) => {
    setEditingOffer(oferta);
    go("ofertas");
  };

      const toggleEstadoOferta = async (oferta) => {
        const id = String(oferta.id).replace(/^api-/, "");
        const nuevoEstado = oferta.estado === "Pausada" ? "Disponible" : "Pausada";
        const headers = { "Content-Type": "application/json" };
        if (usuario?.token) headers.Authorization = "Bearer " + usuario.token;

        try {
          const response = await fetch(`${API_URL}/ofertas/${id}/estado`, {
            method: "PATCH",
            headers,
            body: JSON.stringify({ estado: nuevoEstado }),
          });
          const result = await leerRespuestaJson(response);
          if (!response.ok) throw new Error(result.error || "No fue posible cambiar el estado de la oferta.");
          const actualizadas = await obtenerOfertas(usuario);
          setOfe((actuales) => actualizadas.map((item) => ({
            ...item, as: actuales.find((actual) => actual.id === item.id)?.as || [],
          })));
          say(result.mensaje);
        } catch (error) {
          say(error.message);
        }
      };

  const republicarOferta = async (oferta) => {
    if (!window.confirm(`¿Enviar «${oferta.t}» nuevamente a revisión? La vigencia comenzará cuando coordinación la apruebe.`)) return;
    try {
      const id = String(oferta.id).replace(/^api-/, "");
      const response = await fetch(`${API_URL}/ofertas/${id}/republicar`, {
        method: "PATCH",
        headers: { Authorization: "Bearer " + usuario.token },
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible volver a enviar la oferta.");
      const actualizadas = await obtenerOfertas(usuario);
      setOfe(actualizadas);
      say(data.mensaje);
    } catch (error) {
      say(error.message);
    }
  };

  const deleteOferta = async (oferta) => {
    if (!window.confirm(`¿Deseas eliminar «${oferta.t}»?`)) return;

    const id = String(oferta.id).replace(/^api-/, "");

    try {
      const response = await fetch(`${API_URL}/ofertas/${id}`, {
        method: "DELETE",
        headers: usuario?.token ? { Authorization: "Bearer " + usuario.token } : {},
      });
      const result = await leerRespuestaJson(response);

      if (!response.ok) {
        throw new Error(result.error || "No fue posible eliminar la oferta.");
      }

      const ofertasActualizadas = await obtenerOfertas(usuario);
      setOfe(ofertasActualizadas);
      say(result.mensaje);
    } catch (deleteError) {
      say(deleteError.message);
    }
  };
  const revisarHoja = async (idHoja, estado, observaciones = "") => {
  if (estado === "Requiere corrección" && !observaciones.trim()) {
    say("Escribe las correcciones que debe realizar el estudiante.");
    return;
  }

  const headers = {
    "Content-Type": "application/json",
  };

  if (usuario?.token) {
    headers.Authorization = "Bearer " + usuario.token;
  }

  const response = await fetch(`${API_URL}/hojas-vida/${idHoja}/revision`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ estado, observaciones }),
  });

  const data = await leerRespuestaJson(response);

  if (!response.ok) {
    say(data.error || "No fue posible revisar la hoja de vida.");
    return;
  }

  say(data.mensaje);
  await cargarHojasRevision();
};
  const verHojaCompleta = async (idHoja) => {
    const headers = usuario?.token
      ? { Authorization: "Bearer " + usuario.token }
      : {};
    const response = await fetch(`${API_URL}/hojas-vida/${idHoja}`, { headers });
    const data = await leerRespuestaJson(response);
    if (!response.ok) {
      say(data.error || "No fue posible consultar la hoja de vida.");
      return;
    }
    setHojaSeleccionada({
      ...data,
      tiene_foto: Number(data.tiene_foto) === 1,
      foto_url: `${API_URL}/hojas-vida/${idHoja}/archivo/foto`,
    });
  };
  const verHojaRecibida = async (idHoja) => {
    const headers = usuario?.token
      ? { Authorization: "Bearer " + usuario.token }
      : {};
    try {
      const response = await fetch(`${API_URL}/envios/empresa/hojas-vida/${idHoja}`, { headers });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible consultar la hoja de vida.");
      setHojaSeleccionada({
        ...data,
        tiene_foto: Number(data.tiene_foto) === 1,
        foto_url: `${API_URL}/envios/empresa/hojas-vida/${idHoja}/foto`,
      });
    } catch (error) {
      say(error.message);
    }
  };
  const revisarOferta = async (idOferta, estado) => {
    const headers = { "Content-Type": "application/json" };
    if (usuario?.token) headers.Authorization = "Bearer " + usuario.token;

    const response = await fetch(`${API_URL}/ofertas/${idOferta}/revision`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ estado }),
    });
    const data = await leerRespuestaJson(response);
    if (!response.ok) {
      say(data.error || "No fue posible revisar la oferta.");
      return;
    }
    say(data.mensaje);
    await cargarOfertasRevision();
    const ofertasActualizadas = await obtenerOfertas(usuario);
    setOfe(ofertasActualizadas);
  };
  const assign = (id, ids) => {
    const o = ofe.find((x) => x.id === id);
    if (!o) return say("No se encontró la oferta seleccionada.");
    if (o.estado === "Pausada") {
      say("Esta oferta está pausada. Reactívala antes de asignar hojas de vida.");
      return;
    }
    const borradoresOferta = borradoresEnvio[id] || [];
    const fresh = ids.filter((i) => !o.as.some((a) => a.s === i) && !borradoresOferta.includes(i));
    if (!fresh.length) return say("Esas hojas de vida ya estaban en esta oferta.");
    setBorradoresEnvio((actuales) => ({
      ...actuales,
      [id]: [...(actuales[id] || []), ...fresh],
    }));
    setSel({});
    say(`${fresh.length} hoja(s) agregada(s) a la selección de «${o.t}». No se guardarán ni notificarán hasta enviarlas.`);
  };
  const removeDraft = (id, idHoja) => {
    setBorradoresEnvio((actuales) => {
      const restantes = (actuales[id] || []).filter((idActual) => idActual !== idHoja);
      if (!restantes.length) {
        const siguientes = { ...actuales };
        delete siguientes[id];
        return siguientes;
      }
      return { ...actuales, [id]: restantes };
    });
  };
  const sendOffer = async (id, ids) => {
    const idsUnicos = [...new Set(ids.map(Number))];
    if (!idsUnicos.length) return say("Primero agrega hojas de vida a la selección.");
    const idOferta = Number(String(id).replace(/^api-/, ""));
    const headers = {
      "Content-Type": "application/json",
      ...(usuario?.token ? { Authorization: "Bearer " + usuario.token } : {}),
    };

    try {
      const response = await fetch(`${API_URL}/envios`, {
        method: "POST",
        headers,
        body: JSON.stringify({ id_oferta: idOferta, ids_hv: idsUnicos }),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible enviar las hojas de vida.");

      const postulacionesEnviadas = data.postulaciones || [];
      const postulacionesPorHoja = new Map(postulacionesEnviadas.map((postulacion) => [
        Number(postulacion.id_hv),
        postulacion,
      ]));
      setOfe((ofertas) => ofertas.map((oferta) => {
        if (oferta.id !== id) return oferta;
        const asignacionesActuales = new Map(oferta.as.map((asignacion) => [asignacion.s, asignacion]));
        for (const idHoja of idsUnicos) {
          const postulacion = postulacionesPorHoja.get(idHoja);
          const asignacionActual = asignacionesActuales.get(idHoja);
          asignacionesActuales.set(idHoja, {
            ...asignacionActual,
            s: idHoja,
            pid: Number(postulacion?.id_postulacion || asignacionActual?.pid),
            st: postulacion?.estado || asignacionActual?.st || "Pendiente",
            enviado_empresa: true,
          });
        }
        return { ...oferta, as: [...asignacionesActuales.values()] };
      }));
      setPostulacionesApi((postulaciones) => {
        const porClave = new Map(postulaciones.map((postulacion) => [
          `${postulacion.id_oferta}:${postulacion.id_hv}`,
          postulacion,
        ]));
        postulacionesEnviadas.forEach((postulacion) => {
          porClave.set(`${idOferta}:${postulacion.id_hv}`, {
            ...postulacion,
            id_oferta: idOferta,
          });
        });
        return [...porClave.values()];
      });
      setBorradoresEnvio((actuales) => {
        const siguientes = { ...actuales };
        delete siguientes[id];
        return siguientes;
      });
      say(data.mensaje);
    } catch (error) {
      say(error.message);
    }
  };
  const unassign = async (id, s) => {
    if ((borradoresEnvio[id] || []).includes(s)) {
      removeDraft(id, s);
      return;
    }
    const asignacion = ofe.find((x) => x.id === id)?.as.find((a) => a.s === s);
    if (!asignacion?.pid) return say("Esta postulación todavía no está guardada.");
    const headers = usuario?.token
      ? { Authorization: "Bearer " + usuario.token }
      : {};
    try {
      const response = await fetch(`${API_URL}/postulaciones/${asignacion.pid}`, { method: "DELETE", headers });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible retirar la postulación.");
      setOfe((os) => os.map((x) => (x.id === id ? { ...x, as: x.as.filter((a) => a.s !== s) } : x)));
      setPostulacionesApi((actuales) => actuales.filter((postulacion) => Number(postulacion.id_hv) !== Number(s)));
      say("Postulación retirada.");
    } catch (error) {
      say(error.message);
    }
  };

  const registrarSeguimiento = async (idPostulacion, estado, observacion = "") => {
    if (!idPostulacion) {
      say("La postulación aún no está guardada en la base de datos.");
      return false;
    }
    const headers = {
      "Content-Type": "application/json",
      ...(usuario?.token
        ? { Authorization: "Bearer " + usuario.token }
        : {}),
    };
    try {
      const response = await fetch(`${API_URL}/seguimiento`, {
        method: "POST",
        headers,
        body: JSON.stringify({ id_postulacion: idPostulacion, estado, observacion }),
      });
      const data = await leerRespuestaJson(response);
      if (!response.ok) throw new Error(data.error || "No fue posible registrar el seguimiento.");
      const historial = await obtenerSeguimiento(usuario);
      setSeguimiento(historial);
      const postulacionesActualizadas = await obtenerPostulaciones(usuario);
      setPostulacionesApi(postulacionesActualizadas);
      say(data.mensaje);
      return true;
    } catch (error) {
      say(error.message);
      return false;
    }
  };

  /* Estudiantes */
  const addHoja = async (f, foto) => {
    const formData = new FormData();
    formData.append("datos", JSON.stringify(f));
    if (foto) formData.append("foto", foto);
    const response = await fetch(`${API_URL}/hojas-vida`, {
      method: "POST",
      headers: { Authorization: "Bearer " + usuario.token },
      body: formData,
    });
    const data = await leerRespuestaJson(response);
    if (!response.ok) throw new Error(data.error || "No fue posible guardar la hoja de vida.");
    const hoja = {
      id: data.id_hv,
      n: usuario.nombres,
      pr: usuario.programa || "Programa registrado",
      perfil: "Hoja institucional",
      estado: "Pendiente",
      datos: f,
      tiene_foto: Boolean(foto),
      foto_url: `${API_URL}/hojas-vida/mia/foto`,
    };
    setMyHv([hoja]);
    setBase((items) => items.map((student) => (
      student.m === usuario.correo ? { ...student, cv: 1 } : student
    )));
    go("hojas", data.mensaje);
  };
  const updateHoja = async (f, foto) => {
    const formData = new FormData();
    formData.append("datos", JSON.stringify(f));
    if (foto) formData.append("foto", foto);
    const response = await fetch(`${API_URL}/hojas-vida/${myHv[0].id}`, {
      method: "PUT",
      headers: { Authorization: "Bearer " + usuario.token },
      body: formData,
    });
    const data = await leerRespuestaJson(response);
    if (!response.ok) throw new Error(data.error || "No fue posible guardar las correcciones.");
    setEditingHoja(false);
    setMyHv((items) => items.map((hoja) => ({
      ...hoja,
      estado: "Pendiente",
      observaciones: null,
      datos: f,
      tiene_foto: hoja.tiene_foto || Boolean(foto),
    })));
    go("hojas", data.mensaje);
  };
  const loadBase = async (file, semester) => {
    const formData = new FormData();
    formData.append("archivo", file);
    formData.append("semestre", semester);
    const response = await fetch(`${API_URL}/estudiantes/listas`, {
      method: "POST",
      headers: usuario?.token
        ? { Authorization: 'Bearer ' + usuario.token }
        : {},
      body: formData,
    });
    const data = await leerRespuestaJson(response);
    if (!response.ok) throw new Error(data.error || "No fue posible cargar la planilla.");
    setBase(data.estudiantes.map((student) => ({
      n: student.nombres,
      m: student.correo,
      d: student.documento,
      pr: student.programa,
      pf: "",
      cv: Number(student.hoja_registrada),
      nivel: student.nivel,
      orden: student.orden_lista,
      id: student.id_estudiante,
    })));
    setBaseSemester(semester);
    go("base", data.mensaje);
  };
  const changeBaseSemester = (semester) => {
    setBaseSemester(semester);
    setBase([]);
  };
  const refrescarBase = async () => {
    const response = await fetch(`${API_URL}/estudiantes?semestre=${encodeURIComponent(baseSemester)}`, {
      headers: { Authorization: `Bearer ${usuario.token}` },
    });
    const data = await leerRespuestaJson(response);
    if (!response.ok) throw new Error(data.error || "No fue posible consultar los estudiantes.");
    setBase(data.map((student) => ({
      n: student.nombres, m: student.correo, d: student.documento, pr: student.programa,
      pf: "", cv: Number(student.hoja_registrada), nivel: student.nivel,
      orden: student.orden_lista, id: student.id_estudiante,
    })));
  };

  /* ───── Vistas ───── */
  const views = {
    inicio: () => {
      if (role === "estudiante") return <><Promo h="Envía tu hoja de vida" p="Estás en la base de estudiantes habilitados del semestre. Regístrala para que te postulen a las ofertas." b="Enviar hoja de vida" onClick={() => go("hojas")} /><News /></>;
      if (role === "empresa") {
        const h = mine && mine.e === "habilitada";
        return <><Promo
          h={h ? "Crea tu oferta de práctica" : "Registra tu empresa"}
          p={h ? "Publica el perfil del practicante que necesitas." : mine ? "Coordinación está validando tu registro." : "Primero coordinación valida tu empresa y la activa para que puedas crear ofertas."}
          b={h ? "Crear oferta" : mine ? "Ver estado" : "Registrar empresa"} onClick={() => go(h ? "ofertas" : "empresas")} /><News /></>;
      }
      if (role === "visitante") return <><Promo h="Registro de empresas" p="Las empresas pueden registrarse y esperar la habilitación de la Coordinación." b="Registrar empresa" onClick={() => go("empresas")} /><News /></>;
      return <>
        {role === "coordinador" && pend > 0 && <div className="ok">{pend} empresa(s) esperan tu activación. <a href="#" onClick={(e) => { e.preventDefault(); go("lista"); }}>Revisar</a></div>}
        <Card h="Ofertas recientes" x={<a href="#" onClick={(e) => { e.preventDefault(); go("tablero"); }}>Ver todas</a>}>
          <OfertaRows
            list={ofe.slice(0, 4)}
            puedeEditar={puedeEditarStaff}
            onEdit={editOferta}
            onDelete={deleteOferta}
            onToggleState={toggleEstadoOferta}
            onRepublicar={republicarOferta}
          />
        </Card>
        <div className="duo"><Promo h="Asigna candidatos a las ofertas" p="Arrastra hojas de vida técnicas y tecnológicas hasta cada oferta." b="Ir a ofertas de empleo" onClick={() => go("tablero")} /><News /></div>
      </>;
    },
    "revision-hojas": () => (
      <Card h="Revisión de hojas de vida" x={SOLO}>
        <div className="grid">
          {hojasRevision.map((hoja) => (
            <div className="card" key={hoja.id_hv}>
              <span className="logo" style={{ marginBottom: 8 }}>{hoja.nombres?.[0] || "E"}</span>
              <b>{hoja.nombres}</b>
              <small>{hoja.programa} · {hoja.nivel}</small>
              <span className={`tag ${hoja.estado_revision === "Requiere corrección" ? "hi" : ""}`} style={{ display: "inline-block", margin: "10px 0" }}>
                {hoja.estado_revision || "Pendiente"}
              </span>
              {hoja.observaciones_revision && (
                <p style={{ color: "#b42323" }}><b>Correcciones:</b> {hoja.observaciones_revision}</p>
              )}
              <div style={{ display: "grid", gap: 8 }}>
                <button className="btn" style={{ padding: "7px 12px", background: "var(--chip)", color: "var(--ink)" }} onClick={() => verHojaCompleta(hoja.id_hv)}>
                  Ver hoja completa
                </button>
                {puedeEditarStaff && (hoja.estado_revision === "Aprobada" ? (
                  <button
                    className="btn"
                    style={{ padding: "7px 12px" }}
                    onClick={() => {
                      if (window.confirm("¿Deseas anular la aprobación de esta hoja?")) {
                        revisarHoja(hoja.id_hv, "Pendiente");
                      }
                    }}
                  >
                    Anular aprobación
                  </button>
                ) : (
                  <>
                    <button className="btn" style={{ padding: "7px 12px" }} onClick={() => revisarHoja(hoja.id_hv, "Aprobada")}>
                      Aprobar hoja
                    </button>
                    <button className="btn" style={{ padding: "7px 12px" }} onClick={() => {
                      const observaciones = window.prompt("Escribe las correcciones que debe realizar el estudiante:");
                      if (observaciones !== null) revisarHoja(hoja.id_hv, "Requiere corrección", observaciones);
                    }}>
                      Solicitar corrección
                    </button>
                  </>
                ))}
              </div>
            </div>
          ))}
          {cargandoHojasRevision && <div className="empty">Cargando hojas de vida...</div>}
          {!cargandoHojasRevision && !hojasRevision.length && <div className="empty">No hay hojas de vida registradas.</div>}
        </div>
      </Card>
    ),
    "revision-ofertas": () => (
      <Card h="Revisión de ofertas" x={SOLO}>
        <div className="grid">
          {ofertasRevision.map((oferta) => (
            <div className="card" key={oferta.id_oferta}>
              <b className="offer-title">{oferta.titulo}</b>
              <small>{oferta.empresa} · {oferta.area}</small>
              <span className={`tag ${oferta.estado === "Rechazada" ? "hi" : ""}`} style={{ display: "inline-block", margin: "10px 0" }}>
                {oferta.estado}
              </span>
              <p>{oferta.descripcion || "Sin descripción."}</p>
              <div style={{ display: "grid", gap: 8 }}>
                <button className="btn" style={{ padding: "7px 12px", background: "var(--chip)", color: "var(--ink)" }} onClick={() => setOfertaSeleccionada(oferta)}>
                  Revisar oferta completa
                </button>
                {puedeEditarStaff && ["Pendiente de aprobación", "Rechazada"].includes(oferta.estado) && (
                  <button className="btn" style={{ padding: "7px 12px" }} onClick={() => revisarOferta(oferta.id_oferta, "Disponible")}>
                    Aprobar y publicar
                  </button>
                )}
                {puedeEditarStaff && ["Pendiente de aprobación", "Disponible", "Publicada", "Pausada"].includes(oferta.estado) && (
                  <button className="btn" style={{ padding: "7px 12px", background: "var(--chip)", color: "var(--ink)" }} onClick={() => revisarOferta(oferta.id_oferta, "Rechazada")}>
                    Rechazar oferta
                  </button>
                )}
              </div>
            </div>
          ))}
          {!ofertasRevision.length && <div className="empty">No hay ofertas para revisar.</div>}
        </div>
      </Card>
    ),
    empresas: () => {
      if (role === "empresa" && mine) {
        if (mine.e === "pendiente") return <Card h="Registro en validación" x={<span className="tag">Pendiente</span>}><p style={{ margin: 0 }}>Espera mientras coordinación habilita a <b>{mine.n}</b>. Te avisaremos al correo <b>{mine.mail}</b> cuando puedas ingresar.</p></Card>;
        return (
  <Card h="Mi empresa">
    <Item
      l={mine.n[0]}
      t={mine.n}
      s={`NIT ${mine.nit} · ${mine.mail}`}
      tag="Activa"
      hi
    />

    <p style={{ margin: "12px 0 0", display: "flex", gap: 10 }}>
      <button
        className="btn"
        style={{ padding: "10px 18px" }}
        onClick={() => go("ofertas")}
      >
        Crear una oferta
      </button>

      <button
        className="btn"
        style={{ padding: "10px 18px" }}
        onClick={() => go("actualizar-empresa")}
      >
        Actualizar empresa
      </button>
    </p>
  </Card>
);
      }
      return <RegistroEmpresa comps={comp} onSubmit={registerCompany} onUpdate={updateCompany} />;
    },
   "actualizar-empresa": () => <>
     {mine && <ActualizarEmpresaVerificada company={mine} onSubmit={updateCompany} onCancel={() => go("empresas")} />}
     {role === "empresa" && mine && <ContactosEmpresa idEmpresa={mine.id} token={usuario.token} />}
   </>,
    "hojas-recibidas": () => (
      <Card h="Hojas de vida recibidas" x={<span className="tag">Solo ofertas de tu empresa</span>}>
        {hojasRecibidas.length
          ? agruparHojasPorOferta(hojasRecibidas).map((grupo) => (
            <section key={grupo.idOferta}>
              <h4>{grupo.oferta}</h4>
              {grupo.hojas.map((hoja) => (
                <Item
                  key={`${hoja.id_envio}-${hoja.id_hv}`}
                  l={hoja.estudiante?.[0] || "E"}
                  t={hoja.estudiante}
                  s={hoja.perfil || "Perfil no especificado"}
                  s2={`Recibida el ${new Date(`${String(hoja.fecha).slice(0, 10)}T12:00:00`).toLocaleDateString("es-CO")}`}
                  tag="Recibida"
                >
                  <button
                    className="btn"
                    style={{ padding: "7px 12px" }}
                    onClick={() => verHojaRecibida(hoja.id_hv)}
                  >
                    Ver hoja de vida
                  </button>
                </Item>
              ))}
            </section>
          ))
          : <div className="empty">Aún no has recibido hojas de vida. Cuando Coordinación las envíe, aparecerán aquí.</div>}
      </Card>
    ),
    lista: () => {
      const co = role === "coordinador";
      const rows = comp.map((c) => c).sort((a, b) => (a.e === "pendiente" ? 0 : 1) - (b.e === "pendiente" ? 0 : 1) || a.n.localeCompare(b.n));
      return <Card h={`Activar empresas${pend ? ` · ${pend} pendiente(s)` : ""}`} x={SOLO}>
        <p className="hint">Revisa los datos de cada empresa y actívala. Al activarla, su clave inicial queda igual a la cédula registrada.</p>
        {rows.map((c) => (
          <Item key={c.id} l={c.n[0]} t={c.n} s={[`NIT ${c.nit}`, c.act, [c.ciu, c.dep].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
            s2={<>Contacto: {c.c1.n} · {c.c1.m} · {c.c1.t}{c.fecha && <> · Activación: {fechaPublicacionVisible(c.fecha).slice(0, 5)}</>}{c.web && <> · <a href={c.web} target="_blank" rel="noopener noreferrer" style={{ color: "#b88a12" }}>{c.web.replace(/^https?:\/\//, "")}</a></>}</>}
            tag={c.e === "habilitada" ? "Activa" : !co ? "Pendiente de activación" : null} hi={c.e === "habilitada"}>
            {c.e === "pendiente" && co && <span style={{ display: "flex", gap: 6 }}>
              <button className="btn" style={{ padding: "7px 12px" }} onClick={() => activate(c)}>Activar</button>
              <button className="btn" style={{ padding: "7px 12px", background: "var(--chip)", color: "var(--ink)" }} onClick={() => reject(c)}>Rechazar</button>
            </span>}
            {c.e === "habilitada" && co && <button className="btn" style={{ padding: "7px 12px" }} onClick={() => reenviarCorreoEmpresa(c)}>Reenviar correo</button>}
          </Item>
        ))}
      </Card>;
    },
    ofertas: () => {
      if (locked) return <Card h="Crear oferta" x={<span className="tag">🔒 Bloqueado</span>}>
        <p style={{ margin: 0 }}>{mine ? <>Tu empresa <b>{mine.n}</b> está en validación. Podrás crear ofertas cuando coordinación la active.</> : "Primero debes registrar tu empresa. Coordinación la valida y luego podrás crear ofertas."}</p>
        {!mine && <p style={{ margin: "12px 0 0" }}><button className="btn" style={{ padding: "10px 18px" }} onClick={() => go("empresas")}>Registrar empresa</button></p>}
      </Card>;
      if (!usuario) return null;
      const ofertasEmpresa = role === "empresa" && mine ? ofe.filter((o) => o.c === mine.n) : [];
      const tieneOfertas = ofertasEmpresa.length > 0;
      return <>
        <div className={`offerlayout${tieneOfertas ? " has-offers" : ""}`}>
          <CrearOferta
            key={editingOffer?.id || "new"}
            staff={staff || !usuario}
            guest={!usuario}
            hab={usuario ? hab : []}
            onSubmit={addOferta}
            goRegistro={() => go("empresas")}
            editingOffer={editingOffer}
            onCancelEdit={() => setEditingOffer(null)}
          />
          {tieneOfertas && (
            <Card h="Mis ofertas" cls="offerlist">
              <OfertaRows
                list={ofertasEmpresa}
                onEdit={editOferta}
                onDelete={deleteOferta}
                onToggleState={toggleEstadoOferta}
                onRepublicar={republicarOferta}
              />
            </Card>
          )}
        </div>
      </>;
    },
    hojas: () => {
      if (!usuario) return null;
      if (role === "estudiante") return <>
        {myHv.length
          ? editingHoja
            ? <HojaForm
                usuario={usuario}
                initialData={{ ...myHv[0].datos, tiene_foto: myHv[0].tiene_foto, foto_url: myHv[0].foto_url }}
                editing
                onSubmit={updateHoja}
                onCancel={() => setEditingHoja(false)}
              />
            : <Card h="Mi hoja de vida">
  <Item
    l={myHv[0].n[0]}
    t={myHv[0].n}
    s={`${myHv[0].pr} · ${myHv[0].perfil}`}
    tag={myHv[0].estado}
    hi={myHv[0].estado === "Requiere corrección"}
  />

  {myHv[0].estado === "Requiere corrección" && (
    <div className="err">
      <strong>Correcciones solicitadas:</strong>
      <br />
      {myHv[0].observaciones || "Coordinación no agregó observaciones."}
    </div>
  )}
  {!editingHoja && (
    <>
    {myHv[0].datos && <button
      className="btn"
      type="button"
      style={{ marginTop: 12, marginRight: 8, background: "var(--chip)", color: "var(--ink)" }}
      onClick={() => setHojaSeleccionada({
        id_hv: myHv[0].id,
        nombres: myHv[0].n,
        datos_formulario: myHv[0].datos,
        tiene_foto: myHv[0].tiene_foto,
        foto_url: myHv[0].foto_url,
      })}
    >
      Ver hoja completa
    </button>}
    <button
      className="btn"
      style={{ marginTop: 12 }}
      onClick={() => {
        if (myHv[0].estado === "Aprobada" && !window.confirm("Tu hoja de vida ya está aprobada. Si la editas y la guardas, volverá a quedar pendiente de revisión. ¿Deseas editarla?")) return;
        setEditingHoja(true);
      }}
    >
      Editar hoja de vida
    </button>
    </>
  )}
</Card>
          : <HojaForm usuario={usuario} onSubmit={addHoja} />}
      </>;
      return <Card h="Hojas de vida" x={SOLO}>
        <Chips opts={["Todos", ...NIVELES]} v={cvf} set={setCvf} />
        <div className="grid">
          {cvs.filter((c) => cvf === "Todos" || nivelHoja(c) === cvf).map((c) => (
            <div className="card" key={c.id}><span className="logo" style={{ marginBottom: 8 }}>{c.n[0]}</span><b>{c.n}</b><small>{c.pr} · {nivelHoja(c)}</small><div style={{ display: "grid", gap: 8 }}>
  <button
    className="btn"
    style={{ padding: "7px 12px" }}
    onClick={() => revisarHoja(c.id, "Aprobada")}
  >
    Aprobar hoja
  </button>

  <button
    className="btn"
    style={{ padding: "7px 12px" }}
    onClick={() => {
      const observaciones = window.prompt(
        "Escribe las correcciones que debe realizar el estudiante:"
      );

      if (observaciones !== null) {
        revisarHoja(c.id, "Requiere corrección", observaciones);
      }
    }}
  >
    Solicitar corrección
  </button>
</div></div>
          ))}
        </div>
      </Card>;
    },
    asesores: () => <AdministrarAsesores token={usuario?.token} />,
    base: () => <>
      <BaseCarga onLoad={loadBase} onPendingSaved={refrescarBase} semester={baseSemester} setSemester={changeBaseSemester} token={usuario?.token} puedeEliminar={puedeEditarStaff} puedeEditar={puedeEditarStaff} />
      <EstudiantesHabilitados key={baseSemester} estudiantes={base} semestre={baseSemester} token={usuario?.token} puedeRetirar={puedeEditarStaff} onRetirados={(ids, mensaje) => { setBase((actual) => actual.filter((student) => !ids.includes(student.id))); setFlash(mensaje); }} />
    </>,
    tablero: () => <Tablero ofe={ofe} cvs={cvs} sel={sel} setSel={setSel} borradores={borradoresEnvio} cvf={cvf} setCvf={setCvf} assign={assign} sendOffer={sendOffer} unassign={unassign} removeDraft={removeDraft} say={say} puedeEditar={puedeEditarStaff} />,
    postulaciones: () => {
      const rows = postulacionesApi.length
        ? postulacionesApi.map((postulacion) => ({
            id: postulacion.id_postulacion,
            nombre: postulacion.estudiante || "Nombre de estudiante no disponible",
            oferta: postulacion.oferta,
            empresa: postulacion.empresa,
            estado: postulacion.estado,
          }))
        : ofe.flatMap((o) => o.as.map((a) => ({
            id: `${o.id}-${a.s}`,
            nombre: cvs.find((c) => Number(c.id) === Number(a.s))?.n || "Practicante",
            oferta: o.t,
            empresa: o.c,
            estado: a.st,
          })));
      return <Card h="Postulaciones" x={role === "empresa" ? <span className="tag">Empresa</span> : SOLO}>
        {rows.length ? rows.map((row) => <Item key={row.id} l={row.nombre?.[0] || "P"} t={`${row.nombre} → ${row.oferta}`} s={row.empresa} tag={row.estado} hi={row.estado !== "Pendiente"} />) : <div className="empty">Aún no hay postulaciones. Asígnalas desde «Ofertas de empleo».</div>}
      </Card>;
    },
    seguimiento: () => {
      const progreso = {
        Pendiente: 10,
        "En revisión": 25,
        Entrevista: 50,
        "Proceso de contratación": 60,
        "Exámenes médicos": 70,
        Contratado: 80,
        "Práctica iniciada": 85,
        Completada: 100,
        Rechazada: 0,
      };
      const rows = postulacionesApi.length
        ? postulacionesApi.map((postulacion) => ({
            oferta: { t: postulacion.oferta, c: postulacion.empresa },
            asignacion: { pid: postulacion.id_postulacion, st: postulacion.estado },
            candidato: { n: postulacion.estudiante || "Nombre de estudiante no disponible" },
            historial: seguimiento.filter((item) => Number(item.id_postulacion) === Number(postulacion.id_postulacion)),
          }))
        : ofe.flatMap((oferta) => oferta.as.map((asignacion) => ({
            oferta,
            asignacion,
            candidato: cvs.find((candidato) => Number(candidato.id) === Number(asignacion.s)),
            historial: seguimiento.filter((item) => Number(item.id_postulacion) === Number(asignacion.pid)),
          }))).filter((row) => row.candidato);

      return (
        <Card h="Seguimiento de prácticas" x={role === "empresa" ? <span className="tag">Empresa</span> : SOLO}>
          {rows.length ? rows.map(({ oferta, asignacion, candidato, historial }) => {
            const estadoActual = historial[0]?.estado || asignacion.st || "Pendiente";
            const porcentaje = progreso[estadoActual] ?? 0;
            const idPostulacion = asignacion.pid || `${oferta.id}-${asignacion.s}`;
            return (
              <SeguimientoCandidato
                key={`${idPostulacion}-${historial[0]?.id_seguimiento || "initial"}`}
                candidato={candidato}
                oferta={oferta}
                asignacion={asignacion}
                estadoActual={estadoActual}
                porcentaje={porcentaje}
                historial={historial}
                puedeEditar={role === "empresa"}
                onActualizar={registrarSeguimiento}
              />
            );
          }) : <div className="empty">Todavía no hay postulaciones para dar seguimiento.</div>}
        </Card>
      );
    },
    "notificaciones-estudiante": () => <>
      <Card h="Notificaciones" x={staff ? SOLO : null}>
        {notif.length
          ? notif.map(([t, w], i) => <Item key={i} l="!" t={t} s={w} />)
          : <div className="empty">No tienes notificaciones pendientes.</div>}
      </Card>
    </>,
    "notificaciones-coordinacion": () => <>
      <Card h="Notificaciones" x={SOLO}>
        {notif.length
          ? notif.map(([t, w], i) => <Item key={i} l="!" t={t} s={w} />)
          : <div className="empty">No tienes notificaciones pendientes.</div>}
      </Card>
    </>,
  };

  return (
    <>
      <style>{CSS}</style>
      <div className="app">
        {/* Frame 1: menú lateral */}
        <nav className="side" aria-label="Principal">
          <div className="brand">
            <img src="/assets/escudo.png" alt="Escudo del Politécnico Colombiano Jaime Isaza Cadavid" />
            <div>POLITÉCNICO COLOMBIANO<small>Jaime Isaza Cadavid</small><small>Coordinación de prácticas empresariales</small></div>
          </div>
          <a href="#" className={k === "inicio" ? "on" : ""} onClick={(e) => { e.preventDefault(); go("inicio"); }}>Inicio</a>
          {MENU.map((g) => {
            if (!mostrarGrupoMenu(role, g.id)) return null;
            const items = g.items.filter(([id]) => menuItemVisible(g.id, id));
            if (!items.length && g.id !== "coo") return null;
            const active = g.items.some(([id]) => id === k);
            return (
              <div key={g.id} className={`grp${open[g.id] || active ? " open" : ""}${active ? " act" : ""}`}>
                <a
                  href="#"
                  className="gh"
                  onClick={(e) => {
                    e.preventDefault();
                    g.id === "coo" ? abrirCoordinacion() : setOpen((o) => ({ ...o, [g.id]: !o[g.id] }));
                  }}
                >
                  {g.t} <span>▾</span>
                </a>
                <div className="sub" style={{ display: g.id === "coo" && !staff ? "none" : undefined }}>
                  {items.map(([id, t]) => (
                    <a key={id} href="#" className={k === id ? "on" : ""} onClick={(e) => { e.preventDefault(); go(id); }}>{t}{id === "ofertas" && locked ? " 🔒" : ""}{id === "lista" && pend > 0 ? ` (${pend})` : ""}</a>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        <main className={`main${k === "inicio" ? " home" : ""}${sinTitulo ? " compacto" : ""}`}>
  <header className="top">
    <div>
  {!sinTitulo && (
    <>
      <span>Bienvenido de nuevo</span>
      <h1>Coordinación de Prácticas Profesionales</h1>
    </>
  )}
</div>
    <div className="user">
      {usuario && (
        <>
          <div style={{ textAlign: "right" }}>
            <b>{role === "empresa" && mine ? mine.n : usuario.nombres}</b>
            <br />
            <span>{usuario.rol}</span>
          </div>
          <i>{usuario.nombres.slice(0, 2).toUpperCase()}</i>
          <button
            className="btn"
            style={{ padding: "7px 12px" }}
            onClick={() => setConfirmLogoutOpen(true)}
          >
            Salir
          </button>
        </>
      )}
    </div>
  </header>

          {/* Frame 2: banner (solo en Inicio) */}
          {k === "inicio" && <Banner />}

          {/* Frame 3: contenido que cambia con el menú */}
          <div className="center" aria-live="polite">
            {flash && <div className="ok">{flash}</div>}
            {views[k]()}
          </div>

          {/* Frames 4 y 5: solo en Inicio */}
          {k === "inicio" && (
            <aside className="right">
              <section className="card quick">
                <h3>Acceso rápido</h3>
                {[["ofertas", "Crear oferta"], ["empresas", "Registrar empresa"], ["hojas", "Diligenciar hoja de vida", "estudiante"], ["tablero", "Consultar candidatos", "staff"], ["postulaciones", "Gestionar postulaciones"]]
                  .filter(([id, , only]) => can(id) && (only !== "estudiante" || role === "estudiante") && (only !== "staff" || staff))
                  .map(([id, t]) => <a key={id} href="#" onClick={(e) => { e.preventDefault(); go(id); }}><i />{t}</a>)}
              </section>
              <section className="card">
                <h3 style={{ marginBottom: 12 }}>Pasos del proceso</h3>
                <ol className="steps">
                  {[["Registro de la empresa", "Coordinación valida y habilita el acceso."], ["Creación de la oferta", "La empresa, o coordinación en su nombre."], ["Selección de candidatos", "Se consultan hojas de vida de estudiantes habilitados."], ["Entrevistas y pruebas", "Entrevista y pruebas psicotécnicas."], ["Vinculación y seguimiento", "Acompañamiento hasta el cierre."], ["Éxito", "Práctica completada."]]
                    .map(([t, s], i) => <li key={t}><b>{i + 1}</b><div><strong>{t}</strong><small>{s}</small></div></li>)}
                </ol>
              </section>
            </aside>
          )}
        </main>
      </div>

      <div className={`toast${toast ? " on" : ""}`} role="status">{toast}</div>
      {loginOpen && <LoginModal tipo={loginTipo} onSuccess={(data) => { login(data); setContactoOferta(data.contacto || null); if (data.contacto) sessionStorage.setItem("contactoOferta", JSON.stringify(data.contacto)); else sessionStorage.removeItem("contactoOferta"); if (data.id_empresa) setMyComp(data.id_empresa); }} onClose={closeLogin} />}
      {confirmLogoutOpen && (
        <ConfirmDialog
          title="Confirmar cierre de sesión"
          message="¿Estás seguro de que deseas cerrar tu sesión?"
          confirmLabel="Cerrar sesión"
          onConfirm={logout}
          onCancel={() => setConfirmLogoutOpen(false)}
        />
      )}
      {contactoOpen && <ContactoOfertaModal onSuccess={(data) => {
        login(data);
        setContactoOferta(data.contacto || null);
        sessionStorage.setItem("contactoOferta", JSON.stringify(data.contacto || null));
        if (data.id_empresa) setMyComp(data.id_empresa);
        setContactoOpen(false);
        setFlash("Contacto autenticado. Ya puedes crear la oferta.");
      }} onClose={() => setContactoOpen(false)} />}
      {showPw && <PwModal usuario={usuario} onDone={changePw} />}
      {hojaSeleccionada && <ResumeDetailModal key={hojaSeleccionada.id_hv} hoja={hojaSeleccionada} onClose={() => setHojaSeleccionada(null)} token={usuario?.token} />}
      {ofertaSeleccionada && (
        <OfferDetailModal
          oferta={ofertaSeleccionada}
          puedeEditar={puedeEditarStaff}
          onClose={() => setOfertaSeleccionada(null)}
          onApprove={async () => {
            await revisarOferta(ofertaSeleccionada.id_oferta, "Disponible");
            setOfertaSeleccionada(null);
          }}
          onReject={async () => {
            await revisarOferta(ofertaSeleccionada.id_oferta, "Rechazada");
            setOfertaSeleccionada(null);
          }}
        />
      )}
    </>
  );
}
