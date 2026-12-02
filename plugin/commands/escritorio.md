---
description: Abre o escritório virtual 3D no navegador. Na primeira vez, use "/escritorio SUA-CHAVE". Use "/escritorio parar" para desligar.
argument-hint: "[chave da compra | parar]"
allowed-tools: Bash(powershell:*)
---

Rode exatamente este comando no terminal, sem mudar nada, com tempo limite de 10 minutos (na primeira vez ele prepara e baixa o escritório):

```
powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_PLUGIN_ROOT}/bin/escritorio.ps1" $ARGUMENTS
```

Depois responda em português, em uma ou duas frases curtas, com o que o comando disse (endereço do escritório, pedido de chave ou erro). Não repita a chave na resposta. Não peça para a pessoa instalar nada: o próprio comando cuida disso.
