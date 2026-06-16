
let currentRepos = [];
let recentSearches = JSON.parse(localStorage.getItem('gh-recent') || '[]');

const LANG_COLORS = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572A5',
  Java: '#b07219',
  Go: '#00ADD8',
  Rust: '#dea584',
  C: '#555555',
  'C++': '#f34b7d',
  'C#': '#178600',
  Ruby: '#701516',
  PHP: '#4F5D95',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Shell: '#89e051',
  Vue: '#41b883',
  Dart: '#00B4AB',
  Scala: '#c22d40',
  MDX: '#fcb32c',
};

function getLangColor(lang) {
  return LANG_COLORS[lang] || '#' + Math.abs(hashStr(lang || 'x')).toString(16).slice(0, 6).padStart(6, '9');
}

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}
function showSection(name) {
  document.getElementById('section-explore').classList.toggle('hidden', name !== 'explore');
  document.getElementById('section-compare').classList.toggle('hidden', name !== 'compare');
  document.getElementById('section-recent').classList.toggle('hidden', name !== 'recent');

  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  document.getElementById('nav-' + name).classList.add('active');

  if (name === 'recent') renderRecent();
}

function handleSearch() {
  const val = document.getElementById('search-input').value.trim();
  if (val) searchUser(val);
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('search-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleSearch();
  });
});

async function searchUser(username) {
  document.getElementById('search-input').value = username;
  showSection('explore');

  document.getElementById('hero').classList.remove('hidden');
  hideAllStates();
  document.getElementById('state-loading').classList.remove('hidden');

  try {
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`),
      fetch(`https://api.github.com/users/${username}/repos?per_page=100&sort=updated`)
    ]);

    document.getElementById('state-loading').classList.add('hidden');

    if (userRes.status === 404) {
      document.getElementById('state-not-found').classList.remove('hidden');
      return;
    }

    if (userRes.status === 403 || userRes.status === 429) {
      const reset = userRes.headers.get('X-RateLimit-Reset');
      const resetTime = reset ? new Date(reset * 1000).toLocaleTimeString() : 'later';
      document.getElementById('rate-limit-msg').textContent =
        `API rate limit reached. Please try again after ${resetTime}.`;
      document.getElementById('state-rate-limit').classList.remove('hidden');
      return;
    }

    const user = await userRes.json();
    const repos = await reposRes.json();

    currentRepos = Array.isArray(repos) ? repos : [];
    renderProfile(user);
    renderRepos(currentRepos);
    document.getElementById('profile-result').classList.remove('hidden');

    addRecent(username);

  } catch (err) {
    document.getElementById('state-loading').classList.add('hidden');
    document.getElementById('state-not-found').classList.remove('hidden');
  }
}

