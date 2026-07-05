let currentUser = null;
let authMode = 'login';
let communityCategory = '';
let timelineState = { userId: null, photos: [] };

const OWNER_ROLES = ['clinic_owner', 'super_admin'];
const MODERATOR_ROLES = ['admin', 'clinic_owner', 'super_admin'];
const SHOPIFY_MANAGE_ROLES = ['admin', 'staff', 'founder', 'clinic_owner', 'super_admin'];
const ASSIGNABLE_ROLES = ['patient', 'staff', 'founder', 'admin'];
const ROLE_LABELS = { patient: 'Patient', staff: 'Staff', founder: 'Founder', admin: 'Admin', clinic_owner: 'Clinic Owner', super_admin: 'Super Admin' };

// ---------- helpers ----------
function $(sel) { return document.querySelector(sel); }
function $all(sel) { return Array.from(document.querySelectorAll(sel)); }
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmtDate(d) { return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); }

function toast(message, isError) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.toggle('error', !!isError);
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 3200);
}

function openModal(id) { $('#' + id).classList.add('active'); }
function closeModal(id) { $('#' + id).classList.remove('active'); }

document.addEventListener('click', (e) => {
  const closeBtn = e.target.closest('[data-close-modal]');
  if (closeBtn) closeModal(closeBtn.dataset.closeModal);
  if (e.target.classList.contains('modal-backdrop')) e.target.classList.remove('active');
});

function badgeHtml(b) {
  const cls = b.type === 'milestone' ? 'milestone' : b.type === 'referral' ? 'referral' : '';
  return `<span class="badge ${cls}">${b.icon || '🏅'} ${escapeHtml(b.label)}</span>`;
}

// ---------- nav / views ----------
const VIEWS = ['wall', 'community', 'staff', 'founders', 'mito', 'profile', 'moderation', 'admin'];
const LOADERS = {
  wall: loadWall,
  community: () => loadCommunity(),
  staff: loadStaff,
  founders: loadFounders,
  mito: loadMito,
  profile: loadProfile,
  moderation: loadModeration,
  admin: loadAdmin,
};

function switchView(view) {
  if (view === 'profile' && !currentUser) { openAuth('login'); return; }
  if (view === 'admin' && !(currentUser && SHOPIFY_MANAGE_ROLES.includes(currentUser.role))) { view = 'wall'; }
  if (view === 'moderation' && !(currentUser && MODERATOR_ROLES.includes(currentUser.role))) { view = 'wall'; }
  VIEWS.forEach((v) => $('#view-' + v).classList.toggle('active', v === view));
  $all('#mainNav .navlink').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === view));
  history.replaceState(null, '', '#' + view);
  LOADERS[view] && LOADERS[view]();
}

$('#mainNav').addEventListener('click', (e) => {
  const btn = e.target.closest('.navlink');
  if (btn) switchView(btn.dataset.view);
});

// ---------- auth ----------
function renderAccountBox() {
  const box = $('#accountBox');
  if (currentUser) {
    box.innerHTML = `<span class="who">Hi, ${escapeHtml(currentUser.display_name)} <span class="role-pill">${ROLE_LABELS[currentUser.role] || currentUser.role}</span></span><button class="secondary" id="logoutBtn">Log Out</button>`;
    $('#logoutBtn').addEventListener('click', doLogout);
    $('#adminNavBtn').style.display = SHOPIFY_MANAGE_ROLES.includes(currentUser.role) ? '' : 'none';
    $('#moderationNavBtn').style.display = MODERATOR_ROLES.includes(currentUser.role) ? '' : 'none';
  } else {
    box.innerHTML = `<button id="loginBtn">Log In</button>`;
    $('#loginBtn').addEventListener('click', () => openAuth('login'));
    $('#adminNavBtn').style.display = 'none';
    $('#moderationNavBtn').style.display = 'none';
  }
}

