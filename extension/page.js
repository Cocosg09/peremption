const DAY = 86400000;
const $ = (id) => document.getElementById(id);
const isPrompt = new URLSearchParams(location.search).get('mode') === 'prompt';
const TEXT = {
  pending: ['Combien de temps garder ?', 'Sans réponse, le fichier est conservé.', 'Rien à décider.'],
  announce: ['Téléchargement terminé', 'Rien à faire : il ira à la corbeille à la date indiquée.', ''],
  scheduled: ['Mises à la corbeille programmées', 'Cochez un fichier pour changer sa durée.', 'Rien de programmé.'],
  old: ['Anciens téléchargements', 'Ceux que Chrome a encore dans son historique.', 'Aucun ancien téléchargement à trier.'],
};
let tab = isPrompt ? 'pending' : null;
let editing = false; // fenêtre d'annonce : l'utilisateur a cliqué sur « Modifier la durée »
let items = [];
const checked = new Set();
const seen = new Set();

const size = (b) => {
  if (!(b >= 0)) return '';
  const units = ['octets', 'Ko', 'Mo', 'Go'];
  let i = 0;
  while (b >= 1000 && i < 3) { b /= 1000; i++; }
  return `${b.toLocaleString('fr-FR', { maximumFractionDigits: i ? 1 : 0 })} ${units[i]}`;
};
const date = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

async function load() {
  const all = await chrome.storage.local.get(null);
  const tracked = Object.entries(all).filter(([k]) => k.startsWith('d:')).map(([, v]) => v);
  const pending = tracked.filter((r) => r.status === 'pending');
  if (isPrompt) {
    const fresh = tracked.filter((r) => r.fresh && r.status === 'scheduled');
    return fresh.length ? fresh : pending;
  }
  tab ??= pending.length ? 'pending' : 'scheduled';
  if (tab === 'pending') return pending;
  if (tab === 'scheduled') {
    return tracked.filter((r) => r.status === 'scheduled' || r.status === 'lost')
      .sort((a, b) => a.expiresAt - b.expiresAt);
  }
  const known = new Set(tracked.map((r) => r.id));
  const paths = new Set(tracked.map((r) => r.filename));
  const found = await chrome.downloads.search({ state: 'complete', orderBy: ['-startTime'], limit: 1000 });
  return found.filter((d) => {
    if (!d.exists || known.has(d.id) || paths.has(d.filename)) return false;
    paths.add(d.filename); // un seul élément par emplacement
    return true;
  }).map((d) => ({ id: d.id, filename: d.filename, size: d.fileSize, startTime: d.startTime }));
}

function meta(r) {
  if (r.status === 'lost') return 'Effacé de l\'historique de Chrome : à supprimer à la main';
  const when = r.status === 'scheduled' ? `à la corbeille le ${date(r.expiresAt)}`
    : r.startTime ? `téléchargé le ${date(r.startTime)}` : '';
  return [size(r.size), when].filter(Boolean).join(' · ');
}

function syncControls() {
  const selectable = items.filter((r) => r.status !== 'lost');
  const n = selectable.filter((r) => checked.has(r.id)).length;
  $('all').checked = n > 0 && n === selectable.length;
  $('all').indeterminate = n > 0 && n < selectable.length;
  document.querySelectorAll('#bar button').forEach((b) => { b.disabled = n === 0; });
}

// L'annonce se ferme seule ; le décompte repart quand un autre fichier arrive.
let timer;
let announced = '';
function countdown(active) {
  const ids = active ? items.map((r) => r.id).join() : '';
  if (ids === announced) return;
  announced = ids;
  clearInterval(timer);
  if (!active) return;
  let left = 10;
  const tick = () => {
    if (left === 0) { window.close(); return; }
    $('countdown').textContent = `Cette fenêtre se ferme dans ${left} s.`;
    left--;
  };
  tick();
  timer = setInterval(tick, 1000);
}

