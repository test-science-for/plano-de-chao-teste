// Quantos celulares usam o app, quais telas abrem e quais erros aparecem. Só de quem não desligou o envio no app.
// Cada celular é um número sorteado por ele mesmo: não há nome, modelo, endereço de internet nem nada do plantão.
// Aqui ficam também os relatos que a pessoa escreve e envia, e o aviso ao dono quando chega erro ou relato novo.
import { DurableObject } from 'cloudflare:workers';
import { marcaDaSenha } from './porta.js';
import { b64 } from './push.js';
import { tocar } from './tocar.js';

const HORA = 36e5, DIA = 24 * HORA, GUARDA = 90, GUARDA_ERRO = 30, MAX_ERROS = 200, NOVOS_POR_DIA = 300, PEDIDOS_POR_DIA = 5000;
const GUARDA_RELATO = 180, MAX_RELATOS = 500, MAX_TEXTO = 2000, MAX_ABERTURAS = 500, MAX_VIGIAS = 5, AVISOS_DONO = 10, MAX_FILA = 100;
// As telas do app. Nome que não está aqui não entra na conta. A lista tem que ser igual à do app (test-pwa.mjs confere).
export const TELAS_APP = ['plantao', 'lancamentos', 'rotas', 'tarefas', 'mais', 'dupla', 'usar', 'quadro', 'validades', 'relatorios', 'historico', 'fotos', 'backup', 'config'];
// Dia no horário de Brasília.
const dia = (atras = 0) => new Date(Date.now() - 3 * HORA - atras * DIA).toISOString().slice(0, 10);
// O dono só é avisado das 8h às 23h de Brasília (11h às 2h no horário do servidor). O que chega de noite espera a manhã.
const manha = t => { const oito = Math.floor(t / DIA) * DIA + 11 * HORA; return oito > t ? oito : oito + DIA; };
const deDia = t => { const h = new Date(t).getUTCHours(); return h >= 2 && h < 11 ? manha(t) : t; };
const curto = (v, re, n) => typeof v === 'string' && v.length <= n && re.test(v) ? v : null;

const lerVersao = v => curto(v, /^v\d+\.\d+$/, 12), lerTela = v => curto(v, /^[a-z]{0,20}$/, 20) || '';
const lerErros = (l, versao) => !Array.isArray(l) || l.length > 5 ? null : l.map(e => ({ msg: typeof e?.msg === 'string' ? e.msg.replace(/[\u0000-\u001f]/g, ' ').slice(0, 160) : '', tela: lerTela(e?.tela), versao: lerVersao(e?.versao) || versao })).filter(e => e.msg);

export function lerUso(d) {
  const id = curto(d?.id, /^[\w-]{16,40}$/, 40), versao = lerVersao(d?.versao), sistema = ['Android', 'iPhone', 'Outro'].includes(d?.sistema) ? d.sistema : null, erros = lerErros(d?.erros, versao);
  // `telas` só vem de quem conta os toques, e das versões 0.115 em diante.
  const t = d?.telas ?? {};
  if (!id || !versao || !sistema || !erros || typeof t !== 'object' || Array.isArray(t)) return null;
  const telas = TELAS_APP.filter(k => Object.hasOwn(t, k) && Number.isFinite(t[k]) && t[k] >= 1).map(k => [k, Math.min(MAX_ABERTURAS, Math.floor(t[k]))]);
  return { id, versao, sistema, instalado: d.instalado === true ? 1 : 0, erros, telas };
}

export function lerRelato(d) {
  const texto = typeof d?.texto === 'string' ? d.texto.replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim() : '', versao = lerVersao(d?.versao), erros = lerErros(d?.erros, versao);
  if (!['problema', 'ideia'].includes(d?.tipo) || !texto || texto.length > MAX_TEXTO || !versao || !erros) return null;
  return { tipo: d.tipo, texto, tela: lerTela(d.tela), versao, celular: typeof d.celular === 'string' ? d.celular.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80) : '', erros };
}

