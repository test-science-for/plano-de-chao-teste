// Servidor do Plano de Chão: toca o lembrete na hora certa com o app fechado, soma quantos celulares usam o app e guarda os relatos de problema (painel.js).
// Avisos: guarda por celular só o endereço do aviso (que o próprio navegador cria), os horários e o tipo de cada um. Nada do plantão passa por aqui.
import { DurableObject } from 'cloudflare:workers';
import { MAX_COPIA, ROTAS_COPIA } from './copia.js';
import { MAX_TROCA, ROTAS_LIGAR } from './ligar.js';
import { lerRelato, lerUso } from './painel.js';
import { ehDono, entrar, gastaLugar, temSenha } from './porta.js';
import { assinar, deB64, novaChave } from './push.js';
import { MAX_FOLHA, quadro } from './quadro.js';
import { MAX_RELATORIO, relatorio } from './relatorio.js';
import { tocar } from './tocar.js';
import { MAX_VOZ, voz } from './voz.js';
export { Copia } from './copia.js';
export { Convite, Sala } from './ligar.js';
export { Painel } from './painel.js';

const MIN = 6e4, HORA = 60 * MIN, MAX_AVISOS = 100, MAX_CORPO = 8192, VALE = 30 * MIN, RELATOS_POR_LUGAR = 10, RELATOS_POR_DIA = 200;
// Rotas que recebem arquivo (voz, foto) põem aqui o tamanho máximo, em bytes. A rota confere de novo depois de ler.
const GRANDES = { 'POST /voz': MAX_VOZ, 'POST /quadro': MAX_FOLHA, 'POST /relatorio': MAX_RELATORIO, 'POST /ligar/troca': MAX_TROCA, 'POST /copia/guardar': MAX_COPIA };
// O app troca estes textos pelos completos, que ficam no celular. Estes aparecem se ele não conseguir.
const TIPOS = {
  rota: ['Rota da hora', 'Hora de passar a rota', 'rotas'],
  relatorio: ['Relatório da hora', 'Hora de enviar o relatório para o grupo', 'relatorios'],
  pico: ['Pico em 15 minutos', 'Confira as áreas do plantão', 'plantao'],
  tarefa: ['Tarefa agora', 'Tem tarefa marcada para este horário', 'tarefas'],
  validade: ['Produto perto de vencer', 'Confira as datas na Dupla checagem', 'dupla'],
  teste: ['Teste de aviso', 'Os avisos chegam com o app fechado', 'plantao'],
};
// Só os serviços de aviso do Google, da Apple, da Mozilla e da Microsoft. Assim ninguém usa o servidor para chamar outro site.
const SERVICOS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com)$/;

function lerAssinatura(a, env) {
  try {
    const u = new URL(a.endpoint), teste = env.SERVICO_TESTE && u.origin === env.SERVICO_TESTE;
    if (!teste && (u.protocol !== 'https:' || u.port || !SERVICOS.test(u.hostname)) || a.endpoint.length > 1000) return null;
    const { p256dh, auth } = a.keys;
    if (deB64(p256dh).length !== 65 || deB64(auth).length !== 16) return null;
    return { endpoint: a.endpoint, keys: { p256dh, auth } };
  } catch { return null; }
}

function lerLista(l, agora) {
  if (!Array.isArray(l) || l.length > MAX_AVISOS) return null;
  const vistos = new Set(), out = [];
  for (const x of l) {
    if (!Array.isArray(x) || !Number.isSafeInteger(x[0]) || !Object.hasOwn(TIPOS, x[1])) return null;
    const [t, tipo] = x, k = t + tipo;
    if (t < agora - MIN || t > agora + 24 * HORA || vistos.has(k)) continue;
    vistos.add(k); out.push([t, tipo]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

const lembrete = ([at, tipo]) => { const [title, body, go] = TIPOS[tipo]; return { title, body, tag: tipo, data: { at, tipo, go } }; };
const nome = async endpoint => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))].map(b => b.toString(16).padStart(2, '0')).join('');

