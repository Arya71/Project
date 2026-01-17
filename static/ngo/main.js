// static/ngo/main.js
// NGO Dashboard frontend: AOIs, Profile, Alerts, NDVI, KPIs

let map, drawnItems, drawControl;
let aoiLayers = {};
let ndviChart = null;
let rankChart = null;
let profileModalInstance = null;
let comparisonChart = null;
let alertTrendChart = null;
let riskPie = null;

// --- Map init ---
function initMap() {
  const defaultLat = 18.52, defaultLon = 73.85, defaultZoom = 12;
  map = L.map('map').setView([defaultLat, defaultLon], defaultZoom);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© OpenStreetMap'
  }).addTo(map);

  drawnItems = new L.FeatureGroup();
  map.addLayer(drawnItems);

  drawControl = new L.Control.Draw({
    edit: { featureGroup: drawnItems },
    draw: { polygon: true, rectangle: true, polyline: false, circle: false, marker: false }
  });
  map.addControl(drawControl);

  map.on(L.Draw.Event.CREATED, function (e) {
    drawnItems.clearLayers();
    drawnItems.addLayer(e.layer);
  });
}

// --- Toast ---
function showToast(msg, level='info') {
  const div = document.createElement('div');
  div.className = `alert alert-${level}`;
  div.textContent = msg;
  document.querySelector('body').prepend(div);
  setTimeout(()=> div.remove(), 3500);
}

// --- Render NDVI trend chart ---
function renderNdviChart(years, values, title='NDVI') {
  const ctx = document.getElementById('ndvi-chart').getContext('2d');
  if (ndviChart) ndviChart.destroy();
  ndviChart = new Chart(ctx, {
    type: 'line',
    data: { labels: years, datasets: [{label: title, data: values, fill:true, tension:0.3, pointRadius:4}] },
    options: { scales: { y: {min:0, max:1, title:{display:true, text:'NDVI'}} } }
  });
}

// --- Render rank chart (top drops) ---
function renderRankChart(top_drops) {
  const ctx = document.getElementById('rank-chart').getContext('2d');
  if (rankChart) rankChart.destroy();

  const labels = top_drops.map(t => t.name);
  const data = top_drops.map(t => -(t.drop_pct || (t.drop || 0) * 100));

  const colors = top_drops.map(t => {
    if (t.severity === 'alert') return 'rgba(220,53,69,0.85)';     // red
    if (t.severity === 'watch') return 'rgba(255,193,7,0.85)';     // yellow
    return 'rgba(40,167,69,0.85)';                                 // green
  });

  rankChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: '% drop vs baseline',
        data: data,
        backgroundColor: colors
      }]
    },
    options: {
      indexAxis: 'y',
      scales: {
        x: { title: { display: true, text: '% change' } }
      }
    }
  });
}

// --- render alert trend chart ---
function renderAlertTrend(years, counts) {
  const ctx = document.getElementById('alert-trend-chart').getContext('2d');
  if (alertTrendChart) alertTrendChart.destroy();
  alertTrendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: years,
      datasets: [{
        label: 'AOIs in ALERT',
        data: counts,
        fill: false,
        tension: 0.2,
        borderWidth: 2,
        borderColor: 'rgba(220,53,69,0.9)',
        pointRadius: 3
      }]
    },
    options: {
      scales: {
        y: { beginAtZero: true, ticks: { precision:0 } }
      }
    }
  });
}

// --- Populate AOI Stats table ---
function populateAoiStats(per_aoi) {
  const tbody = document.getElementById('aoi-stats-body');
  tbody.innerHTML = '';
  per_aoi.forEach(p => {
    const tr = document.createElement('tr');
    const statusBadge = (p.risk === 'alert')
      ? '<span class="badge bg-danger">🔴 Alert</span>'
      : (p.risk === 'watch')
        ? '<span class="badge bg-warning text-dark">🟡 Watch</span>'
        : '<span class="badge bg-success">🟢 Stable</span>';

    tr.innerHTML = `
      <td>${p.name}</td>
      <td>${p.last !== null ? p.last.toFixed(3) : '-'}</td>
      <td>${p.change_pct !== null ? p.change_pct.toFixed(1) + '%' : '-'}</td>
      <td>${p.threshold}</td>
      <td>${statusBadge}</td>
    `;

    tbody.appendChild(tr);
  });
}

