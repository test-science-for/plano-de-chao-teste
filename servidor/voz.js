// Fala em texto, para o iPhone: o app instalado lá não tem reconhecimento de voz do navegador.
// O áudio chega, vira texto e some junto com o pedido: nada é guardado nem escrito em registro.
import { gastaLugar } from './porta.js';
const MODELO = '@cf/openai/whisper-large-v3-turbo', POR_DIA = 1500, POR_CELULAR = 400;
export const MAX_VOZ = 520000; // 16 segundos em WAV de 16 kHz

function base64(b) { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); }
const letras = (b, i) => String.fromCharCode(...b.subarray(i, i + 4));
// Mostra ao modelo o formato esperado. Com os exemplos ele acerta mais as datas, e não inventa ano quando ninguém falou.
const dica = ano => 'Batata doce, 12 do 3 de ' + (ano + 1) % 100 + '. Molho Tasty, 5 do 10 de ' + (ano + 2) % 100 + '. Produtos: molho Tasty, molho CBO, molho Big Mac, molho Mequinese, Mc Mix paçoca, ketchup sachê, ketchup pouch, cebola shoyu, casquinha black, Ovomaltine Rocks, carne Crispy, suco Ice Tea Leão.';
// Com barulho e sem fala, o modelo às vezes inventa frase de legenda de vídeo.
const INVENTADA = /amara\.org|legendas? (pela|por)|inscreva-se|obrigad[oa] por assistir/i;

export async function voz(req, env, diz) {
  const b = new Uint8Array(await req.arrayBuffer());
  if (b.length > MAX_VOZ) return diz({ erro: 'grande demais' }, 413);
  if (b.length < 3000 || letras(b, 0) !== 'RIFF' || letras(b, 8) !== 'WAVE') return diz({ erro: 'formato' }, 400);
  const acabou = await gastaLugar(env, req, 'voz', POR_CELULAR, POR_DIA);
  if (acabou) return diz({ erro: acabou === 'lugar' ? 'limite deste celular' : 'limite do dia' }, 429);
  try {
    const r = await env.AI.run(MODELO, { audio: base64(b), task: 'transcribe', language: 'pt', vad_filter: true, condition_on_previous_text: false, initial_prompt: dica(new Date(Date.now()).getUTCFullYear()) });
    const texto = String(r?.text || '').trim().slice(0, 600);
    return diz({ texto: INVENTADA.test(texto) ? '' : texto });
  } catch (e) {
    // Cota grátis da Cloudflare acabou: não cobra, só recusa até as 21h de Brasília.
    const cota = /neurons|allocation|4006|3036/i.test(String(e?.message));
    return cota ? diz({ erro: 'limite do dia' }, 429) : diz({ erro: 'voz' }, 502);
  }
}
