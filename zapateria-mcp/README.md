# zapateria-mcp

Servidor MCP **local (stdio)** para operar Zapatería La Prodigiosa desde Claude Desktop. Corre en la Mac y llama por HTTP al backend NestJS a través de `https://aragorn-system.com/api` (proxy de nginx hacia la Raspberry; también sirve la IP de la LAN `http://<ip>:3000`). No expone nada a internet y no modifica el backend.

> El `POST /mcp` del backend es otro servidor: remoto, de solo lectura, para el asesor de ElevenLabs. Este es independiente y sí escribe.

## Instalación

```bash
cd zapateria-mcp
npm install
npm run build
```

Agrega en `~/Library/Application Support/Claude/claude_desktop_config.json` (usa la ruta absoluta de `node`; Claude Desktop no carga nvm) y reinicia Claude Desktop:

```json
"zapateria": {
  "command": "/Users/mario-e-s-m/.nvm/versions/node/v24.19.0/bin/node",
  "args": ["/Users/mario-e-s-m/Documents/CASA/zapateria-sistema/zapateria-mcp/dist/index.js"],
  "env": { "ZAPATERIA_API_URL": "https://aragorn-system.com/api" }
}
```

| Variable | Descripción |
|---|---|
| `ZAPATERIA_API_URL` | URL del backend (default `http://localhost:3000`) |
| `ZAPATERIA_FOTOS_DIRS` | Carpetas donde buscar fotos, separadas por coma (default `~/Downloads,~/Desktop,~/Pictures`) |
| `ZAPATERIA_ORIGINALES_DIR` | Dónde se respaldan las fotos originales al reemplazarlas (default `~/Pictures/Zapateria-Originales`) |

## Fotos

Claude Desktop **no reenvía a los conectores las imágenes adjuntas en el chat**. Flujo:

1. Adjunta las fotos en el chat **y asegúrate de tenerlas guardadas en una de las carpetas de arriba** (AirDrop → Descargas, o arrástralas al Escritorio).
2. Claude llama `buscar_fotos_recientes`: lista las fotos recientes con miniatura y las compara con las que adjuntaste.
3. `subir_fotos_zapato` (zapato existente) o `crear_zapato` con `rutasFotos` las sube. HEIC se convierte a JPEG con `sips`.

## Herramientas (45)

- **Estado:** `estado_conexion`, `resumen_tienda`
- **Fotos:** `buscar_fotos_recientes`, `subir_fotos_zapato`, `subir_foto_desde_url`, `reemplazar_fotos_zapato` (respalda las originales con prefijo `ORIGINAL-` en la Mac antes de reemplazar)
- **Zapatos:** `listar_zapatos`, `ver_zapato`, `escanear_codigo`, `crear_zapato`, `actualizar_zapato`, `eliminar_zapato`, `fusionar_zapatos`
- **Colores / categorías / marcas / inversionistas:** `listar_`, `crear_`, `actualizar_`, `eliminar_` de cada uno (`crear_color` soporta sólidos y combinados)
- **Inventario:** `ver_inventario`, `cargar_inventario`, `generar_tallas`, `ajustar_inventario`
- **Ventas:** `registrar_venta` (verifica stock), `listar_ventas`, `ver_venta`, `eliminar_venta`, `cierre_caja`
- **Apartados:** `listar_apartados`, `ver_apartado`, `crear_apartado`, `registrar_abono`, `entregar_apartado`, `cancelar_apartado`
- **Auditoría:** `auditar_productos` (sin foto, sin colores/categoría/marca, precios incoherentes, sin inventario, tallas faltantes, desactualizados)

## Probar

```bash
ZAPATERIA_API_URL=http://localhost:3000 npx @modelcontextprotocol/inspector node dist/index.js
```

Las pruebas de escritura conviene hacerlas contra el Docker local (`docker compose up -d`), no contra la Pi con datos reales.
