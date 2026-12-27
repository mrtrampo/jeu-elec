#!/bin/bash
# Campagne complète : toutes les suites E2E de phase, une par une (elles
# partagent le port 5199 et un chromium gourmand — pas de parallélisme, les
# timings des veilleuses n'aiment pas la concurrence CPU).
# Présuppose le serveur de dev : npx vite --port 5199 --strictPort
# Logs : /tmp/opencode/e2e-<suite>.log ; exit 1 si au moins une suite échoue.
export PATH="$HOME/.local/node/bin:$PATH"
export CHROME_BIN="${CHROME_BIN:-$HOME/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell}"
export LD_LIBRARY_PATH="$HOME/.local/lib/extra:$LD_LIBRARY_PATH"
cd "$(dirname "$0")"
fails=0
for s in e2e-smoke e2e-opening e2e-opening-success e2e-didac e2e-didac-schema \
         e2e-result-didac e2e-reveal-modal e2e-replay-session e2e-vitrines e2e-discovery e2e-prize e2e-panel e2e-album \
         e2e-tally e2e-fire e2e-lampecc e2e-filet e2e-accompaniment e2e-normal; do
  if [ "$s" = e2e-smoke ]; then
    timeout 900 node ../e2e-smoke.mjs >"/tmp/opencode/e2e-$s.log" 2>&1
  else
    timeout 900 node "$s.mjs" >"/tmp/opencode/e2e-$s.log" 2>&1
  fi
  code=$?
  echo "$s exit=$code"
  [ "$code" != 0 ] && fails=$((fails + 1))
done
echo "campagne terminee : $fails suite(s) en echec"
exit $((fails > 0))
