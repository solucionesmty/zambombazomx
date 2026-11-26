/**
 * Zambombazo MX — Catálogo en vivo desde Google Sheets (Netlify Function)
 * ------------------------------------------------------------------------
 * GET /api/catalogo            → JSON con todos los productos
 * GET /api/catalogo?refresh=X  → borra la caché y vuelve a leer la hoja (X = variable REFRESH_KEY)
 *
 * Lee todas las pestañas cuyo nombre contenga FAN, JUGADOR o RETRO.
 * La respuesta se guarda en la caché de Netlify (CACHE_MIN minutos).
 */
import { purgeCache } from "@netlify/functions";

/* ======================= CONFIGURACIÓN ======================= */
const SHEET_ID  = process.env.SHEET_ID || "1k2TKSgBR5UwFUJ8phq0StykpvJeRVMh5c89lvLZUBls";
const CACHE_MIN = Number(process.env.CACHE_MIN || 10);
const STOCK_BAJO = Number(process.env.STOCK_BAJO || 3); // desde cuántas piezas se marca "Últimas piezas"

/* PRECIOS — se configuran en Netlify → Site configuration → Environment variables
   (no van en el código porque el repositorio es público y no queremos mostrar el costo del proveedor)
   COSTO_FAN, COSTO_JUGADOR, COSTO_RETRO  → precio base del proveedor
   GANANCIA                               → ganancia que se suma a todos
   GANANCIA_FAN / _JUGADOR / _RETRO       → (opcional) ganancia distinta por tipo
   ENVIO                                  → costo de envío fijo por pedido
   Precio del jersey = costo + ganancia. Si falta el costo o la ganancia de un tipo, se muestra "Pregunta precio". */
