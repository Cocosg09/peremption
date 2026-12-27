#!/bin/bash
# Installe le relais qui permet à l'extension d'utiliser la corbeille du Mac.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
chrome="${1:-$HOME/Library/Application Support/Google/Chrome}"
app="${2:-$HOME/Library/Application Support/Peremption}"
[ -x /usr/bin/trash ] || { echo "Commande /usr/bin/trash absente : macOS 15 ou plus récent est requis."; exit 1; }
mkdir -p "$app" "$chrome/NativeMessagingHosts"
# cat plutôt que cp : la copie ne garde pas la quarantaine des fichiers téléchargés.
cat "$here/corbeille.pl" > "$app/corbeille.pl"
chmod 755 "$app/corbeille.pl"
cat > "$chrome/NativeMessagingHosts/ovh.corentinsg.corbeille.json" <<JSON
{
  "name": "ovh.corentinsg.corbeille",
  "description": "Met les téléchargements expirés à la corbeille",
  "path": "$app/corbeille.pl",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://npjnnoocmfdjeoffcnipbofkddolgggo/"]
}
JSON
echo "Corbeille installée. Vous pouvez fermer cette fenêtre."
