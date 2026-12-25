// Cópia do app guardada aqui, trancada no celular. A chave nasce da digital da pessoa e nunca passa por este servidor: ele não consegue ler.
// Fica uma por dia da loja, só os últimos dias de cada celular. Desligou no celular, apaga na hora; parada, some em 180 dias.
import { DurableObject } from 'cloudflare:workers';
import { HASH, corpo, resumo, texto } from './ligar.js';
import { ehDono, gastaLugar } from './porta.js';

const DIA = 864e5, VIRA = 8 * 36e5; // o dia da loja vira às 5h de Brasília, 8h no relógio do servidor
const GUARDA = 180 * DIA, DIAS = 3, CELULARES = 5, MAX_CORPO = 15e5, POR_LUGAR = 200, POR_DIA = 2000;
export const MAX_COPIA = MAX_CORPO + 2000;

const CELULAR = /^[\w-]{22}$/, ROTULO = /^[\w-]{20,1000}$/, TRANCADO = /^[\w-]+$/;
// Todo pedido traz o nome da cópia e a senha dela, que também nascem da digital. Aqui fica só o resumo da senha.
async function abre(req, max) {
  const d = await corpo(req, max), nome = texto(d?.copia, HASH), senha = texto(d?.senha, HASH);
  return nome && senha ? { d, nome, senha: await resumo(senha) } : null;
}
const copia = (env, nome) => env.COPIA.getByName(nome);
const naoTem = diz => diz({ erro: 'cópia' }, 404), torto = diz => diz({ erro: 'formato' }, 400);

export const ROTAS_COPIA = {
  // Em teste: cópia nova só nasce com a chave do dono. Depois disso vale a senha da cópia, porque o celular novo ainda não tem a do dono.
  'POST /copia/guardar': async (req, env, diz) => {
    const p = await abre(req, MAX_COPIA), d = p?.d;
    if (!p || !texto(d.celular, CELULAR) || !Number.isSafeInteger(d.vez) || !texto(d.rotulo, ROTULO) || !texto(d.corpo, TRANCADO) || d.corpo.length > MAX_CORPO) return torto(diz);
    if (await gastaLugar(env, req, 'copia', POR_LUGAR, POR_DIA)) return diz({ erro: 'limite do dia' }, 429);
    return await copia(env, p.nome).guardar(p.senha, d, await ehDono(req, env)) ? diz({ ok: true }) : naoTem(diz);
  },
  'POST /copia/listar': async (req, env, diz) => {
    const p = await abre(req);
    if (!p) return torto(diz);
    const copias = await copia(env, p.nome).listar(p.senha);
    return copias ? diz({ copias }) : naoTem(diz);
  },
  'POST /copia/trazer': async (req, env, diz) => {
    const p = await abre(req);
    if (!p || !Number.isSafeInteger(p.d.id)) return torto(diz);
    const c = await copia(env, p.nome).trazer(p.senha, p.d.id);
    return c ? diz(c) : naoTem(diz);
  },
  'POST /copia/apagar': async (req, env, diz) => {
    const p = await abre(req);
    if (!p || !texto(p.d.celular, CELULAR)) return torto(diz);
    const r = await copia(env, p.nome).apagar(p.senha, p.d.celular);
    return r ? diz(r) : naoTem(diz);
  },
};

// Uma por digital registrada. Pode ter as cópias de mais de um celular da mesma pessoa.
export class Copia extends DurableObject {
  sql(q, ...v) { return this.ctx.storage.sql.exec(q, ...v).toArray(); }

  async minha(senha) { return (await this.ctx.storage.get('s'))?.senha === senha; }

  async guardar(senha, { celular, vez, rotulo, corpo }, dono) {
    if (!await this.minha(senha)) {
      if (!dono || await this.ctx.storage.get('s')) return false;
      this.sql('CREATE TABLE IF NOT EXISTS copias (id INTEGER PRIMARY KEY, celular TEXT, dia TEXT, em INTEGER, vez INTEGER, rotulo TEXT, corpo TEXT, UNIQUE (celular, dia))');
      await this.ctx.storage.put('s', { senha });
    }
    const em = Date.now(), dia = new Date(em - VIRA).toISOString().slice(0, 10);
    this.sql('INSERT INTO copias (celular, dia, em, vez, rotulo, corpo) VALUES (?,?,?,?,?,?) ON CONFLICT (celular, dia) DO UPDATE SET em=excluded.em, vez=excluded.vez, rotulo=excluded.rotulo, corpo=excluded.corpo', celular, dia, em, vez, rotulo, corpo);
    this.sql('DELETE FROM copias WHERE em < ?', em - GUARDA);
    this.sql('DELETE FROM copias WHERE celular = ? AND dia NOT IN (SELECT dia FROM copias WHERE celular = ? ORDER BY dia DESC LIMIT ?)', celular, celular, DIAS);
    this.sql('DELETE FROM copias WHERE celular NOT IN (SELECT celular FROM copias GROUP BY celular ORDER BY MAX(em) DESC LIMIT ?)', CELULARES);
    await this.ctx.storage.setAlarm(em + GUARDA);
    return true;
  }

  async listar(senha) { return await this.minha(senha) ? this.sql('SELECT id, celular, em, vez, rotulo, LENGTH(corpo) AS tamanho FROM copias ORDER BY em DESC') : null; }

  async trazer(senha, id) { return await this.minha(senha) && this.sql('SELECT celular, vez, corpo FROM copias WHERE id = ?', id)[0] || null; }

  // Tira as deste celular. Sem nenhuma, não sobra nada: `vazia` avisa o app de que a chave da digital não serve mais.
  async apagar(senha, celular) {
    if (!await this.minha(senha)) return null;
    this.sql('DELETE FROM copias WHERE celular = ?', celular);
    const vazia = !this.sql('SELECT COUNT(*) AS n FROM copias')[0].n;
    if (vazia) await this.alarm();
    return { vazia };
  }

  async alarm() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
}