// O mesmo erro muda de linha a cada versão. Para saber se é novo, a linha não conta.
const semLinha = m => m.replace(/ @\d+:\d+$/, '');
function avisoDoDono(fila) {
  const erros = fila.filter(x => x.tipo === 'erro'), relatos = fila.filter(x => x.tipo === 'relato'), n = (l, um, varios) => l.length === 1 ? '1 ' + um : l.length + ' ' + varios;
  const title = erros.length && relatos.length ? n(relatos, 'relato', 'relatos') + ' e ' + n(erros, 'erro', 'erros') + ' novos' : relatos.length ? (relatos.length === 1 ? 'Relato novo' : relatos.length + ' relatos novos') : erros.length === 1 ? 'Erro novo no app' : erros.length + ' erros novos no app';
  const l = [...relatos, ...erros].map(x => x.texto.replace(/\s+/g, ' ')), corta = (t, m) => t.length > m ? t.slice(0, m - 1) + '…' : t;
  return { title, body: l.slice(0, 3).map(t => corta(t, l.length > 1 ? 60 : 140)).join(' · ') + (l.length > 3 ? ' e mais ' + (l.length - 3) : ''), tag: 'dono', data: { at: Date.now(), tipo: 'dono', go: 'desenvolvedor' } };
}

export class Painel extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = (q, ...v) => ctx.storage.sql.exec(q, ...v).toArray();
    this.sql('CREATE TABLE IF NOT EXISTS celulares (id TEXT PRIMARY KEY, primeiro TEXT, ultimo TEXT, versao TEXT, sistema TEXT, instalado INTEGER) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS dias (dia TEXT, id TEXT, PRIMARY KEY (dia, id)) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS erros (msg TEXT, tela TEXT, versao TEXT, n INTEGER, ultimo TEXT, PRIMARY KEY (msg, tela)) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS cota (dia TEXT, nome TEXT, n INTEGER, PRIMARY KEY (dia, nome)) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS sal (dia TEXT PRIMARY KEY, sal TEXT) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS telas (dia TEXT, tela TEXT, n INTEGER, PRIMARY KEY (dia, tela)) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS relatos (id INTEGER PRIMARY KEY, em TEXT, tipo TEXT, texto TEXT, tela TEXT, versao TEXT, celular TEXT, erros TEXT)');
    this.sql('CREATE TABLE IF NOT EXISTS vigia (nome TEXT PRIMARY KEY, sub TEXT, marca TEXT, em INTEGER) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS fila (id INTEGER PRIMARY KEY, tipo TEXT, texto TEXT)');
    this.tentou = new Map();
  }

  gasta(nome, limite, quanto = 1) {
    const d = dia(), n = this.sql('SELECT n FROM cota WHERE dia=? AND nome=?', d, nome)[0]?.n || 0;
    if (n + quanto > limite) return false;
    if (!n) this.limpar();
    this.sql('INSERT INTO cota VALUES (?,?,?) ON CONFLICT DO UPDATE SET n=n+excluded.n', d, nome, quanto);
    return true;
  }

  // De cada lugar fica só um código, embaralhado com um número sorteado que muda todo dia e some junto. O endereço nunca é guardado.
  async codigo(lugar) {
    const d = dia(); let s = this.sql('SELECT sal FROM sal WHERE dia=?', d)[0]?.sal;
    if (!s) { s = crypto.randomUUID(); this.sql('INSERT INTO sal VALUES (?,?)', d, s); }
    return b64((await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s + lugar))).slice(0, 12));
  }

  async gastaLugar(nome, lugar, porLugar, limite, quanto = 1) {
    const k = nome + ':' + await this.codigo(lugar), d = dia();
    if ((this.sql('SELECT n FROM cota WHERE dia=? AND nome=?', d, k)[0]?.n || 0) + quanto > porLugar) return 'lugar';
    if (!this.gasta(nome, limite, quanto)) return 'dia';
    this.sql('INSERT INTO cota VALUES (?,?,?) ON CONFLICT DO UPDATE SET n=n+excluded.n', d, k, quanto);
    return '';
  }

  // Limite do dia inteiro que acabou: o dono fica sabendo, uma vez por dia.
  async acabou(texto) { if (this.gasta('acabou: ' + texto, 1)) await this.avisar('erro', [texto]); }

  // Senha errada demais vinda do mesmo lugar: espera uma hora. O lugar fica só na memória, nunca guardado.
  podeTentar(lugar) {
    const agora = Date.now(), l = (this.tentou.get(lugar) || []).filter(t => agora - t < 36e5);
    if (l.length >= 10 || !this.gasta('senha', 200)) return false;
    if (this.tentou.size > 1000) this.tentou.clear();
    this.tentou.set(lugar, [...l, agora]);
    return true;
  }

  async contar(u) {
    if (!this.gasta('uso', PEDIDOS_POR_DIA)) return false;
    const d = dia();
    if (!this.sql('SELECT 1 FROM celulares WHERE id=?', u.id).length && !this.gasta('novos', NOVOS_POR_DIA)) return false;
    this.sql('INSERT INTO celulares VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET ultimo=excluded.ultimo, versao=excluded.versao, sistema=excluded.sistema, instalado=excluded.instalado', u.id, d, d, u.versao, u.sistema, u.instalado);
    this.sql('INSERT OR IGNORE INTO dias VALUES (?,?)', d, u.id);
    for (const [tela, n] of u.telas) this.sql('INSERT INTO telas VALUES (?,?,?) ON CONFLICT DO UPDATE SET n=n+excluded.n', d, tela, n);
    const novos = [];
    for (const e of u.erros) {
      const m = semLinha(e.msg), comeco = m + ' @';
      if (!this.sql('SELECT 1 FROM erros WHERE tela=? AND (msg=? OR substr(msg,1,?)=?) LIMIT 1', e.tela, m, comeco.length, comeco).length) novos.push(m);
      this.sql('INSERT INTO erros VALUES (?,?,?,1,?) ON CONFLICT DO UPDATE SET n=n+1, versao=excluded.versao, ultimo=excluded.ultimo', e.msg, e.tela, e.versao, d);
    }
    if (u.erros.length) this.sql('DELETE FROM erros WHERE (msg, tela) NOT IN (SELECT msg, tela FROM erros ORDER BY ultimo DESC, n DESC LIMIT ?)', MAX_ERROS);
    await this.avisar('erro', novos);
    return true;
  }

  // Relato: o que a pessoa escreveu, a versão e o tipo de celular. Nada diz quem mandou.
  async relatar(r) {
    // O número vem da hora, para nunca repetir o de um relato apagado.
    const id = Math.max(Date.now(), 1 + (this.sql('SELECT MAX(id) n FROM relatos')[0].n || 0));
    this.sql('INSERT INTO relatos VALUES (?,?,?,?,?,?,?,?)', id, new Date(Date.now()).toISOString(), r.tipo, r.texto, r.tela, r.versao, r.celular, JSON.stringify(r.erros));
    this.sql('DELETE FROM relatos WHERE id NOT IN (SELECT id FROM relatos ORDER BY id DESC LIMIT ?)', MAX_RELATOS);
    await this.avisar('relato', [r.texto.slice(0, 200)]);
  }

  apagarRelato(id) { this.sql('DELETE FROM relatos WHERE id=?', id); }

  // Celulares do dono que querem ser avisados. A marca é da senha usada para ligar: trocou a senha, os antigos saem.
  async vigiar(nome, sub) {
    this.sql('INSERT OR REPLACE INTO vigia VALUES (?,?,?,?)', nome, JSON.stringify(sub), await marcaDaSenha(this.env), Date.now());
    this.sql('DELETE FROM vigia WHERE nome NOT IN (SELECT nome FROM vigia ORDER BY em DESC LIMIT ?)', MAX_VIGIAS);
  }

  largar(nome) { this.sql('DELETE FROM vigia WHERE nome=?', nome); }

  // Sem ninguém vigiando, não guarda nada. O aviso sai um minuto depois, para juntar o que chegar perto.
  async avisar(tipo, textos) {
    if (!textos.length || !this.sql('SELECT 1 FROM vigia LIMIT 1').length) return;
    for (const t of textos) if (this.sql('SELECT COUNT(*) n FROM fila')[0].n < MAX_FILA) this.sql('INSERT INTO fila (tipo, texto) VALUES (?,?)', tipo, t);
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(deDia(Date.now() + 6e4));
  }

  async alarm() {
    this.sql('DELETE FROM vigia WHERE marca<>?', await marcaDaSenha(this.env));
    const agora = Date.now(), fila = this.sql('SELECT id, tipo, texto FROM fila ORDER BY id'), vigias = this.sql('SELECT nome, sub FROM vigia');
    if (!fila.length || !vigias.length) { this.sql('DELETE FROM fila'); return; }
    if (deDia(agora) > agora) return this.ctx.storage.setAlarm(deDia(agora));
    if (!this.gasta('avisos do dono', AVISOS_DONO)) return this.ctx.storage.setAlarm(manha(agora));
    const aviso = avisoDoDono(fila), foi = await Promise.all(vigias.map(v => tocar(this.env, JSON.parse(v.sub), aviso, 12 * 3600)));
    foi.forEach((r, i) => { if (r === 'saiu') this.largar(vigias[i].nome); });
    if (foi.includes('depois') && !foi.includes('foi')) return this.ctx.storage.setAlarm(agora + 6e5);
    this.sql('DELETE FROM fila WHERE id<=?', fila.at(-1).id);
    // O que chegou enquanto enviava sai no próximo minuto.
    if (this.sql('SELECT 1 FROM fila LIMIT 1').length) await this.ctx.storage.setAlarm(agora + 6e4);
  }

  esquecer(id) { this.sql('DELETE FROM dias WHERE id=?', id); this.sql('DELETE FROM celulares WHERE id=?', id); }

  limpar() {
    for (const t of ['dias', 'telas']) this.sql('DELETE FROM ' + t + ' WHERE dia<?', dia(GUARDA));
    this.sql('DELETE FROM celulares WHERE ultimo<?', dia(GUARDA)); this.sql('DELETE FROM relatos WHERE em<?', dia(GUARDA_RELATO));
    this.sql('DELETE FROM erros WHERE ultimo<?', dia(GUARDA_ERRO)); for (const t of ['cota', 'sal']) this.sql('DELETE FROM ' + t + ' WHERE dia<?', dia(2));
  }

  // Tudo em números somados: nem o dono vê celular por celular.
  resumo() {
    const usou = d => this.sql('SELECT COUNT(*) n FROM celulares WHERE ultimo>=?', d)[0].n, mes = dia(29);
    const por = campo => this.sql('SELECT ' + campo + ' nome, COUNT(*) n FROM celulares WHERE ultimo>=? GROUP BY 1 ORDER BY 2 DESC LIMIT 12', mes);
    return {
      hoje: usou(dia()), semana: usou(dia(6)), mes: usou(mes), instalados: this.sql('SELECT COUNT(*) n FROM celulares WHERE ultimo>=? AND instalado=1', mes)[0].n,
      sistemas: por('sistema'), versoes: por('versao'), dias: this.sql('SELECT dia, COUNT(*) n FROM dias WHERE dia>=? GROUP BY dia ORDER BY dia', dia(13)),
      erros: this.sql('SELECT msg, tela, versao, n, ultimo FROM erros ORDER BY ultimo DESC, n DESC LIMIT 30'),
      telas: this.sql('SELECT tela nome, SUM(n) n FROM telas WHERE dia>=? GROUP BY tela ORDER BY 2 DESC', mes),
      relatos: this.sql('SELECT * FROM relatos ORDER BY id DESC LIMIT 50').map(r => ({ ...r, erros: JSON.parse(r.erros) })),
      cota: this.sql("SELECT nome, n FROM cota WHERE dia=? AND nome NOT LIKE '%:%'", dia()),
    };
  }
}