function openAuth(mode) {
  authMode = mode;
  $('#authModalTitle').textContent = mode === 'login' ? 'Log In' : 'Join the Community';
  $('#authSubmitBtn').textContent = mode === 'login' ? 'Log In' : 'Sign Up';
  $('#authNameField').style.display = mode === 'login' ? 'none' : '';
  $('#authNameField input').required = mode !== 'login';
  $('#authError').textContent = '';
  $('#authToggleLink').textContent = mode === 'login' ? "Need an account? Sign up" : 'Already have an account? Log in';
  openModal('authModalBackdrop');
}

$('#authToggleLink').addEventListener('click', (e) => {
  e.preventDefault();
  openAuth(authMode === 'login' ? 'register' : 'login');
});

$('#authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = { email: fd.get('email'), password: fd.get('password') };
  try {
    let data;
    if (authMode === 'login') {
      data = await api.post('/api/auth/login', payload);
    } else {
      payload.display_name = fd.get('display_name');
      const params = new URLSearchParams(location.search);
      if (params.get('ref')) payload.ref = params.get('ref');
      data = await api.post('/api/auth/register', payload);
    }
    currentUser = data.user;
    renderAccountBox();
    closeModal('authModalBackdrop');
    e.target.reset();
    toast(`Welcome${authMode === 'register' ? '' : ' back'}, ${currentUser.display_name}!`);
    LOADERS[currentViewName()] && LOADERS[currentViewName()]();
  } catch (err) {
    $('#authError').textContent = err.message;
  }
});

function currentViewName() {
  const active = $all('.view').find((v) => v.classList.contains('active'));
  return active ? active.id.replace('view-', '') : 'wall';
}

async function doLogout() {
  await api.post('/api/auth/logout', {});
  currentUser = null;
  renderAccountBox();
  toast('Logged out.');
  switchView('wall');
}

function requireLogin() {
  if (!currentUser) { openAuth('login'); return false; }
  return true;
}

// ---------- Progress Wall ----------
async function loadWall() {
  const grid = $('#wallGrid');
  grid.innerHTML = '<p class="empty-state">Loading...</p>';
  try {
    const { photos } = await api.get('/api/progress/feed');
    if (!photos.length) { grid.innerHTML = '<p class="empty-state">No progress photos yet. Be the first to post one!</p>'; return; }
    grid.innerHTML = photos.map((p) => `
      <div class="card photo-card" data-user="${p.user_id}">
        <div class="photo-wrap"><img src="${p.image_path}" alt="Progress photo"></div>
        <div class="meta">
          <div class="name">${escapeHtml(p.display_name)}</div>
          <div class="badge-row">${p.badges.map(badgeHtml).join('')}</div>
          ${p.caption ? `<div class="caption">${escapeHtml(p.caption)}</div>` : ''}
        </div>
      </div>`).join('');
    $all('.photo-card', grid).forEach((card) =>
      card.addEventListener('click', () => openTimeline(card.dataset.user)));
  } catch (err) {
    grid.innerHTML = `<p class="empty-state">${escapeHtml(err.message)}</p>`;
  }
}

$('#openUploadBtn').addEventListener('click', () => { if (requireLogin()) { $('#uploadError').textContent = ''; openModal('uploadModalBackdrop'); } });

$('#uploadForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const data = await api.post('/api/progress', fd, true);
    closeModal('uploadModalBackdrop');
    e.target.reset();
    toast(data.message || 'Submitted for review.');
  } catch (err) {
    $('#uploadError').textContent = err.message;
  }
});

async function openTimeline(userId) {
  try {
    const { user, photos } = await api.get('/api/progress/user/' + userId);
    timelineState = { userId, photos };
    $('#timelineTitle').textContent = `${user.display_name}'s Progress Timeline`;
    renderTimelinePhoto(photos.length - 1);
    openModal('timelineModalBackdrop');
  } catch (err) {
    toast(err.message, true);
  }
}

