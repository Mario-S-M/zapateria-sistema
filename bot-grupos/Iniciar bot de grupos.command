#!/bin/zsh -l
# Doble clic para abrir el bot. Ctrl+C o cerrar la ventana del navegador para detenerlo.
cd "$(dirname "$0")" || exit 1
[ -d node_modules ] || npm install || exit 1
exec caffeinate -i npm start
