const API_URL = "https://script.google.com/macros/s/AKfycbzyFm4jwb0EykKBXNNG0jp0BycB00JO_C1snfLaM9id7162D0N22__HWgWb40EXxw/exec";
let PLANNER_PIN =
  localStorage.getItem("balice_planner_pin_v17") ||
  localStorage.getItem("balice_planner_pin_v16") ||
  localStorage.getItem("balice_planner_pin_v15") ||
  localStorage.getItem("balice_planner_pin_v14") ||
  localStorage.getItem("balice_planner_pin_v13") ||
  "270781";
const ADMIN_EMAIL = "henryk.wiertek@gmail.com";
const UNDO_WINDOW_MS = 30000;
const PLANNER_IDLE_TIMEOUT_MS = 5 * 60 * 1000;
const ALLOWED_FUNCTIONS = new Set(["rat/piel", "rat/piel/kier"]);

const STORAGE_CHAINS = {
  pin: ["balice_planner_pin_v17", "balice_planner_pin_v16", "balice_planner_pin_v15", "balice_planner_pin_v14", "balice_planner_pin_v13"],
  darkMode: ["balice_dark_mode_v17", "balice_dark_mode_v16", "balice_dark_mode_v15", "balice_dark_mode_v14", "balice_dark_mode_v13"],
  deletedStaff: ["balice_deleted_staff_v17", "balice_deleted_staff_v16", "balice_deleted_staff_v15", "balice_deleted_staff_v14", "balice_deleted_staff_v13"],
  deletedRecords: ["balice_deleted_records_v17"],
  users: ["balice_users_v17", "balice_users_v16", "balice_users_v15", "balice_users_v14", "balice_users_v13"],
  session: ["balice_session_v17", "balice_session_v16", "balice_session_v15", "balice_session_v14", "balice_session_v13"],
  myDecl: ["balice_my_decl_v17", "balice_my_decl_v16", "balice_my_decl_v15", "balice_my_decl_v14", "balice_my_decl_v13"],
  locks: ["balice_locks_v17", "balice_locks_v16", "balice_locks_v15", "balice_locks_v14", "balice_locks_v13"],
  grants: ["balice_unlocked_grants_v17", "balice_unlocked_grants_v16", "balice_unlocked_grants_v15", "balice_unlocked_grants_v14", "balice_unlocked_grants_v13"],
  reqs: ["balice_unlock_reqs_v17", "balice_unlock_reqs_v16", "balice_unlock_reqs_v15", "balice_unlock_reqs_v14", "balice_unlock_reqs_v13"],
  rates: ["balice_hourly_rates_v17", "balice_hourly_rates_v16", "balice_hourly_rates_v15", "balice_hourly_rates_v14", "balice_hourly_rates_v13"],
  holInc: ["balice_holiday_inc_v17", "balice_holiday_inc_v16", "balice_holiday_inc_v15", "balice_holiday_inc_v14", "balice_holiday_inc_v13"],
  confs: ["balice_confirmations_v17", "balice_confirmations_v16", "balice_confirmations_v15", "balice_confirmations_v14", "balice_confirmations_v13"],
  rosters: ["balice_rosters_v17", "balice_rosters_v16", "balice_rosters_v15", "balice_rosters_v14", "balice_rosters_v13"]
};

function writeChainValue(chainKeys, rawOrJsonVal, asJson = true) {
  const valStr = asJson ? JSON.stringify(rawOrJsonVal) : String(rawOrJsonVal);
  chainKeys.forEach(k => localStorage.setItem(k, valStr));
}

const DEFAULT_ROLE_RATES = {
  "Ratownik P": 60,
  "Kierowca P": 58,
  "Ratownik S": 56,
  "Kierowca S": 56
};
const DEFAULT_HOLIDAY_RATE_INCREASE = 15;

const TEAM_PREFERENCE_LABELS = {
  "BOTH": "Mogę dyżurować na obu zespołach",
  "S": "Preferuję dyżury na zespole S",
  "P": "Preferuję dyżury na zespole P"
};

function normalizeTeamPreference(val) {
  const clean = String(val || "").trim().toUpperCase();
  if (clean === "S" || clean.includes("ZESPOLE S")) return "S";
  if (clean === "P" || clean.includes("ZESPOLE P")) return "P";
  return "BOTH";
}

function getTeamPreferenceLabel(val) {
  const code = normalizeTeamPreference(val);
  return TEAM_PREFERENCE_LABELS[code] || TEAM_PREFERENCE_LABELS.BOTH;
}

function safeJsonParse(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (_) {
    return fallback;
  }
}

function loadWithChainFallback(keys, fallback) {
  for (let i = 0; i < keys.length; i++) {
    const val = safeJsonParse(keys[i], null);
    if (val !== null) {
      if (i > 0) {
        localStorage.setItem(keys[0], JSON.stringify(val));
      }
      return val;
    }
  }
  return fallback;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function applyDarkMode(enabled) {
  document.body.classList.toggle("dark-mode", Boolean(enabled));
  writeChainValue(STORAGE_CHAINS.darkMode, enabled ? "1" : "0", false);
  const toggle = document.getElementById("darkModeToggle");
  if (toggle) toggle.checked = Boolean(enabled);
}

function isAdminEmail(email) {
  return String(email || "").trim().toLowerCase() === ADMIN_EMAIL;
}

function getSenderEmail() {
  if (currentUser && currentUser.email && isAdminEmail(currentUser.email)) {
    return String(currentUser.email).trim().toLowerCase();
  }
  return ADMIN_EMAIL;
}

function sanitizeFunction(val) {
  const clean = String(val || "").trim();
  return ALLOWED_FUNCTIONS.has(clean) ? clean : "rat/piel";
}

function sanitizePhone(val) {
  return String(val || "").replace(/[^\d+\-\s()]/g, "").trim();
}

function formatWhatsAppNumber(rawPhone) {
  let digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.length === 9) digits = "48" + digits;
  return digits;
}

function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
  document.body.removeChild(ta);
  return ok;
}

function getUserIdentityKey(u) {
  if (!u) return "";
  const email = String(u.email || "").trim().toLowerCase();
  if (email) return email;
  return `${String(u.imie || "").trim()}_${String(u.nazwisko || "").trim()}`.toLowerCase();
}

function normalizeNameKey(imie, nazwisko) {
  return `${String(imie || "").trim()}_${String(nazwisko || "").trim()}`.toLowerCase();
}

function isSameLoggedUser(u) {
  if (!currentUser || !u) return false;
  const curEmail = String(currentUser.email || "").trim().toLowerCase();
  const rowEmail = String(u.email || "").trim().toLowerCase();
  if (curEmail && rowEmail && curEmail === rowEmail) return true;
  const curKey = getUserIdentityKey(currentUser);
  const rowKey = getUserIdentityKey(u);
  if (curKey && rowKey && curKey === rowKey) return true;
  const curName = normalizeNameKey(currentUser.imie, currentUser.nazwisko);
  const rowName = normalizeNameKey(u.imie, u.nazwisko);
  return Boolean(curName && curName !== "_" && curName === rowName);
}

function getEasterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day);
}

function getMovableHolidaysMap(year) {
  const easter = getEasterSunday(year);
  const items = [
    { offset: 0, name: "Wielkanoc" },
    { offset: 1, name: "Poniedziałek Wielkanocny" },
    { offset: 60, name: "Boże Ciało" }
  ];
  const map = new Map();
  items.forEach(({ offset, name }) => {
    const dt = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + offset);
    map.set(`${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`, name);
  });
  return map;
}

const FIXED_HOLIDAY_NAMES = {
  "01-01": "Nowy Rok",
  "01-06": "Święto Trzech Króli",
  "05-01": "Święto Pracy",
  "05-03": "Święto Konstytucji 3 Maja",
  "08-15": "Wniebowzięcie NMP",
  "11-01": "Wszystkich Świętych",
  "11-11": "Narodowe Święto Niepodległości",
  "12-24": "Wigilia",
  "12-25": "Boże Narodzenie",
  "12-26": "Boże Narodzenie",
  "12-31": "Sylwester"
};

const BONUS_RATE_HOLIDAY_NAMES = new Set([
  "Nowy Rok",
  "Święto Trzech Króli",
  "Wielkanoc",
  "Poniedziałek Wielkanocny",
  "Święto Pracy",
  "Święto Konstytucji 3 Maja",
  "Boże Ciało",
  "Wigilia",
  "Boże Narodzenie",
  "Sylwester"
]);

const WEEKDAY_SHORT_PL = ["Nd", "Pn", "Wt", "Śr", "Cz", "Pt", "Sb"];

function getHolidayName(year, mIdx, day) {
  const mmdd = `${String(mIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (FIXED_HOLIDAY_NAMES[mmdd]) return FIXED_HOLIDAY_NAMES[mmdd];
  const movable = getMovableHolidaysMap(year);
  return movable.get(mmdd) || "";
}

function isBonusRateHoliday(year, mIdx, day) {
  const hName = getHolidayName(year, mIdx, day);
  return Boolean(hName && BONUS_RATE_HOLIDAY_NAMES.has(hName));
}

function calcHolidayHoursForEntry(year, mIdx, day, sysMode, rangeStr, hoursCount) {
  const h = Number(hoursCount) || 0;
  if (h <= 0) return 0;

  if (sysMode === "24") {
    return isBonusRateHoliday(year, mIdx, day) ? h : 0;
  }

  if (rangeStr === "7:00-19:00") {
    return isBonusRateHoliday(year, mIdx, day) ? h : 0;
  }

  if (rangeStr === "19:00-7:00") {
    const startHol = isBonusRateHoliday(year, mIdx, day);
    const nextDt = new Date(year, mIdx, day + 1);
    const endHol = isBonusRateHoliday(nextDt.getFullYear(), nextDt.getMonth(), nextDt.getDate());
    if (startHol && endHol) return h;
    if (startHol || endHol) return Math.round((h / 2) * 100) / 100;
    return 0;
  }

  return isBonusRateHoliday(year, mIdx, day) ? h : 0;
}

/* ============================================================================
   TRWAŁY REJESTR USUNIĘĆ (ZABEZPIECZA PRZED POWROTEM REKORDÓW Z ARKUSZA)
   ============================================================================ */
let deletedStaffStore = loadWithChainFallback(STORAGE_CHAINS.deletedStaff, {});
let deletedRecordsStore = loadWithChainFallback(STORAGE_CHAINS.deletedRecords, {
  confirmations: {},
  declarations: {},
  rosters: {}
});

function saveDeletedStaffStore() {
  writeChainValue(STORAGE_CHAINS.deletedStaff, deletedStaffStore, true);
}

function saveDeletedRecordsStore() {
  writeChainValue(STORAGE_CHAINS.deletedRecords, deletedRecordsStore, true);
}

function makeDeclTombstoneKey(miesiac, email, imie, nazwisko) {
  const m = String(miesiac || "").trim().toLowerCase();
  const ident = String(email || normalizeNameKey(imie, nazwisko)).trim().toLowerCase();
  return `${m}__${ident}`;
}

function markDeclarationDeleted(miesiac, email, imie, nazwisko) {
  const key = makeDeclTombstoneKey(miesiac, email, imie, nazwisko);
  if (key && key !== "__") {
    deletedRecordsStore.declarations[key] = Date.now();
    saveDeletedRecordsStore();
  }
}

function unmarkDeclarationDeleted(miesiac, email, imie, nazwisko) {
  const key = makeDeclTombstoneKey(miesiac, email, imie, nazwisko);
  if (deletedRecordsStore.declarations[key]) {
    delete deletedRecordsStore.declarations[key];
    saveDeletedRecordsStore();
  }
}

function isDeclarationDeleted(miesiac, email, imie, nazwisko) {
  const key = makeDeclTombstoneKey(miesiac, email, imie, nazwisko);
  return Boolean(deletedRecordsStore.declarations[key]);
}

function markConfirmationDeleted(confId) {
  if (!confId) return;
  deletedRecordsStore.confirmations[String(confId)] = Date.now();
  saveDeletedRecordsStore();
}

function isConfirmationDeleted(confId) {
  if (!confId) return false;
  return Boolean(deletedRecordsStore.confirmations[String(confId)]);
}

function markRosterDeleted(monthStr) {
  if (!monthStr) return;
  deletedRecordsStore.rosters[String(monthStr).trim()] = Date.now();
  saveDeletedRecordsStore();
}

function unmarkRosterDeleted(monthStr) {
  const k = String(monthStr || "").trim();
  if (deletedRecordsStore.rosters[k]) {
    delete deletedRecordsStore.rosters[k];
    saveDeletedRecordsStore();
  }
}

function isRosterDeleted(monthStr) {
  return Boolean(deletedRecordsStore.rosters[String(monthStr || "").trim()]);
}

function isPermanentlyDeleted(person) {
  if (!person) return false;
  const email = String(person.email || "").trim().toLowerCase();
  if (isAdminEmail(email)) return false;
  const nameKey = normalizeNameKey(person.imie, person.nazwisko);
  return Boolean((email && deletedStaffStore[email]) || (nameKey && nameKey !== "_" && deletedStaffStore[nameKey]));
}

function markPermanentlyDeleted(person) {
  if (!person) return;
  const email = String(person.email || "").trim().toLowerCase();
  if (isAdminEmail(email)) return;
  const nameKey = normalizeNameKey(person.imie, person.nazwisko);
  if (email) deletedStaffStore[email] = { deletedAt: Date.now(), email, imie: person.imie || "", nazwisko: person.nazwisko || "" };
  if (nameKey && nameKey !== "_") deletedStaffStore[nameKey] = { deletedAt: Date.now(), email, imie: person.imie || "", nazwisko: person.nazwisko || "" };
  saveDeletedStaffStore();
}

function clearDeletedMark(person) {
  if (!person) return;
  const email = String(person.email || "").trim().toLowerCase();
  const nameKey = normalizeNameKey(person.imie, person.nazwisko);
  if (email && deletedStaffStore[email]) delete deletedStaffStore[email];
  if (nameKey && nameKey !== "_" && deletedStaffStore[nameKey]) delete deletedStaffStore[nameKey];
  saveDeletedStaffStore();
}

let usersStore = loadWithChainFallback(STORAGE_CHAINS.users, {});
Object.keys(usersStore).forEach(k => {
  usersStore[k].funkcja = sanitizeFunction(usersStore[k].funkcja);
  usersStore[k].phone = sanitizePhone(usersStore[k].phone);
});

let currentUser = loadWithChainFallback(STORAGE_CHAINS.session, null);
if (currentUser) {
  currentUser.funkcja = sanitizeFunction(currentUser.funkcja);
  currentUser.phone = sanitizePhone(currentUser.phone);
}

let myDeclarations = loadWithChainFallback(STORAGE_CHAINS.myDecl, [])
  .filter(d => !isDeclarationDeleted(d.miesiac, d.email, d.imie, d.nazwisko))
  .map(d => ({
    ...d,
    funkcja: sanitizeFunction(d.funkcja),
    preferencjaZespolu: normalizeTeamPreference(d.preferencjaZespolu)
  }));

let submittedLocks = loadWithChainFallback(STORAGE_CHAINS.locks, {});
let unlockedGrants = loadWithChainFallback(STORAGE_CHAINS.grants, {});
let unlockRequests = loadWithChainFallback(STORAGE_CHAINS.reqs, {});
let hourlyRates = loadWithChainFallback(STORAGE_CHAINS.rates, {});
let holidayRateIncreases = loadWithChainFallback(STORAGE_CHAINS.holInc, {});
let confirmations = loadWithChainFallback(STORAGE_CHAINS.confs, [])
  .filter(item => item && !isConfirmationDeleted(item.id))
  .map((item, idx) => ({
    id: item.id || `conf_${Date.now()}_${idx}`,
    userKey: item.userKey || "",
    ...item
  }));

let rostersStore = loadWithChainFallback(STORAGE_CHAINS.rosters, {});
Object.keys(rostersStore).forEach(mKey => {
  if (isRosterDeleted(mKey)) delete rostersStore[mKey];
});

let activeRosterSourceMode = "month";
let selectedEntryIds = new Set();
let selectedCalendarDays = new Set();
let isDraggingCalendar = false;
let dragTargetSelectState = true;
let selectedRoleChips = new Set();
let selectedStaffKeysForDelete = new Set();

let isPlannerAuth = false;
let plannerIdleTimer = null;
let undoTimer = null;
let pendingPdfExportContext = null;
let activeSyncOperations = 0;

function persistAllStores() {
  writeChainValue(STORAGE_CHAINS.users, usersStore, true);
  writeChainValue(STORAGE_CHAINS.myDecl, myDeclarations, true);
  writeChainValue(STORAGE_CHAINS.locks, submittedLocks, true);
  writeChainValue(STORAGE_CHAINS.grants, unlockedGrants, true);
  writeChainValue(STORAGE_CHAINS.reqs, unlockRequests, true);
  writeChainValue(STORAGE_CHAINS.rates, hourlyRates, true);
  writeChainValue(STORAGE_CHAINS.holInc, holidayRateIncreases, true);
  writeChainValue(STORAGE_CHAINS.confs, confirmations, true);
  writeChainValue(STORAGE_CHAINS.rosters, rostersStore, true);
}

function resetPlannerIdleTimer() {
  if (plannerIdleTimer) {
    clearTimeout(plannerIdleTimer);
    plannerIdleTimer = null;
  }
  if (isPlannerAuth) {
    plannerIdleTimer = setTimeout(() => {
      lockPlannerMode(true);
    }, PLANNER_IDLE_TIMEOUT_MS);
  }
}

async function unlockPlannerMode(enteredPass) {
  if (!currentUser || !isAdminEmail(currentUser.email)) return false;
  if (!verifyPlannerPassword(enteredPass)) return false;
  isPlannerAuth = true;
  document.getElementById("plannerUnlockModalBar").style.display = "none";
  document.getElementById("plannerUnlockTopInput").value = "";
  resetPlannerIdleTimer();
  await fetchRemoteUsers();
  refreshPlannerAccessUI();
  return true;
}

function lockPlannerMode(wasAuto = false) {
  isPlannerAuth = false;
  if (plannerIdleTimer) {
    clearTimeout(plannerIdleTimer);
    plannerIdleTimer = null;
  }
  document.getElementById("plannerUnlockModalBar").style.display = "none";
  document.getElementById("plannerUnlockTopInput").value = "";
  const choiceTile = document.getElementById("pdfExportChoiceTile");
  if (choiceTile) choiceTile.style.display = "none";
  refreshPlannerAccessUI();
  if (wasAuto) {
    alert("Funkcje Planisty / Administratora zostały automatycznie zablokowane po 5 minutach bezczynności.");
  }
}

function refreshPlannerAccessUI() {
  const isAdminUser = Boolean(currentUser && isAdminEmail(currentUser.email));
  const openBtn = document.getElementById("openPlannerUnlockBarBtn");
  const lockBtn = document.getElementById("lockPlannerNowBtn");
  const emailAllBtn = document.getElementById("emailAllStaffBtn");
  const execAdminPanel = document.getElementById("plannerExecutionAdminPanel");

  if (openBtn) openBtn.style.display = (isAdminUser && !isPlannerAuth) ? "inline-flex" : "none";
  if (lockBtn) lockBtn.style.display = (isAdminUser && isPlannerAuth) ? "inline-flex" : "none";
  if (emailAllBtn) emailAllBtn.style.display = isPlannerAuth ? "inline-flex" : "none";
  if (execAdminPanel) execAdminPanel.style.display = isPlannerAuth ? "block" : "none";

  const roleEl = document.getElementById("loggedUserRole");
  if (roleEl && currentUser) {
    roleEl.style.display = "block";
    if (isAdminUser) {
      roleEl.textContent = isPlannerAuth
        ? `Planista / Administrator (ODBLOKOWANY) • Funkcja: ${currentUser.funkcja}`
        : `Planista / Administrator (ZABLOKOWANY — kliknij Odblokuj) • Funkcja: ${currentUser.funkcja}`;
    } else {
      roleEl.textContent = `Funkcja: ${currentUser.funkcja}`;
    }
  }

  applyAdminTileVisibility();

  document.getElementById("refreshStaffBtn").style.display = isPlannerAuth ? "inline-flex" : "none";
  document.getElementById("plannerPanelBody").style.display = isPlannerAuth ? "block" : "none";
  document.getElementById("permsContentBox").style.display = isPlannerAuth ? "block" : "none";
  document.getElementById("staffContentBox").style.display = isPlannerAuth ? "block" : "none";
  document.getElementById("requestsContentBox").style.display = isPlannerAuth ? "block" : "none";

  if (isPlannerAuth) {
    const sel = document.getElementById("planMonthSelect");
    const monthsPool = Array.from(new Set([
      ...MONTHS.map(m => `${m} ${defY}`),
      ...myDeclarations.map(d => d.miesiac).filter(Boolean)
    ]));
    const prevVal = sel.value || `${MONTHS[defM]} ${defY}`;
    sel.innerHTML = monthsPool.map(m => `<option value="${escapeHtml(m)}" ${m === prevVal ? "selected" : ""}>${escapeHtml(m)}</option>`).join("");
    sel.onchange = () => {
      renderPlannerOverview();
      renderPlannerDrafts();
    };
    renderPlannerOverview();
    renderPlannerDrafts();
    renderPermsTable();
    renderStaffTable();
    renderUnlockRequestsTab();
    renderPlannerExecutionSection();
  }

  renderPublicRosterTab();
  renderPhoneListTable();
}

function getCurrentUserKey() {
  if (!currentUser) return "anon";
  return getUserIdentityKey(currentUser) || "anon";
}

function pruneDeletedUsersFromStores() {
  let changed = false;
  Object.entries(usersStore).forEach(([key, u]) => {
    if (isPermanentlyDeleted(u) || isPermanentlyDeleted({ email: key })) {
      delete usersStore[key];
      changed = true;
    }
  });
  const prevDeclLen = myDeclarations.length;
  myDeclarations = myDeclarations.filter(d => !isPermanentlyDeleted(d) && !isDeclarationDeleted(d.miesiac, d.email, d.imie, d.nazwisko));
  if (myDeclarations.length !== prevDeclLen) changed = true;

  const prevLocksCount = Object.keys(submittedLocks).length;
  Object.entries(submittedLocks).forEach(([lKey, rec]) => {
    if (rec && rec.payload && (isPermanentlyDeleted(rec.payload) || isDeclarationDeleted(rec.payload.miesiac, rec.payload.email, rec.payload.imie, rec.payload.nazwisko))) {
      delete submittedLocks[lKey];
    }
  });
  if (Object.keys(submittedLocks).length !== prevLocksCount) changed = true;

  const prevConfLen = confirmations.length;
  confirmations = confirmations.filter(c => c && !isConfirmationDeleted(c.id) && !isPermanentlyDeleted(c));
  if (confirmations.length !== prevConfLen) changed = true;

  if (changed) persistAllStores();
}

function getFirstFreeNumber(excludeKey = "") {
  const used = new Set();
  Object.entries(usersStore).forEach(([key, u]) => {
    if (!u || isPermanentlyDeleted(u)) return;
    if (excludeKey && key === excludeKey) return;
    const num = Number(u.nr);
    if (Number.isInteger(num) && num >= 1) used.add(num);
  });
  let candidate = 1;
  while (used.has(candidate)) candidate++;
  return candidate;
}

function ensureUniqueNumbersAndSync() {
  pruneDeletedUsersFromStores();
  const used = new Set();
  const entries = Object.entries(usersStore).sort((a, b) => {
    const nrA = Number(a[1] && a[1].nr) || Number.MAX_SAFE_INTEGER;
    const nrB = Number(b[1] && b[1].nr) || Number.MAX_SAFE_INTEGER;
    if (nrA !== nrB) return nrA - nrB;
    return String(a[1] && a[1].nazwisko || "").localeCompare(String(b[1] && b[1].nazwisko || ""), "pl");
  });

  entries.forEach(([key, u]) => {
    if (!u) return;
    u.phone = sanitizePhone(u.phone);
    u.funkcja = sanitizeFunction(u.funkcja);
    const currentNr = Number(u.nr);
    if (Number.isInteger(currentNr) && currentNr >= 1 && !used.has(currentNr)) {
      u.nr = currentNr;
      used.add(currentNr);
    } else {
      let freeNr = 1;
      while (used.has(freeNr)) freeNr++;
      u.nr = freeNr;
      used.add(freeNr);
    }
    usersStore[key] = u;
  });
  persistAllStores();

  if (currentUser) {
    const curKey = getUserIdentityKey(currentUser);
    const matched = usersStore[curKey] || Object.values(usersStore).find(
      x => String(x.email || "").toLowerCase() === String(currentUser.email || "").toLowerCase()
    );
    if (matched && Number(matched.nr) >= 1) {
      currentUser.nr = Number(matched.nr);
      currentUser.phone = sanitizePhone(matched.phone);
      currentUser.funkcja = sanitizeFunction(matched.funkcja);
      writeChainValue(STORAGE_CHAINS.session, currentUser, true);
      const badge = document.getElementById("loggedUserBadge");
      if (badge && document.getElementById("mainApp").style.display !== "none") {
        badge.textContent = `${currentUser.imie} ${currentUser.nazwisko} (#${currentUser.nr})`;
      }
    }
  }
}

