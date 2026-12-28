#!/usr/bin/env bash
# Decide qué partes del pipeline hacen falta según los archivos que cambiaron.
#   uso: detectar-cambios.sh <commit-base>     compara ese commit con HEAD
#        detectar-cambios.sh todo              marca todo como cambiado
# Imprime líneas clave=valor, el formato que espera $GITHUB_OUTPUT.
set -euo pipefail

base=${1:?Falta el commit base, o la palabra "todo"}

# ¿Cambió algo en estas rutas? Con --quiet, git diff termina en 0 si no hay diferencias.
# Cualquier otro resultado, incluido un error, cuenta como cambio: ante la duda, se prueba.
cambio() {
  [ "$base" = todo ] || ! git diff --quiet "$base" HEAD -- "$@"
}

# Si cambia el propio pipeline, se ejecuta todo para comprobar que sigue funcionando.
if cambio .github/workflows/ci.yml .github/scripts; then
  base=todo
fi

backend=false frontend=false e2e=false imagenes=()

# ":!ruta" excluye. Las pruebas de backend se ejecutan aunque solo cambien las pruebas...
if cambio backend ':!*.md'; then backend=true; fi
# ...pero la imagen de la API no las contiene, así que por ellas no se reconstruye.
if cambio backend ':!*.md' ':!backend/tests' ':!backend/requirements-dev.txt'; then
  imagenes+=('"api"')
  e2e=true
fi
if cambio frontend ':!*.md'; then
  frontend=true
  e2e=true
  imagenes+=('"web"')
fi
if cambio e2e docker-compose.yml ':!*.md'; then e2e=true; fi

echo "backend=$backend"
echo "frontend=$frontend"
echo "e2e=$e2e"
# Lista en JSON, por ejemplo ["api","web"]: el workflow crea un job por elemento.
echo "imagenes=[$(IFS=,; echo "${imagenes[*]-}")]"
