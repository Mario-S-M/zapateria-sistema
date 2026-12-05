/**
 * Crea o cambia el usuario de la tienda. Las claves se teclean aquí y no se muestran.
 *
 *   docker exec -it zapateria_backend node dist/auth/crear-usuario.js
 *
 * Cambiar las claves cierra todas las sesiones abiertas.
 */
import * as readline from 'readline';
import { Writable } from 'stream';
import { DataSource } from 'typeorm';
import { Dispositivo } from '../entities/dispositivo.entity';
import { Usuario } from '../entities/usuario.entity';
import { hashClave } from './cripto';

let oculto = false;
const salida = new Writable({
  write(trozo: Buffer, _enc, listo) {
    if (!oculto) process.stdout.write(trozo);
    listo();
  },
});

async function main() {
  if (!process.stdin.isTTY) {
    throw new Error(
      'Ejecútalo en una terminal interactiva (docker exec -it …)',
    );
  }
  const rl = readline.createInterface({
    input: process.stdin,
    output: salida,
    terminal: true,
  });
  const preguntar = (texto: string, secreta = false) =>
    new Promise<string>((resolve) => {
      oculto = false;
      rl.question(texto, (r) => {
        oculto = false;
        if (secreta) process.stdout.write('\n');
        resolve(r);
      });
      oculto = secreta;
    });
  const clave = async (nombre: string) => {
    for (;;) {
      const a = await preguntar(`${nombre} (mínimo 8 caracteres): `, true);
      if (a.length < 8) console.log('Muy corta.');
      else if ((await preguntar('Repítela: ', true)) !== a)
        console.log('No coinciden.');
      else return a;
    }
  };

  // La app no lo pide: la persona entra con su nombre y la contraseña de la tienda.
  const usuario = 'tienda';
  const contrasena = await clave('Contraseña de la tienda');
  let dueno = await clave('Clave del dueño');
  while (dueno === contrasena) {
    console.log('La clave del dueño debe ser distinta.');
    dueno = await clave('Clave del dueño');
  }
  rl.close();

  const datos = await new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_DATABASE || 'zapateria',
    entities: [Usuario, Dispositivo],
  }).initialize();
  const repo = datos.getRepository(Usuario);
  const [existente] = await repo.find({ take: 1 });
  await repo.save({
    ...(existente ?? {}),
    usuario,
    claveHash: await hashClave(contrasena),
    claveDuenoHash: await hashClave(dueno),
  });
  if (existente) {
    await datos
      .getRepository(Dispositivo)
      .update({}, { activo: false, confianzaHash: null });
  }
  await datos.destroy();
  console.log(
    existente
      ? 'Claves cambiadas; hay que volver a iniciar sesión.'
      : `Usuario "${usuario}" creado.`,
  );
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