// Uma linha por rota: recebe o pedido, o ambiente e `diz`, que responde em JSON. As que custam cota usam ehDono e gasta (porta.js).
const ROTAS = {
  ...ROTAS_LIGAR,
  ...ROTAS_COPIA,
  'GET /chave': async (req, env, diz) => diz({ chave: await env.COFRE.getByName('cofre').publica() }),
  'POST /avisos': async (req, env, diz) => avisos(req, env, diz, d => lerLista(d.lista, Date.now())),
  'POST /apagar': async (req, env, diz) => avisos(req, env, diz, () => []),
  'POST /uso': async (req, env, diz) => {
    const u = lerUso(await lerCorpo(req));
    if (!u) return diz({ erro: 'formato' }, 400);
    return await env.PAINEL.getByName('painel').contar(u) ? diz({ ok: true }) : diz({ erro: 'limite do dia' }, 429);
  },
  'POST /esquecer': async (req, env, diz) => {
    const d = await lerCorpo(req);
    if (typeof d?.id !== 'string' || d.id.length > 40) return diz({ erro: 'formato' }, 400);
    await env.PAINEL.getByName('painel').esquecer(d.id); return diz({ ok: true });
  },
  'POST /dono': async (req, env, diz) => {
    if (!temSenha(env)) return diz({ erro: 'sem senha' }, 503);
    const d = await lerCorpo(req);
    if (typeof d?.senha !== 'string' || !d.senha || d.senha.length > 200) return diz({ erro: 'formato' }, 400);
    if (!await env.PAINEL.getByName('painel').podeTentar(req.headers.get('CF-Connecting-IP') || '')) return diz({ erro: 'muitas tentativas' }, 429);
    const chave = await entrar(d.senha, env);
    return chave ? diz({ chave }) : diz({ erro: 'senha' }, 401);
  },
  'POST /voz': voz,
  'POST /quadro': quadro,
  'POST /relatorio': relatorio,
  // Qualquer pessoa manda, com limite por lugar e por dia. Ler e apagar é só do dono.
  'POST /relato': async (req, env, diz) => {
    const r = lerRelato(await lerCorpo(req));
    if (!r) return diz({ erro: 'formato' }, 400);
    const cheio = await gastaLugar(env, req, 'relato', RELATOS_POR_LUGAR, RELATOS_POR_DIA);
    if (cheio) return diz({ erro: cheio === 'lugar' ? 'limite deste celular' : 'limite do dia' }, 429);
    await env.PAINEL.getByName('painel').relatar(r); return diz({ ok: true });
  },
  'POST /relato/apagar': async (req, env, diz) => {
    if (!await ehDono(req, env)) return diz({ erro: 'senha' }, 401);
    const d = await lerCorpo(req);
    if (!Number.isSafeInteger(d?.id)) return diz({ erro: 'formato' }, 400);
    await env.PAINEL.getByName('painel').apagarRelato(d.id); return diz({ ok: true });
  },
  // O celular do dono pede para ser avisado de erro e relato novos. Desligar não pede senha: basta ser o próprio celular.
  'POST /vigia': async (req, env, diz) => {
    const d = await lerCorpo(req), sub = lerAssinatura(d?.assinatura, env);
    if (!sub || typeof d.liga !== 'boolean') return diz({ erro: 'formato' }, 400);
    if (d.liga && !await ehDono(req, env)) return diz({ erro: 'senha' }, 401);
    const painel = env.PAINEL.getByName('painel'), n = await nome(sub.endpoint);
    await (d.liga ? painel.vigiar(n, sub) : painel.largar(n)); return diz({ ok: true });
  },
  'GET /painel': async (req, env, diz) => await ehDono(req, env) ? diz(await env.PAINEL.getByName('painel').resumo()) : diz({ erro: 'senha' }, 401),
};

async function lerCorpo(req) { try { const t = await req.text(); return t.length > MAX_CORPO ? null : JSON.parse(t); } catch { return null; } }

