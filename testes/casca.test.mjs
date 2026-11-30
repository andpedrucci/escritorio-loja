// Fluxo da casca contra um servidor falso: ativar, abrir, atualizar, offline, revogar. Não usa internet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'casca-'));
const base = path.join(raiz, 'Escritorio');
const CHAVE = 'ESC-ABCDE-FGHJK-MNPQR-23456';
const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
let servidor, porta, pacote, resposta = { status: 200 }, versao = '1.0.0', estragar = false;

function montarPacote(v) {
  const d = path.join(raiz, `pacote-${v}`);
  fs.mkdirSync(path.join(d, 'bin'), { recursive: true });
  fs.mkdirSync(path.join(d, '.claude-plugin'));
  fs.writeFileSync(path.join(d, '.claude-plugin', 'plugin.json'), JSON.stringify({ version: v }));
  fs.writeFileSync(path.join(d, 'bin', 'abrir.mjs'), `console.log('ABRIU ${v} ' + process.argv.slice(2).join(' '))`);
  const zip = path.join(raiz, `${v}.zip`);
  assert.equal(spawnSync(tar, ['-a', '-cf', zip, '-C', d, '.']).status, 0);
  return fs.readFileSync(zip);
}
before(async () => {
  pacote = montarPacote(versao);
  servidor = http.createServer(async (req, res) => {
    if (req.url === '/zip') return res.end(estragar ? Buffer.from('lixo') : pacote);
    for await (const _ of req);
    res.writeHead(resposta.status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(resposta.status === 200
      ? { sucesso: true, versao, sha256: crypto.createHash('sha256').update(pacote).digest('hex'), url: `http://127.0.0.1:${porta}/zip` }
      : { sucesso: false, motivo: resposta.motivo, erro: resposta.erro }));
  }).listen(0, '127.0.0.1');
  await new Promise((r) => servidor.once('listening', r));
  porta = servidor.address().port;
});
after(() => { servidor.close(); fs.rmSync(raiz, { recursive: true, force: true }); });

const rodar = (args = [], api = `http://127.0.0.1:${porta}`) => new Promise((ok) => {
  const p = spawn(process.execPath, ['plugin/bin/abrir.mjs', ...args], { env: { ...process.env, ESCRITORIO_BASE: base, ESCRITORIO_API: api, PORT: '1' } });
  let saida = '';
  p.stdout.on('data', (d) => (saida += d)); p.stderr.on('data', (d) => (saida += d));
  p.on('close', (codigo) => ok({ codigo, saida }));
});
const arqLic = path.join(base, 'data', 'licenca.json');
const voltarDias = (n) => { const l = JSON.parse(fs.readFileSync(arqLic, 'utf8')); fs.writeFileSync(arqLic, JSON.stringify({ ...l, conferidaEm: Date.now() - n * 864e5 })); };
const semRede = 'http://127.0.0.1:9';

test('sem chave pede a chave; chave torta é recusada', async () => {
  assert.match((await rodar()).saida, /Falta ativar/);
  assert.match((await rodar(['abc'])).saida, /formato certo/);
});
test('chave recusada pelo servidor não instala nada', async () => {
  resposta = { status: 403, motivo: 'limite', erro: 'Essa chave já está em uso' };
  assert.match((await rodar([CHAVE])).saida, /já está em uso/);
  assert.ok(!fs.existsSync(path.join(base, 'app')) && !fs.existsSync(arqLic));
  resposta = { status: 200 };
});
test('download com defeito não instala', async () => {
  estragar = true;
  assert.match((await rodar([CHAVE])).saida, /chegou com defeito/);
  assert.ok(!fs.existsSync(path.join(base, 'app')));
  estragar = false;
});
test('ativa, baixa e abre (chave minúscula também)', async () => {
  const r = await rodar([CHAVE.toLowerCase()]);
  assert.equal(r.codigo, 0, r.saida);
  assert.match(r.saida, /ABRIU 1\.0\.0/);
  assert.equal(JSON.parse(fs.readFileSync(arqLic, 'utf8')).chave, CHAVE);
});
test('no mesmo dia abre sem internet; até 7 dias também; depois não', async () => {
  assert.match((await rodar([], semRede)).saida, /ABRIU/);
  voltarDias(6);
  assert.match((await rodar([], semRede)).saida, /ABRIU/);
  voltarDias(8);
  const r = await rodar([], semRede);
  assert.equal(r.codigo, 1);
  assert.match(r.saida, /mais de 7 dias/);
  voltarDias(-3); // relógio adiantado na última conferência
  assert.match((await rodar([], semRede)).saida, /mais de 7 dias/);
});
test('atualiza sem tocar em negocio, data e .venv; defeito mantém a versão antiga', async () => {
  const meus = ['negocio/briefing.md', 'data/config.json', 'ferramentas/editor-video/.venv/x.txt'].map((f) => path.join(base, f));
  for (const f of meus) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'meu'); }
  versao = '1.1.0'; pacote = montarPacote(versao);
  voltarDias(2); estragar = true;
  assert.match((await rodar()).saida, /Não consegui atualizar[\s\S]*ABRIU 1\.0\.0/);
  voltarDias(2); estragar = false;
  assert.match((await rodar()).saida, /ABRIU 1\.1\.0/);
  for (const f of meus) assert.equal(fs.readFileSync(f, 'utf8'), 'meu');
  assert.deepEqual(fs.readdirSync(base).filter((f) => f.startsWith('app')), ['app']);
});
test('troca interrompida volta a versão anterior', async () => {
  fs.renameSync(path.join(base, 'app'), path.join(base, 'app.antigo'));
  assert.match((await rodar()).saida, /ABRIU 1\.1\.0/);
});
test('parar funciona', async () => assert.match((await rodar(['parar'])).saida, /ABRIU 1\.1\.0 parar/));
test('servidor com erro 500 dentro dos 7 dias não trava', async () => {
  voltarDias(2); resposta = { status: 500, motivo: 'interno', erro: 'x' };
  assert.match((await rodar()).saida, /ABRIU/);
});
test('revogada não abre, nem offline depois', async () => {
  resposta = { status: 403, motivo: 'revogada', erro: 'Essa licença foi cancelada.' };
  voltarDias(2);
  const r = await rodar();
  assert.match(r.saida, /cancelada/); assert.doesNotMatch(r.saida, /ABRIU/);
  assert.doesNotMatch((await rodar([], semRede)).saida, /ABRIU/);
});
