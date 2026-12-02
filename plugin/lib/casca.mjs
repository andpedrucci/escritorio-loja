// Licença e instalação do escritório. O produto fica em ~/Escritorio/app; negocio/, data/ e ferramentas/ nunca são trocadas aqui.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const API = process.env.ESCRITORIO_API || 'https://www.datamiind.com.br';
const BASE = process.env.ESCRITORIO_BASE || path.join(os.homedir(), 'Escritorio');
const PORTA = Number(process.env.PORT || 8795);
const APP = path.join(BASE, 'app');
const NOVO = path.join(BASE, 'app.novo');
const ANTIGO = path.join(BASE, 'app.antigo');
const ZIP = path.join(BASE, 'app.zip');
const LICENCA = path.join(BASE, 'data', 'licenca.json');
export const DIA = 24 * 60 * 60 * 1000;
export const CARENCIA = 7 * DIA;
const FORMATO = /^ESC(-[A-HJKMNP-Z2-9]{5}){4}$/;

const diga = (t) => console.log(t);
const lerLicenca = () => { try { return JSON.parse(fs.readFileSync(LICENCA, 'utf8')); } catch { return null; } };
function gravarLicenca(v) {
  fs.mkdirSync(path.dirname(LICENCA), { recursive: true });
  fs.writeFileSync(LICENCA + '.tmp', JSON.stringify(v, null, 1));
  fs.renameSync(LICENCA + '.tmp', LICENCA);
}
export function versaoInstalada() {
  try { return JSON.parse(fs.readFileSync(path.join(APP, '.claude-plugin', 'plugin.json'), 'utf8')).version; } catch { return null; }
}
const instalado = () => fs.existsSync(path.join(APP, 'bin', 'abrir.mjs'));

// Identificador deste computador: só o hash sai daqui.
function maquina() {
  let id = '';
  if (process.platform === 'win32') {
    const r = spawnSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8', windowsHide: true });
    id = /MachineGuid\s+REG_SZ\s+(\S+)/.exec(r.stdout || '')?.[1] || '';
  } else if (process.platform === 'darwin') {
    // O nome do Mac muda conforme a rede; o UUID do hardware não.
    const r = spawnSync('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], { encoding: 'utf8' });
    id = /"IOPlatformUUID"\s*=\s*"([^"]+)"/.exec(r.stdout || '')?.[1] || '';
  } else {
    try { id = fs.readFileSync('/etc/machine-id', 'utf8').trim(); } catch {}
  }
  return crypto.createHash('sha256').update(id || `${os.hostname()}|${os.userInfo().username}`).digest('hex');
}