function renderTimelinePhoto(index) {
  const photo = timelineState.photos[index];
  if (!photo) return;
  $('#timelineMainImg').src = photo.image_path;
  $('#timelineBadges').innerHTML = photo.badges.map(badgeHtml).join('');
  $('#timelineCaption').textContent = photo.caption ? `"${photo.caption}" — ${fmtDate(photo.created_at)}` : fmtDate(photo.created_at);
  $('#timelineStrip').innerHTML = timelineState.photos.map((p, i) => `
    <div class="timeline-thumb ${i === index ? 'current' : ''}" data-idx="${i}">
      <img src="${p.image_path}" alt="">
      <div class="num">#${p.post_number}</div>
    </div>`).join('');
  $all('.timeline-thumb', $('#timelineStrip')).forEach((el) =>
    el.addEventListener('click', () => renderTimelinePhoto(Number(el.dataset.idx))));
}

// ---------- Community ----------
$('#communityFilters').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  $all('#communityFilters button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  communityCategory = btn.dataset.cat;
  loadCommunity();
});

async function loadCommunity() {
  const list = $('#communityList');
  list.innerHTML = '<p class="empty-state">Loading...</p>';
  try {
    const url = communityCategory ? `/api/community?category=${communityCategory}` : '/api/community';
    const { posts } = await api.get(url);
    if (!posts.length) { list.innerHTML = '<p class="empty-state">No posts yet in this category. Start the conversation.</p>'; return; }
    list.innerHTML = posts.map(renderPostCard).join('');
    posts.forEach((p) => wirePostCard(p));
  } catch (err) {
    list.innerHTML = `<p class="empty-state">${escapeHtml(err.message)}</p>`;
  }
}

function renderPostCard(p) {
  const catLabel = { experience: 'Experience', stack: 'Peptide Stack', encouragement: 'Encouragement' }[p.category];
  return `
  <div class="card post-card" data-post="${p.id}">
    <div class="post-head">
      <span class="cat-tag ${p.category}">${catLabel}</span>
      <span class="author-line">${escapeHtml(p.author.display_name)} · ${fmtDate(p.created_at)}</span>
    </div>
    <h3>${escapeHtml(p.title)}</h3>
    <div class="body-text">${escapeHtml(p.body)}</div>
    ${p.compounds ? `<div class="tag-list">${p.compounds.split(',').map((c) => `<span class="tag">${escapeHtml(c.trim())}</span>`).join('')}</div>` : ''}
    ${p.shopMatches && p.shopMatches.length ? `<div class="shop-strip">${p.shopMatches.map((m) => `<a class="shop-chip" target="_blank" rel="noopener" href="${m.product_url}">🛒 Shop ${escapeHtml(m.title)}</a>`).join('')}</div>` : ''}
    <div class="disclaimer">⚠️ Not medical advice. This is one patient's personal experience, shared entirely of their own free will.</div>
    <div class="comments-list">
      ${p.comments.map((c) => `<div class="comment"><div class="author-line">${escapeHtml(c.display_name)} · ${fmtDate(c.created_at)}</div>${escapeHtml(c.body)}</div>`).join('')}
      <form class="comment-form" data-post="${p.id}" style="margin-top:0.6rem; display:flex; gap:0.5rem;">
        <input name="body" placeholder="${currentUser ? 'Add a supportive comment...' : 'Log in to comment'}" ${currentUser ? '' : 'disabled'}>
        <button type="submit" class="secondary" ${currentUser ? '' : 'disabled'}>Reply</button>
      </form>
    </div>
  </div>`;
}

function wirePostCard(p) {
  const form = document.querySelector(`.comment-form[data-post="${p.id}"]`);
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireLogin()) return;
    const fd = new FormData(form);
    const body = fd.get('body');
    if (!body) return;
    try {
      await api.post(`/api/community/${p.id}/comments`, { body });
      loadCommunity();
    } catch (err) {
      toast(err.message, true);
    }
  });
}

