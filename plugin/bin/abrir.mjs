// Confere a licença, baixa ou atualiza o escritório e abre.
//   node bin/abrir.mjs            abre
//   node bin/abrir.mjs CHAVE      ativa neste computador e abre
//   node bin/abrir.mjs parar      desliga
if (Number(process.versions.node.split('.')[0]) < 22) {
  console.log('Abra pelo comando /escritorio no Claude Code: ele prepara o que falta neste computador.');
  process.exit(1);
}
const { principal } = await import('../lib/casca.mjs');
process.exitCode = await principal(process.argv.slice(2));
