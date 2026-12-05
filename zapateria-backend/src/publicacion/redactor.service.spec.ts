import * as local from './ollama-local';
import { RedactorService } from './redactor.service';

const TEXTO = '{"titulo":"Bota","descripcion":"Bonita"}';

describe('RedactorService: respaldo local', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.OPENROUTER_API_KEY = 'x';
    process.env.OLLAMA_URL = 'https://mac:11443';
    process.env.OLLAMA_TOKEN = 't';
    process.env.OLLAMA_CA = 'Y2E=';
    process.env.OLLAMA_MODEL = 'm';
  });
  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  const openRouterResponde = (status: number) =>
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('{}', { status }));

  it('usa la Mac cuando se agota la cuota', async () => {
    openRouterResponde(429);
    const chat = jest.spyOn(local, 'chatLocal').mockResolvedValue(TEXTO);
    const r = await new RedactorService().redactar({});
    expect(r.origen).toBe('local');
    expect(chat).toHaveBeenCalled();
  });

  it('no usa la Mac si la key está mal', async () => {
    openRouterResponde(401);
    const chat = jest.spyOn(local, 'chatLocal').mockResolvedValue(TEXTO);
    await expect(new RedactorService().redactar({})).rejects.toThrow('401');
    expect(chat).not.toHaveBeenCalled();
  });

  it('nunca acepta una dirección sin cifrar', () => {
    process.env.OLLAMA_URL = 'http://mac:11434';
    expect(local.respaldoLocal()).toBeNull();
  });
});