$('#openPostBtn').addEventListener('click', () => { if (requireLogin()) openModal('postModalBackdrop'); });

$('#postForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const data = await api.post('/api/community', {
      category: fd.get('category'),
      title: fd.get('title'),
      body: fd.get('body'),
      compounds: fd.get('compounds'),
    });
    closeModal('postModalBackdrop');
    e.target.reset();
    toast(data.message || 'Submitted for review.');
  } catch (err) {
    toast(err.message, true);
  }
});

// ---------- Staff ----------
async function loadStaff() {
  const grid = $('#staffGrid');
  grid.innerHTML = '<p class="empty-state">Loading...</p>';
  try {
    const { staff } = await api.get('/api/staff');
    if (!staff.length) { grid.innerHTML = '<p class="empty-state">No staff profiles yet.</p>'; return; }
    grid.innerHTML = staff.map((s) => `
      <div class="card profile-card">
        <div class="avatar"><img src="${s.photo_path || s.user.avatar_path || ''}" alt=""></div>
        <h3>${escapeHtml(s.user.display_name)}</h3>
        <div class="title">${escapeHtml(s.title || '')}</div>
        ${s.specialties ? `<div class="tag-list">${s.specialties.split(',').map((t) => `<span class="tag">${escapeHtml(t.trim())}</span>`).join('')}</div>` : ''}
        ${s.wellness_journey ? `<p><strong>My Wellness Journey:</strong> ${escapeHtml(s.wellness_journey)}</p>` : ''}
        ${s.enjoys ? `<p><strong>Outside of work:</strong> ${escapeHtml(s.enjoys)}</p>` : ''}
        ${s.why_overtime ? `<p><strong>Why Overtime:</strong> ${escapeHtml(s.why_overtime)}</p>` : ''}
        ${s.own_focus ? `<p><strong>What I focus on for me:</strong> ${escapeHtml(s.own_focus)}</p>` : ''}
        ${s.scheduling_link ? `<a href="${s.scheduling_link}" target="_blank" rel="noopener"><button style="width:100%; margin-top:0.5rem;">Schedule with ${escapeHtml(s.user.display_name.split(' ')[0])}</button></a>` : ''}
      </div>`).join('');
  } catch (err) {
    grid.innerHTML = `<p class="empty-state">${escapeHtml(err.message)}</p>`;
  }
}

// ---------- Founders ----------
async function loadFounders() {
  const aboutCard = $('#aboutOvertimeCard');
  const grid = $('#foundersGrid');
  grid.innerHTML = '<p class="empty-state">Loading...</p>';
  try {
    const about = await api.get('/api/founders/about/company');
    aboutCard.innerHTML = `
      <h3>About Overtime Mens Health</h3>
      <p>${escapeHtml(about.about)}</p>
      <a href="${about.shopUrl}" target="_blank" rel="noopener"><button>Shop Overtime Mens Health →</button></a>`;

    const { founders } = await api.get('/api/founders');
    if (!founders.length) { grid.innerHTML = '<p class="empty-state">No founder profiles yet.</p>'; return; }
    const details = await Promise.all(founders.map((f) => api.get('/api/founders/' + f.id)));
    grid.innerHTML = details.map(({ founder, videos }) => `
      <div class="card profile-card">
        <div class="avatar"><img src="${founder.user.avatar_path || ''}" alt=""></div>
        <h3>${escapeHtml(founder.user.display_name)}</h3>
        <div class="title">${escapeHtml(founder.role_title || '')}</div>
        <p>${escapeHtml(founder.bio || '')}</p>
        <div class="social-row">
          ${founder.instagram_url ? `<a href="${founder.instagram_url}" target="_blank" rel="noopener">Instagram</a>` : ''}
          ${founder.tiktok_url ? `<a href="${founder.tiktok_url}" target="_blank" rel="noopener">TikTok</a>` : ''}
          ${founder.x_url ? `<a href="${founder.x_url}" target="_blank" rel="noopener">X</a>` : ''}
          ${founder.facebook_url ? `<a href="${founder.facebook_url}" target="_blank" rel="noopener">Facebook</a>` : ''}
        </div>
        <h4 style="margin-bottom:0.25rem;">Latest Videos</h4>
        <div class="video-grid">
          ${videos.length ? videos.map((v) => `<a class="video-chip" href="${v.video_url}" target="_blank" rel="noopener">🎥 ${escapeHtml(v.title || 'Watch on YouTube')}</a>`).join('') : '<span class="video-chip">No videos linked yet.</span>'}
        </div>
      </div>`).join('');
  } catch (err) {
    grid.innerHTML = `<p class="empty-state">${escapeHtml(err.message)}</p>`;
  }
}

