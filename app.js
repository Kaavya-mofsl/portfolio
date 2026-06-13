/* ============================================
   FOLIO — Portfolio Tracker App Logic
   ============================================ */

'use strict';

// ====================================================
// DATA STORE — LocalStorage-backed
// ====================================================
const Store = {
  KEY_INVESTMENTS:  'folio_investments',
  KEY_REMINDERS:    'folio_reminders',
  KEY_HISTORY:      'folio_history',
  KEY_LIABILITIES:  'folio_liabilities',

  get investments() { return JSON.parse(localStorage.getItem(this.KEY_INVESTMENTS)  || '[]'); },
  set investments(d) { localStorage.setItem(this.KEY_INVESTMENTS,  JSON.stringify(d)); },
  get reminders()   { return JSON.parse(localStorage.getItem(this.KEY_REMINDERS)    || '[]'); },
  set reminders(d)  { localStorage.setItem(this.KEY_REMINDERS,     JSON.stringify(d)); },
  get history()     { return JSON.parse(localStorage.getItem(this.KEY_HISTORY)      || '[]'); },
  set history(d)    { localStorage.setItem(this.KEY_HISTORY,        JSON.stringify(d)); },
  get liabilities() { return JSON.parse(localStorage.getItem(this.KEY_LIABILITIES)  || '[]'); },
  set liabilities(d){ localStorage.setItem(this.KEY_LIABILITIES,   JSON.stringify(d)); },

  addInvestment(inv) {
    const list = this.investments;
    list.push(inv);
    this.investments = list;
    this._snapshotHistory();
  },
  updateInvestment(id, updates) {
    const list = this.investments.map(i => i.id === id ? { ...i, ...updates } : i);
    this.investments = list;
    this._snapshotHistory();
  },
  deleteInvestment(id) {
    this.investments = this.investments.filter(i => i.id !== id);
    this._snapshotHistory();
  },
  addReminder(r) {
    const list = this.reminders;
    list.push(r);
    this.reminders = list;
  },
  deleteReminder(id) {
    this.reminders = this.reminders.filter(r => r.id !== id);
  },
  addLiability(l) {
    const list = this.liabilities;
    list.push(l);
    this.liabilities = list;
  },
  deleteLiability(id) {
    this.liabilities = this.liabilities.filter(l => l.id !== id);
  },

  _snapshotHistory() {
    const invs  = this.investments;
    const total = invs.reduce((s, i) => s + i.currentValue, 0);
    const hist  = this.history;
    const today = localDateStr(new Date()); // use local date, not UTC
    const last  = hist[hist.length - 1];
    if (last && last.date === today) {
      hist[hist.length - 1] = { date: today, value: total };
    } else {
      hist.push({ date: today, value: total });
    }
    this.history = hist;
  }
};

// ====================================================
// ATTACHMENT STORE — localStorage-backed (file:// compatible)
// ====================================================
const AttachmentStore = (() => {
  const KEY_PREFIX = 'folio_att_';

  /**
   * Read a File/Blob as a base64 data URL.
   */
  function _toDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload  = e => resolve(e.target.result);
      reader.onerror = e => reject(e.target.error);
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Save a file blob together with its metadata.
   * Stored value: JSON { id, name, size, mimeType, invId, dataUrl }
   */
  async function save(id, blob, meta) {
    const dataUrl = await _toDataUrl(blob);
    const record  = { id, dataUrl, ...meta };
    localStorage.setItem(KEY_PREFIX + id, JSON.stringify(record));
  }

  /**
   * Retrieve a stored record by id.
   * Returns the parsed object (with a `dataUrl` field) or undefined.
   */
  async function load(id) {
    const raw = localStorage.getItem(KEY_PREFIX + id);
    return raw ? JSON.parse(raw) : undefined;
  }

  /**
   * Delete a stored record by id.
   */
  async function remove(id) {
    localStorage.removeItem(KEY_PREFIX + id);
  }

  return { save, load, remove };
})();

// ====================================================
// HELPERS
// ====================================================
const fmt = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pct = (n) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

const TYPE_META = {
  'stocks':       { label: 'Stocks',          emoji: '📈', color: 'var(--info)'    },
  'mutual-funds': { label: 'Mutual Funds',    emoji: '💼', color: 'var(--purple)'  },
  'crypto':       { label: 'Crypto',          emoji: '₿',  color: 'var(--accent)'  },
  'fd':           { label: 'FD / Bonds',      emoji: '🏦', color: 'var(--gain)'    },
  'real-estate':  { label: 'Real Estate',     emoji: '🏠', color: '#38d9d9'        },
  'gold':         { label: 'Gold',            emoji: '🥇', color: '#ffd700'        },
  'insurance':    { label: 'Insurance',       emoji: '🛡️', color: '#fb923c'        },
  'epf-ppf-nps':  { label: 'EPF / PPF / NPS', emoji: '🏛️', color: '#4ade80'        },
  'esops':        { label: 'ESOPs / RSUs',    emoji: '💎', color: '#c084fc'        },
};

const CHART_COLORS = [
  'var(--c1)', 'var(--c2)', 'var(--c3)',
  'var(--c4)', 'var(--c5)', 'var(--c6)',
  '#fb923c',  '#4ade80',   '#c084fc',
];

function resolveVar(v) {
  if (!v.startsWith('var(')) return v;
  return getComputedStyle(document.documentElement).getPropertyValue(v.replace('var(','').replace(')','').trim()).trim();
}

function resolvedColors() {
  return CHART_COLORS.map(resolveVar);
}

// Returns a local-timezone YYYY-MM-DD string (toISOString() gives UTC which can be off by a day)
function localDateStr(d) {
  return d.getFullYear() + '-'
    + String(d.getMonth() + 1).padStart(2, '0') + '-'
    + String(d.getDate()).padStart(2, '0');
}

function getDaysUntil(dateStr) {
  const today = new Date(); today.setHours(0,0,0,0);
  const d = new Date(dateStr + 'T00:00:00');
  return Math.round((d - today) / 86400000);
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

// ====================================================
// FILE ATTACHMENT STAGING
// ====================================================
// Staged files waiting to be committed when the form submits.
// Each entry: { stagingId, file, name, size, type }
// existingAttachments: already-saved refs for an investment being edited
let _stagedFiles       = [];   // new files chosen in current modal session
let _existingAttRefs   = [];   // refs already on the investment (edit mode)
let _removedAttIds     = [];   // IDs of existing attachments user deleted
let _dropZoneInited    = false; // prevents listener stacking on repeated modal opens

function fmtBytes(b) {
  if (b < 1024)       return b + ' B';
  if (b < 1024*1024)  return (b/1024).toFixed(1) + ' KB';
  return (b/1024/1024).toFixed(1) + ' MB';
}

function attIcon(type) {
  if (type === 'application/pdf') return '📄';
  if (type.startsWith('image/'))  return '🖼️';
  return '📎';
}

function resetAttachmentState() {
  _stagedFiles     = [];
  _existingAttRefs = [];
  _removedAttIds   = [];
  const list = document.getElementById('attachment-preview-list');
  if (list) list.innerHTML = '';
}

function renderAttachmentPreviews() {
  const list = document.getElementById('attachment-preview-list');
  if (!list) return;
  list.innerHTML = '';

  // Existing saved attachments
  _existingAttRefs.forEach(ref => {
    if (_removedAttIds.includes(ref.id)) return;
    const item = document.createElement('div');
    item.className = 'attachment-preview-item';
    item.innerHTML = `
      <span class="att-icon">${attIcon(ref.mimeType)}</span>
      <span class="att-name">${ref.name}</span>
      <span class="att-size">${fmtBytes(ref.size)}</span>
      <button type="button" class="att-remove" title="Remove" onclick="removeExistingAtt('${ref.id}')">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>`;
    list.appendChild(item);
  });

  // Newly staged files
  _stagedFiles.forEach(sf => {
    const item = document.createElement('div');
    item.className = 'attachment-preview-item';
    item.innerHTML = `
      <span class="att-icon">${attIcon(sf.file.type)}</span>
      <span class="att-name">${sf.name}</span>
      <span class="att-size">${fmtBytes(sf.size)}</span>
      <button type="button" class="att-remove" title="Remove" onclick="removeStagedAtt('${sf.stagingId}')">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>`;
    list.appendChild(item);
  });
}

function handleFileSelect(event) {
  const files = Array.from(event.target.files || []);
  files.forEach(f => {
    // 50 MB per file guard
    if (f.size > 50 * 1024 * 1024) {
      showToast(`⚠️ "${f.name}" is too large (max 50 MB)`);
      return;
    }
    _stagedFiles.push({ stagingId: uid(), file: f, name: f.name, size: f.size, type: f.type });
  });
  event.target.value = '';   // allow re-selecting the same file
  renderAttachmentPreviews();
}

function removeStagedAtt(stagingId) {
  _stagedFiles = _stagedFiles.filter(s => s.stagingId !== stagingId);
  renderAttachmentPreviews();
}

function removeExistingAtt(attId) {
  _removedAttIds.push(attId);
  renderAttachmentPreviews();
}

async function commitAttachments(invId) {
  // Delete removed existing ones
  for (const attId of _removedAttIds) {
    await AttachmentStore.remove(attId).catch(() => {});
  }

  // Save new staged files and return their refs
  const newRefs = [];
  for (const sf of _stagedFiles) {
    const id = uid();
    try {
      await AttachmentStore.save(id, sf.file, { name: sf.name, size: sf.size, mimeType: sf.file.type, invId });
      newRefs.push({ id, name: sf.name, size: sf.size, mimeType: sf.file.type });
    } catch (err) {
      // QuotaExceededError — localStorage.setItem throws this when storage is full
      if (err.name === 'QuotaExceededError' || (err.message && err.message.includes('quota'))) {
        showToast('💾 Storage full — try compressing the file or removing old attachments.');
      } else {
        showToast('⚠️ Failed to save "' + sf.name + '": ' + err.message);
      }
    }
  }
  return newRefs;
}

/**
 * Convert a base64 data URL to a Blob.
 * Using Blob URLs (blob:) instead of data: URLs because Chrome 60+ blocks
 * navigation to data: URLs in new tabs as a security measure.
 */
function _dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function openAttachment(attId, name, mimeType) {
  try {
    const record = await AttachmentStore.load(attId);
    if (!record) { showToast('⚠️ File not found in storage'); return; }

    // Convert data URL → Blob → blob URL so Chrome will open it in a new tab
    const blob    = _dataUrlToBlob(record.dataUrl);
    const blobUrl = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.style.cssText = 'position:fixed;display:none';
    document.body.appendChild(a);
    a.href = blobUrl;

    if (mimeType === 'application/pdf' || mimeType.startsWith('image/')) {
      // Open in new tab (blob URLs are allowed; data: URLs are blocked by Chrome)
      a.target = '_blank';
      a.rel    = 'noopener';
    } else {
      // Force download for other file types
      a.download = name;
    }
    a.click();
    document.body.removeChild(a);

    // Release the blob URL after a generous delay
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
  } catch (e) {
    showToast('⚠️ Could not open file: ' + e.message);
  }
}

// Drag-and-drop wiring — called once at init (flag prevents listener stacking)
function initDropZone() {
  if (_dropZoneInited) return;   // guard: only register listeners once
  const zone = document.getElementById('file-drop-zone');
  if (!zone) return;
  _dropZoneInited = true;
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', ()  => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    const files = Array.from(e.dataTransfer.files);
    files.forEach(f => {
      if (f.size > 50 * 1024 * 1024) { showToast(`⚠️ "${f.name}" exceeds 50 MB`); return; }
      _stagedFiles.push({ stagingId: uid(), file: f, name: f.name, size: f.size, type: f.type });
    });
    renderAttachmentPreviews();
  });
}

