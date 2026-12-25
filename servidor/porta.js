// Quem pode entrar e quanto pode gastar. O endereço do servidor é público, então tudo que custa cota passa por aqui.
import { b64 } from './push.js';
const enc = new TextEncoder();

// A senha é criada pelo dono na Cloudflare (SENHA_DONO) e nunca aparece aqui. O app guarda só esta chave, que muda se a senha mudar.
async function chaveDe(senha, uso = 'dono') {
  const k = await crypto.subtle.importKey('raw', enc.encode(senha), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode('plano-de-chao:' + uso + ':1')));
}
// Compara sempre até o fim, para o tempo da resposta não dar pista.
function igual(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

export const temSenha = env => typeof env.SENHA_DONO === 'string' && env.SENHA_DONO.length >= 10;
export async function ehDono(req, env) {
  const m = /^Bearer ([\w-]{43})$/.exec(req.headers.get('Authorization') || '');
  return !!m && temSenha(env) && igual(m[1], await chaveDe(env.SENHA_DONO));
}
// Marca da senha de agora, que não abre nada. Quem foi ligado com a senha antiga fica com a marca antiga.
export const marcaDaSenha = async env => temSenha(env) ? chaveDe(env.SENHA_DONO, 'vigia') : '';
export async function entrar(senha, env) {
  const certa = await chaveDe(env.SENHA_DONO);
  return igual(await chaveDe(senha), certa) ? certa : '';
}
// Soma 1 no gasto do dia. Devolve false quando passou do limite: aí a rota responde 429 e não chama nada caro.
export const gasta = (env, nome, limite) => env.PAINEL.getByName('painel').gasta(nome, limite);

// De onde veio o pedido. Na internet do celular (IPv6) cada aparelho tem um bloco inteiro de endereços: vale o bloco.
function lugarDe(req) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  if (!ip.includes(':')) return ip;
  const [a, b] = ip.split('::'), x = a ? a.split(':') : [], y = b ? b.split(':') : [];
  return [...x, ...Array(Math.max(0, 8 - x.length - y.length)).fill('0'), ...y].slice(0, 4).join(':');
}
// O mesmo gasto, com um limite menor para cada lugar. Devolve vazio se pode, ou o que acabou: 'lugar' ou 'dia'. O que pesa mais soma mais (`quanto`).
export const gastaLugar = (env, req, nome, porLugar, limite, quanto) => env.PAINEL.getByName('painel').gastaLugar(nome, lugarDe(req), porLugar, limite, quanto);