// ---------- Mito Leaderboard ----------
async function loadMito() {
  const body = $('#mitoTableBody');
  body.innerHTML = `<tr><td colspan="4">Loading...</td></tr>`;
  try {
    const { leaderboard } = await api.get('/api/mito/leaderboard');
    if (!leaderboard.length) { body.innerHTML = `<tr><td colspan="4">No scores posted yet.</td></tr>`; return; }
    body.innerHTML = leaderboard.map((r, i) => `
      <tr>
        <td class="${i === 0 ? 'rank-1' : i === 1 ? 'rank-2' : i === 2 ? 'rank-3' : ''}">#${i + 1}</td>
        <td>${escapeHtml(r.display_name)}<span class="role-pill">${r.role}</span></td>
        <td>${r.score}</td>
        <td>${fmtDate(r.test_date)}</td>
      </tr>`).join('');
  } catch (err) {
    body.innerHTML = `<tr><td colspan="4">${escapeHtml(err.message)}</td></tr>`;
  }
}

$('#openMitoBtn').addEventListener('click', async () => {
  if (!requireLogin()) return;
  $('#mitoError').textContent = '';
  try {
    const { text } = await api.get('/api/mito/consent-text');
    $('#mitoConsentText').textContent = text;
  } catch { /* noop */ }
  openModal('mitoModalBackdrop');
});

$('#mitoForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api.post('/api/mito', {
      score: fd.get('score'),
      test_date: fd.get('test_date'),
      notes: fd.get('notes'),
      consent: fd.get('consent') === 'on',
    });
    closeModal('mitoModalBackdrop');
    e.target.reset();
    toast('Score published to the leaderboard.');
    loadMito();
  } catch (err) {
    $('#mitoError').textContent = err.message;
  }
});

// ---------- Profile ----------
function statusPill(status) {
  return `<span class="status-pill ${status}">${status}</span>`;
}

async function loadProfile() {
  if (!currentUser) return;
  try {
    const [badgesRes, referralRes, mitoRes, photosRes, postsRes] = await Promise.all([
      api.get('/api/badges/me'),
      api.get('/api/referral/me'),
      api.get('/api/mito/mine'),
      api.get('/api/progress/mine'),
      api.get('/api/community/mine'),
    ]);
    $('#myBadges').innerHTML = badgesRes.badges.length
      ? badgesRes.badges.map(badgeHtml).join('')
      : '<span class="hint">No badges yet - post a progress photo or invite a friend.</span>';
    $('#referralLink').textContent = referralRes.link;
    $('#referralCount').textContent = referralRes.referralCount;
    $('#myMitoList').innerHTML = mitoRes.results.length
      ? mitoRes.results.map((r) => `<div class="comment">${fmtDate(r.test_date)} — <strong>${r.score}</strong>${r.notes ? ' — ' + escapeHtml(r.notes) : ''}</div>`).join('')
      : '<p class="hint">No mitochondria results posted yet.</p>';
    $('#mySubmittedPhotos').innerHTML = photosRes.photos.length
      ? photosRes.photos.map((p) => `<div class="comment">${fmtDate(p.created_at)} ${statusPill(p.status)}${p.status === 'rejected' && p.rejection_reason ? ` — ${escapeHtml(p.rejection_reason)}` : ''}</div>`).join('')
      : '<p class="hint">You haven\'t submitted a progress photo yet.</p>';
    $('#mySubmittedPosts').innerHTML = postsRes.posts.length
      ? postsRes.posts.map((p) => `<div class="comment">${escapeHtml(p.title)} ${statusPill(p.status)}${p.status === 'rejected' && p.rejection_reason ? ` — ${escapeHtml(p.rejection_reason)}` : ''}</div>`).join('')
      : '<p class="hint">You haven\'t submitted a community post yet.</p>';
  } catch (err) {
    toast(err.message, true);
  }
}

