// Mostra uma foto JPEG à inteligência artificial da própria Cloudflare e devolve o texto. A foto passa pela memória e some: nada é guardado aqui.
const MODELO = '@cf/google/gemma-4-26b-a4b-it';
export const ehJpeg = b => b.length >= 100 && b[0] === 0xff && b[1] === 0xd8;
export async function lerFoto(env, b, pedido, max) {
  let bin = ''; for (let i = 0; i < b.length; i += 8192) bin += String.fromCharCode(...b.subarray(i, i + 8192));
  const r = await env.AI.run(MODELO, {
    messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + btoa(bin) } }, { type: 'text', text: pedido }] }],
    temperature: 0, max_completion_tokens: max, chat_template_kwargs: { enable_thinking: false },
  });
  const texto = r?.choices?.[0]?.message?.content ?? r?.response;
  if (typeof texto !== 'string' || !texto.trim()) throw new Error('resposta vazia');
  return texto;
}
// 4006: acabou o grátis do dia. A Cloudflare para de responder até as 21h de Brasília, não cobra.
export function falhou(e, nome, diz) {
  if (/4006|daily free allocation/i.test(e?.message)) return diz({ erro: 'limite do dia' }, 429);
  console.warn(nome + ' sem leitura', String(e?.message).slice(0, 200));
  return diz({ erro: 'leitor' }, 502);
}