// --- simple deterministic color generator from string ---
function stringToHslColor(str, s=70, l=45) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
    hash = hash & hash; // convert to 32bit int
  }
  const h = Math.abs(hash) % 360;
  return `hsl(${h}, ${s}%, ${l}%)`;
}

// --- Fetch dashboard stats and update UI ---
async function fetchDashboardStats() {
  try {
    const r = await fetch('/api/dashboard_stats');
    const j = await r.json();
    if (!j.ok) return;
    const s = j.stats;
    document.getElementById('kpi-aois').textContent = s.aoi_count;
    document.getElementById('kpi-avgndvi').textContent = (s.avg_ndvi_last !== null) ? s.avg_ndvi_last.toFixed(2) : '—';
    document.getElementById('kpi-yoy').textContent = (s.ndvi_change_pct !== null) ? (s.ndvi_change_pct > 0 ? '+' : '') + s.ndvi_change_pct + '%' : '—';
    document.getElementById('kpi-risk').textContent = s.watch_or_alert_count > 0 ? 'ALERT' : 'OK';

    // risk pie + impact metrics
    renderRiskPie(s.stable_count || 0, s.watch_count || 0, s.alert_count || 0);
    // --- Impact Metrics updates ---
    document.getElementById('impact-aois').textContent = s.aoi_count || '—';
    document.getElementById('impact-hectares').textContent = (s.total_hectares !== null) ? s.total_hectares : '—';
    document.getElementById('impact-baseline').textContent = (s.avg_baseline_ndvi !== null) ? s.avg_baseline_ndvi.toFixed(2) : '—';
    document.getElementById('impact-latest').textContent = (s.avg_ndvi_last !== null) ? s.avg_ndvi_last.toFixed(2) : '—';
    document.getElementById('impact-loss').textContent = (s.veg_loss_pct !== null) ? (s.veg_loss_pct + '%') : '—';
    document.getElementById('impact-risk').textContent = (s.watch_count + s.alert_count) || 0;
    document.getElementById('impact-alerts').textContent = s.total_alerts || 0;
    document.getElementById('impact-since').textContent = s.monitoring_since || '—';

    // per_aoi table
    populateAoiStats(j.per_aoi || []);

    // Top drops chart
    renderRankChart(j.top_drops || []);

    // refresh alert trend too
    const slider = document.getElementById('forecast-slider');
    const endYear = slider ? parseInt(slider.value, 10) : 2025;
    await fetchAlertTrend(2015, endYear);

  } catch (e) {
    console.error('stats load error', e);
  }
}

// --- Fetch alert trend ---
async function fetchAlertTrend(start=2015, end=2025) {
  try {
    const r = await fetch(`/api/alert_trend?start_year=${start}&end_year=${end}`);
    const j = await r.json();
    if (!j.ok) return;
    renderAlertTrend(j.trend.years, j.trend.counts);
  } catch (err) {
    console.error('alert trend load error', err);
  }
}

// --- AOI list / layers ---
async function fetchAois() {
  const r = await fetch('/api/aois');
  const data = await r.json();
  if (!data.ok) return;

  const list = document.getElementById('aoi-list');
  list.innerHTML = '';
  Object.values(aoiLayers).forEach(l => map.removeLayer(l));
  aoiLayers = {};

  for (const a of data.aois) {
    const li = document.createElement('div');
    li.className = 'list-group-item d-flex justify-content-between align-items-center';

    const left = document.createElement('div');
    left.textContent = a.name;
    left.style.cursor = 'pointer';
    left.onclick = () => selectAoi(a);

    const right = document.createElement('div');
    right.className = 'd-flex align-items-center';

    const thrLabel = document.createElement('small');
    thrLabel.className = 'text-muted me-2';
    thrLabel.textContent = `thr: ${Number(a.threshold).toFixed(2)}`;

    const editBtn = document.createElement('button');
    editBtn.className = 'btn btn-sm btn-outline-secondary';
    editBtn.textContent = 'Edit';
    editBtn.onclick = (ev) => { ev.stopPropagation(); openThresholdModal(a); };

    right.appendChild(thrLabel);
    right.appendChild(editBtn);

    li.appendChild(left);
    li.appendChild(right);
    list.appendChild(li);

    try {
      const layer = L.geoJSON(a.geojson, {color: 'green', fillOpacity: 0.18}).addTo(map);
      aoiLayers[a.id] = layer;
    } catch (err) {
      console.error('Invalid GeoJSON', err);
    }
  }

  await fetchDashboardStats();
  const slider = document.getElementById('forecast-slider');
  const endYear = slider ? parseInt(slider.value, 10) : 2025;
  await renderComparisonChart(endYear);
}