// Used by "Add Investment" buttons — ensures a clean slate before opening the modal.
// editInvestment() sets its own state before calling openModal, so it does NOT use this.
function openAddInvestmentModal() {
  resetAttachmentState();
  openModal('add-investment-modal');
}

// ====================================================
// TICKER AUTOCOMPLETE (investment modal)
// ====================================================
function initTickerAutocomplete() {
  const input = document.getElementById('inv-ticker');
  const drop  = document.getElementById('inv-ticker-drop');
  if (!input || !drop) return;

  let activeIdx = -1;

  function getItems() { return drop.querySelectorAll('.folio-ticker-item'); }

  function closeDrop() {
    drop.innerHTML = '';
    drop.classList.add('hidden');
    activeIdx = -1;
  }

  function selectItem(ticker) {
    input.value = ticker;
    closeDrop();
  }

  input.addEventListener('input', function() {
    const q = input.value.trim().toUpperCase();
    if (!q) { closeDrop(); return; }

    // Match the base symbol (sans .NS) against the query so "TCS" finds "TCS.NS"
    const matches = FOLIO_TICKERS.filter(item => {
      const base = item.t.split('.')[0].replace('-USD', '').replace('=F', '');
      return base.startsWith(q) || item.t.startsWith(q) || item.n.toUpperCase().includes(q);
    }).slice(0, 8);

    if (!matches.length) { closeDrop(); return; }

    drop.innerHTML = '';
    matches.forEach(item => {
      const div = document.createElement('div');
      div.className = 'folio-ticker-item';
      div.innerHTML = `<span class="folio-ticker-sym">${item.t}</span><span class="folio-ticker-name">${item.n}</span>`;
      div.addEventListener('mousedown', e => { e.preventDefault(); selectItem(item.t); });
      drop.appendChild(div);
    });

    drop.classList.remove('hidden');
    activeIdx = -1;
  });

  input.addEventListener('keydown', function(e) {
    const items = getItems();
    if (!items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.min(activeIdx + 1, items.length - 1);
      items.forEach((el, i) => el.classList.toggle('active', i === activeIdx));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.max(activeIdx - 1, 0);
      items.forEach((el, i) => el.classList.toggle('active', i === activeIdx));
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault();
      const active = items[activeIdx];
      if (active) active.dispatchEvent(new MouseEvent('mousedown'));
    } else if (e.key === 'Escape') {
      closeDrop();
    }
  });

  input.addEventListener('blur', () => setTimeout(closeDrop, 150));
}

// ====================================================

// CHARTS — Chart.js instances
// ====================================================
let lineChart, donutChart, barChart, monthlyChart, sipChart;
const CHART_DEFAULTS = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 600, easing: 'easeOutQuart' },
};

function chartFont() {
  return { family: 'Outfit, sans-serif', size: 12 };
}

function initLineChart() {
  const ctx = document.getElementById('portfolio-line-chart').getContext('2d');
  const colors = resolvedColors();

  const gradient = ctx.createLinearGradient(0, 0, 0, 220);
  gradient.addColorStop(0, 'rgba(245,166,35,0.25)');
  gradient.addColorStop(1, 'rgba(245,166,35,0)');

  lineChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Portfolio Value',
        data: [],
        borderColor: colors[0] || '#f5a623',
        backgroundColor: gradient,
        borderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: colors[0] || '#f5a623',
        tension: 0.4,
        fill: true,
      }]
    },
    options: {
      ...CHART_DEFAULTS,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1a1e35',
          borderColor: '#2a2f50',
          borderWidth: 1,
          titleFont: chartFont(),
          bodyFont: { ...chartFont(), family: 'JetBrains Mono, monospace' },
          callbacks: {
            label: (ctx) => ' ' + fmt(ctx.parsed.y),
          }
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: { color: '#545a7a', font: chartFont() }
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: {
            color: '#545a7a',
            font: { family: 'JetBrains Mono, monospace', size: 11 },
            callback: (v) => '₹' + (v >= 1e6 ? (v/1e6).toFixed(1)+'L' : v >= 1000 ? (v/1000).toFixed(0)+'K' : v)
          }
        }
      }
    }
  });
}

function initDonutChart() {
  const ctx = document.getElementById('allocation-donut-chart').getContext('2d');
  const colors = resolvedColors();

  donutChart = new Chart(ctx, {
    type: 'doughnut',
    data: { labels: [], datasets: [{ data: [], backgroundColor: colors, borderWidth: 0, hoverOffset: 8 }] },
    options: {
      ...CHART_DEFAULTS,
      cutout: '70%',
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1a1e35',
          borderColor: '#2a2f50',
          borderWidth: 1,
          callbacks: {
            label: (ctx) => {
              const total = ctx.dataset.data.reduce((a,b) => a+b, 0);
              const share = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : '0.0';
              return ' ' + fmt(ctx.parsed) + ' (' + share + '%)';
            }
          }
        }
      }
    }
  });
}

function initBarChart() {
  const ctx = document.getElementById('gains-bar-chart').getContext('2d');

  barChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: [],
      datasets: [{
        label: 'P&L',
        data: [],
        backgroundColor: [],
        borderRadius: 6,
        borderSkipped: false,
      }]
    },
    options: {
      ...CHART_DEFAULTS,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1a1e35',
          borderColor: '#2a2f50',
          borderWidth: 1,
          callbacks: { label: (ctx) => ' ' + fmt(ctx.parsed.y) }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#545a7a', font: chartFont(), maxRotation: 35 }
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: {
            color: '#545a7a',
            font: { family: 'JetBrains Mono, monospace', size: 11 },
            callback: (v) => {
              const sign = v < 0 ? '-' : '';
              const abs  = Math.abs(v);
              return sign + '₹' + (abs >= 1000 ? (abs / 1000).toFixed(0) + 'K' : abs);
            }
          }
        }
      }
    }
  });
}

function initMonthlyChart() {
  const ctx = document.getElementById('monthly-comparison-chart').getContext('2d');
  const colors = resolvedColors();

  monthlyChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: [],
      datasets: [
        { label: 'Invested', data: [], backgroundColor: colors[1] + '99', borderRadius: 4 },
        { label: 'Current Value', data: [], backgroundColor: colors[2] + '99', borderRadius: 4 },
      ]
    },
    options: {
      ...CHART_DEFAULTS,
      plugins: {
        legend: {
          labels: { color: '#8a90b4', font: chartFont(), boxWidth: 10, borderRadius: 3 }
        },
        tooltip: {
          backgroundColor: '#1a1e35',
          borderColor: '#2a2f50',
          borderWidth: 1,
          callbacks: { label: (ctx) => ' ' + fmt(ctx.parsed.y) }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#545a7a', font: chartFont() }
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: {
            color: '#545a7a',
            font: { family: 'JetBrains Mono, monospace', size: 11 },
            callback: (v) => '₹' + (v >= 1000 ? (v/1000).toFixed(0)+'K' : v)
          }
        }
      }
    }
  });
}

function initSipChart() {
  const ctx = document.getElementById('sip-projection-chart').getContext('2d');
  const colors = resolvedColors();

  sipChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: 'Invested Amount',
          data: [],
          borderColor: colors[1] || '#6ea7ff',
          backgroundColor: 'rgba(110,167,255,0.08)',
          borderWidth: 2,
          tension: 0.1,
          fill: true,
          pointRadius: 2,
        },
        {
          label: 'Projected Value',
          data: [],
          borderColor: colors[2] || '#22d47b',
          backgroundColor: 'rgba(34,212,123,0.08)',
          borderWidth: 2,
          tension: 0.4,
          fill: true,
          pointRadius: 2,
        }
      ]
    },
    options: {
      ...CHART_DEFAULTS,
      plugins: {
        legend: {
          labels: { color: '#8a90b4', font: chartFont(), boxWidth: 10 }
        },
        tooltip: {
          backgroundColor: '#1a1e35',
          borderColor: '#2a2f50',
          borderWidth: 1,
          callbacks: { label: (ctx) => ' ' + fmt(ctx.parsed.y) }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#545a7a', font: chartFont() }
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: {
            color: '#545a7a',
            font: { family: 'JetBrains Mono, monospace', size: 11 },
            callback: (v) => '₹' + (v >= 1e5 ? (v/1e5).toFixed(1)+'L' : v >= 1000 ? (v/1000).toFixed(0)+'K' : v)
          }
        }
      }
    }
  });

  // Bind SIP inputs
  ['sip-monthly','sip-rate','sip-years'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateSipChart);
  });

  updateSipChart();
}

