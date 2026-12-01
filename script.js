'use strict';

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const ESC = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

const STORE_KEY = 'sleeve.albums.v2';
const USER_KEY  = 'sleeve.user';

// Storage can throw (private mode, blocked cookies), so every access is guarded.
const safe = fn => { try { return fn(); } catch { return null; } };
const stored = {
  albums: () => safe(() => JSON.parse(localStorage.getItem(STORE_KEY))),
  saveAlbums: list => safe(() => localStorage.setItem(STORE_KEY, JSON.stringify(list))),
  user: () => safe(() => sessionStorage.getItem(USER_KEY)),
  setUser: name => safe(() => sessionStorage.setItem(USER_KEY, name)),
  clearUser: () => safe(() => sessionStorage.removeItem(USER_KEY)),
};

/* ---------- data ---------- */
const SAMPLE = [
  {title:'You’re Gonna Miss It All', artist:'Modern Baseball', year:2014, genre:'Emo', rating:9,
   review:'Loud, messy, and way too honest. I know every word by now.', cover:'covers/youre-gonna-miss-it-all.png'},
  {title:'OK Computer', artist:'Radiohead', year:1997, genre:'Rock', rating:10,
   review:'Cold, anxious, and beautiful. “Let Down” still gets me.', cover:'covers/ok-computer.png'},
  {title:'Blonde', artist:'Frank Ocean', year:2016, genre:'R&B', rating:10,
   review:'Quiet record, loud feelings. Best on headphones at 1 a.m.', cover:'covers/blonde.jpeg'},
  {title:'Best Buds', artist:'Mom Jeans', year:2016, genre:'Emo', rating:8,
   review:'Sing-along choruses and sad little jokes. Great with friends.', cover:'covers/best-buds.jpg'},
  {title:'To Pimp a Butterfly', artist:'Kendrick Lamar', year:2015, genre:'Hip-Hop', rating:10,
   review:'Dense, angry, funny. Took five listens to click, then it never left.', cover:'covers/to-pimp-a-butterfly.jpg'},
  {title:'Twin Fantasy', artist:'Car Seat Headrest', year:2018, genre:'Indie Rock', rating:10,
   review:'Huge, raw, and weirdly tender. The long songs earn every minute.', cover:'covers/twin-fantasy.png'},
];

const state = {
  albums: stored.albums() || SAMPLE.map((a, i) => ({...a, id: i + 1, added: i + 1})),
  openId: null,
  editId: null,
};
const findAlbum = id => state.albums.find(a => a.id === Number(id));
const persist = () => stored.saveAlbums(state.albums);

/* ---------- generated covers (fallback when no image) ---------- */
const PALETTES = [['#E4472B','#EFE8DA'],['#D9A93B','#1F1B16'],['#2F5D50','#EFE8DA'],['#1F1B16','#D9A93B'],['#6B8CAE','#1F1B16']];

const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

function generatedCover(a) {
  const h = hash(a.title + a.artist);
  const [bg, fg] = PALETTES[h % PALETTES.length];
  const style = h % 3;
  const shapes = [
    `<circle cx="100" cy="88" r="58" fill="${fg}"/><circle cx="100" cy="88" r="14" fill="${bg}"/>`,
    `<path d="M0 120h200v80H0z" fill="${fg}" opacity=".9"/><circle cx="140" cy="60" r="30" fill="${fg}"/>`,
    `<path d="M20 20h40v120H20zM80 20h40v120H80zM140 20h40v120h-40z" fill="${fg}" opacity=".85"/>`,
  ];
  const textFill = style === 2 ? bg : fg;
  return `<svg viewBox="0 0 200 200" role="img" aria-label="Generated cover for ${esc(a.title)}">
    <rect width="200" height="200" fill="${bg}"/>${shapes[style]}
    <text x="10" y="186" font-family="Rozha One,serif" font-size="15" fill="${textFill}">${esc(a.title.slice(0, 20))}</text></svg>`;
}

const coverHtml = a => a.cover
  ? `<img src="${esc(a.cover)}" alt="Cover of ${esc(a.title)}" data-id="${a.id}">`
  : generatedCover(a);

// Broken image URL? Swap in the generated cover. (error events don't bubble, so capture.)
document.addEventListener('error', e => {
  const img = e.target;
  if (img.tagName !== 'IMG' || !img.dataset.id) return;
  const a = findAlbum(img.dataset.id);
  if (a) img.outerHTML = generatedCover(a);
}, true);

/* ---------- views ---------- */
const cardHtml = a => `
  <button class="card" data-id="${a.id}">
    <div class="cover">${coverHtml(a)}</div>
    <span class="stamp" aria-label="Rated ${a.rating} out of 10">${a.rating}</span>
    <h3>${esc(a.title)}</h3><p>${esc(a.artist)}</p>
  </button>`;

