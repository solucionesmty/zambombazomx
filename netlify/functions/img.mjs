/**
 * GET /api/img?id=<id de imagen de Google Sheets>
 * Sirve las fotos de los jerseys desde la hoja, guardadas en la caché de Netlify.
 * Solo acepta imágenes de Google Sheets (no es un proxy abierto).
 */
const ANCHO = 700;

export default async (req) => {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[A-Za-z0-9_-]{20,400}$/.test(id)) return new Response("id inválido", { status: 400 });

  const r = await fetch(`https://docs.google.com/sheets-images-rt/${id}=w${ANCHO}`);
  if (!r.ok) return new Response("Imagen no disponible", { status: 404, headers: { "Cache-Control": "no-store" } });

  return new Response(r.body, {
    headers: {
      "Content-Type": r.headers.get("content-type") || "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "Netlify-CDN-Cache-Control": "public, durable, s-maxage=2592000",
    },
  });
};

export const config = { path: "/api/img" };
