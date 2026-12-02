(() => {
  'use strict';

  const PASSCODE = 'ad2026';
  const DEFAULT_SHEET_URL = 'https://docs.google.com/spreadsheets/d/1yPmiLhWgoHkrrTNVqSVTHh4zvhcaiqqzjrHRcjhiO4Q/edit?gid=402523599#gid=402523599';
  const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];
  const THAI_MONTHS_SHORT = [
    'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
    'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
  ];

  const STORAGE_KEYS = {
    config: 'aed_inspection_config_v1',
    logs: 'aed_inspection_logs_v1',
    dashSource: 'aed_dashboard_source_v1',
    authSession: 'aed_dashboard_unlocked_v1'
  };

  let allRecords = [];
  let filteredRecords = [];
  let yearlySummaryRows = [];
  let monthlySummaryRows = [];
  let activeSourceMode = 'gviz'; // 'apps-script' | 'gviz' | 'local'
  let currentPage = 1;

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
    useHistorySheetBtn: document.getElementById('useHistorySheetBtn'),
    useLocalBtn: document.getElementById('useLocalBtn'),
    refreshDataBtn: document.getElementById('refreshDataBtn'),
    printReportBtn: document.getElementById('printReportBtn'),
    fetchStatusBanner: document.getElementById('fetchStatusBanner'),
    printMeta: document.getElementById('printMeta'),
    // Filters
    datePreset: document.getElementById('datePreset'),
    yearFilter: document.getElementById('yearFilter'),
    monthFilter: document.getElementById('monthFilter'),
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
    // Yearly & Monthly Summaries
    yearTabsBar: document.getElementById('yearTabsBar'),
    monthlyCardTitle: document.getElementById('monthlyCardTitle'),
    perYearCardsGrid: document.getElementById('perYearCardsGrid'),
    yearlyChartContainer: document.getElementById('yearlyChartContainer'),
    yearlyTableBody: document.getElementById('yearlyTableBody'),
    exportYearlyCsvBtn: document.getElementById('exportYearlyCsvBtn'),
    monthlyChartContainer: document.getElementById('monthlyChartContainer'),
    monthlyTableBody: document.getElementById('monthlyTableBody'),
    exportMonthlyCsvBtn: document.getElementById('exportMonthlyCsvBtn'),
    // Charts & Breakdowns
    dailyChartContainer: document.getElementById('dailyChartContainer'),
    donutChartContainer: document.getElementById('donutChartContainer'),
    inspectorBreakdown: document.getElementById('inspectorBreakdown'),
    locationBreakdown: document.getElementById('locationBreakdown'),
    // Table & Pagination
    tableCount: document.getElementById('tableCount'),
    lastSyncText: document.getElementById('lastSyncText'),
    pageSizeSelect: document.getElementById('pageSizeSelect'),
    recordsTableBody: document.getElementById('recordsTableBody'),
    paginationBar: document.getElementById('paginationBar'),
    paginationInfo: document.getElementById('paginationInfo'),
    prevPageBtn: document.getElementById('prevPageBtn'),
    nextPageBtn: document.getElementById('nextPageBtn'),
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

  function cleanText(value) {
    return String(value ?? '').replace(/\s+/g, ' ').trim();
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
    return cfg.gasWebAppUrl || DEFAULT_SHEET_URL;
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
    const validDate = Number.isNaN(checkedDate.getTime()) ? new Date() : checkedDate;
    return {
      id: raw.id || `rec_${idx}`,
      checkedAt: validDate.toISOString(),
      year: validDate.getFullYear(),
      month: validDate.getMonth(), // 0..11
      dayKey: toDayKey(validDate.toISOString()),
      staff: cleanText(raw.staff) || 'ไม่ระบุชื่อ',
      mark: cleanText(raw.mark) || '-',
      location: cleanText(raw.location) || 'เครื่อง AED หลัก',
      subChecks: Array.isArray(raw.subChecks)
        ? raw.subChecks.map(cleanText).filter(Boolean)
        : cleanText(raw.subChecks).split(/\s*,\s*/).filter(Boolean),
      notes: cleanText(raw.notes),
      telegramStatus: cleanText(raw.telegramStatus)
    };
  }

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

  async function readGvizRecords(sheetInfo) {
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
      const staff = cleanText(getVal(colMap.staff));
      const mark = cleanText(getVal(colMap.mark));
      if (!staff && !mark) return;

      const dateCell = colMap.checkedAt >= 0 && cells[colMap.checkedAt]?.v
        ? cells[colMap.checkedAt]
        : cells[colMap.timestamp];

      const subRaw = cleanText(getVal(colMap.subChecks));
      parsed.push(normalizeRecord({
        id: `gviz_${idx}`,
        checkedAt: parseGvizDate(dateCell),
        staff: staff || 'ไม่ระบุชื่อ',
        mark: mark || '-',
        location: cleanText(getVal(colMap.location)) || 'เครื่อง AED หลัก',
        subChecks: subRaw ? subRaw.split(/\s*,\s*/).filter(Boolean) : [],
        notes: cleanText(getVal(colMap.notes)),
        telegramStatus: cleanText(getVal(colMap.telegramStatus))
      }, idx));
    });

    return parsed;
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
    let records = (data.records || []).map(normalizeRecord);
    let sheetInfoLabel = data.sheetName || '-';

    // หาก Apps Script ยังเป็นเวอร์ชันเดิมที่ดึงเฉพาะชีต AED_Inspection_Logs
    // ให้ดึงข้อมูลประวัติย้อนหลัง 2023-ปัจจุบัน จากชีตคำตอบ Google Form มารวมให้อัตโนมัติ
    if (data.sheetName === 'AED_Inspection_Logs') {
      try {
        const histInfo = parseGoogleSheetUrl(DEFAULT_SHEET_URL);
        const histRecords = await readGvizRecords(histInfo);
        if (histRecords.length > 0) {
          records = [...records, ...histRecords];
          sheetInfoLabel = `${data.sheetName} + ประวัติ 2023-ปัจจุบัน`;
        }
      } catch {
        // Ignore if historical sheet is unavailable
      }
    }

    records.sort((a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime());
    allRecords = records;
    el.dataSourceLabel.textContent = `แหล่งข้อมูล: Google Sheet (${data.spreadsheetTitle || 'เชื่อมต่อแล้ว'} • ชีต ${sheetInfoLabel})`;
    setBanner(`เชื่อมต่อ Google Sheet สำเร็จ ดึงข้อมูลทั้งหมด ${allRecords.length.toLocaleString('th-TH')} รายการ`, 'ok');
  }

  async function fetchFromGvizSheet(sheetInfo) {
    const parsed = await readGvizRecords(sheetInfo);
    parsed.sort((a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime());
    activeSourceMode = 'gviz';
    allRecords = parsed;
    el.dataSourceLabel.textContent = 'แหล่งข้อมูล: Google Sheet (ฟอร์มเช็คเครื่อง AED)';
    setBanner(`ดึงข้อมูลจาก Google Sheet สำเร็จ ${allRecords.length.toLocaleString('th-TH')} รายการ (ปี 2023 - ปัจจุบัน)`, 'ok');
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
      setBanner('ยังไม่มีข้อมูลในเครื่อง — วางลิงก์ Google Sheet หรือ Apps Script ด้านบนแล้วกด "ดึงข้อมูล"', 'warn');
    } else {
      setBanner(`กำลังแสดงข้อมูลจากในเครื่อง ${allRecords.length} รายการ`, 'info');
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
      currentPage = 1;
      applyFiltersAndRender();
    }
  }

  function populateFilterDropdowns() {
    const prevYear = el.yearFilter.value;
    const prevLoc = el.locationFilter.value;
    const prevStaff = el.staffFilter.value;

    const years = Array.from(new Set(allRecords.map((r) => r.year))).sort((a, b) => b - a);
    const locations = Array.from(new Set(allRecords.map((r) => r.location).filter(Boolean))).sort();
    const staffs = Array.from(new Set(allRecords.map((r) => r.staff).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'th'));

    el.yearFilter.innerHTML = '<option value="all">ทุกปี</option>' +
      years.map((y) => `<option value="${y}">${y} (พ.ศ. ${y + 543})</option>`).join('');
    el.locationFilter.innerHTML = '<option value="all">ทุกจุดติดตั้ง</option>' +
      locations.map((loc) => `<option value="${escapeHtml(loc)}">${escapeHtml(loc)}</option>`).join('');
    el.staffFilter.innerHTML = '<option value="all">ทุกท่าน</option>' +
      staffs.map((st) => `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`).join('');

    if (years.map(String).includes(prevYear)) el.yearFilter.value = prevYear;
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

  function matchesCommonFilters(rec, { ignoreYear = false, ignoreMonth = false } = {}) {
    const { start, end } = getDateBounds();
    const yearVal = el.yearFilter.value;
    const monthVal = el.monthFilter.value;
    const loc = el.locationFilter.value;
    const staff = el.staffFilter.value;
    const mark = el.markFilter.value;
    const query = el.tableSearchInput.value.trim().toLowerCase();

    const dt = new Date(rec.checkedAt);
    if (start && dt < start) return false;
    if (end && dt > end) return false;
    if (!ignoreYear && yearVal !== 'all' && rec.year !== Number(yearVal)) return false;
    if (!ignoreMonth && monthVal !== 'all' && rec.month !== Number(monthVal)) return false;
    if (loc !== 'all' && rec.location !== loc) return false;
    if (staff !== 'all' && rec.staff !== staff) return false;
    if (mark !== 'all' && rec.mark !== mark) return false;
    if (query) {
      const hay = `${rec.staff} ${rec.location} ${rec.notes} ${rec.subChecks.join(' ')}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  }

  function applyFiltersAndRender() {
    filteredRecords = allRecords.filter((rec) => matchesCommonFilters(rec));
    el.printMeta.textContent = `พิมพ์เมื่อ: ${formatThaiDateTime(new Date().toISOString())} | จำนวน ${filteredRecords.length} รายการ`;

    renderYearTabs();
    renderKPIs();
    renderYearlySummary();
    renderMonthlySummary();
    renderPerYearMonthlyCards();
    renderDailyChart();
    renderDonutChart();
    renderInspectorBreakdown();
    renderLocationBreakdown();
    renderTable();
  }

  function renderYearTabs() {
    const baseRecords = allRecords.filter((rec) => matchesCommonFilters(rec, { ignoreYear: true, ignoreMonth: true }));
    const countsByYear = new Map();
    baseRecords.forEach((rec) => {
      countsByYear.set(rec.year, (countsByYear.get(rec.year) || 0) + 1);
    });

    const yearsDesc = Array.from(countsByYear.keys()).sort((a, b) => b - a);
    const activeYear = el.yearFilter.value;

    const allTab = `
      <button type="button" class="year-tab ${activeYear === 'all' ? 'active' : ''}" data-year="all">
        <span>ทุกปี</span>
        <span class="year-tab-count">${baseRecords.length.toLocaleString('th-TH')}</span>
      </button>
    `;

    const yearTabs = yearsDesc.map((y) => `
      <button type="button" class="year-tab ${String(y) === activeYear ? 'active' : ''}" data-year="${y}">
        <span>ปี ${y} <small>(${y + 543})</small></span>
        <span class="year-tab-count">${countsByYear.get(y).toLocaleString('th-TH')}</span>
      </button>
    `).join('');

    el.yearTabsBar.innerHTML = allTab + yearTabs;
  }

  function renderKPIs() {
    const total = filteredRecords.length;
    const okCount = filteredRecords.filter((r) => isOkMark(r.mark)).length;
    const failCount = filteredRecords.filter((r) => isFailMark(r.mark)).length;
    const todayKey = toDayKey(new Date().toISOString());
    const todayCount = allRecords.filter((r) => r.dayKey === todayKey).length;

    const rate = total > 0 ? Math.round((okCount / total) * 100) : 0;
    const uniqueStaff = new Set(filteredRecords.map((r) => r.staff)).size;
    const uniqueDays = new Set(filteredRecords.map((r) => r.dayKey).filter(Boolean)).size;

    el.kpiTotal.textContent = total.toLocaleString('th-TH');
    el.kpiTodaySub.textContent = `วันนี้ ${todayCount} ครั้ง (ทั้งหมดในชีต ${allRecords.length.toLocaleString('th-TH')})`;
    el.kpiReadyRate.textContent = `${rate}%`;
    el.kpiReadyBar.style.width = `${rate}%`;
    el.kpiOkSub.textContent = `เครื่องหมายเช็คถูก ${okCount.toLocaleString('th-TH')} ครั้ง`;
    el.kpiFailCount.textContent = failCount.toLocaleString('th-TH');

    if (failCount > 0) {
      const latestFail = filteredRecords.find((r) => isFailMark(r.mark));
      el.kpiFailSub.textContent = `ล่าสุด: ${formatThaiDateTime(latestFail.checkedAt)}`;
    } else {
      el.kpiFailSub.textContent = 'ปกติ ไม่พบรายการผิดปกติ';
    }

    el.kpiInspectors.textContent = uniqueStaff;
    el.kpiDaysSub.textContent = `ครอบคลุม ${uniqueDays.toLocaleString('th-TH')} วัน`;
  }

  function renderYearlySummary() {
    // Keep yearly summary across all years matching non-year filters so user can compare & click years
    const baseRecords = allRecords.filter((rec) => matchesCommonFilters(rec, { ignoreYear: true, ignoreMonth: true }));
    const yearMap = new Map();

    baseRecords.forEach((rec) => {
      if (!yearMap.has(rec.year)) {
        yearMap.set(rec.year, {
          year: rec.year,
          total: 0,
          ok: 0,
          fail: 0,
          days: new Set()
        });
      }
      const entry = yearMap.get(rec.year);
      entry.total += 1;
      if (isFailMark(rec.mark)) entry.fail += 1;
      else if (isOkMark(rec.mark)) entry.ok += 1;
      if (rec.dayKey) entry.days.add(rec.dayKey);
    });

    const rowsAsc = Array.from(yearMap.values()).sort((a, b) => a.year - b.year);
    const rowsDesc = [...rowsAsc].reverse();
    yearlySummaryRows = rowsDesc.map((r) => ({
      year: r.year,
      thaiYear: r.year + 543,
      total: r.total,
      ok: r.ok,
      fail: r.fail,
      rate: r.total > 0 ? Math.round((r.ok / r.total) * 100) : 0,
      daysCount: r.days.size
    }));

    if (rowsAsc.length === 0) {
      el.yearlyChartContainer.innerHTML = '<div class="chart-empty">ไม่มีข้อมูลรายปี</div>';
      el.yearlyTableBody.innerHTML = '<tr><td colspan="6" class="table-empty">ไม่มีข้อมูล</td></tr>';
      return;
    }

    // SVG Yearly Chart
    const maxVal = Math.max(1, ...rowsAsc.map((r) => r.total));
    const svgW = 540;
    const svgH = 185;
    const padL = 36;
    const padR = 14;
    const padT = 18;
    const padB = 34;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const slotW = plotW / rowsAsc.length;
    const barW = Math.min(48, Math.max(18, slotW * 0.48));

    const gridLines = [0, 0.5, 1].map((ratio) => {
      const y = padT + plotH * (1 - ratio);
      const val = Math.round(maxVal * ratio);
      return `
        <line x1="${padL}" y1="${y}" x2="${svgW - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3 3"/>
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${val}</text>
      `;
    }).join('');

    const bars = rowsAsc.map((d, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const x = cx - barW / 2;
      const okH = (d.ok / maxVal) * plotH;
      const failH = (d.fail / maxVal) * plotH;
      const okY = padT + plotH - okH;
      const failY = okY - failH;
      const topY = Math.min(okY, failY);

      return `
        <g class="bar-group">
          <title>ปี ${d.year} (พ.ศ. ${d.year + 543}): ทั้งหมด ${d.total} ครั้ง (เช็คถูก ${d.ok}, กากบาท ${d.fail})</title>
          ${d.ok > 0 ? `<rect x="${x}" y="${okY}" width="${barW}" height="${okH}" rx="4" fill="#16a34a"/>` : ''}
          ${d.fail > 0 ? `<rect x="${x}" y="${failY}" width="${barW}" height="${failH}" rx="4" fill="#dc2626"/>` : ''}
          <text x="${cx}" y="${Math.max(12, topY - 5)}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">${d.total}</text>
          <text x="${cx}" y="${svgH - 12}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">${d.year}</text>
        </g>
      `;
    }).join('');

    el.yearlyChartContainer.innerHTML = `
      <svg viewBox="0 0 ${svgW} ${svgH}" class="svg-chart" role="img" aria-label="กราฟสรุปการตรวจสอบรายปี">
        ${gridLines}
        ${bars}
      </svg>
    `;

    const selectedYear = el.yearFilter.value;
    el.yearlyTableBody.innerHTML = yearlySummaryRows.map((r) => {
      const activeClass = String(r.year) === selectedYear ? 'row-active' : '';
      return `
        <tr class="clickable-row ${activeClass}" data-year="${r.year}" title="คลิกเพื่อกรองเฉพาะปี ${r.year}">
          <td><strong>${r.year}</strong> <span class="muted">(${r.thaiYear})</span></td>
          <td><strong>${r.total.toLocaleString('th-TH')}</strong></td>
          <td class="text-ok">${r.ok.toLocaleString('th-TH')}</td>
          <td class="${r.fail > 0 ? 'text-fail' : 'muted'}">${r.fail.toLocaleString('th-TH')}</td>
          <td><span class="rate-pill">${r.rate}%</span></td>
          <td>${r.daysCount} วัน</td>
        </tr>
      `;
    }).join('');
  }

  function renderMonthlySummary() {
    // Respect yearFilter if chosen, ignore monthFilter so user sees all months of the selected year(s)
    const baseRecords = allRecords.filter((rec) => matchesCommonFilters(rec, { ignoreMonth: true }));
    const monthMap = new Map();

    baseRecords.forEach((rec) => {
      const ymKey = `${rec.year}-${String(rec.month + 1).padStart(2, '0')}`;
      if (!monthMap.has(ymKey)) {
        monthMap.set(ymKey, {
          ymKey,
          year: rec.year,
          month: rec.month,
          total: 0,
          ok: 0,
          fail: 0,
          days: new Set()
        });
      }
      const entry = monthMap.get(ymKey);
      entry.total += 1;
      if (isFailMark(rec.mark)) entry.fail += 1;
      else if (isOkMark(rec.mark)) entry.ok += 1;
      if (rec.dayKey) entry.days.add(rec.dayKey);
    });

    const rowsAsc = Array.from(monthMap.values()).sort((a, b) => a.ymKey.localeCompare(b.ymKey));
    const rowsDesc = [...rowsAsc].reverse();

    monthlySummaryRows = rowsDesc.map((r) => ({
      ymKey: r.ymKey,
      label: `${THAI_MONTHS[r.month]} ${r.year} (${r.year + 543})`,
      shortLabel: `${THAI_MONTHS_SHORT[r.month]} ${String(r.year + 543).slice(-2)}`,
      year: r.year,
      month: r.month,
      total: r.total,
      ok: r.ok,
      fail: r.fail,
      rate: r.total > 0 ? Math.round((r.ok / r.total) * 100) : 0,
      daysCount: r.days.size
    }));

    if (rowsAsc.length === 0) {
      el.monthlyChartContainer.innerHTML = '<div class="chart-empty">ไม่มีข้อมูลรายเดือน</div>';
      el.monthlyTableBody.innerHTML = '<tr><td colspan="6" class="table-empty">ไม่มีข้อมูล</td></tr>';
      return;
    }

    // Show up to last 18 months in chart (or all months if <= 18, e.g., single year = 12)
    const chartMonths = rowsAsc.slice(-18);
    const maxVal = Math.max(1, ...chartMonths.map((r) => r.total));
    const svgW = Math.max(540, chartMonths.length * 42 + 48);
    const svgH = 185;
    const padL = 34;
    const padR = 12;
    const padT = 18;
    const padB = 34;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const slotW = plotW / chartMonths.length;
    const barW = Math.min(28, Math.max(10, slotW * 0.56));

    const gridLines = [0, 0.5, 1].map((ratio) => {
      const y = padT + plotH * (1 - ratio);
      const val = Math.round(maxVal * ratio);
      return `
        <line x1="${padL}" y1="${y}" x2="${svgW - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3 3"/>
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${val}</text>
      `;
    }).join('');

    const bars = chartMonths.map((d, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const x = cx - barW / 2;
      const okH = (d.ok / maxVal) * plotH;
      const failH = (d.fail / maxVal) * plotH;
      const okY = padT + plotH - okH;
      const failY = okY - failH;
      const shortLabel = `${THAI_MONTHS_SHORT[d.month]}${String(d.year + 543).slice(-2)}`;

      return `
        <g class="bar-group">
          <title>${THAI_MONTHS[d.month]} ${d.year} (${d.year + 543}): ทั้งหมด ${d.total} ครั้ง (เช็คถูก ${d.ok}, กากบาท ${d.fail}, ${d.days.size} วัน)</title>
          ${d.ok > 0 ? `<rect x="${x}" y="${okY}" width="${barW}" height="${okH}" rx="3" fill="#0f766e"/>` : ''}
          ${d.fail > 0 ? `<rect x="${x}" y="${failY}" width="${barW}" height="${failH}" rx="3" fill="#dc2626"/>` : ''}
          <text x="${cx}" y="${svgH - 12}" text-anchor="middle" font-size="9.5" fill="#475569">${escapeHtml(shortLabel)}</text>
        </g>
      `;
    }).join('');

    el.monthlyChartContainer.innerHTML = `
      <svg viewBox="0 0 ${svgW} ${svgH}" class="svg-chart" role="img" aria-label="กราฟสรุปการตรวจสอบรายเดือน">
        ${gridLines}
        ${bars}
      </svg>
    `;

    const selectedYear = el.yearFilter.value;
    const selectedMonth = el.monthFilter.value;
    el.monthlyCardTitle.textContent = selectedYear === 'all'
      ? 'สรุปแยกรายเดือน (ทุกปี)'
      : `สรุปแยกรายเดือน (ปี ${selectedYear} / พ.ศ. ${Number(selectedYear) + 543})`;
    el.monthlyTableBody.innerHTML = monthlySummaryRows.map((r) => {
      const isActive = (selectedYear === 'all' || String(r.year) === selectedYear) &&
        String(r.month) === selectedMonth;
      return `
        <tr class="clickable-row ${isActive ? 'row-active' : ''}" data-year="${r.year}" data-month="${r.month}" title="คลิกเพื่อกรองเฉพาะเดือน ${escapeHtml(r.label)}">
          <td><strong>${escapeHtml(THAI_MONTHS[r.month])}</strong> <span class="muted">${r.year} (${r.year + 543})</span></td>
          <td><strong>${r.total.toLocaleString('th-TH')}</strong></td>
          <td class="text-ok">${r.ok.toLocaleString('th-TH')}</td>
          <td class="${r.fail > 0 ? 'text-fail' : 'muted'}">${r.fail.toLocaleString('th-TH')}</td>
          <td><span class="rate-pill">${r.rate}%</span></td>
          <td>${r.daysCount} วัน</td>
        </tr>
      `;
    }).join('');
  }

  function renderPerYearMonthlyCards() {
    const baseRecords = allRecords.filter((rec) => matchesCommonFilters(rec, { ignoreMonth: true }));
    if (baseRecords.length === 0) {
      el.perYearCardsGrid.innerHTML = '<div class="card chart-empty">ไม่มีข้อมูลตามเงื่อนไขที่เลือก</div>';
      return;
    }

    const byYear = new Map();
    baseRecords.forEach((rec) => {
      if (!byYear.has(rec.year)) {
        const months = Array.from({ length: 12 }, (_, m) => ({
          month: m,
          total: 0,
          ok: 0,
          fail: 0,
          days: new Set()
        }));
        byYear.set(rec.year, { year: rec.year, total: 0, ok: 0, fail: 0, months });
      }
      const yEntry = byYear.get(rec.year);
      yEntry.total += 1;
      const mEntry = yEntry.months[rec.month];
      mEntry.total += 1;
      if (isFailMark(rec.mark)) {
        yEntry.fail += 1;
        mEntry.fail += 1;
      } else if (isOkMark(rec.mark)) {
        yEntry.ok += 1;
        mEntry.ok += 1;
      }
      if (rec.dayKey) mEntry.days.add(rec.dayKey);
    });

    const yearsDesc = Array.from(byYear.values()).sort((a, b) => b.year - a.year);
    const selectedYear = el.yearFilter.value;
    const selectedMonth = el.monthFilter.value;

    el.perYearCardsGrid.innerHTML = yearsDesc.map((yObj) => {
      const rate = yObj.total > 0 ? Math.round((yObj.ok / yObj.total) * 100) : 0;
      const maxMonthTotal = Math.max(1, ...yObj.months.map((m) => m.total));

      // Mini 12-month SVG bar chart
      const svgW = 480;
      const svgH = 120;
      const padL = 28;
      const padR = 8;
      const padT = 14;
      const padB = 24;
      const plotW = svgW - padL - padR;
      const plotH = svgH - padT - padB;
      const slotW = plotW / 12;
      const barW = Math.min(22, slotW * 0.58);

      const bars = yObj.months.map((m, idx) => {
        const cx = padL + slotW * idx + slotW / 2;
        const x = cx - barW / 2;
        const okH = (m.ok / maxMonthTotal) * plotH;
        const failH = (m.fail / maxMonthTotal) * plotH;
        const okY = padT + plotH - okH;
        const failY = okY - failH;
        const topY = Math.min(okY, failY);

        return `
          <g>
            <title>${THAI_MONTHS[m.month]} ${yObj.year}: ทั้งหมด ${m.total} ครั้ง (เช็คถูก ${m.ok}, กากบาท ${m.fail}, ${m.days.size} วัน)</title>
            ${m.total === 0 ? `<rect x="${x}" y="${padT + plotH - 2}" width="${barW}" height="2" rx="1" fill="#e2e8f0"/>` : ''}
            ${m.ok > 0 ? `<rect x="${x}" y="${okY}" width="${barW}" height="${okH}" rx="3" fill="#0f766e"/>` : ''}
            ${m.fail > 0 ? `<rect x="${x}" y="${failY}" width="${barW}" height="${failH}" rx="3" fill="#dc2626"/>` : ''}
            ${m.total > 0 ? `<text x="${cx}" y="${Math.max(10, topY - 3)}" text-anchor="middle" font-size="9" font-weight="600" fill="#334155">${m.total}</text>` : ''}
            <text x="${cx}" y="${svgH - 7}" text-anchor="middle" font-size="9.5" fill="#64748b">${THAI_MONTHS_SHORT[idx]}</text>
          </g>
        `;
      }).join('');

      const rowsHtml = yObj.months.map((m) => {
        const mRate = m.total > 0 ? Math.round((m.ok / m.total) * 100) : 0;
        const isRowActive = (selectedYear === 'all' || String(yObj.year) === selectedYear) &&
          String(m.month) === selectedMonth;
        const emptyClass = m.total === 0 ? 'month-empty' : '';
        return `
          <tr class="clickable-row ${isRowActive ? 'row-active' : ''} ${emptyClass}" data-year="${yObj.year}" data-month="${m.month}" title="คลิกเพื่อดูรายการของ ${THAI_MONTHS[m.month]} ${yObj.year}">
            <td><strong>${THAI_MONTHS[m.month]}</strong></td>
            <td>${m.total > 0 ? `<strong>${m.total}</strong>` : '-'}</td>
            <td class="${m.ok > 0 ? 'text-ok' : ''}">${m.ok > 0 ? m.ok : '-'}</td>
            <td class="${m.fail > 0 ? 'text-fail' : ''}">${m.fail > 0 ? m.fail : '-'}</td>
            <td>${m.total > 0 ? `<span class="rate-pill">${mRate}%</span>` : '-'}</td>
            <td>${m.days.size > 0 ? `${m.days.size} วัน` : '-'}</td>
          </tr>
        `;
      }).join('');

      const isSingleYear = selectedYear === String(yObj.year);

      return `
        <article class="card per-year-card">
          <div class="card-header">
            <div>
              <h3>ปี ${yObj.year} <span class="muted">(พ.ศ. ${yObj.year + 543})</span></h3>
              <div class="per-year-badges">
                <span class="year-stat-pill">ทั้งหมด ${yObj.total.toLocaleString('th-TH')} ครั้ง</span>
                <span class="year-stat-pill ok">✓ ${yObj.ok.toLocaleString('th-TH')}</span>
                ${yObj.fail > 0 ? `<span class="year-stat-pill fail">✕ ${yObj.fail.toLocaleString('th-TH')}</span>` : ''}
                <span class="year-stat-pill">ความพร้อม ${rate}%</span>
              </div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm filter-this-year-btn no-print" data-year="${yObj.year}">
              ${isSingleYear ? 'แสดงทุกปี' : 'ดูเฉพาะปีนี้'}
            </button>
          </div>
          <div class="svg-chart-wrap">
            <svg viewBox="0 0 ${svgW} ${svgH}" class="svg-chart mini-year-svg" role="img" aria-label="กราฟรายเดือนปี ${yObj.year}">
              <line x1="${padL}" y1="${padT + plotH}" x2="${svgW - padR}" y2="${padT + plotH}" stroke="#cbd5e1"/>
              ${bars}
            </svg>
          </div>
          <div class="table-responsive period-table-wrap">
            <table class="data-table compact-table">
              <thead>
                <tr>
                  <th>เดือน</th>
                  <th>ทั้งหมด</th>
                  <th>เช็คถูก</th>
                  <th>กากบาท</th>
                  <th>ความพร้อม</th>
                  <th>วันตรวจ</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderDailyChart() {
    if (filteredRecords.length === 0) {
      el.dailyChartContainer.innerHTML = '<div class="chart-empty">ไม่มีข้อมูลในช่วงเวลาที่เลือก</div>';
      return;
    }

    const byDay = new Map();
    filteredRecords.forEach((rec) => {
      const key = rec.dayKey;
      if (!key) return;
      if (!byDay.has(key)) byDay.set(key, { key, ok: 0, fail: 0 });
      const entry = byDay.get(key);
      if (isFailMark(rec.mark)) entry.fail += 1;
      else entry.ok += 1;
    });

    const days = Array.from(byDay.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-14);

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
            <strong>${okCount.toLocaleString('th-TH')} ครั้ง</strong>
          </div>
          <div class="donut-stat-row">
            <span class="legend-item"><i class="dot fail"></i>เครื่องหมายกากบาท</span>
            <strong>${failCount.toLocaleString('th-TH')} ครั้ง</strong>
          </div>
          ${otherCount > 0 ? `
          <div class="donut-stat-row">
            <span class="legend-item"><i class="dot neutral"></i>อื่นๆ</span>
            <strong>${otherCount.toLocaleString('th-TH')} ครั้ง</strong>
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
            ตรวจแล้ว ${item.total.toLocaleString('th-TH')} ครั้ง (✓ ${item.ok} / ✕ ${item.fail})
          </div>
          <div class="location-card-meta">
            ล่าสุดโดย ${escapeHtml(item.latestRecord.staff)} • ${escapeHtml(formatThaiDateTime(item.latestRecord.checkedAt))}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderTable() {
    const total = filteredRecords.length;
    el.tableCount.textContent = total.toLocaleString('th-TH');

    if (total === 0) {
      el.recordsTableBody.innerHTML = '<tr><td colspan="5" class="table-empty">ไม่พบข้อมูลตามเงื่อนไขที่เลือก</td></tr>';
      el.paginationBar.classList.add('hidden');
      return;
    }

    const pageSizeVal = el.pageSizeSelect.value;
    const showAll = pageSizeVal === 'all';
    const pageSize = showAll ? total : Number(pageSizeVal);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (currentPage > totalPages) currentPage = totalPages;

    const startIdx = showAll ? 0 : (currentPage - 1) * pageSize;
    const endIdx = showAll ? total : Math.min(total, startIdx + pageSize);
    const slice = filteredRecords.slice(startIdx, endIdx);

    el.recordsTableBody.innerHTML = slice.map((rec) => {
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

    if (showAll || totalPages <= 1) {
      el.paginationBar.classList.add('hidden');
    } else {
      el.paginationBar.classList.remove('hidden');
      el.paginationInfo.textContent = `แสดงรายการที่ ${startIdx + 1}–${endIdx} จากทั้งหมด ${total.toLocaleString('th-TH')} รายการ (หน้า ${currentPage}/${totalPages})`;
      el.prevPageBtn.disabled = currentPage <= 1;
      el.nextPageBtn.disabled = currentPage >= totalPages;
    }
  }

  function csvSafeCell(value) {
    let str = String(value ?? '');
    if (/^[=+\-@]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  function downloadCsv(filename, headers, rows) {
    if (rows.length === 0) {
      showToast('ไม่มีข้อมูลสำหรับส่งออก', 'warning');
      return;
    }
    const csv = `\uFEFF${headers.map(csvSafeCell).join(',')}\r\n${rows.map((r) => r.map(csvSafeCell).join(',')).join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`ส่งออก ${filename} เรียบร้อยแล้ว`, 'success');
  }

  function exportFilteredCsv() {
    downloadCsv(
      `aed-records-${new Date().toISOString().slice(0, 10)}.csv`,
      ['วัน-เวลาที่ตรวจ', 'เจ้าหน้าที่', 'สถานะหน้าเครื่อง', 'จุดติดตั้ง', 'รายการตรวจย่อย', 'หมายเหตุ'],
      filteredRecords.map((r) => [
        formatThaiDateTime(r.checkedAt),
        r.staff,
        r.mark,
        r.location,
        (r.subChecks || []).join('; '),
        r.notes || ''
      ])
    );
  }

  function exportYearlyCsv() {
    downloadCsv(
      `aed-summary-yearly-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ปี (ค.ศ.)', 'ปี (พ.ศ.)', 'ตรวจทั้งหมด', 'เครื่องหมายเช็คถูก', 'เครื่องหมายกากบาท', 'อัตราความพร้อม (%)', 'จำนวนวันที่มีการตรวจ'],
      yearlySummaryRows.map((r) => [r.year, r.thaiYear, r.total, r.ok, r.fail, r.rate, r.daysCount])
    );
  }

  function exportMonthlyCsv() {
    downloadCsv(
      `aed-summary-monthly-${new Date().toISOString().slice(0, 10)}.csv`,
      ['เดือน / ปี', 'ตรวจทั้งหมด', 'เครื่องหมายเช็คถูก', 'เครื่องหมายกากบาท', 'อัตราความพร้อม (%)', 'จำนวนวันที่มีการตรวจ'],
      monthlySummaryRows.map((r) => [r.label, r.total, r.ok, r.fail, r.rate, r.daysCount])
    );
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
    el.useHistorySheetBtn.addEventListener('click', () => {
      el.sheetSourceInput.value = DEFAULT_SHEET_URL;
      loadDashboardData(false);
    });
    el.refreshDataBtn.addEventListener('click', () => loadDashboardData(activeSourceMode === 'local'));
    el.useLocalBtn.addEventListener('click', () => loadDashboardData(true));
    el.printReportBtn.addEventListener('click', () => window.print());
    el.exportDashboardCsvBtn.addEventListener('click', exportFilteredCsv);
    el.exportYearlyCsvBtn.addEventListener('click', exportYearlyCsv);
    el.exportMonthlyCsvBtn.addEventListener('click', exportMonthlyCsv);

    el.datePreset.addEventListener('change', () => {
      el.customDateWrap.classList.toggle('hidden', el.datePreset.value !== 'custom');
      currentPage = 1;
      applyFiltersAndRender();
    });

    [
      el.yearFilter,
      el.monthFilter,
      el.startDateInput,
      el.endDateInput,
      el.locationFilter,
      el.staffFilter,
      el.markFilter,
      el.tableSearchInput
    ].forEach((input) => {
      input.addEventListener('input', () => {
        currentPage = 1;
        applyFiltersAndRender();
      });
      input.addEventListener('change', () => {
        currentPage = 1;
        applyFiltersAndRender();
      });
    });

    // Year switcher tabs
    el.yearTabsBar.addEventListener('click', (e) => {
      const btn = e.target.closest('.year-tab[data-year]');
      if (!btn) return;
      el.yearFilter.value = btn.dataset.year;
      el.monthFilter.value = 'all';
      el.datePreset.value = 'all';
      el.customDateWrap.classList.add('hidden');
      currentPage = 1;
      applyFiltersAndRender();
    });

    // Per-year cards: filter whole year button or click month row
    el.perYearCardsGrid.addEventListener('click', (e) => {
      const yearBtn = e.target.closest('.filter-this-year-btn[data-year]');
      if (yearBtn) {
        const y = yearBtn.dataset.year;
        el.yearFilter.value = el.yearFilter.value === y ? 'all' : y;
        el.monthFilter.value = 'all';
        el.datePreset.value = 'all';
        el.customDateWrap.classList.add('hidden');
        currentPage = 1;
        applyFiltersAndRender();
        return;
      }

      const tr = e.target.closest('tr[data-month]');
      if (!tr) return;
      const y = tr.dataset.year;
      const m = tr.dataset.month;
      const same = el.yearFilter.value === y && el.monthFilter.value === m;
      el.yearFilter.value = same ? 'all' : y;
      el.monthFilter.value = same ? 'all' : m;
      el.datePreset.value = 'all';
      el.customDateWrap.classList.add('hidden');
      currentPage = 1;
      applyFiltersAndRender();
    });

    // Clickable year row -> filter/toggle year
    el.yearlyTableBody.addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-year]');
      if (!tr) return;
      const y = tr.dataset.year;
      el.yearFilter.value = el.yearFilter.value === y ? 'all' : y;
      el.monthFilter.value = 'all';
      el.datePreset.value = 'all';
      el.customDateWrap.classList.add('hidden');
      currentPage = 1;
      applyFiltersAndRender();
    });

    // Clickable month row -> filter/toggle month & year
    el.monthlyTableBody.addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-month]');
      if (!tr) return;
      const y = tr.dataset.year;
      const m = tr.dataset.month;
      const same = el.yearFilter.value === y && el.monthFilter.value === m;
      el.yearFilter.value = same ? 'all' : y;
      el.monthFilter.value = same ? 'all' : m;
      el.datePreset.value = 'all';
      el.customDateWrap.classList.add('hidden');
      currentPage = 1;
      applyFiltersAndRender();
    });

    el.pageSizeSelect.addEventListener('change', () => {
      currentPage = 1;
      renderTable();
    });

    el.prevPageBtn.addEventListener('click', () => {
      if (currentPage > 1) {
        currentPage -= 1;
        renderTable();
      }
    });

    el.nextPageBtn.addEventListener('click', () => {
      currentPage += 1;
      renderTable();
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