$('#copyReferralBtn').addEventListener('click', () => {
  const text = $('#referralLink').textContent;
  navigator.clipboard?.writeText(text).then(() => toast('Referral link copied.'));
});

// ---------- Moderation Queue ----------
async function loadModeration() {
  const photoList = $('#modPhotoList');
  const postList = $('#modPostList');
  photoList.innerHTML = '<p class="empty-state">Loading...</p>';
  postList.innerHTML = '<p class="empty-state">Loading...</p>';
  try {
    const { photos } = await api.get('/api/progress/moderation/queue');
    photoList.innerHTML = photos.length ? photos.map((p) => `
      <div class="card mod-card" style="margin-bottom:0.75rem;">
        <img src="${p.image_path}" alt="">
        <div>
          <div class="author-line">${escapeHtml(p.display_name)} · ${fmtDate(p.created_at)}</div>
          ${p.caption ? `<div>${escapeHtml(p.caption)}</div>` : ''}
          <div class="mod-actions">
            <button class="approve" data-approve-photo="${p.id}">Approve</button>
            <button class="reject" data-reject-photo="${p.id}">Reject</button>
          </div>
        </div>
      </div>`).join('') : '<p class="empty-state">Nothing pending. Nice and clean.</p>';
  } catch (err) {
    photoList.innerHTML = `<p class="empty-state">${escapeHtml(err.message)}</p>`;
  }

  try {
    const { posts } = await api.get('/api/community/moderation/queue');
    postList.innerHTML = posts.length ? posts.map((p) => `
      <div class="card" style="margin-bottom:0.75rem;">
        <div class="author-line">${escapeHtml(p.author.display_name)} · ${fmtDate(p.created_at)} · <span class="cat-tag ${p.category}">${p.category}</span></div>
        <h4 style="margin:0.3rem 0;">${escapeHtml(p.title)}</h4>
        <div class="body-text">${escapeHtml(p.body)}</div>
        <div class="mod-actions">
          <button class="approve" data-approve-post="${p.id}">Approve</button>
          <button class="reject" data-reject-post="${p.id}">Reject</button>
        </div>
      </div>`).join('') : '<p class="empty-state">Nothing pending. Nice and clean.</p>';
  } catch (err) {
    postList.innerHTML = `<p class="empty-state">${escapeHtml(err.message)}</p>`;
  }
}