function updateSipChart() {
  const monthly = parseFloat(document.getElementById('sip-monthly').value) || 10000;
  const rate    = parseFloat(document.getElementById('sip-rate').value) / 100 / 12 || 0.01;
  const years   = parseInt(document.getElementById('sip-years').value) || 10;
  const months  = years * 12;

  const labels   = [];
  const invested = [];
  const projected = [];

  for (let m = 1; m <= months; m++) {
    if (m % 12 === 0) {
      const yr = m / 12;
      labels.push(`Year ${yr}`);
      invested.push(monthly * m);
      const fv = monthly * ((Math.pow(1 + rate, m) - 1) / rate) * (1 + rate);
      projected.push(Math.round(fv));
    }
  }

  sipChart.data.labels = labels;
  sipChart.data.datasets[0].data = invested;
  sipChart.data.datasets[1].data = projected;
  sipChart.update();
}

// ====================================================
// RENDER FUNCTIONS
// ====================================================
function renderKPIs() {
  const invs = Store.investments;
  const isEmpty = invs.length === 0;

  const totalCurrent  = invs.reduce((s,i) => s + i.currentValue, 0);
  const totalInvested = invs.reduce((s,i) => s + i.investedAmount, 0);
  const totalGain     = totalCurrent - totalInvested;
  const gainPct       = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

  document.getElementById('kpi-total-value').textContent    = isEmpty ? '—' : fmt(totalCurrent);
  document.getElementById('kpi-invested-value').textContent = isEmpty ? '—' : fmt(totalInvested);
  document.getElementById('kpi-gain-value').textContent     = isEmpty ? '—' : fmt(Math.abs(totalGain));

  const totalChangeEl = document.getElementById('kpi-total-change');
  const gainChangeEl  = document.getElementById('kpi-gain-change');

  if (isEmpty) {
    totalChangeEl.querySelector('span').textContent = 'Add investments to begin';
    totalChangeEl.className = 'kpi-change';
    gainChangeEl.querySelector('span').textContent  = 'No data yet';
    gainChangeEl.className = 'kpi-change';
  } else {
    totalChangeEl.querySelector('span').textContent = pct(gainPct);
    const isGain = gainPct >= 0;
    totalChangeEl.className = 'kpi-change ' + (isGain ? 'positive' : 'negative');
    const poly = totalChangeEl.querySelector('svg polyline');
    if (poly) poly.setAttribute('points', isGain ? '18 15 12 9 6 15' : '6 9 12 15 18 9');

    gainChangeEl.querySelector('span').textContent = (totalGain >= 0 ? '+' : '') + fmt(Math.abs(totalGain)) + (totalGain >= 0 ? ' profit' : ' loss');
    gainChangeEl.className = 'kpi-change ' + (totalGain >= 0 ? 'positive' : 'negative');
  }

  const cats = new Set(invs.map(i => i.type)).size;
  document.getElementById('kpi-assets-value').textContent = invs.length;
  document.getElementById('kpi-assets-value').closest('.kpi-card').querySelector('.kpi-sub').textContent =
    isEmpty ? 'Add your first investment' : `across ${cats} categor${cats === 1 ? 'y' : 'ies'}`;
}