const detailHtml = a => `
  <div class="d-head"><h2>${esc(a.title)}</h2><button class="x" data-close aria-label="Close">×</button></div>
  <div class="detail">
    <div style="position:relative"><div class="cover">${coverHtml(a)}</div><span class="stamp big">${a.rating}</span></div>
    <div>
      <div class="meta">${esc(a.artist)} · ${a.year} · ${esc(a.genre)}</div>
      ${a.review ? `<p class="review">${esc(a.review)}</p>` : '<p class="meta">No review. Just vibes.</p>'}
      <div class="acts"><button class="btn" id="bEdit">Edit</button><button class="btn ghost" id="bDel">Delete</button></div>
    </div>
  </div>`;

/* ---------- render ---------- */
const SORTERS = {
  rating: (a, b) => b.rating - a.rating || a.title.localeCompare(b.title),
  new:    (a, b) => b.added - a.added,
  artist: (a, b) => a.artist.localeCompare(b.artist),
};

function visibleAlbums() {
  const q = $('#q').value.trim().toLowerCase();
  const genre = $('#gen').value;
  return state.albums
    .filter(a => (!q || `${a.title} ${a.artist}`.toLowerCase().includes(q)) && (!genre || a.genre === genre))
    .sort(SORTERS[$('#sort').value]);
}

function renderGenres() {
  const current = $('#gen').value;
  const genres = [...new Set(state.albums.map(a => a.genre))].sort();
  $('#gen').innerHTML = '<option value="">All genres</option>' +
    genres.map(g => `<option${g === current ? ' selected' : ''}>${esc(g)}</option>`).join('');
  $('#gl').innerHTML = genres.map(g => `<option value="${esc(g)}">`).join('');
}

function renderStats() {
  const n = state.albums.length;
  const counts = {};
  state.albums.forEach(a => counts[a.genre] = (counts[a.genre] || 0) + 1);
  const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const avg = n ? (state.albums.reduce((sum, a) => sum + a.rating, 0) / n).toFixed(1) : '–';
  $('#sT').textContent = n;
  $('#sA').textContent = avg;
  $('#sG').textContent = top || '–';
}

function render() {
  renderGenres();
  const list = visibleAlbums();
  $('#grid').innerHTML = list.length
    ? list.map(cardHtml).join('')
    : '<div class="empty">Nothing here. Go listen to something.</div>';
  renderStats();
}

/* ---------- dialogs ---------- */
function showAlbum(id) {
  const a = findAlbum(id);
  if (!a) return;
  state.openId = a.id;
  $('#viewBody').innerHTML = detailHtml(a);
  $('#dView').showModal();
}

const FIELDS = {title:'#fT', artist:'#fA', year:'#fY', rating:'#fR', genre:'#fG', cover:'#fC', review:'#fV'};

function openForm(a) {
  state.editId = a ? a.id : null;
  $('#fTitle').textContent = a ? 'Edit album' : 'Add album';
  for (const [key, sel] of Object.entries(FIELDS)) $(sel).value = a ? a[key] : '';
  $('#dForm').showModal();
}

function readForm() {
  const v = key => $(FIELDS[key]).value.trim();
  return {
    title: v('title'), artist: v('artist'), year: +v('year'), genre: v('genre'),
    cover: v('cover'), review: v('review'),
    rating: Math.min(10, Math.max(1, +v('rating'))),
  };
}

/* ---------- session ---------- */
function enter(name) {
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#who').textContent = 'Signed in as ' + name;
  $('#hi').innerHTML = `${esc(name)}’s <u>shelf</u>.`;
  render();
}

function leave() {
  stored.clearUser();
  $('#app').hidden = true;
  $('#login').hidden = false;
}

/* ---------- events ---------- */
$('#grid').addEventListener('click', e => {
  const card = e.target.closest('.card');
  if (card) showAlbum(card.dataset.id);
});

$('#viewBody').addEventListener('click', e => {
  const btn = e.target;
  if (btn.id === 'bEdit') {
    const a = findAlbum(state.openId);
    $('#dView').close();
    openForm(a);
  } else if (btn.id === 'bDel') {
    if (!btn.dataset.sure) {               // first click arms, second click deletes
      btn.dataset.sure = 1;
      btn.textContent = 'Sure? Click again';
      btn.className = 'btn danger';
      return;
    }
    state.albums = state.albums.filter(a => a.id !== state.openId);
    persist();
    $('#dView').close();
    render();
  }
});

document.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
});

$('#albumForm').addEventListener('submit', e => {
  e.preventDefault();
  const data = readForm();
  if (state.editId) Object.assign(findAlbum(state.editId), data);
  else state.albums.push({...data, id: Date.now(), added: Date.now()});
  persist();
  $('#dForm').close();
  render();
});

['q', 'sort', 'gen'].forEach(id => $('#' + id).addEventListener('input', render));

$('#nAdd').onclick = () => openForm(null);
$('#nLib').onclick = () => window.scrollTo({top: 0, behavior: 'smooth'});
$('#nOut').onclick = leave;

$('#loginForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#lu').value.trim();
  stored.setUser(name);
  enter(name);
});

/* ---------- boot ---------- */
const savedUser = stored.user();
if (savedUser) enter(savedUser);