async function avisos(req, env, diz, listaDe) {
  const d = await lerCorpo(req), sub = lerAssinatura(d?.assinatura, env);
  if (!sub) return diz({ erro: 'assinatura' }, 400);
  const lista = listaDe(d);
  if (!lista) return diz({ erro: 'lista' }, 400);
  await env.CELULAR.getByName(await nome(sub.endpoint)).guardar(sub, lista);
  return diz({ ok: true, avisos: lista.length });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origem = new URL(env.APP).origin;
    const cab = { 'Access-Control-Allow-Origin': origem, 'Cross-Origin-Resource-Policy': 'cross-origin', 'Cache-Control': 'no-store', Vary: 'Origin' };
    const diz = (corpo, status = 200) => Response.json(corpo, { status, headers: cab });
    if (req.method === 'GET' && url.pathname === '/') return new Response('Servidor de avisos do Plano de Chão: funcionando.', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cab, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' } });
    const chave = req.method + ' ' + url.pathname, rota = Object.hasOwn(ROTAS, chave) && ROTAS[chave];
    if (!rota) return diz({ erro: 'não existe' }, 404);
    if (req.method === 'POST' && req.headers.get('Origin') !== origem) return diz({ erro: 'origem' }, 403);
    if (+(req.headers.get('Content-Length') || 0) > (GRANDES[chave] || MAX_CORPO)) return diz({ erro: 'grande demais' }, 413);
    return rota(req, env, diz);
  },
};

// Um por celular. A lista nova sempre troca a antiga inteira, e depois do último aviso não sobra nada guardado.
export class Celular extends DurableObject {
  async guardar(sub, lista) {
    if (!lista.length) return this.apagar();
    await this.ctx.storage.put('d', { sub, lista });
    await this.ctx.storage.setAlarm(lista[0][0]);
  }

  async apagar() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }

  async alarm() {
    const d = await this.ctx.storage.get('d');
    if (!d) return;
    const agora = Date.now(), hora = d.lista.filter(x => x[0] <= agora + 1000 && x[0] > agora - VALE);
    const falhou = [];
    for (const x of hora) {
      const r = await tocar(this.env, d.sub, lembrete(x), VALE / 1000);
      if (r === 'saiu') return this.sumiu(d.sub);
      if (r === 'depois') falhou.push(x);
    }
    // Enquanto enviava, o app pode ter mandado uma lista nova: ela vale mais que a antiga.
    const novo = await this.ctx.storage.get('d');
    if (!novo) return;
    const foi = new Set(hora.filter(x => !falhou.includes(x)).map(String));
    const lista = novo.lista.filter(x => x[0] > agora - VALE && !foi.has(String(x)));
    if (!lista.length) return this.apagar();
    await this.ctx.storage.put('d', { sub: novo.sub, lista });
    await this.ctx.storage.setAlarm(Math.max(lista[0][0], falhou.length ? Date.now() + MIN : 0));
  }

  async sumiu(sub) {
    const d = await this.ctx.storage.get('d');
    if (d && d.sub.keys.auth === sub.keys.auth) await this.apagar();
  }
}

// Um só para o servidor inteiro: cria a chave na primeira vez e nunca mostra a parte secreta. Por isso não há segredo no repositório.
export class Cofre extends DurableObject {
  async chaves() {
    return this.ctx.blockConcurrencyWhile(async () => {
      let c = await this.ctx.storage.get('chaves');
      if (!c) { c = await novaChave(); await this.ctx.storage.put('chaves', c); }
      return c;
    });
  }

  async publica() { return (await this.chaves()).publica; }

  // A Apple pede para não trocar o crachá mais de uma vez por hora, então ele fica guardado e vale 12 h.
  async cracha(aud) {
    const c = await this.chaves(), k = 'jwt:' + aud, seg = Math.floor(Date.now() / 1000);
    let j = await this.ctx.storage.get(k);
    if (!j || j.exp < seg + 3600) { const exp = seg + 12 * 3600; j = { exp, jwt: await assinar(c.privada, aud, this.env.APP, exp) }; await this.ctx.storage.put(k, j); }
    return { chave: c.publica, jwt: j.jwt };
  }
}