function hideAllStates() {
  ['state-not-found', 'state-rate-limit', 'state-loading', 'profile-result'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
}

function renderProfile(user) {
  document.getElementById('avatar').src = user.avatar_url;
  document.getElementById('avatar').alt = user.login;
  document.getElementById('profile-name').textContent = user.name || user.login;
  document.getElementById('profile-login').textContent = '@' + user.login;
  document.getElementById('profile-login').href = user.html_url;
  document.getElementById('profile-gh-link').href = user.html_url;
  document.getElementById('profile-bio').textContent = user.bio || '';

  document.getElementById('stat-followers').textContent = formatNum(user.followers);
  document.getElementById('stat-repos').textContent = formatNum(user.public_repos);
  document.getElementById('stat-following').textContent = formatNum(user.following);

  setMeta('profile-location', user.location, null);
  setMeta('profile-blog', user.blog, user.blog);
  setMeta('profile-company', user.company, null);
}

function setMeta(id, text, link) {
  const el = document.getElementById(id);
  if (!text) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  if (link) {
    const a = el.querySelector('a');
    a.href = link.startsWith('http') ? link : 'https://' + link;
    a.textContent = text;
  } else {
    el.querySelector('span').textContent = text;
  }
}

function renderRepos(repos) {
  sortAndDisplay(repos);
  renderHighlights(repos);
  renderLangBreakdown(repos);
}

function sortRepos() {
  const sort = document.getElementById('sort-select').value;
  let sorted = [...currentRepos];
  if (sort === 'stars') sorted.sort((a, b) => b.stargazers_count - a.stargazers_count);
  else if (sort === 'updated') sorted.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  else if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
  sortAndDisplay(sorted);
}

function sortAndDisplay(repos) {
  const container = document.getElementById('repo-list');
  container.innerHTML = '';
  repos.slice(0, 12).forEach(repo => {
    const card = document.createElement('div');
    card.className = 'repo-card';
    const langColor = getLangColor(repo.language);
    card.innerHTML = `
      <div class="repo-top">
        <span class="repo-name">
          <a href="${repo.html_url}" target="_blank">${repo.name}</a>
        </span>
        <span class="badge-public">PUBLIC</span>
      </div>
      <p class="repo-desc">${repo.description || 'No description provided.'}</p>
      <div class="repo-footer">
        ${repo.language ? `
          <span class="repo-lang">
            <span class="lang-dot-sm" style="background:${langColor}"></span>
            ${repo.language}
          </span>` : ''}
        <span class="repo-stat">&#9733; ${formatNum(repo.stargazers_count)}</span>
        <span class="repo-stat">&#9421; ${formatNum(repo.forks_count)}</span>
        <span class="repo-updated">${timeAgo(repo.updated_at)}</span>
      </div>
    `;
    container.appendChild(card);
  });
}

function renderHighlights(repos) {
  const sorted = [...repos].sort((a, b) => b.stargazers_count - a.stargazers_count);
  const top = sorted[0];
  const totalStars = repos.reduce((s, r) => s + r.stargazers_count, 0);

  document.getElementById('hl-top-repo').textContent = top ? top.name : '-';
  document.getElementById('hl-top-repo-desc').textContent = top ? (top.description || '') : '';
  document.getElementById('hl-total-stars').textContent = totalStars >= 1000
    ? Math.round(totalStars / 1000) + 'k+'
    : totalStars;

  const langCounts = {};
  repos.forEach(r => { if (r.language) langCounts[r.language] = (langCounts[r.language] || 0) + 1; });
  const topLang = Object.entries(langCounts).sort((a, b) => b[1] - a[1])[0];
  if (topLang) {
    const pct = Math.round((topLang[1] / repos.length) * 100);
    document.getElementById('hl-lang').textContent = topLang[0];
    document.getElementById('hl-lang-desc').textContent = `${pct}% of public repositories use ${topLang[0]}.`;
  }
}

function renderLangBreakdown(repos) {
  const counts = {};
  repos.forEach(r => { if (r.language) counts[r.language] = (counts[r.language] || 0) + 1; });

  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, e) => s + e[1], 0);
  const top = entries.slice(0, 5);
  const otherCount = entries.slice(5).reduce((s, e) => s + e[1], 0);
  if (otherCount > 0) top.push(['Other', otherCount]);

  document.getElementById('donut-count').textContent = entries.length + '+';

  const svg = document.getElementById('donut-svg');
  svg.querySelectorAll('.donut-seg').forEach(e => e.remove());

  const r = 48, cx = 60, cy = 60;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  top.forEach(([lang, count], i) => {
    const pct = count / total;
    const dash = pct * circ;
    const gap = circ - dash;
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', cx);
    circle.setAttribute('cy', cy);
    circle.setAttribute('r', r);
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke', lang === 'Other' ? '#c2c6d6' : getLangColor(lang));
    circle.setAttribute('stroke-width', '18');
    circle.setAttribute('stroke-dasharray', `${dash} ${gap}`);
    circle.setAttribute('stroke-dashoffset', -(offset * circ - circ / 4));
    circle.classList.add('donut-seg');
    svg.appendChild(circle);
    offset += pct;
  });

  const list = document.getElementById('lang-list');
  list.innerHTML = '';
  top.forEach(([lang, count]) => {
    const pct = Math.round((count / total) * 100);
    const li = document.createElement('li');
    li.className = 'lang-item';
    li.innerHTML = `
      <span class="lang-dot" style="background:${lang === 'Other' ? '#c2c6d6' : getLangColor(lang)}"></span>
      <span class="lang-name">${lang}</span>
      <span class="lang-pct">${pct}%</span>
    `;
    list.appendChild(li);
  });
}

async function handleCompare() {
  const u1 = document.getElementById('compare-input-1').value.trim();
  const u2 = document.getElementById('compare-input-2').value.trim();
  if (!u1 || !u2) return;

  const [r1, r2] = await Promise.all([
    fetch(`https://api.github.com/users/${u1}`),
    fetch(`https://api.github.com/users/${u2}`)
  ]);

  const [d1, d2] = await Promise.all([r1.json(), r2.json()]);

  renderCompareCol('compare-left', d1);
  renderCompareCol('compare-right', d2);
  document.getElementById('compare-result').classList.remove('hidden');
}

function renderCompareCol(id, user) {
  const col = document.getElementById(id);
  if (user.message) {
    col.innerHTML = `<p style="color:var(--error)">User not found.</p>`;
    return;
  }
  col.innerHTML = `
    <img src="${user.avatar_url}" class="avatar" alt="${user.login}" />
    <h3>${user.name || user.login}</h3>
    <a class="login" href="${user.html_url}" target="_blank">@${user.login}</a>
    <div class="compare-stat"><span>Followers</span><span>${formatNum(user.followers)}</span></div>
    <div class="compare-stat"><span>Following</span><span>${formatNum(user.following)}</span></div>
    <div class="compare-stat"><span>Public Repos</span><span>${formatNum(user.public_repos)}</span></div>
    <div class="compare-stat"><span>Member Since</span><span>${new Date(user.created_at).getFullYear()}</span></div>
  `;
}

function addRecent(username) {
  recentSearches = [username, ...recentSearches.filter(u => u !== username)].slice(0, 10);
  localStorage.setItem('gh-recent', JSON.stringify(recentSearches));
}

function renderRecent() {
  const list = document.getElementById('recent-list');
  const empty = document.getElementById('recent-empty');
  list.innerHTML = '';

  if (recentSearches.length === 0) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  recentSearches.forEach(u => {
    const li = document.createElement('li');
    li.className = 'recent-item';
    li.innerHTML = `<span>${u}</span><small>Click to load</small>`;
    li.onclick = () => { showSection('explore'); searchUser(u); };
    list.appendChild(li);
  });
}

function formatNum(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr);
  const d = Math.floor(diff / 86400000);
  if (d === 0) return 'today';
  if (d === 1) return '1d ago';
  if (d < 30) return d + 'd ago';
  const m = Math.floor(d / 30);
  if (m < 12) return m + 'mo ago';
  return Math.floor(m / 12) + 'y ago';
}