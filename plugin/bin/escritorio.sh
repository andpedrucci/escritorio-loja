#!/bin/sh
# Entrada do /escritorio no Mac (e Linux). Garante um Node 22+ antes de abrir: usa o do computador se servir;
# senão baixa um só para o escritório (em ~/Escritorio/node, sem senha de administrador), confere o sha256
# publicado pelo nodejs.org e usa esse. O comprador não precisa instalar nada.
set -u
MINIMO=22
BASE="${ESCRITORIO_BASE:-$HOME/Escritorio}"
PASTA="$BASE/node"
AQUI="$(cd "$(dirname "$0")" && pwd)"
ORIGEM="https://nodejs.org/dist/latest-v22.x"

maior() { "$1" -v 2>/dev/null | sed -n 's/^v\([0-9]*\)\..*/\1/p'; }
serve() { v="$(maior "$1")"; [ -n "$v" ] && [ "$v" -ge "$MINIMO" ]; }
falha() {
  echo "Não consegui preparar o escritório neste computador ($1). Confira a internet e digite /escritorio de novo."
  exit 1
}

# ESCRITORIO_PLATAFORMA só existe para os testes da casca.
plataforma() {
  if [ -n "${ESCRITORIO_PLATAFORMA:-}" ]; then echo "$ESCRITORIO_PLATAFORMA"; return; fi
  case "$(uname -s)" in Darwin) so=darwin ;; Linux) so=linux ;; *) return 1 ;; esac
  case "$(uname -m)" in arm64|aarch64) arq=arm64 ;; x86_64|amd64) arq=x64 ;; *) return 1 ;; esac
  # Mac com chip Apple rodando o terminal pelo Rosetta diz x86_64: o Node nativo é o certo.
  if [ "$so" = darwin ] && [ "$arq" = x64 ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then arq=arm64; fi
  echo "$so-$arq"
}

soma() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1
  else sha256sum "$1" | cut -d' ' -f1; fi
}

instalar_node() {
  echo "Preparando o escritório neste computador. Só na primeira vez, leva um minuto."
  alvo="$(plataforma)" || falha "este sistema não é suportado"
  somas="$(curl -fsSL "$ORIGEM/SHASUMS256.txt")" || falha "não consegui falar com o nodejs.org"
  linha="$(printf '%s\n' "$somas" | grep -E "node-v[0-9.]+-$alvo\.tar\.gz\$" | head -n 1)"
  [ -n "$linha" ] || falha "não achei o pacote do Node para este computador"
  hash="$(echo "$linha" | awk '{print $1}')"
  nome="$(echo "$linha" | awk '{print $2}')"
  tmp="$(mktemp -d "${TMPDIR:-/tmp}/escritorio-XXXXXX")" || falha "não consegui criar uma pasta temporária"
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL "$ORIGEM/$nome" -o "$tmp/$nome" || falha "o download do Node falhou"
  [ "$(soma "$tmp/$nome")" = "$hash" ] || falha "o download chegou com defeito"
  tar -xzf "$tmp/$nome" -C "$tmp" || falha "não consegui abrir o pacote"
  dentro="$tmp/${nome%.tar.gz}"
  [ -f "$dentro/bin/node" ] || falha "o pacote veio vazio"
  mkdir -p "$BASE" || falha "não consegui criar a pasta $BASE"
  rm -rf "$PASTA"
  mv "$dentro" "$PASTA" || falha "não consegui guardar o Node"
  rm -rf "$tmp"
  trap - EXIT
}

NODE="$(command -v node 2>/dev/null || true)"
if [ -z "$NODE" ] || ! serve "$NODE"; then
  if ! serve "$PASTA/bin/node"; then instalar_node; fi
  NODE="$PASTA/bin/node"
  PATH="$PASTA/bin:$PATH"   # o que o escritório abrir por baixo também encontra este Node
  export PATH
fi

exec "$NODE" "$AQUI/abrir.mjs" "$@"
