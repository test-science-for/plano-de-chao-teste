// Web Push sem biblioteca: assinatura do servidor (VAPID, RFC 8292) e texto embaralhado para só o celular ler (RFC 8291).
const enc = new TextEncoder(), P256 = { name: 'ECDH', namedCurve: 'P-256' };
export const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const deB64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const junta = (...partes) => { const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of partes) { r.set(p, i); i += p.length; } return r; };

async function hkdf(salt, segredo, info, bytes) {
  const chave = await crypto.subtle.importKey('raw', segredo, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, chave, bytes * 8));
}

// `fixo` só serve para o teste, que confere com o exemplo oficial da RFC 8291.
export async function embaralhar(texto, { p256dh, auth }, fixo) {
  const publicaCelular = deB64(p256dh), salt = fixo?.salt || crypto.getRandomValues(new Uint8Array(16));
  const par = fixo?.par || await crypto.subtle.generateKey(P256, true, ['deriveBits']);
  const minha = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const dele = await crypto.subtle.importKey('raw', publicaCelular, P256, false, []);
  const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: dele }, par.privateKey, 256));
  const ikm = await hkdf(deB64(auth), segredo, junta(enc.encode('WebPush: info\0'), publicaCelular, minha), 32);
  const chave = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const corpo = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, chave, junta(enc.encode(texto), new Uint8Array([2]))));
  return junta(salt, new Uint8Array([0, 0, 16, 0, minha.length]), minha, corpo);
}

export async function assinar(privada, aud, sub, exp) {
  const parte = o => b64(enc.encode(JSON.stringify(o))), miolo = parte({ typ: 'JWT', alg: 'ES256' }) + '.' + parte({ aud, exp, sub });
  const chave = await crypto.subtle.importKey('jwk', privada, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return miolo + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, chave, enc.encode(miolo)));
}

export async function novaChave() {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', par.privateKey);
  return { privada: { kty, crv, x, y, d }, publica: b64(await crypto.subtle.exportKey('raw', par.publicKey)) };
}
