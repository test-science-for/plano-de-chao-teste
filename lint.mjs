// Os arquivos do app dividem o mesmo escopo, então o Biome confere a soma deles: assim ele acha nome repetido
// entre arquivos e função que ninguém usa. Uso: npm run lint
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const root = import.meta.dirname, html = await readFile(join(root, 'index.html'), 'utf8');
const partes = [...html.matchAll(/<script src="([\w/-]+\.js)\?/g)].map(m => m[1]).filter(f => f !== 'seed-data.js');
const pasta = await mkdtemp(join(root, '.lint-')), soma = join(pasta, 'app-inteiro.js');
let status = 1;
try {
  await writeFile(soma, (await Promise.all(partes.map(async f => '// ===== ' + f + '\n' + await readFile(join(root, f), 'utf8')))).join('\n'));
  status = spawnSync('npx', ['biome', 'lint', soma, 'app.js', 'ocr.js', 'sw.js', 'sobre.js', 'juiz.mjs', 'lint.mjs', 'test-iphone.mjs', 'test-servidor.mjs', 'test-atualiza.mjs', 'test-acaso.mjs', 'test-velocidade.mjs'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' }).status ?? 1;
} finally { await rm(pasta, { recursive: true, force: true }); }
process.exit(status);
