// Chaque téléchargement suivi a sa propre clé "d:<id>" dans storage.local :
//   { id, filename, size, status: 'pending'|'scheduled'|'kept'|'trashed'|'lost', expiresAt, warned, fresh }
// fresh : durée par défaut tout juste appliquée, à annoncer dans la petite fenêtre.
// Le réglage "defaultDays" vaut un nombre de jours, ou 'ask' pour demander à chaque fois.
const DAY = 86400000;
const key = (id) => `d:${id}`;
const baseName = (path) => path.split(/[\\/]/).pop();

async function records() {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all).filter(([k]) => k.startsWith('d:')).map(([, v]) => v);
}

// Exécute les tâches l'une après l'autre (deux téléchargements peuvent finir ensemble).
let queue = Promise.resolve();
function serial(task) {
  queue = queue.then(task).catch((e) => console.error(e));
  return queue;
}

async function updateBadge() {
  const n = (await records()).filter((r) => r.status === 'pending').length;
  await chrome.action.setBadgeBackgroundColor({ color: '#1f2937' });
  await chrome.action.setBadgeText({ text: n ? String(n) : '' });
}

function notify(title, message) {
  return chrome.notifications.create({ type: 'basic', iconUrl: 'icons/128.png', title, message });
}

const promptUrl = chrome.runtime.getURL('page.html?mode=prompt');
async function promptTab() {
  const [tab] = await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [promptUrl] });
  return tab;
}

async function openPrompt() {
  const tab = await promptTab();
  if (tab) {
    await chrome.windows.update(tab.windowId, { focused: true });
  } else {
    await chrome.windows.create({ url: promptUrl, type: 'popup', width: 480, height: 440, focused: true });
  }
}

async function onComplete(id) {
  const [item] = await chrome.downloads.search({ id });
  if (!item || item.state !== 'complete') return;
  // Un nouveau fichier au même emplacement annule l'échéance de l'ancien :
  // sans cela, on supprimerait le nouveau.
  const replaced = (await records()).filter((r) => r.id !== id && r.filename === item.filename);
  await chrome.storage.local.remove(replaced.map((r) => key(r.id)));
  const { defaultDays = 7 } = await chrome.storage.local.get('defaultDays');
  const base = { id, filename: item.filename, size: item.fileSize };
  const record = defaultDays === 'ask'
    ? { ...base, status: 'pending' }
    : { ...base, status: 'scheduled', duration: defaultDays * DAY, expiresAt: Date.now() + defaultDays * DAY, fresh: true };
  // Sans fenêtre ouverte, les annonces précédentes ont été vues : ne montrer que ce fichier.
  if (!(await promptTab())) {
    for (const { fresh, ...r } of await records()) {
      if (fresh) await chrome.storage.local.set({ [key(r.id)]: r });
    }
  }
  await chrome.storage.local.set({ [key(id)]: record });
  await openPrompt();
}

// Aucune suppression définitive en secours : si la corbeille échoue, le fichier reste.
async function moveToTrash(path) {
  const res = await chrome.runtime.sendNativeMessage('ovh.corentinsg.corbeille', { path });
  if (!res?.ok) throw new Error(res?.error || 'Mise à la corbeille refusée');
  return !res.missing;
}

async function sweep() {
  const now = Date.now();
  const deleted = [];
  const soon = [];
  let trashError = '';
  for (const r of await records()) {
    if (r.status === 'lost') continue;
    const [item] = await chrome.downloads.search({ id: r.id });
    if (!item) {
      await markLost(r.id);
      continue;
    }
    if (!item.exists) {
      await chrome.storage.local.remove(key(r.id)); // déjà supprimé ou déplacé
      continue;
    }
    if (r.status !== 'scheduled') continue;
    if (r.expiresAt <= now) {
      try {
        const moved = await moveToTrash(item.filename);
        // Chrome croit encore un moment que le fichier existe : on garde sa trace d'ici là.
        await chrome.storage.local.set({ [key(r.id)]: { ...r, status: 'trashed' } });
        if (moved) deleted.push(baseName(r.filename));
      } catch (e) {
        trashError = e.message;
      }
    } else if (!r.warned && r.duration > DAY && r.expiresAt - now < DAY) {
      await chrome.storage.local.set({ [key(r.id)]: { ...r, warned: true } });
      soon.push(baseName(r.filename));
    }
  }
  const before = (await chrome.storage.local.get('trashError')).trashError || '';
  if (trashError !== before) await chrome.storage.local.set({ trashError });
  if (trashError && !before) {
    await notify('Mise à la corbeille impossible', 'Les fichiers expirés sont conservés. Cliquez sur l\'extension pour en savoir plus.');
  }
  if (deleted.length) await notify(`${deleted.length} téléchargement(s) mis à la corbeille`, deleted.join('\n'));
  if (soon.length) await notify('À la corbeille dans moins de 24 h', `${soon.join('\n')}\nCliquez sur l'extension pour prolonger.`);
}

// Sans l'historique de Chrome, on ne sait plus si ce fichier est bien le téléchargement suivi.
async function markLost(id) {
  const r = (await chrome.storage.local.get(key(id)))[key(id)];
  if (!r) return;
  if (r.status === 'scheduled') {
    await chrome.storage.local.set({ [key(id)]: { ...r, status: 'lost' } });
  } else {
    await chrome.storage.local.remove(key(id));
  }
}

async function start() {
  await chrome.alarms.create('sweep', { periodInMinutes: 5 });
  await serial(sweep);
  await updateBadge();
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: 'welcome.html' });
  start();
});
chrome.runtime.onStartup.addListener(start);
chrome.alarms.onAlarm.addListener(() => serial(sweep));
chrome.storage.onChanged.addListener(() => updateBadge());
chrome.downloads.onChanged.addListener((d) => {
  if (d.state?.current === 'complete') serial(() => onComplete(d.id));
});
chrome.downloads.onErased.addListener((id) => serial(() => markLost(id)));