// --- Save AOI ---
async function saveAoi() {
  const nameEl = document.getElementById('aoi-name');
  const name = nameEl.value || 'Unnamed AOI';
  if (drawnItems.getLayers().length === 0) {
    showToast('Draw a polygon first', 'warning'); return;
  }
  const geojson = drawnItems.getLayers()[0].toGeoJSON();
  const r = await fetch('/api/aoi/save', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({name: name, geojson: geojson})
  });
  const j = await r.json();
  if (j.ok) {
    showToast('AOI saved', 'success');
    drawnItems.clearLayers(); nameEl.value = '';
    await fetchAois();
  } else {
    showToast('Save failed', 'danger');
  }
}

// --- Select AOI ---
async function selectAoi(a) {
  Object.values(aoiLayers).forEach(l => { try { l.setStyle({color:'green'}); } catch(e){} });
  if (aoiLayers[a.id]) {
    try { aoiLayers[a.id].setStyle({color:'red'}); map.fitBounds(aoiLayers[a.id].getBounds(), {padding:[20,20]}); } catch(e){}
  }
  const r = await fetch(`/api/ndvi_trend?aoi_id=${a.id}`);
  const data = await r.json();
  if (data.ok) renderNdviChart(data.series.years, data.series.values, a.name);
  else showToast('NDVI load failed', 'danger');
}

// --- Alerts ---
async function checkAlerts() {
  const area = document.getElementById('alerts-area'); area.innerHTML='';
  Object.values(aoiLayers).forEach(l => { try { l.setStyle({color:'green'}); } catch(e){} });

  const r = await fetch('/api/check_alerts', {method:'POST'});
  const data = await r.json();
  if (!data.ok) { showToast('Alert check failed', 'danger'); return; }

  if (!data.alerts || data.alerts.length === 0) {
    area.innerHTML = '<div class="alert alert-success">No alerts found for your AOIs.</div>';
  } else {
    data.alerts.forEach(alert => {
      const el = document.createElement('div');
      if (alert.severity === 'alert') {
        el.className = 'alert alert-danger';
        el.innerHTML = '🔴 ALERT<br>' + (alert.message || '');
      } else if (alert.severity === 'watch') {
        el.className = 'alert alert-warning';
        el.innerHTML = '🟡 WATCH<br>' + (alert.message || '');
      } else {
        el.className = 'alert alert-success';
        el.innerHTML = '🟢 STABLE<br>' + (alert.message || '');
      }
      area.appendChild(el);

      if (aoiLayers[alert.aoi_id]) {
        try {
          if (alert.severity === 'alert') aoiLayers[alert.aoi_id].setStyle({color:'red'});
          else if (alert.severity === 'watch') aoiLayers[alert.aoi_id].setStyle({color:'orange'});
          else aoiLayers[alert.aoi_id].setStyle({color:'green'});
        } catch(e) { console.error(e); }
      }
    });
  }

  await fetchDashboardStats();
}

// ---------------- NGO Profile ----------------
async function loadNGOProfile() {
  const r = await fetch('/api/ngo/profile');
  const j = await r.json();
  if (!j.ok) return;
  const ngo = j.ngo;

  const sub = document.getElementById('profile-sub');
  if (sub) sub.textContent = (ngo.area || '') + (ngo.country ? ' · ' + ngo.country : '');
  const desc = document.getElementById('profile-desc');
  if (desc) desc.textContent = ngo.description || '';
  const addr = document.getElementById('profile-address');
  if (addr) addr.innerHTML = `<strong>Address:</strong> ${ngo.address || '-'}`;
  const phone = document.getElementById('profile-phone');
  if (phone) phone.innerHTML = `<strong>Phone:</strong> ${ngo.contact_phone || '-'}`;
  const site = document.getElementById('profile-website');
  if (site) site.innerHTML = `<strong>Website:</strong> <a href="${ngo.website || '#'}" target="_blank">${ngo.website || '-'}</a>`;

  if (ngo.latitude && ngo.longitude) {
    try { map.setView([ngo.latitude, ngo.longitude], 12); } catch(e) { console.warn('Could not set view', e); }
  }
}

