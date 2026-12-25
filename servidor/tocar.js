// Entrega um aviso ao serviço do navegador (Google, Apple, Mozilla ou Microsoft). Serve aos lembretes (index.js) e aos avisos do dono (painel.js).
import { embaralhar } from './push.js';

// `vale`: por quantos segundos o serviço guarda o aviso se o celular estiver sem internet.
// Devolve 'foi', 'saiu' (esse celular não recebe mais) ou 'depois' (vale tentar de novo).
export async function tocar(env, sub, { title, body, tag, data }, vale) {
  const app = env.APP;
  // Formato declarativo: no iPhone o aviso aparece mesmo se o app não acordar. No Android, o sw.js lê o mesmo texto.
  const texto = JSON.stringify({ web_push: 8030, mutable: true, notification: { title, body, navigate: app + '?go=' + data.go, lang: 'pt-BR', tag, icon: app + 'icons/icon-192.png', data, mutable: true } });
  try {
    const { chave, jwt } = await env.COFRE.getByName('cofre').cracha(new URL(sub.endpoint).origin);
    const res = await fetch(sub.endpoint, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), body: await embaralhar(texto, sub.keys),
      headers: { Authorization: 'vapid t=' + jwt + ', k=' + chave, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(vale), Urgency: 'high' },
    });
    await res.body?.cancel();
    if (res.ok) return 'foi';
    console.warn('aviso recusado', res.status, new URL(sub.endpoint).hostname);
    if (res.status === 404 || res.status === 410 || res.status === 403) return 'saiu';
    return res.status === 429 || res.status >= 500 ? 'depois' : 'foi';
  } catch (e) { console.warn('aviso sem resposta', e?.message); return 'depois'; }
}
