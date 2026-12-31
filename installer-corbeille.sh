#!/bin/bash
# Installe le relais qui permet à l'extension Péremption d'utiliser la corbeille du Mac.
# Usage : installer-corbeille.sh [identifiant de l'extension]
#         installer-corbeille.sh --desinstaller
set -euo pipefail

main() {
  local dev_id="npjnnoocmfdjeoffcnipbofkddolgggo"
  local id="${1:-$dev_id}"
  local app="${PEREMPTION_APP_DIR:-$HOME/Library/Application Support/Peremption}"
  local hosts="${PEREMPTION_CHROME_DIR:-$HOME/Library/Application Support/Google/Chrome}/NativeMessagingHosts"
  local manifest="$hosts/ovh.corentinsg.corbeille.json"

  if [ "$id" = "--desinstaller" ]; then
    rm -f "$manifest" "$app/corbeille.pl"
    rm -rf "$app/Peremption.app"
    rmdir "$app" 2>/dev/null || true
    echo "Relais corbeille désinstallé."
    return
  fi
  [[ "$id" =~ ^[a-p]{32}$ ]] || { echo "Identifiant d'extension invalide : $id" >&2; return 1; }
  [ -x /usr/bin/trash ] || { echo "Commande /usr/bin/trash absente : macOS 15 ou plus récent est requis." >&2; return 1; }

  mkdir -p "$app" "$hosts"
  # Le relais est une app compilée depuis relais/main.swift ; son empreinte est vérifiée.
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL "${PEREMPTION_RELAIS_URL:-https://raw.githubusercontent.com/Cocosg09/peremption/v1.3.1/relais/Peremption.app.zip}" -o "$tmp/relais.zip"
  echo "5c302ae20e183af2e5a57318b090d46824ce29c6cbc532fdb7651532a6ecdda2  $tmp/relais.zip" | shasum -a 256 -c - >/dev/null || { echo "Relais téléchargé invalide." >&2; return 1; }
  ditto -x -k "$tmp/relais.zip" "$tmp"
  rm -rf "$app/Peremption.app"
  mv "$tmp/Peremption.app" "$app/"

  local origins="\"chrome-extension://$dev_id/\""
  [ "$id" = "$dev_id" ] || origins="$origins, \"chrome-extension://$id/\""
  cat > "$manifest" <<JSON
{
  "name": "ovh.corentinsg.corbeille",
  "description": "Met les téléchargements expirés à la corbeille",
  "path": "$app/Peremption.app/Contents/MacOS/corbeille",
  "type": "stdio",
  "allowed_origins": [$origins]
}
JSON
  rm -f "$app/corbeille.pl" # relais des versions 1.2 et 1.3.0
  echo "Relais corbeille installé. Revenez dans Chrome et cliquez sur Vérifier."
}

# Dans une fonction : rien ne s'exécute si le téléchargement du script est interrompu.
main "$@"