function renderLineChart(range) {
  let hist = Store.history;
  const now = new Date();

  const rangeDays = { '1m': 30, '3m': 90, '6m': 180, '1y': 365 };
  const days = rangeDays[range] || 30;
  const cutoff = localDateStr(new Date(now - days * 86400000));

  let filtered = hist.filter(h => h.date >= cutoff);

  // If no history, generate synthetic from investments
  if (filtered.length === 0) {
    const invs = Store.investments;
    if (invs.length === 0) {
      lineChart.data.labels = [];
      lineChart.data.datasets[0].data = [];
      lineChart.update();
      return;
    }
    // Build synthetic history using purchase dates
    const pts = {};
    invs.forEach(inv => {
      const d = new Date(inv.purchaseDate);
      const end = new Date();
      while (d <= end) {
        const key = localDateStr(d);
        pts[key] = (pts[key] || 0) + inv.investedAmount;
        d.setDate(d.getDate() + 1);
      }
    });
    // Trim to range
    Object.keys(pts).sort().filter(k => k >= cutoff).forEach(k => {
      filtered.push({ date: k, value: pts[k] });
    });
    // Use current values for the last point
    const total = invs.reduce((s,i) => s + i.currentValue, 0);
    if (filtered.length > 0) filtered[filtered.length-1].value = total;
  }

  // Reduce to at most 30 points for readability
  const step = Math.max(1, Math.floor(filtered.length / 30));
  const reduced = filtered.filter((_, i) => i % step === 0 || i === filtered.length - 1);

  lineChart.data.labels = reduced.map(h => {
    const d = new Date(h.date + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  });
  lineChart.data.datasets[0].data = reduced.map(h => h.value);
  lineChart.update();
}

function renderDonutChart() {
  const invs = Store.investments;
  const byType = {};
  invs.forEach(i => {
    byType[i.type] = (byType[i.type] || 0) + i.currentValue;
  });

  const labels = Object.keys(byType).map(t => TYPE_META[t]?.label || t);
  const data   = Object.values(byType);
  const colors = resolvedColors();

  donutChart.data.labels = labels;
  donutChart.data.datasets[0].data = data;
  donutChart.data.datasets[0].backgroundColor = colors.slice(0, labels.length);
  donutChart.update();

  // Legend
  const legend = document.getElementById('donut-legend');
  const total = data.reduce((a,b) => a+b, 0);
  legend.innerHTML = '';
  labels.forEach((label, i) => {
    const p = total > 0 ? ((data[i] / total) * 100).toFixed(1) : '0.0';
    legend.innerHTML += `
      <div class="legend-item">
        <div class="legend-dot" style="background:${colors[i]};"></div>
        <span>${label}</span>
        <span class="legend-pct">${p}%</span>
      </div>`;
  });
}

function renderTopHoldings() {
  const invs = Store.investments
    .slice()
    .sort((a,b) => b.currentValue - a.currentValue)
    .slice(0, 5);

  const container = document.getElementById('top-holdings-list');
  if (!invs.length) {
    container.innerHTML = `<div class="empty-state">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><path d="M3 3h18v18H3zM3 9h18M9 21V9"/></svg>
      <p>No investments yet. Add your first one!</p>
    </div>`;
    return;
  }

  const maxVal = invs[0]?.currentValue || 1;
  container.innerHTML = invs.map(inv => {
    const meta = TYPE_META[inv.type] || {};
    const pnl  = inv.currentValue - inv.investedAmount;
    const pnlPct = inv.investedAmount > 0 ? (pnl / inv.investedAmount * 100) : 0;
    const barW  = Math.round((inv.currentValue / maxVal) * 100);
    const color = meta.color || '#f5a623';
    return `
      <div class="holding-row">
        <div class="holding-icon" style="background:${color}22;">${meta.emoji || '📊'}</div>
        <div class="holding-name">
          <strong>${inv.name}</strong>
          <span>${meta.label || inv.type}</span>
        </div>
        <div class="holding-bar-wrap">
          <div class="holding-bar">
            <div class="holding-bar-fill" style="width:${barW}%; background:${color};"></div>
          </div>
        </div>
        <div class="holding-value">
          <strong>${fmt(inv.currentValue)}</strong>
          <span class="${pnl >= 0 ? 'gain' : 'loss'}">${pnl >= 0 ? '+' : ''}${fmt(Math.abs(pnl))} (${pct(pnlPct)})</span>
        </div>
      </div>`;
  }).join('');
}

function renderInvestmentsTable(filter = 'all') {
  const invs = Store.investments.filter(i => filter === 'all' || i.type === filter);
  const tbody = document.getElementById('investments-tbody');

  if (!invs.length) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="7">
      <div class="empty-state">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><path d="M3 3h18v18H3zM3 9h18M9 21V9"/></svg>
        <p>No investments${filter !== 'all' ? ' in this category' : ''}. Click "Add Investment" to get started.</p>
      </div>
    </td></tr>`;
    return;
  }

  tbody.innerHTML = invs.map(inv => {
    const meta   = TYPE_META[inv.type] || {};
    const pnl    = inv.currentValue - inv.investedAmount;
    const pnlPct = inv.investedAmount > 0 ? (pnl / inv.investedAmount * 100) : 0;
    const isGain = pnl >= 0;

    const atts = inv.attachments || [];
    const attChips = atts.length
      ? `<div class="att-chip-list">${atts.map(a =>
          `<span class="att-chip" title="${a.name}" onclick="openAttachment('${a.id}','${a.name.replace(/'/g, "\\'")}','${a.mimeType}')">${attIcon(a.mimeType)} ${a.name}</span>`
        ).join('')}</div>`
      : '';

    // Live price badge — shown under name when lastLivePrice is stored
    const livePriceLine = (() => {
      if (!inv.ticker) return '';
      const sym = inv.ticker;
      if (inv.lastLivePrice && inv.lastLivePrice > 0) {
        const p = inv.lastLivePrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return `<div style="margin-top:3px; display:flex; align-items:center; gap:5px;">
          <span style="font-family:'JetBrains Mono',monospace; font-size:0.68rem; color:var(--text-muted); letter-spacing:0.02em;">${sym}</span>
          <span style="font-family:'JetBrains Mono',monospace; font-size:0.72rem; color:var(--success); font-weight:600;">₹${p}</span>
          <span style="font-size:0.60rem; background:rgba(34,212,123,0.12); color:var(--success); padding:1px 5px; border-radius:4px; font-weight:600; letter-spacing:0.04em;">LIVE</span>
        </div>`;
      }
      return `<div style="margin-top:3px;">
        <span style="font-family:'JetBrains Mono',monospace; font-size:0.68rem; color:var(--text-muted); letter-spacing:0.02em;">${sym}</span>
      </div>`;
    })();

    return `
      <tr data-id="${inv.id}">
        <td>
          <div style="display:flex; align-items:center; gap:10px;">
            <span style="font-size:1.1rem;">${meta.emoji || '📊'}</span>
            <div>
              <div style="font-weight:600;">${inv.name}</div>
              <div style="font-size:0.72rem; color:var(--text-muted);">${inv.sector || '—'}</div>
              ${livePriceLine}
              ${attChips}
            </div>
          </div>
        </td>
        <td><span class="type-badge ${inv.type}">${meta.label || inv.type}</span></td>
        <td class="mono">${fmt(inv.investedAmount)}</td>
        <td class="mono">${fmt(inv.currentValue)}</td>
        <td class="${isGain ? 'pnl-positive' : 'pnl-negative'}">${isGain ? '+' : ''}${fmt(Math.abs(pnl))}</td>
        <td class="${isGain ? 'pnl-positive' : 'pnl-negative'}">${pct(pnlPct)}</td>
        <td>
          <div class="action-btns">
            <button class="btn-icon" onclick="editInvestment('${inv.id}')" aria-label="Edit ${inv.name}" title="Edit">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn-icon delete" onclick="deleteInvestment('${inv.id}')" aria-label="Delete ${inv.name}" title="Delete">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
            </button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

function renderBarChart() {
  const invs = Store.investments;
  const labels = invs.map(i => i.name.length > 10 ? i.name.slice(0,10)+'…' : i.name);
  const data   = invs.map(i => i.currentValue - i.investedAmount);
  const colors = data.map(v => v >= 0 ? 'rgba(34,212,123,0.7)' : 'rgba(242,90,90,0.7)');

  barChart.data.labels = labels;
  barChart.data.datasets[0].data   = data;
  barChart.data.datasets[0].backgroundColor = colors;
  barChart.update();
}

function renderMonthlyChart() {
  const invs = Store.investments;
  const byMonth = {};

  invs.forEach(inv => {
    const d = new Date(inv.purchaseDate + 'T00:00:00');
    const key = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    if (!byMonth[key]) byMonth[key] = { invested: 0, current: 0, order: d.getTime() };
    byMonth[key].invested += inv.investedAmount;
    byMonth[key].current  += inv.currentValue;
  });

  const entries = Object.entries(byMonth).sort((a,b) => a[1].order - b[1].order).slice(-12);

  monthlyChart.data.labels = entries.map(e => e[0]);
  monthlyChart.data.datasets[0].data = entries.map(e => e[1].invested);
  monthlyChart.data.datasets[1].data = entries.map(e => e[1].current);
  monthlyChart.update();
}

function renderSectorHeatmap() {
  const invs = Store.investments;
  const heatmap = document.getElementById('sector-heatmap');

  if (!invs.length) {
    heatmap.innerHTML = '<div class="empty-state"><p>Add investments to see sector distribution</p></div>';
    return;
  }

  const bySector = {};
  invs.forEach(i => {
    const sector = i.sector || i.type;
    if (!bySector[sector]) bySector[sector] = { value: 0, pnl: 0, invested: 0 };
    bySector[sector].value    += i.currentValue;
    bySector[sector].pnl      += (i.currentValue - i.investedAmount);
    bySector[sector].invested += i.investedAmount;
  });

  const total  = Object.values(bySector).reduce((s,v) => s + v.value, 0);
  const colors = resolvedColors();

  const cells = Object.entries(bySector)
    .sort((a,b) => b[1].value - a[1].value)
    .map(([name, val], i) => {
      // P&L% = sector P&L ÷ sector invested (not ÷ total portfolio)
      const pnlPct = val.invested > 0
        ? (val.pnl >= 0 ? '+' : '') + (val.pnl / val.invested * 100).toFixed(1) + '%'
        : '0.0%';
      const pct2   = total > 0 ? (val.value / total * 100).toFixed(1) : 0;
      const bg     = val.pnl >= 0 ? 'rgba(34,212,123,0.15)' : 'rgba(242,90,90,0.12)';
      const col    = val.pnl >= 0 ? 'var(--gain)' : 'var(--loss)';
      return `
        <div class="heatmap-cell" style="background:${bg}; border: 1px solid ${col}22;" title="${name}: ${fmt(val.value)}">
          <span class="hm-name" style="color:${col};">${name}</span>
          <span class="hm-pct" style="color:${col};">${pct2}% | ${pnlPct}</span>
        </div>`;
    }).join('');

  heatmap.innerHTML = `<div class="heatmap-grid">${cells}</div>`;
}

function renderReminders() {
  const reminders = Store.reminders;
  const badge = document.getElementById('reminder-badge');
  const grid  = document.getElementById('reminders-grid');

  // Count upcoming (within 7 days)
  const urgent = reminders.filter(r => {
    const d = getDaysUntil(r.date);
    return d >= 0 && d <= 7;
  }).length;

  badge.textContent = urgent > 0 ? urgent : '';
  badge.dataset.count = urgent;

  if (!reminders.length) {
    grid.innerHTML = `<div class="empty-state">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
      <p>No reminders yet. Add your first one!</p>
    </div>`;
    return;
  }

  const sorted = reminders.slice().sort((a,b) => a.date.localeCompare(b.date));

  grid.innerHTML = sorted.map(r => {
    const days = getDaysUntil(r.date);
    let countdownClass = 'future';
    let countdownText  = `In ${days} days`;

    if (days < 0) {
      countdownClass = 'overdue';
      countdownText  = `Overdue by ${Math.abs(days)} day${Math.abs(days) !== 1 ? 's' : ''}`;
    } else if (days === 0) {
      countdownClass = 'urgent';
      countdownText  = 'Due Today!';
    } else if (days <= 3) {
      countdownClass = 'urgent';
      countdownText  = `${days} day${days !== 1 ? 's' : ''} left`;
    } else if (days <= 14) {
      countdownClass = 'upcoming';
      countdownText  = `In ${days} days`;
    }

    const typeLabels = { sip: 'SIP', rebalance: 'Rebalance', tax: 'Tax', custom: 'Custom' };

    return `
      <div class="reminder-card ${r.type}">
        <div class="reminder-top">
          <span class="reminder-type-badge">${typeLabels[r.type] || r.type}</span>
          <button class="btn-icon delete reminder-delete" onclick="deleteReminder('${r.id}')" aria-label="Delete reminder" title="Delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="reminder-title">${r.title}</div>
        <div class="reminder-date">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          ${new Date(r.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
        </div>
        <span class="reminder-countdown ${countdownClass}">${countdownText}</span>
        ${r.amount ? `<div class="reminder-amount">${fmt(r.amount)}</div>` : ''}
        ${r.notes ? `<div class="reminder-notes">${r.notes}</div>` : ''}
      </div>`;
  }).join('');
}



// ====================================================
// INVESTMENT CRUD (v2 — extended with SIP fields, ticker, attachments)
// ====================================================
async function submitInvestment(e) {
  e.preventDefault();
  const editId = document.getElementById('inv-edit-id').value;
  const isSip  = document.getElementById('inv-is-sip').value === 'yes';
  const invId  = editId || uid();

  // Commit attachments to localStorage first
  const newRefs  = await commitAttachments(invId);
  const keptRefs = _existingAttRefs.filter(r => !_removedAttIds.includes(r.id));
  const allRefs  = [...keptRefs, ...newRefs];

  const inv = {
    id:             invId,
    name:           document.getElementById('inv-name').value.trim(),
    type:           document.getElementById('inv-type').value,
    investedAmount: parseFloat(document.getElementById('inv-invested').value),
    currentValue:   parseFloat(document.getElementById('inv-current').value),
    purchaseDate:   document.getElementById('inv-date').value,
    sector:         document.getElementById('inv-sector').value.trim(),
    notes:          document.getElementById('inv-notes').value.trim(),
    ticker:         document.getElementById('inv-ticker').value.trim(),
    isSip,
    sipFreq:        isSip ? document.getElementById('inv-sip-freq').value  : null,
    sipAmount:      isSip ? parseFloat(document.getElementById('inv-sip-amount').value) || null : null,
    sipNextDate:    isSip ? document.getElementById('inv-sip-next').value  : null,
    attachments:    allRefs,   // lightweight refs only — blobs live in localStorage
    updatedAt:      new Date().toISOString(),
  };

  // Auto-manage a linked SIP reminder: create on first add, update on edit, remove if SIP turned off
  const linkedSipRem = Store.reminders.find(r => r.linkedInvId === invId && r.type === 'sip');
  if (isSip && inv.sipNextDate) {
    if (linkedSipRem) {
      // Update existing reminder in case date / amount changed
      Store.reminders = Store.reminders.map(r =>
        r.id === linkedSipRem.id
          ? { ...r, title: `SIP Due — ${inv.name}`, date: inv.sipNextDate, amount: inv.sipAmount, notes: `Recurring ${inv.sipFreq} SIP` }
          : r
      );
    } else {
      Store.addReminder({
        id: uid(), title: `SIP Due — ${inv.name}`, type: 'sip',
        date: inv.sipNextDate, amount: inv.sipAmount,
        notes: `Recurring ${inv.sipFreq} SIP`,
        linkedInvId: invId, createdAt: new Date().toISOString(),
      });
    }
  } else if (linkedSipRem) {
    // SIP was turned off or next date cleared — remove the stale reminder
    Store.deleteReminder(linkedSipRem.id);
  }

  if (editId) {
    Store.updateInvestment(editId, inv);
    showToast('✅ Investment updated');
  } else {
    inv.createdAt = new Date().toISOString();
    Store.addInvestment(inv);
    showToast('🎉 Investment added');
  }

  closeModal('add-investment-modal');
  renderAll();
}

function editInvestment(id) {
  const inv = Store.investments.find(i => i.id === id);
  if (!inv) return;

  resetAttachmentState();
  _existingAttRefs = inv.attachments || [];

  document.getElementById('inv-name').value       = inv.name;
  document.getElementById('inv-type').value       = inv.type;
  document.getElementById('inv-invested').value   = inv.investedAmount;
  document.getElementById('inv-current').value    = inv.currentValue;
  document.getElementById('inv-date').value       = inv.purchaseDate;
  document.getElementById('inv-sector').value     = inv.sector || '';
  document.getElementById('inv-notes').value      = inv.notes || '';
  document.getElementById('inv-ticker').value     = inv.ticker || '';
  document.getElementById('inv-is-sip').value     = inv.isSip ? 'yes' : 'no';
  document.getElementById('inv-edit-id').value    = id;
  document.getElementById('invest-submit-btn').textContent  = 'Update Investment';
  document.getElementById('modal-invest-title').textContent = 'Edit Investment';

  if (inv.isSip) {
    document.getElementById('inv-sip-freq').value   = inv.sipFreq    || 'monthly';
    document.getElementById('inv-sip-amount').value = inv.sipAmount  || '';
    document.getElementById('inv-sip-next').value   = inv.sipNextDate || '';
  }
  toggleSipFields();
  openModal('add-investment-modal');
  renderAttachmentPreviews();
}

async function deleteInvestment(id) {
  const inv = Store.investments.find(i => i.id === id);
  if (!inv) return;
  if (!confirm(`Delete "${inv.name}"?`)) return;
  // Purge all attachments from localStorage
  for (const ref of (inv.attachments || [])) {
    await AttachmentStore.remove(ref.id).catch(() => {});
  }
  Store.deleteInvestment(id);
  showToast('🗑️ Investment deleted');
  renderAll();
}

// ====================================================
// SIP TOGGLE
// ====================================================
function toggleSipFields() {
  const isSip = document.getElementById('inv-is-sip').value === 'yes';
  document.getElementById('sip-frequency-group').style.display = isSip ? 'flex' : 'none';
  document.getElementById('sip-amount-row').style.display      = isSip ? 'flex' : 'none';
}

// ====================================================
// REMINDER CRUD
// ====================================================
function submitReminder(e) {
  e.preventDefault();
  const r = {
    id:        uid(),
    title:     document.getElementById('rem-title').value.trim(),
    type:      document.getElementById('rem-type').value,
    date:      document.getElementById('rem-date').value,
    amount:    parseFloat(document.getElementById('rem-amount').value) || null,
    notes:     document.getElementById('rem-notes').value.trim(),
    createdAt: new Date().toISOString(),
  };
  Store.addReminder(r);
  showToast('🔔 Reminder set');
  closeModal('add-reminder-modal');
  renderReminders();
}

function deleteReminder(id) {
  Store.deleteReminder(id);
  showToast('🗑️ Reminder deleted');
  renderReminders();
}

// ====================================================
// LIABILITY CRUD
// ====================================================
function submitLiability(e) {
  e.preventDefault();
  const l = {
    id:          uid(),
    name:        document.getElementById('liab-name').value.trim(),
    type:        document.getElementById('liab-type').value.trim(),
    outstanding: parseFloat(document.getElementById('liab-total').value),
    emi:         parseFloat(document.getElementById('liab-emi').value) || null,
    rate:        parseFloat(document.getElementById('liab-rate').value) || null,
    endDate:     document.getElementById('liab-end').value || null,
    createdAt:   new Date().toISOString(),
  };
  Store.addLiability(l);
  showToast('📋 Liability added');
  closeModal('add-liability-modal');
  renderNetWorth();
}

function deleteLiability(id) {
  Store.deleteLiability(id);
  showToast('🗑️ Liability removed');
  renderNetWorth();
}

// ====================================================
// NET WORTH RENDER
// ====================================================
function renderNetWorth() {
  const invs  = Store.investments;
  const liabs = Store.liabilities;

  const totalAssets = invs.reduce((s,i) => s + i.currentValue, 0);
  const totalLiab   = liabs.reduce((s,l) => s + l.outstanding, 0);
  const netWorth    = totalAssets - totalLiab;

  document.getElementById('nw-assets').textContent = fmt(totalAssets);
  document.getElementById('nw-liab').textContent   = fmt(totalLiab);

  const nwEl = document.getElementById('nw-net');
  nwEl.textContent = fmt(Math.abs(netWorth));
  nwEl.className   = 'nw-val' + (netWorth < 0 ? ' negative' : '');

  renderLiabilities();
}

function renderLiabilities() {
  const liabs = Store.liabilities;
  const card  = document.getElementById('liabilities-card');
  const list  = document.getElementById('liabilities-list');

  if (!liabs.length) {
    card.style.display = 'none';
    list.innerHTML = '';
    return;
  }

  card.style.display = '';
  list.innerHTML = liabs.map(l => {
    const meta = [l.type];
    if (l.rate) meta.push(`${l.rate}% p.a.`);
    if (l.emi)  meta.push(`EMI ${fmt(l.emi)}`);
    return `
      <div class="liab-row" data-id="${l.id}">
        <div>
          <div class="liab-name">${l.name}</div>
          <div class="liab-type">${meta.join(' • ')}</div>
        </div>
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="liab-amount">${fmt(l.outstanding)}</span>
          <button class="btn-icon delete" onclick="deleteLiability('${l.id}')" aria-label="Delete ${l.name}" title="Delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          </button>
        </div>
      </div>`;
  }).join('');
}

// ====================================================
// CONSTANTS
// ====================================================
// Fallback USD → INR conversion rate for live-price updates.
// Update this periodically; to get the latest: google "1 USD to INR".
const USD_INR_RATE = 84;

// ====================================================
// TICKER AUTOCOMPLETE DATA
// NSE stocks use SYMBOL.NS format (Yahoo Finance requires this)
// Crypto / commodities / US stocks use their native Yahoo Finance symbol
// ====================================================
const FOLIO_TICKERS = [
  // ── Nifty 50 ────────────────────────────────────────────────────────
  { t:'ADANIENT.NS',   n:'Adani Enterprises' },
  { t:'ADANIPORTS.NS', n:'Adani Ports & SEZ' },
  { t:'APOLLOHOSP.NS', n:'Apollo Hospitals' },
  { t:'ASIANPAINT.NS', n:'Asian Paints' },
  { t:'AXISBANK.NS',   n:'Axis Bank' },
  { t:'BAJAJ-AUTO.NS', n:'Bajaj Auto' },
  { t:'BAJAJFINSV.NS', n:'Bajaj Finserv' },
  { t:'BAJFINANCE.NS', n:'Bajaj Finance' },
  { t:'BHARTIARTL.NS', n:'Bharti Airtel' },
  { t:'BPCL.NS',       n:'Bharat Petroleum' },
  { t:'BRITANNIA.NS',  n:'Britannia Industries' },
  { t:'CIPLA.NS',      n:'Cipla' },
  { t:'COALINDIA.NS',  n:'Coal India' },
  { t:'DIVISLAB.NS',   n:"Divi's Laboratories" },
  { t:'DRREDDY.NS',    n:"Dr. Reddy's Laboratories" },
  { t:'EICHERMOT.NS',  n:'Eicher Motors' },
  { t:'GRASIM.NS',     n:'Grasim Industries' },
  { t:'HCLTECH.NS',    n:'HCL Technologies' },
  { t:'HDFCBANK.NS',   n:'HDFC Bank' },
  { t:'HDFCLIFE.NS',   n:'HDFC Life Insurance' },
  { t:'HEROMOTOCO.NS', n:'Hero MotoCorp' },
  { t:'HINDALCO.NS',   n:'Hindalco Industries' },
  { t:'HINDUNILVR.NS', n:'Hindustan Unilever' },
  { t:'ICICIBANK.NS',  n:'ICICI Bank' },
  { t:'INDUSINDBK.NS', n:'IndusInd Bank' },
  { t:'INFY.NS',       n:'Infosys' },
  { t:'ITC.NS',        n:'ITC' },
  { t:'JSWSTEEL.NS',   n:'JSW Steel' },
  { t:'KOTAKBANK.NS',  n:'Kotak Mahindra Bank' },
  { t:'LT.NS',         n:'Larsen & Toubro' },
  { t:'M&M.NS',        n:'Mahindra & Mahindra' },
  { t:'MARUTI.NS',     n:'Maruti Suzuki' },
  { t:'NESTLEIND.NS',  n:'Nestlé India' },
  { t:'NTPC.NS',       n:'NTPC' },
  { t:'ONGC.NS',       n:'Oil & Natural Gas Corporation' },
  { t:'POWERGRID.NS',  n:'Power Grid Corporation' },
  { t:'RELIANCE.NS',   n:'Reliance Industries' },
  { t:'SBILIFE.NS',    n:'SBI Life Insurance' },
  { t:'SBIN.NS',       n:'State Bank of India' },
  { t:'SHREECEM.NS',   n:'Shree Cement' },
  { t:'SUNPHARMA.NS',  n:'Sun Pharmaceutical' },
  { t:'TATACONSUM.NS', n:'Tata Consumer Products' },
  { t:'TATAMOTORS.NS', n:'Tata Motors' },
  { t:'TATASTEEL.NS',  n:'Tata Steel' },
  { t:'TCS.NS',        n:'Tata Consultancy Services' },
  { t:'TECHM.NS',      n:'Tech Mahindra' },
  { t:'TITAN.NS',      n:'Titan Company' },
  { t:'ULTRACEMCO.NS', n:'UltraTech Cement' },
  { t:'UPL.NS',        n:'UPL' },
  { t:'WIPRO.NS',      n:'Wipro' },
  // ── Popular Midcaps & Others ─────────────────────────────────────────
  { t:'ABBOTINDIA.NS', n:'Abbott India' },
  { t:'ABB.NS',        n:'ABB India' },
  { t:'ADANIGREEN.NS', n:'Adani Green Energy' },
  { t:'ADANIPOWER.NS', n:'Adani Power' },
  { t:'ALKEM.NS',      n:'Alkem Laboratories' },
  { t:'AMBUJACEM.NS',  n:'Ambuja Cements' },
  { t:'AUROPHARMA.NS', n:'Aurobindo Pharma' },
  { t:'BALKRISIND.NS', n:'Balkrishna Industries' },
  { t:'BANDHANBNK.NS', n:'Bandhan Bank' },
  { t:'BANKBARODA.NS', n:'Bank of Baroda' },
  { t:'BERGEPAINT.NS', n:'Berger Paints' },
  { t:'BIOCON.NS',     n:'Biocon' },
  { t:'CANBK.NS',      n:'Canara Bank' },
  { t:'CHOLAFIN.NS',   n:'Cholamandalam Investment' },
  { t:'COFORGE.NS',    n:'Coforge' },
  { t:'COLPAL.NS',     n:'Colgate-Palmolive India' },
  { t:'CONCOR.NS',     n:'Container Corporation of India' },
  { t:'CUMMINSIND.NS', n:'Cummins India' },
  { t:'DABUR.NS',      n:'Dabur India' },
  { t:'DMART.NS',      n:'Avenue Supermarts (DMart)' },
  { t:'ESCORTS.NS',    n:'Escorts Kubota' },
  { t:'EXIDEIND.NS',   n:'Exide Industries' },
  { t:'FEDERALBNK.NS', n:'Federal Bank' },
  { t:'FORTIS.NS',     n:'Fortis Healthcare' },
  { t:'GAIL.NS',       n:'GAIL (India)' },
  { t:'GLENMARK.NS',   n:'Glenmark Pharmaceuticals' },
  { t:'GODREJCP.NS',   n:'Godrej Consumer Products' },
  { t:'GODREJPROP.NS', n:'Godrej Properties' },
  { t:'HAVELLS.NS',    n:'Havells India' },
  { t:'IDFCFIRSTB.NS', n:'IDFC First Bank' },
  { t:'INDIGO.NS',     n:'IndiGo (InterGlobe Aviation)' },
  { t:'INDUSTOWER.NS', n:'Indus Towers' },
  { t:'IOC.NS',        n:'Indian Oil Corporation' },
  { t:'IRCTC.NS',      n:'Indian Railway Catering & Tourism' },
  { t:'IRFC.NS',       n:'Indian Railway Finance Corporation' },
  { t:'JINDALSTEL.NS', n:'Jindal Steel & Power' },
  { t:'JUBLFOOD.NS',   n:'Jubilant FoodWorks (Dominos)' },
  { t:'KPITTECH.NS',   n:'KPIT Technologies' },
  { t:'LALPATHLAB.NS', n:'Dr Lal PathLabs' },
  { t:'LICHSGFIN.NS',  n:'LIC Housing Finance' },
  { t:'LICI.NS',       n:'Life Insurance Corporation' },
  { t:'LTIM.NS',       n:'LTIMindtree' },
  { t:'LTTS.NS',       n:'L&T Technology Services' },
  { t:'LUPIN.NS',      n:'Lupin' },
  { t:'MANAPPURAM.NS', n:'Manappuram Finance' },
  { t:'MARICO.NS',     n:'Marico' },
  { t:'MAXHEALTH.NS',  n:'Max Healthcare' },
  { t:'METROPOLIS.NS', n:'Metropolis Healthcare' },
  { t:'MOTHERSON.NS',  n:'Samvardhana Motherson' },
  { t:'MPHASIS.NS',    n:'Mphasis' },
  { t:'MUTHOOTFIN.NS', n:'Muthoot Finance' },
  { t:'NHPC.NS',       n:'NHPC' },
  { t:'NMDC.NS',       n:'NMDC' },
  { t:'NYKAA.NS',      n:'FSN E-Commerce (Nykaa)' },
  { t:'OBEROIRLTY.NS', n:'Oberoi Realty' },
  { t:'PAGEIND.NS',    n:'Page Industries (Jockey)' },
  { t:'PAYTM.NS',      n:'One97 Communications (Paytm)' },
  { t:'PFC.NS',        n:'Power Finance Corporation' },
  { t:'PERSISTENT.NS', n:'Persistent Systems' },
  { t:'PETRONET.NS',   n:'Petronet LNG' },
  { t:'PIDILITIND.NS', n:'Pidilite Industries' },
  { t:'PNB.NS',        n:'Punjab National Bank' },
  { t:'POLICYBZR.NS',  n:'PB Fintech (PolicyBazaar)' },
  { t:'RECLTD.NS',     n:'REC Limited' },
  { t:'SAIL.NS',       n:'Steel Authority of India' },
  { t:'SIEMENS.NS',    n:'Siemens India' },
  { t:'SJVN.NS',       n:'SJVN' },
  { t:'STAR.NS',       n:'Star Health Insurance' },
  { t:'SUZLON.NS',     n:'Suzlon Energy' },
  { t:'TATACHEM.NS',   n:'Tata Chemicals' },
  { t:'TATACOMM.NS',   n:'Tata Communications' },
  { t:'TATAELXSI.NS',  n:'Tata Elxsi' },
  { t:'TATAPOWER.NS',  n:'Tata Power' },
  { t:'TORNTPHARM.NS', n:'Torrent Pharmaceuticals' },
  { t:'TRENT.NS',      n:'Trent (Westside / Zudio)' },
  { t:'UNIONBANK.NS',  n:'Union Bank of India' },
  { t:'VBL.NS',        n:'Varun Beverages' },
  { t:'VEDL.NS',       n:'Vedanta' },
  { t:'VOLTAS.NS',     n:'Voltas' },
  { t:'YESBANK.NS',    n:'Yes Bank' },
  { t:'ZOMATO.NS',     n:'Zomato' },
  { t:'ZYDUSLIFE.NS',  n:'Zydus Lifesciences' },
  // ── Banking & PSU Banks ───────────────────────────────────────────────
  { t:'AUBANK.NS',     n:'AU Small Finance Bank' },
  { t:'RBLBANK.NS',    n:'RBL Bank' },
  { t:'UJJIVANSFB.NS', n:'Ujjivan Small Finance Bank' },
  { t:'EQUITASBNK.NS', n:'Equitas Small Finance Bank' },
  { t:'CSBBANK.NS',    n:'CSB Bank' },
  { t:'JKBANK.NS',     n:'Jammu & Kashmir Bank' },
  { t:'KARURVYSYA.NS', n:'Karur Vysya Bank' },
  { t:'SOUTHBANK.NS',  n:'South Indian Bank' },
  { t:'DCBBANK.NS',    n:'DCB Bank' },
  { t:'IDBI.NS',       n:'IDBI Bank' },
  { t:'INDIANB.NS',    n:'Indian Bank' },
  { t:'MAHABANK.NS',   n:'Bank of Maharashtra' },
  { t:'IOB.NS',        n:'Indian Overseas Bank' },
  { t:'CENTRALBK.NS',  n:'Central Bank of India' },
  { t:'UCOBANK.NS',    n:'UCO Bank' },
  { t:'BANKINDIA.NS',  n:'Bank of India' },
  { t:'PSB.NS',        n:'Punjab & Sind Bank' },
  // ── NBFCs, Insurance & Asset Management ──────────────────────────────
  { t:'HDFCAMC.NS',    n:'HDFC Asset Management' },
  { t:'NIPPONLIFE.NS', n:'Nippon India AMC' },
  { t:'ABSLAMC.NS',    n:'Aditya Birla Sun Life AMC' },
  { t:'ICICIGI.NS',    n:'ICICI Lombard General Insurance' },
  { t:'ICICIPRULI.NS', n:'ICICI Prudential Life Insurance' },
  { t:'ISEC.NS',       n:'ICICI Securities' },
  { t:'SBICARD.NS',    n:'SBI Cards and Payment Services' },
  { t:'SHRIRAMFIN.NS', n:'Shriram Finance' },
  { t:'LTFH.NS',       n:'L&T Finance Holdings' },
  { t:'ABCAPITAL.NS',  n:'Aditya Birla Capital' },
  { t:'ANGELONE.NS',   n:'Angel One' },
  { t:'MFSL.NS',       n:'Max Financial Services' },
  { t:'PNBHOUSING.NS', n:'PNB Housing Finance' },
  { t:'EDELWEISS.NS',  n:'Edelweiss Financial Services' },
  { t:'SUNDARMFIN.NS', n:'Sundaram Finance' },
  { t:'KFINTECH.NS',   n:'KFin Technologies' },
  { t:'BSE.NS',        n:'BSE Limited' },
  { t:'CDSL.NS',       n:'Central Depository Services India' },
  { t:'MCX.NS',        n:'Multi Commodity Exchange' },
  { t:'BAJAJHLDNG.NS', n:'Bajaj Holdings & Investment' },
  { t:'NIACL.NS',      n:'New India Assurance' },
  { t:'CRISIL.NS',     n:'CRISIL' },
  // ── IT & Technology ───────────────────────────────────────────────────
  { t:'OFSS.NS',       n:'Oracle Financial Services Software' },
  { t:'BSOFT.NS',      n:'Birlasoft' },
  { t:'CYIENT.NS',     n:'Cyient' },
  { t:'ZENSARTECH.NS', n:'Zensar Technologies' },
  { t:'MASTEK.NS',     n:'Mastek' },
  { t:'INTELLECT.NS',  n:'Intellect Design Arena' },
  { t:'TATATECH.NS',   n:'Tata Technologies' },
  { t:'LATENTVIEW.NS', n:'LatentView Analytics' },
  { t:'HAPPSTMNDS.NS', n:'Happiest Minds Technologies' },
  { t:'ECLERX.NS',     n:'eClerx Services' },
  { t:'NAUKRI.NS',     n:'Info Edge (India)' },
  { t:'INDIAMART.NS',  n:'IndiaMART InterMESH' },
  { t:'NAZARA.NS',     n:'Nazara Technologies' },
  // ── Pharma & Healthcare ───────────────────────────────────────────────
  { t:'IPCA.NS',       n:'IPCA Laboratories' },
  { t:'AJANTPHARM.NS', n:'Ajanta Pharma' },
  { t:'GRANULES.NS',   n:'Granules India' },
  { t:'LAURUSLABS.NS', n:'Laurus Labs' },
  { t:'NATCOPHARM.NS', n:'Natco Pharma' },
  { t:'PFIZER.NS',     n:'Pfizer India' },
  { t:'SANOFI.NS',     n:'Sanofi India' },
  { t:'ERIS.NS',       n:'Eris Lifesciences' },
  { t:'GLAND.NS',      n:'Gland Pharma' },
  { t:'MANKIND.NS',    n:'Mankind Pharma' },
  { t:'SYNGENE.NS',    n:'Syngene International' },
  // ── Auto & Auto Ancillaries ───────────────────────────────────────────
  { t:'TVSMOTOR.NS',   n:'TVS Motor Company' },
  { t:'ASHOKLEY.NS',   n:'Ashok Leyland' },
  { t:'APOLLOTYRE.NS', n:'Apollo Tyres' },
  { t:'MRF.NS',        n:'MRF' },
  { t:'CEATLTD.NS',    n:'CEAT' },
  { t:'BOSCHLTD.NS',   n:'Bosch' },
  { t:'TIINDIA.NS',    n:'Tube Investments of India' },
  { t:'SONACOMS.NS',   n:'Sona BLW Precision Forgings' },
  { t:'UNOMINDA.NS',   n:'Uno Minda' },
  { t:'ENDURANCE.NS',  n:'Endurance Technologies' },
  { t:'AMARAJABAT.NS', n:'Amara Raja Energy & Mobility' },
  // ── Cement ────────────────────────────────────────────────────────────
  { t:'ACC.NS',        n:'ACC' },
  { t:'DALBHARAT.NS',  n:'Dalmia Bharat' },
  { t:'JKCEMENT.NS',   n:'JK Cement' },
  { t:'RAMCOCEM.NS',   n:'The Ramco Cements' },
  // ── Chemicals & Agrochemicals ─────────────────────────────────────────
  { t:'AARTIIND.NS',   n:'Aarti Industries' },
  { t:'DEEPAKNTR.NS',  n:'Deepak Nitrite' },
  { t:'NAVINFLUOR.NS', n:'Navin Fluorine International' },
  { t:'SRF.NS',        n:'SRF' },
  { t:'ATUL.NS',       n:'Atul' },
  { t:'PIDILITIND.NS', n:'Pidilite Industries' },
  { t:'PIIND.NS',      n:'PI Industries' },
  { t:'COROMANDEL.NS', n:'Coromandel International' },
  // ── Metals & Mining ───────────────────────────────────────────────────
  { t:'JSL.NS',        n:'Jindal Stainless' },
  { t:'NATIONALUM.NS', n:'National Aluminium Company' },
  { t:'HINDCOPPER.NS', n:'Hindustan Copper' },
  { t:'APLAPOLLO.NS',  n:'APL Apollo Tubes' },
  { t:'MOIL.NS',       n:'MOIL' },
  // ── Energy, Oil & Utilities ───────────────────────────────────────────
  { t:'HINDPETRO.NS',  n:'Hindustan Petroleum Corporation' },
  { t:'OIL.NS',        n:'Oil India' },
  { t:'CESC.NS',       n:'CESC' },
  { t:'IGL.NS',        n:'Indraprastha Gas' },
  { t:'MGL.NS',        n:'Mahanagar Gas' },
  { t:'ATGL.NS',       n:'Adani Total Gas' },
  { t:'JSWENERGY.NS',  n:'JSW Energy' },
  { t:'TORNTPOWER.NS', n:'Torrent Power' },
  { t:'ADANIENSOL.NS', n:'Adani Energy Solutions' },
  { t:'IREDA.NS',      n:'Indian Renewable Energy Dev Agency' },
  // ── Capital Goods & Defense ───────────────────────────────────────────
  { t:'BEL.NS',        n:'Bharat Electronics' },
  { t:'BHEL.NS',       n:'Bharat Heavy Electricals' },
  { t:'HAL.NS',        n:'Hindustan Aeronautics' },
  { t:'CGPOWER.NS',    n:'CG Power and Industrial Solutions' },
  { t:'POLYCAB.NS',    n:'Polycab India' },
  { t:'KAYNES.NS',     n:'Kaynes Technology' },
  { t:'HFCL.NS',       n:'HFCL' },
  { t:'RVNL.NS',       n:'Rail Vikas Nigam' },
  { t:'NBCC.NS',       n:'NBCC India' },
  { t:'COCHINSHIP.NS', n:'Cochin Shipyard' },
  { t:'TITAGARH.NS',   n:'Titagarh Rail Systems' },
  { t:'RAILTEL.NS',    n:'RailTel Corporation' },
  // ── Consumer Goods & FMCG ────────────────────────────────────────────
  { t:'EMAMILTD.NS',   n:'Emami' },
  { t:'RADICO.NS',     n:'Radico Khaitan' },
  { t:'UBL.NS',        n:'United Breweries' },
  { t:'JYOTHYLAB.NS',  n:'Jyothy Laboratories' },
  { t:'HONASA.NS',     n:'Honasa Consumer (Mamaearth)' },
  // ── Consumer Durables & Electricals ──────────────────────────────────
  { t:'CROMPTON.NS',   n:'Crompton Greaves Consumer Electricals' },
  { t:'VGUARD.NS',     n:'V-Guard Industries' },
  { t:'AMBER.NS',      n:'Amber Enterprises India' },
  { t:'BLUESTARCO.NS', n:'Blue Star' },
  { t:'SOLARINDS.NS',  n:'Solar Industries India' },
  // ── Real Estate ───────────────────────────────────────────────────────
  { t:'DLF.NS',        n:'DLF' },
  { t:'MACROTECH.NS',  n:'Macrotech Developers (Lodha)' },
  { t:'PHOENIXLTD.NS', n:'Phoenix Mills' },
  { t:'PRESTIGE.NS',   n:'Prestige Estates Projects' },
  { t:'BRIGADE.NS',    n:'Brigade Enterprises' },
  { t:'SOBHA.NS',      n:'Sobha' },
  // ── Hotels & Tourism ──────────────────────────────────────────────────
  { t:'INDHOTEL.NS',   n:'Indian Hotels Company (Taj Hotels)' },
  { t:'EIH.NS',        n:'EIH (Oberoi Hotels)' },
  { t:'LEMONTREE.NS',  n:'Lemon Tree Hotels' },
  // ── Telecom & Media ───────────────────────────────────────────────────
  { t:'ZEEL.NS',       n:'Zee Entertainment Enterprises' },
  { t:'SUNTV.NS',      n:'Sun TV Network' },
  { t:'PVRINOX.NS',    n:'PVR INOX' },
  // ── Logistics ─────────────────────────────────────────────────────────
  { t:'BLUEDART.NS',   n:'Blue Dart Express' },
  { t:'TCIEXPRESS.NS', n:'TCI Express' },
  { t:'REDINGTON.NS',  n:'Redington' },
  // ── Jewellery ─────────────────────────────────────────────────────────
  { t:'KALYANKJIL.NS', n:'Kalyan Jewellers' },
  { t:'TITAN.NS',      n:'Titan Company' },
  // ── Crypto (Yahoo Finance) ────────────────────────────────────────────
  { t:'BTC-USD',  n:'Bitcoin' },
  { t:'ETH-USD',  n:'Ethereum' },
  { t:'SOL-USD',  n:'Solana' },
  { t:'BNB-USD',  n:'Binance Coin' },
  { t:'XRP-USD',  n:'Ripple (XRP)' },
  { t:'DOGE-USD', n:'Dogecoin' },
  { t:'ADA-USD',  n:'Cardano' },
  // ── Commodities ───────────────────────────────────────────────────────
  { t:'GC=F',  n:'Gold Futures' },
  { t:'SI=F',  n:'Silver Futures' },
  { t:'CL=F',  n:'Crude Oil (WTI)' },
  // ── US Stocks ─────────────────────────────────────────────────────────
  { t:'AAPL',  n:'Apple' },
  { t:'MSFT',  n:'Microsoft' },
  { t:'GOOGL', n:'Alphabet (Google)' },
  { t:'AMZN',  n:'Amazon' },
  { t:'TSLA',  n:'Tesla' },
  { t:'NVDA',  n:'NVIDIA' },
  { t:'META',  n:'Meta Platforms' },
  { t:'NFLX',  n:'Netflix' },
];

// ====================================================
// NIFTY 50 BENCHMARK
// ====================================================
// Simulated Nifty 50 growth (% daily, approximate historical)
const NIFTY_ANNUAL_RETURN = 0.135; // ~13.5% CAGR historically

function toggleNiftyBenchmark() {
  const enabled = document.getElementById('nifty-toggle').checked;

  if (!enabled) {
    if (lineChart.data.datasets.length > 1) {
      lineChart.data.datasets.splice(1, 1);
      lineChart.options.plugins.legend.display = false;
      lineChart.update();
    }
    return;
  }

  // Rebuild Nifty dataset aligned to current chart labels
  const portfolioData = lineChart.data.datasets[0].data;
  if (!portfolioData.length) return;

  const startValue = portfolioData[0] || 0;
  const n          = portfolioData.length;
  const dailyRate  = Math.pow(1 + NIFTY_ANNUAL_RETURN, 1/252) - 1;

  const niftyData = portfolioData.map((_, i) => {
    return Math.round(startValue * Math.pow(1 + dailyRate, i));
  });

  lineChart.data.datasets.push({
    label: 'Nifty 50 (est.)',
    data:  niftyData,
    borderColor: 'rgba(110,167,255,0.8)',
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderDash: [4, 4],
    pointRadius: 0,
    tension: 0.3,
    fill: false,
  });

  lineChart.options.plugins.legend.display = true;
  lineChart.options.plugins.legend.labels  = {
    color: '#8a90b4',
    font: { family: 'Outfit, sans-serif', size: 12 },
    boxWidth: 10,
  };
  lineChart.update();
}

// ====================================================
// LIVE PRICE FETCH
// ── NSE / BSE stocks  → Cloudflare Worker (same backend as BOX Analyzer)
// ── Crypto / US / commodities → Yahoo Finance v8 via corsproxy.io / allorigins
// ====================================================

// The Cloudflare Worker used by BOX Analyzer — handles NSE/BSE via yfinance,
// has proper CORS headers, works from file:// origins.
const PRICE_WORKER = 'https://box-theory-proxy.plain-frost-a262.workers.dev';

/**
 * Fetch Yahoo Finance chart data for non-NSE tickers (crypto, US stocks, etc.)
 * Tries corsproxy.io first, falls back to api.allorigins.win.
 * Returns the parsed chart JSON or null on failure.
 */
async function _fetchYahooChart(ticker) {
  const yfUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1d`;

  // ── Primary: corsproxy.io (returns raw JSON directly) ──────────────────
  try {
    const res  = await fetch(`https://corsproxy.io/?url=${encodeURIComponent(yfUrl)}`, {
      signal: AbortSignal.timeout(8000)
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.chart?.result) return data;
    }
  } catch (e) { /* fall through to backup */ }

  // ── Backup: api.allorigins.win (wraps response in { contents:'...' }) ──
  try {
    const res  = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(yfUrl)}`, {
      signal: AbortSignal.timeout(8000)
    });
    if (res.ok) {
      const json = await res.json();
      const data = JSON.parse(json.contents);
      if (data?.chart?.result) return data;
    }
  } catch (e) { /* give up */ }

  return null;
}

async function fetchLivePrices() {
  const invs = Store.investments.filter(i => i.ticker && i.ticker.trim() !== '');
  const btn  = document.getElementById('refresh-prices-btn');

  if (!invs.length) {
    showToast('ℹ️ No tickers set — add ticker symbols to investments first');
    return;
  }

  btn.classList.add('spinning');
  showToast('🔄 Fetching live prices…');

  let updated = 0;
  let refSet  = 0;   // first-time references stored (value update on next refresh)

  for (const inv of invs) {
    try {
      const ticker = inv.ticker.trim();
      const isNse  = ticker.endsWith('.NS') || ticker.endsWith('.BO');

      if (isNse) {
        // ── NSE / BSE: use the Cloudflare Worker ──────────────────────────
        // Worker appends .NS automatically if suffix missing, has CORS headers
        // that work from file:// origins (same infra as BOX Analyzer).
        const res  = await fetch(`${PRICE_WORKER}/?symbol=${encodeURIComponent(ticker)}`, {
          signal: AbortSignal.timeout(12000)
        });
        const json = await res.json();
        if (json.error) throw new Error(json.error);

        const currentPrice = json.profile?.price;  // already in INR
        if (!currentPrice || currentPrice <= 0) throw new Error('No price in response');

        if (inv.lastLivePrice && inv.lastLivePrice > 0) {
          // Have a stored reference → compute ratio and update value
          const ratio    = currentPrice / inv.lastLivePrice;
          const newValue = Math.round(inv.currentValue * ratio * 100) / 100;
          Store.updateInvestment(inv.id, {
            currentValue:  newValue,
            lastLivePrice: currentPrice,
            updatedAt:     new Date().toISOString(),
          });
          updated++;
        } else {
          // First refresh for this ticker → store reference, value unchanged
          Store.updateInvestment(inv.id, {
            lastLivePrice: currentPrice,
            updatedAt:     new Date().toISOString(),
          });
          refSet++;
        }

      } else {
        // ── Crypto / US stocks / commodities: Yahoo Finance via CORS proxies ─
        const data = await _fetchYahooChart(ticker);
        if (!data) throw new Error('Could not reach price server');

        const meta      = data.chart.result[0]?.meta;
        const price     = meta?.regularMarketPrice;
        const prevClose = meta?.chartPreviousClose || meta?.previousClose;
        const currency  = meta?.currency || 'USD';

        if (price && prevClose) {
          const fxRate   = (currency !== 'INR') ? USD_INR_RATE : 1;
          const ratio    = (price * fxRate) / (prevClose * fxRate);
          const newValue = Math.round(inv.currentValue * ratio * 100) / 100;
          Store.updateInvestment(inv.id, { currentValue: newValue, updatedAt: new Date().toISOString() });
          updated++;
        }
      }

    } catch (err) {
      console.warn(`Price fetch failed for "${inv.ticker}":`, err.message);
    }
  }

  btn.classList.remove('spinning');

  if (updated > 0 && refSet > 0) {
    showToast(`✅ Updated ${updated} price${updated !== 1 ? 's' : ''} · 📌 ${refSet} reference${refSet !== 1 ? 's' : ''} stored — refresh again for those`);
    renderAll();
  } else if (updated > 0) {
    showToast(`✅ Updated ${updated} price${updated !== 1 ? 's' : ''} from live data`);
    renderAll();
  } else if (refSet > 0) {
    showToast(`📌 Price reference stored for ${refSet} stock${refSet !== 1 ? 's' : ''} — click Refresh Prices once more to apply live changes`);
  } else {
    showToast('⚠️ Could not fetch any prices — check your internet connection');
  }
}

// ====================================================
// TOAST
// ====================================================
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timeout);
  t._timeout = setTimeout(() => t.classList.remove('show'), 3000);
}

// ====================================================
// TAB NAVIGATION
// ====================================================
function switchTab(tab) {
  document.querySelectorAll('.nav-item').forEach(btn => {
    const isActive = btn.dataset.tab === tab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive);
  });
  document.querySelectorAll('.tab-pane').forEach(pane => {
    pane.classList.toggle('active', pane.id === `tab-${tab}`);
  });
}

// ====================================================
// FILTER CHIPS (Investments tab)
// ====================================================
let currentFilter = 'all';

function initFilterChips() {
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      currentFilter = chip.dataset.filter;
      renderInvestmentsTable(currentFilter);
    });
  });
}

// ====================================================
// CHART RANGE TABS
// ====================================================
let currentRange = '1m';

function initRangeTabs() {
  document.querySelectorAll('.chart-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chart-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentRange = btn.dataset.range;
      const niftyOn = document.getElementById('nifty-toggle').checked;
      // Re-render nifty if it was on
      if (niftyOn) {
        if (lineChart.data.datasets.length > 1) lineChart.data.datasets.splice(1, 1);
        renderLineChart(currentRange);
        setTimeout(toggleNiftyBenchmark, 100);
      } else {
        renderLineChart(currentRange);
      }
    });
  });
}

// ====================================================
// SIDEBAR NAVIGATION
// ====================================================
function initSidebarNav() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

// ====================================================
// GREETING
// ====================================================
function updateGreeting() {
  document.getElementById('greeting-text').textContent =
    getGreeting() + ' — here\'s your portfolio snapshot';
}

// ====================================================
// FULL RENDER (v2)
// ====================================================
function renderAll() {
  renderKPIs();
  renderNetWorth();
  renderTopHoldings();
  renderLineChart(currentRange);
  renderDonutChart();
  renderBarChart();
  renderMonthlyChart();
  renderSectorHeatmap();
  renderInvestmentsTable(currentFilter);
  renderReminders();
  document.getElementById('last-updated').textContent = 'Updated just now';
}

// ====================================================
// MODAL
// ====================================================
function openModal(id) {
  document.getElementById(id).classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  document.body.style.overflow = '';
  if (id === 'add-investment-modal') {
    document.getElementById('investment-form').reset();
    document.getElementById('inv-edit-id').value = '';
    document.getElementById('invest-submit-btn').textContent  = 'Add Investment';
    document.getElementById('modal-invest-title').textContent = 'Add Investment';
    document.getElementById('sip-frequency-group').style.display = 'none';
    document.getElementById('sip-amount-row').style.display      = 'none';
    resetAttachmentState();
  }
  if (id === 'add-reminder-modal') {
    document.getElementById('reminder-form').reset();
  }
  if (id === 'add-liability-modal') {
    document.getElementById('liability-form').reset();
  }
}

function handleBackdropClick(e, id) {
  if (e.target === e.currentTarget) closeModal(id);
}

// ====================================================
// SEED DEMO DATA (if empty)
// ====================================================
function seedDemoData() {
  if (Store.investments.length > 0) return;

  const today = new Date();
  const ago = (days) => localDateStr(new Date(today - days * 86400000));

  const demo = [
    { name: 'Reliance Industries', type: 'stocks',       investedAmount: 150000, currentValue: 187000, purchaseDate: ago(320), sector: 'Energy',       ticker: 'RELIANCE.NS', notes: 'Long term hold' },
    { name: 'HDFC Mid-Cap Fund',   type: 'mutual-funds', investedAmount:  60000, currentValue:  79500, purchaseDate: ago(540), sector: 'Diversified',   ticker: '',            notes: 'SIP running', isSip: true, sipFreq: 'monthly', sipAmount: 5000, sipNextDate: ago(-8) },
    { name: 'Bitcoin',             type: 'crypto',       investedAmount:  80000, currentValue:  71000, purchaseDate: ago(180), sector: 'Crypto',         ticker: 'BTC-USD',     notes: 'High risk allocation' },
    { name: 'SBI FD — 2yr',       type: 'fd',           investedAmount: 100000, currentValue: 113500, purchaseDate: ago(400), sector: 'Fixed Income',  ticker: '',            notes: 'Matures Dec 2025' },
    { name: 'Digital Gold',        type: 'gold',         investedAmount:  30000, currentValue:  38200, purchaseDate: ago(230), sector: 'Gold',           ticker: 'GC=F',        notes: '' },
    { name: 'INFY',                type: 'stocks',       investedAmount:  45000, currentValue:  41000, purchaseDate: ago(90),  sector: 'Technology',    ticker: 'INFY.NS',     notes: '' },
  ];

  demo.forEach(d => Store.addInvestment({ ...d, id: uid(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));

  const remDemo = [
    { title: 'HDFC Mid-Cap SIP Due',  type: 'sip',       date: ago(-5),  amount: 5000, notes: 'Monthly SIP' },
    { title: 'Portfolio Review Q2',   type: 'rebalance', date: ago(-20), amount: null, notes: 'Quarterly rebalancing check' },
    { title: 'Advance Tax Deadline',  type: 'tax',       date: ago(-45), amount: null, notes: 'Q3 advance tax' },
  ];

  remDemo.forEach(r => Store.addReminder({ ...r, id: uid(), createdAt: new Date().toISOString() }));

  // Demo liability
  Store.addLiability({
    id: uid(), name: 'Home Loan', type: 'Home Loan',
    outstanding: 2500000, emi: 22000, rate: 8.5,
    endDate: '2033-01-01', createdAt: new Date().toISOString(),
  });
}

// ====================================================
// INIT
// ====================================================
document.addEventListener('DOMContentLoaded', () => {
  updateGreeting();

  initLineChart();
  initDonutChart();
  initBarChart();
  initMonthlyChart();
  initSipChart();

  initSidebarNav();
  initFilterChips();
  initRangeTabs();
  initDropZone();            // wire drop-zone once; flag prevents listener stacking
  initTickerAutocomplete();  // ticker search dropdown in investment modal

  renderAll();
});

