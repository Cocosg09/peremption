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
    rmdir "$app" 2>/dev/null || true
    echo "Relais corbeille désinstallé."
    return
  fi
  [[ "$id" =~ ^[a-p]{32}$ ]] || { echo "Identifiant d'extension invalide : $id" >&2; return 1; }
  [ -x /usr/bin/trash ] || { echo "Commande /usr/bin/trash absente : macOS 15 ou plus récent est requis." >&2; return 1; }

  mkdir -p "$app" "$hosts"
  cat > "$app/corbeille.pl" <<'PERL'
#!/usr/bin/perl
# Relais appelé par l'extension : reçoit {"path": "..."} et met ce fichier à la corbeille.
use strict;
use warnings;
use Errno qw(ENOENT);
use JSON::PP;
binmode STDIN;
binmode STDOUT;

sub reply {
  my $json = encode_json($_[0]);
  print pack('V', length $json), $json;
  exit 0;
}

read(STDIN, my $head, 4) == 4 or exit 1;
my $size = unpack('V', $head);
$size <= 65536 or exit 1;
read(STDIN, my $body, $size) == $size or exit 1;
my $path = eval { decode_json($body)->{path} } // '';
utf8::encode($path);
# Déjà supprimé ou déplacé par l'utilisateur : ce n'est pas une erreur.
reply({ ok => JSON::PP::true, missing => JSON::PP::true })
  if $path =~ m{^/} && !lstat($path) && $! == ENOENT;
reply({ ok => JSON::PP::false, error => 'Fichier introuvable ou accès refusé' })
  unless $path =~ m{^/} && -f $path;

# La sortie standard est réservée à la réponse destinée à Chrome.
open(my $out, '-|', '/bin/sh', '-c', 'exec /usr/bin/trash "$1" 2>&1', 'sh', $path)
  or reply({ ok => JSON::PP::false, error => 'Commande trash indisponible' });
my $message = do { local $/; <$out> } // '';
close $out;
reply({ ok => JSON::PP::true }) if $? == 0 && !-e $path;
utf8::decode($message);
reply({ ok => JSON::PP::false, error => $message || 'Mise à la corbeille refusée' });
PERL
  chmod 755 "$app/corbeille.pl"

  local origins="\"chrome-extension://$dev_id/\""
  [ "$id" = "$dev_id" ] || origins="$origins, \"chrome-extension://$id/\""
  cat > "$manifest" <<JSON
{
  "name": "ovh.corentinsg.corbeille",
  "description": "Met les téléchargements expirés à la corbeille",
  "path": "$app/corbeille.pl",
  "type": "stdio",
  "allowed_origins": [$origins]
}
JSON
  echo "Relais corbeille installé. Revenez dans Chrome et cliquez sur Vérifier."
}

# Dans une fonction : rien ne s'exécute si le téléchargement du script est interrompu.
main "$@"
