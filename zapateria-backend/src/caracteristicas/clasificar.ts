/**
 * Pone características con IA (OpenRouter) a los calzados que aún no tienen.
 *
 *   docker exec zapateria_backend node dist/caracteristicas/clasificar.js [--todos]
 *
 * Se detiene solo si se acaban los créditos; se puede volver a lanzar más tarde.
 */
import { join } from 'path';
import { DataSource } from 'typeorm';
import { Zapato } from '../entities/zapato.entity';
import { CaracteristicasService } from './caracteristicas.service';

async function main() {
  const datos = await new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_DATABASE || 'zapateria',
    entities: [join(__dirname, '..', 'entities', '*.entity.js')],
  }).initialize();
  try {
    const servicio = new CaracteristicasService(datos.getRepository(Zapato));
    console.log(
      JSON.stringify(
        await servicio.clasificar(process.argv.includes('--todos')),
      ),
    );
  } finally {
    await datos.destroy();
  }
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
