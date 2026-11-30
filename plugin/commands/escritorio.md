---
description: Abre o escritório virtual 3D no navegador. Na primeira vez, use "/escritorio SUA-CHAVE". Use "/escritorio parar" para desligar.
argument-hint: "[chave da compra | parar]"
allowed-tools: Bash(node:*)
---

Rode exatamente este comando no terminal, sem mudar nada, com tempo limite de 10 minutos (na primeira vez ele baixa o escritório):

```
node "${CLAUDE_PLUGIN_ROOT}/bin/abrir.mjs" $ARGUMENTS
```

Depois responda em português, em uma ou duas frases curtas, com o que o comando disse (endereço do escritório, pedido de chave ou erro). Não repita a chave na resposta.

Se o terminal disser que `node` não existe, não tente outra coisa: explique que falta instalar o Node.js
(versão 22 ou mais nova, em https://nodejs.org, botão LTS), fechar e abrir o Claude de novo, e digitar /escritorio outra vez.
