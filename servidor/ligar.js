// Ligar dois celulares do mesmo dono. Um mostra um código de 6 números, o outro digita uma vez, e os dois passam a trocar o que mudou.
// O conteúdo chega aqui embaralhado: a chave nasce num celular e vai direto para o outro, também embaralhada. Este servidor não consegue ler.
import { DurableObject } from 'cloudflare:workers';
import { b64 } from './push.js';
import { gasta } from './porta.js';

const MIN = 6e4, DIA = 864e5, VALE_CODIGO = 5 * MIN, GUARDA_SALA = 90 * DIA;
const CODIGOS_POR_DIA = 300, ENTRADAS_POR_DIA = 1000, SALAS_POR_DIA = 60, TENTATIVAS = 10;
const MAX_LINHAS = 100, MAX_LINHA = 2e5, MAX_SALA = 2e4, PAGINA = 6e5;
export const MAX_TROCA = 7e5;

export const texto = (v, re) => typeof v === 'string' && re.test(v) ? v : null;
const ID = /^[\w-]{22,43}$/, PUB = /^[\w-]{87}$/, CODIGO = /^\d{6}$/;
export const HASH = /^[\w-]{43}$/;
const sorteia = n => b64(crypto.getRandomValues(new Uint8Array(n)));
export const resumo = async t => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));

// Muitos códigos digitados do mesmo lugar em 10 minutos: espera. O lugar fica só na memória, nunca guardado.
const tentou = new Map();
function podeTentar(lugar) {
  const agora = Date.now(), l = (tentou.get(lugar) || []).filter(t => agora - t < 10 * MIN);
  if (l.length >= TENTATIVAS) return false;
  if (tentou.size > 1000) tentou.clear();
  tentou.set(lugar, [...l, agora]);
  return true;
}

export async function corpo(req, max = 4096) { try { const t = await req.text(); return t.length > max ? null : JSON.parse(t); } catch { return null; } }
const convite = (env, codigo) => env.CONVITE.getByName(codigo), sala = (env, nome) => env.SALA.getByName(nome);

export const ROTAS_LIGAR = {
  // Celular 1: pede um código. `h` é o resumo da chave pública dele, conferido depois pelo celular 2.
  'POST /ligar/codigo': async (req, env, diz) => {
    const d = await corpo(req), h = texto(d?.h, HASH);
    if (!h) return diz({ erro: 'formato' }, 400);
    if (!await gasta(env, 'codigos', CODIGOS_POR_DIA)) return diz({ erro: 'limite do dia' }, 429);
    const bilhete = sorteia(24);
    for (let i = 0; i < 6; i++) {
      const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0');
      if (await convite(env, codigo).abrir(h, bilhete)) return diz({ codigo, bilhete, vale: VALE_CODIGO });
    }
    return diz({ erro: 'tente de novo' }, 503);
  },
  // Celular 2: digita o código. Serve uma vez só.
  'POST /ligar/entrar': async (req, env, diz) => {
    const d = await corpo(req), codigo = texto(d?.codigo, CODIGO), pub = texto(d?.pub, PUB), nome = d?.nome === 'iPhone' ? 'iPhone' : 'Android';
    if (!codigo || !pub) return diz({ erro: 'formato' }, 400);
    if (!podeTentar(req.headers.get('CF-Connecting-IP') || '') || !await gasta(env, 'entradas', ENTRADAS_POR_DIA)) return diz({ erro: 'muitas tentativas' }, 429);
    const bilhete = sorteia(24), h = await convite(env, codigo).entrar(pub, nome, bilhete);
    return h ? diz({ h, bilhete }) : diz({ erro: 'código' }, 404);
  },
  // Os dois: deixam a sua parte e leem a do outro.
  'POST /ligar/passo': async (req, env, diz) => {
    const d = await corpo(req), codigo = texto(d?.codigo, CODIGO), bilhete = texto(d?.bilhete, ID);
    if (!codigo || !bilhete) return diz({ erro: 'formato' }, 400);
    const r = await convite(env, codigo).passo(bilhete, { pub: texto(d.pub, PUB), pacote: texto(d.pacote, /^[\w-]{20,600}$/), nao: d.nao === true });
    return r ? diz(r) : diz({ erro: 'código' }, 404);
  },
  'POST /ligar/sala': async (req, env, diz) => {
    const d = await corpo(req), nome = texto(d?.sala, HASH), senha = texto(d?.senha, HASH);
    if (!nome || !senha) return diz({ erro: 'formato' }, 400);
    if (!await gasta(env, 'salas', SALAS_POR_DIA)) return diz({ erro: 'limite do dia' }, 429);
    return await sala(env, nome).criar(await resumo(senha)) ? diz({ ok: true }) : diz({ erro: 'sala' }, 409);
  },
  'POST /ligar/troca': async (req, env, diz) => {
    const d = await corpo(req, MAX_TROCA), nome = texto(d?.sala, HASH), senha = texto(d?.senha, HASH), muda = d?.muda;
    if (!nome || !senha || !Number.isSafeInteger(d.desde) || d.desde < 0 || !Array.isArray(muda) || muda.length > MAX_LINHAS) return diz({ erro: 'formato' }, 400);
    if (!muda.every(x => Array.isArray(x) && texto(x[0], /^[\w-]{22}$/) && texto(x[1], /^[\w-]+$/) && x[1].length <= MAX_LINHA)) return diz({ erro: 'formato' }, 400);
    const r = await sala(env, nome).trocar(await resumo(senha), d.desde, muda);
    return r.erro ? diz(r, r.erro === 'cheia' ? 413 : 404) : diz(r);
  },
  'POST /ligar/sair': async (req, env, diz) => {
    const d = await corpo(req), nome = texto(d?.sala, HASH), senha = texto(d?.senha, HASH);
    if (!nome || !senha) return diz({ erro: 'formato' }, 400);
    await sala(env, nome).fechar(await resumo(senha)); return diz({ ok: true });
  },
};

