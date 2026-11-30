// Confere a licença, baixa ou atualiza o escritório e abre.
//   node bin/abrir.mjs            abre
//   node bin/abrir.mjs CHAVE      ativa neste computador e abre
//   node bin/abrir.mjs parar      desliga
if (Number(process.versions.node.split('.')[0]) < 22) {
  console.log(`O seu Node.js é antigo (${process.versions.node}). Instale a versão 22 ou mais nova em https://nodejs.org (botão LTS), feche e abra o Claude e digite /escritorio de novo.`);
  process.exit(1);
}
const { principal } = await import('../lib/casca.mjs');
process.exitCode = await principal(process.argv.slice(2));
