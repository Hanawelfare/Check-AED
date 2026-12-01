(() => {
  'use strict';

  const STORAGE_KEYS = {
    config: 'aed_inspection_config_v1',
    logs: 'aed_inspection_logs_v1'
  };

  const DEFAULT_CONFIG = {
    botToken: '7588840990:AAHwmlqrVxU1PK-J3chXUpSvddu26RW1ySY',
    chatId: '-4569407713',
    enableTelegram: true,
    gasWebAppUrl: '',
    staffList: [
      'นิติยาภรณ์ แก้วมูลมุข',
      'ชาลิณี ภัทรพงศ์',
      'ปิยธิดา กันทะวงค์',
      'อภิชญา ประกายวิทย์',
      'นวลจันทร์ วงศ์ศรีใส',
      'แก้วใจ บุญมา',
      'การเกต รังรองธานินทร์',
      'วิไล ประทุมทรัพย์',
      'จตุพร ทองธรรมชาติ'
    ],
    locations: [
      'จุดติดตั้ง AED หลัก (หน้าแผนก/โถงกลาง)',
      'จุดติดตั้ง AED อาคาร 2',
      'รถพยาบาล / หน่วยเคลื่อนที่'
    ]
  };

  let config = loadConfig();
  let logs = loadLogs();
  let isSubmitting = false;

  // DOM References
  const el = {
    aedForm: document.getElementById('aedForm'),
    staffGrid: document.getElementById('staffGrid'),
    otherStaffWrap: document.getElementById('otherStaffWrap'),
    otherStaffInput: document.getElementById('otherStaffInput'),
    staffError: document.getElementById('staffError'),
    markError: document.getElementById('markError'),
    locationSelect: document.getElementById('locationSelect'),
    checkTimeInput: document.getElementById('checkTimeInput'),
    notesInput: document.getElementById('notesInput'),
    notesLabel: document.getElementById('notesLabel'),
    submitBtn: document.getElementById('submitBtn'),
    resetFormBtn: document.getElementById('resetFormBtn'),
    telegramTargetInfo: document.getElementById('telegramTargetInfo'),
    liveClock: document.getElementById('liveClock'),
    latestStatusPill: document.getElementById('latestStatusPill'),
    latestStatusText: document.getElementById('latestStatusText'),
    historyBadge: document.getElementById('historyBadge'),
    historyList: document.getElementById('historyList'),
    statTotal: document.getElementById('statTotal'),
    statOk: document.getElementById('statOk'),
    statFail: document.getElementById('statFail'),
    searchInput: document.getElementById('searchInput'),
    statusFilter: document.getElementById('statusFilter'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    // Tabs
    tabButtons: document.querySelectorAll('.tab-btn'),
    inspectPanel: document.getElementById('inspectPanel'),
    historyPanel: document.getElementById('historyPanel'),
    // Settings Modal
    settingsModal: document.getElementById('settingsModal'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    cancelSettingsBtn: document.getElementById('cancelSettingsBtn'),
    settingsForm: document.getElementById('settingsForm'),
    botTokenInput: document.getElementById('botTokenInput'),
    chatIdInput: document.getElementById('chatIdInput'),
    enableTelegramInput: document.getElementById('enableTelegramInput'),
    verifyBotBtn: document.getElementById('verifyBotBtn'),
    testMessageBtn: document.getElementById('testMessageBtn'),
    botVerifyResult: document.getElementById('botVerifyResult'),
    staffListInput: document.getElementById('staffListInput'),
    locationsInput: document.getElementById('locationsInput'),
    gasUrlInput: document.getElementById('gasUrlInput'),
    resetConfigBtn: document.getElementById('resetConfigBtn'),
    toastContainer: document.getElementById('toastContainer')
  };

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.config);
      if (!raw) return structuredClone(DEFAULT_CONFIG);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_CONFIG),
        ...parsed,
        staffList: Array.isArray(parsed.staffList) && parsed.staffList.length
          ? parsed.staffList
          : [...DEFAULT_CONFIG.staffList],
        locations: Array.isArray(parsed.locations) && parsed.locations.length
          ? parsed.locations
          : [...DEFAULT_CONFIG.locations]
      };
    } catch {
      return structuredClone(DEFAULT_CONFIG);
    }
  }

  function saveConfig() {
    localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(config));
  }

  function loadLogs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.logs);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLogs() {
    localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(logs));
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toLocalDatetimeValue(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function formatThaiDateTime(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    el.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 4200);
  }

  function updateClock() {
    const now = new Date();
    el.liveClock.textContent = now.toLocaleString('th-TH', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  function renderStaffOptions() {
    const optionsHtml = config.staffList
      .map((name, idx) => `
        <label class="staff-option">
          <input type="radio" name="staffChoice" value="${escapeHtml(name)}" data-idx="${idx}">
          <span>${escapeHtml(name)}</span>
        </label>
      `)
      .join('');

    const otherHtml = `
      <label class="staff-option">
        <input type="radio" name="staffChoice" value="__OTHER__">
        <span>อื่นๆ (ระบุชื่อ)</span>
      </label>
    `;

    el.staffGrid.innerHTML = optionsHtml + otherHtml;
  }

  function renderLocations() {
    el.locationSelect.innerHTML = config.locations
      .map((loc) => `<option value="${escapeHtml(loc)}">${escapeHtml(loc)}</option>`)
      .join('');
  }

  function renderTelegramTargetStatus() {
    if (!config.enableTelegram) {
      el.telegramTargetInfo.classList.add('disabled');
      el.telegramTargetInfo.innerHTML = '<span class="tg-dot"></span><span>ปิดการส่ง Telegram ชั่วคราว (บันทึกเฉพาะในเครื่อง)</span>';
      return;
    }
    el.telegramTargetInfo.classList.remove('disabled');
    const maskedChat = config.chatId ? `Chat ID: ${escapeHtml(config.chatId)}` : 'ยังไม่ได้ตั้งค่า Chat ID';
    el.telegramTargetInfo.innerHTML = `<span class="tg-dot"></span><span>แจ้งเตือนเข้า Telegram (${maskedChat})</span>`;
  }

  function getSelectedInspector() {
    const checked = el.aedForm.querySelector('input[name="staffChoice"]:checked');
    if (!checked) return '';
    if (checked.value === '__OTHER__') {
      return el.otherStaffInput.value.trim();
    }
    return checked.value.trim();
  }

  function getSelectedMark() {
    const checked = el.aedForm.querySelector('input[name="aedMark"]:checked');
    return checked ? checked.value : '';
  }

  function getSubChecks() {
    return Array.from(el.aedForm.querySelectorAll('input[name="subCheck"]:checked'))
      .map((cb) => cb.value);
  }

  function validateForm() {
    let valid = true;
    const staff = getSelectedInspector();
    const mark = getSelectedMark();

    if (!staff) {
      el.staffError.classList.remove('hidden');
      valid = false;
    } else {
      el.staffError.classList.add('hidden');
    }

    if (!mark) {
      el.markError.classList.remove('hidden');
      valid = false;
    } else {
      el.markError.classList.add('hidden');
    }

    return valid;
  }

  function buildTelegramMessage(record) {
    const isOk = record.mark === 'เครื่องหมายเช็คถูก';
    const icon = isOk ? '✅' : '🚨';
    const statusText = isOk ? 'ปกติ / พร้อมใช้งาน' : 'พบความผิดปกติ (ต้องตรวจสอบ)';

    const lines = [
      `${icon} <b>แจ้งเตือนผลการตรวจเช็คเครื่อง AED</b>`,
      '',
      `👤 <b>เจ้าหน้าที่:</b> ${escapeHtml(record.staff)}`,
      `🩺 <b>เครื่องหมายหน้าเครื่อง:</b> ${escapeHtml(record.mark)} (${statusText})`,
      `📍 <b>จุดติดตั้ง:</b> ${escapeHtml(record.location)}`,
      `🕒 <b>เวลาที่ตรวจ:</b> ${escapeHtml(formatThaiDateTime(record.checkedAt))}`
    ];

    if (record.subChecks && record.subChecks.length > 0) {
      lines.push(`📋 <b>รายการตรวจย่อย:</b> ${escapeHtml(record.subChecks.join(', '))}`);
    }

    if (record.notes) {
      lines.push(`📝 <b>หมายเหตุ:</b> ${escapeHtml(record.notes)}`);
    }

    return lines.join('\n');
  }

  async function sendTelegramText(text) {
    const token = config.botToken.trim();
    const chatId = config.chatId.trim();

    if (!token || !chatId) {
      return { ok: false, error: 'ยังไม่ได้ระบุ Bot Token หรือ Chat ID' };
    }

    // Use URLSearchParams (application/x-www-form-urlencoded) so browser treats it
    // as a CORS simple request and avoids failed OPTIONS preflight on api.telegram.org.
    const body = new URLSearchParams({
      chat_id: chatId,
      text,
      parse_mode: 'HTML'
    });

    try {
      const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
        method: 'POST',
        body
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.description || `HTTP ${res.status}` };
      }
      return { ok: true, messageId: data.result?.message_id };
    } catch (err) {
      return { ok: false, error: err?.message || 'เชื่อมต่อ Telegram ไม่สำเร็จ' };
    }
  }

  async function forwardToGoogleSheets(record) {
    const url = (config.gasWebAppUrl || '').trim();
    if (!url) return;
    try {
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(record)
      });
    } catch {
      // Best-effort optional sync; local log + Telegram remain primary
    }
  }

  function setSubmitting(loading) {
    isSubmitting = loading;
    el.submitBtn.disabled = loading;
    const spinner = el.submitBtn.querySelector('.spinner');
    const label = el.submitBtn.querySelector('.btn-label');
    if (loading) {
      spinner.classList.remove('hidden');
      label.textContent = 'กำลังบันทึกและส่ง...';
    } else {
      spinner.classList.add('hidden');
      label.textContent = 'บันทึกและส่ง Telegram';
    }
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;
    if (!validateForm()) {
      showToast('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน', 'warning');
      return;
    }

    const checkedTimeRaw = el.checkTimeInput.value;
    const checkedIso = checkedTimeRaw ? new Date(checkedTimeRaw).toISOString() : new Date().toISOString();

    const record = {
      id: `aed_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      staff: getSelectedInspector(),
      mark: getSelectedMark(),
      location: el.locationSelect.value || 'เครื่อง AED หลัก',
      checkedAt: checkedIso,
      subChecks: getSubChecks(),
      notes: el.notesInput.value.trim(),
      telegramStatus: config.enableTelegram ? 'pending' : 'skipped',
      telegramError: ''
    };

    setSubmitting(true);

    if (config.enableTelegram) {
      const msg = buildTelegramMessage(record);
      const result = await sendTelegramText(msg);
      if (result.ok) {
        record.telegramStatus = 'sent';
        showToast('บันทึกข้อมูลและส่งแจ้งเตือน Telegram สำเร็จ', 'success');
      } else {
        record.telegramStatus = 'failed';
        record.telegramError = result.error;
        showToast(`บันทึกในเครื่องแล้ว แต่ส่ง Telegram ไม่สำเร็จ: ${result.error}`, 'error');
      }
    } else {
      showToast('บันทึกข้อมูลลงในเครื่องเรียบร้อย (ไม่ได้เปิดส่ง Telegram)', 'success');
    }

    await forwardToGoogleSheets(record);

    logs.unshift(record);
    saveLogs();
    renderSummaryAndHistory();
    resetInspectionForm();
    setSubmitting(false);
  }

  function resetInspectionForm() {
    el.aedForm.reset();
    el.otherStaffWrap.classList.add('hidden');
    el.staffError.classList.add('hidden');
    el.markError.classList.add('hidden');
    el.notesLabel.textContent = 'หมายเหตุ / รายละเอียดเพิ่มเติม';
    el.checkTimeInput.value = toLocalDatetimeValue(new Date());
  }

  async function retryTelegram(recordId) {
    const target = logs.find((item) => item.id === recordId);
    if (!target) return;

    const result = await sendTelegramText(buildTelegramMessage(target));
    if (result.ok) {
      target.telegramStatus = 'sent';
      target.telegramError = '';
      showToast('ส่งแจ้งเตือน Telegram ซ้ำสำเร็จ', 'success');
    } else {
      target.telegramStatus = 'failed';
      target.telegramError = result.error;
      showToast(`ส่งซ้ำไม่สำเร็จ: ${result.error}`, 'error');
    }
    saveLogs();
    renderSummaryAndHistory();
  }

  function renderSummaryAndHistory() {
    const total = logs.length;
    const okCount = logs.filter((l) => l.mark === 'เครื่องหมายเช็คถูก').length;
    const failCount = logs.filter((l) => l.mark === 'เครื่องหมายกากบาท').length;

    el.statTotal.textContent = total;
    el.statOk.textContent = okCount;
    el.statFail.textContent = failCount;
    el.historyBadge.textContent = total;

    // Top status pill reflects latest inspection
    if (total === 0) {
      el.latestStatusPill.className = 'status-pill status-neutral';
      el.latestStatusText.textContent = 'ยังไม่มีข้อมูลการตรวจ';
    } else {
      const latest = logs[0];
      const latestIsOk = latest.mark === 'เครื่องหมายเช็คถูก';
      el.latestStatusPill.className = `status-pill ${latestIsOk ? 'status-ok' : 'status-fail'}`;
      el.latestStatusText.textContent = latestIsOk
        ? `สถานะล่าสุด: พร้อมใช้งาน (${latest.staff})`
        : `สถานะล่าสุด: ผิดปกติ! (${latest.staff})`;
    }

    const query = el.searchInput.value.trim().toLowerCase();
    const filter = el.statusFilter.value;

    const filtered = logs.filter((item) => {
      if (filter !== 'all' && item.mark !== filter) return false;
      if (!query) return true;
      const haystack = `${item.staff} ${item.location} ${item.notes} ${(item.subChecks || []).join(' ')}`.toLowerCase();
      return haystack.includes(query);
    });

    if (filtered.length === 0) {
      el.historyList.innerHTML = `
        <div class="empty-state">
          <p>${total === 0 ? 'ยังไม่มีประวัติการตรวจเครื่อง AED' : 'ไม่พบรายการที่ตรงกับตัวกรอง'}</p>
          <span>${total === 0 ? 'เมื่อบันทึกการตรวจ รายการจะแสดงที่นี่' : 'ลองเปลี่ยนคำค้นหาหรือตัวกรองสถานะ'}</span>
        </div>
      `;
      return;
    }

    el.historyList.innerHTML = filtered.map((item) => {
      const isOk = item.mark === 'เครื่องหมายเช็คถูก';
      const markBadge = isOk
        ? '<span class="history-mark ok">✓ เครื่องหมายเช็คถูก</span>'
        : '<span class="history-mark fail">✕ เครื่องหมายกากบาท</span>';

      let tgBadge = '<span class="tg-badge skipped">ไม่ได้ส่ง Telegram</span>';
      if (item.telegramStatus === 'sent') {
        tgBadge = '<span class="tg-badge sent">ส่ง Telegram แล้ว</span>';
      } else if (item.telegramStatus === 'failed') {
        tgBadge = `<span class="tg-badge failed" title="${escapeHtml(item.telegramError)}">ส่งไม่สำเร็จ</span>`;
      }

      const subText = item.subChecks?.length
        ? `<div class="history-meta">ตรวจย่อย: ${escapeHtml(item.subChecks.join(' • '))}</div>`
        : '';

      const notesText = item.notes
        ? `<div class="history-notes">${escapeHtml(item.notes)}</div>`
        : '';

      const retryBtn = item.telegramStatus === 'failed'
        ? `<button type="button" class="btn btn-secondary btn-sm retry-tg-btn" data-id="${escapeHtml(item.id)}">ส่งซ้ำ</button>`
        : '';

      return `
        <article class="history-item">
          <div class="history-item-top">
            ${markBadge}
            <span class="history-time">${escapeHtml(formatThaiDateTime(item.checkedAt))}</span>
          </div>
          <div class="history-staff">${escapeHtml(item.staff)}</div>
          <div class="history-meta">จุดติดตั้ง: ${escapeHtml(item.location)}</div>
          ${subText}
          ${notesText}
          <div class="history-footer">
            ${tgBadge}
            ${retryBtn}
          </div>
        </article>
      `;
    }).join('');
  }

  function csvSafeCell(value) {
    let str = String(value ?? '');
    // Neutralize formula injection in spreadsheet apps
    if (/^[=+\-@]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  function exportCsv() {
    if (logs.length === 0) {
      showToast('ยังไม่มีข้อมูลสำหรับส่งออก', 'warning');
      return;
    }

    const headers = [
      'วัน-เวลาที่ตรวจ',
      'ชื่อเจ้าหน้าที่',
      'เครื่องหมายหน้าเครื่อง AED',
      'จุดติดตั้ง',
      'รายการตรวจย่อย',
      'หมายเหตุ',
      'สถานะ Telegram'
    ];

    const rows = logs.map((item) => [
      formatThaiDateTime(item.checkedAt),
      item.staff,
      item.mark,
      item.location,
      (item.subChecks || []).join('; '),
      item.notes || '',
      item.telegramStatus
    ].map(csvSafeCell).join(','));

    const csvContent = `\uFEFF${headers.map(csvSafeCell).join(',')}\r\n${rows.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `aed-inspection-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('ส่งออกไฟล์ CSV เรียบร้อยแล้ว', 'success');
  }

  function openSettings() {
    el.botTokenInput.value = config.botToken;
    el.chatIdInput.value = config.chatId;
    el.enableTelegramInput.checked = config.enableTelegram;
    el.staffListInput.value = config.staffList.join('\n');
    el.locationsInput.value = config.locations.join('\n');
    el.gasUrlInput.value = config.gasWebAppUrl || '';
    el.botVerifyResult.className = 'verify-result hidden';
    el.botVerifyResult.textContent = '';
    el.settingsModal.classList.remove('hidden');
  }

  function closeSettings() {
    el.settingsModal.classList.add('hidden');
  }

  async function verifyBotToken() {
    const token = el.botTokenInput.value.trim();
    el.botVerifyResult.className = 'verify-result';
    if (!token) {
      el.botVerifyResult.classList.add('fail');
      el.botVerifyResult.textContent = 'กรุณากรอก Bot Token ก่อนตรวจสอบ';
      return;
    }

    el.botVerifyResult.textContent = 'กำลังตรวจสอบ Bot Token...';
    try {
      const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`);
      const data = await res.json();
      if (res.ok && data.ok) {
        el.botVerifyResult.className = 'verify-result ok';
        el.botVerifyResult.textContent = `เชื่อมต่อสำเร็จ! บอท: ${data.result.first_name} (@${data.result.username})`;
      } else {
        el.botVerifyResult.className = 'verify-result fail';
        el.botVerifyResult.textContent = `ไม่ผ่าน: ${data.description || res.status}`;
      }
    } catch (err) {
      el.botVerifyResult.className = 'verify-result fail';
      el.botVerifyResult.textContent = `เกิดข้อผิดพลาด: ${err.message}`;
    }
  }

  async function sendTestTelegramMessage() {
    const prevToken = config.botToken;
    const prevChat = config.chatId;
    config.botToken = el.botTokenInput.value.trim();
    config.chatId = el.chatIdInput.value.trim();

    el.botVerifyResult.className = 'verify-result';
    el.botVerifyResult.textContent = 'กำลังส่งข้อความทดสอบ...';

    const result = await sendTelegramText(
      `🔔 <b>ทดสอบการเชื่อมต่อระบบตรวจสอบเครื่อง AED</b>\nเวลา: ${escapeHtml(formatThaiDateTime(new Date().toISOString()))}`
    );

    if (result.ok) {
      el.botVerifyResult.className = 'verify-result ok';
      el.botVerifyResult.textContent = 'ส่งข้อความทดสอบเข้า Telegram สำเร็จแล้ว!';
    } else {
      el.botVerifyResult.className = 'verify-result fail';
      el.botVerifyResult.textContent = `ส่งข้อความทดสอบไม่สำเร็จ: ${result.error}`;
    }

    // Restore unsaved config until user clicks Save Settings
    config.botToken = prevToken;
    config.chatId = prevChat;
  }

  function bindEvents() {
    // Staff radio change (show/hide "Other" input)
    el.staffGrid.addEventListener('change', (e) => {
      if (e.target.name !== 'staffChoice') return;
      el.staffError.classList.add('hidden');
      if (e.target.value === '__OTHER__') {
        el.otherStaffWrap.classList.remove('hidden');
        el.otherStaffInput.focus();
      } else {
        el.otherStaffWrap.classList.add('hidden');
      }
    });

    el.otherStaffInput.addEventListener('input', () => {
      if (el.otherStaffInput.value.trim()) {
        el.staffError.classList.add('hidden');
      }
    });

    // Mark radio change
    el.aedForm.addEventListener('change', (e) => {
      if (e.target.name !== 'aedMark') return;
      el.markError.classList.add('hidden');
      if (e.target.value === 'เครื่องหมายกากบาท') {
        el.notesLabel.textContent = 'หมายเหตุ / อาการผิดปกติที่พบ (แนะนำให้ระบุ)';
      } else {
        el.notesLabel.textContent = 'หมายเหตุ / รายละเอียดเพิ่มเติม';
      }
    });

    el.aedForm.addEventListener('submit', handleFormSubmit);
    el.resetFormBtn.addEventListener('click', resetInspectionForm);

    // History actions
    el.searchInput.addEventListener('input', renderSummaryAndHistory);
    el.statusFilter.addEventListener('change', renderSummaryAndHistory);
    el.exportCsvBtn.addEventListener('click', exportCsv);
    el.clearHistoryBtn.addEventListener('click', () => {
      if (logs.length === 0) return;
      if (!confirm('ต้องการล้างประวัติการตรวจสอบทั้งหมดในเครื่องนี้ใช่หรือไม่?')) return;
      logs = [];
      saveLogs();
      renderSummaryAndHistory();
      showToast('ล้างประวัติเรียบร้อยแล้ว', 'info');
    });

    el.historyList.addEventListener('click', (e) => {
      const btn = e.target.closest('.retry-tg-btn');
      if (btn) {
        retryTelegram(btn.dataset.id);
      }
    });

    // Mobile Tabs
    el.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        el.tabButtons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        el.inspectPanel.classList.toggle('active', target === 'inspect');
        el.historyPanel.classList.toggle('active', target === 'history');
      });
    });

    // Settings Modal
    el.openSettingsBtn.addEventListener('click', openSettings);
    el.closeSettingsBtn.addEventListener('click', closeSettings);
    el.cancelSettingsBtn.addEventListener('click', closeSettings);
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) closeSettings();
    });

    el.verifyBotBtn.addEventListener('click', verifyBotToken);
    el.testMessageBtn.addEventListener('click', sendTestTelegramMessage);

    el.settingsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const parsedStaff = el.staffListInput.value
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedLocations = el.locationsInput.value
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      config = {
        botToken: el.botTokenInput.value.trim(),
        chatId: el.chatIdInput.value.trim(),
        enableTelegram: el.enableTelegramInput.checked,
        gasWebAppUrl: el.gasUrlInput.value.trim(),
        staffList: parsedStaff.length ? parsedStaff : [...DEFAULT_CONFIG.staffList],
        locations: parsedLocations.length ? parsedLocations : [...DEFAULT_CONFIG.locations]
      };
      saveConfig();
      renderStaffOptions();
      renderLocations();
      renderTelegramTargetStatus();
      closeSettings();
      showToast('บันทึกการตั้งค่าเรียบร้อยแล้ว', 'success');
    });

    el.resetConfigBtn.addEventListener('click', () => {
      if (!confirm('ต้องการคืนค่าเริ่มต้น (รวมถึงรายชื่อเจ้าหน้าที่และค่า Telegram เดิม) ใช่หรือไม่?')) return;
      config = structuredClone(DEFAULT_CONFIG);
      saveConfig();
      renderStaffOptions();
      renderLocations();
      renderTelegramTargetStatus();
      openSettings();
      showToast('คืนค่าเริ่มต้นเรียบร้อยแล้ว', 'info');
    });
  }

  function init() {
    renderStaffOptions();
    renderLocations();
    renderTelegramTargetStatus();
    renderSummaryAndHistory();
    el.checkTimeInput.value = toLocalDatetimeValue(new Date());
    updateClock();
    setInterval(updateClock, 1000);
    bindEvents();
  }

  init();
})();