const num = (v) => (v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
// descuento = % que el proveedor marca en la hoja (ej. "30% OFF"); se aplica a SU costo, no a tu ganancia
function precioPorTipo(tipo, descuento = 0) {
  const T = tipo.toUpperCase();
  const costo = num(process.env[`COSTO_${T}`]);
  const ganancia = num(process.env[`GANANCIA_${T}`]) ?? num(process.env.GANANCIA);
  return costo === null || ganancia === null ? null : Math.round(costo * (1 - descuento / 100) + ganancia);
}
const ENVIO = num(process.env.ENVIO);

const TIPOS_POR_NOMBRE = [["JUGADOR", "jugador"], ["RETRO", "retro"], ["FAN", "fan"]];

// Nombres bonitos (clave en minúsculas y sin acentos, como viene en la hoja)
const NOMBRES = {
  "mexico": "México", "mexico visita": "México Visita", "mexico alternativa": "México Alternativa",
  "america": "América", "america visita": "América Visita", "america visitante": "América Visita",
  "chivas visita": "Chivas Visita", "cruz azul": "Cruz Azul",
  "real madrid visita": "Real Madrid Visita", "real madrid tercero": "Real Madrid Tercera",
  "barcelona visita": "Barcelona Visita", "manchester udt": "Manchester United",
  "manchester city": "Manchester City", "bayern munich": "Bayern Múnich",
  "bayern de munich": "Bayern Múnich", "psg": "PSG", "ac milan": "AC Milan",
  "ac milan visita": "AC Milan Visita", "inter milan": "Inter de Milán",
};
// Liga por equipo base. Lo que no esté aquí cae en LIGA_DEFAULT ("eu" = Europa).
const LIGAS = {
  "mexico": "sel", "brasil": "sel", "argentina": "sel", "espana": "sel", "alemania": "sel", "francia": "sel", "italia": "sel", "portugal": "sel", "inglaterra": "sel",
  "america": "mx", "chivas": "mx", "cruz azul": "mx", "pumas": "mx", "toluca": "mx", "tigres": "mx", "monterrey": "mx",
  "atlas": "mx", "leon": "mx", "pachuca": "mx", "santos laguna": "mx", "necaxa": "mx", "puebla": "mx", "queretaro": "mx", "tijuana": "mx", "juarez": "mx", "mazatlan": "mx", "san luis": "mx",
  "santos": "otros", "boca juniors": "otros", "river plate": "otros", "inter miami": "otros", "la galaxy": "otros",
};
const LIGA_DEFAULT = "eu";

// Posición de columnas (0 = columna A). Solo cambia si mueves columnas en la hoja.
const COL = {
  equipo: 0, version: 2, tallas: 3,
  fan:     { parche: 12, dorsal: 13, estado: 14 },
  jugador: { parche: 12, dorsal: 13, estado: 14 },
  retro:   { parche: 12, manga: 13, dorsal: 14, estado: 15 },
};
const TALLAS = ["S", "M", "L", "XL", "2XL", "3XL", "4XL"];

/* CÓDIGOS DE PRODUCTO — se arman con los datos del jersey, no con la fila, para que no cambien
   Formato:  F-AME-L   = Fan · América · Local
             J-AME-V   = Jugador · América · Visita      (L local, V visita, 3 tercera, A alternativa)
             J-AME-L2  = segundo modelo con el mismo nombre
             R-MEX-86  = Retro · México · temporada 1986
             R-MIL-06-V-ML = Retro · AC Milan · 2006/07 · Visita · Manga larga
             Si aun así se repite, se agrega -2, -3…
   Abreviaturas de equipo: si no está aquí, se usan las 3 primeras letras. */
const ABREV = {
  "mexico": "MEX", "america": "AME", "chivas": "CHI", "cruz azul": "CAZ", "pumas": "PUM", "toluca": "TOL",
  "tigres": "TIG", "monterrey": "MTY", "real madrid": "RMA", "barcelona": "BAR", "liverpool": "LIV",
  "manchester city": "MCI", "manchester udt": "MUN", "manchester united": "MUN", "arsenal": "ARS",
  "bayern munich": "BAY", "bayern de munich": "BAY", "psg": "PSG", "ac milan": "MIL", "inter milan": "INT",
  "chelsea": "CHE", "brasil": "BRA", "santos": "SAN", "argentina": "ARG", "atlas": "ATL", "leon": "LEO",
  "pachuca": "PAC", "santos laguna": "SLA", "juventus": "JUV", "atletico de madrid": "ATM", "boca juniors": "BOC",
};
function codigoBase(tipo, base, clave, temporada, manga = "") {
  const eq = ABREV[base] || base.replace(/[^a-z]/g, "").slice(0, 3).toUpperCase();
  const v = /\b(visita|visitante)\b/.test(clave) ? "V" : /\b(tercero|tercera)\b/.test(clave) ? "3" : /\balternativa\b/.test(clave) ? "A" : "L";
  if (tipo === "retro") {
    const yy = (temporada.match(/\d{4}/) || [""])[0].slice(2) || "XX";
    return `R-${eq}-${yy}${v !== "L" ? "-" + v : ""}${/larga/i.test(manga) ? "-ML" : ""}`;
  }
  return `${tipo === "jugador" ? "J" : "F"}-${eq}-${v}`;
}
/* ============================================================= */

export default async (req) => {
  const url = new URL(req.url);
  const key = url.searchParams.get("refresh");

  if (key !== null) {
    if (!process.env.REFRESH_KEY || key !== process.env.REFRESH_KEY)
      return json({ error: "Clave incorrecta" }, 403, { "Cache-Control": "no-store" });
    try { await purgeCache({ tags: ["catalogo"] }); } catch (e) { /* en local no hay caché que borrar */ }
  }

  try {
    const data = await construirCatalogo();
    return json(data, 200, key !== null ? { "Cache-Control": "no-store" } : {
      "Cache-Control": "public, max-age=60",
      // Caché de Netlify: CACHE_MIN min. No más de ~15 min en total: Google cambia los links de las fotos cada cierto tiempo
      "Netlify-CDN-Cache-Control": `public, durable, s-maxage=${CACHE_MIN * 60}, stale-while-revalidate=300`,
      "Netlify-Cache-Tag": "catalogo",
    });
  } catch (e) {
    return json({ error: "No se pudo leer la hoja: " + e.message }, 502, { "Cache-Control": "no-store" });
  }
};

export const config = { path: "/api/catalogo" };

/* ======================= FUNCIONES ======================= */

const json = (obj, status = 200, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });

async function descargar(u) {
  const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (CatalogoZambombazo)" } });
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${u}`);
  return r.text();
}

const sinAcentos = (s) => s.trim().replace(/\s+/g, " ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const titulo = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

function decodificar(s) {
  return s
    .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .trim();
}

async function obtenerPestanas() {
  const html = await descargar(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/htmlview`);
  const out = [];
  for (const m of html.matchAll(/name:\s*"([^"]+)"[^}]*?gid:\s*"(\d+)"/g)) {
    let nombre = m[1];
    try { nombre = JSON.parse(`"${m[1]}"`); } catch {}
    const t = TIPOS_POR_NOMBRE.find(([palabra]) => nombre.toUpperCase().includes(palabra));
    if (t) out.push({ gid: m[2], tipo: t[1], nombre });
  }
  if (!out.length) throw new Error("No se encontraron pestañas (¿la hoja sigue compartida con enlace?)");
  return out;
}

