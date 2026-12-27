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