// { ok, ... } quando o servidor respondeu; { rede: true } quando não deu para falar com ele.
async function pedir(rota, chave) {
  try {
    const res = await fetch(`${API}/api/licenca/${rota}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chave, maquina: maquina() }), signal: AbortSignal.timeout(20000),
    });
    const r = await res.json();
    if (r.sucesso) return { ok: true, ...r };
    if (res.status >= 500) return { rede: true, erro: r.erro };
    return { ok: false, motivo: r.motivo, erro: r.erro || 'Não consegui conferir a licença.' };
  } catch { return { rede: true, erro: 'Sem internet ou o servidor não respondeu.' }; }
}

// A licença vale offline por até 7 dias depois da última conferência. Relógio voltado para trás não conta.
export function situacao(lic, agora = Date.now()) {
  const passou = agora - (Number(lic?.conferidaEm) || 0);
  if (passou >= 0 && passou < DIA) return 'em_dia';
  return passou >= 0 && passou < CARENCIA ? 'conferir_tolerante' : 'conferir_obrigatorio';
}

const noAr = () => fetch(`http://127.0.0.1:${PORTA}/`, { signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
const apagar = (p) => fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });

async function instalar(r) {
  fs.mkdirSync(BASE, { recursive: true });
  for (const p of [NOVO, ZIP]) apagar(p);
  try {
    const res = await fetch(r.url, { signal: AbortSignal.timeout(8 * 60 * 1000) });
    if (!res.ok) throw new Error('o download falhou');
    const dados = Buffer.from(await res.arrayBuffer());
    if (crypto.createHash('sha256').update(dados).digest('hex') !== r.sha256) throw new Error('o arquivo chegou com defeito');
    fs.writeFileSync(ZIP, dados);
    fs.mkdirSync(NOVO);
    const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
    if (spawnSync(tar, ['-xf', ZIP, '-C', NOVO], { windowsHide: true }).status !== 0) throw new Error('não consegui abrir o arquivo baixado');
    if (!fs.existsSync(path.join(NOVO, 'bin', 'abrir.mjs'))) throw new Error('o arquivo baixado está incompleto');
    apagar(ANTIGO);
    const tinha = fs.existsSync(APP);
    if (tinha) fs.renameSync(APP, ANTIGO);
    try { fs.renameSync(NOVO, APP); } catch (e) { if (tinha) fs.renameSync(ANTIGO, APP); throw e; }
    try { apagar(ANTIGO); } catch {}
    return null;
  } catch (e) {
    return e.name === 'TimeoutError' ? 'o download demorou demais' : e.message;
  } finally {
    for (const p of [NOVO, ZIP]) try { apagar(p); } catch {}
  }
}

// Queda no meio da troca: a versão anterior volta para o lugar.
function recuperar() {
  if (!fs.existsSync(APP) && fs.existsSync(ANTIGO)) fs.renameSync(ANTIGO, APP);
}

function rodarApp(args) {
  return spawnSync(process.execPath, [path.join(APP, 'bin', 'abrir.mjs'), ...args], {
    stdio: 'inherit', windowsHide: true, env: { ...process.env, ESCRITORIO_BASE: BASE, PORT: String(PORTA) },
  }).status ?? 1;
}

async function ativar(chave) {
  const r = await pedir('ativar', chave);
  if (!r.ok) { diga(r.erro); return 1; }
  if (versaoInstalada() !== r.versao || !instalado()) {
    if (await noAr()) { diga('O escritório está aberto. Digite /escritorio parar e depois ative de novo.'); return 1; }
    diga('Chave aceita. Baixando o escritório, isso pode levar alguns minutos.');
    const erro = await instalar(r);
    if (erro) { diga(`Não consegui instalar: ${erro}. Digite o mesmo comando de novo.`); return 1; }
  }
  gravarLicenca({ chave, conferidaEm: Date.now() });
  diga('Escritório ativado neste computador.');
  return rodarApp([]);
}

async function atualizar(chave) {
  if (await noAr()) return diga('Há uma versão nova. Para atualizar, digite /escritorio parar e depois /escritorio.');
  const r = await pedir('ativar', chave);
  if (!r.ok) return;
  diga(`Atualizando para a versão ${r.versao}. Seus arquivos não são alterados.`);
  const erro = await instalar(r);
  if (erro) diga(`Não consegui atualizar agora (${erro}). Vou abrir a versão que você já tem.`);
}

export async function principal(args) {
  const arg = (args[0] || '').trim();
  recuperar();
  if (arg.toLowerCase() === 'parar') {
    if (!instalado()) { diga('O escritório ainda não está instalado.'); return 0; }
    return rodarApp(['parar']);
  }
  if (arg) {
    const chave = arg.toUpperCase();
    if (!FORMATO.test(chave)) { diga('Essa chave não está no formato certo. Copie de novo do e-mail da compra: ela começa com ESC-.'); return 1; }
    return ativar(chave);
  }
  const lic = lerLicenca();
  if (!lic?.chave) { diga('Falta ativar. Digite /escritorio e a chave que chegou no e-mail da compra, assim: /escritorio ESC-XXXXX-XXXXX-XXXXX-XXXXX'); return 1; }
  if (!instalado()) return ativar(lic.chave);

  const estado = situacao(lic);
  if (estado !== 'em_dia') {
    const r = await pedir('validar', lic.chave);
    if (r.ok) {
      gravarLicenca({ ...lic, conferidaEm: Date.now() });
      if (r.versao && r.versao !== versaoInstalada()) await atualizar(lic.chave);
    } else if (r.rede || r.motivo === 'tentativas') {
      if (estado === 'conferir_obrigatorio') { diga('Faz mais de 7 dias que a licença não é conferida. Conecte à internet e digite /escritorio de novo.'); return 1; }
    } else {
      gravarLicenca({ ...lic, conferidaEm: 0 });
      diga(r.erro);
      if (await noAr()) rodarApp(['parar']);
      return 1;
    }
  }
  return rodarApp([]);
}
