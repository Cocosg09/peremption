const $ = (id) => document.getElementById(id);
// Version figée du script : ce que l'on installe ne change pas sans mise à jour de l'extension.
const script = 'Cocosg09/peremption/v1.3.1/installer-corbeille.sh';
const command = `curl -fsSL https://raw.githubusercontent.com/${script} | bash -s -- ${chrome.runtime.id}`;
$('command').textContent = command;
$('source').href = `https://github.com/${script.replace('peremption/', 'peremption/blob/')}`;

$('copy').onclick = async () => {
  await navigator.clipboard.writeText(command);
  $('copy').textContent = 'Copié';
  setTimeout(() => { $('copy').textContent = 'Copier'; }, 2000);
};

$('check').onclick = async () => {
  try {
    // Le relais teste l'accès à Téléchargements, sans toucher à aucun fichier.
    // Au premier essai, macOS affiche sa demande d'autorisation : la réponse attend ce choix.
    $('result').textContent = 'Vérification… Si macOS demande l\'accès à Téléchargements, cliquez sur Autoriser.';
    const res = await chrome.runtime.sendNativeMessage('ovh.corentinsg.corbeille', { check: true });
    if (!res?.ok) throw new Error(res?.error);
    $('result').textContent = 'Tout est prêt : les fichiers expirés iront à la corbeille.';
  } catch (e) {
    $('result').textContent = e.message.startsWith('macOS') ? e.message
      : 'Le relais n\'est pas installé ou pas à jour. Lancez la commande, puis réessayez.';
  }
};

chrome.runtime.getPlatformInfo().then(({ os }) => {
  $('notMac').hidden = os === 'mac';
  $('setup').hidden = os !== 'mac';
});