// Um por código. Some sozinho em 5 minutos.
export class Convite extends DurableObject {
  async abrir(h, bilhete) {
    const c = await this.ctx.storage.get('c');
    if (c && c.ate > Date.now()) return false;
    const ate = Date.now() + VALE_CODIGO;
    await this.ctx.storage.put('c', { h, a: bilhete, ate });
    await this.ctx.storage.setAlarm(ate + 1000);
    return true;
  }

  async lido() { const c = await this.ctx.storage.get('c'); return c && c.ate > Date.now() ? c : null; }

  async entrar(pub, nome, bilhete) {
    const c = await this.lido();
    if (!c || c.b) return null;
    await this.ctx.storage.put('c', { ...c, b: bilhete, pubB: pub, nome });
    return c.h;
  }

  async passo(bilhete, { pub, pacote, nao }) {
    const c = await this.lido();
    if (!c) return null;
    const um = bilhete === c.a;
    if (!um && bilhete !== c.b) return null;
    if (nao) { await this.ctx.storage.put('c', { h: c.h, a: c.a, b: c.b || 'fim', ate: c.ate, nao: true }); return { nao: true }; }
    if (c.nao) return { nao: true };
    if (um) {
      // Depois de dito, não muda: assim ninguém troca a chave no meio.
      if (pub && c.b && !c.pubA) c.pubA = pub;
      if (pacote && c.pubA && !c.pacote) c.pacote = pacote;
      if (pub || pacote) await this.ctx.storage.put('c', c);
      return { pub: c.pubB || null, nome: c.nome || null };
    }
    return { pub: c.pubA || null, pacote: c.pacote || null };
  }

  async alarm() { await this.ctx.storage.deleteAll(); }
}

// Uma por par de celulares. Guarda só a última versão de cada linha, embaralhada, e some depois de 90 dias parada.
export class Sala extends DurableObject {
  sql(q, ...v) { return this.ctx.storage.sql.exec(q, ...v).toArray(); }

  async criar(senha) {
    if (await this.ctx.storage.get('s')) return false;
    this.sql('CREATE TABLE IF NOT EXISTS linhas (nome TEXT PRIMARY KEY, vez INTEGER, corpo TEXT) WITHOUT ROWID');
    this.sql('CREATE INDEX IF NOT EXISTS por_vez ON linhas (vez)');
    await this.ctx.storage.put('s', { senha, vez: 0, viva: Date.now() });
    await this.ctx.storage.setAlarm(Date.now() + GUARDA_SALA);
    return true;
  }

  async aberta(senha) { const s = await this.ctx.storage.get('s'); return s && s.senha === senha ? s : null; }

  // Só aceita mudança de quem já leu tudo. Quem está atrasado recebe primeiro o que falta, junta no celular e manda de novo.
  async trocar(senha, desde, muda) {
    const s = await this.aberta(senha);
    if (!s) return { erro: 'fechada' };
    if (Date.now() - s.viva > DIA) { s.viva = Date.now(); await this.ctx.storage.put('s', s); await this.ctx.storage.setAlarm(s.viva + GUARDA_SALA); }
    if (desde > s.vez) return { erro: 'fechada' };
    if (desde < s.vez) {
      const novos = []; let ate = desde, peso = 0, mais = false;
      for (const l of this.ctx.storage.sql.exec('SELECT nome, vez, corpo FROM linhas WHERE vez>? ORDER BY vez', desde)) {
        // Corta só entre uma leva e outra, para nenhuma linha ficar para trás.
        if (l.vez !== ate && peso > PAGINA) { mais = true; break; }
        ate = l.vez; peso += l.corpo.length; novos.push([l.nome, l.corpo]);
      }
      return { ok: false, vez: mais ? ate : s.vez, novos, mais };
    }
    if (!muda.length) return { ok: true, vez: s.vez };
    if (this.sql('SELECT COUNT(*) n FROM linhas')[0].n + muda.length > MAX_SALA) return { erro: 'cheia' };
    s.vez++;
    for (const [nome, corpo] of muda) this.sql('INSERT INTO linhas VALUES (?,?,?) ON CONFLICT DO UPDATE SET vez=excluded.vez, corpo=excluded.corpo', nome, s.vez, corpo);
    await this.ctx.storage.put('s', s);
    return { ok: true, vez: s.vez };
  }

  async fechar(senha) { if (await this.aberta(senha)) await this.alarm(); }
  async alarm() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
}