async function leerFilas(gid) {
  const html = await descargar(`https://docs.google.com/spreadsheets/u/0/d/${SHEET_ID}/htmlview/sheet?headers=true&gid=${gid}`);
  const filas = [];
  for (const [, tr] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    let img = null;
    const celdas = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, td]) => {
      const m = td.match(/<img[^>]*src="([^"]+)"/);
      if (m) { img = decodificar(m[1]); return "[IMG]"; }
      return decodificar(td);
    });
    if (celdas.length) filas.push({ c: celdas, img });
  }
  return filas;
}

// Convierte la URL de Google en una ruta de nuestra función de imágenes (/api/img?id=...)
function rutaImagen(src) {
  const m = src.match(/sheets-images-rt\/([A-Za-z0-9_-]+)/);
  return m ? `/api/img?id=${m[1]}` : null;
}

async function construirCatalogo() {
  const pestanas = await obtenerPestanas();
  const hojas = await Promise.all(pestanas.map((t) => leerFilas(t.gid)));
  const productos = []; const vistos = {}; const codigos = {};

  pestanas.forEach((tab, idx) => {
    const tipo = tab.tipo; const col = COL[tipo];
    for (const f of hojas[idx]) {
      const c = f.c;
      const equipoRaw = c[COL.equipo] || "";
      if (!equipoRaw || sinAcentos(equipoRaw) === "equipo") continue;

      const tallas = {}; let tieneNumeros = false;
      TALLAS.forEach((t, k) => {
        const v = (c[COL.tallas + k] || "").trim();
        if (/^\d+$/.test(v)) { tieneNumeros = true; if (+v > 0) tallas[t] = +v; }
      });
      const total = (c[COL.tallas + TALLAS.length] || "").trim();
      if (!tieneNumeros && !/^\d+$/.test(total) && !f.img) continue;

      const clave = sinAcentos(equipoRaw);
      const equipo = NOMBRES[clave] || titulo(equipoRaw.trim());
      const base = clave.replace(/\b(visita|visitante|tercero|tercera|alternativa|local)\b/g, "").trim();
      const estado = c[col.estado] || "";

      const p = {
        equipo, tipo,
        liga: LIGAS[base] || LIGA_DEFAULT,
        tallas,
        stock: Object.values(tallas).reduce((a, b) => a + b, 0),
        img: f.img ? rutaImagen(f.img) : null,
      };
      if (tipo === "retro") p.temporada = c[COL.version] || "";
      const parche = c[col.parche] || "";
      if (parche && sinAcentos(parche) !== "todos") p.parche = parche;
      if (col.manga !== undefined && c[col.manga]) p.manga = c[col.manga];
      const dorsal = c[col.dorsal] || "";
      if (dorsal) p.dorsal = dorsal.replace(/N\/A/g, "Sin dorsal").split(/\n+/).map((x) => x.trim()).filter(Boolean).join(" · ");
      const promo = estado.match(/\d+\s*%\s*OFF/i);
      if (promo) p.promo = promo[0].replace(/\s/g, "").toUpperCase();
      if (/(agotado|sold\s*out)/i.test(estado)) { p.tallas = {}; p.stock = 0; }

      p.precio = precioPorTipo(tipo);
      if (p.precio !== null && p.promo) {
        p.precioAntes = p.precio;
        p.precio = precioPorTipo(tipo, parseInt(p.promo, 10));
        p.promo = "Oferta";
      }

      let modelo = 1;
      if (tipo !== "retro") {
        const k = `${tipo}|${equipo}`; vistos[k] = (vistos[k] || 0) + 1; modelo = vistos[k];
        if (modelo > 1) p.equipo += ` (Modelo ${modelo})`;
      }
      let cod = codigoBase(tipo, base, clave, p.temporada || "", p.manga || "");
      if (tipo !== "retro" && modelo > 1) cod += modelo;
      codigos[cod] = (codigos[cod] || 0) + 1;
      p.codigo = codigos[cod] > 1 ? `${cod}-${codigos[cod]}` : cod;
      // No publicamos cantidades: solo qué tallas hay y si quedan pocas
      const piezas = p.stock;
      p.tallas = Object.keys(p.tallas);
      p.disponible = piezas > 0;
      p.ultimas = piezas > 0 && piezas <= STOCK_BAJO;
      delete p.stock;
      productos.push(p);
    }
  });

  return { actualizado: new Date().toISOString(), envio: ENVIO, productos };
}