let renderId = 0;
async function render() {
  const mine = ++renderId;
  const loaded = await load();
  if (mine !== renderId) return; // un affichage plus récent est en cours
  items = loaded;
  if (isPrompt && !items.length) { window.close(); return; }
  // Un nouveau téléchargement est coché d'office ; les anciens, jamais.
  if (tab === 'pending') {
    for (const r of items) if (!seen.has(r.id)) { seen.add(r.id); checked.add(r.id); }
  }
  const announce = isPrompt && !editing && items.some((r) => r.fresh);
  const [title, hint, empty] = TEXT[announce ? 'announce' : tab];
  $('title').textContent = announce && items.length > 1 ? 'Téléchargements terminés' : title;
  document.title = $('title').textContent;
  $('hint').textContent = !items.length ? empty
    : announce && items.length > 1 ? 'Rien à faire : ils iront à la corbeille aux dates indiquées.'
    : isPrompt && editing ? 'Sans nouveau choix, la date indiquée est conservée.' : hint;
  const { trashError } = await chrome.storage.local.get('trashError');
  $('error').hidden = !trashError || tab !== 'scheduled';
  $('errorText').textContent = `La mise à la corbeille a échoué, les fichiers expirés sont conservés. Détail : ${trashError}`;
  $('allRow').hidden = announce || items.length < 2;
  $('bar').hidden = announce || !items.length;
  $('confirm').hidden = !announce;
  countdown(announce);
  document.querySelectorAll('nav button').forEach((b) => b.toggleAttribute('aria-current', b.dataset.tab === tab));
  $('list').replaceChildren(...items.map((r) => {
    const li = document.createElement('li');
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.hidden = announce;
    box.disabled = r.status === 'lost';
    box.checked = checked.has(r.id) && !box.disabled;
    box.onchange = () => { box.checked ? checked.add(r.id) : checked.delete(r.id); syncControls(); };
    const text = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = r.filename.split(/[\\/]/).pop();
    name.title = r.filename;
    const info = document.createElement('div');
    info.className = 'meta';
    info.textContent = meta(r);
    text.append(name, info);
    label.append(box, text);
    li.append(label);
    return li;
  }));
  syncControls();
}

async function apply(days) {
  const update = {};
  for (const r of items) {
    if (!checked.has(r.id) || r.status === 'lost') continue;
    const base = { id: r.id, filename: r.filename, size: r.size };
    update[`d:${r.id}`] = days === 'keep'
      ? { ...base, status: 'kept' }
      : { ...base, status: 'scheduled', duration: days * DAY, expiresAt: Date.now() + days * DAY };
  }
  checked.clear();
  await chrome.storage.local.set(update);
}

$('all').onchange = () => {
  for (const r of items) if (r.status !== 'lost') $('all').checked ? checked.add(r.id) : checked.delete(r.id);
  render();
};
$('durations').onclick = (e) => {
  const d = e.target.dataset.days;
  if (d) apply(d === 'keep' ? d : Number(d));
};
$('custom').onsubmit = (e) => { e.preventDefault(); apply(Number($('days').value)); };
$('tabs').onclick = (e) => {
  if (!e.target.dataset.tab) return;
  tab = e.target.dataset.tab;
  checked.clear();
  seen.clear();
  render();
};
$('ok').onclick = () => window.close();
$('edit').onclick = () => { editing = true; render(); };
$('default').onchange = (e) => {
  const v = e.target.value;
  chrome.storage.local.set({ defaultDays: v === 'ask' ? v : Number(v) });
};
chrome.storage.local.get('defaultDays').then(({ defaultDays = 7 }) => { $('default').value = defaultDays; });
chrome.storage.onChanged.addListener(render);
// search() vérifie l'existence des fichiers après coup et le signale ici.
chrome.downloads.onChanged.addListener((d) => { if (d.exists) render(); });
if (isPrompt) { document.body.classList.add('prompt'); $('tabs').hidden = $('settings').hidden = true; }
render();
