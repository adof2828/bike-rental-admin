/* ==========================================
   VELORIDE ADMIN PANEL — Frontend Logic
   ========================================== */

const API  = '/api';
let currentAdmin  = null;
let verifiedCode  = null;
let liveTimerInt  = null;
let currentPage   = 1;
let searchTimeout = null;

// ══════════════════════════════════
// INIT
// ══════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  checkSession();
  startClock();
  loadCitiesFilter();
});

async function checkSession() {
  try {
    const res  = await fetch(`${API}/auth/me`);
    const data = await res.json();
    if (data.success) {
      currentAdmin = data.admin;
      enterDashboard();
    }
  } catch (e) { /* stay on login */ }
}

function startClock() {
  const el = document.getElementById('topbarTime');
  if (!el) return;
  const tick = () => {
    el.textContent = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
    });
  };
  tick();
  setInterval(tick, 1000);
}

// ══════════════════════════════════
// LOGIN
// ══════════════════════════════════
function fillCreds(u, p) {
  document.getElementById('loginUser').value = u;
  document.getElementById('loginPass').value = p;
  document.getElementById('loginUser').focus();
}

function togglePassword() {
  const inp  = document.getElementById('loginPass');
  const icon = document.getElementById('eyeIcon');
  if (inp.type === 'password') {
    inp.type = 'text';
    icon.className = 'bi bi-eye-slash';
  } else {
    inp.type = 'password';
    icon.className = 'bi bi-eye';
  }
}

async function doLogin() {
  const username = document.getElementById('loginUser').value.trim();
  const password = document.getElementById('loginPass').value;
  const errEl    = document.getElementById('loginError');
  const btn      = document.getElementById('loginBtn');

  if (!username || !password) {
    showLoginError('Please enter username and password');
    return;
  }

  btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Authenticating…';
  btn.disabled  = true;
  errEl.classList.add('d-none');

  try {
    const res  = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();

    if (!data.success) {
      showLoginError(data.message || 'Login failed');
      btn.innerHTML = '<i class="bi bi-arrow-right-circle me-2"></i>Access Dashboard';
      btn.disabled  = false;
      return;
    }

    currentAdmin = data.admin;
    enterDashboard();

  } catch (e) {
    showLoginError('Connection error — is the server running?');
    btn.innerHTML = '<i class="bi bi-arrow-right-circle me-2"></i>Access Dashboard';
    btn.disabled  = false;
  }
}

function showLoginError(msg) {
  const el = document.getElementById('loginError');
  el.innerHTML = `<i class="bi bi-exclamation-circle me-2"></i>${msg}`;
  el.classList.remove('d-none');
}

function enterDashboard() {
  document.getElementById('loginScreen').classList.add('d-none');
  document.getElementById('dashboard').classList.remove('d-none');

  // Populate admin info
  const a = currentAdmin;
  const initials = a.full_name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  document.getElementById('sidebarAvatar').textContent = initials;
  document.getElementById('sidebarName').textContent   = a.full_name;
  document.getElementById('sidebarRole').textContent   = a.role.toUpperCase();

  const cityTag = document.getElementById('topbarCity');
  if (a.city_name) {
    cityTag.textContent = a.city_name.toUpperCase();
  } else {
    cityTag.textContent = 'ALL CITIES';
  }

  showPage('verify');
  loadStats();
}

async function doLogout() {
  if (liveTimerInt) clearInterval(liveTimerInt);
  await fetch(`${API}/auth/logout`, { method: 'POST' });
  currentAdmin = null;
  document.getElementById('dashboard').classList.add('d-none');
  document.getElementById('loginScreen').classList.remove('d-none');
  document.getElementById('loginPass').value = '';
  document.getElementById('loginBtn').innerHTML = '<i class="bi bi-arrow-right-circle me-2"></i>Access Dashboard';
  document.getElementById('loginBtn').disabled = false;
}

