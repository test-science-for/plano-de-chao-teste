// Quantos celulares usam o app e quais erros aparecem. Só de quem aceitou no app.
// Cada celular é um número sorteado por ele mesmo: não há nome, modelo, endereço de internet nem nada do plantão.
import { DurableObject } from 'cloudflare:workers';

const DIA = 864e5, GUARDA = 90, GUARDA_ERRO = 30, MAX_ERROS = 200, NOVOS_POR_DIA = 300, PEDIDOS_POR_DIA = 5000;
// Dia no horário de Brasília.
const dia = (atras = 0) => new Date(Date.now() - 3 * 36e5 - atras * DIA).toISOString().slice(0, 10);
const curto = (v, re, n) => typeof v === 'string' && v.length <= n && re.test(v) ? v : null;

export function lerUso(d) {
  const id = curto(d?.id, /^[\w-]{16,40}$/, 40), versao = curto(d?.versao, /^v\d+\.\d+$/, 12), sistema = ['Android', 'iPhone', 'Outro'].includes(d?.sistema) ? d.sistema : null;
  if (!id || !versao || !sistema || !Array.isArray(d.erros) || d.erros.length > 5) return null;
  const erros = d.erros.map(e => ({ msg: typeof e?.msg === 'string' ? e.msg.replace(/[\u0000-\u001f]/g, ' ').slice(0, 160) : '', tela: curto(e?.tela, /^[a-z]{0,20}$/, 20) || '', versao: curto(e?.versao, /^v\d+\.\d+$/, 12) || versao })).filter(e => e.msg);
  return { id, versao, sistema, instalado: d.instalado === true ? 1 : 0, erros };
}

export class Painel extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = (q, ...v) => ctx.storage.sql.exec(q, ...v).toArray();
    this.sql('CREATE TABLE IF NOT EXISTS celulares (id TEXT PRIMARY KEY, primeiro TEXT, ultimo TEXT, versao TEXT, sistema TEXT, instalado INTEGER) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS dias (dia TEXT, id TEXT, PRIMARY KEY (dia, id)) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS erros (msg TEXT, tela TEXT, versao TEXT, n INTEGER, ultimo TEXT, PRIMARY KEY (msg, tela)) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS cota (dia TEXT, nome TEXT, n INTEGER, PRIMARY KEY (dia, nome)) WITHOUT ROWID');
    this.tentou = new Map();
  }

  gasta(nome, limite) {
    const d = dia(), n = this.sql('SELECT n FROM cota WHERE dia=? AND nome=?', d, nome)[0]?.n || 0;
    if (n >= limite) return false;
    if (!n) this.limpar();
    this.sql('INSERT INTO cota VALUES (?,?,1) ON CONFLICT DO UPDATE SET n=n+1', d, nome);
    return true;
  }

  // Senha errada demais vinda do mesmo lugar: espera uma hora. O lugar fica só na memória, nunca guardado.
  podeTentar(lugar) {
    const agora = Date.now(), l = (this.tentou.get(lugar) || []).filter(t => agora - t < 36e5);
    if (l.length >= 10 || !this.gasta('senha', 200)) return false;
    if (this.tentou.size > 1000) this.tentou.clear();
    this.tentou.set(lugar, [...l, agora]);
    return true;
  }

  contar(u) {
    if (!this.gasta('uso', PEDIDOS_POR_DIA)) return false;
    const d = dia();
    if (!this.sql('SELECT 1 FROM celulares WHERE id=?', u.id).length && !this.gasta('novos', NOVOS_POR_DIA)) return false;
    this.sql('INSERT INTO celulares VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET ultimo=excluded.ultimo, versao=excluded.versao, sistema=excluded.sistema, instalado=excluded.instalado', u.id, d, d, u.versao, u.sistema, u.instalado);
    this.sql('INSERT OR IGNORE INTO dias VALUES (?,?)', d, u.id);
    for (const e of u.erros) this.sql('INSERT INTO erros VALUES (?,?,?,1,?) ON CONFLICT DO UPDATE SET n=n+1, versao=excluded.versao, ultimo=excluded.ultimo', e.msg, e.tela, e.versao, d);
    if (u.erros.length) this.sql('DELETE FROM erros WHERE (msg, tela) NOT IN (SELECT msg, tela FROM erros ORDER BY ultimo DESC, n DESC LIMIT ?)', MAX_ERROS);
    return true;
  }

  esquecer(id) { this.sql('DELETE FROM dias WHERE id=?', id); this.sql('DELETE FROM celulares WHERE id=?', id); }

  limpar() {
    this.sql('DELETE FROM dias WHERE dia<?', dia(GUARDA)); this.sql('DELETE FROM celulares WHERE ultimo<?', dia(GUARDA));
    this.sql('DELETE FROM erros WHERE ultimo<?', dia(GUARDA_ERRO)); this.sql('DELETE FROM cota WHERE dia<?', dia(2));
  }

  // Tudo em números somados: nem o dono vê celular por celular.
  resumo() {
    const usou = d => this.sql('SELECT COUNT(*) n FROM celulares WHERE ultimo>=?', d)[0].n, mes = dia(29);
    const por = campo => this.sql('SELECT ' + campo + ' nome, COUNT(*) n FROM celulares WHERE ultimo>=? GROUP BY 1 ORDER BY 2 DESC LIMIT 12', mes);
    return {
      hoje: usou(dia()), semana: usou(dia(6)), mes: usou(mes), instalados: this.sql('SELECT COUNT(*) n FROM celulares WHERE ultimo>=? AND instalado=1', mes)[0].n,
      sistemas: por('sistema'), versoes: por('versao'), dias: this.sql('SELECT dia, COUNT(*) n FROM dias WHERE dia>=? GROUP BY dia ORDER BY dia', dia(13)),
      erros: this.sql('SELECT msg, tela, versao, n, ultimo FROM erros ORDER BY ultimo DESC, n DESC LIMIT 30'),
      cota: this.sql('SELECT nome, n FROM cota WHERE dia=?', dia()),
    };
  }
}