document.addEventListener('click', async (e) => {
  const approvePhoto = e.target.closest('[data-approve-photo]');
  const rejectPhoto = e.target.closest('[data-reject-photo]');
  const approvePost = e.target.closest('[data-approve-post]');
  const rejectPost = e.target.closest('[data-reject-post]');
  try {
    if (approvePhoto) {
      await api.post(`/api/progress/${approvePhoto.dataset.approvePhoto}/moderate`, { action: 'approve' });
      toast('Photo approved and posted to the wall.');
      loadModeration();
    } else if (rejectPhoto) {
      const reason = prompt('Optional reason for rejecting this photo (patient will not see this in the current UI, but it is logged):') || '';
      await api.post(`/api/progress/${rejectPhoto.dataset.rejectPhoto}/moderate`, { action: 'reject', reason });
      toast('Photo rejected.');
      loadModeration();
    } else if (approvePost) {
      await api.post(`/api/community/${approvePost.dataset.approvePost}/moderate`, { action: 'approve' });
      toast('Post approved and published.');
      loadModeration();
    } else if (rejectPost) {
      const reason = prompt('Optional reason for rejecting this post:') || '';
      await api.post(`/api/community/${rejectPost.dataset.rejectPost}/moderate`, { action: 'reject', reason });
      toast('Post rejected.');
      loadModeration();
    }
  } catch (err) {
    toast(err.message, true);
  }
});

// ---------- Admin ----------
async function loadAdmin() {
  try {
    const { products } = await api.get('/api/shopify');
    $('#shopifyList').innerHTML = products.map((p) => `
      <div class="comment" style="display:flex; justify-content:space-between; align-items:center;">
        <span><strong>${escapeHtml(p.keyword)}</strong> → ${escapeHtml(p.title)}</span>
        <button class="ghost" data-del="${p.id}">Remove</button>
      </div>`).join('') || '<p class="hint">No mappings yet.</p>';
    $all('[data-del]', $('#shopifyList')).forEach((btn) =>
      btn.addEventListener('click', async () => { await api.del('/api/shopify/' + btn.dataset.del); loadAdmin(); }));

    const about = await api.get('/api/founders/about/company');
    $('#aboutForm textarea').value = about.about;
  } catch (err) {
    toast(err.message, true);
  }

  const teamCard = $('#manageTeamCard');
  if (!currentUser || !OWNER_ROLES.includes(currentUser.role)) {
    teamCard.style.display = 'none';
    return;
  }
  teamCard.style.display = '';
  try {
    const { users } = await api.get('/api/admin/users');
    $('#teamTableBody').innerHTML = users.map((u) => {
      if (OWNER_ROLES.includes(u.role)) {
        return `<tr><td>${escapeHtml(u.display_name)}</td><td>${escapeHtml(u.email)}</td><td>${ROLE_LABELS[u.role]}</td><td class="hint">Set via server script</td></tr>`;
      }
      const options = ASSIGNABLE_ROLES.map((r) => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${ROLE_LABELS[r]}</option>`).join('');
      return `<tr>
        <td>${escapeHtml(u.display_name)}</td>
        <td>${escapeHtml(u.email)}</td>
        <td><select class="role-select" data-user="${u.id}">${options}</select></td>
        <td><button class="secondary" data-save-role="${u.id}">Save</button></td>
      </tr>`;
    }).join('');
    $all('[data-save-role]', $('#teamTableBody')).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const select = document.querySelector(`select[data-user="${btn.dataset.saveRole}"]`);
        try {
          await api.put(`/api/admin/users/${btn.dataset.saveRole}/role`, { role: select.value });
          toast('Role updated.');
        } catch (err) {
          toast(err.message, true);
        }
      });
    });
  } catch (err) {
    toast(err.message, true);
  }
}

$('#shopifyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api.post('/api/shopify', { keyword: fd.get('keyword'), title: fd.get('title'), product_url: fd.get('product_url') });
    e.target.reset();
    toast('Mapping added.');
    loadAdmin();
  } catch (err) {
    toast(err.message, true);
  }
});

$('#aboutForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api.put('/api/founders/about/company', { about: fd.get('about') });
    toast('About Overtime updated.');
  } catch (err) {
    toast(err.message, true);
  }
});

// ---------- init ----------
(async function init() {
  try {
    const { user } = await api.get('/api/auth/me');
    currentUser = user;
  } catch { currentUser = null; }
  renderAccountBox();
  const initial = (location.hash || '#wall').slice(1);
  switchView(VIEWS.includes(initial) ? initial : 'wall');
})();