function openProfileModal() {
  fetch('/api/ngo/profile').then(r => r.json()).then(j => {
    if (!j.ok) { showToast('Profile load failed', 'danger'); return; }
    const ngo = j.ngo;
    document.getElementById('profile-name').value = ngo.name || '';
    document.getElementById('profile-description').value = ngo.description || '';
    document.getElementById('profile-area').value = ngo.area || '';
    document.getElementById('profile-country').value = ngo.country || '';
    document.getElementById('profile-lat').value = ngo.latitude || '';
    document.getElementById('profile-lon').value = ngo.longitude || '';
    document.getElementById('profile-phone').value = ngo.contact_phone || '';
    document.getElementById('profile-website').value = ngo.website || '';
    document.getElementById('profile-address').value = ngo.address || '';

    const modalEl = document.getElementById('profileModal');
    if (!profileModalInstance) profileModalInstance = new bootstrap.Modal(modalEl);
    profileModalInstance.show();
  }).catch(err => {
    showToast('Could not load profile', 'danger');
  });
}

async function saveProfileFromModal() {
  const payload = {
    name: document.getElementById('profile-name').value.trim(),
    description: document.getElementById('profile-description').value.trim(),
    area: document.getElementById('profile-area').value.trim(),
    country: document.getElementById('profile-country').value.trim(),
    latitude: document.getElementById('profile-lat').value.trim(),
    longitude: document.getElementById('profile-lon').value.trim(),
    contact_phone: document.getElementById('profile-phone').value.trim(),
    website: document.getElementById('profile-website').value.trim(),
    address: document.getElementById('profile-address').value.trim()
  };

  const r = await fetch('/api/ngo/profile/update', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)
  });
  const j = await r.json();
  if (!j.ok) { showToast('Save failed', 'danger'); return; }
  if (profileModalInstance) profileModalInstance.hide();
  showToast('Profile updated', 'success');
  await loadNGOProfile();
  await fetchAois();
  await fetchDashboardStats();
}

// --- Threshold Modal ---
function openThresholdModal(aoi) {
  document.getElementById('modal-aoi-id').value = aoi.id;
  document.getElementById('modal-aoi-name').textContent = aoi.name;
  document.getElementById('modal-threshold-input').value = Number(aoi.threshold).toFixed(2);
  const modalEl = document.getElementById('thresholdModal');
  if (!window.thresholdModalInstance) window.thresholdModalInstance = new bootstrap.Modal(modalEl);
  window.thresholdModalInstance.show();
}

async function saveThresholdFromModal() {
  const aoiId = parseInt(document.getElementById('modal-aoi-id').value, 10);
  const thr = parseFloat(document.getElementById('modal-threshold-input').value);
  if (isNaN(thr) || thr < 0 || thr > 1) {
    showToast('Threshold must be between 0 and 1', 'warning');
    return;
  }
  const r = await fetch('/api/aoi/update_threshold', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({aoi_id: aoiId, threshold: thr})
  });
  const j = await r.json();
  if (!j.ok) { showToast('Update failed', 'danger'); return; }
  if (window.thresholdModalInstance) window.thresholdModalInstance.hide();
  showToast('Threshold updated', 'success');
  await fetchAois();
  await fetchDashboardStats();
}