// ══════════════════════════════════
// PAGE NAVIGATION
// ══════════════════════════════════
const PAGE_TITLES = {
  verify:    'Verify Booking',
  bookings:  'All Bookings',
  dashboard: 'Dashboard',
  activity:  'Activity Log',
};

function showPage(name) {
  document.querySelectorAll('.page-content').forEach(p => p.classList.add('d-none'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  document.getElementById(`page-${name}`).classList.remove('d-none');
  document.querySelector(`[data-page="${name}"]`)?.classList.add('active');
  document.getElementById('topbarTitle').textContent = PAGE_TITLES[name] || name;

  if (name === 'bookings')  { currentPage = 1; loadBookingsList(); }
  if (name === 'dashboard') { loadStats(); loadRecentBookings(); }
  if (name === 'activity')  loadActivityLog();

  // Close sidebar on mobile
  document.getElementById('sidebar').classList.remove('open');
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ══════════════════════════════════
// VERIFY PAGE
// ══════════════════════════════════
async function verifyBooking() {
  const code  = document.getElementById('verifyCode').value.trim().toUpperCase();
  const errEl = document.getElementById('verifyError');
  const btn   = document.getElementById('verifyBtn');

  if (!code || code.length < 6) {
    showError(errEl, 'Please enter a valid booking code (e.g. BRXY34AB)');
    return;
  }

  errEl.classList.add('d-none');
  btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Searching…';
  btn.disabled  = true;

  try {
    const res  = await fetch(`${API}/bookings/verify/${code}`);
    const data = await res.json();

    btn.innerHTML = '<i class="bi bi-search me-2"></i>Verify';
    btn.disabled  = false;

    if (!data.success) {
      showError(errEl, data.message || 'Booking not found');
      clearDetailPanel();
      return;
    }

    verifiedCode = code;
    renderBookingDetail(data.data);
    setupQuickActions(data.data);

  } catch (e) {
    btn.innerHTML = '<i class="bi bi-search me-2"></i>Verify';
    btn.disabled  = false;
    showError(errEl, 'Server error — please try again');
  }
}

function renderBookingDetail(d) {
  const placeholder = document.getElementById('detailPlaceholder');
  const content     = document.getElementById('bookingDetailContent');
  placeholder.classList.add('d-none');
  content.classList.remove('d-none');

  const statusClass = `status-${d.status}`;
  const statusLabel = { confirmed: '⏳ Confirmed', active: '🏍 Active', completed: '✅ Completed', cancelled: '❌ Cancelled' }[d.status] || d.status;

  const startFmt = d.start_time
    ? new Date(d.start_time).toLocaleString('en-IN', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit', hour12:true })
    : '—';
  const endFmt = d.end_time
    ? new Date(d.end_time).toLocaleString('en-IN', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit', hour12:true })
    : '—';
  const createdFmt = new Date(d.created_at).toLocaleString('en-IN', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', hour12:true });

  content.innerHTML = `
    <div class="detail-section-title">Booking Info</div>
    <div class="detail-row">
      <span class="dr-label">Booking Code</span>
      <span class="dr-value mono accent-val">${d.booking_code}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">Booking ID</span>
      <span class="dr-value mono">#${d.id}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">Status</span>
      <span class="dr-value"><span class="status-pill ${statusClass}">${statusLabel}</span></span>
    </div>
    <div class="detail-row">
      <span class="dr-label">Created</span>
      <span class="dr-value">${createdFmt}</span>
    </div>

    <div class="detail-section-title">Customer Details</div>
    <div class="detail-row">
      <span class="dr-label">Full Name</span>
      <span class="dr-value">${d.customer_name}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">Phone</span>
      <span class="dr-value mono">${d.customer_phone}</span>
    </div>

    <div class="detail-section-title">Vehicle & Location</div>
    <div class="detail-row">
      <span class="dr-label">Bike ID</span>
      <span class="dr-value mono">#${d.bike_id}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">Vehicle</span>
      <span class="dr-value">${d.bike_name}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">Category</span>
      <span class="dr-value">${d.category_name}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">City ID</span>
      <span class="dr-value mono">#${d.city_id}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">City</span>
      <span class="dr-value">${d.city_name}, ${d.city_state}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">Rate</span>
      <span class="dr-value mono">₹${parseFloat(d.price_per_hour).toFixed(0)}/hr</span>
    </div>

    <div class="detail-section-title">Ride Timing</div>
    <div class="detail-row">
      <span class="dr-label">Start Time</span>
      <span class="dr-value">${startFmt}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">End Time</span>
      <span class="dr-value">${endFmt}</span>
    </div>
    <div class="detail-row">
      <span class="dr-label">Total Hours</span>
      <span class="dr-value mono">${d.total_hours ? parseFloat(d.total_hours).toFixed(2) + ' hrs' : '—'}</span>
    </div>

    <div class="detail-section-title">Billing</div>
    <div class="detail-row">
      <span class="dr-label">Total Amount</span>
      <span class="dr-value price-val">${d.total_amount ? '₹' + d.total_amount : d.status === 'active' ? '₹' + (d.estimated_amount || '—') + ' (est.)' : '—'}</span>
    </div>
    ${d.status === 'active' && d.elapsed_minutes !== null ? `
    <div class="detail-row">
      <span class="dr-label">Elapsed</span>
      <span class="dr-value mono" style="color:var(--green)">${Math.floor(d.elapsed_minutes/60)}h ${d.elapsed_minutes%60}m</span>
    </div>` : ''}
  `;

  // Live timer for active rides
  if (d.status === 'active' && d.start_time) {
    startLiveTimer(d.start_time, d.price_per_hour, d.customer_name, d.bike_name);
  } else {
    stopLiveTimer();
  }
}

function setupQuickActions(d) {
  const qa   = document.getElementById('quickActions');
  const btnS = document.getElementById('btnStartRide');
  const btnE = document.getElementById('btnEndRide');

  qa.style.display = 'flex';

  btnS.style.display = d.status === 'confirmed' ? 'flex' : 'none';
  btnE.style.display = d.status === 'active'    ? 'flex' : 'none';

  if (d.status !== 'confirmed' && d.status !== 'active') {
    qa.style.display = 'none';
  }
}

function clearDetailPanel() {
  document.getElementById('detailPlaceholder').classList.remove('d-none');
  document.getElementById('bookingDetailContent').classList.add('d-none');
  document.getElementById('quickActions').style.display = 'none';
  stopLiveTimer();
  verifiedCode = null;
}

function startLiveTimer(startTime, rate, customer, bike) {
  const section = document.getElementById('liveTimerSection');
  const display = document.getElementById('liveTimerDisplay');
  const meta    = document.getElementById('timerMeta');
  section.classList.remove('d-none');

  if (liveTimerInt) clearInterval(liveTimerInt);

  const tick = () => {
    const elapsed = Math.floor((Date.now() - new Date(startTime)) / 1000);
    const h = Math.floor(elapsed / 3600).toString().padStart(2, '0');
    const m = Math.floor((elapsed % 3600) / 60).toString().padStart(2, '0');
    const s = (elapsed % 60).toString().padStart(2, '0');
    display.textContent = `${h}:${m}:${s}`;
    const est = Math.ceil((elapsed / 3600) * parseFloat(rate));
    meta.textContent = `${customer} · ${bike} · Est. ₹${est}`;
  };
  tick();
  liveTimerInt = setInterval(tick, 1000);
}

function stopLiveTimer() {
  if (liveTimerInt) { clearInterval(liveTimerInt); liveTimerInt = null; }
  document.getElementById('liveTimerSection').classList.add('d-none');
}

async function adminStartRide() {
  if (!verifiedCode) return;
  const btn = document.getElementById('btnStartRide');
  btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Starting…';
  btn.disabled  = true;

  try {
    const res  = await fetch(`${API}/bookings/admin-start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ booking_code: verifiedCode }),
    });
    const data = await res.json();

    if (!data.success) {
      alert(data.message);
      btn.innerHTML = '<i class="bi bi-play-fill me-2"></i>Start Ride';
      btn.disabled  = false;
      return;
    }

    // Re-verify to refresh the panel
    await verifyBooking();
    btn.innerHTML = '<i class="bi bi-play-fill me-2"></i>Start Ride';
    btn.disabled  = false;

  } catch (e) {
    alert('Error starting ride');
    btn.innerHTML = '<i class="bi bi-play-fill me-2"></i>Start Ride';
    btn.disabled  = false;
  }
}

async function adminEndRide() {
  if (!verifiedCode) return;
  if (!confirm('End this ride and calculate the final bill?')) return;

  const btn = document.getElementById('btnEndRide');
  btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Ending…';
  btn.disabled  = true;

  try {
    const res  = await fetch(`${API}/bookings/admin-end`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ booking_code: verifiedCode }),
    });
    const data = await res.json();

    if (!data.success) {
      alert(data.message);
      btn.innerHTML = '<i class="bi bi-stop-fill me-2"></i>End Ride & Bill';
      btn.disabled  = false;
      return;
    }

    showBillModal(data.data);
    stopLiveTimer();
    await verifyBooking(); // refresh panel
    btn.style.display = 'none';

  } catch (e) {
    alert('Error ending ride');
    btn.innerHTML = '<i class="bi bi-stop-fill me-2"></i>End Ride & Bill';
    btn.disabled  = false;
  }
}

function showBillModal(d) {
  const body = document.getElementById('billModalBody');
  body.innerHTML = `
    <div class="bill-total">
      <div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:2px;color:var(--text-2);margin-bottom:8px;">Total Payable</div>
      <div class="bill-amount-big">₹${d.total_amount}</div>
      <div class="bill-dur">${d.duration_display} · ${d.bike_name}</div>
    </div>
    <div class="bill-rows">
      <div class="bill-row"><span>Booking Code</span><span>${d.booking_code}</span></div>
      <div class="bill-row"><span>Customer</span><span>${d.customer_name}</span></div>
      <div class="bill-row"><span>Start Time</span><span>${new Date(d.start_time).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:true})}</span></div>
      <div class="bill-row"><span>End Time</span><span>${new Date(d.end_time).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:true})}</span></div>
      <div class="bill-row"><span>Duration</span><span>${d.duration_display}</span></div>
      <div class="bill-row"><span>Rate</span><span>₹${parseFloat(d.price_per_hour).toFixed(0)}/hr</span></div>
    </div>
    <div class="bill-final-row">
      <span>Total Payable</span>
      <span>₹${d.total_amount}</span>
    </div>
    <div style="background:var(--green-dim);border:1px solid rgba(0,230,118,0.2);border-radius:8px;padding:12px;margin-top:16px;font-size:0.82rem;color:var(--text-2);text-align:center;">
      <i class="bi bi-check-circle" style="color:var(--green);margin-right:6px;"></i>
      Collect <strong style="color:var(--green)">₹${d.total_amount}</strong> from customer. UPI / Cash accepted.
    </div>
  `;
  new bootstrap.Modal(document.getElementById('billModal')).show();
}

// ══════════════════════════════════
// BOOKINGS LIST
// ══════════════════════════════════
async function loadCitiesFilter() {
  try {
    const res  = await fetch('/api/cities').catch(() => null);
    if (!res) return;
    const data = await res.json();
    const sel  = document.getElementById('cityFilter');
    if (data.success && sel) {
      data.data.forEach(c => {
        const opt = document.createElement('option');
        opt.value       = c.id;
        opt.textContent = c.name;
        sel.appendChild(opt);
      });
    }
  } catch (e) { /* cities API might be on port 3000 */ }
}

function debounceSearch() {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => { currentPage = 1; loadBookingsList(); }, 350);
}

async function loadBookingsList() {
  const tbody   = document.getElementById('bookingsBody');
  const status  = document.getElementById('statusFilter').value;
  const city    = document.getElementById('cityFilter').value;
  const search  = document.getElementById('searchInput').value.trim();

  tbody.innerHTML = '<tr><td colspan="10" class="table-loading"><span class="spinner-border spinner-border-sm me-2"></span>Loading…</td></tr>';

  const params = new URLSearchParams({ page: currentPage, limit: 20 });
  if (status) params.set('status', status);
  if (city)   params.set('city_id', city);
  if (search) params.set('search', search);

  try {
    const res  = await fetch(`${API}/bookings/list?${params}`);
    const data = await res.json();

    if (!data.success) {
      tbody.innerHTML = `<tr><td colspan="10" class="table-loading" style="color:var(--red)">Error loading bookings</td></tr>`;
      return;
    }

    if (data.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" class="table-loading">No bookings found</td></tr>`;
      renderPagination(0, 20);
      return;
    }

    tbody.innerHTML = data.data.map(b => {
      const sc   = `status-${b.status}`;
      const sl   = { confirmed:'⏳', active:'🏍', completed:'✅', cancelled:'❌' }[b.status] || '';
      const dur  = b.total_hours
        ? `${Math.floor(b.total_hours)}h ${Math.round((b.total_hours % 1) * 60)}m`
        : b.status === 'active' ? '<span style="color:var(--green)">Live</span>' : '—';
      const amt  = b.total_amount ? `₹${b.total_amount}` : '—';
      const startFmt = b.start_time
        ? new Date(b.start_time).toLocaleString('en-IN', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:true})
        : '—';

      return `
        <tr>
          <td><span class="mono-code">${b.booking_code}</span></td>
          <td>${b.customer_name}</td>
          <td><span style="font-family:var(--font-mono);font-size:0.78rem">${b.customer_phone}</span></td>
          <td>${b.bike_name}</td>
          <td>${b.city_name}</td>
          <td><span class="status-pill ${sc}">${sl} ${b.status}</span></td>
          <td style="font-size:0.78rem">${startFmt}</td>
          <td>${dur}</td>
          <td style="font-family:var(--font-mono);color:var(--orange)">${amt}</td>
          <td>
            <button class="btn-table-view" onclick="quickVerify('${b.booking_code}')">
              <i class="bi bi-eye"></i> View
            </button>
          </td>
        </tr>`;
    }).join('');

    renderPagination(data.total, data.limit);

  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="10" class="table-loading" style="color:var(--red)">Connection error</td></tr>`;
  }
}

function quickVerify(code) {
  document.getElementById('verifyCode').value = code;
  showPage('verify');
  verifyBooking();
}

function renderPagination(total, limit) {
  const totalPages = Math.ceil(total / limit);
  const bar = document.getElementById('paginationBar');
  if (totalPages <= 1) { bar.innerHTML = ''; return; }

  let html = '';
  for (let i = 1; i <= totalPages; i++) {
    html += `<button class="page-btn ${i === currentPage ? 'active' : ''}"
      onclick="goPage(${i})">${i}</button>`;
  }
  bar.innerHTML = html;
}

function goPage(p) {
  currentPage = p;
  loadBookingsList();
}

// ══════════════════════════════════
// DASHBOARD STATS
// ══════════════════════════════════
async function loadStats() {
  try {
    const res  = await fetch(`${API}/bookings/stats`);
    const data = await res.json();
    if (!data.success) return;
    const s = data.stats;
    document.getElementById('statConfirmed').textContent = s.confirmed   || 0;
    document.getElementById('statActive').textContent    = s.active      || 0;
    document.getElementById('statCompleted').textContent = s.completed   || 0;
    document.getElementById('statRevenue').textContent   = `₹${parseInt(s.total_revenue || 0).toLocaleString('en-IN')}`;
    document.getElementById('statToday').textContent     = s.today_bookings || 0;
    document.getElementById('statTodayRev').textContent  = `₹${parseInt(s.today_revenue || 0).toLocaleString('en-IN')}`;
  } catch (e) { /* ignore */ }
}

async function loadRecentBookings() {
  const el = document.getElementById('recentBookingsContent');
  try {
    const res  = await fetch(`${API}/bookings/list?limit=8&page=1`);
    const data = await res.json();
    if (!data.success || !data.data.length) {
      el.innerHTML = '<div class="table-loading">No recent bookings</div>';
      return;
    }
    el.innerHTML = `
      <table class="bookings-table">
        <thead><tr>
          <th>Code</th><th>Customer</th><th>Vehicle</th><th>City</th><th>Status</th><th>Amount</th>
        </tr></thead>
        <tbody>
          ${data.data.map(b => `
            <tr style="cursor:pointer" onclick="quickVerify('${b.booking_code}')">
              <td><span class="mono-code">${b.booking_code}</span></td>
              <td>${b.customer_name}</td>
              <td>${b.bike_name}</td>
              <td>${b.city_name}</td>
              <td><span class="status-pill status-${b.status}">${b.status}</span></td>
              <td style="font-family:var(--font-mono);color:var(--orange)">${b.total_amount ? '₹'+b.total_amount : '—'}</td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  } catch (e) {
    el.innerHTML = '<div class="table-loading">Error loading bookings</div>';
  }
}

// ══════════════════════════════════
// ACTIVITY LOG
// ══════════════════════════════════
async function loadActivityLog() {
  const el = document.getElementById('activityLogContent');
  el.innerHTML = '<div class="table-loading"><span class="spinner-border spinner-border-sm me-2"></span>Loading…</div>';

  try {
    const res  = await fetch(`${API}/bookings/activity-log`);
    const data = await res.json();

    if (!data.success || !data.data.length) {
      el.innerHTML = '<div class="table-loading">No activity recorded yet</div>';
      return;
    }

    el.innerHTML = data.data.map(a => {
      const t = new Date(a.created_at).toLocaleString('en-IN', {
        day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit', hour12:true
      });
      const colorMap = { LOGIN: 'var(--green)', START_RIDE: 'var(--orange)', END_RIDE: 'var(--accent)' };
      const dotClass = `act-dot act-${a.action.replace(' ', '_')}`;
      return `
        <div class="activity-row">
          <span class="${dotClass}" style="background:${colorMap[a.action] || 'var(--text-3)'}"></span>
          <span class="act-action" style="color:${colorMap[a.action] || 'var(--text-2)'}">${a.action}</span>
          <span class="act-admin">${a.full_name}</span>
          <span class="act-code">${a.target_code || '—'}</span>
          <span class="act-details">${a.details || '—'}</span>
          <span class="act-time">${t}</span>
        </div>`;
    }).join('');

  } catch (e) {
    el.innerHTML = '<div class="table-loading" style="color:var(--red)">Error loading log</div>';
  }
}

// ══════════════════════════════════
// HELPERS
// ══════════════════════════════════
function showError(el, msg) {
  el.innerHTML = `<i class="bi bi-exclamation-triangle me-2"></i>${msg}`;
  el.classList.remove('d-none');
}

// Expose cities fetch to filter dropdown — try main app API first
async function fetchCities() {
  try {
    const r = await fetch('http://localhost:3000/api/cities');
    if (r.ok) return await r.json();
  } catch (e) {}
  return { success: false };
}

// On load of bookings page, also try fetching cities from main app
document.addEventListener('DOMContentLoaded', async () => {
  const sel = document.getElementById('cityFilter');
  if (!sel) return;
  const data = await fetchCities();
  if (data.success) {
    data.data.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id; opt.textContent = c.name;
      sel.appendChild(opt);
    });
  }
});