function applyAdminTileVisibility() {
  const canSeeAdmin = Boolean(currentUser && isAdminEmail(currentUser.email) && isPlannerAuth);
  document.querySelectorAll(".admin-only-tile").forEach(tile => {
    tile.style.display = canSeeAdmin ? "block" : "none";
  });
  if (!canSeeAdmin) {
    const activeTile = document.querySelector(".tile-btn.active");
    if (activeTile && activeTile.classList.contains("admin-only-tile")) {
      document.querySelectorAll(".tile-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
      const firstTile = document.querySelector('.tile-btn[data-tab="tab-form"]');
      if (firstTile) firstTile.classList.add("active");
      document.getElementById("tab-form").classList.add("active");
    }
  }
}

function getAllowedRoleTeamsForUser() {
  return ["Ratownik P", "Kierowca P", "Ratownik S", "Kierowca S"];
}

function getSummaryRowsForUser() {
  return ["Ratownik P", "Kierowca P", "Ratownik S", "Kierowca S"];
}

function renderRoleTeamChips() {
  const allowedRoles = getAllowedRoleTeamsForUser();
  const systemSelect = document.getElementById("confShiftSystem");
  const sysMode = (systemSelect ? systemSelect.value : "12|7:00-19:00").split("|")[0];
  const is24h = sysMode === "24";

  const hintEl = document.getElementById("roleSelectionHint");
  if (hintEl) {
    hintEl.textContent = is24h
      ? "24h: kliknij 1 stanowisko (dopisze pełne 24h do tego stanowiska) lub 2 stanowiska (po 12h każde):"
      : "12h: wybierz 1 stanowisko (Ratownik P / Kierowca P / Ratownik S / Kierowca S):";
  }

  Array.from(selectedRoleChips).forEach(r => {
    if (!allowedRoles.includes(r)) selectedRoleChips.delete(r);
  });
  if (!is24h && selectedRoleChips.size > 1) {
    const firstVal = Array.from(selectedRoleChips)[0];
    selectedRoleChips = new Set(firstVal ? [firstVal] : []);
  }

  const container = document.getElementById("confRoleTeamChips");
  if (!container) return;

  container.innerHTML = allowedRoles.map(roleName => {
    const isActive = selectedRoleChips.has(roleName);
    return `
      <button type="button" class="role-chip ${isActive ? "active" : ""}" data-role-chip="${escapeHtml(roleName)}">
        <span>${isActive ? "✓" : "+"}</span>
        <span>${escapeHtml(roleName)}</span>
      </button>
    `;
  }).join("");

  container.querySelectorAll(".role-chip").forEach(btn => {
    btn.addEventListener("click", () => {
      const rName = btn.dataset.roleChip;
      if (selectedRoleChips.has(rName)) {
        selectedRoleChips.delete(rName);
      } else {
        if (!is24h) {
          selectedRoleChips = new Set([rName]);
        } else {
          if (selectedRoleChips.size >= 2) {
            const st = document.getElementById("confStatus");
            st.className = "status warn";
            st.textContent = "W systemie 24-godzinnym możesz wybrać maksymalnie 2 stanowiska.";
            return;
          }
          selectedRoleChips.add(rName);
        }
      }
      renderRoleTeamChips();
    });
  });
}

const MONTHS = [
  "Styczeń", "Luty", "Marzec", "Kwiecień", "Maj", "Czerwiec",
  "Lipiec", "Sierpień", "Wrzesień", "Październik", "Listopad", "Grudzień"
];
const WEEKDAYS_FULL = ["Niedziela", "Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota"];

const now = new Date();
const curM = now.getMonth();
const curY = now.getFullYear();
let defM = curM + 1;
let defY = curY;
if (defM > 11) { defM = 0; defY++; }

function parseMonthYearStr(mStr) {
  const parts = String(mStr || "").trim().split(/\s+/);
  const mIdx = MONTHS.indexOf(parts[0]);
  const yVal = parseInt(parts[1], 10);
  return {
    mIdx: mIdx >= 0 ? mIdx : curM,
    yVal: Number.isInteger(yVal) && yVal > 1900 ? yVal : curY
  };
}

function buildMonthYearOptions(startOffsetMonths = -12, endOffsetMonths = 12) {
  const list = [];
  for (let offset = startOffsetMonths; offset <= endOffsetMonths; offset++) {
    const dt = new Date(curY, curM + offset, 1);
    list.push(`${MONTHS[dt.getMonth()]} ${dt.getFullYear()}`);
  }
  return list;
}

function initHoursMonthDropdown(targetMonthStr = "") {
  const dd = document.getElementById("hoursMonthDropdown");
  const currentSelected = targetMonthStr || (dd && dd.value) || `${MONTHS[curM]} ${curY}`;
  const options = Array.from(new Set([
    ...buildMonthYearOptions(-18, 18),
    currentSelected,
    ...confirmations.map(c => c.miesiac).filter(Boolean)
  ]));
  dd.innerHTML = options.map(m => `<option value="${escapeHtml(m)}" ${m === currentSelected ? "selected" : ""}>${escapeHtml(m)}</option>`).join("");
}

function stepHoursMonth(deltaMonths) {
  const { mIdx, yVal } = parseMonthYearStr(getSelectedHoursMonth());
  const nextDt = new Date(yVal, mIdx + deltaMonths, 1);
  const nextStr = `${MONTHS[nextDt.getMonth()]} ${nextDt.getFullYear()}`;
  selectedCalendarDays.clear();
  selectedEntryIds.clear();
  initHoursMonthDropdown(nextStr);
  renderHoursSummary();
}

function resolvePersonForConfirmation(c) {
  const uKey = String(c.userKey || "").trim().toLowerCase();
  if (uKey && usersStore[uKey]) return usersStore[uKey];
  const byKey = Object.values(usersStore).find(u => getUserIdentityKey(u) === uKey);
  if (byKey) return byKey;
  const im = String(c.imie || "").trim().toLowerCase();
  const naz = String(c.nazwisko || "").trim().toLowerCase();
  if (im || naz) {
    const byName = Object.values(usersStore).find(
      u => String(u.imie || "").trim().toLowerCase() === im && String(u.nazwisko || "").trim().toLowerCase() === naz
    );
    if (byName) return byName;
  }
  return null;
}

function getShiftSlotsForEntry(c) {
  const g = String(c.godziny || "");
  const sys = String(c.systemGodzin || "");
  const h = Number(c.godzinLiczba) || 0;
  if (sys === "24" && h === 24) return ["D", "N"];
  if (g.includes("7:00-19:00")) return ["D"];
  if (g.includes("19:00-7:00")) return ["N"];
  return ["D"];
}

function getPlannerExecutionMonth() {
  const sel = document.getElementById("execMonthSelect");
  return (sel && sel.value) ? sel.value : getSelectedHoursMonth();
}

function syncExecMonthDropdown(preferredMonth = "") {
  const sel = document.getElementById("execMonthSelect");
  if (!sel) return;
  const targetMonth = preferredMonth || sel.value || getSelectedHoursMonth();
  const options = Array.from(new Set([
    ...buildMonthYearOptions(-18, 12),
    getSelectedHoursMonth(),
    targetMonth,
    ...confirmations.map(c => c.miesiac).filter(Boolean)
  ]));
  sel.innerHTML = options.map(m =>
    `<option value="${escapeHtml(m)}" ${m === targetMonth ? "selected" : ""}>${escapeHtml(m)}</option>`
  ).join("");
}

function analyzeMonthExecution(selectedMonth) {
  ensureUniqueNumbersAndSync();
  const { mIdx, yVal } = parseMonthYearStr(selectedMonth);
  const daysInMonth = new Date(yVal, mIdx + 1, 0).getDate();
  const monthNameOnly = MONTHS[mIdx];

  const rawEntries = confirmations.filter(c => (c.miesiac || `${MONTHS[curM]} ${curY}`) === selectedMonth && !isConfirmationDeleted(c.id));
  const enriched = [];

  rawEntries.forEach(c => {
    const person = resolvePersonForConfirmation(c);
    const posLower = String(c.stanowiskoZespol || "").toLowerCase();
    if (posLower.includes("lekarz")) return;

    const personKey = person
      ? getUserIdentityKey(person)
      : (c.userKey || `${c.imie || ""}_${c.nazwisko || ""}`.toLowerCase() || "nieznany");
    const fullName = person
      ? `${person.imie} ${person.nazwisko}`
      : (`${c.imie || ""} ${c.nazwisko || ""}`.trim() || personKey);
    const nr = person ? person.nr : "—";
    const funkcja = person ? sanitizeFunction(person.funkcja) : "rat/piel";

    enriched.push({
      id: c.id,
      personKey,
      nr,
      fullName,
      funkcja,
      rok: yVal,
      miesiacNazwa: monthNameOnly,
      miesiacPelny: selectedMonth,
      dzien: Number(c.dzien),
      godziny: c.godziny || "",
      godzinLiczba: Number(c.godzinLiczba) || 0,
      stanowiskoZespol: c.stanowiskoZespol || "",
      slots: getShiftSlotsForEntry(c)
    });
  });

  const issues = [];
  const maxLimit = 4;
  const groupLabel = "rat/piel oraz rat/piel/kier";

  for (let d = 1; d <= daysInMonth; d++) {
    ["D", "N"].forEach(slotCode => {
      const shiftLabel = slotCode === "D" ? "Dzień (7:00–19:00)" : "Noc (19:00–7:00)";
      const matching = enriched.filter(e => e.dzien === d && e.slots.includes(slotCode));

      const seenByPerson = new Map();
      matching.forEach(item => {
        if (seenByPerson.has(item.personKey)) {
          issues.push(`Duplikat wpisu: dzień ${d} (${shiftLabel}) — pracownik ${item.fullName} ma więcej niż 1 wpis (${groupLabel}).`);
        } else {
          seenByPerson.set(item.personKey, item);
        }
      });

      const uniquePeople = Array.from(seenByPerson.values());
      if (uniquePeople.length > maxLimit) {
        const namesList = uniquePeople.map(x => `${x.fullName} (${x.stanowiskoZespol})`).join(", ");
        issues.push(
          `Przekroczony limit obsady (${uniquePeople.length}/${maxLimit}): dzień ${d} (${shiftLabel}) w grupie ${groupLabel} — wpisani: ${namesList}.`
        );
      }
    });
  }

  const peopleInGroup = Object.values(usersStore)
    .filter(u => {
      const f = sanitizeFunction(u.funkcja);
      return f === "rat/piel" || f === "rat/piel/kier";
    })
    .sort((a, b) => a.nr - b.nr);

  const perEmployeeMap = new Map();
  peopleInGroup.forEach(p => {
    const k = getUserIdentityKey(p);
    perEmployeeMap.set(k, {
      personKey: k,
      nr: p.nr,
      fullName: `${p.imie} ${p.nazwisko}`,
      phone: sanitizePhone(p.phone),
      funkcja: sanitizeFunction(p.funkcja),
      rok: yVal,
      miesiacNazwa: monthNameOnly,
      miesiacPelny: selectedMonth,
      entries: []
    });
  });

  enriched.forEach(item => {
    if (!perEmployeeMap.has(item.personKey)) {
      const personObj = usersStore[item.personKey] || null;
      perEmployeeMap.set(item.personKey, {
        personKey: item.personKey,
        nr: item.nr,
        fullName: item.fullName,
        phone: personObj ? sanitizePhone(personObj.phone) : "",
        funkcja: item.funkcja,
        rok: yVal,
        miesiacNazwa: monthNameOnly,
        miesiacPelny: selectedMonth,
        entries: []
      });
    }
    perEmployeeMap.get(item.personKey).entries.push(item);
  });

  perEmployeeMap.forEach(emp => {
    emp.entries.sort((a, b) => a.dzien - b.dzien);
  });

  return {
    selectedMonth,
    rok: yVal,
    miesiacNazwa: monthNameOnly,
    enriched,
    issues,
    employeesList: Array.from(perEmployeeMap.values())
  };
}

function renderPlannerExecutionSection() {
  if (!isPlannerAuth) return;
  syncExecMonthDropdown();
  const selectedMonth = getPlannerExecutionMonth();
  const badge = document.getElementById("execAdminMonthBadge");
  if (badge) badge.textContent = `Miesiąc: ${selectedMonth}`;

  const empSelect = document.getElementById("execEmployeeSelect");
  if (!empSelect) return;

  ensureUniqueNumbersAndSync();
  const allUsers = Object.values(usersStore).sort((a, b) => a.nr - b.nr);
  const prevSelected = empSelect.value;

  const optionsHtml = [
    `<option value="__ALL__">Wszyscy pracownicy (${selectedMonth})</option>`,
    ...allUsers.map(u => {
      const k = getUserIdentityKey(u);
      return `<option value="${escapeHtml(k)}" ${k === prevSelected ? "selected" : ""}>#${escapeHtml(u.nr)} ${escapeHtml(u.imie)} ${escapeHtml(u.nazwisko)} (${escapeHtml(sanitizeFunction(u.funkcja))})</option>`;
    })
  ].join("");
  empSelect.innerHTML = optionsHtml;
  if (prevSelected && Array.from(empSelect.options).some(o => o.value === prevSelected)) {
    empSelect.value = prevSelected;
  }

  renderExecutionEmployeePreview();
}

function renderExecutionEmployeePreview() {
  if (!isPlannerAuth) return;
  const selectedMonth = getPlannerExecutionMonth();
  const empSelect = document.getElementById("execEmployeeSelect");
  const tbody = document.getElementById("execEmployeePreviewBody");
  const titleEl = document.getElementById("execSelectedEmployeePreviewTitle");
  if (!empSelect || !tbody) return;

  const chosenKey = empSelect.value || "__ALL__";
  const spData = analyzeMonthExecution(selectedMonth);
  const combinedEntries = [...spData.enriched].sort((a, b) => {
    if (a.dzien !== b.dzien) return a.dzien - b.dzien;
    return String(a.fullName).localeCompare(String(b.fullName), "pl");
  });

  const filtered = chosenKey === "__ALL__"
    ? combinedEntries
    : combinedEntries.filter(e => e.personKey === chosenKey);

  if (titleEl) {
    const selectedOptText = empSelect.options[empSelect.selectedIndex] ? empSelect.options[empSelect.selectedIndex].text : "";
    titleEl.textContent = `Podgląd potwierdzonych dyżurów (${selectedMonth}) — ${selectedOptText}:`;
  }

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="center">Brak potwierdzonych dyżurów w systemie dla wybranego kryterium (${escapeHtml(selectedMonth)}).</td></tr>`;
    return;
  }

  const totalH = filtered.reduce((acc, r) => acc + r.godzinLiczba, 0);
  tbody.innerHTML = filtered.map(r => `
    <tr>
      <td class="center"><strong>${escapeHtml(r.rok)}</strong></td>
      <td class="center">${escapeHtml(r.miesiacNazwa)}</td>
      <td class="center"><strong>${escapeHtml(r.dzien)}</strong></td>
      <td><strong>#${escapeHtml(r.nr)} ${escapeHtml(r.fullName)}</strong></td>
      <td>${escapeHtml(r.funkcja)}</td>
      <td>${escapeHtml(r.godziny)}</td>
      <td>${escapeHtml(r.stanowiskoZespol)}</td>
      <td class="center"><strong>${escapeHtml(r.godzinLiczba)} godz.</strong></td>
    </tr>
  `).join("") + `
    <tr class="team-banner">
      <td colspan="7" class="right"><strong>Suma godzin:</strong></td>
      <td class="center"><strong>${totalH} godz.</strong></td>
    </tr>
  `;
}

function runAndDisplayExecutionValidation() {
  const selectedMonth = getPlannerExecutionMonth();
  const box = document.getElementById("execValidationResultBox");
  if (!box) return { ok: true, issues: [] };

  const issues = analyzeMonthExecution(selectedMonth).issues;

  if (!issues.length) {
    box.className = "status ok";
    box.innerHTML = `✓ Weryfikacja poprawna (${escapeHtml(selectedMonth)}): brak zduplikowanych wpisów oraz zachowany limit obsady (rat/piel/kier: max 4/zmianę).`;
    return { ok: true, issues: [] };
  } else {
    box.className = "status warn";
    box.innerHTML =
      `<strong>⚠️ Wykryto rozbieżności lub duplikaty w potwierdzeniach (${escapeHtml(selectedMonth)}):</strong><ul style="margin:6px 0 0 18px; padding:0;">` +
      issues.map(i => `<li>${escapeHtml(i)}</li>`).join("") +
      `</ul>`;
    return { ok: false, issues };
  }
}

function exportExecutionToSheetCsv() {
  if (!isPlannerAuth) return;
  const selectedMonth = getPlannerExecutionMonth();
  const empSelect = document.getElementById("execEmployeeSelect");
  const chosenKey = (empSelect && empSelect.value) ? empSelect.value : "__ALL__";
  runAndDisplayExecutionValidation();

  const analysis = analyzeMonthExecution(selectedMonth);
  const targetEmployees = chosenKey === "__ALL__"
    ? analysis.employeesList
    : analysis.employeesList.filter(emp => emp.personKey === chosenKey);

  const sep = ";";
  const q = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
  let csv = "\uFEFF";

  const header = ["Nr", "Pracownik", "Funkcja", "Rok", "Miesiąc", "Dzień potwierdzenia", "Godziny / Zmiana", "Stanowisko / Zespół", "Liczba godzin"];
  csv += header.map(q).join(sep) + "\n";

  targetEmployees.forEach(emp => {
    if (!emp.entries.length) {
      csv += [emp.nr, emp.fullName, emp.funkcja, emp.rok, emp.miesiacNazwa, "Brak wpisów", "—", "—", "0"].map(q).join(sep) + "\n";
    } else {
      emp.entries.forEach(e => {
        csv += [emp.nr, emp.fullName, emp.funkcja, e.rok, e.miesiacNazwa, e.dzien, e.godziny, e.stanowiskoZespol, e.godzinLiczba].map(q).join(sep) + "\n";
      });
    }
  });

  const suffix = chosenKey === "__ALL__" ? "Wszyscy" : (targetEmployees[0] ? targetEmployees[0].fullName.replace(/\s+/g, "_") : "Pracownik");
  const safeMonth = selectedMonth.replace(/\s+/g, "_");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Wykonanie_${suffix}_${safeMonth}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildExecutionPdfHtml(targetEmployees) {
  const groupTitle = "rat/piel oraz rat/piel/kier";
  return targetEmployees.map(emp => {
    const totalHours = emp.entries.reduce((acc, e) => acc + e.godzinLiczba, 0);
    const rowsHtml = emp.entries.length
      ? emp.entries.map((e, idx) => `
          <tr>
            <td class="center">${idx + 1}</td>
            <td class="center"><strong>${escapeHtml(e.rok)}</strong></td>
            <td class="center">${escapeHtml(e.miesiacNazwa)}</td>
            <td class="center"><strong>${escapeHtml(e.dzien)}</strong></td>
            <td>${escapeHtml(e.godziny)}</td>
            <td>${escapeHtml(e.stanowiskoZespol)}</td>
            <td class="center">${escapeHtml(e.godzinLiczba)} godz.</td>
          </tr>
        `).join("")
      : `<tr><td colspan="7" class="center">Brak potwierdzonych dyżurów w miesiącu ${escapeHtml(emp.miesiacPelny)}.</td></tr>`;

    return `
      <div class="exec-a4-page">
        <h2>Podgląd potwierdzonych dyżurów — MPL Balice</h2>
        <div class="exec-meta">
          <strong>Grupa:</strong> ${escapeHtml(groupTitle)} &nbsp;|&nbsp;
          <strong>Okres:</strong> ${escapeHtml(emp.miesiacNazwa)} ${escapeHtml(emp.rok)}<br>
          <strong>Pracownik:</strong> #${escapeHtml(emp.nr)} ${escapeHtml(emp.fullName)} &nbsp;|&nbsp;
          <strong>Funkcja:</strong> ${escapeHtml(emp.funkcja)}
        </div>
        <table>
          <thead>
            <tr>
              <th class="center">Lp.</th>
              <th class="center">Rok</th>
              <th class="center">Miesiąc</th>
              <th class="center">Dzień potwierdzenia</th>
              <th>Godziny dyżuru</th>
              <th>Stanowisko / Zespół</th>
              <th class="center">Liczba godzin</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr>
              <td colspan="6" class="right"><strong>Łączna liczba potwierdzonych godzin (${escapeHtml(emp.miesiacNazwa)} ${escapeHtml(emp.rok)}):</strong></td>
              <td class="center"><strong>${totalHours} godz.</strong></td>
            </tr>
          </tbody>
        </table>
        <div style="margin-top:18px; font-size:11px; color:#334155; display:flex; justify-content:space-between;">
          <span>Wygenerowano z systemu MPL Balice: ${escapeHtml(new Date().toLocaleString("pl-PL"))}</span>
          <span>Podpis Planisty / Administratora: ........................................</span>
        </div>
      </div>
    `;
  }).join("");
}

function triggerExecutionPrintWithPages(pagesHtml) {
  const container = document.getElementById("executionPdfPrintContainer");
  container.innerHTML = pagesHtml;

  const orientStyle = document.getElementById("dynamicPrintPageOrientationStyle");
  if (orientStyle) {
    orientStyle.textContent = `@page { size: A4 portrait; margin: 8mm; }`;
  }
  document.body.classList.add("print-execution-pdf");

  const restoreAfterExecPrint = () => {
    document.body.classList.remove("print-execution-pdf");
    container.innerHTML = "";
    if (orientStyle) {
      orientStyle.textContent = `@page { size: A4 landscape; margin: 5mm; }`;
    }
    window.removeEventListener("afterprint", restoreAfterExecPrint);
  };

  window.addEventListener("afterprint", restoreAfterExecPrint);
  window.print();
  setTimeout(restoreAfterExecPrint, 1200);
}

function buildWhatsAppExecutionSummary(emp, selectedMonth) {
  const totalHours = emp.entries.reduce((acc, e) => acc + e.godzinLiczba, 0);
  const lines = [
    `Podgląd potwierdzonych dyżurów (${selectedMonth}) — MPL Balice`,
    `Pracownik: #${emp.nr} ${emp.fullName} (${emp.funkcja})`,
    `Łączna liczba godzin: ${totalHours} godz.`
  ];
  if (emp.entries.length) {
    lines.push("Wykaz dni:");
    emp.entries.forEach(e => {
      lines.push(`• ${String(e.dzien).padStart(2, "0")}.${String(parseMonthYearStr(selectedMonth).mIdx + 1).padStart(2, "0")}.${e.rok} — ${e.godziny} (${e.stanowiskoZespol}, ${e.godzinLiczba}h)`);
    });
  } else {
    lines.push("Brak potwierdzonych dyżurów w tym miesiącu.");
  }
  return lines.join("\n");
}

