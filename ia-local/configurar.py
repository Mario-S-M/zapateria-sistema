#!/usr/bin/env python3
"""Genera certificado y contraseña del respaldo local de IA y los escribe en los .env.

Volver a ejecutarlo si cambia la IP de la Mac o al encender Tailscale por primera vez.
No imprime secretos.
"""
import base64, json, os, re, secrets, subprocess, tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
CERTS = os.path.join(AQUI, 'certs')
PUERTO = 11443
MODELO = 'gemma4:31b'
TAILSCALE = '/Applications/Tailscale.app/Contents/MacOS/Tailscale'


def salida(*cmd):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
        return r.stdout.strip() if r.returncode == 0 else ''
    except (OSError, subprocess.TimeoutExpired):
        return ''


def direcciones():
    lan = salida('ipconfig', 'getifaddr', 'en0')
    local = salida('scutil', '--get', 'LocalHostName')
    ts_ip = salida(TAILSCALE, 'ip', '-4').split('\n')[0]
    ts_nombre = ''
    try:
        ts_nombre = json.loads(salida(TAILSCALE, 'status', '--json'))['Self']['DNSName'].rstrip('.')
    except (ValueError, KeyError, TypeError):
        pass
    if not re.fullmatch(r'100\.\d+\.\d+\.\d+', ts_ip):
        ts_ip = ''
    return lan, f'{local}.local' if local else '', ts_ip, ts_nombre


def certificado(ips, nombres):
    os.makedirs(CERTS, exist_ok=True)
    san = ','.join([f'IP:{i}' for i in ips] + [f'DNS:{n}' for n in nombres])
    with tempfile.TemporaryDirectory() as tmp:
        # La llave de la autoridad se descarta al terminar: nadie puede firmar más.
        def ruta(n): return os.path.join(tmp, n)
        open(ruta('ca.cnf'), 'w').write(
            '[req]\ndistinguished_name=dn\nprompt=no\nx509_extensions=v3\n'
            '[dn]\nCN=Zapateria IA local\n'
            '[v3]\nbasicConstraints=critical,CA:TRUE,pathlen:0\nkeyUsage=critical,keyCertSign\n')
        open(ruta('srv.ext'), 'w').write(
            f'basicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\nsubjectAltName={san}\n')
        def ssl(*a): subprocess.run(['openssl', *a], check=True, capture_output=True)
        ssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '800', '-config', ruta('ca.cnf'),
            '-keyout', ruta('ca.key'), '-out', os.path.join(CERTS, 'ca.crt'))
        ssl('req', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=zapateria-ia',
            '-keyout', os.path.join(CERTS, 'servidor.key'), '-out', ruta('srv.csr'))
        ssl('x509', '-req', '-sha256', '-days', '800', '-in', ruta('srv.csr'),
            '-CA', os.path.join(CERTS, 'ca.crt'), '-CAkey', ruta('ca.key'), '-CAcreateserial',
            '-CAserial', ruta('ca.srl'), '-extfile', ruta('srv.ext'), '-out', os.path.join(CERTS, 'servidor.crt'))
    os.chmod(os.path.join(CERTS, 'servidor.key'), 0o600)


def poner(archivo, valores):
    texto = open(archivo).read() if os.path.exists(archivo) else ''
    for k, v in valores.items():
        linea = f'{k}={v}'
        if re.search(rf'^{k}=.*$', texto, re.M):
            texto = re.sub(rf'^{k}=.*$', lambda m: linea, texto, flags=re.M)
        else:
            texto = (texto.rstrip('\n') + '\n' if texto else '') + linea + '\n'
    open(archivo, 'w').write(texto)


def main():
    lan, local, ts_ip, ts_nombre = direcciones()
    ips = [i for i in ('127.0.0.1', lan, ts_ip) if i]
    nombres = [n for n in ('localhost', 'host.docker.internal', local, ts_nombre) if n]
    certificado(ips, nombres)

    propio = os.path.join(AQUI, '.env')
    previo = re.search(r'^IA_TOKEN=(\w+)$', open(propio).read(), re.M) if os.path.exists(propio) else None
    token = previo.group(1) if previo else secrets.token_hex(32)
    ca = base64.b64encode(open(os.path.join(CERTS, 'ca.crt'), 'rb').read()).decode()
    url = lambda h: f'https://{h}:{PUERTO}'
    comunes = {'OLLAMA_TOKEN': token, 'OLLAMA_CA': ca, 'OLLAMA_MODEL': MODELO}
    remotas = ','.join(url(h) for h in (lan, ts_ip) if h)

    poner(propio, {'IA_TOKEN': token})
    poner(os.path.join(RAIZ, '.env'), {'OLLAMA_URL': url('host.docker.internal'), **comunes})
    poner(os.path.join(RAIZ, 'zapateria-backend', '.env'), {'OLLAMA_URL': url('localhost'), **comunes})
    poner(os.path.join(AQUI, 'raspberry.env'), {'OLLAMA_URL': remotas, **comunes})
    for f in (propio, os.path.join(AQUI, 'raspberry.env')):
        os.chmod(f, 0o600)

    print('Certificado válido para:', ', '.join(ips + nombres))
    print('Tailscale:', 'incluido' if ts_ip else 'APAGADO; enciéndelo y vuelve a ejecutar este script')


if __name__ == '__main__':
    main()
