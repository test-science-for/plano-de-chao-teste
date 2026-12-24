// Quem pode entrar e quanto pode gastar. O endereço do servidor é público, então tudo que custa cota passa por aqui.
import { b64 } from './push.js';
const enc = new TextEncoder();

// A senha é criada pelo dono na Cloudflare (SENHA_DONO) e nunca aparece aqui. O app guarda só esta chave, que muda se a senha mudar.
async function chaveDe(senha) {
  const k = await crypto.subtle.importKey('raw', enc.encode(senha), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode('plano-de-chao:dono:1')));
}
// Compara sempre até o fim, para o tempo da resposta não dar pista.
function igual(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

export const temSenha = env => typeof env.SENHA_DONO === 'string' && env.SENHA_DONO.length >= 10;
export async function ehDono(req, env) {
  const m = /^Bearer ([\w-]{43})$/.exec(req.headers.get('Authorization') || '');
  return !!m && temSenha(env) && igual(m[1], await chaveDe(env.SENHA_DONO));
}
export async function entrar(senha, env) {
  const certa = await chaveDe(env.SENHA_DONO);
  return igual(await chaveDe(senha), certa) ? certa : '';
}
// Soma 1 no gasto do dia. Devolve false quando passou do limite: aí a rota responde 429 e não chama nada caro.
export const gasta = (env, nome, limite) => env.PAINEL.getByName('painel').gasta(nome, limite);
