---
name: Zapatería La Prodigiosa
description: POS de mostrador para zapatería con modelo de consignación
colors:
  tinta-clara: "#0F2342"
  tinta-oscura: "#E8EEF9"
  papel-claro: "#FFFFFF"
  papel-oscuro: "#121C30"
  fondo-claro: "#F3F6FB"
  fondo-oscuro: "#0B1322"
  borde-claro: "#D5DEEC"
  borde-oscuro: "#273752"
  texto-secundario-claro: "#5B6B85"
  texto-secundario-oscuro: "#9AA9C2"
  acento: "#1E56B8"
  acento-tenue-claro: "#E6EEFB"
  acento-tenue-oscuro: "#1B2B4A"
typography:
  headline-large:
    fontFamily: "Roboto, sans-serif"
    fontSize: "28px"
    fontWeight: 700
  headline-medium:
    fontFamily: "Roboto, sans-serif"
    fontSize: "24px"
    fontWeight: 700
  headline-small:
    fontFamily: "Roboto, sans-serif"
    fontSize: "20px"
    fontWeight: 600
  title-large:
    fontFamily: "Roboto, sans-serif"
    fontSize: "18px"
    fontWeight: 600
  body-large:
    fontFamily: "Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 400
  body-medium:
    fontFamily: "Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
  body-small:
    fontFamily: "Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 400
rounded:
  sm: "8px"
  md: "10px"
  lg: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
components:
  button-primary:
    backgroundColor: "{colors.acento}"
    textColor: "#FFFFFF"
    rounded: "{rounded.sm}"
    height: "44px"
  card:
    backgroundColor: "{colors.papel-claro}"
    rounded: "{rounded.md}"
    padding: "12px"
  input-field:
    backgroundColor: "{colors.papel-claro}"
    rounded: "{rounded.sm}"
---

# Design System: Zapatería La Prodigiosa

## Overview

**Creative North Star: "Azul Institucional"**

*(Reemplaza a "El Puesto de Feria", el estilo neobrutalista anterior —bordes negros
gruesos, sombras duras, esquinas muy redondas y acento amarillo—, que el negocio
descartó por verse infantil. Se conserva toda la función, los datos y los principios
de `PRODUCT.md`; solo cambia el lenguaje visual. Ver ADR-0003 en el vault.)*

La interfaz es sobria y profesional: superficies blancas sobre un fondo gris azulado
muy claro, texto azul marino y un único azul de marca para toda acción primaria. La
jerarquía la dan el tamaño, el peso y el espacio, no los adornos. Es una herramienta de
trabajo diario en el mostrador: clara, rápida de escanear y predecible.

**Key Characteristics:**
- Blanco y azul: superficies blancas, texto azul marino, acento azul `#1E56B8`.
- Bordes finos de 1px en lugar de sombras; las tarjetas son planas.
- Esquinas pequeñas: 8px en controles, 10px en tarjetas, 12px en diálogos y FAB.
- Pesos tipográficos 600-700 en títulos; nada de 800-900.
- Un solo acento. Los colores semánticos de estado se conservan (verde = efectivo,
  azul = tarjeta, naranja = mixto, morado = inversionista, rojo = eliminar).
- Paridad completa entre modo claro y oscuro.

## Colors

- **Tinta** (`#0F2342` claro / `#E8EEF9` oscuro): texto principal e iconos.
- **Papel** (`#FFFFFF` / `#121C30`): superficie de tarjetas, barra superior y navegación.
- **Fondo** (`#F3F6FB` / `#0B1322`): fondo de página.
- **Borde** (`#D5DEEC` / `#273752`): bordes de 1px y divisores.
- **Texto secundario** (`#5B6B85` / `#9AA9C2`): detalles, encabezados de tabla, ayudas.
- **Acento** (`#1E56B8`): botones primarios, FAB, selección en navegación, precios, foco de
  campos. El texto sobre el acento es siempre blanco. Igual en ambos temas.
- **Acento tenue** (`#E6EEFB` / `#1B2B4A`): fondos suaves de selección y de la tabla de
  precios por talla.

**La Regla del Acento Único.** Solo hay un color de marca (el azul). El azul no se usa para
decorar: marca acciones, selección y precios.

## Typography

Roboto (sistema). Títulos con peso 600-700; cuerpo en 400. Cifras de precio con
`tabularFigures` en tablas para que los montos alineen a la derecha.

## Layout

Navegación adaptativa por ancho: barra inferior en celular, barra lateral en web. Contenido
en `IndexedStack`. Espaciado base de 4px; separación de 16px entre tarjetas.

## Elevation & Depth

Planas. La separación la dan el borde de 1px y el contraste blanco sobre fondo azulado; no se
usan sombras. Esto aplica a todo `NeoCard` (`lib/components/neo_style.dart`; el prefijo "Neo"
es histórico).

## Components

**Tarjeta de calzado** (`lib/screens/zapatos_screen.dart`): foto, nombre, modelo · categoría,
precio, colores y acciones. Si el zapato tiene precios por talla, una mini tabla
"Talla → Precio" en azul tenue. Acción principal **Agregar** (azul, 44-48px) junto al botón de
Inventario; Editar y Eliminar van en el menú "⋮". En la cuadrícula de la web la foto tiene
altura fija para que fotos y botones queden alineados por fila.

**Botones**: primario azul con texto blanco; secundario con borde azul; 8px de radio; 44px de
alto mínimo.

**Campos**: fondo blanco, borde de 1px, 8px de radio; foco en azul de 2px.

**Navegación**: en pantallas anchas (web ≥ 800 px) barra lateral con indicador azul tenue. En
celular (app nativa o navegador angosto) una **isla inferior**: cápsula flotante navy con solo
iconos; el destino activo se expande en una píldora azul con su nombre (forma y color
animados, 320 ms) y hay vibración suave al cambiar. Caben 5 destinos a la vista y el resto va
en el botón "Más" (`lib/navigation/island_nav_bar.dart`). Es la única forma completamente
redondeada del sistema, y se justifica por ser un control de navegación persistente.

## Do's and Don'ts

**Do**
- Usa el azul solo para acciones, selección y precios.
- Mantén bordes de 1px y radios de 8-10px.
- Alinea montos a la derecha y usa cifras tabulares.

**Don't**
- No uses sombras duras, bordes gruesos ni radios mayores de 12px.
- No agregues un segundo color de marca.
- No uses pesos 800-900 ni amarillo como acento.