function openPdfExportChoiceTile() {
  if (!isPlannerAuth) return;
  const selectedMonth = getPlannerExecutionMonth();
  const empSelect = document.getElementById("execEmployeeSelect");
  const chosenKey = (empSelect && empSelect.value) ? empSelect.value : "__ALL__";
  const validation = runAndDisplayExecutionValidation();
  if (!validation.ok) {
    const proceed = confirm("Wykryto duplikaty lub przekroczenia limitu obsady na zmianie (szczegóły w ramce ostrzegawczej). Czy mimo to przygotować eksport PDF?");
    if (!proceed) return;
  }

  const analysis = analyzeMonthExecution(selectedMonth);
  const targetEmployees = chosenKey === "__ALL__"
    ? analysis.employeesList
    : analysis.employeesList.filter(emp => emp.personKey === chosenKey);

  if (!targetEmployees.length) {
    alert("Brak pracowników do wygenerowania zestawienia.");
    return;
  }

  const pagesHtml = buildExecutionPdfHtml(targetEmployees);
  const singleEmployee = chosenKey !== "__ALL__" ? targetEmployees[0] : null;
  const rawPhone = singleEmployee
    ? (sanitizePhone(singleEmployee.phone) || sanitizePhone((usersStore[singleEmployee.personKey] || {}).phone))
    : "";
  const waDigits = formatWhatsAppNumber(rawPhone);

  pendingPdfExportContext = {
    selectedMonth,
    chosenKey,
    targetEmployees,
    pagesHtml,
    singleEmployee,
    rawPhone,
    waDigits
  };

  const tile = document.getElementById("pdfExportChoiceTile");
  const titleEl = document.getElementById("pdfChoiceTileTitle");
  const metaEl = document.getElementById("pdfChoiceTileMeta");
  const helperEl = document.getElementById("pdfWhatsappHelperStatus");
  const waBtn = document.getElementById("choiceSendPdfWhatsappBtn");

  if (helperEl) {
    helperEl.className = "status";
    helperEl.textContent = "";
  }

  if (singleEmployee) {
    if (titleEl) {
      titleEl.textContent = `Podgląd potwierdzonych dyżurów — #${singleEmployee.nr} ${singleEmployee.fullName} (${selectedMonth})`;
    }
    if (metaEl) {
      metaEl.textContent = rawPhone
        ? `Odbiorca WhatsApp: #${singleEmployee.nr} ${singleEmployee.fullName} (${rawPhone}).`
        : `Brak zapisanego numeru telefonu dla pracownika #${singleEmployee.nr} ${singleEmployee.fullName} w zakładce „9. Kontakty”.`;
    }
    if (waBtn) {
      waBtn.disabled = !waDigits;
      waBtn.style.opacity = waDigits ? "1" : "0.55";
    }
  } else {
    if (titleEl) {
      titleEl.textContent = `Podgląd potwierdzonych dyżurów — Wszyscy pracownicy (${selectedMonth})`;
    }
    if (metaEl) {
      metaEl.textContent = `Opcja „Wyślij PDF WhatsApp” jest dostępna wyłącznie po wybraniu konkretnego pracownika. Przy opcji „Wszyscy pracownicy” użyj „Zapisz do PDF”.`;
    }
    if (waBtn) {
      waBtn.disabled = true;
      waBtn.style.opacity = "0.45";
    }
  }

  if (tile) {
    tile.style.display = "block";
    tile.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function hasAnyRosterData(roster) {
  if (!roster) return false;
  return Array.isArray(roster.spRows) && roster.spRows.length > 0;
}

function normalizeRosterRecord(rawRoster, monthStr) {
  if (!rawRoster || isRosterDeleted(monthStr)) return null;
  if (Array.isArray(rawRoster.spRows)) {
    const filteredSp = rawRoster.spRows.filter(r => !String(r.team || "").toLowerCase().includes("lekarz"));
    const rec = {
      monthStr: rawRoster.monthStr || monthStr,
      spRows: filteredSp,
      legendHtml: rawRoster.legendHtml || "",
      accepted: Boolean(rawRoster.accepted),
      acceptedAt: rawRoster.acceptedAt || null
    };
    return hasAnyRosterData(rec) ? rec : null;
  }
  if (Array.isArray(rawRoster.rows) && rawRoster.rows.length > 0) {
    const spRows = [];
    rawRoster.rows.forEach(r => {
      const sec = String(r.section || "");
      if (sec.toLowerCase().includes("lekarz")) return;
      const team = sec.includes("P") ? "Zespół P" : "Zespół S";
      const position = String(r.shift || "").toLowerCase().includes("noc") ? "Kierowca" : "Ratownik";
      spRows.push({
        team,
        position,
        shift: r.shift,
        cells: r.cells || []
      });
    });
    const rec = {
      monthStr: rawRoster.monthStr || monthStr,
      spRows,
      legendHtml: rawRoster.legendHtml || "",
      accepted: Boolean(rawRoster.accepted),
      acceptedAt: rawRoster.acceptedAt || null
    };
    return hasAnyRosterData(rec) ? rec : null;
  }
  return null;
}

function initRosterSelectors(preferredMonth = "") {
  const monthSel = document.getElementById("rosterViewMonthSelect");
  const approvedSel = document.getElementById("approvedRostersDropdown");
  if (!monthSel || !approvedSel) return;

  const defaultProposalMonth = `${MONTHS[defM]} ${defY}`;
  const monthsPool = Array.from(new Set([
    defaultProposalMonth,
    ...buildMonthYearOptions(-6, 6),
    ...myDeclarations.map(d => d.miesiac).filter(Boolean),
    ...Object.keys(rostersStore).filter(m => !isRosterDeleted(m))
  ]));

  const targetMonth = preferredMonth || monthSel.value || defaultProposalMonth;
  monthSel.innerHTML = monthsPool.map(m =>
    `<option value="${escapeHtml(m)}" ${m === targetMonth ? "selected" : ""}>${escapeHtml(m)}</option>`
  ).join("");

  const approvedList = Object.entries(rostersStore)
    .map(([mKey, rec]) => normalizeRosterRecord(rec, mKey))
    .filter(r => r && r.accepted && hasAnyRosterData(r))
    .sort((a, b) => String(b.acceptedAt || "").localeCompare(String(a.acceptedAt || "")));

  const prevApproved = approvedSel.value;
  if (!approvedList.length) {
    approvedSel.innerHTML = `<option value="">— Brak zatwierdzonych grafików —</option>`;
  } else {
    approvedSel.innerHTML =
      `<option value="">— Wybierz zatwierdzony grafik —</option>` +
      approvedList.map(r => {
        const label = r.acceptedAt ? `${r.monthStr} (zatw. ${r.acceptedAt})` : r.monthStr;
        return `<option value="${escapeHtml(r.monthStr)}" ${r.monthStr === prevApproved ? "selected" : ""}>${escapeHtml(label)}</option>`;
      }).join("");
  }
}

function getActiveRosterMonthKey() {
  const approvedSel = document.getElementById("approvedRostersDropdown");
  const monthSel = document.getElementById("rosterViewMonthSelect");
  if (activeRosterSourceMode === "approved" && approvedSel && approvedSel.value) {
    return approvedSel.value;
  }
  return monthSel ? monthSel.value : `${MONTHS[defM]} ${defY}`;
}

function getRosterForContext(scope) {
  const mStr = scope === "plan"
    ? document.getElementById("planMonthSelect").value
    : getActiveRosterMonthKey();
  const roster = normalizeRosterRecord(rostersStore[mStr], mStr);
  if (!roster) return { monthStr: mStr, roster: null };

  const cloned = {
    ...roster,
    spRows: (roster.spRows || []).map(r => ({ ...r, cells: [...(r.cells || [])] }))
  };

  const spContainerSelector = scope === "plan" ? "#planRosterSpContainer" : "#publicRosterSpContainer";
  document.querySelectorAll(`${spContainerSelector} input.roster-cell-input`).forEach(inp => {
    const rIdx = parseInt(inp.dataset.r, 10);
    const cIdx = parseInt(inp.dataset.c, 10);
    if (cloned.spRows[rIdx] && cloned.spRows[rIdx].cells[cIdx] !== undefined) {
      cloned.spRows[rIdx].cells[cIdx] = String(inp.value || "").trim();
    }
  });

  return { monthStr: mStr, roster: cloned };
}

function setStatusMessage(scope, type, text) {
  const targetEl = scope === "plan"
    ? document.getElementById("unlockRequestStatus")
    : document.getElementById("rosterViewStatus");
  if (!targetEl) return;
  targetEl.className = `status ${type} no-print`;
  targetEl.textContent = text;
}

window.printSingleRosterDoc = function(scope, docType) {
  const { monthStr, roster } = getRosterForContext(scope);
  const hasRows = roster && Array.isArray(roster.spRows) && roster.spRows.length > 0;

  if (!hasRows) {
    setStatusMessage(scope, "err", `Brak danych wybranego grafiku (Zespół S / Zespół P) dla miesiąca ${monthStr}.`);
    return;
  }

  const orientStyle = document.getElementById("dynamicPrintPageOrientationStyle");
  if (orientStyle) {
    orientStyle.textContent = `@page { size: A4 landscape; margin: 5mm; }`;
  }

  const spBlockId = scope === "plan" ? "planDocSpBlock" : "pubDocSpBlock";
  const spBlock = document.getElementById(spBlockId);

  document.body.classList.add("print-single-doc");
  if (spBlock) spBlock.classList.remove("print-hidden-doc");

  const cleanupAfterPrint = () => {
    document.body.classList.remove("print-single-doc");
    if (spBlock) spBlock.classList.remove("print-hidden-doc");
    window.removeEventListener("afterprint", cleanupAfterPrint);
  };

  window.addEventListener("afterprint", cleanupAfterPrint);
  window.print();
  setTimeout(cleanupAfterPrint, 1200);
};

window.exportRosterToSheetCsv = function(scope, docType) {
  const { monthStr, roster } = getRosterForContext(scope);
  if (!roster || !Array.isArray(roster.spRows) || !roster.spRows.length) {
    setStatusMessage(scope, "err", `Brak danych grafiku Zespół S / Zespół P dla miesiąca ${monthStr}.`);
    return;
  }

  const sep = ";";
  const q = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
  let csv = "\uFEFF";

  const daysCount = (roster.spRows[0].cells || []).length;
  const header = ["Miesiąc", "Zespół", "Stanowisko", "Zmiana"];
  for (let d = 1; d <= daysCount; d++) header.push(`Dzień ${d}`);
  csv += header.map(q).join(sep) + "\n";

  roster.spRows.forEach(r => {
    const line = [monthStr, r.team, r.position, r.shift, ...(r.cells || [])];
    csv += line.map(q).join(sep) + "\n";
  });

  const safeMonth = monthStr.replace(/\s+/g, "_");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Grafik_Zespol_SP_${safeMonth}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  setStatusMessage(
    scope,
    "ok",
    `Wyeksportowano arkusz CSV (Zespół S / Zespół P, ${monthStr}) — gotowy do otwarcia w Excel, Numbers i Google Sheets.`
  );
};

function formatIcsLocalDateTime(dt, hours, minutes) {
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  const hh = String(hours).padStart(2, "0");
  const min = String(minutes).padStart(2, "0");
  return `${yyyy}${mm}${dd}T${hh}${min}00`;
}

function escapeIcsText(str) {
  return String(str ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function resolvePeopleNamesFromCell(cellStr) {
  const nums = String(cellStr || "")
    .split(/[,;\s]+/)
    .map(s => parseInt(s.trim(), 10))
    .filter(n => Number.isInteger(n) && n >= 1);

  if (!nums.length) return String(cellStr || "").trim();
  const allPeople = Object.values(usersStore);
  return nums.map(n => {
    const person = allPeople.find(u => Number(u.nr) === n);
    return person ? `#${n} ${person.imie} ${person.nazwisko}` : `#${n}`;
  }).join(", ");
}

window.exportRosterToCalendarIcs = function(scope, docType) {
  const { monthStr, roster } = getRosterForContext(scope);
  if (!roster || !Array.isArray(roster.spRows) || !roster.spRows.length) {
    setStatusMessage(scope, "err", `Brak danych grafiku Zespół S / Zespół P dla miesiąca ${monthStr}.`);
    return;
  }

  const { mIdx, yVal } = parseMonthYearStr(monthStr);
  const events = [];

  roster.spRows.forEach((rowObj, rIdx) => {
    const isNight = String(rowObj.shift || "").toLowerCase().includes("noc");
    (rowObj.cells || []).forEach((cellVal, cIdx) => {
      const cleanVal = String(cellVal || "").trim();
      if (!cleanVal) return;
      const dayNum = cIdx + 1;
      const startDt = new Date(yVal, mIdx, dayNum);
      const endDt = isNight ? new Date(yVal, mIdx, dayNum + 1) : new Date(yVal, mIdx, dayNum);
      const dtStart = formatIcsLocalDateTime(startDt, isNight ? 19 : 7, 0);
      const dtEnd = formatIcsLocalDateTime(endDt, isNight ? 7 : 19, 0);
      const peopleDesc = resolvePeopleNamesFromCell(cleanVal);
      const summary = `Dyżur ${rowObj.team} (${rowObj.position}) — ${isNight ? "Noc" : "Dzień"} [${cleanVal}]`;
      const description = `Grafik: ${monthStr}\\nDokument: Zespół S / Zespół P\\nZespół: ${rowObj.team}\\nStanowisko: ${rowObj.position}\\nZmiana: ${rowObj.shift}\\nObsada: ${peopleDesc}`;
      events.push({
        uid: `balice-sp-${yVal}${String(mIdx + 1).padStart(2, "0")}${String(dayNum).padStart(2, "0")}-${rIdx}-${cIdx}@mplbalice.local`,
        dtStart,
        dtEnd,
        summary,
        description
      });
    });
  });

  if (!events.length) {
    setStatusMessage(scope, "warn", `Brak wypełnionych dyżurów do wyeksportowania do kalendarza dla miesiąca ${monthStr}.`);
    return;
  }

  const dtStamp = formatIcsLocalDateTime(new Date(), new Date().getHours(), new Date().getMinutes());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MPL Balice//Grafik Dyzurowy//PL",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH"
  ];

  events.forEach(ev => {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${ev.uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${ev.dtStart}`);
    lines.push(`DTEND:${ev.dtEnd}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    lines.push("END:VEVENT");
  });

  lines.push("END:VCALENDAR");

  const safeMonth = monthStr.replace(/\s+/g, "_");
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Kalendarz_Zespol_SP_${safeMonth}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  setStatusMessage(
    scope,
    "ok",
    `Wyeksportowano plik kalendarza (.ics) z ${events.length} dyżurami — obsługiwany przez iOS (Apple), Android (Google) oraz Microsoft Outlook.`
  );
};

function renderSingleTeamNumbersTable(teamTitle, teamRows, monthStr, canEditCells) {
  const { mIdx, yVal } = parseMonthYearStr(monthStr);
  const daysCount = (teamRows[0] && Array.isArray(teamRows[0].cells))
    ? teamRows[0].cells.length
    : new Date(yVal, mIdx + 1, 0).getDate();

  const dayMeta = [];
  for (let d = 1; d <= daysCount; d++) {
    const dow = new Date(yVal, mIdx, d).getDay();
    const hol = Boolean(getHolidayName(yVal, mIdx, d));
    const isWkOrHol = dow === 0 || dow === 6 || hol;
    dayMeta.push({
      day: d,
      wdShort: WEEKDAY_SHORT_PL[dow],
      isWkOrHol
    });
  }

  let html = `<div class="numbers-team-card"><div class="table-wrap" style="margin-top:0; border:none; border-radius:0;"><table class="roster-numbers"><tbody>`;
  html += `<tr class="team-title-row"><td colspan="${daysCount + 2}">${escapeHtml(teamTitle)}</td></tr>`;

  html += `<tr><td class="meta-label-cell" colspan="2">Dni miesiąca</td>`;
  dayMeta.forEach(dm => {
    html += `<td class="center ${dm.isWkOrHol ? "wk-col" : ""}"><strong>${dm.day}</strong></td>`;
  });
  html += `</tr>`;

  html += `<tr><td class="meta-label-cell" colspan="2">Dzień tygodnia</td>`;
  dayMeta.forEach(dm => {
    html += `<td class="center ${dm.isWkOrHol ? "wk-col" : ""}">${dm.wdShort}</td>`;
  });
  html += `</tr>`;

  const roleOrder = ["Ratownik", "Kierowca"];
  roleOrder.forEach(roleLabel => {
    const matchingRows = teamRows.filter(r => r.position === roleLabel);
    ["Dzień", "Noc"].forEach((shiftShort, sIdx) => {
      const rowObj = matchingRows.find(r =>
        shiftShort === "Noc"
          ? String(r.shift || "").toLowerCase().includes("noc")
          : String(r.shift || "").toLowerCase().includes("dzień")
      );
      const globalRowIdx = rowObj ? teamRows.indexOf(rowObj) : -1;
      const cells = rowObj ? (rowObj.cells || []) : Array(daysCount).fill("");

      html += `<tr>`;
      if (sIdx === 0) {
        html += `<td class="role-group-cell" rowspan="2">${escapeHtml(roleLabel.toUpperCase())}</td>`;
      }
      html += `<td class="shift-name-cell">${escapeHtml(shiftShort)}</td>`;

      for (let c = 0; c < daysCount; c++) {
        const dm = dayMeta[c];
        const val = String(cells[c] ?? "").trim();
        if (canEditCells && globalRowIdx >= 0) {
          html += `<td class="center ${dm.isWkOrHol ? "wk-col" : ""}"><input type="text" class="roster-cell-input" data-doc="sp" data-r="${globalRowIdx}" data-c="${c}" value="${escapeHtml(val)}" onchange="onRosterCellChange('${escapeHtml(monthStr)}', 'sp', ${globalRowIdx}, ${c}, this.value)" /></td>`;
        } else {
          html += `<td class="center ${dm.isWkOrHol ? "wk-col" : ""}">${escapeHtml(val)}</td>`;
        }
      }
      html += `</tr>`;
    });
  });

  html += `</tbody></table></div></div>`;
  return html;
}

function renderSpTablesHtml(roster, monthStr, canEditCells) {
  if (!roster || !Array.isArray(roster.spRows) || roster.spRows.length === 0) {
    return `<div class="table-wrap"><table class="roster-numbers"><tbody><tr><td>Brak wygenerowanego lub zatwierdzonego grafiku Zespół S / Zespół P dla wybranego miesiąca (${escapeHtml(monthStr)}).</td></tr></tbody></table></div>`;
  }
  const teamSRows = roster.spRows.filter(r => String(r.team || "").includes("S"));
  const teamPRows = roster.spRows.filter(r => String(r.team || "").includes("P"));

  let html = `<div class="numbers-team-stack">`;
  if (teamSRows.length) html += renderSingleTeamNumbersTable("Zespół S", teamSRows, monthStr, canEditCells);
  if (teamPRows.length) html += renderSingleTeamNumbersTable("Zespół P", teamPRows, monthStr, canEditCells);
  html += `</div>`;
  return html;
}

function renderPublicRosterTab() {
  initRosterSelectors();
  const mStr = getActiveRosterMonthKey();
  const roster = normalizeRosterRecord(rostersStore[mStr], mStr);
  const spContainerEl = document.getElementById("publicRosterSpContainer");
  const legendEl = document.getElementById("publicRosterLegendBox");
  const modeBadge = document.getElementById("rosterViewModeBadge");
  const lockInfo = document.getElementById("rosterLockInfoText");
  const acceptBtn = document.getElementById("acceptRosterBtn");
  const unlockPassInput = document.getElementById("unlockRosterPassInput");
  const unlockBtn = document.getElementById("unlockRosterBtn");
  const delRosterPubBtn = document.getElementById("openDeleteRosterPubBtn");

  if (!roster) {
    modeBadge.textContent = `Miesiąc: ${mStr} • Brak grafiku`;
    modeBadge.className = "month-pill";
    lockInfo.textContent = `Dla miesiąca ${mStr} nie wygenerowano jeszcze grafików.`;
    acceptBtn.style.display = "none";
    unlockPassInput.style.display = "none";
    unlockBtn.style.display = "none";
    delRosterPubBtn.style.display = "none";
    document.getElementById("deleteRosterConfirmBox").style.display = "none";
    spContainerEl.innerHTML = `<div class="table-wrap"><table class="roster-numbers"><tbody><tr><td>Brak wygenerowanego lub zatwierdzonego grafiku Zespół S / Zespół P dla wybranego miesiąca (${escapeHtml(mStr)}).</td></tr></tbody></table></div>`;
    legendEl.innerHTML = "";
    return;
  }

  const isAccepted = Boolean(roster.accepted);
  const canEditCells = Boolean(isPlannerAuth && !isAccepted);

  modeBadge.textContent = isAccepted
    ? `${roster.monthStr} • ZATWIERDZONE (pola zablokowane)`
    : `${roster.monthStr} • ROBOCZE / DO KOREKTY`;
  modeBadge.className = isAccepted ? "badge badge-k" : "badge badge-req";

  delRosterPubBtn.style.display = isPlannerAuth ? "inline-flex" : "none";

  if (isAccepted) {
    lockInfo.innerHTML = `🔒 Grafiki na <strong>${escapeHtml(roster.monthStr)}</strong> zostały zaakceptowane (${escapeHtml(roster.acceptedAt || "")}). Pola są nieaktywne.`;
    acceptBtn.style.display = "none";
    if (isPlannerAuth) {
      unlockPassInput.style.display = "inline-block";
      unlockBtn.style.display = "inline-flex";
    } else {
      unlockPassInput.style.display = "none";
      unlockBtn.style.display = "none";
    }
  } else {
    lockInfo.innerHTML = isPlannerAuth
      ? `✏️ Grafiki na <strong>${escapeHtml(roster.monthStr)}</strong> są aktywne do korekty. Po wprowadzeniu zmian kliknij <strong>„Zaakceptuj grafik”</strong>.`
      : `⏳ Grafiki na <strong>${escapeHtml(roster.monthStr)}</strong> są w trakcie przygotowania / korekty przez Planistę.`;
    acceptBtn.style.display = isPlannerAuth ? "inline-flex" : "none";
    unlockPassInput.style.display = "none";
    unlockBtn.style.display = "none";
  }

  spContainerEl.innerHTML = renderSpTablesHtml(roster, roster.monthStr, canEditCells);
  legendEl.innerHTML = roster.legendHtml || "";
}

window.onRosterCellChange = async function(monthStr, docType, rIdx, cIdx, newVal) {
  if (!isPlannerAuth) return;
  const roster = normalizeRosterRecord(rostersStore[monthStr], monthStr);
  if (!roster || roster.accepted) return;
  if (!roster.spRows || !roster.spRows[rIdx]) return;
  roster.spRows[rIdx].cells[cIdx] = String(newVal || "").trim();
  rostersStore[monthStr] = roster;
  persistAllStores();
  renderAssignedCountsSummaryBox(monthStr, roster);
  await postApi({ type: "roster_save", pin: PLANNER_PIN, monthStr, roster });
};

function buildLegendHtml(people) {
  if (!people.length) return "";
  return (
    "<strong>Legenda numerów porządkowych:</strong> " +
    people.map(p => `<strong>#${escapeHtml(p.nr)}</strong> ${escapeHtml(p.imie)} ${escapeHtml(p.nazwisko)} (${escapeHtml(sanitizeFunction(p.funkcja))})`).join(" • ") +
    "<br><span style='font-size:0.78rem;color:var(--muted);'>Każde stanowisko (Ratownik S, Kierowca S, Ratownik P, Kierowca P) ma przypisaną 1 osobę na zmianę. Kierowcami mogą być wyłącznie pracownicy rat/piel/kier. Rozdział między Zespołem P i Zespołem S realizuje priorytet preferowanego zespołu (Zespół P dla opcji „Preferuję Zespół P” oraz „Oba zespoły”, Zespół S dla opcji „Preferuję Zespół S”), a wolne funkcje na Zespole S są uzupełniane z niewykorzystanych dyspozycji osób z opcją P / Oba zespoły.</span>"
  );
}

function renderAssignedCountsSummaryBox(mStr, roster) {
  const countsEl = document.getElementById("assignedCountsBox");
  if (!countsEl) return;

  if (!roster) {
    countsEl.innerHTML = "";
    return;
  }

  ensureUniqueNumbersAndSync();
  const people = Object.values(usersStore).sort((a, b) => a.nr - b.nr);
  const monthDecls = myDeclarations.filter(d => d.miesiac === mStr);

  const assignedByNr = new Map();
  if (Array.isArray(roster.spRows)) {
    roster.spRows.forEach(rowObj => {
      (rowObj.cells || []).forEach(cellVal => {
        const nums = String(cellVal || "")
          .split(/[,;\s]+/)
          .map(s => parseInt(s.trim(), 10))
          .filter(n => Number.isInteger(n) && n >= 1);
        nums.forEach(n => {
          assignedByNr.set(n, (assignedByNr.get(n) || 0) + 1);
        });
      });
    });
  }

  const rowsData = people.map(p => {
    const decl = monthDecls.find(x =>
      (x.email && p.email && x.email.toLowerCase() === p.email.toLowerCase()) ||
      (String(x.imie).trim().toLowerCase() === String(p.imie).trim().toLowerCase() &&
       String(x.nazwisko).trim().toLowerCase() === String(p.nazwisko).trim().toLowerCase())
    );

    let canSecureCount = 0;
    if (decl && decl.liczbaDyzurow !== undefined && decl.liczbaDyzurow !== "" && decl.liczbaDyzurow !== null) {
      const parsedLimit = parseInt(decl.liczbaDyzurow, 10);
      if (Number.isFinite(parsedLimit) && parsedLimit >= 0) {
        canSecureCount = parsedLimit;
      }
    }

    const assignedCount = assignedByNr.get(Number(p.nr)) || 0;

    return {
      nr: Number(p.nr),
      fullName: `${p.imie} ${p.nazwisko}`,
      funkcja: sanitizeFunction(p.funkcja),
      assignedCount,
      canSecureCount
    };
  });

  const totalAssigned = rowsData.reduce((acc, r) => acc + r.assignedCount, 0);
  const totalCanSecure = rowsData.reduce((acc, r) => acc + r.canSecureCount, 0);

  const tableRowsHtml = rowsData.length
    ? rowsData.map(r => `
        <tr>
          <td><strong>#${escapeHtml(r.nr)} ${escapeHtml(r.fullName)}</strong> <span style="color:var(--muted);font-size:0.76rem;">(${escapeHtml(r.funkcja)})</span></td>
          <td class="center"><strong>${r.assignedCount}</strong></td>
          <td class="center"><strong>${r.canSecureCount}</strong></td>
        </tr>
      `).join("")
    : `<tr><td colspan="3" class="center">Brak pracowników w systemie.</td></tr>`;

  const legendBlock = roster.legendHtml ? `<div style="margin-top:12px;">${roster.legendHtml}</div>` : "";

  countsEl.innerHTML = `
    <h4 style="margin:0 0 8px;">Zestawienie przydzielonych dyżurów w draftcie — ${escapeHtml(mStr)}</h4>
    <div class="table-wrap" style="margin-top:4px;">
      <table>
        <thead>
          <tr>
            <th>Lista pracowników</th>
            <th class="center">Liczba przydzielonych dyżurów w grafiku</th>
            <th class="center">Liczba dyżurów w miesiącu które mogę zabezpieczyć</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
          <tr class="team-banner">
            <td class="right"><strong>Razem:</strong></td>
            <td class="center"><strong>${totalAssigned}</strong></td>
            <td class="center"><strong>${totalCanSecure}</strong></td>
          </tr>
        </tbody>
      </table>
    </div>
    ${legendBlock}
  `;
}

function buildShiftAssignmentForMonth(mStr, targetMode) {
  ensureUniqueNumbersAndSync();
  const { mIdx, yVal } = parseMonthYearStr(mStr);
  const days = new Date(yVal, mIdx + 1, 0).getDate();
  const people = Object.values(usersStore).sort((a, b) => a.nr - b.nr);

  if (!people.length) {
    return { spRows: [], legendHtml: "" };
  }

  const monthDecls = myDeclarations.filter(d => d.miesiac === mStr);
  const totalSlots = days * 2;

  const personStateMap = new Map();
  people.forEach(p => {
    const pKey = getUserIdentityKey(p);
    const decl = monthDecls.find(x =>
      (x.email && p.email && x.email.toLowerCase() === p.email.toLowerCase()) ||
      (String(x.imie).trim().toLowerCase() === String(p.imie).trim().toLowerCase() &&
       String(x.nazwisko).trim().toLowerCase() === String(p.nazwisko).trim().toLowerCase())
    );

    let maxAllowed = 0;
    if (decl && decl.liczbaDyzurow !== undefined && decl.liczbaDyzurow !== "" && decl.liczbaDyzurow !== null) {
      const parsedLimit = parseInt(decl.liczbaDyzurow, 10);
      if (Number.isFinite(parsedLimit) && parsedLimit >= 0) {
        maxAllowed = parsedLimit;
      }
    }

    const func = sanitizeFunction(p.funkcja);
    const canDrive = func === "rat/piel/kier";
    const canRescue = func === "rat/piel" || func === "rat/piel/kier";
    const teamPref = decl ? normalizeTeamPreference(decl.preferencjaZespolu) : "BOTH";

    const assignedSlots = new Map();

    personStateMap.set(pKey, {
      person: p,
      decl: decl || null,
      func,
      canDrive,
      canRescue,
      maxAllowed,
      teamPref,
      assignedSlots,
      assignedTeamCounts: { S: 0, P: 0 },
      assignedPositionCounts: { Ratownik: 0, Kierowca: 0 },
      assignedTeamPositionCounts: {
        S: { Ratownik: 0, Kierowca: 0 },
        P: { Ratownik: 0, Kierowca: 0 }
      }
    });
  });

  const getConsecutiveStreakIfAssigned = (state, slotIdx) => {
    let left = 0;
    for (let s = slotIdx - 1; s >= 0; s--) {
      if (state.assignedSlots.has(s)) left++;
      else break;
    }
    let right = 0;
    for (let s = slotIdx + 1; s < totalSlots; s++) {
      if (state.assignedSlots.has(s)) right++;
      else break;
    }
    return left + 1 + right;
  };

  const isPersonEligibleForSlot = (state, dayNum, shiftCode, slotIdx, teamCode, position, passStage) => {
    if (!state || !state.decl || !state.decl.dniSzczegoly) return false;
    if (position === "Kierowca" && !state.canDrive) return false;
    if (position === "Ratownik" && !state.canRescue) return false;

    const dayShifts = state.decl.dniSzczegoly[String(dayNum)] || [];
    if (!Array.isArray(dayShifts) || !dayShifts.includes(shiftCode)) return false;

    if (state.assignedSlots.size >= state.maxAllowed) return false;
    if (state.assignedSlots.has(slotIdx)) return false;

    if (getConsecutiveStreakIfAssigned(state, slotIdx) > 4) return false;

    if (passStage === "PRIMARY") {
      if (teamCode === "P") {
        if (state.teamPref !== "P" && state.teamPref !== "BOTH") return false;
      } else if (teamCode === "S") {
        if (state.teamPref !== "S") return false;
      }
    } else if (passStage === "FILL_S_FROM_P_BOTH") {
      if (teamCode !== "S") return false;
      if (state.teamPref !== "P" && state.teamPref !== "BOTH") return false;
    }

    return true;
  };

  const scoreCandidate = (state, slotIdx, teamCode, position) => {
    let score = 0;

    if (teamCode === "P") {
      if (state.teamPref === "P") score -= 65;
      else if (state.teamPref === "BOTH") score -= 35;
      else score += 90;
    } else if (teamCode === "S") {
      if (state.teamPref === "S") score -= 65;
      else if (state.teamPref === "BOTH") score -= 25;
      else if (state.teamPref === "P") score += 20;
    }

    if ((state.teamPref === "P" || state.teamPref === "BOTH") && teamCode === "S") {
      if (state.assignedTeamCounts.S >= state.assignedTeamCounts.P) {
        score += state.teamPref === "P" ? 95 : 55;
      }
    }
    if (state.teamPref === "S" && teamCode === "P") {
      if (state.assignedTeamCounts.P >= state.assignedTeamCounts.S) score += 95;
    }

    const prevAssignment = state.assignedSlots.get(slotIdx - 1);
    const nextAssignment = state.assignedSlots.get(slotIdx + 1);

    const adjSameTeam = [];
    if (prevAssignment && prevAssignment.team === teamCode) adjSameTeam.push(prevAssignment);
    if (nextAssignment && nextAssignment.team === teamCode) adjSameTeam.push(nextAssignment);

    const adjacentOtherTeam =
      (prevAssignment && prevAssignment.team !== teamCode) ||
      (nextAssignment && nextAssignment.team !== teamCode);

    if (adjSameTeam.length > 0) {
      score -= 34;

      if (state.canDrive) {
        const hasSwappedRole = adjSameTeam.some(adj => adj.position !== position);
        const hasSameRole = adjSameTeam.some(adj => adj.position === position);
        if (hasSwappedRole) {
          score -= 22;
        } else if (hasSameRole) {
          score += 14;
        }
      }
    }

    if (adjacentOtherTeam) {
      score += 50;
    }

    const fillRatio = state.assignedSlots.size / Math.max(1, state.maxAllowed);
    score += fillRatio * 34;
    score += state.assignedSlots.size * 1.4;

    if (state.canDrive) {
      const otherPos = position === "Kierowca" ? "Ratownik" : "Kierowca";
      const posDiff = (state.assignedPositionCounts[position] || 0) - (state.assignedPositionCounts[otherPos] || 0);
      const teamPosDiff =
        (state.assignedTeamPositionCounts[teamCode][position] || 0) -
        (state.assignedTeamPositionCounts[teamCode][otherPos] || 0);

      score += posDiff * 11;
      score += teamPosDiff * 5;
      score += (state.assignedPositionCounts[position] || 0) * 3;
    }

    return score;
  };

  const allStates = people.map(p => personStateMap.get(getUserIdentityKey(p)));

  const scheduleMatrix = {
    S: {
      Ratownik: { D: Array(days).fill(null), N: Array(days).fill(null) },
      Kierowca: { D: Array(days).fill(null), N: Array(days).fill(null) }
    },
    P: {
      Ratownik: { D: Array(days).fill(null), N: Array(days).fill(null) },
      Kierowca: { D: Array(days).fill(null), N: Array(days).fill(null) }
    }
  };

  const assignPersonToCell = (state, dayIdx, shiftCode, slotIdx, teamCode, position) => {
    scheduleMatrix[teamCode][position][shiftCode][dayIdx] = state.person;
    state.assignedSlots.set(slotIdx, { team: teamCode, position });
    state.assignedTeamCounts[teamCode] += 1;
    state.assignedPositionCounts[position] += 1;
    state.assignedTeamPositionCounts[teamCode][position] += 1;
  };

  const pickAndAssign = (dayNum, shiftCode, slotIdx, teamCode, position, passStage) => {
    const dayIdx = dayNum - 1;
    if (scheduleMatrix[teamCode][position][shiftCode][dayIdx] !== null) return;

    const eligible = allStates.filter(st =>
      isPersonEligibleForSlot(st, dayNum, shiftCode, slotIdx, teamCode, position, passStage)
    );
    if (!eligible.length) return;

    eligible.sort((a, b) => {
      const diff = scoreCandidate(a, slotIdx, teamCode, position) - scoreCandidate(b, slotIdx, teamCode, position);
      if (Math.abs(diff) > 0.0001) return diff;
      return Number(a.person.nr) - Number(b.person.nr);
    });

    assignPersonToCell(eligible[0], dayIdx, shiftCode, slotIdx, teamCode, position);
  };

  const assignTeamShiftPair = (dayNum, shiftCode, slotIdx, teamCode, passStage) => {
    const dayIdx = dayNum - 1;
    const driverTaken = scheduleMatrix[teamCode].Kierowca[shiftCode][dayIdx] !== null;
    const rescuerTaken = scheduleMatrix[teamCode].Ratownik[shiftCode][dayIdx] !== null;

    if (driverTaken && rescuerTaken) return;
    if (driverTaken) {
      pickAndAssign(dayNum, shiftCode, slotIdx, teamCode, "Ratownik", passStage);
      return;
    }
    if (rescuerTaken) {
      pickAndAssign(dayNum, shiftCode, slotIdx, teamCode, "Kierowca", passStage);
      return;
    }

    const eligibleDrivers = allStates.filter(st =>
      isPersonEligibleForSlot(st, dayNum, shiftCode, slotIdx, teamCode, "Kierowca", passStage)
    );
    const eligibleRescuers = allStates.filter(st =>
      isPersonEligibleForSlot(st, dayNum, shiftCode, slotIdx, teamCode, "Ratownik", passStage)
    );

    if (!eligibleDrivers.length && !eligibleRescuers.length) return;
    if (!eligibleDrivers.length) {
      pickAndAssign(dayNum, shiftCode, slotIdx, teamCode, "Ratownik", passStage);
      return;
    }
    if (!eligibleRescuers.length) {
      pickAndAssign(dayNum, shiftCode, slotIdx, teamCode, "Kierowca", passStage);
      return;
    }

    let bestPair = null;
    let bestCombinedScore = Infinity;

    for (const drv of eligibleDrivers) {
      const drvScore = scoreCandidate(drv, slotIdx, teamCode, "Kierowca");
      for (const rsc of eligibleRescuers) {
        if (drv === rsc) continue;
        const rscScore = scoreCandidate(rsc, slotIdx, teamCode, "Ratownik");
        const combined = drvScore + rscScore;
        if (
          combined < bestCombinedScore - 0.0001 ||
          (Math.abs(combined - bestCombinedScore) <= 0.0001 &&
            bestPair &&
            (Number(drv.person.nr) + Number(rsc.person.nr)) < (Number(bestPair.drv.person.nr) + Number(bestPair.rsc.person.nr)))
        ) {
          bestCombinedScore = combined;
          bestPair = { drv, rsc };
        }
      }
    }

    if (bestPair) {
      assignPersonToCell(bestPair.drv, dayIdx, shiftCode, slotIdx, teamCode, "Kierowca");
      assignPersonToCell(bestPair.rsc, dayIdx, shiftCode, slotIdx, teamCode, "Ratownik");
    } else {
      pickAndAssign(dayNum, shiftCode, slotIdx, teamCode, "Kierowca", passStage);
    }
  };

  const shiftsOrder = [
    { label: "Dzień (7:00–19:00)", code: "D", offset: 0 },
    { label: "Noc (19:00–7:00)", code: "N", offset: 1 }
  ];

  for (let d = 1; d <= days; d++) {
    shiftsOrder.forEach(sh => {
      const slotIdx = (d - 1) * 2 + sh.offset;
      assignTeamShiftPair(d, sh.code, slotIdx, "P", "PRIMARY");
      assignTeamShiftPair(d, sh.code, slotIdx, "S", "PRIMARY");
    });
  }

  for (let d = 1; d <= days; d++) {
    shiftsOrder.forEach(sh => {
      const slotIdx = (d - 1) * 2 + sh.offset;
      assignTeamShiftPair(d, sh.code, slotIdx, "S", "FILL_S_FROM_P_BOTH");
    });
  }

  for (let d = 1; d <= days; d++) {
    shiftsOrder.forEach(sh => {
      const slotIdx = (d - 1) * 2 + sh.offset;
      assignTeamShiftPair(d, sh.code, slotIdx, "P", "EMERGENCY_FALLBACK");
      assignTeamShiftPair(d, sh.code, slotIdx, "S", "EMERGENCY_FALLBACK");
    });
  }

  const teamsMeta = [
    { label: "Zespół S", code: "S" },
    { label: "Zespół P", code: "P" }
  ];
  const positionsOrder = ["Ratownik", "Kierowca"];

  const spRows = [];
  teamsMeta.forEach(tm => {
    positionsOrder.forEach(position => {
      shiftsOrder.forEach(sh => {
        const cells = scheduleMatrix[tm.code][position][sh.code].map(personObj =>
          personObj ? String(personObj.nr) : ""
        );
        spRows.push({
          team: tm.label,
          position,
          shift: sh.label,
          cells
        });
      });
    });
  });

  return {
    spRows,
    legendHtml: buildLegendHtml(people)
  };
}

function verifyPlannerPassword(enteredPass) {
  const clean = String(enteredPass || "").trim();
  if (!clean) return false;
  const adminAccount = usersStore[ADMIN_EMAIL];
  return clean === PLANNER_PIN || (adminAccount && adminAccount.pass === clean);
}

function openDeleteRosterConfirm(monthStr, scope) {
  if (!isPlannerAuth) return;
  document.getElementById("deleteRosterMonthLabel").textContent = monthStr;
  document.getElementById("deleteRosterPassInput").value = "";
  document.getElementById("deleteRosterConfirmBox").style.display = "block";
  document.getElementById("deleteRosterPassInput").dataset.targetMonth = monthStr;
  document.getElementById("deleteRosterPassInput").dataset.targetScope = scope;
  document.getElementById("deleteRosterPassInput").focus();
}

/* ============================================================================
   COFNIJ DRAFT — TRWAŁE USUNIĘCIE Z PAMIĘCI ORAZ Z GOOGLE SHEETS
   ============================================================================ */
window.revertDraftDoc = async function(docType) {
  if (!isPlannerAuth) return;
  const mStr = document.getElementById("planMonthSelect").value;
  const existing = normalizeRosterRecord(rostersStore[mStr], mStr);
  if (!existing) {
    renderAssignedCountsSummaryBox(mStr, null);
    setStatusMessage("plan", "warn", `Brak wygenerowanego draftu dla miesiąca ${mStr}.`);
    return;
  }

  markRosterDeleted(mStr);
  delete rostersStore[mStr];
  persistAllStores();
  renderPlannerDrafts();
  initRosterSelectors(mStr);
  renderPublicRosterTab();

  await postApi({
    type: "roster_delete",
    pin: PLANNER_PIN,
    monthStr: mStr,
    docType: docType || "sp"
  });

  setStatusMessage(
    "plan",
    "warn",
    `Trwale cofnięto draft (Zespół S / Zespół P) oraz usunięto jego wpisy z arkusza Google Sheets dla miesiąca ${mStr}.`
  );
};

function refreshNextRegNr() {
  ensureUniqueNumbersAndSync();
  const draftEmail = String(document.getElementById("regEmail").value || "").trim().toLowerCase();
  document.getElementById("regNr").value = getFirstFreeNumber(draftEmail);
}

function updateRegisterDriverPermVisibility() {
  const funcVal = sanitizeFunction(document.getElementById("regFunction").value);
  const box = document.getElementById("regDriverPermBox");
  const chk = document.getElementById("regDriverPermCheck");
  const isDriverRole = funcVal === "rat/piel/kier";
  if (box) box.style.display = isDriverRole ? "block" : "none";
  if (!isDriverRole && chk) chk.checked = false;
}

async function postApi(payload) {
  if (!API_URL || API_URL.startsWith("WKLEJ_")) return;
  activeSyncOperations++;
  try {
    await fetch(API_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  } catch (_) {
  } finally {
    setTimeout(() => {
      activeSyncOperations = Math.max(0, activeSyncOperations - 1);
    }, 350);
  }
}

async function fetchRemoteUsers() {
  if (!API_URL || API_URL.startsWith("WKLEJ_")) return false;
  try {
    const cacheBustUrl = `${API_URL}${API_URL.includes("?") ? "&" : "?"}t=${Date.now()}`;
    const resp = await fetch(cacheBustUrl, { method: "GET" });
    if (!resp.ok) return false;
    const data = await resp.json();
    if (!data || !data.ok) return false;

    if (Array.isArray(data.users)) {
      data.users.forEach((u) => {
        if (isPermanentlyDeleted(u)) return;
        const email = String(u.email || "").trim().toLowerCase();
        const imie = String(u.imie || "").trim();
        const nazwisko = String(u.nazwisko || "").trim();
        if (!email && !imie && !nazwisko) return;
        const key = email || `${imie}_${nazwisko}`.toLowerCase();
        const existing = usersStore[key];
        const remoteNr = Number(u.nr);
        usersStore[key] = {
          nr: Number.isInteger(remoteNr) && remoteNr >= 1 ? remoteNr : (existing ? existing.nr : getFirstFreeNumber(key)),
          imie: imie || (existing ? existing.imie : ""),
          nazwisko: nazwisko || (existing ? existing.nazwisko : ""),
          email: email || (existing ? existing.email : ""),
          pass: String(u.pass ?? u.haslo ?? (existing ? existing.pass : "")).trim(),
          funkcja: sanitizeFunction(u.funkcja || (existing && existing.funkcja)),
          phone: sanitizePhone(u.phone || (existing && existing.phone)),
          mustChangePass: existing ? Boolean(existing.mustChangePass) : Boolean(u.mustChangePass)
        };
      });
      ensureUniqueNumbersAndSync();
    }

    if (data.unlockedGrants && typeof data.unlockedGrants === "object") {
      Object.entries(data.unlockedGrants).forEach(([gKey, gVal]) => {
        if (gVal && gVal.unlocked) {
          setUnlockGrantForPerson(gKey, gVal);
        }
      });
    }

    if (Array.isArray(data.declarations)) {
      const mergedMap = new Map();
      myDeclarations.forEach(d => {
        if (isPermanentlyDeleted(d) || isDeclarationDeleted(d.miesiac, d.email, d.imie, d.nazwisko)) return;
        const m = String(d.miesiac || "").trim();
        const ident = String(d.email || `${d.imie || ""}_${d.nazwisko || ""}`).trim().toLowerCase();
        if (m && ident) mergedMap.set(`${m}__${ident}`, d);
      });

      data.declarations.forEach(d => {
        if (isPermanentlyDeleted(d)) return;
        const m = String(d.miesiac || "").trim();
        const email = String(d.email || "").trim().toLowerCase();
        const imie = String(d.imie || "").trim();
        const nazwisko = String(d.nazwisko || "").trim();
        if (!m || (!email && !imie && !nazwisko)) return;

        // Jeśli deklaracja została trwale usunięta przyciskiem "Cofnij", nie przywracamy jej
        if (isDeclarationDeleted(m, email, imie, nazwisko)) return;

        const matchedUser = findMatchedUser({ email, imie, nazwisko });
        const resolvedEmail = email || (matchedUser ? matchedUser.email : "");
        const ident = (resolvedEmail || `${imie}_${nazwisko}`).toLowerCase();
        const mapKey = `${m}__${ident}`;
        const prevLocal = mergedMap.get(mapKey);

        let parsedDetails = d.dniSzczegoly;
        if (typeof parsedDetails === "string") {
          try { parsedDetails = JSON.parse(parsedDetails); } catch (_) { parsedDetails = {}; }
        }
        if (!parsedDetails || typeof parsedDetails !== "object") parsedDetails = {};

        const rawPref = d.preferencjaZespolu || d.teamPreference || (prevLocal && prevLocal.preferencjaZespolu) || "BOTH";
        const prefCode = normalizeTeamPreference(rawPref);

        const normalizedDecl = {
          dataWyslania: String(d.dataWyslania || ""),
          miesiac: m,
          nr: Number(d.nr) || (matchedUser ? matchedUser.nr : ""),
          imie: imie || (matchedUser ? matchedUser.imie : ""),
          nazwisko: nazwisko || (matchedUser ? matchedUser.nazwisko : ""),
          funkcja: sanitizeFunction(d.funkcja || (matchedUser ? matchedUser.funkcja : "rat/piel")),
          email: resolvedEmail,
          liczbaDyzurow: Number(d.liczbaDyzurow) || 0,
          preferencjaZespolu: prefCode,
          preferencjaZespoluOpis: getTeamPreferenceLabel(prefCode),
          wybraneZmiany: String(d.wybraneZmiany || ""),
          dniSzczegoly: parsedDetails
        };

        mergedMap.set(mapKey, normalizedDecl);

        const personRef = matchedUser || { email: resolvedEmail, imie: normalizedDecl.imie, nazwisko: normalizedDecl.nazwisko };
        const candidateKeys = getAllMonthPersonKeys(m, personRef);
        const hasOpenGrant = candidateKeys.some(k => Boolean(unlockedGrants[k] && unlockedGrants[k].unlocked));
        const hasExistingLock = candidateKeys.some(k => Boolean(submittedLocks[k]));
        const hasPending = candidateKeys.some(k => Boolean(unlockRequests[k] && unlockRequests[k].status === "pending"));
        const hasRejected = candidateKeys.some(k => Boolean(unlockRequests[k] && unlockRequests[k].status === "rejected"));

        if (hasOpenGrant) {
          candidateKeys.forEach(k => {
            if (submittedLocks[k]) delete submittedLocks[k];
          });
        } else if (hasRejected || (!hasExistingLock && !hasPending)) {
          submittedLocks[mapKey] = {
            submittedAt: 0,
            payload: normalizedDecl
          };
        }
      });

      myDeclarations = Array.from(mergedMap.values());
    }

    if (Array.isArray(data.confirmations)) {
      const confMap = new Map();
      confirmations.forEach(c => {
        if (c && c.id && !isConfirmationDeleted(c.id)) confMap.set(c.id, c);
      });
      data.confirmations.forEach(c => {
        if (c && c.id && !isConfirmationDeleted(c.id) && !isPermanentlyDeleted(c)) {
          confMap.set(c.id, {
            ...confMap.get(c.id),
            ...c,
            dzien: Number(c.dzien) || 1,
            godzinLiczba: Number(c.godzinLiczba) || 12
          });
        }
      });
      confirmations = Array.from(confMap.values());
    }

    if (data.unlockRequests && typeof data.unlockRequests === "object") {
      Object.entries(data.unlockRequests).forEach(([reqKey, reqVal]) => {
        if (!reqVal) return;
        const mPart = String(reqVal.monthStr || reqKey.split("__")[0] || "").trim();
        const identPart = String(reqKey.split("__")[1] || "").trim().toLowerCase();
        const matchedUser = findMatchedUser({ email: identPart });
        const aliases = new Set([reqKey]);
        if (mPart && matchedUser) {
          getAllMonthPersonKeys(mPart, matchedUser).forEach(k => aliases.add(k));
        }
        const alreadyUnlocked = Array.from(aliases).some(k => Boolean(unlockedGrants[k] && unlockedGrants[k].unlocked));

        if (reqVal.status === "pending" && !alreadyUnlocked) {
          const hasRejectedAlias = Array.from(aliases).some(k => unlockRequests[k] && unlockRequests[k].status === "rejected");
          if (!hasRejectedAlias) {
            unlockRequests[reqKey] = reqVal;
          }
        } else if (reqVal.status === "rejected") {
          Array.from(aliases).forEach(k => {
            if (unlockedGrants[k]) delete unlockedGrants[k];
            unlockRequests[k] = {
              ...reqVal,
              status: "rejected",
              monthStr: mPart
            };
          });
        }
      });
    }

    persistAllStores();
    refreshEmployeeFormStateIfNeeded();
    return true;
  } catch (_) {
    return false;
  }
}

function refreshEmployeeFormStateIfNeeded() {
  if (!currentUser || document.getElementById("mainApp").style.display === "none") return;
  const mStr = `${MONTHS[formMonth.value]} ${formYear.value}`;
  const isUnlocked = isProposalUnlockedForMonthUser(mStr, currentUser);
  if (isUnlocked) {
    clearAllLocksForMonthUser(mStr, currentUser);
    const decl = findDeclarationForCurrentUserMonth(mStr);
    if (decl) applySavedDeclarationToForm(decl);
  }
  syncLockState();
}

async function applySession(user) {
  user.funkcja = sanitizeFunction(user.funkcja);
  user.phone = sanitizePhone(user.phone);
  clearDeletedMark(user);
  const key = getUserIdentityKey(user);
  if (!usersStore[key]) {
    usersStore[key] = { ...user, nr: Number(user.nr) >= 1 ? Number(user.nr) : getFirstFreeNumber(key) };
  }
  ensureUniqueNumbersAndSync();
  const syncedUser = usersStore[key] || user;
  currentUser = { ...syncedUser };
  writeChainValue(STORAGE_CHAINS.session, currentUser, true);

  isPlannerAuth = false;
  if (plannerIdleTimer) {
    clearTimeout(plannerIdleTimer);
    plannerIdleTimer = null;
  }

  document.getElementById("authScreen").style.display = "none";
  document.getElementById("mainApp").style.display = "block";
  document.getElementById("logoutBtn").style.display = "inline-flex";
  document.getElementById("loggedUserBadge").textContent = `${currentUser.imie} ${currentUser.nazwisko} (#${currentUser.nr})`;

  document.getElementById("firstName").value = currentUser.imie;
  document.getElementById("lastName").value = currentUser.nazwisko;
  document.getElementById("changeStarterPassBox").style.display = currentUser.mustChangePass ? "block" : "none";

  await fetchRemoteUsers();
  refreshPlannerAccessUI();
  renderRoleTeamChips();
  renderDays();
  renderHoursSummary();
}

function renderPlannerDrafts() {
  if (!isPlannerAuth) return;
  const mStr = document.getElementById("planMonthSelect").value;
  const roster = normalizeRosterRecord(rostersStore[mStr], mStr);
  const spContEl = document.getElementById("planRosterSpContainer");

  if (!roster) {
    spContEl.innerHTML = `<div class="table-wrap"><table class="roster-numbers"><tbody><tr><td>Kliknij „Generuj draft: Zespół S / Zespół P”, aby wygenerować draft dla miesiąca ${escapeHtml(mStr)}.</td></tr></tbody></table></div>`;
    renderAssignedCountsSummaryBox(mStr, null);
    return;
  }

  spContEl.innerHTML = renderSpTablesHtml(roster, mStr, true);
  renderAssignedCountsSummaryBox(mStr, roster);
}

function renderPhoneListTable() {
  ensureUniqueNumbersAndSync();
  const list = Object.values(usersStore).sort((a, b) => a.nr - b.nr);
  const body = document.getElementById("phoneListBody");
  if (!body) return;

  if (!list.length) {
    body.innerHTML = `<tr><td colspan="6" class="center">Brak kont pracowników w systemie.</td></tr>`;
    return;
  }

  body.innerHTML = list.map((u, idx) => {
    const key = getUserIdentityKey(u);
    const isOwner = isSameLoggedUser(u);
    const cleanEmail = String(u.email || "").trim().toLowerCase();
    const emailCellHtml = cleanEmail
      ? `<a class="email-link" href="mailto:${encodeURIComponent(cleanEmail)}" title="Wyślij wiadomość e-mail do ${escapeHtml(u.imie)} ${escapeHtml(u.nazwisko)}">${escapeHtml(cleanEmail)}</a>`
      : "—";
    const phoneVal = sanitizePhone(u.phone);
    const hasPhone = phoneVal.length > 0;
    const saveBtnLabel = hasPhone ? "Aktualizuj numer" : "Zapisz";
    const waDigits = formatWhatsAppNumber(phoneVal);
    const safeKey = encodeURIComponent(key);

    return `
      <tr>
        <td class="center"><strong>${escapeHtml(u.nr)}</strong></td>
        <td><strong>${escapeHtml(u.imie)} ${escapeHtml(u.nazwisko)}</strong></td>
        <td>${escapeHtml(sanitizeFunction(u.funkcja))}</td>
        <td>${emailCellHtml}</td>
        <td>
          <input type="tel" class="phone-input" data-phone-idx="${idx}" value="${escapeHtml(phoneVal)}" placeholder="${isOwner ? "np. 600 123 456" : "Brak numeru"}" ${isOwner ? "" : "disabled readonly"} />
        </td>
        <td class="center">
          <div class="contact-actions">
            <button type="button" class="btn btn-primary btn-sm" onclick="saveUserPhone('${safeKey}', ${idx})" ${isOwner ? "" : "disabled"}>${saveBtnLabel}</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="copyPhoneNumber(${idx}, '${escapeHtml(String(u.imie + " " + u.nazwisko).replace(/'/g, "\\'"))}')">Kopiuj</button>
            ${waDigits
              ? `<a class="btn btn-wa btn-sm" href="https://wa.me/${waDigits}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`
              : `<button type="button" class="btn btn-wa btn-sm" disabled>WhatsApp</button>`}
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

window.copyPhoneNumber = async function(idx, fullName) {
  const inp = document.querySelector(`input[data-phone-idx="${idx}"]`);
  const rawVal = inp ? sanitizePhone(inp.value) : "";
  const msg = document.getElementById("phoneListMsg");
  if (!rawVal) {
    msg.className = "status warn";
    msg.textContent = `Brak numeru telefonu do skopiowania dla: ${fullName}.`;
    return;
  }
  const copied = await copyTextToClipboard(rawVal);
  msg.className = copied ? "status ok" : "status err";
  msg.textContent = copied
    ? `Skopiowano numer ${rawVal} (${fullName}) do schowka.`
    : `Nie udało się automatycznie skopiować numeru ${rawVal}.`;
};

window.saveUserPhone = async function(encodedKey, idx) {
  const key = decodeURIComponent(encodedKey);
  const userObj = usersStore[key];
  if (!userObj) return;
  const msg = document.getElementById("phoneListMsg");
  if (!isSameLoggedUser(userObj)) {
    msg.className = "status err";
    msg.textContent = "Tylko zalogowany właściciel może dodać lub zmienić swój numer telefonu.";
    return;
  }
  const inp = document.querySelector(`input[data-phone-idx="${idx}"]`);
  if (!inp) return;
  const cleanPhone = sanitizePhone(inp.value);
  inp.value = cleanPhone;
  userObj.phone = cleanPhone;
  usersStore[key] = userObj;
  if (currentUser) {
    currentUser.phone = cleanPhone;
  }
  ensureUniqueNumbersAndSync();
  renderPhoneListTable();
  await postApi({ type: "phone_update", email: userObj.email, imie: userObj.imie, nazwisko: userObj.nazwisko, phone: cleanPhone });
  msg.className = "status ok";
  msg.textContent = cleanPhone
    ? `Zapisano numer telefonu (${cleanPhone}) dla: #${userObj.nr} ${userObj.imie} ${userObj.nazwisko}.`
    : `Usunięto numer telefonu dla: #${userObj.nr} ${userObj.imie} ${userObj.nazwisko}.`;
};

function findMatchedUser(userLike) {
  if (!userLike) return null;
  const email = String(userLike.email || "").trim().toLowerCase();
  const nameKey = normalizeNameKey(userLike.imie, userLike.nazwisko);
  const nrVal = Number(userLike.nr);

  if (email && usersStore[email]) return usersStore[email];

  const allUsers = Object.values(usersStore);
  if (email) {
    const byEmail = allUsers.find(u => String(u.email || "").trim().toLowerCase() === email);
    if (byEmail) return byEmail;
  }
  if (nameKey && nameKey !== "_") {
    const byName = allUsers.find(u => normalizeNameKey(u.imie, u.nazwisko) === nameKey);
    if (byName) return byName;
  }
  if (Number.isInteger(nrVal) && nrVal >= 1) {
    const byNr = allUsers.find(u => Number(u.nr) === nrVal);
    if (byNr) return byNr;
  }
  return null;
}

function makeMonthPersonKey(monthStr, user) {
  const matched = findMatchedUser(user) || user || {};
  const email = String(matched.email || "").trim().toLowerCase();
  const namePart = normalizeNameKey(matched.imie, matched.nazwisko);
  const ident = email || (namePart && namePart !== "_" ? namePart : "");
  return `${String(monthStr || "").trim()}__${ident}`;
}

function getAllMonthPersonKeys(monthStr, user) {
  const m = String(monthStr || "").trim();
  const keys = new Set();
  if (!m || !user) return [];

  const candidates = [user];
  const matched = findMatchedUser(user);
  if (matched && matched !== user) candidates.push(matched);

  candidates.forEach(u => {
    const email = String((u && u.email) || "").trim().toLowerCase();
    const namePart = normalizeNameKey(u && u.imie, u && u.nazwisko);
    if (email) keys.add(`${m}__${email}`);
    if (namePart && namePart !== "_") keys.add(`${m}__${namePart}`);
  });

  return Array.from(keys);
}

function clearAllLocksForMonthUser(monthStr, user) {
  getAllMonthPersonKeys(monthStr, user).forEach(k => {
    if (submittedLocks[k]) delete submittedLocks[k];
  });
}

function restoreActiveLockForMonthUser(monthStr, user) {
  const decl = findDeclarationForUserMonth(monthStr, user);
  if (!decl) return null;
  const primaryKey = makeMonthPersonKey(monthStr, user);
  const lockRec = { submittedAt: 0, payload: decl };
  submittedLocks[primaryKey] = lockRec;
  return lockRec;
}

function isProposalUnlockedForMonthUser(monthStr, user) {
  const aliases = getAllMonthPersonKeys(monthStr, user);
  return aliases.some(k => Boolean(unlockedGrants[k] && unlockedGrants[k].unlocked));
}

function getActiveLockRecordForMonthUser(monthStr, user) {
  if (isProposalUnlockedForMonthUser(monthStr, user)) return null;
  const aliases = getAllMonthPersonKeys(monthStr, user);
  for (const k of aliases) {
    if (submittedLocks[k]) return { key: k, rec: submittedLocks[k] };
  }
  const decl = findDeclarationForUserMonth(monthStr, user);
  if (decl) {
    const primaryKey = makeMonthPersonKey(monthStr, user);
    const rec = { submittedAt: 0, payload: decl };
    submittedLocks[primaryKey] = rec;
    return { key: primaryKey, rec };
  }
  return null;
}

function hasPendingUnlockRequestForMonthUser(monthStr, user) {
  if (isProposalUnlockedForMonthUser(monthStr, user)) return false;
  const aliases = getAllMonthPersonKeys(monthStr, user);
  return aliases.some(k => Boolean(unlockRequests[k] && unlockRequests[k].status === "pending"));
}

function getLatestUnlockRequestStatusForMonthUser(monthStr, user) {
  if (isProposalUnlockedForMonthUser(monthStr, user)) return "approved";
  const aliases = getAllMonthPersonKeys(monthStr, user);
  if (aliases.some(k => unlockRequests[k] && unlockRequests[k].status === "pending")) return "pending";
  if (aliases.some(k => unlockRequests[k] && unlockRequests[k].status === "rejected")) return "rejected";
  return null;
}

function setUnlockGrantForPerson(baseKey, grantPayload) {
  const mPart = String((grantPayload && grantPayload.monthStr) || baseKey.split("__")[0] || "").trim();
  const identPart = String(baseKey.split("__")[1] || "").trim().toLowerCase();
  const matchedUser = findMatchedUser({ email: identPart, imie: identPart.split("_")[0] || "", nazwisko: identPart.split("_").slice(1).join("_") || "" });
  const aliasKeys = new Set([baseKey]);
  if (mPart) {
    if (identPart) aliasKeys.add(`${mPart}__${identPart}`);
    if (matchedUser) {
      getAllMonthPersonKeys(mPart, matchedUser).forEach(k => aliasKeys.add(k));
    }
  }
  const approvedAt = (grantPayload && grantPayload.approvedAt) || new Date().toLocaleString("pl-PL");
  const personName = (grantPayload && grantPayload.personName) || (matchedUser ? `${matchedUser.imie} ${matchedUser.nazwisko}` : "");

  aliasKeys.forEach(k => {
    unlockedGrants[k] = {
      unlocked: true,
      approvedAt,
      personName,
      monthStr: mPart
    };
    if (submittedLocks[k]) delete submittedLocks[k];
    if (unlockRequests[k]) delete unlockRequests[k];
  });
  return Array.from(aliasKeys);
}

function rejectUnlockRequestForPerson(baseKey, personName, monthStr) {
  const mPart = String(monthStr || baseKey.split("__")[0] || "").trim();
  const identPart = String(baseKey.split("__")[1] || "").trim().toLowerCase();
  const matchedUser = findMatchedUser({ email: identPart });
  const aliasKeys = new Set([baseKey]);
  if (mPart) {
    if (identPart) aliasKeys.add(`${mPart}__${identPart}`);
    if (matchedUser) {
      getAllMonthPersonKeys(mPart, matchedUser).forEach(k => aliasKeys.add(k));
    }
  }
  const rejectedAt = new Date().toLocaleString("pl-PL");
  const personRef = matchedUser || { email: identPart };
  const restoredLock = restoreActiveLockForMonthUser(mPart, personRef);

  aliasKeys.forEach(k => {
    if (unlockedGrants[k]) delete unlockedGrants[k];
    if (restoredLock && !submittedLocks[k]) {
      submittedLocks[k] = restoredLock;
    }
    unlockRequests[k] = {
      requestedAt: (unlockRequests[k] && unlockRequests[k].requestedAt) || rejectedAt,
      rejectedAt,
      personName: personName || (unlockRequests[k] && unlockRequests[k].personName) || identPart,
      monthStr: mPart,
      status: "rejected"
    };
  });

  return Array.from(aliasKeys);
}

function clearUnlockGrantForPerson(monthStr, user) {
  getAllMonthPersonKeys(monthStr, user).forEach(k => {
    if (unlockedGrants[k]) delete unlockedGrants[k];
  });
}

function findDeclarationForUserMonth(monthStr, user) {
  if (!user) return null;
  const matched = findMatchedUser(user);
  const targetEmail = String((matched && matched.email) || user.email || "").trim().toLowerCase();
  const targetImie = String((matched && matched.imie) || user.imie || "").trim().toLowerCase();
  const targetNazwisko = String((matched && matched.nazwisko) || user.nazwisko || "").trim().toLowerCase();

  const matches = myDeclarations.filter(d => {
    if (d.miesiac !== monthStr) return false;
    if (isDeclarationDeleted(d.miesiac, d.email, d.imie, d.nazwisko)) return false;
    const dEmail = String(d.email || "").trim().toLowerCase();
    const dImie = String(d.imie || "").trim().toLowerCase();
    const dNazwisko = String(d.nazwisko || "").trim().toLowerCase();
    const sameEmail = Boolean(targetEmail && dEmail && dEmail === targetEmail);
    const sameName = Boolean((targetImie || targetNazwisko) && dImie === targetImie && dNazwisko === targetNazwisko);
    return sameEmail || sameName;
  });
  return matches.length ? matches[matches.length - 1] : null;
}

function findDeclarationForCurrentUserMonth(monthStr) {
  return findDeclarationForUserMonth(monthStr, currentUser);
}

function applySavedDeclarationToForm(decl) {
  if (!decl) return;
  const dutyCountInp = document.getElementById("dutyCount");
  const teamPrefSel = document.getElementById("teamPreference");

  if (dutyCountInp && decl.liczbaDyzurow !== undefined && decl.liczbaDyzurow !== null && decl.liczbaDyzurow !== "") {
    dutyCountInp.value = String(decl.liczbaDyzurow);
  }
  if (teamPrefSel) {
    teamPrefSel.value = normalizeTeamPreference(decl.preferencjaZespolu);
  }

  document.querySelectorAll(".shift-chip").forEach(ch => ch.classList.remove("selected"));
  const details = decl.dniSzczegoly || {};
  Object.entries(details).forEach(([dayStr, shiftsArr]) => {
    if (!Array.isArray(shiftsArr)) return;
    shiftsArr.forEach(sCode => {
      const chip = document.querySelector(`.shift-chip[data-day="${dayStr}"][data-shift="${sCode}"]`);
      if (chip) chip.classList.add("selected");
    });
  });

  const counterEl = document.getElementById("selectedCounter");
  if (counterEl) {
    counterEl.textContent = String(document.querySelectorAll(".shift-chip.selected").length);
  }
}

function syncLockState() {
  if (undoTimer) { clearInterval(undoTimer); undoTimer = null; }
  const submitBtn = document.getElementById("submitBtn");
  const undoBtn = document.getElementById("undoSubmitBtn");
  const reqUnlockBtn = document.getElementById("requestUnlockMyDeclBtn");
  const teamPrefEl = document.getElementById("teamPreference");
  const mStr = `${MONTHS[formMonth.value]} ${formYear.value}`;
  const isGrantedOpen = Boolean(currentUser && isProposalUnlockedForMonthUser(mStr, currentUser));

  if (isGrantedOpen && currentUser) {
    clearAllLocksForMonthUser(mStr, currentUser);
    persistAllStores();
  }

  const activeLock = currentUser ? getActiveLockRecordForMonthUser(mStr, currentUser) : null;
  const rec = activeLock ? activeLock.rec : null;
  const hasPendingReq = Boolean(currentUser && !isGrantedOpen && hasPendingUnlockRequestForMonthUser(mStr, currentUser));

  if (rec) {
    submitBtn.disabled = true;
    submitBtn.classList.remove("btn-primary");
    submitBtn.classList.add("btn-sent");
    submitBtn.textContent = "✓ Propozycja wysłana (zablokowano)";
    document.getElementById("dutyCount").disabled = true;
    if (teamPrefEl) teamPrefEl.disabled = true;
    document.getElementById("daysContainer").classList.add("days-locked");

    if (reqUnlockBtn) {
      reqUnlockBtn.style.display = "inline-flex";
      if (hasPendingReq) {
        reqUnlockBtn.disabled = true;
        reqUnlockBtn.textContent = "⏳ Prośba o odblokowanie wysłana";
      } else {
        reqUnlockBtn.disabled = false;
        reqUnlockBtn.textContent = "🔓 Poproś o odblokowanie dyspozycji";
      }
    }

    const tick = () => {
      const left = (rec.submittedAt + UNDO_WINDOW_MS) - Date.now();
      if (left > 0) {
        undoBtn.style.display = "inline-flex";
        undoBtn.textContent = `↩ Cofnij wysłanie (${Math.ceil(left / 1000)}s)`;
      } else {
        undoBtn.style.display = "none";
        clearInterval(undoTimer);
      }
    };
    tick();
    undoTimer = setInterval(tick, 250);
  } else {
    submitBtn.disabled = false;
    submitBtn.classList.remove("btn-sent");
    submitBtn.classList.add("btn-primary");
    submitBtn.textContent = "Wyślij propozycję dyżurów";
    undoBtn.style.display = "none";
    if (reqUnlockBtn) {
      reqUnlockBtn.style.display = "none";
      reqUnlockBtn.disabled = false;
    }
    document.getElementById("dutyCount").disabled = false;
    if (teamPrefEl) teamPrefEl.disabled = false;
    document.getElementById("daysContainer").classList.remove("days-locked");
  }
}

function renderDays() {
  const m = parseInt(formMonth.value, 10);
  const y = parseInt(formYear.value, 10);
  const mStr = `${MONTHS[m]} ${y}`;
  const total = new Date(y, m + 1, 0).getDate();
  const cont = document.getElementById("daysContainer");
  cont.innerHTML = "";

  for (let d = 1; d <= total; d++) {
    const dow = new Date(y, m, d).getDay();
    const wk = dow === 0 || dow === 6;
    const holName = getHolidayName(y, m, d);
    const hol = Boolean(holName);
    const row = document.createElement("div");
    row.className = "day-row" + (wk ? " weekend" : "") + (hol ? " holiday" : "");
    row.innerHTML = `
      <div class="day-info">${String(d).padStart(2, "0")}.${String(m + 1).padStart(2, "0")}.${y} <span>(${WEEKDAYS_FULL[dow]}${hol ? ` • Święto: ${escapeHtml(holName)}` : ""})</span></div>
      <div class="shifts">
        <div class="shift-chip day" data-day="${d}" data-shift="D">☀️ Dzień (7:00–19:00)</div>
        <div class="shift-chip night" data-day="${d}" data-shift="N">🌙 Noc (19:00–7:00)</div>
      </div>
    `;
    cont.appendChild(row);
  }

  document.querySelectorAll(".shift-chip").forEach(ch => {
    ch.addEventListener("click", () => {
      ch.classList.toggle("selected");
      document.getElementById("selectedCounter").textContent = document.querySelectorAll(".shift-chip.selected").length;
    });
  });

  const existingDecl = findDeclarationForCurrentUserMonth(mStr);
  if (existingDecl) {
    applySavedDeclarationToForm(existingDecl);
  } else {
    document.getElementById("selectedCounter").textContent = "0";
  }

  syncLockState();
}

function renderMyDeclarationsCalendarView(mIdx, yVal, mStr, decl) {
  const daysInMonth = new Date(yVal, mIdx + 1, 0).getDate();
  const det = (decl && decl.dniSzczegoly && typeof decl.dniSzczegoly === "object") ? decl.dniSzczegoly : {};
  const prefText = decl ? getTeamPreferenceLabel(decl.preferencjaZespolu) : "—";

  const holidaysInMonth = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const hName = getHolidayName(yVal, mIdx, d);
    if (hName) {
      holidaysInMonth.push({
        day: d,
        name: hName,
        hasBonus: BONUS_RATE_HOLIDAY_NAMES.has(hName)
      });
    }
  }

  const holBannerHtml = holidaysInMonth.length
    ? `<div class="holiday-month-banner" style="margin-top:8px; margin-bottom:8px;">
        <strong>📅 Dni ustawowo wolne w miesiącu (${escapeHtml(mStr)}):</strong> ` +
        holidaysInMonth.map(h =>
          `<strong>${String(h.day).padStart(2, "0")}.${String(mIdx + 1).padStart(2, "0")}</strong> — ${escapeHtml(h.name)}${h.hasBonus ? " <em>(dodatek świąteczny)</em>" : ""}`
        ).join(" • ") +
      `</div>`
    : "";

  const firstDow = new Date(yVal, mIdx, 1).getDay();
  const leadingEmpty = (firstDow + 6) % 7;

  let cellsHtml = "";
  for (let i = 0; i < leadingEmpty; i++) {
    cellsHtml += `<div class="cal-empty"></div>`;
  }

  let totalDayShifts = 0;
  let totalNightShifts = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(yVal, mIdx, d).getDay();
    const isWk = dow === 0 || dow === 6;
    const holName = getHolidayName(yVal, mIdx, d);
    const isHol = Boolean(holName);
    const dayShifts = Array.isArray(det[String(d)]) ? det[String(d)] : [];
    const hasD = dayShifts.includes("D");
    const hasN = dayShifts.includes("N");
    if (hasD) totalDayShifts++;
    if (hasN) totalNightShifts++;
    const hasAny = hasD || hasN;

    const cardCls = [
      "my-decl-cal-card",
      isWk ? "weekend-day" : "",
      isHol ? "holiday-day" : "",
      hasAny ? "has-decl" : ""
    ].filter(Boolean).join(" ");

    const badgesTop = `
      <span class="cal-badges">
        ${isHol ? `<span class="cal-holiday-pill">Święto</span>` : ""}
        ${isWk && !isHol ? `<span class="badge badge-d" style="padding:1px 5px;font-size:0.65rem;">Weekend</span>` : ""}
      </span>
    `;

    const holSub = isHol
      ? `<div class="cal-holiday-name">${escapeHtml(holName)}</div>`
      : "";

    const chipsHtml = hasAny
      ? `<div class="my-decl-shifts-row">
          ${hasD ? `<span class="my-decl-chip-d">☀️ Dzień</span>` : ""}
          ${hasN ? `<span class="my-decl-chip-n">🌙 Noc</span>` : ""}
        </div>`
      : `<div class="cal-day-sub" style="color:var(--muted);">Brak zgłoszenia</div>`;

    cellsHtml += `
      <div class="${cardCls}">
        <div class="cal-day-top">
          <span>${d} <span style="font-size:0.7rem;font-weight:600;opacity:0.75;">(${WEEKDAYS_FULL[dow].slice(0, 2)})</span></span>
          ${badgesTop}
        </div>
        ${holSub}
        ${chipsHtml}
      </div>
    `;
  }

  const personNr = (decl && decl.nr) || (currentUser && currentUser.nr) || "—";
  const personName = decl
    ? `${decl.imie} ${decl.nazwisko}`
    : (currentUser ? `${currentUser.imie} ${currentUser.nazwisko}` : "");
  const personFunc = sanitizeFunction((decl && decl.funkcja) || (currentUser && currentUser.funkcja) || "rat/piel");
  const declaredCount = decl ? (decl.liczbaDyzurow ?? 0) : 0;

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
      <div>
        <strong>#${escapeHtml(personNr)} ${escapeHtml(personName)}</strong> (${escapeHtml(personFunc)}) — <strong>${escapeHtml(mStr)}</strong>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <span class="badge badge-k">Deklaracja: ${escapeHtml(declaredCount)} dyż.</span>
        <span class="badge badge-d">☀️ Dzień: ${totalDayShifts}</span>
        <span class="badge badge-n">🌙 Noc: ${totalNightShifts}</span>
      </div>
    </div>
    <div style="margin-top:6px; font-size:0.84rem; color:var(--muted);">
      Preferencja zespołu: <strong>${escapeHtml(prefText)}</strong>
      ${decl && decl.wybraneZmiany ? ` &nbsp;|&nbsp; Zgłoszone zmiany: <strong>${escapeHtml(decl.wybraneZmiany)}</strong>` : ""}
    </div>
    ${holBannerHtml}
    <div class="calendar-weekdays">
      <div>Pn</div><div>Wt</div><div>Śr</div><div>Cz</div><div>Pt</div><div>Sb</div><div>Nd</div>
    </div>
    <div class="calendar-grid">${cellsHtml}</div>
  `;
}

function getSelectedHoursMonth() {
  const dd = document.getElementById("hoursMonthDropdown");
  return (dd && dd.value) ? dd.value : `${MONTHS[curM]} ${curY}`;
}

function getRateKey(monthStr, roleTeam) {
  return `${getCurrentUserKey()}__${monthStr}__${roleTeam}`;
}

function getRateValue(monthStr, roleTeam) {
  const key = getRateKey(monthStr, roleTeam);
  if (hourlyRates[key] !== undefined) {
    const val = Number(hourlyRates[key]);
    return Number.isFinite(val) && val >= 0 ? val : 0;
  }
  return DEFAULT_ROLE_RATES[roleTeam] !== undefined ? DEFAULT_ROLE_RATES[roleTeam] : 0;
}

function getHolidayIncreaseValue(monthStr, roleTeam) {
  const key = getRateKey(monthStr, roleTeam);
  if (holidayRateIncreases[key] !== undefined) {
    const val = Number(holidayRateIncreases[key]);
    return Number.isFinite(val) && val >= 0 ? val : 0;
  }
  return DEFAULT_HOLIDAY_RATE_INCREASE;
}

function getEntryHolidayHours(entry, selectedMonth) {
  if (entry.godzinySwiateczne !== undefined) {
    const stored = Number(entry.godzinySwiateczne);
    if (Number.isFinite(stored) && stored >= 0) return stored;
  }
  const { mIdx, yVal } = parseMonthYearStr(selectedMonth);
  return calcHolidayHoursForEntry(
    yVal,
    mIdx,
    Number(entry.dzien),
    entry.systemGodzin || (Number(entry.godzinLiczba) === 24 ? "24" : "12"),
    entry.godziny || "",
    entry.godzinLiczba || 0
  );
}

function updateRevertButtonState() {
  const btn = document.getElementById("revertSelectedEntryBtn");
  const count = selectedEntryIds.size;
  btn.disabled = count === 0;
  btn.textContent = count > 0 ? `↩ Cofnij błędny wpis (${count})` : "↩ Cofnij błędny wpis";
}

window.toggleEntrySelection = function(entryId) {
  if (selectedEntryIds.has(entryId)) selectedEntryIds.delete(entryId);
  else selectedEntryIds.add(entryId);
  renderHoursSummary();
};

function getUserMonthConfirmations(selectedMonth) {
  const uKey = getCurrentUserKey();
  return confirmations.filter(c => {
    if (!c || isConfirmationDeleted(c.id)) return false;
    const mMatch = (c.miesiac || `${MONTHS[curM]} ${curY}`) === selectedMonth;
    const ownerMatch = !currentUser || !c.userKey || c.userKey === uKey;
    return mMatch && ownerMatch;
  });
}

function renderSelectedDaysPills(mIdx, yVal) {
  const pillsEl = document.getElementById("selectedCalendarDaysPills");
  const countEl = document.getElementById("selectedDaysCountBadge");
  const sortedDays = Array.from(selectedCalendarDays).sort((a, b) => a - b);

  if (countEl) countEl.textContent = String(sortedDays.length);
  if (!pillsEl) return;

  if (!sortedDays.length) {
    pillsEl.innerHTML = `<span style="font-size:0.84rem; color:var(--muted);">Kliknij dzień lub przeciągnij po kalendarzu powyżej</span>`;
    return;
  }

  pillsEl.innerHTML = sortedDays.map(d => {
    const hName = getHolidayName(yVal, mIdx, d);
    return `
      <span class="day-pill">
        <span>${String(d).padStart(2, "0")}.${String(mIdx + 1).padStart(2, "0")}.${yVal}${hName ? ` (${escapeHtml(hName)})` : ""}</span>
        <button type="button" style="background:none;border:none;color:inherit;font-weight:900;cursor:pointer;padding:0 2px;" onclick="removeSelectedCalendarDay(${d})" title="Usuń dzień z zaznaczenia">×</button>
      </span>
    `;
  }).join("");
}

window.removeSelectedCalendarDay = function(dayNum) {
  selectedCalendarDays.delete(Number(dayNum));
  renderHoursSummary();
};

function applyDaySelectionVisualsOnly() {
  document.querySelectorAll("#hoursCalendarGrid .cal-day-btn").forEach(btn => {
    const d = parseInt(btn.dataset.calDay, 10);
    btn.classList.toggle("selected-day", selectedCalendarDays.has(d));
  });
  const { mIdx, yVal } = parseMonthYearStr(getSelectedHoursMonth());
  renderSelectedDaysPills(mIdx, yVal);
}

function renderHoursCalendar(selectedMonth, monthConfs) {
  const { mIdx, yVal } = parseMonthYearStr(selectedMonth);
  const daysInMonth = new Date(yVal, mIdx + 1, 0).getDate();

  Array.from(selectedCalendarDays).forEach(d => {
    if (d < 1 || d > daysInMonth) selectedCalendarDays.delete(d);
  });
  renderSelectedDaysPills(mIdx, yVal);

  const holidaysInMonth = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const hName = getHolidayName(yVal, mIdx, d);
    if (hName) {
      holidaysInMonth.push({
        day: d,
        name: hName,
        hasBonus: BONUS_RATE_HOLIDAY_NAMES.has(hName)
      });
    }
  }

  const summaryBox = document.getElementById("monthHolidaysSummaryBox");
  if (summaryBox) {
    if (holidaysInMonth.length) {
      summaryBox.style.display = "block";
      summaryBox.innerHTML =
        `<strong>📅 Dni ustawowo wolne w miesiącu (${escapeHtml(selectedMonth)}):</strong> ` +
        holidaysInMonth.map(h =>
          `<strong>${String(h.day).padStart(2, "0")}.${String(mIdx + 1).padStart(2, "0")}</strong> — ${escapeHtml(h.name)}${h.hasBonus ? " <em>(dodatek świąteczny)</em>" : ""}`
        ).join(" • ");
    } else {
      summaryBox.style.display = "none";
      summaryBox.innerHTML = "";
    }
  }

  const firstDow = new Date(yVal, mIdx, 1).getDay();
  const leadingEmpty = (firstDow + 6) % 7;

  let html = "";
  for (let i = 0; i < leadingEmpty; i++) {
    html += `<div class="cal-empty"></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(yVal, mIdx, d).getDay();
    const isWk = dow === 0 || dow === 6;
    const holName = getHolidayName(yVal, mIdx, d);
    const isHol = Boolean(holName);
    const dayEntries = monthConfs.filter(c => Number(c.dzien) === d);
    const totalDayH = dayEntries.reduce((acc, r) => acc + (Number(r.godzinLiczba) || 0), 0);
    const hasDuty = dayEntries.length > 0;
    const isSelected = selectedCalendarDays.has(d);

    const shortRoles = Array.from(new Set(dayEntries.map(e => e.stanowiskoZespol))).join(", ");
    const cls = [
      "cal-day-btn",
      isWk ? "weekend-day" : "",
      isHol ? "holiday-day" : "",
      hasDuty ? "has-duty" : "",
      isSelected ? "selected-day" : ""
    ].filter(Boolean).join(" ");

    const badgesHtml = `
      <span class="cal-badges">
        ${isHol ? `<span class="cal-holiday-pill">Święto</span>` : ""}
        ${hasDuty ? `<span class="cal-day-tag">${totalDayH}h</span>` : ""}
      </span>
    `;

    const holNameHtml = isHol
      ? `<div class="cal-holiday-name">${escapeHtml(holName)}</div>`
      : "";

    html += `
      <button type="button" class="${cls}" data-cal-day="${d}">
        <div class="cal-day-top">
          <span>${d} <span style="font-size:0.7rem;font-weight:600;opacity:0.75;">(${WEEKDAYS_FULL[dow].slice(0, 2)})</span></span>
          ${badgesHtml}
        </div>
        ${holNameHtml}
        <div class="cal-day-sub">${hasDuty ? escapeHtml(shortRoles) : (isWk ? "Weekend" : "")}</div>
      </button>
    `;
  }

  const gridEl = document.getElementById("hoursCalendarGrid");
  if (!gridEl) return;
  gridEl.innerHTML = html;

  gridEl.querySelectorAll(".cal-day-btn").forEach(btn => {
    const dayNum = parseInt(btn.dataset.calDay, 10);
    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      isDraggingCalendar = true;
      dragTargetSelectState = !selectedCalendarDays.has(dayNum);
      if (dragTargetSelectState) selectedCalendarDays.add(dayNum);
      else selectedCalendarDays.delete(dayNum);
      document.getElementById("confStatus").className = "status";
      applyDaySelectionVisualsOnly();
    });

    btn.addEventListener("pointerenter", () => {
      if (!isDraggingCalendar) return;
      if (dragTargetSelectState) selectedCalendarDays.add(dayNum);
      else selectedCalendarDays.delete(dayNum);
      applyDaySelectionVisualsOnly();
    });
  });
}

function renderHoursSummary() {
  renderRoleTeamChips();
  const visibleRoles = getSummaryRowsForUser();
  const selectedMonth = getSelectedHoursMonth();
  document.getElementById("hoursActiveMonthLabel").textContent = `Miesiąc: ${selectedMonth}`;
  document.getElementById("hoursSummaryHeaderLabel").textContent = `Suma godzin (${selectedMonth})`;
  document.getElementById("hoursEntriesTitle").textContent = `Potwierdzone dyżury w miesiącu: ${selectedMonth}`;

  const monthConfs = getUserMonthConfirmations(selectedMonth);
  renderHoursCalendar(selectedMonth, monthConfs);

  let totalHoursAll = 0;
  let totalHolidayHoursAll = 0;
  let totalAmountAll = 0;

  const rowsHtml = visibleRoles.map(rt => {
    const rows = monthConfs.filter(c => c.stanowiskoZespol === rt);
    const sumH = rows.reduce((acc, r) => acc + (Number(r.godzinLiczba) || 0), 0);
    const rate = getRateValue(selectedMonth, rt);
    const holInc = getHolidayIncreaseValue(selectedMonth, rt);
    const holHrs = rows.reduce((acc, r) => acc + getEntryHolidayHours(r, selectedMonth), 0);
    const baseAmount = sumH * rate;
    const holAmount = holHrs * holInc;
    const amount = baseAmount + holAmount;

    totalHoursAll += sumH;
    totalHolidayHoursAll += holHrs;
    totalAmountAll += amount;

    return `
      <tr>
        <td><strong>${escapeHtml(rt)}</strong></td>
        <td class="center">${rows.length}</td>
        <td class="center"><strong>${sumH} godz.</strong></td>
        <td class="center">
          <input type="number" step="0.01" min="0" class="rate-input" data-rate-role="${escapeHtml(rt)}" value="${rate}" />
        </td>
        <td class="center">
          <input type="number" step="0.01" min="0" class="rate-input" data-hol-inc-role="${escapeHtml(rt)}" value="${holInc}" />
        </td>
        <td class="center"><strong>${holHrs} godz.</strong></td>
        <td class="right">
          <strong>${amount.toFixed(2)} PLN</strong>
          <span class="sub-calc-note">Podstawa: ${baseAmount.toFixed(2)} + Święta: ${holAmount.toFixed(2)}</span>
        </td>
      </tr>
    `;
  }).join("");

  const summaryRow = `
    <tr class="team-banner">
      <td><strong>Razem</strong></td>
      <td class="center">${monthConfs.length}</td>
      <td class="center"><strong>${totalHoursAll} godz.</strong></td>
      <td class="center">—</td>
      <td class="center">—</td>
      <td class="center"><strong>${totalHolidayHoursAll} godz.</strong></td>
      <td class="right"><strong>${totalAmountAll.toFixed(2)} PLN</strong></td>
    </tr>
  `;

  document.getElementById("hoursSummaryBody").innerHTML = rowsHtml + summaryRow;

  const entriesBox = document.getElementById("hoursEntriesList");
  if (!monthConfs.length) {
    entriesBox.innerHTML = `Brak potwierdzonych dyżurów w miesiącu <strong>${escapeHtml(selectedMonth)}</strong>.`;
  } else {
    entriesBox.innerHTML = monthConfs.map(c => {
      const checked = selectedEntryIds.has(c.id);
      const holH = getEntryHolidayHours(c, selectedMonth);
      return `
        <label class="entry-item ${checked ? "checked" : ""}">
          <input type="checkbox" ${checked ? "checked" : ""} onchange="toggleEntrySelection('${escapeHtml(c.id)}')" />
          <span>Dzień ${escapeHtml(c.dzien)}: ${escapeHtml(c.godziny)} (${escapeHtml(c.godzinLiczba)}h${holH > 0 ? `, w tym ${holH}h świąteczne` : ""}) • ${escapeHtml(c.stanowiskoZespol)}</span>
        </label>
      `;
    }).join("");
  }
  updateRevertButtonState();

  if (isPlannerAuth) {
    renderPlannerExecutionSection();
  }
}

function updateRequestsBadge() {
  const pendingCount = Object.values(unlockRequests).filter(r => r && r.status === "pending").length;
  const badge = document.getElementById("requestsCountBadge");
  if (badge) {
    badge.textContent = `${pendingCount} oczekujących`;
    badge.className = pendingCount > 0 ? "badge badge-req" : "badge badge-k";
  }
}

function renderUnlockRequestsTab() {
  updateRequestsBadge();
  const body = document.getElementById("unlockRequestsBody");
  if (!body) return;
  const entries = Object.entries(unlockRequests);
  if (!entries.length) {
    body.innerHTML = `<tr><td colspan="5" class="center">Brak zgłoszonych próśb o odblokowanie propozycji.</td></tr>`;
    return;
  }

  body.innerHTML = entries.map(([reqKey, req]) => {
    const encKey = encodeURIComponent(reqKey);
    const safeName = escapeHtml(String(req.personName || reqKey).replace(/'/g, "\\'"));
    const safeMonth = escapeHtml(String(req.monthStr || "").replace(/'/g, "\\'"));
    const isPending = req.status === "pending";

    let statusBadge = "";
    if (isPending) {
      statusBadge = `<span class="badge badge-req">Oczekuje na Planistę</span>`;
    } else if (req.status === "rejected") {
      statusBadge = `<span class="badge badge-rej">Odrzucona (zablokowane)</span>`;
    } else {
      statusBadge = `<span class="badge badge-k">Odblokowane</span>`;
    }

    const actionBtn = isPlannerAuth && isPending
      ? `<div style="display:inline-flex; gap:6px; flex-wrap:wrap; justify-content:center;">
          <button type="button" class="btn btn-accent btn-sm" onclick="approveUnlockProposal('${encKey}', '${safeName}', '${safeMonth}')">Zatwierdź odblokowanie</button>
          <button type="button" class="btn btn-reject btn-sm" onclick="rejectUnlockProposal('${encKey}', '${safeName}', '${safeMonth}')">Odrzuć prośbę</button>
         </div>`
      : `<span style="color:var(--muted); font-size:0.78rem;">${req.status === "rejected" ? "Odrzucono" : "Zatwierdzono"}</span>`;

    return `
      <tr>
        <td><strong>${escapeHtml(req.personName || reqKey)}</strong></td>
        <td>${escapeHtml(req.monthStr || "—")}</td>
        <td>${escapeHtml(req.requestedAt || "—")}</td>
        <td>${statusBadge}</td>
        <td class="center">${actionBtn}</td>
      </tr>
    `;
  }).join("");
}

function renderPermsTable() {
  ensureUniqueNumbersAndSync();
  const list = Object.values(usersStore).sort((a, b) => a.nr - b.nr);
  const body = document.getElementById("permsTableBody");
  body.innerHTML = list.map(u => {
    const role = sanitizeFunction(u.funkcja);
    return `
      <tr>
        <td class="center"><strong>${escapeHtml(u.nr)}</strong></td>
        <td><strong>${escapeHtml(u.imie)} ${escapeHtml(u.nazwisko)}</strong></td>
        <td>${escapeHtml(u.email)}</td>
        <td>
          <select data-perm-email="${escapeHtml(u.email)}">
            <option value="rat/piel" ${role === "rat/piel" ? "selected" : ""}>rat/piel</option>
            <option value="rat/piel/kier" ${role === "rat/piel/kier" ? "selected" : ""}>rat/piel/kier</option>
          </select>
        </td>
        <td class="center">
          <button type="button" class="btn btn-primary" style="padding:6px 10px; font-size:0.8rem;" onclick="saveUserFunc('${escapeHtml(u.email)}')">Zapisz</button>
        </td>
      </tr>
    `;
  }).join("") || `<tr><td colspan="5" class="center">Brak zarejestrowanych kont.</td></tr>`;
}

window.saveUserFunc = async function(email) {
  if (!isPlannerAuth) return;
  const sel = document.querySelector(`select[data-perm-email="${email}"]`);
  if (!sel || !usersStore[email]) return;
  usersStore[email].funkcja = sanitizeFunction(sel.value);
  ensureUniqueNumbersAndSync();
  await postApi({ type: "register", ...usersStore[email] });
  if (currentUser && currentUser.email === email) {
    currentUser.funkcja = usersStore[email].funkcja;
    renderRoleTeamChips();
    renderHoursSummary();
  }
  const msg = document.getElementById("permsMsg");
  msg.className = "status ok";
  msg.textContent = `Zapisano funkcję "${usersStore[email].funkcja}" dla #${usersStore[email].nr} ${usersStore[email].imie} ${usersStore[email].nazwisko}.`;
};

function updateStaffDeleteActionState() {
  const openBtn = document.getElementById("openDeleteSelectedStaffBtn");
  const count = selectedStaffKeysForDelete.size;
  if (openBtn) {
    openBtn.disabled = count === 0;
    openBtn.textContent = count > 0
      ? `Usuń zaznaczonych pracowników (${count})`
      : "Usuń zaznaczonych pracowników";
  }
  if (count === 0) {
    document.getElementById("deleteStaffConfirmBox").style.display = "none";
    document.getElementById("deleteStaffPinStep").style.display = "none";
  }
}

window.toggleStaffDeleteSelection = function(encodedKey, checked) {
  const key = decodeURIComponent(encodedKey);
  if (checked) selectedStaffKeysForDelete.add(key);
  else selectedStaffKeysForDelete.delete(key);
  updateStaffDeleteActionState();
};

function renderStaffTable() {
  ensureUniqueNumbersAndSync();
  const list = Object.values(usersStore).sort((a, b) => a.nr - b.nr);
  const validKeys = new Set(list.map(u => getUserIdentityKey(u)));
  Array.from(selectedStaffKeysForDelete).forEach(k => {
    if (!validKeys.has(k)) selectedStaffKeysForDelete.delete(k);
  });

  const body = document.getElementById("staffListBody");
  body.innerHTML = list.map(u => {
    const key = getUserIdentityKey(u);
    const isChecked = selectedStaffKeysForDelete.has(key);
    return `
      <tr>
        <td class="center">
          <input type="checkbox" ${isChecked ? "checked" : ""} onchange="toggleStaffDeleteSelection('${encodeURIComponent(key)}', this.checked)" />
        </td>
        <td class="center"><strong>${escapeHtml(u.nr)}</strong></td>
        <td><strong>${escapeHtml(u.imie)} ${escapeHtml(u.nazwisko)}</strong></td>
        <td>${escapeHtml(u.email)}</td>
        <td>${escapeHtml(sanitizeFunction(u.funkcja))}</td>
      </tr>
    `;
  }).join("") || `<tr><td colspan="5" class="center">Brak pracowników na liście.</td></tr>`;

  updateStaffDeleteActionState();
}

window.requestUnlockProposal = async function(encodedKey, personName, monthStr) {
  const reqKey = decodeURIComponent(encodedKey);
  const mPart = String(monthStr || reqKey.split("__")[0] || "").trim();
  const identPart = String(reqKey.split("__")[1] || "").trim().toLowerCase();
  const matchedUser = findMatchedUser({ email: identPart });
  const canonicalKey = matchedUser ? makeMonthPersonKey(mPart, matchedUser) : reqKey;
  const aliasKeys = matchedUser ? getAllMonthPersonKeys(mPart, matchedUser) : [reqKey];

  aliasKeys.forEach(k => {
    if (unlockedGrants[k]) delete unlockedGrants[k];
  });
  unlockRequests[canonicalKey] = { requestedAt: new Date().toLocaleString("pl-PL"), personName, monthStr: mPart, status: "pending" };
  persistAllStores();
  renderPlannerOverview();
  renderUnlockRequestsTab();
  syncLockState();
  await postApi({ type: "unlock_request", reqKey: canonicalKey, aliasKeys, personName, monthStr: mPart });
  const st = document.getElementById("unlockRequestStatus");
  if (st) {
    st.className = "status warn";
    st.textContent = `Wysłano prośbę o odblokowanie propozycji dla: ${personName} (${mPart}).`;
  }
  const formSt = document.getElementById("formStatus");
  if (formSt) {
    formSt.className = "status warn";
    formSt.textContent = `Wysłano prośbę o odblokowanie dyspozycji na ${mPart}. Prośba jest widoczna w kaflu „8. Prośby o odblokowanie”.`;
  }
};

window.approveUnlockProposal = async function(encodedKey, personName, monthStr) {
  if (!isPlannerAuth) return;
  const reqKey = decodeURIComponent(encodedKey);
  const mPart = String(monthStr || reqKey.split("__")[0] || "").trim();
  const identPart = String(reqKey.split("__")[1] || "").trim().toLowerCase();
  const matchedUser = findMatchedUser({ email: identPart });
  const candidateKeys = matchedUser ? getAllMonthPersonKeys(mPart, matchedUser) : [reqKey];

  let savedDecl = null;
  for (const k of candidateKeys) {
    if (submittedLocks[k] && submittedLocks[k].payload) {
      savedDecl = submittedLocks[k].payload;
      break;
    }
  }
  if (!savedDecl && matchedUser) {
    savedDecl = findDeclarationForUserMonth(mPart, matchedUser);
  }

  const unlockedAliasKeys = setUnlockGrantForPerson(reqKey, {
    unlocked: true,
    approvedAt: new Date().toLocaleString("pl-PL"),
    personName,
    monthStr: mPart
  });
  persistAllStores();

  const curMonthStr = `${MONTHS[formMonth.value]} ${formYear.value}`;
  if (currentUser && curMonthStr === mPart && isProposalUnlockedForMonthUser(curMonthStr, currentUser)) {
    const declToRestore = savedDecl || findDeclarationForCurrentUserMonth(curMonthStr);
    if (declToRestore) {
      applySavedDeclarationToForm(declToRestore);
    }
    syncLockState();
    const formSt = document.getElementById("formStatus");
    if (formSt) {
      formSt.className = "status ok";
      formSt.textContent = `Odblokowano edycję dyspozycji na ${mPart}. Twoje poprzednio zaznaczone dni i zmiany zostały zachowane do poprawy.`;
    }
  }
  renderPlannerOverview();
  renderUnlockRequestsTab();
  await postApi({
    type: "unlock_approved",
    pin: PLANNER_PIN,
    reqKey,
    aliasKeys: unlockedAliasKeys,
    personName,
    monthStr: mPart
  });
  const reqMsg = document.getElementById("requestsActionMsg");
  if (reqMsg) {
    reqMsg.className = "status ok";
    reqMsg.textContent = `Odblokowano edycję propozycji dla: ${personName} (${mPart}). Edycja pozostanie aktywna do momentu ponownego kliknięcia „Wyślij propozycję dyżurów”.`;
  }
};

window.rejectUnlockProposal = async function(encodedKey, personName, monthStr) {
  if (!isPlannerAuth) return;
  const reqKey = decodeURIComponent(encodedKey);
  const mPart = String(monthStr || reqKey.split("__")[0] || "").trim();
  const rejectedAliasKeys = rejectUnlockRequestForPerson(reqKey, personName, mPart);
  persistAllStores();

  const curMonthStr = `${MONTHS[formMonth.value]} ${formYear.value}`;
  if (currentUser && curMonthStr === mPart) {
    const decl = findDeclarationForCurrentUserMonth(curMonthStr);
    if (decl) applySavedDeclarationToForm(decl);
    syncLockState();
    const formSt = document.getElementById("formStatus");
    if (formSt) {
      formSt.className = "status err";
      formSt.textContent = `Prośba o odblokowanie dyspozycji na ${mPart} została odrzucona. Złożone dyspozycje pozostają zablokowane bez możliwości edycji.`;
    }
  }

  renderPlannerOverview();
  renderUnlockRequestsTab();
  await postApi({
    type: "unlock_rejected",
    pin: PLANNER_PIN,
    reqKey,
    aliasKeys: rejectedAliasKeys,
    personName,
    monthStr: mPart
  });

  const reqMsg = document.getElementById("requestsActionMsg");
  if (reqMsg) {
    reqMsg.className = "status warn";
    reqMsg.textContent = `Odrzucono prośbę o odblokowanie dla: ${personName} (${mPart}). Złożone dyspozycje pozostają zablokowane bez możliwości edycji.`;
  }
};

function renderPlannerOverview() {
  if (!isPlannerAuth) return;
  ensureUniqueNumbersAndSync();
  const mStr = document.getElementById("planMonthSelect").value;
  const { mIdx, yVal } = parseMonthYearStr(mStr);
  const days = new Date(yVal, mIdx + 1, 0).getDate();
  const list = Object.values(usersStore).sort((a, b) => a.nr - b.nr);

  let html = `<thead><tr><th>Nr</th><th>Imię i nazwisko</th><th>Funkcja</th><th>Preferencja zespołu</th><th>Liczba dyż.</th><th>Zablokowane / Odblokuj</th>`;
  for (let d = 1; d <= days; d++) html += `<th class="center">${d}</th>`;
  html += `</tr></thead><tbody>`;

  list.forEach(u => {
    const decl = findDeclarationForUserMonth(mStr, u);
    const det = decl ? (decl.dniSzczegoly || {}) : {};
    const role = sanitizeFunction((decl && decl.funkcja) || u.funkcja);
    const prefShort = decl
      ? (normalizeTeamPreference(decl.preferencjaZespolu) === "S"
          ? "Zespół S"
          : (normalizeTeamPreference(decl.preferencjaZespolu) === "P" ? "Zespół P" : "Oba zespoły"))
      : "—";
    const limitVal = decl && decl.liczbaDyzurow !== undefined ? decl.liczbaDyzurow : "—";
    const personKey = makeMonthPersonKey(mStr, u);
    const encKey = encodeURIComponent(personKey);
    const fullName = `${u.imie} ${u.nazwisko}`;
    const isGrantedOpen = isProposalUnlockedForMonthUser(mStr, u);
    const reqState = getLatestUnlockRequestStatusForMonthUser(mStr, u);
    const isLocked = !isGrantedOpen && Boolean(getActiveLockRecordForMonthUser(mStr, u) || decl);
    const hasReq = !isGrantedOpen && reqState === "pending";

    let actionCell = "";
    if (hasReq) {
      actionCell = `<span class="badge badge-req">Prośba zgłoszona</span>`;
    } else if (isLocked) {
      actionCell = `<button type="button" class="btn btn-outline btn-sm" onclick="requestUnlockProposal('${encKey}', '${escapeHtml(fullName.replace(/'/g, "\\'"))}', '${escapeHtml(mStr)}')">Poproś o odblokowanie</button>`;
    } else {
      actionCell = `<span class="badge badge-k">Edycja otwarta</span>`;
    }

    html += `<tr><td class="center"><strong>${escapeHtml(u.nr)}</strong></td><td><strong>${escapeHtml(fullName)}</strong></td><td>${escapeHtml(role)}</td><td class="center">${escapeHtml(prefShort)}</td><td class="center">${escapeHtml(limitVal)}</td><td>${actionCell}</td>`;
    for (let d = 1; d <= days; d++) {
      const shiftsArr = det[String(d)] || [];
      html += `<td class="center">${escapeHtml(shiftsArr.length ? shiftsArr.join("") : "-")}</td>`;
    }
    html += `</tr>`;
  });

  html += `</tbody>`;
  document.getElementById("monthlyAvailTable").innerHTML = html;
}

document.addEventListener("DOMContentLoaded", () => {
  const savedDarkMode = loadWithChainFallback(STORAGE_CHAINS.darkMode, "0") === "1";
  applyDarkMode(savedDarkMode);

  ["mousemove", "mousedown", "keydown", "scroll", "touchstart"].forEach(evtName => {
    document.addEventListener(evtName, () => {
      if (isPlannerAuth) resetPlannerIdleTimer();
    }, { passive: true });
  });

  window.addEventListener("pointerup", () => {
    if (isDraggingCalendar) {
      isDraggingCalendar = false;
      renderHoursSummary();
    }
  });
  window.addEventListener("pointercancel", () => {
    if (isDraggingCalendar) {
      isDraggingCalendar = false;
      renderHoursSummary();
    }
  });

  document.getElementById("darkModeToggle").addEventListener("change", (e) => {
    applyDarkMode(e.target.checked);
  });

  document.getElementById("openPlannerUnlockBarBtn").addEventListener("click", () => {
    if (!currentUser || !isAdminEmail(currentUser.email)) return;
    const bar = document.getElementById("plannerUnlockModalBar");
    bar.style.display = bar.style.display === "none" ? "flex" : "none";
    if (bar.style.display === "flex") {
      document.getElementById("plannerUnlockTopInput").focus();
    }
  });

  document.getElementById("cancelPlannerUnlockTopBtn").addEventListener("click", () => {
    document.getElementById("plannerUnlockModalBar").style.display = "none";
    document.getElementById("plannerUnlockTopInput").value = "";
  });

  document.getElementById("confirmPlannerUnlockTopBtn").addEventListener("click", async () => {
    const passVal = document.getElementById("plannerUnlockTopInput").value;
    const ok = await unlockPlannerMode(passVal);
    if (!ok) {
      alert("Błędne hasło Planisty / Administratora.");
    }
  });

  document.getElementById("plannerUnlockTopInput").addEventListener("keydown", async (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const passVal = document.getElementById("plannerUnlockTopInput").value;
      const ok = await unlockPlannerMode(passVal);
      if (!ok) {
        alert("Błędne hasło Planisty / Administratora.");
      }
    }
  });

  document.getElementById("lockPlannerNowBtn").addEventListener("click", () => {
    lockPlannerMode(false);
  });

  const formMonth = document.getElementById("formMonth");
  const formYear = document.getElementById("formYear");
  const indMonthFilter = document.getElementById("indMonthFilter");
  const indYearFilter = document.getElementById("indYearFilter");
  const hoursMonthDropdown = document.getElementById("hoursMonthDropdown");

  MONTHS.forEach((m, idx) => {
    formMonth.add(new Option(m, idx, false, idx === defM));
    indMonthFilter.add(new Option(m, idx, false, idx === defM));
  });
  for (let y = curY - 1; y <= curY + 2; y++) {
    formYear.add(new Option(y, y, false, y === defY));
    indYearFilter.add(new Option(y, y, false, y === defY));
  }

  initHoursMonthDropdown(`${MONTHS[curM]} ${curY}`);
  initRosterSelectors(`${MONTHS[defM]} ${defY}`);
  syncExecMonthDropdown(`${MONTHS[curM]} ${curY}`);

  document.getElementById("prevHoursMonthBtn").addEventListener("click", () => stepHoursMonth(-1));
  document.getElementById("nextHoursMonthBtn").addEventListener("click", () => stepHoursMonth(1));
  hoursMonthDropdown.addEventListener("change", () => {
    selectedCalendarDays.clear();
    selectedEntryIds.clear();
    renderHoursSummary();
  });

  document.getElementById("clearSelectedDaysBtn").addEventListener("click", () => {
    selectedCalendarDays.clear();
    renderHoursSummary();
  });

  document.getElementById("confShiftSystem").addEventListener("change", () => {
    renderRoleTeamChips();
  });

  document.getElementById("execMonthSelect").addEventListener("change", () => {
    renderExecutionEmployeePreview();
    document.getElementById("pdfExportChoiceTile").style.display = "none";
  });

  document.getElementById("execEmployeeSelect").addEventListener("change", () => {
    renderExecutionEmployeePreview();
    document.getElementById("pdfExportChoiceTile").style.display = "none";
  });

  document.getElementById("generateHoursPreviewBtn").addEventListener("click", () => {
    if (!isPlannerAuth) return;
    renderExecutionEmployeePreview();
    runAndDisplayExecutionValidation();
    const box = document.getElementById("execValidationResultBox");
    if (box && box.className.includes("ok")) {
      box.textContent = `✓ Wygenerowano podgląd godzin i zweryfikowano (${getPlannerExecutionMonth()}): brak duplikatów oraz zachowany limit obsady (rat/piel/kier: max 4/zmianę).`;
    }
  });

  document.getElementById("verifyExecutionRulesBtn").addEventListener("click", () => {
    if (!isPlannerAuth) return;
    runAndDisplayExecutionValidation();
    renderExecutionEmployeePreview();
  });

  document.getElementById("exportExecSpSheetBtn").addEventListener("click", () => {
    exportExecutionToSheetCsv();
  });

  document.getElementById("exportExecSpPdfBtn").addEventListener("click", () => {
    openPdfExportChoiceTile();
  });

  document.getElementById("closePdfChoiceTileBtn").addEventListener("click", () => {
    document.getElementById("pdfExportChoiceTile").style.display = "none";
  });

  document.getElementById("choiceSavePdfBtn").addEventListener("click", () => {
    if (!pendingPdfExportContext || !pendingPdfExportContext.pagesHtml) return;
    triggerExecutionPrintWithPages(pendingPdfExportContext.pagesHtml);
  });

  document.getElementById("choiceSendPdfWhatsappBtn").addEventListener("click", () => {
    const helperEl = document.getElementById("pdfWhatsappHelperStatus");
    if (!pendingPdfExportContext || !pendingPdfExportContext.singleEmployee) {
      if (helperEl) {
        helperEl.className = "status warn";
        helperEl.textContent = "Aby wysłać podsumowanie na WhatsApp, wybierz konkretnego pracownika z listy „Widok na żywo”.";
      }
      return;
    }
    if (!pendingPdfExportContext.waDigits) {
      if (helperEl) {
        helperEl.className = "status err";
        helperEl.textContent = `Brak poprawnego numeru telefonu dla pracownika #${pendingPdfExportContext.singleEmployee.nr} ${pendingPdfExportContext.singleEmployee.fullName}. Uzupełnij go w zakładce „9. Kontakty”.`;
      }
      return;
    }
    const msgText = buildWhatsAppExecutionSummary(
      pendingPdfExportContext.singleEmployee,
      pendingPdfExportContext.selectedMonth
    );
    const waUrl = `https://wa.me/${pendingPdfExportContext.waDigits}?text=${encodeURIComponent(msgText)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    if (helperEl) {
      helperEl.className = "status ok";
      helperEl.textContent = `Otwarto WhatsApp dla: #${pendingPdfExportContext.singleEmployee.nr} ${pendingPdfExportContext.singleEmployee.fullName} (${pendingPdfExportContext.rawPhone}).`;
    }
  });

  document.getElementById("rosterViewMonthSelect").addEventListener("change", () => {
    activeRosterSourceMode = "month";
    const approvedSel = document.getElementById("approvedRostersDropdown");
    if (approvedSel) approvedSel.value = "";
    document.getElementById("deleteRosterConfirmBox").style.display = "none";
    renderPublicRosterTab();
  });

  document.getElementById("approvedRostersDropdown").addEventListener("change", (e) => {
    if (e.target.value) {
      activeRosterSourceMode = "approved";
      const monthSel = document.getElementById("rosterViewMonthSelect");
      if (monthSel) monthSel.value = e.target.value;
    } else {
      activeRosterSourceMode = "month";
    }
    document.getElementById("deleteRosterConfirmBox").style.display = "none";
    renderPublicRosterTab();
  });

  document.getElementById("acceptRosterBtn").addEventListener("click", async () => {
    if (!isPlannerAuth) return;
    const mStr = getActiveRosterMonthKey();
    const { roster } = getRosterForContext("pub");
    if (!roster) return;
    roster.accepted = true;
    roster.acceptedAt = new Date().toLocaleString("pl-PL");
    rostersStore[mStr] = roster;
    persistAllStores();
    activeRosterSourceMode = "approved";
    initRosterSelectors(mStr);
    const approvedSel = document.getElementById("approvedRostersDropdown");
    if (approvedSel) approvedSel.value = mStr;
    renderPublicRosterTab();
    renderPlannerDrafts();
    await postApi({ type: "roster_save", pin: PLANNER_PIN, monthStr: mStr, roster });
    setStatusMessage("pub", "ok", `Grafik na miesiąc ${mStr} został zaakceptowany i zablokowany przed przypadkową edycją.`);
  });

  document.getElementById("unlockRosterBtn").addEventListener("click", async () => {
    if (!isPlannerAuth) return;
    const mStr = getActiveRosterMonthKey();
    const passInput = document.getElementById("unlockRosterPassInput");
    if (!verifyPlannerPassword(passInput.value)) {
      setStatusMessage("pub", "err", "Błędne hasło Planisty / Administratora. Nie odblokowano grafiku.");
      return;
    }
    const currentStored = normalizeRosterRecord(rostersStore[mStr], mStr);
    if (!currentStored) return;
    currentStored.accepted = false;
    rostersStore[mStr] = currentStored;
    persistAllStores();
    passInput.value = "";
    renderPublicRosterTab();
    renderPlannerDrafts();
    await postApi({ type: "roster_save", pin: PLANNER_PIN, monthStr: mStr, roster: currentStored });
    setStatusMessage("pub", "warn", `Odblokowano grafik na miesiąc ${mStr} do korekty. Po zakończeniu zmian kliknij „Zaakceptuj grafik”.`);
  });

  document.getElementById("openDeleteRosterPubBtn").addEventListener("click", () => {
    if (!isPlannerAuth) return;
    openDeleteRosterConfirm(getActiveRosterMonthKey(), "pub");
  });

  document.getElementById("openDeleteRosterPlanBtn").addEventListener("click", () => {
    if (!isPlannerAuth) return;
    openDeleteRosterConfirm(document.getElementById("planMonthSelect").value, "plan");
  });

  document.getElementById("cancelDeleteRosterBtn").addEventListener("click", () => {
    document.getElementById("deleteRosterConfirmBox").style.display = "none";
    document.getElementById("deleteRosterPassInput").value = "";
  });

  /* ==========================================================================
     USUŃ GRAFIK — TRWAŁE USUNIĘCIE Z PAMIĘCI ORAZ Z GOOGLE SHEETS
     ========================================================================== */
  document.getElementById("confirmDeleteRosterBtn").addEventListener("click", async () => {
    if (!isPlannerAuth) return;
    const passInp = document.getElementById("deleteRosterPassInput");
    const mStr = passInp.dataset.targetMonth || getActiveRosterMonthKey();
    const scope = passInp.dataset.targetScope || "pub";
    if (!verifyPlannerPassword(passInp.value)) {
      setStatusMessage(scope, "err", "Błędne hasło Planisty / Administratora. Grafik nie został usunięty.");
      return;
    }

    markRosterDeleted(mStr);
    delete rostersStore[mStr];
    persistAllStores();
    document.getElementById("deleteRosterConfirmBox").style.display = "none";
    passInp.value = "";
    activeRosterSourceMode = "month";
    initRosterSelectors(mStr);
    renderPublicRosterTab();
    renderPlannerDrafts();

    await postApi({
      type: "roster_delete",
      pin: PLANNER_PIN,
      monthStr: mStr
    });

    setStatusMessage(scope, "warn", `Trwale usunięto grafik z systemu oraz arkusza Google Sheets dla miesiąca ${mStr}.`);
    if (scope === "plan") {
      setStatusMessage("pub", "warn", `Trwale usunięto grafik z systemu oraz arkusza Google Sheets dla miesiąca ${mStr}.`);
    }
  });

  const tabLoginBtn = document.getElementById("tabLoginBtn");
  const tabRegisterBtn = document.getElementById("tabRegisterBtn");
  const loginBox = document.getElementById("loginBox");
  const registerBox = document.getElementById("registerBox");
  const authStatus = document.getElementById("authStatus");

  tabLoginBtn.addEventListener("click", () => {
    tabLoginBtn.classList.add("active");
    tabRegisterBtn.classList.remove("active");
    loginBox.style.display = "block";
    registerBox.style.display = "none";
    authStatus.className = "status";
  });

  tabRegisterBtn.addEventListener("click", async () => {
    tabRegisterBtn.classList.add("active");
    tabLoginBtn.classList.remove("active");
    loginBox.style.display = "none";
    registerBox.style.display = "block";
    authStatus.className = "status";
    await fetchRemoteUsers();
    refreshNextRegNr();
    updateRegisterDriverPermVisibility();
  });

  document.getElementById("regFunction").addEventListener("change", () => {
    updateRegisterDriverPermVisibility();
  });

  document.getElementById("regEmail").addEventListener("input", () => {
    refreshNextRegNr();
  });

  document.getElementById("doRegisterBtn").addEventListener("click", async () => {
    await fetchRemoteUsers();
    refreshNextRegNr();
    const imie = document.getElementById("regFirst").value.trim();
    const nazwisko = document.getElementById("regLast").value.trim();
    const email = document.getElementById("regEmail").value.trim().toLowerCase();
    const pass = document.getElementById("regPass").value.trim();
    const funkcja = sanitizeFunction(document.getElementById("regFunction").value);
    const driverPermChecked = document.getElementById("regDriverPermCheck").checked;

    if (!imie || !nazwisko || !email || pass.length < 4) {
      authStatus.className = "status err";
      authStatus.textContent = "Wypełnij imię, nazwisko, e-mail oraz hasło (min. 4 znaki).";
      return;
    }

    if (funkcja === "rat/piel/kier" && !driverPermChecked) {
      authStatus.className = "status err";
      authStatus.textContent = "Aby wybrać funkcję rat/piel/kier, zaznacz wymagane potwierdzenie uprawnień kierowcy uprzywilejowanego oraz egzaminu z biegłości językowej na Polu Ruchu Naziemnego.";
      return;
    }

    if (usersStore[email]) {
      authStatus.className = "status err";
      authStatus.textContent = "Konto dla tego adresu e-mail już istnieje. Użyj zakładki „Zaloguj się”.";
      return;
    }

    const nr = getFirstFreeNumber(email);
    const user = { nr, imie, nazwisko, email, pass, funkcja, phone: "", mustChangePass: false };
    clearDeletedMark(user);
    usersStore[email] = user;
    ensureUniqueNumbersAndSync();
    await postApi({ type: "register", ...user });
    await applySession(user);
  });

  document.getElementById("doLoginBtn").addEventListener("click", async () => {
    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const pass = document.getElementById("loginPass").value.trim();
    if (!email || !pass) {
      authStatus.className = "status err";
      authStatus.textContent = "Wpisz adres e-mail i hasło.";
      return;
    }

    await fetchRemoteUsers();
    const u = usersStore[email];
    if (!u) {
      authStatus.className = "status err";
      authStatus.textContent = "Nie znaleziono konta dla podanego e-maila. Kliknij „Utwórz konto (pierwszy raz)”.";
      return;
    }
    if (u.pass !== pass) {
      authStatus.className = "status err";
      authStatus.textContent = "Nieprawidłowe hasło.";
      return;
    }

    await applySession(u);
  });

  document.getElementById("forgotPassBtn").addEventListener("click", async () => {
    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    if (!email) {
      authStatus.className = "status err";
      authStatus.textContent = "Wpisz najpierw swój adres e-mail w polu logowania.";
      return;
    }
    await fetchRemoteUsers();
    if (!usersStore[email]) {
      authStatus.className = "status err";
      authStatus.textContent = "Nie znaleziono konta o podanym adresie e-mail.";
      return;
    }
    const tempPass = String(Math.floor(100000 + Math.random() * 900000));
    usersStore[email].pass = tempPass;
    usersStore[email].mustChangePass = true;
    ensureUniqueNumbersAndSync();
    await postApi({ type: "password_reset", email, tempPass, adminEmail: ADMIN_EMAIL });
    authStatus.className = "status ok";
    authStatus.textContent = `Wygenerowano nowe hasło tymczasowe: ${tempPass} — zaloguj się nim i zmień na własne.`;
  });

  document.getElementById("saveOwnPassBtn").addEventListener("click", async () => {
    const newPass = document.getElementById("ownNewPassInput").value.trim();
    const st = document.getElementById("ownPassStatus");
    if (newPass.length < 4) {
      st.className = "status err";
      st.textContent = "Nowe hasło musi mieć co najmniej 4 znaki.";
      return;
    }
    if (!currentUser || !usersStore[currentUser.email]) return;
    usersStore[currentUser.email].pass = newPass;
    usersStore[currentUser.email].mustChangePass = false;
    currentUser.pass = newPass;
    currentUser.mustChangePass = false;
    ensureUniqueNumbersAndSync();
    await postApi({ type: "register", ...usersStore[currentUser.email] });
    document.getElementById("changeStarterPassBox").style.display = "none";
    document.getElementById("ownNewPassInput").value = "";
    st.className = "status ok";
    st.textContent = "Hasło zostało zmienione na własne.";
  });

  document.getElementById("logoutBtn").addEventListener("click", () => {
    currentUser = null;
    isPlannerAuth = false;
    if (plannerIdleTimer) {
      clearTimeout(plannerIdleTimer);
      plannerIdleTimer = null;
    }
    ["balice_session_v17", "balice_session_v16", "balice_session_v15", "balice_session_v14", "balice_session_v13"].forEach(k => {
      localStorage.removeItem(k);
    });
    document.getElementById("mainApp").style.display = "none";
    document.getElementById("authScreen").style.display = "block";
    document.getElementById("logoutBtn").style.display = "none";
    document.getElementById("loggedUserRole").style.display = "none";
    document.getElementById("openPlannerUnlockBarBtn").style.display = "none";
    document.getElementById("lockPlannerNowBtn").style.display = "none";
    document.getElementById("plannerUnlockModalBar").style.display = "none";
    document.getElementById("loggedUserBadge").textContent = "Niezalogowany";
  });

  document.querySelectorAll(".tile-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (btn.classList.contains("admin-only-tile") && (!currentUser || !isAdminEmail(currentUser.email) || !isPlannerAuth)) {
        alert("Dostęp tylko dla odblokowanego Planisty / Administratora.");
        return;
      }
      document.querySelectorAll(".tile-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const targetId = btn.dataset.tab;
      document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
      document.getElementById(targetId).classList.add("active");

      if (targetId === "tab-form") {
        await fetchRemoteUsers();
        refreshEmployeeFormStateIfNeeded();
      }
      if (targetId === "tab-ind") {
        await fetchRemoteUsers();
        renderMyDeclarationsView();
      }
      if (targetId === "tab-hours") {
        await fetchRemoteUsers();
        initHoursMonthDropdown();
        renderHoursSummary();
      }
      if (targetId === "tab-roster") {
        await fetchRemoteUsers();
        renderPublicRosterTab();
      }
      if (targetId === "tab-planner" && isPlannerAuth) {
        await fetchRemoteUsers();
        renderPlannerOverview();
        renderPlannerDrafts();
      }
      if (targetId === "tab-perms" && isPlannerAuth) {
        await fetchRemoteUsers();
        renderPermsTable();
      }
      if (targetId === "tab-staff" && isPlannerAuth) {
        await fetchRemoteUsers();
        renderStaffTable();
      }
      if (targetId === "tab-requests" && isPlannerAuth) {
        await fetchRemoteUsers();
        renderUnlockRequestsTab();
      }
      if (targetId === "tab-phone-list") {
        await fetchRemoteUsers();
        renderPhoneListTable();
      }
    });
  });

  formMonth.addEventListener("change", () => {
    renderDays();
    refreshEmployeeFormStateIfNeeded();
  });
  formYear.addEventListener("change", () => {
    renderDays();
    refreshEmployeeFormStateIfNeeded();
  });
  document.getElementById("clearShiftsBtn").addEventListener("click", () => {
    if (document.getElementById("submitBtn").disabled) return;
    document.querySelectorAll(".shift-chip.selected").forEach(c => c.classList.remove("selected"));
    document.getElementById("selectedCounter").textContent = "0";
  });

  document.getElementById("requestUnlockMyDeclBtn").addEventListener("click", async () => {
    if (!currentUser) return;
    const mStr = `${MONTHS[formMonth.value]} ${formYear.value}`;
    const personKey = makeMonthPersonKey(mStr, currentUser);
    const fullName = `${currentUser.imie} ${currentUser.nazwisko}`;
    await window.requestUnlockProposal(encodeURIComponent(personKey), fullName, mStr);
  });

  document.getElementById("dutyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    const mStr = `${MONTHS[formMonth.value]} ${formYear.value}`;
    const isUnlocked = isProposalUnlockedForMonthUser(mStr, currentUser);
    if (!isUnlocked && getActiveLockRecordForMonthUser(mStr, currentUser)) {
      const st = document.getElementById("formStatus");
      st.className = "status err";
      st.textContent = "Propozycja dla tego miesiąca została już wysłana i zablokowana.";
      return;
    }

    const dutyCount = parseInt(document.getElementById("dutyCount").value, 10);
    const teamPref = normalizeTeamPreference(document.getElementById("teamPreference").value);
    const selectedChips = Array.from(document.querySelectorAll(".shift-chip.selected"));
    if (isNaN(dutyCount) || dutyCount < 0) {
      const st = document.getElementById("formStatus");
      st.className = "status err";
      st.textContent = "Podaj prawidłową liczbę dyżurów.";
      return;
    }

    const map = new Map();
    selectedChips.forEach(ch => {
      const d = ch.dataset.day;
      const s = ch.dataset.shift;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(s);
    });

    const details = {};
    const summaryParts = [];
    Array.from(map.keys()).sort((a, b) => Number(a) - Number(b)).forEach(d => {
      const arr = map.get(d);
      details[d] = arr;
      summaryParts.push(`${d}:${arr.join("+")}`);
    });

    // Zdejmujemy ewentualny wcześniejszy znacznik usunięcia (gdy pracownik wysyła ponownie po cofnięciu)
    unmarkDeclarationDeleted(mStr, currentUser.email, currentUser.imie, currentUser.nazwisko);

    const payload = {
      type: "declaration",
      dataWyslania: new Date().toLocaleString("pl-PL"),
      miesiac: mStr,
      nr: currentUser.nr,
      imie: currentUser.imie,
      nazwisko: currentUser.nazwisko,
      funkcja: sanitizeFunction(currentUser.funkcja),
      email: currentUser.email,
      liczbaDyzurow: dutyCount,
      preferencjaZespolu: teamPref,
      preferencjaZespoluOpis: getTeamPreferenceLabel(teamPref),
      wybraneZmiany: summaryParts.join(", "),
      dniSzczegoly: details
    };

    const declIdent = String(payload.email || `${payload.imie}_${payload.nazwisko}`).trim().toLowerCase();
    myDeclarations = myDeclarations.filter(d => {
      const dIdent = String(d.email || `${d.imie || ""}_${d.nazwisko || ""}`).trim().toLowerCase();
      return !(d.miesiac === mStr && dIdent === declIdent);
    });
    myDeclarations.push(payload);

    getAllMonthPersonKeys(mStr, currentUser).forEach(k => {
      if (unlockedGrants[k]) delete unlockedGrants[k];
      if (unlockRequests[k]) delete unlockRequests[k];
    });
    const primaryKey = makeMonthPersonKey(mStr, currentUser);
    submittedLocks[primaryKey] = { submittedAt: Date.now(), payload };
    persistAllStores();
    syncLockState();
    await postApi(payload);

    const st = document.getElementById("formStatus");
    st.className = "status ok";
    st.textContent = `✓ Wysłano i zablokowano propozycję na ${mStr} (${getTeamPreferenceLabel(teamPref)}). Masz 30s na ewentualne cofnięcie.`;
  });

  /* ==========================================================================
     COFNIJ WYSŁANIE PROPOZYCJI (30s) — TRWAŁE USUNIĘCIE Z GOOGLE SHEETS
     ========================================================================== */
  document.getElementById("undoSubmitBtn").addEventListener("click", async () => {
    if (!currentUser) return;
    const mStr = `${MONTHS[formMonth.value]} ${formYear.value}`;
    const activeLock = getActiveLockRecordForMonthUser(mStr, currentUser);
    if (!activeLock || (Date.now() - activeLock.rec.submittedAt) > UNDO_WINDOW_MS) return;

    markDeclarationDeleted(mStr, currentUser.email, currentUser.imie, currentUser.nazwisko);
    clearAllLocksForMonthUser(mStr, currentUser);
    myDeclarations = myDeclarations.filter(d => {
      const sameMonth = d.miesiac === mStr;
      const sameEmail = d.email && currentUser.email && d.email.toLowerCase() === currentUser.email.toLowerCase();
      const sameName = String(d.imie).toLowerCase() === String(currentUser.imie).toLowerCase() &&
                       String(d.nazwisko).toLowerCase() === String(currentUser.nazwisko).toLowerCase();
      return !(sameMonth && (sameEmail || sameName));
    });
    persistAllStores();
    syncLockState();

    await postApi({
      type: "declaration_delete",
      miesiac: mStr,
      email: currentUser.email,
      imie: currentUser.imie,
      nazwisko: currentUser.nazwisko
    });

    const st = document.getElementById("formStatus");
    st.className = "status warn";
    st.textContent = "Cofnięto wysłanie propozycji i trwale usunięto wpis z arkusza Google Sheets. Możesz poprawić dane i wysłać ponownie.";
  });

  function renderMyDeclarationsView() {
    if (!currentUser) return;
    const mIdx = parseInt(indMonthFilter.value, 10);
    const yVal = parseInt(indYearFilter.value, 10);
    const mStr = `${MONTHS[mIdx]} ${yVal}`;
    const decl = findDeclarationForCurrentUserMonth(mStr);
    const box = document.getElementById("indContent");
    box.style.display = "block";
    box.innerHTML = renderMyDeclarationsCalendarView(mIdx, yVal, mStr, decl);
  }

  document.getElementById("loadMyBtn").addEventListener("click", async () => {
    await fetchRemoteUsers();
    renderMyDeclarationsView();
  });
  indMonthFilter.addEventListener("change", renderMyDeclarationsView);
  indYearFilter.addEventListener("change", renderMyDeclarationsView);

  document.getElementById("indExportCsvBtn").addEventListener("click", () => {
    if (!currentUser) return;
    const mStr = `${MONTHS[indMonthFilter.value]} ${indYearFilter.value}`;
    const decl = findDeclarationForCurrentUserMonth(mStr);
    if (!decl) {
      alert(`Brak wysłanej dyspozycji dla miesiąca ${mStr}.`);
      return;
    }
    const sep = ";";
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const det = decl.dniSzczegoly || {};
    const daysSorted = Object.keys(det).sort((a, b) => Number(a) - Number(b));
    let csv = "\uFEFF" + ["Miesiąc", "Nr", "Imię", "Nazwisko", "Funkcja", "Liczba dyżurów", "Preferencja zespołu", "Dzień", "Zmiany"].map(q).join(sep) + "\n";
    if (!daysSorted.length) {
      csv += [mStr, decl.nr || currentUser.nr, decl.imie, decl.nazwisko, sanitizeFunction(decl.funkcja), decl.liczbaDyzurow || 0, getTeamPreferenceLabel(decl.preferencjaZespolu), "—", "—"].map(q).join(sep) + "\n";
    } else {
      daysSorted.forEach(d => {
        csv += [mStr, decl.nr || currentUser.nr, decl.imie, decl.nazwisko, sanitizeFunction(decl.funkcja), decl.liczbaDyzurow || 0, getTeamPreferenceLabel(decl.preferencjaZespolu), d, (det[d] || []).join("+")].map(q).join(sep) + "\n";
      });
    }
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Moje_Dyspozycje_${mStr.replace(/\s+/g, "_")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  document.getElementById("exportIcsBtn").addEventListener("click", () => {
    if (!currentUser) return;
    const mIdx = parseInt(indMonthFilter.value, 10);
    const yVal = parseInt(indYearFilter.value, 10);
    const mStr = `${MONTHS[mIdx]} ${yVal}`;
    const decl = findDeclarationForCurrentUserMonth(mStr);
    const det = decl ? (decl.dniSzczegoly || {}) : {};
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//MPL Balice//Dyspozycje//PL"
    ];
    Object.entries(det).forEach(([dayStr, arr]) => {
      if (!Array.isArray(arr)) return;
      const dNum = parseInt(dayStr, 10);
      arr.forEach(sCode => {
        const isNight = sCode === "N";
        const startDt = new Date(yVal, mIdx, dNum);
        const endDt = isNight ? new Date(yVal, mIdx, dNum + 1) : new Date(yVal, mIdx, dNum);
        lines.push("BEGIN:VEVENT");
        lines.push(`UID:decl-${yVal}${String(mIdx + 1).padStart(2, "0")}${String(dNum).padStart(2, "0")}-${sCode}@mplbalice.local`);
        lines.push(`DTSTART:${formatIcsLocalDateTime(startDt, isNight ? 19 : 7, 0)}`);
        lines.push(`DTEND:${formatIcsLocalDateTime(endDt, isNight ? 7 : 19, 0)}`);
        lines.push(`SUMMARY:Dyspozycja ${isNight ? "Noc" : "Dzień"} (${mStr})`);
        lines.push(`DESCRIPTION:Zgłoszona dyspozycja (${getTeamPreferenceLabel(decl && decl.preferencjaZespolu)})`);
        lines.push("END:VEVENT");
      });
    });
    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Moje_Dyspozycje_${mStr.replace(/\s+/g, "_")}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  document.getElementById("addConfirmBtn").addEventListener("click", async () => {
    if (!currentUser) return;
    const selectedMonth = getSelectedHoursMonth();
    const { mIdx, yVal } = parseMonthYearStr(selectedMonth);
    const daysArray = Array.from(selectedCalendarDays).sort((a, b) => a - b);
    const [sysMode, rangeStr] = document.getElementById("confShiftSystem").value.split("|");
    const chosenRoles = Array.from(selectedRoleChips);
    const allowedRoles = getAllowedRoleTeamsForUser();
    const st = document.getElementById("confStatus");

    if (!daysArray.length) {
      st.className = "status err";
      st.textContent = "Zaznacz w kalendarzu co najmniej jeden dzień miesiąca.";
      return;
    }

    if (!chosenRoles.length || chosenRoles.some(r => !allowedRoles.includes(r))) {
      st.className = "status err";
      st.textContent = "Wybierz poprawne Stanowisko / Zespół dla swojej funkcji.";
      return;
    }

    if (sysMode === "12" && chosenRoles.length !== 1) {
      st.className = "status err";
      st.textContent = "Dla dyżuru 12-godzinnego wybierz dokładnie 1 stanowisko.";
      return;
    }

    if (sysMode === "24" && (chosenRoles.length < 1 || chosenRoles.length > 2)) {
      st.className = "status err";
      st.textContent = "Dla dyżuru 24-godzinnego wybierz 1 stanowisko (24h) lub 2 stanowiska (po 12h).";
      return;
    }

    const uKey = getCurrentUserKey();
    const addedList = [];

    daysArray.forEach(day => {
      if (sysMode === "24" && chosenRoles.length === 2) {
        const [r1, r2] = chosenRoles;
        const hol12Day = calcHolidayHoursForEntry(yVal, mIdx, day, "12", "7:00-19:00", 12);
        const hol12Night = calcHolidayHoursForEntry(yVal, mIdx, day, "12", "19:00-7:00", 12);
        const item1 = {
          id: `conf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          userKey: uKey,
          miesiac: selectedMonth,
          imie: currentUser.imie,
          nazwisko: currentUser.nazwisko,
          dzien: day,
          systemGodzin: "12",
          godziny: "7:00-19:00",
          godzinLiczba: 12,
          godzinySwiateczne: hol12Day,
          stanowiskoZespol: r1
        };
        const item2 = {
          id: `conf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          userKey: uKey,
          miesiac: selectedMonth,
          imie: currentUser.imie,
          nazwisko: currentUser.nazwisko,
          dzien: day,
          systemGodzin: "12",
          godziny: "19:00-7:00",
          godzinLiczba: 12,
          godzinySwiateczne: hol12Night,
          stanowiskoZespol: r2
        };
        confirmations.push(item1, item2);
        addedList.push(item1, item2);
      } else {
        const hoursVal = sysMode === "24" ? 24 : 12;
        const rSingle = chosenRoles[0];
        const holHrs = calcHolidayHoursForEntry(yVal, mIdx, day, sysMode, rangeStr, hoursVal);
        const item = {
          id: `conf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          userKey: uKey,
          miesiac: selectedMonth,
          imie: currentUser.imie,
          nazwisko: currentUser.nazwisko,
          dzien: day,
          systemGodzin: sysMode,
          godziny: rangeStr,
          godzinLiczba: hoursVal,
          godzinySwiateczne: holHrs,
          stanowiskoZespol: rSingle
        };
        confirmations.push(item);
        addedList.push(item);
      }
    });

    persistAllStores();
    selectedCalendarDays.clear();
    renderHoursSummary();
    for (const item of addedList) {
      await postApi({ type: "confirmation", email: currentUser.email, ...item });
    }
    st.className = "status ok";
    st.textContent = `✓ Potwierdzono ${addedList.length} wpis(ów) w miesiącu ${selectedMonth}.`;
  });

  document.getElementById("approveAllRatesBtn").addEventListener("click", async () => {
    const selectedMonth = getSelectedHoursMonth();
    const rateInputs = document.querySelectorAll("input[data-rate-role]");
    rateInputs.forEach(inp => {
      const rt = inp.dataset.rateRole;
      const parsed = parseFloat(inp.value);
      const cleanVal = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      hourlyRates[getRateKey(selectedMonth, rt)] = cleanVal;
    });
    const holIncInputs = document.querySelectorAll("input[data-hol-inc-role]");
    holIncInputs.forEach(inp => {
      const rt = inp.dataset.holIncRole;
      const parsed = parseFloat(inp.value);
      const cleanVal = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      holidayRateIncreases[getRateKey(selectedMonth, rt)] = cleanVal;
    });
    persistAllStores();
    renderHoursSummary();
    const st = document.getElementById("confStatus");
    st.className = "status ok";
    st.textContent = `✓ Zatwierdzono stawki godzinowe oraz zwiększenia za święta dla miesiąca ${selectedMonth}.`;
    if (currentUser) {
      await postApi({
        type: "rates_approved",
        email: currentUser.email,
        miesiac: selectedMonth,
        rates: hourlyRates,
        holidayIncreases: holidayRateIncreases
      });
    }
  });

  document.getElementById("selectAllEntriesBtn").addEventListener("click", () => {
    const monthConfs = getUserMonthConfirmations(getSelectedHoursMonth());
    monthConfs.forEach(c => selectedEntryIds.add(c.id));
    renderHoursSummary();
  });

  document.getElementById("clearSelectedEntriesBtn").addEventListener("click", () => {
    selectedEntryIds.clear();
    renderHoursSummary();
  });

  /* ==========================================================================
     COFNIJ BŁĘDNY WPIS W LIŚCIE OBECNOŚCI — TRWAŁE USUNIĘCIE Z GOOGLE SHEETS
     ========================================================================== */
  document.getElementById("revertSelectedEntryBtn").addEventListener("click", async () => {
    if (!selectedEntryIds.size) return;
    const entriesToRemove = confirmations.filter(c => selectedEntryIds.has(c.id));
    const removedIds = entriesToRemove.map(c => c.id);

    removedIds.forEach(id => markConfirmationDeleted(id));
    confirmations = confirmations.filter(c => !selectedEntryIds.has(c.id));
    selectedEntryIds.clear();
    persistAllStores();
    renderHoursSummary();

    for (const removedEntry of entriesToRemove) {
      await postApi({
        type: "confirmation_delete",
        id: removedEntry.id,
        email: currentUser ? currentUser.email : "",
        imie: removedEntry.imie || (currentUser ? currentUser.imie : ""),
        nazwisko: removedEntry.nazwisko || (currentUser ? currentUser.nazwisko : ""),
        miesiac: removedEntry.miesiac || "",
        dzien: removedEntry.dzien || "",
        godziny: removedEntry.godziny || "",
        stanowiskoZespol: removedEntry.stanowiskoZespol || ""
      });
    }

    const st = document.getElementById("confStatus");
    st.className = "status warn";
    st.textContent = `Trwale cofnięto ${removedIds.length} błędny(ch) wpis(ów) i usunięto je z arkusza Google Sheets.`;
  });

  document.getElementById("syncSheetBtn").addEventListener("click", async () => {
    if (!isPlannerAuth) return;
    const ok = await fetchRemoteUsers();
    renderPlannerOverview();
    renderPlannerDrafts();
    renderUnlockRequestsTab();
    renderPlannerExecutionSection();
    const st = document.getElementById("unlockRequestStatus");
    st.className = ok ? "status ok" : "status warn";
    st.textContent = ok
      ? "Odświeżono propozycje, prośby i statusy odblokowania z Arkusza."
      : "Brak połączenia z Arkuszem lub brak nowych danych — wyświetlono dane lokalne.";
  });

  document.getElementById("changePlannerPassBtn").addEventListener("click", async () => {
    if (!isPlannerAuth) return;
    const newPin = document.getElementById("newPlannerPassInput").value.trim();
    const st = document.getElementById("unlockRequestStatus");
    if (newPin.length < 4) {
      st.className = "status err";
      st.textContent = "Nowe hasło planisty musi mieć co najmniej 4 znaki.";
      return;
    }
    PLANNER_PIN = newPin;
    writeChainValue(STORAGE_CHAINS.pin, PLANNER_PIN, false);
    if (usersStore[ADMIN_EMAIL]) {
      usersStore[ADMIN_EMAIL].pass = newPin;
      ensureUniqueNumbersAndSync();
      await postApi({ type: "register", ...usersStore[ADMIN_EMAIL] });
    }
    document.getElementById("newPlannerPassInput").value = "";
    st.className = "status ok";
    st.textContent = "Hasło planisty zostało zmienione.";
  });

  document.getElementById("genDraftSpBtn").addEventListener("click", async () => {
    if (!isPlannerAuth) return;
    const mStr = document.getElementById("planMonthSelect").value;
    unmarkRosterDeleted(mStr);
    const existing = normalizeRosterRecord(rostersStore[mStr], mStr);
    const generated = buildShiftAssignmentForMonth(mStr, "sp");
    const newRoster = {
      monthStr: mStr,
      spRows: generated.spRows,
      legendHtml: generated.legendHtml,
      accepted: existing ? Boolean(existing.accepted) : false,
      acceptedAt: existing ? existing.acceptedAt : null
    };
    rostersStore[mStr] = newRoster;
    persistAllStores();
    renderPlannerDrafts();
    initRosterSelectors(mStr);
    renderPublicRosterTab();
    await postApi({ type: "roster_save", pin: PLANNER_PIN, monthStr: mStr, roster: newRoster });
    setStatusMessage("plan", "ok", `Wygenerowano draft grafiku Zespół S / Zespół P dla miesiąca ${mStr} (z uwzględnieniem preferencji zespołów i maksymalnie 4 zmian z rzędu).`);
  });

  document.getElementById("addStaffBtn").addEventListener("click", async () => {
    if (!isPlannerAuth) return;
    await fetchRemoteUsers();
    const imie = document.getElementById("staffFirst").value.trim();
    const nazwisko = document.getElementById("staffLast").value.trim();
    const email = document.getElementById("staffEmail").value.trim().toLowerCase();
    const pass = document.getElementById("staffStarterPass").value.trim();
    const funkcja = sanitizeFunction(document.getElementById("staffFunc").value);
    const msg = document.getElementById("staffMsg");

    if (!imie || !nazwisko || !email || pass.length < 4) {
      msg.className = "status err";
      msg.textContent = "Wypełnij imię, nazwisko, e-mail oraz hasło startowe (min. 4 znaki).";
      return;
    }
    if (usersStore[email]) {
      msg.className = "status err";
      msg.textContent = "Pracownik z tym adresem e-mail już istnieje.";
      return;
    }

    const nr = getFirstFreeNumber(email);
    const newUser = { nr, imie, nazwisko, email, pass, funkcja, phone: "", mustChangePass: true };
    clearDeletedMark(newUser);
    usersStore[email] = newUser;
    ensureUniqueNumbersAndSync();
    await postApi({ type: "register", ...newUser });

    document.getElementById("staffFirst").value = "";
    document.getElementById("staffLast").value = "";
    document.getElementById("staffEmail").value = "";
    document.getElementById("staffStarterPass").value = "";

    renderStaffTable();
    renderPermsTable();
    renderPhoneListTable();
    renderPlannerExecutionSection();
    msg.className = "status ok";
    msg.textContent = `Dodano pracownika #${newUser.nr} ${imie} ${nazwisko} (${funkcja}) z hasłem startowym.`;
  });

  document.getElementById("sendInviteBtn").addEventListener("click", () => {
    if (!isPlannerAuth) return;
    const targetEmail = document.getElementById("inviteEmailInput").value.trim();
    const linkBox = document.getElementById("inviteGeneratedLink");
    const msg = document.getElementById("staffMsg");
    if (!targetEmail) {
      msg.className = "status err";
      msg.textContent = "Wpisz adres e-mail nowego pracownika.";
      return;
    }
    const baseUrl = window.location.href.split("#")[0];
    const inviteUrl = `${baseUrl}?invite=${encodeURIComponent(targetEmail)}`;
    const senderEmail = getSenderEmail();
    const subject = encodeURIComponent("Zaproszenie do systemu Dyżury i Grafik — MPL Balice");
    const body = encodeURIComponent(
      `Cześć,\n\nOtrzymujesz dostęp do systemu składania dyspozycji i podglądu grafików (MPL Balice).\n\nLink do systemu: ${inviteUrl}\n\nPlanista / Administrator: ${senderEmail}`
    );
    linkBox.innerHTML = `Link zaproszenia: <a href="${escapeHtml(inviteUrl)}" target="_blank">${escapeHtml(inviteUrl)}</a>`;
    window.location.href = `mailto:${encodeURIComponent(targetEmail)}?from=${encodeURIComponent(senderEmail)}&subject=${subject}&body=${body}`;
    msg.className = "status ok";
    msg.textContent = `Przygotowano zaproszenie e-mail dla ${targetEmail} (nadawca: ${senderEmail}).`;
  });

  document.getElementById("emailAllStaffBtn").addEventListener("click", () => {
    if (!isPlannerAuth) return;
    ensureUniqueNumbersAndSync();
    const recipients = Array.from(new Set(
      Object.values(usersStore)
        .map(u => String(u.email || "").trim().toLowerCase())
        .filter(Boolean)
    ));
    const msg = document.getElementById("phoneListMsg");
    if (!recipients.length) {
      msg.className = "status warn";
      msg.textContent = "Brak adresów e-mail na liście pracowników.";
      return;
    }
    const senderEmail = getSenderEmail();
    const subject = encodeURIComponent("Komunikat — Zespoły Zabezpieczenia Medycznego MPL Balice");
    const body = encodeURIComponent(`Dzień dobry,\n\nWiadomość od Planisty / Administratora (${senderEmail}).\n`);
    window.location.href = `mailto:${encodeURIComponent(senderEmail)}?bcc=${encodeURIComponent(recipients.join(","))}&subject=${subject}&body=${body}`;
    msg.className = "status ok";
    msg.textContent = `Otwarto program pocztowy dla ${recipients.length} pracowników (nadawca: ${senderEmail}).`;
  });

  document.getElementById("openDeleteSelectedStaffBtn").addEventListener("click", () => {
    if (!isPlannerAuth || !selectedStaffKeysForDelete.size) return;
    const selectedPeople = Array.from(selectedStaffKeysForDelete)
      .map(k => usersStore[k])
      .filter(Boolean);
    if (!selectedPeople.length) return;
    document.getElementById("deleteStaffSelectedSummary").innerHTML =
      "Wybrani pracownicy: " +
      selectedPeople.map(p => `<strong>#${escapeHtml(p.nr)} ${escapeHtml(p.imie)} ${escapeHtml(p.nazwisko)}</strong> (${escapeHtml(p.email)})`).join(", ");
    document.getElementById("deleteStaffConfirmBox").style.display = "block";
    document.getElementById("deleteStaffPinStep").style.display = "none";
    document.getElementById("deleteStaffPlannerPinInput").value = "";
  });

  document.getElementById("clearStaffSelectionBtn").addEventListener("click", () => {
    selectedStaffKeysForDelete.clear();
    renderStaffTable();
  });

  document.getElementById("confirmDeleteNoBtn").addEventListener("click", () => {
    document.getElementById("deleteStaffConfirmBox").style.display = "none";
    document.getElementById("deleteStaffPinStep").style.display = "none";
    document.getElementById("deleteStaffPlannerPinInput").value = "";
  });

  document.getElementById("confirmDeleteYesBtn").addEventListener("click", () => {
    if (!isPlannerAuth || !selectedStaffKeysForDelete.size) return;
    document.getElementById("deleteStaffPinStep").style.display = "block";
    document.getElementById("deleteStaffPlannerPinInput").focus();
  });

  /* ==========================================================================
     USUŃ PRACOWNIKA — TRWAŁE USUNIĘCIE Z GOOGLE SHEETS + CZYSZCZENIE POWIĄZAŃ
     ========================================================================== */
  document.getElementById("executeDeleteWithPinBtn").addEventListener("click", async () => {
    if (!isPlannerAuth || !selectedStaffKeysForDelete.size) return;
    const pinVal = document.getElementById("deleteStaffPlannerPinInput").value.trim();
    const msg = document.getElementById("staffMsg");
    if (!verifyPlannerPassword(pinVal)) {
      msg.className = "status err";
      msg.textContent = "Błędne hasło Planisty / Administratora. Pracownicy nie zostali usunięci.";
      return;
    }

    const removedNames = [];
    for (const key of Array.from(selectedStaffKeysForDelete)) {
      const person = usersStore[key];
      if (!person) continue;
      if (isAdminEmail(person.email)) {
        msg.className = "status err";
        msg.textContent = "Nie można usunąć konta Planisty / Administratora.";
        continue;
      }

      markPermanentlyDeleted(person);
      delete usersStore[key];

      const pEmail = String(person.email || "").trim().toLowerCase();
      const pNameKey = normalizeNameKey(person.imie, person.nazwisko);

      // Czyszczenie powiązanych deklaracji, blokad, próśb i potwierdzeń godzin
      myDeclarations.forEach(d => {
        if (
          (pEmail && String(d.email || "").toLowerCase() === pEmail) ||
          normalizeNameKey(d.imie, d.nazwisko) === pNameKey
        ) {
          markDeclarationDeleted(d.miesiac, d.email, d.imie, d.nazwisko);
        }
      });

      confirmations.forEach(c => {
        if (
          (pEmail && String(c.userKey || "").toLowerCase() === pEmail) ||
          normalizeNameKey(c.imie, c.nazwisko) === pNameKey
        ) {
          markConfirmationDeleted(c.id);
        }
      });

      Object.keys(unlockRequests).forEach(rKey => {
        if ((pEmail && rKey.toLowerCase().includes(pEmail)) || (pNameKey && rKey.toLowerCase().includes(pNameKey))) {
          delete unlockRequests[rKey];
        }
      });

      Object.keys(unlockedGrants).forEach(gKey => {
        if ((pEmail && gKey.toLowerCase().includes(pEmail)) || (pNameKey && gKey.toLowerCase().includes(pNameKey))) {
          delete unlockedGrants[gKey];
        }
      });

      removedNames.push(`#${person.nr} ${person.imie} ${person.nazwisko}`);

      await postApi({
        type: "delete_user",
        email: person.email,
        imie: person.imie,
        nazwisko: person.nazwisko,
        pin: PLANNER_PIN,
        cascadeDelete: true
      });
    }

    selectedStaffKeysForDelete.clear();
    ensureUniqueNumbersAndSync();
    document.getElementById("deleteStaffConfirmBox").style.display = "none";
    document.getElementById("deleteStaffPinStep").style.display = "none";
    document.getElementById("deleteStaffPlannerPinInput").value = "";
    renderStaffTable();
    renderPermsTable();
    renderPhoneListTable();
    renderPlannerOverview();
    renderUnlockRequestsTab();
    renderPlannerExecutionSection();

    if (removedNames.length) {
      msg.className = "status ok";
      msg.textContent = `Trwale usunięto pracowników z bazy i arkusza Google Sheets: ${removedNames.join(", ")}. Numery porządkowe pozostałych osób zostały zaktualizowane.`;
    }
  });

  document.getElementById("refreshStaffBtn").addEventListener("click", async () => {
    if (!isPlannerAuth) return;
    await fetchRemoteUsers();
    renderStaffTable();
    renderPermsTable();
    renderPhoneListTable();
    renderPlannerExecutionSection();
    const msg = document.getElementById("staffMsg");
    msg.className = "status ok";
    msg.textContent = "Odświeżono listę pracowników z Arkusza.";
  });

  document.getElementById("refreshPhoneListBtn").addEventListener("click", async () => {
    await fetchRemoteUsers();
    renderPhoneListTable();
    const msg = document.getElementById("phoneListMsg");
    msg.className = "status ok";
    msg.textContent = "Odświeżono listę kontaktów.";
  });

  const urlParams = new URLSearchParams(window.location.search);
  const invitedEmail = urlParams.get("invite");
  if (invitedEmail) {
    tabRegisterBtn.click();
    document.getElementById("regEmail").value = invitedEmail;
    refreshNextRegNr();
  }

  updateRegisterDriverPermVisibility();
  updateRequestsBadge();
  if (currentUser) {
    applySession(currentUser);
  }
});
