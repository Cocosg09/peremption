const $ = (id) => document.getElementById(id);
// Version figée du script : ce que l'on installe ne change pas sans mise à jour de l'extension.
const script = 'Cocosg09/peremption/v1.2.0/installer-corbeille.sh';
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
    // Un chemin qui n'existe pas : le relais répond sans toucher à aucun fichier.
    const res = await chrome.runtime.sendNativeMessage('ovh.corentinsg.corbeille', { path: '/peremption-verification' });
    if (!res?.ok) throw new Error(res?.error);
    $('result').textContent = 'Tout est prêt : les fichiers expirés iront à la corbeille.';
  } catch {
    $('result').textContent = 'Le relais ne répond pas encore. Lancez la commande, puis réessayez.';
  }
};

chrome.runtime.getPlatformInfo().then(({ os }) => {
  $('notMac').hidden = os === 'mac';
  $('setup').hidden = os !== 'mac';
});
