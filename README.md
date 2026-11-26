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
   - Precios (ver abajo): `COSTO_FAN`, `COSTO_JUGADOR`, `COSTO_RETRO`, `GANANCIA`, `ENVIO`.
   - Opcionales: `CACHE_MIN` (minutos de caché, por defecto 10; no pasar de ~15) y `SHEET_ID` (si cambias de hoja).
4. Vuelve a desplegar para que tome las variables.

## Actualizar al instante

Abre `https://TU-SITIO.netlify.app/api/catalogo?refresh=TU_CLAVE`. Borra la caché y lee la hoja de nuevo.

## Precios

Se configuran como variables de entorno en Netlify (no en el código, para no exponer el costo del proveedor en el repo público):

| Variable | Qué es |
|---|---|
| `COSTO_FAN`, `COSTO_JUGADOR`, `COSTO_RETRO` | Precio base del proveedor por tipo |
| `GANANCIA` | Ganancia que se suma a todos |
| `GANANCIA_FAN`, `GANANCIA_JUGADOR`, `GANANCIA_RETRO` | (Opcional) ganancia distinta por tipo; gana sobre `GANANCIA` |
| `ENVIO` | Costo de envío fijo por pedido |
| `STOCK_BAJO` | (Opcional) desde cuántas piezas se marca "Últimas piezas" (por defecto 3) |

**Precio del jersey = costo + ganancia.** Si a un tipo le falta costo o ganancia, se muestra "Pregunta precio".
Si la hoja marca un descuento del proveedor (ej. "30% OFF"), se aplica al costo y el jersey sale como **Oferta** con el precio normal tachado.
Después de cambiar variables: **Deploys → Trigger deploy**.

## Códigos de producto

Cada jersey tiene un código que se arma con sus datos (no con la fila), así no cambia si el proveedor reordena la hoja:

| Código | Significa |
|---|---|
| `F-AME-L` | **F**an · América · **L**ocal (V visita, 3 tercera, A alternativa) |
| `J-AME-L2` | **J**ugador · América · Local, segundo modelo con el mismo nombre |
| `R-MIL-06-V-ML` | **R**etro · AC Milan · 2006/07 · Visita · Manga larga |

Aparece en cada tarjeta, en el mensaje de WhatsApp y se puede buscar en el buscador. Las abreviaturas de equipo están en `ABREV` dentro de `catalogo.mjs`.

## Configurar la tienda

En `public/index.html`, sección `CONFIG`: número de WhatsApp.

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
