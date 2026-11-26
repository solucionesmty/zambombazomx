# Zambombazo MX — Catálogo de jerseys

Catálogo web que se actualiza solo desde la hoja de Google Sheets de inventario.

## Cómo funciona

- `public/` — la página (`index.html`), logo e ícono.
- `netlify/functions/catalogo.mjs` → `/api/catalogo`: lee todas las pestañas de la hoja cuyo nombre diga **FAN**, **JUGADOR** o **RETRO** y devuelve los productos en JSON. Netlify guarda la respuesta 10 minutos.
- `netlify/functions/img.mjs` → `/api/img?id=...`: sirve las fotos de la hoja.

## Publicar en Netlify

1. Netlify → **Add new site → Import an existing project → GitHub** → elige `zambombazomx`.
2. Netlify toma la configuración de `netlify.toml`, así que no hay que llenar nada más. Dale **Deploy**.
3. En **Site configuration → Environment variables** agrega:
   - `REFRESH_KEY` = una clave tuya (para forzar actualización).
   - Opcionales: `CACHE_MIN` (minutos de caché, por defecto 10; no pasar de ~15) y `SHEET_ID` (si cambias de hoja).
4. Vuelve a desplegar para que tome las variables.

## Actualizar al instante

Abre `https://TU-SITIO.netlify.app/api/catalogo?refresh=TU_CLAVE`. Borra la caché y lee la hoja de nuevo.

## Configurar la tienda

En `public/index.html`, sección `CONFIG`: número de WhatsApp y precios por tipo (fan / jugador / retro).

## Reglas de la hoja

- Debe seguir compartida como **"Cualquier persona con el enlace"**.
- No mover el orden de las columnas.
- Nombres repetidos se muestran como "(Modelo 2)"; para un nombre propio escríbelo en la hoja (ej. "México Alternativa").
- Equipos nuevos de Liga MX o selecciones: agrégalos en `LIGAS` dentro de `catalogo.mjs` (si no, se van a "Europa").

## Probar en local

```bash
npm install
npx netlify dev
```
