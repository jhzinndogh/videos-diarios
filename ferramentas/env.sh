# variáveis comuns (source)
export SISTEMA="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export MOTOR="$SISTEMA/motor"
export PY="${PY:-$SISTEMA/.venv/bin/python}"
export HF_HUB_DISABLE_XET=1
export NODE_USE_ENV_PROXY=1
export NODE_EXTRA_CA_CERTS="${NODE_EXTRA_CA_CERTS:-/root/.ccr/ca-bundle.crt}"
