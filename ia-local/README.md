# Respaldo local de IA (Ollama en la Mac)

OpenRouter es la primera opción. Si se agota su cuota, el backend usa el Ollama de la Mac
a través de esta puerta: HTTPS con certificado propio y contraseña. Ollama sigue
escuchando solo en `127.0.0.1`.

## Preparar

    python3 ia-local/configurar.py
    docker compose -f ia-local/docker-compose.yml up -d

Requiere Ollama abierto con `gemma4:31b`, Docker encendido y la Mac despierta.

## Raspberry

Copiar las líneas de `ia-local/raspberry.env` (no se sube a git) al `.env` de la Raspberry
y pasar `OLLAMA_URL`, `OLLAMA_TOKEN`, `OLLAMA_CA` y `OLLAMA_MODEL` al servicio `backend`
de su `docker-compose.yml`.

## Si cambia la IP o se enciende Tailscale

Repetir los dos comandos de «Preparar» (agrega `--force-recreate` al segundo) y volver a
copiar `raspberry.env`. La contraseña se conserva; el certificado cambia.

## Apagar

    docker compose -f ia-local/docker-compose.yml down