// --- Export CSV ---
function exportCsv() {
  const rows = [['AOI', 'Last NDVI', 'YoY %', 'Threshold', 'Status']];
  document.querySelectorAll('#aoi-stats-body tr').forEach(tr => {
    const cols = Array.from(tr.querySelectorAll('td')).map(td => td.innerText.trim());
    rows.push(cols);
  });

  let csvContent = rows.map(r => r.join(",")).join("\n");
  let blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  let url = URL.createObjectURL(blob);
  let a = document.createElement("a");
  a.href = url;
  a.download = "aoi_stats.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// --- Export PDF ---
function exportPdf() {
  const element = document.querySelector('.col-lg-8');
  html2canvas(element).then(canvas => {
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jspdf.jsPDF('l', 'pt', 'a4');
    const width = pdf.internal.pageSize.getWidth();
    const height = (canvas.height * width) / canvas.width;
    pdf.addImage(imgData, 'PNG', 0, 0, width, height);
    pdf.save("ngo_dashboard.pdf");
  });
}

// --- Comparison chart ---
async function renderComparisonChart(endYear = 2025) {
  try {
    const r = await fetch('/api/aois');
    const data = await r.json();
    if (!data.ok || !data.aois) return;

    const datasets = [];
    let comparisonYears = null;

    for (const a of data.aois) {
      const res = await fetch(`/api/ndvi_trend?aoi_id=${a.id}&start_year=2015&end_year=${endYear}`);
      const ndviData = await res.json();
      if (!ndviData.ok) continue;

      const years = ndviData.series.years;
      const values = ndviData.series.values;

      if (!comparisonYears) comparisonYears = years;

      const color = stringToHslColor(a.name, 70, 35);

      datasets.push({
        label: a.name,
        data: values,
        borderColor: color,
        fill: false,
        tension: 0.3,
        pointRadius: 1
      });
    }

    if (!comparisonYears) comparisonYears = Array.from({length: (endYear - 2015 + 1)}, (_,i)=>2015+i);

    const ctx = document.getElementById('ndvi-comparison-chart').getContext('2d');
    if (comparisonChart) comparisonChart.destroy();
    comparisonChart = new Chart(ctx, {
      type: 'line',
      data: { labels: comparisonYears, datasets: datasets },
      options: {
        responsive: true,
        plugins: { legend: { position: 'bottom', labels: { boxWidth:10 } } },
        scales: { y: { min: 0, max: 1, title: { display: true, text: 'NDVI' } } }
      }
    });
  } catch (err) {
    console.error("Comparison chart error", err);
  }
}

// --- Risk Pie ---
function renderRiskPie(stable, watch, alert) {
  const ctx = document.getElementById('risk-pie-chart').getContext('2d');
  if (riskPie) riskPie.destroy();
  riskPie = new Chart(ctx, {
    type: 'pie',
    data: {
      labels: ['Stable', 'Watch', 'Alert'],
      datasets: [{
        data: [stable, watch, alert],
        backgroundColor: ['#28a745', '#ffc107', '#dc3545']
      }]
    },
    options: { responsive: true }
  });
}
// --- AI Policy Recommendations ---
// async function fetchRecommendations() {
//   const div = document.getElementById('policy-recommendations');
//   if (!div) return;
//   div.innerHTML = '<em>Loading recommendations...</em>';

//   try {
//     const r = await fetch('/api/recommendations');
//     const j = await r.json();
//     if (!j.ok) {
//       div.innerHTML = '<span class="text-danger">Failed to load recommendations.</span>';
//       return;
//     }

//     const rec = j.recommendations;
//     let html = "";

//     // Gemini AI suggestion (if backend provided it)
//     if (rec.ai) {
//       html += `<div class="mb-2"><strong>🤖 AI Suggestion (Gemini):</strong><br>${rec.ai}</div>`;
//     }

//     // Rule-based fallback (always present)
//     if (rec.fallback && rec.fallback.length > 0) {
//       html += `<div><strong>📋 Rule-based Fallback:</strong><ul>`;
//       rec.fallback.forEach(item => {
//         html += `<li>${item}</li>`;
//       });
//       html += `</ul></div>`;
//     }

//     if (!html) {
//       html = '<span class="text-muted">No recommendations available.</span>';
//     }

//     div.innerHTML = html;
//   } catch (err) {
//     console.error('recommendations error', err);
//     div.innerHTML = '<span class="text-danger">Error fetching recommendations.</span>';
//   }
// }


// --- Page Init ---
document.addEventListener('DOMContentLoaded', function () {
  initMap();
  fetchAois();
  loadNGOProfile();
  fetchDashboardStats();

  document.getElementById('save-aoi-btn').addEventListener('click', saveAoi);
  const cb = document.getElementById('check-alerts-btn');
  if (cb) cb.addEventListener('click', checkAlerts);

  const sp = document.getElementById('save-profile-btn');
  if (sp) sp.addEventListener('click', saveProfileFromModal);

  const saveThr = document.getElementById('modal-save-threshold-btn');
  if (saveThr) saveThr.addEventListener('click', saveThresholdFromModal);

  const slider = document.getElementById('forecast-slider');
  if (slider) {
    const label = document.getElementById('forecast-year-label');
    slider.addEventListener('input', async (ev) => {
      const v = parseInt(ev.target.value, 10);
      label.textContent = v;
      await renderComparisonChart(v);
      await fetchAlertTrend(2015, v);
    });
  }

  const demoSwitch = document.getElementById('demoModeSwitch');
  if (demoSwitch) {
    demoSwitch.addEventListener('change', async function () {
      if (demoSwitch.checked) {
        renderDemoAlertTrend();
      } else {
        await fetchAlertTrend(2015, 2025);
      }
    });
  }


  // Wire up refresh button
  const refreshBtn = document.getElementById("refresh-recommend-btn");
  if (refreshBtn) refreshBtn.addEventListener("click", loadRecommendations);

  // Auto-load recommendations
  loadRecommendations();


});

// -----------------------------
// Policy Recommendations Loader
// -----------------------------
// -----------------------------
// Policy Recommendations Loader (with UI polish)
// -----------------------------
async function loadRecommendations() {
  const box = document.getElementById("recommendations-box");
  box.innerHTML = `<div class="text-muted small">Loading recommendations...</div>`;

  try {
    const resp = await fetch("/api/recommendations");
    const data = await resp.json();
    if (!data.ok) {
      box.innerHTML = `<div class="alert alert-danger">⚠️ Error loading recommendations.</div>`;
      return;
    }

    const recs = data.recommendations;
    let html = "";

    // ========================
    // Gemini AI Recommendation
    // ========================
    if (recs.ai) {
      // Markdown → HTML
      let aiHtml = marked.parse(recs.ai);

      // Enhance "Action / Rationale / Indicators" with badges
      aiHtml = aiHtml
        .replace(/(\*\*Action:\*\*)/gi, `<span class="badge bg-primary">🔹 Action</span>`)
        .replace(/(\*\*Rationale:\*\*)/gi, `<span class="badge bg-success">🟢 Rationale</span>`)
        .replace(/(\*\*Indicators?:\*\*)/gi, `<span class="badge bg-warning text-dark">📊 Indicators</span>`)
        .replace(/(\*\*Specific Steps:\*\*)/gi, `<span class="badge bg-info text-dark">🛠️ Steps</span>`);

      html += `
      <div class="card border-primary shadow-sm mb-3 fade-in">
        <div class="card-header bg-primary text-white d-flex justify-content-between align-items-center">
          <span>🤖 AI Suggestion (Gemini)</span>
          <button class="btn btn-sm btn-light" onclick="copyAIText()">📋 Copy</button>
        </div>
        <div class="card-body">
          ${aiHtml}
        </div>
        <div class="card-footer text-muted small">
          Generated on ${new Date().toLocaleString()}
        </div>
      </div>`;
    }

    // ========================
    // Rule-based Fallback
    // ========================
    if (recs.fallback && recs.fallback.length > 0) {
      html += `
      <div class="card border-secondary shadow-sm mb-3 fade-in">
        <div class="card-header bg-light text-dark">
          📋 Rule-based Fallback
        </div>
        <div class="card-body">
          <ul class="mb-0">` +
        recs.fallback.map(r => `<li>✅ ${r}</li>`).join("") +
        `</ul>
        </div>
      </div>`;
    }

    // ========================
    // If nothing found
    // ========================
    if (!html) {
      html = `<div class="text-muted small">No recommendations available.</div>`;
    }

    box.innerHTML = html;
  } catch (err) {
    console.error("Error loading recommendations", err);
    box.innerHTML = `<div class="alert alert-danger">⚠️ Failed to load recommendations.</div>`;
  }
}

// --- Copy-to-clipboard helper ---
function copyAIText() {
  const box = document.querySelector("#recommendations-box .card-body");
  if (!box) return;
  const text = box.innerText;
  navigator.clipboard.writeText(text).then(() => {
    alert("✅ AI recommendations copied to clipboard!");
  });
}



// --- Render Demo Stacked Area Chart ---
function renderDemoAlertTrend() {
  const ctx = document.getElementById('alert-trend-chart').getContext('2d');
  if (alertTrendChart) alertTrendChart.destroy();

  const years = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];
  const stable = [3, 2, 2, 1, 1, 1, 0, 0];
  const watch  = [0, 1, 1, 1, 1, 0, 1, 0];
  const alert  = [0, 0, 0, 1, 1, 2, 2, 3];

  alertTrendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: years,
      datasets: [
        {
          label: 'Stable',
          data: stable,
          fill: true,
          backgroundColor: 'rgba(40,167,69,0.4)',
          borderColor: '#28a745',
          tension: 0.3
        },
        {
          label: 'Watch',
          data: watch,
          fill: true,
          backgroundColor: 'rgba(255,193,7,0.4)',
          borderColor: '#ffc107',
          tension: 0.3
        },
        {
          label: 'Alert',
          data: alert,
          fill: true,
          backgroundColor: 'rgba(220,53,69,0.4)',
          borderColor: '#dc3545',
          tension: 0.3
        }
      ]
    },
    options: {
      responsive: true,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { stacked: true },
        y: { stacked: true, beginAtZero: true, title: { display: true, text: 'AOIs count' } }
      }
    }
  });
}
