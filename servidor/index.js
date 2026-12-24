// Servidor dos avisos do Plano de Chão: toca o lembrete na hora certa, mesmo com o app fechado.
// Guarda por celular só o endereço do aviso (que o próprio navegador cria), os horários e o tipo de cada um. Nada do plantão passa por aqui.
import { DurableObject } from 'cloudflare:workers';
import { assinar, deB64, embaralhar, novaChave } from './push.js';

const MIN = 6e4, HORA = 60 * MIN, MAX_AVISOS = 100, MAX_CORPO = 8192, VALE = 30 * MIN;
// O app troca estes textos pelos completos, que ficam no celular. Estes aparecem se ele não conseguir.
const TIPOS = {
  rota: ['Rota da hora', 'Hora de passar a rota', 'rotas'],
  relatorio: ['Relatório da hora', 'Hora de enviar o relatório para o grupo', 'relatorios'],
  pico: ['Pico em 15 minutos', 'Confira as áreas do plantão', 'plantao'],
  tarefa: ['Tarefa agora', 'Tem tarefa marcada para este horário', 'tarefas'],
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

const nome = async endpoint => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))].map(b => b.toString(16).padStart(2, '0')).join('');

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origem = new URL(env.APP).origin;
    const cab = { 'Access-Control-Allow-Origin': origem, 'Cross-Origin-Resource-Policy': 'cross-origin', 'Cache-Control': 'no-store', Vary: 'Origin' };
    const diz = (corpo, status = 200) => Response.json(corpo, { status, headers: cab });
    if (req.method === 'GET' && url.pathname === '/') return new Response('Servidor de avisos do Plano de Chão: funcionando.', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cab, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (req.method === 'GET' && url.pathname === '/chave') return diz({ chave: await env.COFRE.getByName('cofre').publica() });
    if (req.method !== 'POST' || !['/avisos', '/apagar'].includes(url.pathname)) return diz({ erro: 'não existe' }, 404);
    if (req.headers.get('Origin') !== origem) return diz({ erro: 'origem' }, 403);
    if (+(req.headers.get('Content-Length') || 0) > MAX_CORPO) return diz({ erro: 'grande demais' }, 413);
    const texto = await req.text();
    if (texto.length > MAX_CORPO) return diz({ erro: 'grande demais' }, 413);
    let d; try { d = JSON.parse(texto); } catch { return diz({ erro: 'formato' }, 400); }
    const sub = lerAssinatura(d?.assinatura, env);
    if (!sub) return diz({ erro: 'assinatura' }, 400);
    const lista = url.pathname === '/apagar' ? [] : lerLista(d.lista, Date.now());
    if (!lista) return diz({ erro: 'lista' }, 400);
    const celular = env.CELULAR.getByName(await nome(sub.endpoint));
    await celular.guardar(sub, lista);
    return diz({ ok: true, avisos: lista.length });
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
      const r = await this.tocar(d.sub, x);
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

  async tocar(sub, [t, tipo]) {
    const [title, body, go] = TIPOS[tipo], app = this.env.APP;
    // Formato declarativo: no iPhone o aviso aparece mesmo se o app não acordar. No Android, o sw.js lê o mesmo texto.
    const texto = JSON.stringify({ web_push: 8030, mutable: true, notification: { title, body, navigate: app + '?go=' + go, lang: 'pt-BR', tag: tipo, icon: app + 'icons/icon-192.png', data: { at: t, tipo, go }, mutable: true } });
    try {
      const { chave, jwt } = await this.env.COFRE.getByName('cofre').cracha(new URL(sub.endpoint).origin);
      const res = await fetch(sub.endpoint, {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), body: await embaralhar(texto, sub.keys),
        headers: { Authorization: 'vapid t=' + jwt + ', k=' + chave, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(VALE / 1000), Urgency: 'high' },
      });
      await res.body?.cancel();
      if (res.ok) return 'foi';
      console.warn('aviso recusado', res.status, new URL(sub.endpoint).hostname);
      if (res.status === 404 || res.status === 410 || res.status === 403) return 'saiu';
      return res.status === 429 || res.status >= 500 ? 'depois' : 'foi';
    } catch (e) { console.warn('aviso sem resposta', e?.message); return 'depois'; }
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
