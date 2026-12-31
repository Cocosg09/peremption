// Relais appelé par l'extension : reçoit {"path": "..."} et met ce fichier à la corbeille.
// {"check": true} vérifie seulement l'accès au dossier Téléchargements.
//
// C'est une app et non un script : pour un interpréteur fourni par Apple (perl, sh…),
// macOS refuse l'accès à Téléchargements sans jamais demander l'autorisation.
import Foundation

func reply(_ answer: [String: Any]) -> Never {
  let json = try! JSONSerialization.data(withJSONObject: answer)
  var size = UInt32(json.count).littleEndian
  FileHandle.standardOutput.write(Data(bytes: &size, count: 4) + json)
  exit(0)
}

func fail(_ error: Error) -> Never {
  let e = error as NSError
  let denied = e.domain == NSCocoaErrorDomain
    && [NSFileReadNoPermissionError, NSFileWriteNoPermissionError].contains(e.code)
  reply(["ok": false, "error": denied
    ? "macOS refuse l'accès au dossier. Autorisez Péremption dans Réglages Système > Confidentialité et sécurité > Fichiers et dossiers."
    : e.localizedDescription])
}

let input = FileHandle.standardInput
guard let head = try? input.read(upToCount: 4), head.count == 4 else { exit(1) }
let size = head.enumerated().reduce(0) { $0 | Int($1.element) << (8 * $1.offset) }
guard size <= 65536, let body = try? input.read(upToCount: size), body.count == size,
      let message = try? JSONSerialization.jsonObject(with: body) as? [String: Any] else { exit(1) }

let files = FileManager.default
if message["check"] as? Bool == true {
  do {
    let downloads = try files.url(for: .downloadsDirectory, in: .userDomainMask, appropriateFor: nil, create: false)
    _ = try files.contentsOfDirectory(atPath: downloads.path)
    reply(["ok": true])
  } catch { fail(error) }
}

guard let path = message["path"] as? String, path.hasPrefix("/") else {
  reply(["ok": false, "error": "Chemin invalide"])
}
var info = stat()
// Déjà supprimé ou déplacé par l'utilisateur : ce n'est pas une erreur.
if lstat(path, &info) != 0 && errno == ENOENT { reply(["ok": true, "missing": true]) }
guard stat(path, &info) == 0, info.st_mode & S_IFMT == S_IFREG else {
  reply(["ok": false, "error": "Fichier introuvable ou accès refusé"])
}
do {
  try files.trashItem(at: URL(fileURLWithPath: path), resultingItemURL: nil)
  reply(["ok": true])
} catch { fail(error) }
