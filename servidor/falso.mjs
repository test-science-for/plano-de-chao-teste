// Cloudflare de mentira para os testes da ligação e da cópia: guarda em memória e responde como o servidor de verdade.
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
registerHooks({ resolve: (e, c, n) => e === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}', shortCircuit: true } : n(e, c) });
const { default: servidor, Celular, Cofre, Painel, Convite, Sala, Copia } = await import('./index.js');

export const ORIGEM = 'https://test-science-for.github.io';
export function nuvem() {
  const env = { APP: ORIGEM + '/plano-de-chao-teste/' };
  const gaveta = () => {
    const m = new Map(); let db = new DatabaseSync(':memory:');
    const storage = {
      alarme: null, m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)) },
      deleteAll: async () => { m.clear(); db = new DatabaseSync(':memory:') }, setAlarm: async t => { storage.alarme = t }, getAlarm: async () => storage.alarme, deleteAlarm: async () => { storage.alarme = null },
      sql: { exec: (q, ...v) => { const l = db.prepare(q).all(...v).map(x => ({ ...x })); return { toArray: () => l, [Symbol.iterator]: () => l[Symbol.iterator]() } } },
    };
    return { storage };
  };
  // Um pedido de cada vez por objeto, como lá.
  const espaco = Classe => { const l = new Map(); return { l, getByName: n => { if (!l.has(n)) { const o = new Classe(gaveta(), env); let fila = Promise.resolve(); l.set(n, new Proxy(o, { get: (_, k) => typeof o[k] === 'function' ? (...a) => fila = fila.then(() => o[k](...a), () => o[k](...a)) : o[k] })) } return l.get(n) } } };
  Object.assign(env, { CELULAR: espaco(Celular), COFRE: espaco(Cofre), PAINEL: espaco(Painel), CONVITE: espaco(Convite), SALA: espaco(Sala), COPIA: espaco(Copia) });
  const pede = (caminho, corpo, origem = ORIGEM, ip = '1.1.1.1', cab = {}) => servidor.fetch(new Request('https://s.dev' + caminho, { method: 'POST', headers: { Origin: origem, 'CF-Connecting-IP': ip, ...cab }, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) }), env);
  return { env, pede };
}
