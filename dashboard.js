(() => {
  'use strict';

  const PASSCODE = 'ad2026';
  const STORAGE_KEYS = {
    config: 'aed_inspection_config_v1',
    logs: 'aed_inspection_logs_v1',
    dashSource: 'aed_dashboard_source_v1',
    authSession: 'aed_dashboard_unlocked_v1'
  };

  let allRecords = [];
  let filteredRecords = [];
  let activeSourceMode = 'local'; // 'apps-script' | 'gviz' | 'local'

  const el = {
    lockScreen: document.getElementById('lockScreen'),
    dashboardApp: document.getElementById('dashboardApp'),
    unlockForm: document.getElementById('unlockForm'),
    passcodeInput: document.getElementById('passcodeInput'),
    togglePassBtn: document.getElementById('togglePassBtn'),
    passcodeError: document.getElementById('passcodeError'),
    lockBtn: document.getElementById('lockBtn'),
    dataSourceLabel: document.getElementById('dataSourceLabel'),
    sheetSourceInput: document.getElementById('sheetSourceInput'),
    connectSheetBtn: document.getElementById('connectSheetBtn'),
    useLocalBtn: document.getElementById('useLocalBtn'),
    refreshDataBtn: document.getElementById('refreshDataBtn'),
    printReportBtn: document.getElementById('printReportBtn'),
    fetchStatusBanner: document.getElementById('fetchStatusBanner'),
    printMeta: document.getElementById('printMeta'),
    // Filters
    datePreset: document.getElementById('datePreset'),
    customDateWrap: document.getElementById('customDateWrap'),
    startDateInput: document.getElementById('startDateInput'),
    endDateInput: document.getElementById('endDateInput'),
    locationFilter: document.getElementById('locationFilter'),
    staffFilter: document.getElementById('staffFilter'),
    markFilter: document.getElementById('markFilter'),
    tableSearchInput: document.getElementById('tableSearchInput'),
    // KPIs
    kpiTotal: document.getElementById('kpiTotal'),
    kpiTodaySub: document.getElementById('kpiTodaySub'),
    kpiReadyRate: document.getElementById('kpiReadyRate'),
    kpiReadyBar: document.getElementById('kpiReadyBar'),
    kpiOkSub: document.getElementById('kpiOkSub'),
    kpiFailCount: document.getElementById('kpiFailCount'),
    kpiFailSub: document.getElementById('kpiFailSub'),
    kpiInspectors: document.getElementById('kpiInspectors'),
    kpiDaysSub: document.getElementById('kpiDaysSub'),
    // Charts & Breakdowns
    dailyChartContainer: document.getElementById('dailyChartContainer'),
    donutChartContainer: document.getElementById('donutChartContainer'),
    inspectorBreakdown: document.getElementById('inspectorBreakdown'),
    locationBreakdown: document.getElementById('locationBreakdown'),
    // Table
    tableCount: document.getElementById('tableCount'),
    lastSyncText: document.getElementById('lastSyncText'),
    recordsTableBody: document.getElementById('recordsTableBody'),
    exportDashboardCsvBtn: document.getElementById('exportDashboardCsvBtn'),
    toastContainer: document.getElementById('toastContainer')
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    el.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 4200);
  }

  function setBanner(message, type = 'info') {
    if (!message) {
      el.fetchStatusBanner.className = 'fetch-banner hidden';
      el.fetchStatusBanner.textContent = '';
      return;
    }
    el.fetchStatusBanner.className = `fetch-banner ${type}`;
    el.fetchStatusBanner.textContent = message;
  }

  function loadSharedConfig() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.config) || '{}');
    } catch {
      return {};
    }
  }

  function saveSourceUrl(url) {
    localStorage.setItem(STORAGE_KEYS.dashSource, url);
    if (url.includes('script.google.com')) {
      const cfg = loadSharedConfig();
      cfg.gasWebAppUrl = url;
      localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(cfg));
    }
  }

  function getSavedSourceUrl() {
    const direct = localStorage.getItem(STORAGE_KEYS.dashSource);
    if (direct) return direct;
    const cfg = loadSharedConfig();
    return cfg.gasWebAppUrl || '';
  }

  function formatThaiDateTime(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return String(isoString || '-');
    return date.toLocaleString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function toDayKey(isoString) {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function formatShortThaiDay(dayKey) {
    const [y, m, d] = dayKey.split('-').map(Number);
    if (!y || !m || !d) return dayKey;
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
  }

  function isOkMark(mark) {
    return String(mark || '').includes('เช็คถูก');
  }

  function isFailMark(mark) {
    return String(mark || '').includes('กากบาท');
  }

  function normalizeRecord(raw, idx) {
    const checkedDate = raw.checkedAt ? new Date(raw.checkedAt) : new Date();
    const validIso = Number.isNaN(checkedDate.getTime()) ? new Date().toISOString() : checkedDate.toISOString();
    return {
      id: raw.id || `rec_${idx}`,
      checkedAt: validIso,
      staff: String(raw.staff || 'ไม่ระบุชื่อ').trim(),
      mark: String(raw.mark || '-').trim(),
      location: String(raw.location || 'เครื่อง AED หลัก').trim(),
      subChecks: Array.isArray(raw.subChecks)
        ? raw.subChecks
        : String(raw.subChecks || '').split(/\s*,\s*/).filter(Boolean),
      notes: String(raw.notes || '').trim(),
      telegramStatus: String(raw.telegramStatus || '').trim()
    };
  }

  // Parse Google Sheet URL -> Spreadsheet ID & optional gid
  function parseGoogleSheetUrl(url) {
    const idMatch = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (!idMatch) return null;
    const gidMatch = url.match(/[?#&]gid=([0-9]+)/);
    return {
      sheetId: idMatch[1],
      gid: gidMatch ? gidMatch[1] : null
    };
  }

  function parseGvizDate(cell) {
    if (!cell) return new Date().toISOString();
    const val = cell.v ?? cell.f;
    if (typeof val === 'string') {
      const m = val.match(/^Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)/);
      if (m) {
        const d = new Date(
          Number(m[1]),
          Number(m[2]),
          Number(m[3]),
          Number(m[4] || 0),
          Number(m[5] || 0),
          Number(m[6] || 0)
        );
        return d.toISOString();
      }
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    }
    if (cell.f) {
      const parsedF = new Date(cell.f);
      if (!Number.isNaN(parsedF.getTime())) return parsedF.toISOString();
    }
    return new Date().toISOString();
  }

  function detectColumnsFromLabels(labels) {
    const findIdx = (patterns, fallback) => {
      for (let i = 0; i < labels.length; i++) {
        const label = String(labels[i] || '').toLowerCase();
        if (patterns.some((p) => label.includes(p))) return i;
      }
      return fallback;
    };

    return {
      timestamp: findIdx(['ประทับเวลา', 'timestamp'], 0),
      checkedAt: findIdx(['checked at', 'วัน-เวลา', 'วันที่ตรวจ'], -1),
      staff: findIdx(['ชื่อเจ้าหน้าที่', 'เจ้าหน้าที่', 'staff'], 1),
      mark: findIdx(['เครื่องหมาย', 'สถานะเครื่อง', 'mark'], 2),
      location: findIdx(['จุดติดตั้ง', 'สถานที่', 'location'], -1),
      subChecks: findIdx(['รายการตรวจย่อย', 'subcheck'], -1),
      notes: findIdx(['หมายเหตุ', 'รายละเอียด', 'note'], -1),
      telegramStatus: findIdx(['สถานะ telegram', 'telegram'], -1)
    };
  }

  async function fetchFromAppsScript(url) {
    const separator = url.includes('?') ? '&' : '?';
    const targetUrl = `${url}${separator}passcode=${encodeURIComponent(PASSCODE)}`;
    const res = await fetch(targetUrl, { method: 'GET' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || 'ไม่สามารถอ่านข้อมูลจาก Apps Script ได้');
    }
    activeSourceMode = 'apps-script';
    allRecords = (data.records || []).map(normalizeRecord);
    el.dataSourceLabel.textContent = `แหล่งข้อมูล: Google Sheet (${data.spreadsheetTitle || 'เชื่อมต่อแล้ว'} • ชีต ${data.sheetName || '-'})`;
    setBanner(`เชื่อมต่อ Google Sheet สำเร็จ ดึงข้อมูลทั้งหมด ${allRecords.length} รายการ`, 'ok');
  }

  async function fetchFromGvizSheet(sheetInfo) {
    const gidParam = sheetInfo.gid ? `&gid=${encodeURIComponent(sheetInfo.gid)}` : '';
    const gvizUrl = `https://docs.google.com/spreadsheets/d/${sheetInfo.sheetId}/gviz/tq?tqx=out:json${gidParam}`;
    const res = await fetch(gvizUrl);
    if (!res.ok) {
      throw new Error(`ไม่สามารถเข้าถึง Google Sheet (HTTP ${res.status}) — ตรวจสอบว่าเปิดแชร์แบบ "ทุกคนที่มีลิงก์อ่านได้" แล้ว`);
    }
    const text = await res.text();
    const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);?\s*$/);
    if (!match) {
      throw new Error('Google Sheet ยังไม่ได้เปิดสิทธิ์แชร์แบบสาธารณะ (Anyone with the link) หรือรูปแบบไม่ถูกต้อง');
    }
    const payload = JSON.parse(match[1]);
    if (payload.status === 'error') {
      throw new Error(payload.errors?.[0]?.detailed_message || 'อ่านข้อมูลจาก Google Sheet ไม่สำเร็จ');
    }

    const cols = (payload.table?.cols || []).map((c) => c.label || '');
    const rows = payload.table?.rows || [];
    const colMap = detectColumnsFromLabels(cols);

    const parsed = [];
    rows.forEach((row, idx) => {
      const cells = row.c || [];
      const getVal = (i) => (i >= 0 && cells[i] ? (cells[i].f ?? cells[i].v ?? '') : '');
      const staff = String(getVal(colMap.staff)).trim();
      const mark = String(getVal(colMap.mark)).trim();
      if (!staff && !mark) return;

      const dateCell = colMap.checkedAt >= 0 && cells[colMap.checkedAt]?.v
        ? cells[colMap.checkedAt]
        : cells[colMap.timestamp];

      const subRaw = String(getVal(colMap.subChecks)).trim();
      parsed.push(normalizeRecord({
        id: `gviz_${idx}`,
        checkedAt: parseGvizDate(dateCell),
        staff: staff || 'ไม่ระบุชื่อ',
        mark: mark || '-',
        location: String(getVal(colMap.location)).trim() || 'เครื่อง AED หลัก',
        subChecks: subRaw ? subRaw.split(/\s*,\s*/).filter(Boolean) : [],
        notes: String(getVal(colMap.notes)).trim(),
        telegramStatus: String(getVal(colMap.telegramStatus)).trim()
      }, idx));
    });

    parsed.sort((a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime());
    activeSourceMode = 'gviz';
    allRecords = parsed;
    el.dataSourceLabel.textContent = 'แหล่งข้อมูล: Google Sheet (Public / View Link)';
    setBanner(`ดึงข้อมูลจาก Google Sheet สำเร็จ ${allRecords.length} รายการ`, 'ok');
  }

  function loadLocalLogs() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.logs) || '[]');
      allRecords = Array.isArray(raw) ? raw.map(normalizeRecord) : [];
    } catch {
      allRecords = [];
    }
    allRecords.sort((a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime());
    activeSourceMode = 'local';
    el.dataSourceLabel.textContent = 'แหล่งข้อมูล: ข้อมูลที่บันทึกไว้ในเบราว์เซอร์เครื่องนี้ (Local)';
    if (allRecords.length === 0) {
      setBanner('ยังไม่มีข้อมูลในเครื่อง และยังไม่ได้เชื่อมต่อ Google Sheet — สามารถวางลิงก์ Google Sheet หรือ Apps Script ด้านบนเพื่อดึงข้อมูลได้', 'warn');
    } else {
      setBanner(`กำลังแสดงข้อมูลจากในเครื่อง ${allRecords.length} รายการ (หากต้องการดูข้อมูลรวมจาก Google Sheet ให้วางลิงก์ด้านบน)`, 'info');
    }
  }

  async function loadDashboardData(forceLocal = false) {
    const url = el.sheetSourceInput.value.trim();
    el.refreshDataBtn.disabled = true;

    try {
      if (!forceLocal && url) {
        saveSourceUrl(url);
        const sheetInfo = parseGoogleSheetUrl(url);
        if (url.includes('script.google.com') || url.includes('/exec')) {
          await fetchFromAppsScript(url);
        } else if (sheetInfo) {
          await fetchFromGvizSheet(sheetInfo);
        } else {
          throw new Error('รูปแบบ URL ไม่ถูกต้อง กรุณาใส่ลิงก์ Google Apps Script (.../exec) หรือ Google Sheets');
        }
      } else {
        loadLocalLogs();
      }
    } catch (err) {
      setBanner(`เชื่อมต่อ Google Sheet ไม่สำเร็จ: ${err.message} — ระบบแสดงข้อมูลในเครื่องแทน`, 'error');
      showToast(err.message, 'error');
      loadLocalLogs();
    } finally {
      el.refreshDataBtn.disabled = false;
      el.lastSyncText.textContent = `อัปเดตล่าสุด: ${formatThaiDateTime(new Date().toISOString())}`;
      populateFilterDropdowns();
      applyFiltersAndRender();
    }
  }

  function populateFilterDropdowns() {
    const prevLoc = el.locationFilter.value;
    const prevStaff = el.staffFilter.value;

    const locations = Array.from(new Set(allRecords.map((r) => r.location).filter(Boolean))).sort();
    const staffs = Array.from(new Set(allRecords.map((r) => r.staff).filter(Boolean))).sort();

    el.locationFilter.innerHTML = '<option value="all">ทุกจุดติดตั้ง</option>' +
      locations.map((loc) => `<option value="${escapeHtml(loc)}">${escapeHtml(loc)}</option>`).join('');
    el.staffFilter.innerHTML = '<option value="all">ทุกท่าน</option>' +
      staffs.map((st) => `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`).join('');

    if (locations.includes(prevLoc)) el.locationFilter.value = prevLoc;
    if (staffs.includes(prevStaff)) el.staffFilter.value = prevStaff;
  }

  function getDateBounds() {
    const preset = el.datePreset.value;
    const now = new Date();
    const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

    if (preset === 'today') {
      return { start: startOfDay(now), end: endOfDay(now) };
    }
    if (preset === '7d') {
      const s = startOfDay(now);
      s.setDate(s.getDate() - 6);
      return { start: s, end: endOfDay(now) };
    }
    if (preset === '30d') {
      const s = startOfDay(now);
      s.setDate(s.getDate() - 29);
      return { start: s, end: endOfDay(now) };
    }
    if (preset === 'custom') {
      const s = el.startDateInput.value ? startOfDay(new Date(el.startDateInput.value)) : null;
      const e = el.endDateInput.value ? endOfDay(new Date(el.endDateInput.value)) : null;
      return { start: s, end: e };
    }
    return { start: null, end: null };
  }

  function applyFiltersAndRender() {
    const { start, end } = getDateBounds();
    const loc = el.locationFilter.value;
    const staff = el.staffFilter.value;
    const mark = el.markFilter.value;
    const query = el.tableSearchInput.value.trim().toLowerCase();

    filteredRecords = allRecords.filter((rec) => {
      const dt = new Date(rec.checkedAt);
      if (start && dt < start) return false;
      if (end && dt > end) return false;
      if (loc !== 'all' && rec.location !== loc) return false;
      if (staff !== 'all' && rec.staff !== staff) return false;
      if (mark !== 'all' && rec.mark !== mark) return false;
      if (query) {
        const hay = `${rec.staff} ${rec.location} ${rec.notes} ${rec.subChecks.join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    el.printMeta.textContent = `พิมพ์เมื่อ: ${formatThaiDateTime(new Date().toISOString())} | จำนวน ${filteredRecords.length} รายการ`;

    renderKPIs();
    renderDailyChart();
    renderDonutChart();
    renderInspectorBreakdown();
    renderLocationBreakdown();
    renderTable();
  }

  function renderKPIs() {
    const total = filteredRecords.length;
    const okCount = filteredRecords.filter((r) => isOkMark(r.mark)).length;
    const failCount = filteredRecords.filter((r) => isFailMark(r.mark)).length;
    const todayKey = toDayKey(new Date().toISOString());
    const todayCount = allRecords.filter((r) => toDayKey(r.checkedAt) === todayKey).length;

    const rate = total > 0 ? Math.round((okCount / total) * 100) : 0;
    const uniqueStaff = new Set(filteredRecords.map((r) => r.staff)).size;
    const uniqueDays = new Set(filteredRecords.map((r) => toDayKey(r.checkedAt)).filter(Boolean)).size;

    el.kpiTotal.textContent = total.toLocaleString('th-TH');
    el.kpiTodaySub.textContent = `วันนี้ ${todayCount} ครั้ง (ทั้งหมดทุกช่วง ${allRecords.length})`;
    el.kpiReadyRate.textContent = `${rate}%`;
    el.kpiReadyBar.style.width = `${rate}%`;
    el.kpiOkSub.textContent = `เครื่องหมายเช็คถูก ${okCount} ครั้ง`;
    el.kpiFailCount.textContent = failCount.toLocaleString('th-TH');

    if (failCount > 0) {
      const latestFail = filteredRecords.find((r) => isFailMark(r.mark));
      el.kpiFailSub.textContent = `ล่าสุด: ${formatThaiDateTime(latestFail.checkedAt)}`;
    } else {
      el.kpiFailSub.textContent = 'ปกติ ไม่พบรายการผิดปกติ';
    }

    el.kpiInspectors.textContent = uniqueStaff;
    el.kpiDaysSub.textContent = `ครอบคลุม ${uniqueDays} วัน`;
  }

  function renderDailyChart() {
    if (filteredRecords.length === 0) {
      el.dailyChartContainer.innerHTML = '<div class="chart-empty">ไม่มีข้อมูลในช่วงเวลาที่เลือก</div>';
      return;
    }

    const byDay = new Map();
    filteredRecords.forEach((rec) => {
      const key = toDayKey(rec.checkedAt);
      if (!key) return;
      if (!byDay.has(key)) byDay.set(key, { key, ok: 0, fail: 0 });
      const entry = byDay.get(key);
      if (isFailMark(rec.mark)) entry.fail += 1;
      else entry.ok += 1;
    });

    const days = Array.from(byDay.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-14); // Show up to 14 recent active days for crisp readability

    const maxVal = Math.max(1, ...days.map((d) => d.ok + d.fail));
    const svgW = 620;
    const svgH = 220;
    const padL = 32;
    const padR = 12;
    const padT = 16;
    const padB = 34;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const slotW = plotW / days.length;
    const barW = Math.min(34, Math.max(12, slotW * 0.56));

    const gridLines = [0, 0.5, 1].map((ratio) => {
      const y = padT + plotH * (1 - ratio);
      const val = Math.round(maxVal * ratio);
      return `
        <line x1="${padL}" y1="${y}" x2="${svgW - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3 3"/>
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${val}</text>
      `;
    }).join('');

    const bars = days.map((d, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const x = cx - barW / 2;
      const okH = (d.ok / maxVal) * plotH;
      const failH = (d.fail / maxVal) * plotH;
      const okY = padT + plotH - okH;
      const failY = okY - failH;
      const label = formatShortThaiDay(d.key);

      return `
        <g class="bar-group">
          <title>${escapeHtml(label)}: เช็คถูก ${d.ok} ครั้ง, กากบาท ${d.fail} ครั้ง</title>
          ${d.ok > 0 ? `<rect x="${x}" y="${okY}" width="${barW}" height="${okH}" rx="4" fill="#16a34a"/>` : ''}
          ${d.fail > 0 ? `<rect x="${x}" y="${failY}" width="${barW}" height="${failH}" rx="4" fill="#dc2626"/>` : ''}
          <text x="${cx}" y="${svgH - 12}" text-anchor="middle" font-size="10.5" fill="#475569">${escapeHtml(label)}</text>
        </g>
      `;
    }).join('');

    el.dailyChartContainer.innerHTML = `
      <svg viewBox="0 0 ${svgW} ${svgH}" class="svg-chart" role="img" aria-label="กราฟแนวโน้มการตรวจเช็ครายวัน">
        ${gridLines}
        ${bars}
      </svg>
    `;
  }

  function renderDonutChart() {
    const total = filteredRecords.length;
    if (total === 0) {
      el.donutChartContainer.innerHTML = '<div class="chart-empty">ไม่มีข้อมูลในช่วงเวลาที่เลือก</div>';
      return;
    }

    const okCount = filteredRecords.filter((r) => isOkMark(r.mark)).length;
    const failCount = filteredRecords.filter((r) => isFailMark(r.mark)).length;
    const otherCount = Math.max(0, total - okCount - failCount);

    const r = 64;
    const c = 2 * Math.PI * r;
    const okLen = (okCount / total) * c;
    const failLen = (failCount / total) * c;
    const pct = Math.round((okCount / total) * 100);

    el.donutChartContainer.innerHTML = `
      <div class="donut-layout">
        <svg viewBox="0 0 180 180" class="donut-svg" role="img" aria-label="สัดส่วนสถานะเครื่อง AED">
          <circle cx="90" cy="90" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="22"/>
          ${okCount > 0 ? `<circle cx="90" cy="90" r="${r}" fill="none" stroke="#16a34a" stroke-width="22" stroke-dasharray="${okLen} ${c}" transform="rotate(-90 90 90)"/>` : ''}
          ${failCount > 0 ? `<circle cx="90" cy="90" r="${r}" fill="none" stroke="#dc2626" stroke-width="22" stroke-dasharray="${failLen} ${c}" stroke-dashoffset="${-okLen}" transform="rotate(-90 90 90)"/>` : ''}
          <text x="90" y="86" text-anchor="middle" font-size="24" font-weight="700" fill="#0f172a">${pct}%</text>
          <text x="90" y="106" text-anchor="middle" font-size="11.5" fill="#64748b">พร้อมใช้งาน</text>
        </svg>
        <div class="donut-stats">
          <div class="donut-stat-row">
            <span class="legend-item"><i class="dot ok"></i>เครื่องหมายเช็คถูก</span>
            <strong>${okCount} ครั้ง</strong>
          </div>
          <div class="donut-stat-row">
            <span class="legend-item"><i class="dot fail"></i>เครื่องหมายกากบาท</span>
            <strong>${failCount} ครั้ง</strong>
          </div>
          ${otherCount > 0 ? `
          <div class="donut-stat-row">
            <span class="legend-item"><i class="dot neutral"></i>อื่นๆ</span>
            <strong>${otherCount} ครั้ง</strong>
          </div>` : ''}
        </div>
      </div>
    `;
  }

  function renderInspectorBreakdown() {
    if (filteredRecords.length === 0) {
      el.inspectorBreakdown.innerHTML = '<div class="chart-empty">ยังไม่มีข้อมูล</div>';
      return;
    }

    const map = new Map();
    filteredRecords.forEach((rec) => {
      if (!map.has(rec.staff)) {
        map.set(rec.staff, { staff: rec.staff, total: 0, ok: 0, fail: 0, latest: rec.checkedAt });
      }
      const item = map.get(rec.staff);
      item.total += 1;
      if (isFailMark(rec.mark)) item.fail += 1;
      else if (isOkMark(rec.mark)) item.ok += 1;
      if (new Date(rec.checkedAt) > new Date(item.latest)) item.latest = rec.checkedAt;
    });

    const list = Array.from(map.values()).sort((a, b) => b.total - a.total);
    const maxTotal = Math.max(1, list[0].total);

    el.inspectorBreakdown.innerHTML = list.map((item) => {
      const okPct = (item.ok / maxTotal) * 100;
      const failPct = (item.fail / maxTotal) * 100;
      return `
        <div class="breakdown-row">
          <div class="breakdown-head">
            <span class="breakdown-name">${escapeHtml(item.staff)}</span>
            <span class="breakdown-count">
              <strong>${item.total}</strong> ครั้ง
              (✓ ${item.ok}${item.fail > 0 ? ` / ✕ ${item.fail}` : ''})
            </span>
          </div>
          <div class="stacked-track">
            <div class="stacked-ok" style="width: ${okPct}%"></div>
            <div class="stacked-fail" style="width: ${failPct}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderLocationBreakdown() {
    if (filteredRecords.length === 0) {
      el.locationBreakdown.innerHTML = '<div class="chart-empty">ยังไม่มีข้อมูล</div>';
      return;
    }

    const map = new Map();
    filteredRecords.forEach((rec) => {
      if (!map.has(rec.location)) {
        map.set(rec.location, {
          location: rec.location,
          total: 0,
          ok: 0,
          fail: 0,
          latestRecord: rec
        });
      }
      const item = map.get(rec.location);
      item.total += 1;
      if (isFailMark(rec.mark)) item.fail += 1;
      else if (isOkMark(rec.mark)) item.ok += 1;
      if (new Date(rec.checkedAt) > new Date(item.latestRecord.checkedAt)) {
        item.latestRecord = rec;
      }
    });

    const items = Array.from(map.values());
    el.locationBreakdown.innerHTML = items.map((item) => {
      const latestFail = isFailMark(item.latestRecord.mark);
      const badgeClass = latestFail ? 'fail' : 'ok';
      const badgeLabel = latestFail ? '✕ ผิดปกติล่าสุด' : '✓ พร้อมใช้งาน';
      return `
        <div class="location-card">
          <div class="location-card-top">
            <strong>${escapeHtml(item.location)}</strong>
            <span class="history-mark ${badgeClass}">${badgeLabel}</span>
          </div>
          <div class="location-card-meta">
            ตรวจแล้ว ${item.total} ครั้ง (✓ ${item.ok} / ✕ ${item.fail})
          </div>
          <div class="location-card-meta">
            ล่าสุดโดย ${escapeHtml(item.latestRecord.staff)} • ${escapeHtml(formatThaiDateTime(item.latestRecord.checkedAt))}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderTable() {
    el.tableCount.textContent = filteredRecords.length;
    if (filteredRecords.length === 0) {
      el.recordsTableBody.innerHTML = '<tr><td colspan="5" class="table-empty">ไม่พบข้อมูลตามเงื่อนไขที่เลือก</td></tr>';
      return;
    }

    el.recordsTableBody.innerHTML = filteredRecords.slice(0, 200).map((rec) => {
      const fail = isFailMark(rec.mark);
      const badge = fail
        ? '<span class="history-mark fail">✕ เครื่องหมายกากบาท</span>'
        : '<span class="history-mark ok">✓ เครื่องหมายเช็คถูก</span>';

      const extraParts = [];
      if (rec.subChecks?.length) extraParts.push(`ตรวจย่อย: ${rec.subChecks.join(', ')}`);
      if (rec.notes) extraParts.push(rec.notes);

      return `
        <tr>
          <td class="nowrap">${escapeHtml(formatThaiDateTime(rec.checkedAt))}</td>
          <td><strong>${escapeHtml(rec.staff)}</strong></td>
          <td>${badge}</td>
          <td>${escapeHtml(rec.location)}</td>
          <td>${extraParts.length ? escapeHtml(extraParts.join(' | ')) : '<span class="muted">-</span>'}</td>
        </tr>
      `;
    }).join('');
  }

  function csvSafeCell(value) {
    let str = String(value ?? '');
    if (/^[=+\-@]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  function exportFilteredCsv() {
    if (filteredRecords.length === 0) {
      showToast('ไม่มีข้อมูลสำหรับส่งออก', 'warning');
      return;
    }
    const headers = ['วัน-เวลาที่ตรวจ', 'เจ้าหน้าที่', 'สถานะหน้าเครื่อง', 'จุดติดตั้ง', 'รายการตรวจย่อย', 'หมายเหตุ'];
    const rows = filteredRecords.map((r) => [
      formatThaiDateTime(r.checkedAt),
      r.staff,
      r.mark,
      r.location,
      (r.subChecks || []).join('; '),
      r.notes || ''
    ].map(csvSafeCell).join(','));

    const csv = `\uFEFF${headers.map(csvSafeCell).join(',')}\r\n${rows.join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aed-dashboard-summary-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('ส่งออกไฟล์ CSV เรียบร้อยแล้ว', 'success');
  }

  function unlockDashboard() {
    sessionStorage.setItem(STORAGE_KEYS.authSession, '1');
    el.lockScreen.classList.add('hidden');
    el.dashboardApp.classList.remove('hidden');
    el.sheetSourceInput.value = getSavedSourceUrl();
    loadDashboardData(false);
  }

  function lockDashboard() {
    sessionStorage.removeItem(STORAGE_KEYS.authSession);
    el.passcodeInput.value = '';
    el.passcodeError.classList.add('hidden');
    el.dashboardApp.classList.add('hidden');
    el.lockScreen.classList.remove('hidden');
    el.passcodeInput.focus();
  }

  function bindEvents() {
    el.togglePassBtn.addEventListener('click', () => {
      const showing = el.passcodeInput.type === 'text';
      el.passcodeInput.type = showing ? 'password' : 'text';
      el.togglePassBtn.textContent = showing ? 'แสดง' : 'ซ่อน';
    });

    el.unlockForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const entered = el.passcodeInput.value.trim();
      if (entered === PASSCODE) {
        el.passcodeError.classList.add('hidden');
        unlockDashboard();
      } else {
        el.passcodeError.classList.remove('hidden');
        el.passcodeInput.select();
      }
    });

    el.lockBtn.addEventListener('click', lockDashboard);
    el.connectSheetBtn.addEventListener('click', () => loadDashboardData(false));
    el.refreshDataBtn.addEventListener('click', () => loadDashboardData(activeSourceMode === 'local'));
    el.useLocalBtn.addEventListener('click', () => loadDashboardData(true));
    el.printReportBtn.addEventListener('click', () => window.print());
    el.exportDashboardCsvBtn.addEventListener('click', exportFilteredCsv);

    el.datePreset.addEventListener('change', () => {
      el.customDateWrap.classList.toggle('hidden', el.datePreset.value !== 'custom');
      applyFiltersAndRender();
    });

    [
      el.startDateInput,
      el.endDateInput,
      el.locationFilter,
      el.staffFilter,
      el.markFilter,
      el.tableSearchInput
    ].forEach((input) => {
      input.addEventListener('input', applyFiltersAndRender);
      input.addEventListener('change', applyFiltersAndRender);
    });
  }

  function init() {
    bindEvents();
    if (sessionStorage.getItem(STORAGE_KEYS.authSession) === '1') {
      unlockDashboard();
    }
  }

  init();
})();

