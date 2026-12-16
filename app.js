/**
 * app.js — Frontend AI Video Ads Automation (Google Apps Script REST API)
 */
const API_CONFIG = {
  SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbxvxcW_-UN2hhROj_6Hfgpj9waasMT2Kl8cXKvDvfYFhQ6g5HKMXQjHRJ_go1UbymSHaw/execI',
  CACHE_KEY: 'ai_video_ads_cache_v1'
};

const AppState = {
  campaigns: [],
  templates: [],
  selectedCampaignId: '',
  isLoading: false
};

function isValidScriptUrl_(url) {
  return typeof url === 'string' &&
    url.trim().startsWith('https://script.google.com/macros/') &&
    url.includes('/exec');
}

function showToast_(message, type = 'info') {
  const existing = document.getElementById('app-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'app-toast';
  toast.textContent = message;
  toast.setAttribute('role', 'status');
  toast.style.cssText = [
    'position:fixed',
    'right:16px',
    'bottom:16px',
    'z-index:9999',
    'max-width:360px',
    'padding:12px 16px',
    'border-radius:10px',
    'font-size:14px',
    'line-height:1.4',
    'color:#ffffff',
    'box-shadow:0 8px 24px rgba(0,0,0,0.22)',
    `background:${type === 'error' ? '#dc2626' : type === 'success' ? '#16a34a' : '#1e293b'}`
  ].join(';');

  document.body.appendChild(toast);
  setTimeout(() => {
    if (toast && toast.parentNode) toast.remove();
  }, 4000);
}

async function apiGet(action = 'getDashboardData', params = {}) {
  if (!isValidScriptUrl_(API_CONFIG.SCRIPT_URL)) {
    throw new Error('URL Web App (/exec) Google Apps Script belum diisi dengan benar di app.js.');
  }

  const query = new URLSearchParams({
    action,
    ...params,
    _t: String(Date.now())
  });

  const response = await fetch(`${API_CONFIG.SCRIPT_URL}?${query.toString()}`, {
    method: 'GET'
  });

  if (!response.ok) {
    throw new Error(`Permintaan GET gagal (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (data && data.ok === false) {
    throw new Error(data.error || 'Terjadi kesalahan pada server Apps Script.');
  }
  return data;
}

async function apiPost(action, payload = {}) {
  if (!isValidScriptUrl_(API_CONFIG.SCRIPT_URL)) {
    throw new Error('URL Web App (/exec) Google Apps Script belum diisi dengan benar di app.js.');
  }

  const response = await fetch(API_CONFIG.SCRIPT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify({ action, payload })
  });

  if (!response.ok) {
    throw new Error(`Permintaan POST gagal (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (data && data.ok === false) {
    throw new Error(data.error || 'Terjadi kesalahan saat menyimpan data ke Apps Script.');
  }
  return data;
}

function saveLocalCache_(data) {
  try {
    localStorage.setItem(API_CONFIG.CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      data
    }));
  } catch (_) {
    // Abaikan jika storage penuh atau diblokir browser
  }
}

function readLocalCache_() {
  try {
    const raw = localStorage.getItem(API_CONFIG.CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.data ? parsed.data : null;
  } catch (_) {
    return null;
  }
}

function escapeHtml_(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderSummary_() {
  const totalEl = document.getElementById('total-campaigns');
  const queueEl = document.getElementById('queued-campaigns');
  const doneEl = document.getElementById('done-campaigns');

  const total = AppState.campaigns.length;
  const queued = AppState.campaigns.filter((c) => {
    const st = String(c.status_proses || '').toLowerCase();
    return st === 'draft' || st === 'proses' || st === 'antre';
  }).length;
  const done = AppState.campaigns.filter((c) => {
    const st = String(c.status_proses || '').toLowerCase();
    return st === 'selesai' || st === 'done';
  }).length;

  if (totalEl) totalEl.textContent = String(total);
  if (queueEl) queueEl.textContent = String(queued);
  if (doneEl) doneEl.textContent = String(done);
}

function renderCampaignList_() {
  const container = document.getElementById('campaign-list') || document.getElementById('app');
  if (!container) return;

  if (!document.getElementById('campaign-list') && container.id === 'app') {
    const wrapper = document.createElement('section');
    wrapper.id = 'campaign-list';
    wrapper.style.marginTop = '16px';
    container.appendChild(wrapper);
  }

  const target = document.getElementById('campaign-list');
  if (!target) return;

  if (!AppState.campaigns.length) {
    target.innerHTML = '<p>Belum ada kampanye video ads tersimpan.</p>';
    return;
  }

  target.innerHTML = AppState.campaigns.map((item) => `
    <article class="campaign-card" data-id="${escapeHtml_(item.id)}" style="border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:10px;">
      <strong>${escapeHtml_(item.nama_kampanye || 'Tanpa Judul')}</strong>
      <div>Produk: ${escapeHtml_(item.produk || '-')} | Rasio: ${escapeHtml_(item.format_rasio || '9:16')} | Durasi: ${escapeHtml_(item.durasi_detik || 15)}s</div>
      <div>Status: <span>${escapeHtml_(item.status_proses || 'Draft')}</span></div>
      ${item.url_hasil ? `<div>Hasil: <a href="${escapeHtml_(item.url_hasil)}" target="_blank" rel="noopener noreferrer">Buka Hasil</a></div>` : ''}
    </article>
  `).join('');
}

async function loadDashboardData(forceRefresh = false) {
  if (!forceRefresh) {
    const cached = readLocalCache_();
    if (cached && Array.isArray(cached.campaigns)) {
      AppState.campaigns = cached.campaigns;
      AppState.templates = cached.templates || [];
      renderSummary_();
      renderCampaignList_();
    }
  }

  try {
    AppState.isLoading = true;
    const result = await apiGet('getDashboardData');
    AppState.campaigns = Array.isArray(result.campaigns) ? result.campaigns : [];
    AppState.templates = Array.isArray(result.templates) ? result.templates : [];
    saveLocalCache_({ campaigns: AppState.campaigns, templates: AppState.templates });
    renderSummary_();
    renderCampaignList_();
  } catch (err) {
    showToast_(err.message, 'error');
  } finally {
    AppState.isLoading = false;
  }
}

async function handleCampaignSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);

  const payload = {
    nama_kampanye: String(formData.get('nama_kampanye') || '').trim(),
    produk: String(formData.get('produk') || '').trim(),
    target_audiens: String(formData.get('target_audiens') || '').trim(),
    format_rasio: String(formData.get('format_rasio') || '9:16').trim(),
    durasi_detik: Number(formData.get('durasi_detik') || 15),
    hook_naskah: String(formData.get('hook_naskah') || '').trim(),
    prompt_video: String(formData.get('prompt_video') || '').trim(),
    status_proses: String(formData.get('status_proses') || 'Draft').trim()
  };

  if (!payload.nama_kampanye) {
    showToast_('Nama kampanye wajib diisi.', 'error');
    return;
  }

  try {
    await apiPost('saveCampaign', payload);
    form.reset();
    showToast_('Kampanye berhasil disimpan ke Google Sheets.', 'success');
    await loadDashboardData(true);
  } catch (err) {
    showToast_(err.message, 'error');
  }
}

function initAiSetupIfPresent_() {
  const aiHost = document.getElementById('ai-setup-container');
  if (aiHost && window.AiSetup && typeof window.AiSetup.mount === 'function') {
    window.AiSetup.mount(aiHost, {
      apiGet,
      apiPost,
      notify: showToast_
    });
  }
}

function registerServiceWorkerIfPresent_() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const campaignForm = document.getElementById('campaign-form');
  if (campaignForm) {
    campaignForm.addEventListener('submit', handleCampaignSubmit);
  }

  const refreshBtn = document.getElementById('refresh-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => loadDashboardData(true));
  }

  initAiSetupIfPresent_();
  registerServiceWorkerIfPresent_();
  loadDashboardData(false);
});

window.AppApi = {
  config: API_CONFIG,
  apiGet,
  apiPost,
  loadDashboardData
};
