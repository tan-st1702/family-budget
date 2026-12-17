/* Тандем — семейный бюджет. Приложение без сборки и бэкенда: данные хранятся в localStorage. */
(function () {
  'use strict';

  // ───────────────────────────── Константы и утилиты ─────────────────────────────

  const STORAGE_KEY = 'tandem-budget-v1';
  const MAX_AMOUNT = 999999999999;
  const NBSP = '\u00A0';

  // Публичная конфигурация Supabase (publishable key можно хранить в клиенте).
  const CLOUD_CONFIG = {
    url: 'https://ctdorgcwlntcpwokdnzz.supabase.co',
    key: 'sb_publishable_Pg5x08Jv79Gh5UpMtE4kwQ_wUblATR2',
    table: 'budgets'
  };
  let cloud = null;
  if (window.supabase && CLOUD_CONFIG.url && CLOUD_CONFIG.key) {
    try {
      cloud = window.supabase.createClient(CLOUD_CONFIG.url, CLOUD_CONFIG.key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    } catch (err) {
      cloud = null;
    }
  }

  const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const MONTHS_TO = ['январю', 'февралю', 'марту', 'апрелю', 'маю', 'июню', 'июлю', 'августу', 'сентябрю', 'октябрю', 'ноябрю', 'декабрю'];
  const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const WEEKDAYS_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

  const EXPENSE_ICONS = ['home', 'zap', 'cart', 'heart', 'car', 'wifi', 'credit-card', 'coffee', 'plane', 'gift', 'book', 'dumbbell', 'paw', 'phone', 'music', 'shield', 'wallet', 'piggy'];
  const MAX_PARTS = 8;
  const ICON_TITLES = {
    home: 'Жильё', zap: 'Коммунальные услуги', cart: 'Продукты', heart: 'Здоровье', car: 'Транспорт', wifi: 'Связь и интернет',
    'credit-card': 'Кредиты', coffee: 'Кафе и развлечения', plane: 'Путешествия', gift: 'Подарки', book: 'Образование',
    dumbbell: 'Спорт', paw: 'Питомцы', phone: 'Телефон', music: 'Музыка', shield: 'Страхование', wallet: 'Другое', piggy: 'Накопления'
  };

  const VIEWS = {
    overview: { label: 'Обзор', title: 'Обзор бюджета', icon: 'overview' },
    income: { label: 'Доходы', title: 'Доходы семьи', icon: 'wallet' },
    expenses: { label: 'Статьи', title: 'Статьи расходов', icon: 'receipt' },
    calendar: { label: 'Календарь', title: 'Календарь платежей', icon: 'calendar' },
    savings: { label: 'Накопления', title: 'Накопления', icon: 'piggy' }
  };
  const NAV_ITEMS = [
    { view: 'overview', label: 'Обзор', icon: 'overview' },
    { view: 'income', label: 'Доходы', icon: 'wallet' },
    { view: 'expenses', label: 'Статьи', icon: 'receipt' },
    { view: 'calendar', label: 'Календарь', icon: 'calendar' },
    { view: 'savings', label: 'Накопления', icon: 'piggy' }
  ];

  const nf = new Intl.NumberFormat('ru-RU');

  function pad2(n) { return String(n).padStart(2, '0'); }
  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function plural(n, forms) {
    const abs = Math.abs(Math.round(n));
    const mod10 = abs % 10;
    const mod100 = abs % 100;
    if (mod10 === 1 && mod100 !== 11) return forms[0];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
    return forms[2];
  }
  function pluralMonths(n) { return plural(n, ['месяц', 'месяца', 'месяцев']); }
  function pluralDays(n) { return plural(n, ['день', 'дня', 'дней']); }
  function fmt(n) {
    const v = Math.round(Number(n) || 0);
    return nf.format(v);
  }
  function money(n) {
    const v = Math.round(Number(n) || 0);
    return (v < 0 ? '−' : '') + nf.format(Math.abs(v)) + NBSP + '₽';
  }
  function signedMoney(n) {
    const v = Math.round(Number(n) || 0);
    return (v > 0 ? '+' : '') + money(v);
  }
  function parseMoney(value) {
    const digits = String(value == null ? '' : value).replace(/\D/g, '').slice(0, 12);
    return digits ? Math.min(parseInt(digits, 10), MAX_AMOUNT) : 0;
  }
  function formatAxis(n) {
    const v = Math.max(0, Number(n) || 0);
    if (v >= 1000000) {
      const val = Math.round(v / 100000) / 10;
      return String(val).replace('.', ',') + ' млн';
    }
    if (v >= 1000) return Math.round(v / 1000) + ' тыс.';
    return String(Math.round(v));
  }
  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7);
  }
  function clampAmount(value) {
    const n = Number(value);
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(Math.round(n), MAX_AMOUNT);
  }
  function clampHorizon(value) {
    const n = Math.round(Number(value));
    if (!isFinite(n) || n < 1) return 12;
    return clamp(n, 1, 60);
  }

  // ───────────────────────────── Даты ─────────────────────────────

  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function dateKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseDateKey(key) {
    const parts = String(key).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  function daysInMonth(year, monthIndex) { return new Date(year, monthIndex + 1, 0).getDate(); }
  function currentYm() { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
  function parseYm(ym) {
    const parts = String(ym).split('-').map(Number);
    return { year: parts[0], monthIndex: parts[1] - 1 };
  }
  function ymFromDate(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
  function addMonthsYm(ym, delta) {
    const p = parseYm(ym);
    const d = new Date(p.year, p.monthIndex + delta, 1);
    return ymFromDate(d);
  }
  function ymLabel(ym) {
    const p = parseYm(ym);
    return MONTHS_NOM[p.monthIndex] + ' ' + p.year;
  }
  function ymLabelShort(ym) {
    const p = parseYm(ym);
    return MONTHS_SHORT[p.monthIndex].charAt(0).toUpperCase() + MONTHS_SHORT[p.monthIndex].slice(1) + ' ' + p.year;
  }
  function ymPrepositional(ym) {
    const p = parseYm(ym);
    return MONTHS_TO[p.monthIndex] + ' ' + p.year;
  }
  function formatDayMonth(d) { return d.getDate() + ' ' + MONTHS_GEN[d.getMonth()]; }
  function formatDayMonthShort(d) { return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()]; }
  function formatCycleRange(year, monthIndex) {
    const s = new Date(year, monthIndex, 10);
    const e = new Date(year, monthIndex + 1, 9);
    const startYear = s.getFullYear() !== e.getFullYear() ? ' ' + s.getFullYear() : '';
    return s.getDate() + ' ' + MONTHS_GEN[s.getMonth()] + startYear + ' — ' + e.getDate() + ' ' + MONTHS_GEN[e.getMonth()] + ' ' + e.getFullYear();
  }
  function formatCycleRangeShort(year, monthIndex) {
    const s = new Date(year, monthIndex, 10);
    const e = new Date(year, monthIndex + 1, 9);
    return s.getDate() + ' ' + MONTHS_SHORT[s.getMonth()] + ' — ' + e.getDate() + ' ' + MONTHS_SHORT[e.getMonth()];
  }
  function formatPeriodDates(index, year, monthIndex) {
    const nextMonth = (monthIndex + 1) % 12;
    if (index === 1) return '10–24 ' + MONTHS_GEN[monthIndex];
    return '25 ' + MONTHS_GEN[monthIndex] + ' — 9 ' + MONTHS_GEN[nextMonth];
  }
  function formatPartDates(parts) {
    if (!parts || !parts.length) return '';
    const first = parts[0].date;
    const sameMonth = parts.every(function (p) { return p.date.getMonth() === first.getMonth() && p.date.getFullYear() === first.getFullYear(); });
    if (sameMonth) return parts.map(function (p) { return p.date.getDate(); }).join(', ') + ' ' + MONTHS_SHORT[first.getMonth()];
    return parts.map(function (p) { return formatDayMonthShort(p.date); }).join(', ');
  }
  function partsScheduleText(parts) {
    if (!parts || !parts.length) return '';
    return parts.map(function (p) {
      return formatDayMonthShort(p.date) + ' · ' + (p.period === 1 ? '10–24' : '25–9');
    }).join(' / ');
  }
  function todayLabel() {
    const d = new Date();
    return d.getDate() + ' ' + MONTHS_GEN[d.getMonth()] + ', ' + WEEKDAYS_FULL[d.getDay()];
  }
  function getPeriodForDay(day) { return day >= 10 && day <= 24 ? 1 : 2; }
  function getItemDate(year, monthIndex, dueDay) {
    if (dueDay >= 10) {
      return new Date(year, monthIndex, Math.min(dueDay, daysInMonth(year, monthIndex)));
    }
    return new Date(year, monthIndex + 1, Math.min(dueDay, daysInMonth(year, monthIndex + 1)));
  }

  // ───────────────────────────── Состояние и демо-данные ─────────────────────────────

  function demoState(ym) {
    return {
      version: 2,
      members: [
        { id: 'm1', name: 'Анна', salary: 80000, advance: 60000 },
        { id: 'm2', name: 'Иван', salary: 60000, advance: 40000 }
      ],
      expenses: [
        { id: 'exp-mortgage', name: 'Ипотека', amount: 52000, share1: 30000, dueDay: 20, icon: 'home' },
        { id: 'exp-utilities', name: 'ЖКУ', amount: 14000, share1: 8000, dueDay: 15, icon: 'zap' },
        { id: 'exp-food', name: 'Продукты', amount: 38000, share1: 22000, dueDay: 12, icon: 'cart' },
        { id: 'exp-health', name: 'Здоровье', amount: 8000, share1: 5000, dueDay: 10, icon: 'heart' },
        { id: 'exp-transport', name: 'Транспорт', amount: 14000, share1: 8000, dueDay: 25, icon: 'car' },
        { id: 'exp-credit', name: 'Кредит на авто', amount: 16500, share1: 10000, dueDay: 26, icon: 'credit-card' },
        { id: 'exp-internet', name: 'Связь и интернет', amount: 2400, share1: 1400, dueDay: 27, icon: 'wifi' },
        { id: 'exp-fun', name: 'Кафе и развлечения', amount: 10000, share1: 6000, dueDay: 28, icon: 'coffee' }
      ],
      savingsItem: { id: 'savings', name: 'Накопления', amount: 25000, share1: 15000, dueDay: 25, icon: 'piggy' },
      savings: { goalName: 'Подушка безопасности', initial: 180000, target: 500000, horizon: 12 },
      ui: { month: ym || currentYm() }
    };
  }

  function emptyState(ym) {
    return {
      version: 2,
      members: [
        { id: 'm1', name: 'Член 1', salary: 0, advance: 0 },
        { id: 'm2', name: 'Член 2', salary: 0, advance: 0 }
      ],
      expenses: [],
      savingsItem: { id: 'savings', name: 'Накопления', amount: 0, share1: 0, dueDay: 25, icon: 'piggy' },
      savings: { goalName: 'Моя цель', initial: 0, target: 0, horizon: 12 },
      ui: { month: ym || currentYm() }
    };
  }

  function normalizeItem(raw, kind) {
    if (!raw || typeof raw !== 'object') {
      if (kind === 'savings') return { id: 'savings', name: 'Накопления', amount: 0, share1: 0, dueDay: 25, icon: 'piggy', parts: [{ day: 25, amount: 0 }] };
      return null;
    }
    const amount = clampAmount(raw.amount);
    const share1 = Math.min(clampAmount(raw.share1), amount);
    let dueDay = Math.round(Number(raw.dueDay));
    if (!(dueDay >= 1 && dueDay <= 31)) dueDay = kind === 'savings' ? 25 : 15;
    const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
    const name = (rawName || (kind === 'savings' ? 'Накопления' : 'Статья')).slice(0, 40);
    const iconName = typeof raw.icon === 'string' && window.ICON_PATHS[raw.icon] ? raw.icon : (kind === 'savings' ? 'piggy' : 'wallet');
    const id = kind === 'savings' ? 'savings' : (typeof raw.id === 'string' && raw.id ? raw.id : uid('exp'));
    let parts = [];
    if (Array.isArray(raw.parts)) {
      parts = raw.parts.slice(0, 8).map(function (p) {
        let day = Math.round(Number(p && p.day));
        if (!(day >= 1 && day <= 31)) day = dueDay;
        return { day: day, amount: clampAmount(p && p.amount) };
      }).filter(function (p) { return p.amount > 0; });
    }
    if (!parts.length) parts = [{ day: dueDay, amount: amount }];
    const partsSum = parts.reduce(function (sum, p) { return sum + p.amount; }, 0);
    if (amount <= 0) parts = [{ day: parts[0] ? parts[0].day : dueDay, amount: 0 }];
    else if (partsSum !== amount) parts = [{ day: dueDay, amount: amount }];
    return { id: id, name: name, amount: amount, share1: share1, dueDay: parts[0].day, icon: iconName, parts: parts };
  }

  function normalizeState(raw) {
    const base = demoState(currentYm());
    const rawMembers = Array.isArray(raw.members) ? raw.members : [];
    const members = [0, 1].map(function (i) {
      const src = rawMembers[i] && typeof rawMembers[i] === 'object' ? rawMembers[i] : {};
      const rawName = typeof src.name === 'string' ? src.name.trim() : '';
      let salary;
      let advance;
      if (src.salary != null || src.advance != null) {
        salary = clampAmount(src.salary);
        advance = clampAmount(src.advance);
      } else {
        const total = clampAmount(src.income);
        advance = Math.floor(total / 2);
        salary = total - advance;
      }
      return {
        id: i === 0 ? 'm1' : 'm2',
        name: (rawName || base.members[i].name).slice(0, 24),
        salary: salary,
        advance: advance
      };
    });
    const rawExpenses = Array.isArray(raw.expenses) ? raw.expenses : [];
    const expenses = rawExpenses.slice(0, 60).map(function (item) { return normalizeItem(item, 'expense'); }).filter(Boolean);
    const rawSavingsItem = raw.savingsItem && typeof raw.savingsItem === 'object' ? raw.savingsItem : {};
    const savingsItem = normalizeItem(Object.assign({}, rawSavingsItem, { id: 'savings' }), 'savings');
    const rs = raw.savings && typeof raw.savings === 'object' ? raw.savings : {};
    const rawGoal = typeof rs.goalName === 'string' ? rs.goalName.trim() : '';
    const savings = {
      goalName: (rawGoal || 'Моя цель').slice(0, 48),
      initial: clampAmount(rs.initial),
      target: clampAmount(rs.target),
      horizon: clampHorizon(rs.horizon)
    };
    let ym = currentYm();
    if (raw.ui && typeof raw.ui.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.ui.month)) ym = raw.ui.month;
    return { version: 2, members: members, expenses: expenses, savingsItem: savingsItem, savings: savings, ui: { month: ym } };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return normalizeState(demoState(currentYm()));
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return normalizeState(demoState(currentYm()));
      return normalizeState(parsed);
    } catch (err) {
      return normalizeState(demoState(currentYm()));
    }
  }

  let state = loadState();
  let currentView = 'overview';
  let selectedDayKey = null;
  let modal = null;
  let expenseDraft = null;

  let cloudUser = null;
  let cloudFamily = null;
  let cloudLoadedUserId = null;
  let cloudLoadingUserId = null;
  let cloudRowReady = false;
  let lastCloudUpdatedAt = null;
  let cloudSaveTimer = null;
  let cloudSyncing = false;
  let cloudSaveAgain = false;
  let cloudFetching = false;
  let cloudUploading = false;
  let authBusy = false;
  let familyBusy = false;
  let lastCloudFocusSync = 0;
  let cloudStatus = { state: 'signed-out', message: '' };

  function saveState(opts) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast('Не удалось сохранить данные в браузере', 'error');
    }
    if (!(opts && opts.skipCloud)) scheduleCloudSave();
  }

  function displayName(index) {
    const m = state.members[index];
    return m && m.name.trim() ? m.name.trim() : 'Член ' + (index + 1);
  }
  function memberTotal(m) { return clampAmount(m && m.salary) + clampAmount(m && m.advance); }
  function memberIncome(index) { return memberTotal(state.members[index]); }
  function memberInitials(index) { return initials(displayName(index)); }

  // ───────────────────────────── Расчёты ─────────────────────────────

  function getCycleData(s) {
    const ym = s.ui.month;
    const p = parseYm(ym);
    const year = p.year;
    const monthIndex = p.monthIndex;
    const nextDate = new Date(year, monthIndex + 1, 1);
    const nextYear = nextDate.getFullYear();
    const nextMonth = nextDate.getMonth();
    const cycleStart = new Date(year, monthIndex, 10);
    const cycleEnd = new Date(nextYear, nextMonth, 9);
    const p1Start = new Date(year, monthIndex, 10);
    const p1End = new Date(year, monthIndex, 24);
    const p2Start = new Date(year, monthIndex, 25);
    const p2End = new Date(nextYear, nextMonth, 9);
    const totalDays = Math.round((cycleEnd - cycleStart) / 86400000) + 1;

    const eventsByDate = {};
    function addEvent(ev) {
      if (!eventsByDate[ev.dateKey]) eventsByDate[ev.dateKey] = [];
      eventsByDate[ev.dateKey].push(ev);
    }

    const incomeEvents = [];
    s.members.forEach(function (m, idx) {
      [
        { paymentKind: 'salary', label: 'Зарплата', day: 10, period: 1, amount: clampAmount(m.salary) },
        { paymentKind: 'advance', label: 'Аванс', day: 25, period: 2, amount: clampAmount(m.advance) }
      ].forEach(function (payout) {
        if (payout.amount <= 0) return;
        const date = new Date(year, monthIndex, payout.day);
        incomeEvents.push({
          type: 'income', paymentKind: payout.paymentKind, label: payout.label,
          memberIndex: idx, memberId: m.id, name: displayName(idx), amount: payout.amount,
          payday: payout.day, period: payout.period, date: date, dateKey: dateKey(date)
        });
      });
    });
    incomeEvents.forEach(addEvent);

    function makeLogicalEntry(item, kind) {
      const partsInput = Array.isArray(item.parts) && item.parts.length ? item.parts : [{ day: item.dueDay, amount: item.amount }];
      const totalAmount = item.amount;
      const totalShare1 = Math.min(item.share1, totalAmount);
      let allocatedShare1 = 0;
      let remainingAfter = totalAmount;
      const partEntries = partsInput.map(function (part, idx) {
        const amount = clampAmount(part.amount);
        remainingAfter -= amount;
        const minShare = Math.max(0, totalShare1 - allocatedShare1 - Math.max(0, remainingAfter));
        const maxShare = Math.min(amount, totalShare1 - allocatedShare1);
        const rawShare = totalAmount > 0 ? Math.round(amount * totalShare1 / totalAmount) : 0;
        const share1 = idx === partsInput.length - 1
          ? clamp(totalShare1 - allocatedShare1, minShare, maxShare)
          : clamp(rawShare, minShare, maxShare);
        allocatedShare1 += share1;
        const day = part.day;
        const date = getItemDate(year, monthIndex, day);
        return {
          type: 'item', kind: kind, id: item.id, name: item.name, icon: item.icon,
          amount: amount, share1: share1, share2: amount - share1, day: day, dueDay: day,
          period: getPeriodForDay(day), date: date, dateKey: dateKey(date),
          partIndex: idx, partsCount: partsInput.length, itemTotal: totalAmount
        };
      });
      return {
        type: 'item', kind: kind, id: item.id, name: item.name, icon: item.icon,
        amount: totalAmount, share1: totalShare1, share2: totalAmount - totalShare1,
        parts: partEntries, dueDay: partEntries[0].day
      };
    }

    const regularEntries = s.expenses.map(function (item) { return makeLogicalEntry(item, 'expense'); });
    const savingsEntry = makeLogicalEntry(s.savingsItem, 'savings');
    const allEntries = [];
    regularEntries.forEach(function (item) { item.parts.forEach(function (part) { allEntries.push(part); }); });
    savingsEntry.parts.forEach(function (part) { allEntries.push(part); });
    allEntries.forEach(function (en) { if (en.amount > 0) addEvent(en); });

    const periods = {
      1: { index: 1, incomeEvents: [], entries: [], incomeByMember: [0, 0], incomeTotal: 0, expensesTotal: 0, savingsTotal: 0, obligationsByMember: [0, 0], obligationsTotal: 0, opening: 0, closing: 0, available: 0 },
      2: { index: 2, incomeEvents: [], entries: [], incomeByMember: [0, 0], incomeTotal: 0, expensesTotal: 0, savingsTotal: 0, obligationsByMember: [0, 0], obligationsTotal: 0, opening: 0, closing: 0, available: 0 }
    };
    incomeEvents.forEach(function (ev) {
      const per = periods[ev.period];
      per.incomeEvents.push(ev);
      per.incomeByMember[ev.memberIndex] += ev.amount;
      per.incomeTotal += ev.amount;
    });
    allEntries.forEach(function (en) {
      const per = periods[en.period];
      per.entries.push(en);
      if (en.kind === 'savings') per.savingsTotal += en.amount;
      else per.expensesTotal += en.amount;
      per.obligationsByMember[0] += en.share1;
      per.obligationsByMember[1] += en.share2;
      per.obligationsTotal += en.amount;
    });
    periods[1].opening = 0;
    periods[1].closing = periods[1].incomeTotal - periods[1].obligationsTotal;
    periods[1].available = periods[1].incomeTotal;
    periods[2].opening = periods[1].closing;
    periods[2].closing = periods[2].opening + periods[2].incomeTotal - periods[2].obligationsTotal;
    periods[2].available = periods[2].opening + periods[2].incomeTotal;

    const income1 = memberTotal(s.members[0]);
    const income2 = memberTotal(s.members[1]);
    const incomeTotal = income1 + income2;
    const expenseTotal = regularEntries.reduce(function (sum, en) { return sum + en.amount; }, 0);
    const savingsTotal = savingsEntry.amount;
    const obligationsTotal = expenseTotal + savingsTotal;
    const sharesExpense1 = regularEntries.reduce(function (sum, en) { return sum + en.share1; }, 0);
    const sharesExpense2 = regularEntries.reduce(function (sum, en) { return sum + en.share2; }, 0);
    const sharesSavings1 = savingsEntry.share1;
    const sharesSavings2 = savingsEntry.share2;
    const shares1 = sharesExpense1 + sharesSavings1;
    const shares2 = sharesExpense2 + sharesSavings2;
    const personal1 = income1 - shares1;
    const personal2 = income2 - shares2;
    const personalTotal = personal1 + personal2;

    return {
      ym: ym, year: year, monthIndex: monthIndex, nextYear: nextYear, nextMonthIndex: nextMonth,
      cycleStart: cycleStart, cycleEnd: cycleEnd, p1Start: p1Start, p1End: p1End, p2Start: p2Start, p2End: p2End, totalDays: totalDays,
      incomeEvents: incomeEvents, eventsByDate: eventsByDate, regularEntries: regularEntries, savingsEntry: savingsEntry, allEntries: allEntries,
      income1: income1, income2: income2, incomeTotal: incomeTotal,
      expenseTotal: expenseTotal, savingsTotal: savingsTotal, obligationsTotal: obligationsTotal,
      sharesExpense1: sharesExpense1, sharesExpense2: sharesExpense2, sharesSavings1: sharesSavings1, sharesSavings2: sharesSavings2,
      shares1: shares1, shares2: shares2, personal1: personal1, personal2: personal2, personalTotal: personalTotal,
      periods: periods
    };
  }

  function getAllocation(calc) {
    const rest = Math.max(0, calc.personalTotal);
    const base = Math.max(calc.incomeTotal, calc.expenseTotal + calc.savingsTotal + rest);
    const expenseRaw = base > 0 ? calc.expenseTotal / base * 100 : 0;
    const savingsRaw = base > 0 ? calc.savingsTotal / base * 100 : 0;
    const personalRaw = base > 0 ? rest / base * 100 : 0;
    return { base: base, rest: rest, expenseRaw: expenseRaw, savingsRaw: savingsRaw, personalRaw: personalRaw };
  }

  function getForecast(calc) {
    const sv = state.savings;
    const H = sv.horizon;
    const monthly = calc.savingsTotal;
    const initial = sv.initial;
    const target = sv.target;
    const projected = initial + monthly * H;
    const contribution = monthly * H;
    const projectedMonth = addMonthsYm(calc.ym, H);
    let goalMonths = null;
    if (target > initial && monthly > 0) goalMonths = Math.ceil((target - initial) / monthly);
    let status;
    if (target <= 0) {
      status = { tone: 'neutral', icon: 'target', text: 'Укажите сумму цели, чтобы увидеть срок её достижения.' };
    } else if (initial >= target) {
      status = { tone: 'ok', icon: 'check', text: 'Цель уже достигнута — можно увеличить её сумму.' };
    } else if (monthly <= 0) {
      status = { tone: 'neutral', icon: 'info', text: 'Укажите ежемесячный взнос в статье накоплений, чтобы рассчитать срок.' };
    } else if (projected > target) {
      status = { tone: 'ok', icon: 'check', text: 'Цель будет достигнута. Сверх цели — ' + money(projected - target) + '.' };
    } else if (projected === target) {
      status = { tone: 'ok', icon: 'check', text: 'Цель будет достигнута ровно за выбранный срок.' };
    } else {
      const goalYm = addMonthsYm(calc.ym, goalMonths);
      status = {
        tone: 'wait', icon: 'clock',
        text: 'До цели останется ' + money(target - projected) + '. При взносе ' + money(monthly) + ' в месяц цель будет достигнута через ' + goalMonths + ' ' + pluralMonths(goalMonths) + ' — к ' + ymPrepositional(goalYm) + '.'
      };
    }
    return { H: H, monthly: monthly, initial: initial, target: target, projected: projected, contribution: contribution, projectedMonth: projectedMonth, goalMonths: goalMonths, status: status };
  }

  // ───────────────────────────── Общие шаблоны ─────────────────────────────

  function logoSVG() {
    return '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="12" cy="16" r="6.2" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="20" cy="16" r="6.2" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
  }

  function pageHead(opts) {
    return '<div class="page-head">' +
      '<div class="page-head-main">' +
      (opts.eyebrow ? '<div class="page-eyebrow">' + opts.eyebrow + '</div>' : '') +
      '<h1 class="page-title">' + opts.title + '</h1>' +
      (opts.desc ? '<p class="page-desc">' + opts.desc + '</p>' : '') +
      '</div>' +
      (opts.actions ? '<div class="page-actions">' + opts.actions + '</div>' : '') +
      '</div>';
  }

  function monthSwitcherHTML(calc, compact) {
    const label = compact ? ymLabelShort(calc.ym) : ymLabel(calc.ym);
    return '<div class="month-switch' + (compact ? ' month-switch--compact' : '') + '" role="group" aria-label="Выбор месяца">' +
      '<button type="button" class="icon-btn" data-action="prev-month" aria-label="Предыдущий месяц" title="Предыдущий месяц">' + icon('chevron-left') + '</button>' +
      '<span class="month-label" aria-live="polite">' + label + '</span>' +
      '<button type="button" class="icon-btn" data-action="next-month" aria-label="Следующий месяц" title="Следующий месяц">' + icon('chevron-right') + '</button>' +
      '<button type="button" class="month-today" data-action="go-today" title="Перейти к текущему месяцу">Сегодня</button>' +
      '</div>';
  }

  function renderSidebar(calc) {
    const navHTML = NAV_ITEMS.map(function (item) {
      const active = item.view === currentView;
      const count = item.view === 'expenses' && state.expenses.length ? '<span class="nav-count">' + state.expenses.length + '</span>' : '';
      return '<button type="button" class="nav-item' + (active ? ' is-active' : '') + '" data-action="navigate" data-view="' + item.view + '"' + (active ? ' aria-current="page"' : '') + '>' +
        '<span class="nav-icon">' + icon(item.icon) + '</span><span>' + item.label + '</span>' + count + '</button>';
    }).join('');
    return '<aside class="sidebar">' +
      '<button type="button" class="brand" data-action="navigate" data-view="overview" aria-label="Тандем — на главную">' +
      '<span class="brand-mark">' + logoSVG() + '</span>' +
      '<span class="brand-text"><span class="brand-name">Тандем</span><span class="brand-sub">семейный бюджет</span></span>' +
      '</button>' +
      '<div class="nav-label">Планирование</div>' +
      '<nav class="side-nav" aria-label="Разделы приложения">' + navHTML + '</nav>' +
      '<div class="sidebar-footer">' +
      '<div class="side-tip"><span class="side-tip-icon">' + icon('shield') + '</span><strong>Данные под рукой</strong><p>План хранится локально в браузере. Резервную копию можно скачать в любой момент.</p></div>' +
      '<button type="button" class="side-data-btn" data-action="open-data">' + icon('database') + '<span>Данные и резервная копия</span></button>' +
      '</div>' +
      '</aside>';
  }

  function renderTopbar(calc) {
    return '<header class="topbar">' +
      '<div class="topbar-context">' +
      '<span class="topbar-today">' + todayLabel() + '</span><span class="topbar-dot"></span>' +
      '<span class="topbar-cycle">Цикл ' + formatCycleRangeShort(calc.year, calc.monthIndex) + '</span>' +
      '</div>' +
      '<div class="topbar-actions">' +
      monthSwitcherHTML(calc, false) +
      '<button type="button" class="data-btn" data-action="open-data" title="Данные и резервная копия">' + icon('database') + '<span>Данные</span></button>' +
      '</div>' +
      '</header>';
  }

  function renderMobileHeader(calc) {
    return '<header class="mobile-header">' +
      '<button type="button" class="brand brand--mobile" data-action="navigate" data-view="overview" aria-label="Тандем — на главную">' +
      '<span class="brand-mark">' + logoSVG() + '</span><span class="brand-name">Тандем</span>' +
      '</button>' +
      '<div class="mobile-header-right">' +
      monthSwitcherHTML(calc, true) +
      '<button type="button" class="icon-btn mobile-data-btn" data-action="open-data" aria-label="Данные и резервная копия" title="Данные">' + icon('database') + '</button>' +
      '</div>' +
      '</header>';
  }

  function renderBottomNav() {
    const items = NAV_ITEMS.map(function (item) {
      const active = item.view === currentView;
      return '<button type="button" class="bottom-nav-item' + (active ? ' is-active' : '') + '" data-action="navigate" data-view="' + item.view + '"' + (active ? ' aria-current="page"' : '') + '>' +
        '<span class="bottom-nav-icon">' + icon(item.icon) + '</span><span>' + item.label + '</span></button>';
    }).join('');
    return '<nav class="bottom-nav" aria-label="Основные разделы">' + items + '</nav>';
  }

  // ───────────────────────────── Диаграммы ─────────────────────────────

  function donutHTML(calc) {
    const alloc = getAllocation(calc);
    const positive = [alloc.expenseRaw, alloc.savingsRaw, alloc.personalRaw].filter(function (v) { return v > 0.001; }).length;
    const gap = positive > 1 ? 1.2 : 0;
    const segments = [
      { raw: alloc.expenseRaw, color: 'var(--seg-expense)' },
      { raw: alloc.savingsRaw, color: 'var(--seg-savings)' },
      { raw: alloc.personalRaw, color: 'var(--seg-personal)' }
    ].filter(function (seg) { return seg.raw > 0.001; });
    let offset = 0;
    const circles = segments.map(function (seg) {
      const len = Math.max(seg.raw - gap, 0.25);
      const html = '<circle class="donut-seg" cx="80" cy="80" r="58" pathLength="100" stroke="' + seg.color + '" stroke-dasharray="' + len.toFixed(2) + ' ' + (100 - len).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '"/>';
      offset += seg.raw;
      return html;
    }).join('');
    return '<div class="donut-wrap" role="img" aria-label="Структура дохода семьи">' +
      '<svg class="donut-svg" viewBox="0 0 160 160" aria-hidden="true">' +
      '<circle class="donut-track" cx="80" cy="80" r="58" pathLength="100"/>' + circles +
      '</svg>' +
      '<div class="donut-center"><strong>' + fmt(calc.incomeTotal) + '</strong><span>₽ дохода</span></div>' +
      '</div>';
  }

  function legendItemHTML(label, amount, pct, color) {
    return '<div class="legend-item"><span class="legend-swatch" style="background:' + color + '"></span>' +
      '<div class="legend-text"><div class="legend-name">' + label + '</div><div class="legend-amount">' + amount + '</div></div>' +
      '<span class="legend-pct">' + pct + '%</span></div>';
  }

  function allocationBarSegments(calc) {
    const alloc = getAllocation(calc);
    const items = [
      { raw: alloc.expenseRaw, color: 'var(--seg-expense)' },
      { raw: alloc.savingsRaw, color: 'var(--seg-savings)' },
      { raw: alloc.personalRaw, color: 'var(--seg-personal)' }
    ];
    return items.filter(function (seg) { return seg.raw > 0.001; }).map(function (seg) {
      return '<span class="alloc-seg" style="width:' + seg.raw.toFixed(3) + '%;background:' + seg.color + '"></span>';
    }).join('');
  }

  function allocationBarHTML(calc) {
    return '<div class="alloc-bar" role="img" aria-label="Распределение дохода">' + allocationBarSegments(calc) + '</div>';
  }

  // ───────────────────────────── Обзор ─────────────────────────────

  function previewRowHTML(entry) {
    const split = '<span class="split-inline"><i class="dot dot--m1"></i>' + fmt(entry.share1) + '<i class="dot dot--m2"></i>' + fmt(entry.share2) + '</span>';
    return '<button type="button" class="preview-row" data-action="edit-expense" data-id="' + esc(entry.id) + '" title="Изменить статью «' + esc(entry.name) + '»">' +
      '<span class="exp-icon exp-icon--sm">' + icon(entry.icon) + '</span>' +
      '<span class="preview-main"><span class="exp-name">' + esc(entry.name) + '</span>' +
      '<span class="exp-meta-line"><span>' + formatPartDates(entry.parts) + '</span><span class="meta-dot">·</span>' + split + '</span></span>' +
      '<span class="preview-amount">' + money(entry.amount) + '</span>' +
      '</button>';
  }

  function summarizeIncomeEvents(events) {
    if (!events || !events.length) return '';
    const groups = [];
    events.forEach(function (ev) {
      let group = groups.find(function (g) { return g.kind === ev.paymentKind; });
      if (!group) {
        group = { kind: ev.paymentKind, label: ev.label, names: [], date: ev.date };
        groups.push(group);
      }
      group.names.push(ev.name);
    });
    return groups.map(function (g) {
      return g.label + ': ' + g.names.map(esc).join(', ') + ' · ' + formatDayMonthShort(g.date);
    }).join('; ');
  }

  function periodMiniHTML(period, calc) {
    const available = period.available;
    const usedPct = available > 0 ? clamp(period.obligationsTotal / available * 100, 0, 100) : (period.obligationsTotal > 0 ? 100 : 0);
    const sources = period.incomeEvents.length ? summarizeIncomeEvents(period.incomeEvents) : 'выплат нет';
    const carryRow = period.index === 2 && period.opening !== 0
      ? '<div class="pm-row pm-row--carry"><span>Остаток с прошлого периода</span><b>' + signedMoney(period.opening) + '</b></div>'
      : '';
    const days = period.index === 1 ? 15 : calc.totalDays - 15;
    return '<div class="period-mini period-mini--p' + period.index + '">' +
      '<div class="period-mini-head">' +
      '<div><div class="period-mini-title"><i class="dot dot--p' + period.index + '"></i> Период ' + period.index + '</div>' +
      '<div class="period-mini-dates">' + formatPeriodDates(period.index, calc.year, calc.monthIndex) + '</div></div>' +
      '<span class="period-mini-days">' + days + ' ' + pluralDays(days) + '</span>' +
      '</div>' +
      '<div class="period-mini-source">' + (period.incomeEvents.length ? icon('wallet') : '') + '<span>' + sources + '</span></div>' +
      '<div class="period-mini-rows">' +
      '<div class="pm-row"><span>Доход</span><b>' + (period.incomeTotal > 0 ? money(period.incomeTotal) : '—') + '</b></div>' +
      carryRow +
      '<div class="pm-row"><span>Статьи и накопления</span><b>' + (period.obligationsTotal > 0 ? money(period.obligationsTotal) : '—') + '</b></div>' +
      '</div>' +
      '<div class="period-mini-bar"><span style="width:' + usedPct.toFixed(1) + '%"></span></div>' +
      '<div class="period-mini-result"><span class="result-label">' + (period.index === 1 ? 'Перейдёт во 2-й период' : 'Остаток дохода') + '</span>' +
      '<span class="result-value' + (period.closing < 0 ? ' is-negative' : '') + '">' + money(period.closing) + '</span></div>' +
      '</div>';
  }

  function savingsCardHTML(calc) {
    const sv = state.savings;
    const forecast = getForecast(calc);
    const targetPct = sv.target > 0 ? clamp(Math.round(sv.initial / sv.target * 100), 0, 100) : 0;
    const H = sv.horizon;
    const chips = [6, 12, 24].map(function (m) {
      return '<button type="button" class="horizon-chip' + (H === m ? ' is-active' : '') + '" data-action="set-horizon" data-months="' + m + '" aria-pressed="' + (H === m ? 'true' : 'false') + '">' + m + ' мес.</button>';
    }).join('');
    let statusHTML = '';
    if (sv.target > 0 && forecast.monthly > 0) {
      if (forecast.projected >= sv.target) {
        statusHTML = '<div class="savings-status savings-status--ok">' + icon('check') + '<span>Цель достигнута' + (forecast.projected > sv.target ? ' · сверх цели ' + money(forecast.projected - sv.target) : '') + '</span></div>';
      } else {
        statusHTML = '<div class="savings-status">' + icon('target') + '<span>' + Math.min(100, Math.round(forecast.projected / sv.target * 100)) + '% от цели · осталось ' + money(sv.target - forecast.projected) + '</span></div>';
      }
    }
    return '<section class="card savings-card">' +
      '<div class="card-head savings-head">' +
      '<div class="title-with-icon"><span class="card-icon card-icon--gold">' + icon('piggy') + '</span>' +
      '<div><h2 class="card-title">Накопления</h2><p class="card-sub">Отдельная статья · ' + (forecast.monthly > 0 ? money(forecast.monthly) + ' в месяц' : 'взнос не задан') + '</p></div></div>' +
      '<button type="button" class="link-btn" data-action="navigate" data-view="savings">Подробнее ' + icon('arrow-right') + '</button>' +
      '</div>' +
      '<div class="savings-goal-row">' +
      '<div><div class="savings-goal-label">Цель</div><div class="savings-goal-name">' + esc(sv.goalName || 'Моя цель') + '</div></div>' +
      '<div class="savings-goal-target"><span>Накоплено</span><b>' + money(sv.initial) + (sv.target > 0 ? ' <small>из ' + money(sv.target) + '</small>' : '') + '</b></div>' +
      '</div>' +
      '<div class="savings-progress"><span style="width:' + targetPct + '%"></span></div>' +
      '<div class="savings-progress-meta"><span>' + (sv.target > 0 ? targetPct + '% цели' : 'Цель не указана') + '</span><span>' + (sv.target > 0 && sv.target > sv.initial ? 'Осталось ' + money(sv.target - sv.initial) : (sv.target > 0 ? 'Цель достигнута' : '')) + '</span></div>' +
      '<div class="savings-horizon"><span class="savings-horizon-label">Срок</span>' + chips + '</div>' +
      '<div class="savings-projected">' +
      '<div class="savings-projected-label">' + (forecast.monthly > 0 ? 'Накопите за ' + H + ' ' + pluralMonths(H) : 'Прогноз накоплений') + '</div>' +
      '<div class="savings-projected-value">' + money(forecast.projected) + '</div>' +
      '<div class="savings-projected-sub">' + (forecast.monthly > 0 ? 'к ' + ymPrepositional(addMonthsYm(calc.ym, H)) : 'Добавьте ежемесячный взнос в статье накоплений') + '</div>' +
      '</div>' +
      statusHTML +
      '<div class="savings-contrib">' +
      '<div class="savings-contrib-item"><span><i class="dot dot--m1"></i>' + esc(displayName(0)) + '</span><b>' + money(calc.savingsEntry.share1 * H) + '</b><small>за ' + H + ' ' + pluralMonths(H) + '</small></div>' +
      '<div class="savings-contrib-item"><span><i class="dot dot--m2"></i>' + esc(displayName(1)) + '</span><b>' + money(calc.savingsEntry.share2 * H) + '</b><small>за ' + H + ' ' + pluralMonths(H) + '</small></div>' +
      '</div>' +
      '<div class="savings-foot"><span class="savings-foot-note">' + (sv.initial > 0 ? 'Уже есть ' + money(sv.initial) : 'Старт с нуля') + '</span>' +
      '<button type="button" class="link-btn" data-action="navigate" data-view="savings">К цели ' + icon('arrow-right') + '</button></div>' +
      '</section>';
  }

  function renderOverview(calc) {
    const alloc = getAllocation(calc);
    const isNew = calc.incomeTotal === 0 && calc.obligationsTotal === 0;
    const hasArticles = state.expenses.length > 0 || calc.savingsTotal > 0 || calc.incomeTotal > 0;
    const actionsHTML = calc.personalTotal < 0
      ? '<div class="alert-banner"><span class="alert-banner-icon">' + icon('alert') + '</span><div><strong>Расходы превышают доход на ' + money(-calc.personalTotal) + '</strong><span>Уменьшите статьи или увеличьте доход — на личные расходы сейчас не хватает.</span></div><button type="button" class="btn btn-secondary btn-sm" data-action="navigate" data-view="expenses">К статьям</button></div>'
      : '';

    const heroFree = calc.personalTotal < 0
      ? 'На обязательные расходы не хватает <strong>' + money(-calc.personalTotal) + '</strong>'
      : 'На личные расходы остаётся <strong>' + money(calc.personalTotal) + '</strong>';
    const heroHint = calc.incomeTotal > 0
      ? 'Из них ' + money(calc.obligationsTotal) + ' — обязательные расходы и накопления'
      : (calc.obligationsTotal > 0 ? 'Добавьте доход — статьи уже рассчитаны' : 'Укажите доходы членов семьи, чтобы начать планирование');
    const heroMembers = state.members.map(function (m, idx) {
      return '<div class="hero-member"><i class="dot dot--m' + (idx + 1) + '"></i><span class="hero-member-name">' + esc(displayName(idx)) + '</span><span class="hero-member-amount">' + money(memberTotal(m)) + '</span></div>';
    }).join('');
    const heroSegments = [
      { raw: alloc.expenseRaw, color: '#8FD3B6' },
      { raw: alloc.savingsRaw, color: '#F4D06F' },
      { raw: alloc.personalRaw, color: '#F2A383' }
    ].filter(function (seg) { return seg.raw > 0.001; }).map(function (seg) {
      return '<span style="width:' + seg.raw.toFixed(3) + '%;background:' + seg.color + '"></span>';
    }).join('');
    const heroAllocHTML = '<div class="hero-alloc">' +
      '<div class="hero-alloc-head"><span>Как распределяется доход</span><span>' + (calc.incomeTotal > 0 ? fmt(calc.incomeTotal) + ' ₽' : '—') + '</span></div>' +
      '<div class="hero-alloc-bar">' + (heroSegments || '<span style="width:100%;background:rgba(255,255,255,.14)"></span>') + '</div>' +
      '<div class="hero-alloc-legend">' +
      '<div><i style="background:#8FD3B6"></i><span>Статьи</span><b>' + money(calc.expenseTotal) + '</b></div>' +
      '<div><i style="background:#F4D06F"></i><span>Накопления</span><b>' + money(calc.savingsTotal) + '</b></div>' +
      '<div><i style="background:#F2A383"></i><span>Личные</span><b>' + money(Math.max(0, calc.personalTotal)) + '</b></div>' +
      '</div></div>';
    const heroHTML = '<section class="hero-income">' +
      '<div class="hero-top"><span class="hero-label">Доход семьи в месяц</span><span class="hero-month">' + icon('calendar') + ymLabel(calc.ym) + '</span></div>' +
      '<div class="hero-main"><div><div class="hero-amount">' + fmt(calc.incomeTotal) + '<span class="cur">₽</span></div><div class="hero-hint">' + heroHint + '</div></div><div class="hero-members">' + heroMembers + '</div></div>' +
      heroAllocHTML +
      '<div class="hero-bottom"><div class="hero-free-text">' + heroFree + '</div><button type="button" class="hero-edit" data-action="navigate" data-view="income">' + icon('pencil') + 'Изменить доход</button></div>' +
      '</section>';

    const personalRows = [0, 1].map(function (idx) {
      const income = idx === 0 ? calc.income1 : calc.income2;
      const personal = idx === 0 ? calc.personal1 : calc.personal2;
      const shareExp = idx === 0 ? calc.sharesExpense1 : calc.sharesExpense2;
      const shareSav = idx === 0 ? calc.sharesSavings1 : calc.sharesSavings2;
      const pct = income > 0 ? Math.round(Math.max(0, personal) / income * 100) : null;
      const barW = income > 0 ? clamp(Math.max(0, personal) / income * 100, 0, 100) : 0;
      return '<div class="person-row person-row--m' + (idx + 1) + '">' +
        '<div class="person-top"><span class="avatar avatar--m' + (idx + 1) + '">' + esc(memberInitials(idx)) + '</span>' +
        '<div><div class="person-name">' + esc(displayName(idx)) + '</div><div class="person-income">Доход ' + money(income) + '</div></div>' +
        '<span class="person-pct">' + (pct === null ? 'нет дохода' : pct + '% дохода') + '</span></div>' +
        '<div class="person-amount' + (personal < 0 ? ' is-negative' : '') + '">' + money(personal) + '</div>' +
        '<div class="person-amount-label">' + (personal < 0 ? 'не хватает на обязательные взносы' : 'на личные расходы') + '</div>' +
        '<div class="person-bar"><span style="width:' + barW.toFixed(1) + '%"></span></div>' +
        '<div class="person-meta"><span>Статьи: <b>' + money(shareExp) + '</b></span><span>Накопления: <b>' + money(shareSav) + '</b></span></div>' +
        '</div>';
    }).join('');
    const personalHTML = '<section class="card personal-card">' +
      '<div class="card-head"><div><h2 class="card-title">Личные деньги</h2><p class="card-sub">Остаётся после статей и накоплений</p></div>' +
      '<span class="pill ' + (calc.personalTotal < 0 ? 'pill-danger' : 'pill-green') + '">' + money(calc.personalTotal) + '</span></div>' +
      '<div class="personal-list">' + personalRows + '</div>' +
      '<p class="personal-note">' + icon('info') + '<span>Это сумма на личные расходы каждого — после его взносов в общие статьи и накопления.</span></p>' +
      '</section>';

    const breakdownHTML = '<section class="card breakdown-card">' +
      '<div class="card-head"><div><h2 class="card-title">Куда уходит доход</h2><p class="card-sub">Структура дохода семьи за месяц</p></div></div>' +
      '<div class="breakdown-body">' + donutHTML(calc) +
      '<div class="legend">' +
      legendItemHTML('Постоянные расходы', money(calc.expenseTotal), Math.round(alloc.expenseRaw), 'var(--seg-expense)') +
      legendItemHTML('Накопления', money(calc.savingsTotal), Math.round(alloc.savingsRaw), 'var(--seg-savings)') +
      legendItemHTML('Личные расходы', calc.personalTotal >= 0 ? money(calc.personalTotal) : '−' + money(-calc.personalTotal), Math.round(alloc.personalRaw), 'var(--seg-personal)') +
      '</div></div></section>';

    const periodsHTML = '<section class="card periods-card">' +
      '<div class="card-head"><div><h2 class="card-title">Два периода по две недели</h2><p class="card-sub">Границы периодов — 10 и 25 число каждого месяца</p></div>' +
      '<button type="button" class="link-btn" data-action="navigate" data-view="calendar">Календарь ' + icon('arrow-right') + '</button></div>' +
      '<div class="periods-mini-grid">' + periodMiniHTML(calc.periods[1], calc) + periodMiniHTML(calc.periods[2], calc) + '</div>' +
      '</section>';

    const expensePreviewHTML = '<section class="card expenses-preview-card' + (state.expenses.length ? '' : ' expenses-preview-card--empty') + '">' +
      '<div class="card-head"><div><h2 class="card-title">Постоянные статьи</h2><p class="card-sub">' + state.expenses.length + ' ' + plural(state.expenses.length, ['статья', 'статьи', 'статей']) + ' · ' + money(calc.expenseTotal) + ' в месяц</p></div>' +
      '<button type="button" class="link-btn" data-action="navigate" data-view="expenses">Все статьи ' + icon('arrow-right') + '</button></div>' +
      (state.expenses.length
        ? '<div class="preview-list">' + calc.regularEntries.map(previewRowHTML).join('') + '</div>'
        : '<div class="preview-empty"><span class="empty-mini-icon">' + icon('receipt') + '</span><div><strong>Постоянных статей пока нет</strong><p>Добавьте регулярные платежи — они появятся здесь и в календаре.</p></div><button type="button" class="btn btn-primary btn-sm" data-action="new-expense">' + icon('plus') + 'Добавить</button></div>') +
      '</section>';

    const onboardingHTML = isNew
      ? '<section class="onboarding-card">' +
        '<div class="onboarding-icon">' + icon('sparkles') + '</div>' +
        '<div class="onboarding-text"><h2>Начните с трёх простых шагов</h2><p>1. Укажите доходы двух членов семьи. 2. Добавьте постоянные статьи. 3. Задайте цель накоплений — календарь и расчёты появятся автоматически.</p></div>' +
        '<div class="onboarding-actions"><button type="button" class="btn btn-primary" data-action="navigate" data-view="income">' + icon('wallet') + 'Указать доходы</button>' +
        '<button type="button" class="btn btn-secondary" data-action="navigate" data-view="expenses">' + icon('receipt') + 'Добавить статьи</button></div>' +
        '</section>'
      : '';

    return pageHead({
      eyebrow: 'План на ' + MONTHS_NOM[calc.monthIndex].toLowerCase() + ' ' + calc.year,
      title: 'Обзор бюджета',
      desc: 'Главное о деньгах семьи: сколько приходит, куда уходит и что остаётся на личные расходы.'
    }) + onboardingHTML + actionsHTML +
      '<div class="dash-grid">' +
      '<div class="span-7">' + heroHTML + '</div>' +
      '<div class="span-5">' + personalHTML + '</div>' +
      '<div class="span-5 breakdown-col">' + breakdownHTML + '</div>' +
      '<div class="span-7 periods-col">' + periodsHTML + '</div>' +
      (hasArticles
        ? '<div class="span-7">' + expensePreviewHTML + '</div><div class="span-5">' + savingsCardHTML(calc) + '</div>'
        : '') +
      '</div>';
  }

  // ───────────────────────────── Доходы ─────────────────────────────

  function memberShareInner(index, calc) {
    const income = memberIncome(index);
    const pct = calc.incomeTotal > 0 ? Math.round(income / calc.incomeTotal * 100) : 0;
    const text = calc.incomeTotal > 0
      ? 'Доля в доходе семьи — <b>' + pct + '%</b>'
      : 'Добавьте доход, чтобы увидеть долю';
    return '<span class="member-share-text">' + text + '</span>' +
      '<span class="member-share-bar"><span class="member-share-fill member-share-fill--m' + (index + 1) + '" style="width:' + (calc.incomeTotal > 0 ? pct : 0) + '%"></span></span>';
  }

  function incomeSummaryInner(calc) {
    const s1 = calc.incomeTotal > 0 ? calc.income1 / calc.incomeTotal * 100 : 0;
    const s2 = calc.incomeTotal > 0 ? calc.income2 / calc.incomeTotal * 100 : 0;
    const p1 = Math.round(s1);
    const p2 = Math.round(s2);
    let salaryTotal = 0;
    let advanceTotal = 0;
    state.members.forEach(function (m) {
      salaryTotal += clampAmount(m.salary);
      advanceTotal += clampAmount(m.advance);
    });
    const segments = [];
    if (s1 > 0) segments.push('<span style="width:' + s1.toFixed(2) + '%;background:var(--m1)"></span>');
    if (s2 > 0) segments.push('<span style="width:' + s2.toFixed(2) + '%;background:var(--m2)"></span>');
    return '<div class="income-summary-main"><div class="income-summary-label">Доход семьи в месяц</div>' +
      '<div class="income-summary-value">' + fmt(calc.incomeTotal) + '<small>₽</small></div></div>' +
      '<div class="income-summary-side"><div class="income-split-bar">' + (segments.length ? segments.join('') : '<span style="width:100%;background:rgba(255,255,255,.14)"></span>') + '</div>' +
      '<div class="income-split-legend">' +
      '<span><i class="dot dot--m1"></i> ' + esc(displayName(0)) + ' — <b>' + money(calc.income1) + '</b> · ' + p1 + '%</span>' +
      '<span><i class="dot dot--m2"></i> ' + esc(displayName(1)) + ' — <b>' + money(calc.income2) + '</b> · ' + p2 + '%</span>' +
      '</div>' +
      '<div class="income-summary-note">25-го — аванс за первую половину месяца (рабочие дни 1–15): <b>' + money(advanceTotal) + '</b>. 10-го — зарплата за вторую половину (рабочие дни 15–31): <b>' + money(salaryTotal) + '</b>. Выплаты повторяются каждый месяц.</div>' +
      '</div>';
  }

  function renderIncomeView(calc) {
    const cards = [0, 1].map(function (idx) {
      const m = state.members[idx];
      const color = idx + 1;
      const pillClass = color === 1 ? 'pill-coral' : 'pill-blue';
      return '<article class="card member-card member-card--m' + color + '">' +
        '<div class="member-card-head"><span class="avatar avatar--m' + color + '" data-avatar="' + idx + '">' + esc(memberInitials(idx)) + '</span>' +
        '<div class="member-card-title-wrap"><div class="member-card-title">Член семьи ' + (idx + 1) + '</div><div class="member-card-sub">Зарплата 10-го · аванс 25-го</div></div>' +
        '<span class="pill ' + pillClass + '">Дважды в месяц</span></div>' +
        '<div class="member-form">' +
        '<label class="field" for="memberName' + idx + '"><span class="field-label">Имя</span>' +
        '<input class="input member-name-input" id="memberName' + idx + '" type="text" maxlength="24" autocomplete="off" spellcheck="false" placeholder="Например, Анна" value="' + esc(m.name) + '" data-bind="member-name" data-index="' + idx + '"></label>' +
        '<div class="payout-grid">' +
        '<label class="field payout-field" for="memberSalary' + idx + '"><span class="field-label">Зарплата <span class="label-pill">10 число</span></span>' +
        '<span class="member-income-wrap"><input class="input member-income-input" id="memberSalary' + idx + '" type="text" inputmode="numeric" autocomplete="off" value="' + fmt(m.salary) + '" data-bind="member-salary" data-index="' + idx + '"><span class="member-income-suffix">₽</span></span>' +
        '<span class="field-hint">За 2-ю половину месяца · 15–31</span></label>' +
        '<label class="field payout-field" for="memberAdvance' + idx + '"><span class="field-label">Аванс <span class="label-pill">25 число</span></span>' +
        '<span class="member-income-wrap"><input class="input member-income-input" id="memberAdvance' + idx + '" type="text" inputmode="numeric" autocomplete="off" value="' + fmt(m.advance) + '" data-bind="member-advance" data-index="' + idx + '"><span class="member-income-suffix">₽</span></span>' +
        '<span class="field-hint">За 1-ю половину месяца · 1–15</span></label>' +
        '</div>' +
        '<div class="member-total-box">' +
        '<div class="member-total-main"><span class="field-label">Доход в месяц</span><div class="member-total-value" id="memberTotal' + idx + '">' + money(memberIncome(idx)) + '</div></div>' +
        '<div class="member-share" id="memberShare' + idx + '">' + memberShareInner(idx, calc) + '</div>' +
        '</div>' +
        '</div></article>';
    }).join('');

    return pageHead({
      title: 'Доходы семьи',
      desc: 'Укажите зарплату 10-го и аванс 25-го для каждого члена семьи. Оба получают деньги дважды в месяц: 25-го — за первую половину (1–15), 10-го — за вторую (15–31).'
    }) +
      '<div class="income-layout">' +
      '<div class="income-grid">' + cards + '</div>' +
      '<section class="income-summary" id="incomeSummary">' + incomeSummaryInner(calc) + '</section>' +
      '</div>';
  }

  // ───────────────────────────── Статьи расходов ─────────────────────────────

  function periodShortLabel(period) { return period === 1 ? '10–24' : '25–9'; }

  function splitChipsHTML(entry) {
    return '<div class="split-chips">' +
      '<span class="split-chip"><i class="dot dot--m1"></i><span class="chip-name">' + esc(displayName(0)) + '</span><b>' + money(entry.share1) + '</b></span>' +
      '<span class="split-chip"><i class="dot dot--m2"></i><span class="chip-name">' + esc(displayName(1)) + '</span><b>' + money(entry.share2) + '</b></span>' +
      '</div>';
  }

  function fullExpenseRowHTML(entry, isSavings) {
    const metaTag = isSavings ? '<span class="mini-tag mini-tag--gold">отдельная статья</span>' : '';
    const parts = entry.parts || [];
    const scheduleHTML = parts.length
      ? parts.map(function (p, idx) {
          return (idx ? '<span class="meta-sep">/</span>' : '') + '<span>' + formatDayMonthShort(p.date) + ' · ' + periodShortLabel(p.period) + '</span>';
        }).join('')
      : '';
    const meta = '<div class="exp-meta">' + icon('calendar') + scheduleHTML + '</div>';
    const editBtn = '<button type="button" class="icon-btn" data-action="' + (isSavings ? 'edit-savings' : 'edit-expense') + '" data-id="' + esc(entry.id) + '" aria-label="Изменить статью «' + esc(entry.name) + '»" title="Изменить">' + icon('pencil') + '</button>';
    const actions = isSavings
      ? '<div class="exp-actions">' + editBtn + '<button type="button" class="icon-btn" data-action="navigate" data-view="savings" aria-label="Цель и прогноз накоплений" title="Цель и прогноз">' + icon('arrow-right') + '</button></div>'
      : '<div class="exp-actions">' + editBtn + '<button type="button" class="icon-btn danger" data-action="delete-expense" data-id="' + esc(entry.id) + '" aria-label="Удалить статью «' + esc(entry.name) + '»" title="Удалить">' + icon('trash') + '</button></div>';
    return '<div class="expense-row-full' + (isSavings ? ' expense-row-full--savings' : '') + '" data-action="' + (isSavings ? 'edit-savings' : 'edit-expense') + '" data-id="' + esc(entry.id) + '">' +
      '<div class="exp-icon' + (isSavings ? ' exp-icon--savings' : '') + '">' + icon(entry.icon) + '</div>' +
      '<div class="exp-main"><div class="exp-name-row"><span class="exp-name">' + esc(entry.name) + '</span>' + metaTag + '</div>' + meta + '</div>' +
      '<div class="exp-split">' + splitChipsHTML(entry) + '</div>' +
      '<div class="exp-total">' + money(entry.amount) + '<small>' + (isSavings ? 'откладываем в месяц' : 'в месяц') + '</small></div>' +
      actions +
      '</div>';
  }

  function renderExpensesView(calc) {
    const expenseCount = state.expenses.length;
    const headActions = '<button type="button" class="btn btn-primary" data-action="new-expense">' + icon('plus') + 'Добавить статью</button>';
    const listHTML = calc.regularEntries.length
      ? calc.regularEntries.map(function (entry) { return fullExpenseRowHTML(entry, false); }).join('')
      : '<div class="empty-state"><div class="empty-icon">' + icon('receipt') + '</div><h3>Пока нет постоянных статей</h3>' +
        '<p>Добавьте аренду, ЖКУ, продукты или другие регулярные платежи — приложение распределит их по периодам и между членами семьи.</p>' +
        '<button type="button" class="btn btn-primary" data-action="new-expense">' + icon('plus') + 'Добавить первую статью</button></div>';

    const sideLabel = calc.personalTotal < 0 ? 'Не хватает до конца месяца' : 'Останется на личные расходы';
    const bandSub = calc.incomeTotal > 0
      ? Math.round(calc.obligationsTotal / calc.incomeTotal * 100) + '% дохода уходит на обязательные'
      : 'Добавьте доход, чтобы увидеть долю';

    return pageHead({
      title: 'Статьи расходов',
      desc: 'Постоянные платежи и отдельная статья накоплений. Для каждой статьи видно, сколько платит каждый.',
      actions: headActions
    }) +
      '<section class="card budget-band">' +
      '<div class="budget-band-head">' +
      '<div><div class="band-label">Обязательные расходы</div><div class="band-value">' + money(calc.obligationsTotal) + '<span>в месяц</span></div></div>' +
      '<div class="band-side"><div class="band-side-label">' + sideLabel + '</div><div class="band-side-value' + (calc.personalTotal < 0 ? ' is-negative' : '') + '">' + money(Math.abs(calc.personalTotal)) + '</div><div class="band-side-sub">' + bandSub + '</div></div>' +
      '</div>' +
      allocationBarHTML(calc) +
      '<div class="band-legend">' +
      '<span><i class="legend-swatch" style="background:var(--seg-expense)"></i>Постоянные расходы <b>' + money(calc.expenseTotal) + '</b></span>' +
      '<span><i class="legend-swatch" style="background:var(--seg-savings)"></i>Накопления <b>' + money(calc.savingsTotal) + '</b></span>' +
      '<span><i class="legend-swatch" style="background:var(--seg-personal)"></i>Личные расходы <b>' + money(Math.max(0, calc.personalTotal)) + '</b></span>' +
      '</div>' +
      '</section>' +
      '<div class="section-head"><div class="section-title-wrap"><h2 class="section-title">Постоянные статьи</h2><span class="pill pill-soft">' + expenseCount + ' ' + plural(expenseCount, ['статья', 'статьи', 'статей']) + '</span></div><span class="section-hint">Нажмите на строку, чтобы изменить</span></div>' +
      '<div class="card list-card">' + listHTML + '</div>' +
      '<div class="section-head"><div class="section-title-wrap"><h2 class="section-title">Накопления</h2><span class="pill pill-gold">' + icon('star') + 'Отдельная статья</span></div></div>' +
      '<div class="card list-card list-card--savings">' + fullExpenseRowHTML(calc.savingsEntry, true) +
      '<p class="list-note">' + icon('info') + '<span>Накопления вычитаются из дохода вместе с постоянными расходами, но идут не на траты, а в отдельную цель.</span></p>' +
      '</div>';
  }

  // ───────────────────────────── Календарь ─────────────────────────────

  function ensureSelectedDay(calc) {
    if (selectedDayKey && isDateInCycle(selectedDayKey, calc)) return selectedDayKey;
    const today = dateKey(new Date());
    if (isDateInCycle(today, calc) && calc.eventsByDate[today] && calc.eventsByDate[today].length) return today;
    const keys = Object.keys(calc.eventsByDate).sort();
    if (keys.length) return keys[0];
    return dateKey(calc.cycleStart);
  }
  function isDateInCycle(key, calc) {
    const d = parseDateKey(key);
    return d >= startOfDay(calc.cycleStart) && d <= startOfDay(calc.cycleEnd);
  }
  function getPeriodForDateInCycle(date, calc) {
    return date <= calc.p1End ? 1 : 2;
  }

  function buildWeeks(start, end) {
    const cells = [];
    const offset = (start.getDay() + 6) % 7;
    for (let i = 0; i < offset; i++) cells.push(null);
    const cursor = startOfDay(start);
    const last = startOfDay(end);
    while (cursor <= last) {
      cells.push(new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()));
      cursor.setDate(cursor.getDate() + 1);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }

  function incomeChipHTML(ev) {
    return '<button type="button" class="cal-chip cal-chip--income cal-chip--m' + (ev.memberIndex + 1) + '" data-action="navigate" data-view="income" title="' + esc(ev.label) + ': ' + esc(ev.name) + ' — ' + money(ev.amount) + '">' +
      '<span class="cal-chip-top">' + icon('wallet') + '<span class="cal-chip-name">' + esc(ev.label) + ' · ' + esc(ev.name) + '</span></span>' +
      '<span class="cal-chip-amount">+' + money(ev.amount) + '</span></button>';
  }

  function itemChipHTML(ev) {
    const isSavings = ev.kind === 'savings';
    const partNote = ev.partsCount > 1 ? ' (платёж ' + (ev.partIndex + 1) + ' из ' + ev.partsCount + ')' : '';
    return '<button type="button" class="cal-chip cal-chip--' + (isSavings ? 'savings' : 'expense') + '" data-action="' + (isSavings ? 'edit-savings' : 'edit-expense') + '" data-id="' + esc(ev.id) + '" title="' + esc(ev.name) + partNote + ' — ' + money(ev.amount) + '">' +
      '<span class="cal-chip-top">' + icon(ev.icon) + '<span class="cal-chip-name">' + esc(ev.name) + '</span></span>' +
      '<span class="cal-chip-amount">' + money(ev.amount) + '</span>' +
      '<span class="cal-chip-split"><span class="cs cs--m1"><i class="dot dot--m1"></i>' + fmt(ev.share1) + '</span><span class="cs cs--m2"><i class="dot dot--m2"></i>' + fmt(ev.share2) + '</span></span>' +
      '</button>';
  }

  function calDayHTML(date, calc, period, selectedKey) {
    const key = dateKey(date);
    const events = calc.eventsByDate[key] || [];
    const todayKey = dateKey(new Date());
    const classes = ['cal-day', 'cal-day--p' + period];
    if (key === todayKey) classes.push('is-today');
    if (key === selectedKey) classes.push('is-selected');
    if (date.getMonth() !== calc.monthIndex) classes.push('is-other-month');
    const monthTag = date.getMonth() !== calc.monthIndex ? '<span class="cal-day-month">' + MONTHS_SHORT[date.getMonth()] + '</span>' : '';
    const label = date.getDate() + ' ' + MONTHS_GEN[date.getMonth()] + ', ' + events.length + ' ' + plural(events.length, ['событие', 'события', 'событий']);
    const eventsHTML = events.map(function (ev) { return ev.type === 'income' ? incomeChipHTML(ev) : itemChipHTML(ev); }).join('');
    return '<div class="' + classes.join(' ') + '" role="button" tabindex="0" data-action="select-day" data-date="' + key + '" aria-label="' + label + '"' + (key === selectedKey ? ' aria-pressed="true"' : '') + '>' +
      '<div class="cal-day-head"><span class="cal-daynum">' + date.getDate() + '</span>' + monthTag + '</div>' +
      (eventsHTML ? '<div class="cal-day-events">' + eventsHTML + '</div>' : '') +
      '</div>';
  }

  function periodCalendarHTML(index, start, end, calc, selectedKey) {
    const weeks = buildWeeks(start, end);
    const days = Math.round((end - start) / 86400000) + 1;
    let cellsHTML = '';
    weeks.forEach(function (week) {
      week.forEach(function (cell) {
        if (!cell) cellsHTML += '<div class="cal-day cal-day--empty" aria-hidden="true"></div>';
        else cellsHTML += calDayHTML(cell, calc, index, selectedKey);
      });
    });
    return '<div class="cal-block cal-block--p' + index + '">' +
      '<div class="cal-block-head"><div class="cal-block-title"><i class="dot dot--p' + index + '"></i><span>Период ' + index + '</span><span class="cal-block-dates">' + formatPeriodDates(index, calc.year, calc.monthIndex) + '</span></div>' +
      '<span class="cal-block-days">' + days + ' ' + pluralDays(days) + '</span></div>' +
      '<div class="cal-weekdays">' + WEEKDAYS_SHORT.map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>' +
      '<div class="cal-grid">' + cellsHTML + '</div>' +
      '</div>';
  }

  function periodCardHTML(period, calc) {
    const days = period.index === 1 ? 15 : calc.totalDays - 15;
    const incomeSub = period.incomeEvents.length
      ? summarizeIncomeEvents(period.incomeEvents)
      : 'В этом периоде выплат нет';
    const savingSub = period.savingsTotal > 0 ? 'включая накопления ' + money(period.savingsTotal) : 'только постоянные статьи';
    let resultSub;
    if (period.index === 1) resultSub = period.closing >= 0 ? 'Перейдёт во второй период' : 'Не хватит до следующего дохода';
    else resultSub = period.opening !== 0 ? signedMoney(period.opening) + ' с прошлого периода' : 'Без переходящего остатка';
    const available = period.available;
    const usedRaw = available > 0 ? period.obligationsTotal / available * 100 : (period.obligationsTotal > 0 ? 100 : 0);
    const usedPct = clamp(usedRaw, 0, 100);
    const over = period.obligationsTotal > available && period.obligationsTotal > 0;
    const progressCaptionLeft = available > 0 && period.obligationsTotal > 0
      ? 'Использовано ' + Math.round(usedRaw) + '% доступного дохода'
      : (period.obligationsTotal > 0 ? 'Недостаточно дохода для платежей' : 'Платежей пока нет');
    const progressCaptionRight = period.index === 2 && period.opening !== 0 ? 'Доступно с остатком: ' + money(available) : 'Доступно: ' + money(available);
    return '<section class="card period-card period-card--p' + period.index + '">' +
      '<div class="period-card-head"><div><span class="period-badge period-badge--p' + period.index + '"><i class="dot dot--p' + period.index + '"></i>Период ' + period.index + '</span>' +
      '<h2 class="period-title">' + formatPeriodDates(period.index, calc.year, calc.monthIndex) + '</h2></div>' +
      '<span class="period-days">' + days + ' ' + pluralDays(days) + '</span></div>' +
      '<div class="period-stats">' +
      '<div class="period-stat"><div class="period-stat-label">Доход периода</div><div class="period-stat-value">' + money(period.incomeTotal) + '</div><div class="period-stat-sub">' + incomeSub + '</div></div>' +
      '<div class="period-stat"><div class="period-stat-label">Обязательные платежи</div><div class="period-stat-value">' + money(period.obligationsTotal) + '</div><div class="period-stat-sub">' + savingSub + '</div></div>' +
      '<div class="period-stat period-stat--result"><div class="period-stat-label">Остаток дохода</div><div class="period-stat-value' + (period.closing < 0 ? ' is-negative' : '') + '">' + money(period.closing) + '</div><div class="period-stat-sub">' + resultSub + '</div></div>' +
      '</div>' +
      '<div class="period-contrib-block"><div class="period-contrib-label">На статьи и накопления с каждого</div>' +
      '<div class="period-contrib"><span><i class="dot dot--m1"></i>' + esc(displayName(0)) + ': <b>' + money(period.obligationsByMember[0]) + '</b></span>' +
      '<span><i class="dot dot--m2"></i>' + esc(displayName(1)) + ': <b>' + money(period.obligationsByMember[1]) + '</b></span></div></div>' +
      '<div class="period-progress' + (over ? ' is-over' : '') + '"><span style="width:' + usedPct.toFixed(1) + '%"></span></div>' +
      '<div class="period-progress-caption"><span>' + progressCaptionLeft + '</span><span>' + progressCaptionRight + '</span></div>' +
      '</section>';
  }

  function dayEventsHTML(calc, key) {
    const events = calc.eventsByDate[key] || [];
    if (!events.length) {
      return '<div class="day-empty"><span class="day-empty-icon">' + icon('coffee') + '</span><strong>В этот день платежей и выплат нет</strong><p>Выберите другой день в календаре — нажмите на число с событиями.</p></div>';
    }
    return events.map(function (ev) {
      if (ev.type === 'income') {
        const purpose = ev.paymentKind === 'advance'
          ? '25-го числа · аванс за 1-ю половину месяца (1–15)'
          : '10-го числа · зарплата за 2-ю половину месяца (15–31)';
        return '<div class="day-event">' +
          '<span class="avatar avatar--sm avatar--m' + (ev.memberIndex + 1) + '">' + esc(initials(ev.name)) + '</span>' +
          '<div class="day-event-main"><div class="day-event-name">' + esc(ev.label) + ' · ' + esc(ev.name) + '</div><div class="day-event-meta">' + purpose + '</div></div>' +
          '<div class="day-event-amount day-event-amount--income">+' + money(ev.amount) + '</div>' +
          '<button type="button" class="icon-btn" data-action="navigate" data-view="income" aria-label="Изменить доход" title="Изменить доход">' + icon('pencil') + '</button>' +
          '</div>';
      }
      const isSavings = ev.kind === 'savings';
      const partNote = ev.partsCount > 1 ? ' · платёж ' + (ev.partIndex + 1) + ' из ' + ev.partsCount : '';
      return '<div class="day-event">' +
        '<span class="exp-icon exp-icon--sm' + (isSavings ? ' exp-icon--savings' : '') + '">' + icon(ev.icon) + '</span>' +
        '<div class="day-event-main"><div class="day-event-name">' + esc(ev.name) + '</div>' +
        '<div class="day-event-meta">' + (isSavings ? 'Накопления · отдельная статья' : 'Статья расходов') + partNote + '</div>' +
        '<div class="split-chips split-chips--sm"><span class="split-chip"><i class="dot dot--m1"></i><span class="chip-name">' + esc(displayName(0)) + '</span><b>' + money(ev.share1) + '</b></span><span class="split-chip"><i class="dot dot--m2"></i><span class="chip-name">' + esc(displayName(1)) + '</span><b>' + money(ev.share2) + '</b></span></div></div>' +
        '<div class="day-event-amount">' + money(ev.amount) + '</div>' +
        '<button type="button" class="icon-btn" data-action="' + (isSavings ? 'edit-savings' : 'edit-expense') + '" data-id="' + esc(ev.id) + '" aria-label="Изменить «' + esc(ev.name) + '»" title="Изменить">' + icon('pencil') + '</button>' +
        '</div>';
    }).join('');
  }

  function dayDetailHTML(calc, key) {
    const date = parseDateKey(key);
    const period = getPeriodForDateInCycle(date, calc);
    const isToday = key === dateKey(new Date());
    return '<div class="day-detail-head"><div><div class="card-eyebrow">Выбранный день</div>' +
      '<h3 class="day-detail-title">' + date.getDate() + ' ' + MONTHS_GEN[date.getMonth()] + ', ' + WEEKDAYS_FULL[date.getDay()] + '</h3></div>' +
      '<div class="day-detail-badges"><span class="pill pill-' + (period === 1 ? 'green' : 'violet') + '"><i class="dot dot--p' + period + '"></i>Период ' + period + '</span>' +
      (isToday ? '<span class="pill pill-soft">Сегодня</span>' : '') + '</div></div>' +
      '<div class="day-events-list">' + dayEventsHTML(calc, key) + '</div>';
  }

  function renderCalendarView(calc) {
    const selectedKey = ensureSelectedDay(calc);
    const calCardHTML = '<section class="card calendar-card">' +
      '<div class="cal-card-head"><div><div class="card-eyebrow">Бюджетный цикл</div><h2 class="cal-cycle-title">' + formatCycleRange(calc.year, calc.monthIndex) + '</h2></div>' +
      '<div class="cal-legend"><span><i class="cal-legend-swatch cal-legend-swatch--income"></i>Выплаты</span><span><i class="dot dot--expense"></i>Статьи</span><span><i class="dot dot--savings"></i>Накопления</span><span><i class="cal-legend-today"></i>Сегодня</span></div></div>' +
      periodCalendarHTML(1, calc.p1Start, calc.p1End, calc, selectedKey) +
      periodCalendarHTML(2, calc.p2Start, calc.p2End, calc, selectedKey) +
      '</section>';
    return pageHead({
      title: 'Календарь платежей',
      desc: 'Цикл разделён на два периода — с 10 по 24 и с 25 по 9 число. 10-го приходит зарплата, 25-го — аванс. Нажмите на день, чтобы увидеть детали.'
    }) +
      '<div class="calendar-layout">' +
      '<div class="cal-summary-grid">' + periodCardHTML(calc.periods[1], calc) + periodCardHTML(calc.periods[2], calc) + '</div>' +
      calCardHTML +
      '<section class="card day-detail-card" id="dayDetail">' + dayDetailHTML(calc, selectedKey) + '</section>' +
      '</div>';
  }

  // ───────────────────────────── Накопления ─────────────────────────────

  function goalDerivedHTML(calc) {
    const sv = state.savings;
    const pct = sv.target > 0 ? clamp(Math.round(sv.initial / sv.target * 100), 0, 100) : 0;
    let remainingText = '—';
    if (sv.target > 0) {
      if (sv.initial >= sv.target) remainingText = 'Цель достигнута';
      else remainingText = money(sv.target - sv.initial);
    }
    const caption = sv.target > 0
      ? 'Накоплено ' + money(sv.initial) + ' из ' + money(sv.target)
      : 'Сейчас накоплено ' + money(sv.initial) + ' · цель не указана';
    return '<div class="goal-progress-top"><div><div class="goal-progress-pct">' + pct + '%</div><div class="goal-progress-caption">' + caption + '</div></div>' +
      '<div class="goal-progress-remaining"><b>' + remainingText + '</b>' + (sv.target > 0 && sv.initial < sv.target ? 'осталось до цели' : (sv.target > 0 ? 'цель достигнута' : 'укажите сумму цели справа')) + '</div></div>' +
      '<div class="goal-progress-bar"><span style="width:' + pct + '%"></span></div>';
  }

  function projectionSummaryHTML(calc) {
    const f = getForecast(calc);
    const contrib1 = calc.savingsEntry.share1 * f.H;
    const contrib2 = calc.savingsEntry.share2 * f.H;
    const label = f.monthly > 0 ? 'Через ' + f.H + ' ' + pluralMonths(f.H) : 'Прогноз накоплений';
    const sub = f.monthly > 0
      ? 'к ' + ymPrepositional(addMonthsYm(calc.ym, f.H)) + ' · уже есть ' + money(f.initial)
      : 'Уже накоплено ' + money(f.initial) + '. Добавьте взнос, чтобы сумма росла.';
    return '<div class="proj-label">' + label + '</div>' +
      '<div class="proj-value">' + money(f.projected) + '</div>' +
      '<div class="proj-sub">' + sub + '</div>' +
      '<div class="proj-breakdown">' +
      '<div class="proj-row"><span>Уже накоплено</span><b>' + money(f.initial) + '</b></div>' +
      '<div class="proj-row"><span>Взносы за ' + f.H + ' ' + pluralMonths(f.H) + '</span><b>' + (f.monthly > 0 ? '+' : '') + money(f.contribution) + '</b></div>' +
      '<div class="proj-row-sub"><span><i class="dot dot--m1"></i>' + esc(displayName(0)) + ' · ' + money(contrib1) + '</span><span><i class="dot dot--m2"></i>' + esc(displayName(1)) + ' · ' + money(contrib2) + '</span></div>' +
      '</div>' +
      '<div class="proj-status proj-status--' + f.status.tone + '">' + icon(f.status.icon) + '<span>' + f.status.text + '</span></div>';
  }

  function projectionChartHTML(calc) {
    const f = getForecast(calc);
    const H = f.H;
    const initial = f.initial;
    const monthly = f.monthly;
    const target = f.target;
    const maxV = Math.max(f.projected, target, initial, 1);
    const step = H <= 4 ? 1 : H <= 8 ? 2 : H <= 12 ? 3 : H <= 24 ? 4 : Math.ceil(H / 8);
    const gapPx = H > 24 ? 2 : H > 12 ? 3 : 4;
    const bars = [];
    const ticks = [];
    for (let i = 1; i <= H; i++) {
      const value = initial + monthly * i;
      const totalPct = clamp(value / maxV * 100, 0, 100);
      const baseShare = value > 0 ? clamp(initial / value * 100, 0, 100) : 0;
      const contribShare = 100 - baseShare;
      let inner = '';
      if (value > 0) {
        if (monthly > 0 && contribShare > 0) inner += '<span class="bar-contrib" style="height:' + contribShare.toFixed(2) + '%"></span>';
        if (initial > 0 && baseShare > 0) inner += '<span class="bar-base" style="height:' + baseShare.toFixed(2) + '%"></span>';
        if (!inner) inner = '<span class="bar-contrib" style="height:100%"></span>';
      }
      bars.push('<div class="bar-col' + (i === H ? ' is-last' : '') + '" title="Через ' + i + ' ' + pluralMonths(i) + ': ' + money(value) + '"><div class="bar-inner" style="height:' + totalPct.toFixed(2) + '%">' + inner + '</div></div>');

      const date = new Date(calc.year, calc.monthIndex + i, 1);
      const nearEndLimit = H <= 6 ? 1 : Math.max(2, Math.ceil(step / 2));
      const nearEnd = i !== H && H - i < nearEndLimit;
      const showTick = i === H || ((i === 1 || (i - 1) % step === 0) && !nearEnd);
      ticks.push('<div class="chart-tick">' + (showTick ? '<span>' + MONTHS_SHORT[date.getMonth()] + '</span><small>' + date.getFullYear() + '</small>' : '') + '</div>');
    }
    const goalLine = target > 0
      ? '<div class="chart-goal" style="bottom:' + clamp(target / maxV * 100, 0, 100).toFixed(2) + '%"><span>Цель ' + formatAxis(target) + '</span></div>'
      : '';
    return '<div class="chart-frame">' +
      '<div class="chart-y" aria-hidden="true"><span>' + formatAxis(maxV) + '</span><span>' + formatAxis(maxV / 2) + '</span><span>0</span></div>' +
      '<div class="chart-main">' +
      '<div class="chart-plot" style="--bar-gap:' + gapPx + 'px">' +
      '<div class="chart-grid" aria-hidden="true"><span></span><span></span><span></span><span></span></div>' +
      '<div class="chart-bars">' + bars.join('') + '</div>' + goalLine +
      '</div>' +
      '<div class="chart-x" aria-hidden="true">' + ticks.join('') + '</div>' +
      '</div></div>' +
      '<div class="chart-legend"><span><i class="chart-swatch chart-swatch--base"></i>Уже накоплено</span><span><i class="chart-swatch chart-swatch--contrib"></i>Ежемесячные взносы</span>' + (target > 0 ? '<span><i class="chart-swatch chart-swatch--goal"></i>Линия цели</span>' : '') + '</div>';
  }

  function renderSavingsView(calc) {
    const sv = state.savings;
    const entry = calc.savingsEntry;
    const split1 = entry.amount > 0 ? entry.share1 / entry.amount * 100 : 0;
    const split2 = 100 - split1;
    const preset = [3, 6, 12, 24].indexOf(sv.horizon) !== -1;
    const chips = [3, 6, 12, 24].map(function (m) {
      const active = sv.horizon === m;
      return '<button type="button" class="horizon-opt' + (active ? ' is-active' : '') + '" data-action="set-horizon" data-months="' + m + '" aria-pressed="' + (active ? 'true' : 'false') + '">' + m + ' мес.</button>';
    }).join('');
    return pageHead({
      title: 'Накопления',
      desc: 'Отдельная статья бюджета: задайте цель, ежемесячный взнос и посмотрите, сколько получится накопить за выбранный срок.'
    }) +
      '<div class="savings-top-grid">' +
      '<section class="card goal-card span-7">' +
      '<div class="card-head"><div class="title-with-icon"><span class="card-icon card-icon--gold">' + icon('target') + '</span><div><h2 class="card-title">Цель накоплений</h2><p class="card-sub">Название, сумма и прогресс</p></div></div></div>' +
      '<div class="goal-fields">' +
      '<label class="field field--full" for="goalName"><span class="field-label">Название цели</span><input class="input" id="goalName" type="text" maxlength="48" autocomplete="off" placeholder="Например, подушка безопасности" value="' + esc(sv.goalName) + '" data-bind="goal-name"></label>' +
      '<label class="field" for="goalInitial"><span class="field-label">Уже накоплено</span><span class="money-input"><input class="input" id="goalInitial" type="text" inputmode="numeric" autocomplete="off" value="' + fmt(sv.initial) + '" data-bind="goal-initial"><span class="money-input-suffix">₽</span></span></label>' +
      '<label class="field" for="goalTarget"><span class="field-label">Цель</span><span class="money-input"><input class="input" id="goalTarget" type="text" inputmode="numeric" autocomplete="off" value="' + fmt(sv.target) + '" data-bind="goal-target"><span class="money-input-suffix">₽</span></span></label>' +
      '</div>' +
      '<div class="goal-progress-box" id="goalDerived">' + goalDerivedHTML(calc) + '</div>' +
      '</section>' +
      '<section class="card savings-article-card span-5">' +
      '<div class="card-head"><div class="title-with-icon"><span class="card-icon card-icon--gold">' + icon(entry.icon || 'piggy') + '</span><div><h2 class="card-title">Статья накоплений</h2><p class="card-sub">Ежемесячный взнос в бюджет</p></div></div>' +
      '<button type="button" class="icon-btn" data-action="edit-savings" aria-label="Изменить статью накоплений" title="Изменить статью">' + icon('pencil') + '</button></div>' +
      '<div class="article-amount">' + money(entry.amount) + '<small> / месяц</small></div>' +
      '<div class="article-split">' +
      '<div class="article-split-bar"><span class="m1" style="width:' + split1.toFixed(2) + '%"></span><span class="m2" style="width:' + split2.toFixed(2) + '%"></span></div>' +
      '<div class="split-chips"><span class="split-chip"><i class="dot dot--m1"></i><span class="chip-name">' + esc(displayName(0)) + '</span><b>' + money(entry.share1) + '</b></span><span class="split-chip"><i class="dot dot--m2"></i><span class="chip-name">' + esc(displayName(1)) + '</span><b>' + money(entry.share2) + '</b></span></div>' +
      '</div>' +
      '<div class="article-meta-row">' + icon('calendar') + '<span>' + (entry.parts.length > 1
        ? 'График: ' + entry.parts.map(function (p) { return formatDayMonthShort(p.date) + ' (период ' + periodShortLabel(p.period) + ')'; }).join(', ')
        : formatDayMonthShort(entry.parts[0].date) + ' · Период ' + periodShortLabel(entry.parts[0].period) + ' (' + formatPeriodDates(entry.parts[0].period, calc.year, calc.monthIndex) + ')') + '</span></div>' +
      '<div class="article-note">' + icon('info') + '<span>Это отдельная статья: сумма вычитается из дохода до расчёта личных денег.</span></div>' +
      '<div class="article-actions">' +
      '<button type="button" class="btn btn-secondary" data-action="edit-savings">' + icon('pencil') + 'Изменить статью</button>' +
      '<button type="button" class="btn btn-ghost" data-action="navigate" data-view="calendar">' + icon('calendar') + 'В календаре</button>' +
      '</div>' +
      '</section>' +
      '</div>' +
      '<section class="card projection-card">' +
      '<div class="projection-head"><div><div class="card-eyebrow">Прогноз</div><h2 class="card-title projection-title">Сколько получится накопить</h2>' +
      '<p class="card-sub">' + (calc.savingsTotal > 0 ? 'Если откладывать ' + money(calc.savingsTotal) + ' в месяц' : 'Укажите ежемесячный взнос в статье накоплений') + '</p></div>' +
      '<div class="projection-controls"><div class="horizon-group" role="group" aria-label="Срок накоплений">' + chips + '</div>' +
      '<label class="custom-horizon" for="customHorizon"><span>свой срок</span><input id="customHorizon" type="text" inputmode="numeric" maxlength="3" value="' + (preset ? '' : sv.horizon) + '" placeholder="мес." data-bind="horizon" title="От 1 до 60 месяцев"><span>мес.</span></label></div></div>' +
      '<div class="projection-body"><div class="projection-summary" id="projectionSummary">' + projectionSummaryHTML(calc) + '</div>' +
      '<div class="projection-chart" id="projectionChart">' + projectionChartHTML(calc) + '</div></div>' +
      '</section>';
  }

  // ───────────────────────────── Модальные окна ─────────────────────────────

  function askConfirm(opts) {
    modal = { type: 'confirm', action: opts.action, payload: opts.payload || null, title: opts.title, message: opts.message, confirmLabel: opts.confirmLabel || 'Подтвердить', tone: opts.tone || 'primary', icon: opts.icon || 'alert' };
    expenseDraft = null;
    renderApp();
  }

  function openExpenseModal(kind, id) {
    const isSavings = kind === 'savings';
    let item;
    let mode = 'half';
    if (id) {
      item = isSavings ? state.savingsItem : state.expenses.find(function (e) { return e.id === id; });
      if (!item) return;
      if (Math.abs(item.share1 * 2 - item.amount) > 1) mode = 'manual';
    } else {
      item = { id: null, name: '', amount: '', share1: '', dueDay: 15, icon: 'wallet' };
    }
    expenseDraft = {
      id: id || null,
      kind: isSavings ? 'savings' : 'expense',
      icon: item.icon || (isSavings ? 'piggy' : 'wallet'),
      splitMode: mode,
      lastAmount: Number(item.amount) || 0,
      lastShare1: Number(item.share1) || 0,
      parts: (item.parts && item.parts.length
        ? item.parts.map(function (p) { return { day: clamp(Math.round(Number(p.day)) || 15, 1, 31), amount: clampAmount(p.amount) }; })
        : [{ day: clamp(Math.round(Number(item.dueDay)) || 15, 1, 31), amount: clampAmount(item.amount) }])
    };
    modal = { type: 'expense' };
    renderApp();
  }

  function partsTotalAmount(parts) {
    return (parts || []).reduce(function (sum, p) { return sum + clampAmount(p.amount); }, 0);
  }

  function distributePartsEvenly(parts, total) {
    const n = parts.length;
    if (!n) return;
    if (total <= 0) {
      parts.forEach(function (p) { p.amount = 0; });
      return;
    }
    const base = Math.floor(total / n);
    let allocated = 0;
    parts.forEach(function (p, idx) {
      if (idx === n - 1) p.amount = Math.max(0, total - allocated);
      else {
        p.amount = base;
        allocated += base;
      }
    });
  }

  function scalePartsToTotal(parts, total) {
    if (!parts.length) return;
    if (parts.length === 1) { parts[0].amount = Math.max(0, total); return; }
    const oldSum = partsTotalAmount(parts);
    if (oldSum <= 0 || total <= 0) { distributePartsEvenly(parts, total); return; }
    let remaining = Math.max(0, total);
    const count = parts.length;
    for (let i = 0; i < count - 1; i++) {
      const leftParts = count - 1 - i;
      let val = Math.round(total * parts[i].amount / oldSum);
      val = Math.min(val, Math.max(0, remaining - leftParts));
      parts[i].amount = Math.max(0, val);
      remaining -= parts[i].amount;
    }
    parts[count - 1].amount = Math.max(0, remaining);
  }

  function partDayOptionsHTML(selected) {
    return Array.from({ length: 31 }, function (_, i) {
      const d = i + 1;
      return '<option value="' + d + '"' + (d === selected ? ' selected' : '') + '>' + d + ' число</option>';
    }).join('');
  }

  function partsSectionHTML() {
    const parts = expenseDraft.parts || [];
    const total = partsTotalAmount(parts);
    const rows = parts.map(function (part, idx) {
      const isLast = idx === parts.length - 1;
      const auto = isLast && parts.length > 1;
      const pct = total > 0 ? Math.round(part.amount / total * 100) : 0;
      return '<div class="part-row" data-part-index="' + idx + '">' +
        '<label class="part-field part-field--day"><span class="part-caption">День платежа</span>' +
        '<span class="select-wrap"><select class="select part-select" data-part-field="day" data-part-index="' + idx + '" aria-label="День платежа ' + (idx + 1) + '">' + partDayOptionsHTML(part.day) + '</select>' + icon('chevron-down', 'select-chevron') + '</span></label>' +
        '<label class="part-field part-field--amount"><span class="part-caption">Сумма <span class="part-pct" data-part-pct="' + idx + '">' + pct + '%</span>' + (auto ? '<em class="part-auto-badge">остаток</em>' : '') + '</span>' +
        '<span class="money-input"><input class="input part-amount-input' + (auto ? ' part-amount-auto' : '') + '" type="text" inputmode="numeric" autocomplete="off" data-part-field="amount" data-part-index="' + idx + '" value="' + fmt(part.amount) + '"' + (auto ? ' readonly tabindex="-1" title="Рассчитывается автоматически как остаток" aria-readonly="true"' : '') + ' aria-label="Сумма платежа ' + (idx + 1) + '"><span class="money-input-suffix">₽</span></span></label>' +
        (parts.length > 1
          ? '<button type="button" class="icon-btn part-remove" data-action="remove-part" data-part-index="' + idx + '" aria-label="Удалить платёж ' + (idx + 1) + '" title="Удалить платёж">' + icon('trash') + '</button>'
          : '<span class="part-remove-placeholder" aria-hidden="true"></span>') +
        '</div>';
    }).join('');
    return '<fieldset class="parts-fieldset"><legend class="field-label">График платежей</legend>' +
      '<p class="field-hint">Один платёж можно разбить на несколько дат: например, 10-го и 25-го числа. Суммы первых платежей редактируются, последний считается как остаток.</p>' +
      '<div class="parts-list">' + rows + '</div>' +
      '<div class="parts-footer"><div class="parts-total">Распределено: <b data-parts-total>' + money(total) + '</b></div>' +
      '<div class="parts-actions">' +
      (parts.length > 1 ? '<button type="button" class="chip-btn" data-action="split-even">Поровну</button>' : '') +
      '<button type="button" class="btn btn-secondary btn-sm parts-add-btn" data-action="add-part"' + (parts.length >= MAX_PARTS ? ' disabled' : '') + '>' + icon('plus') + (parts.length > 1 ? 'Добавить платёж' : 'Разбить на несколько платежей') + '</button>' +
      '</div></div></fieldset>';
  }

  function renderPartsSection() {
    const host = document.getElementById('expenseParts');
    if (host) host.innerHTML = partsSectionHTML();
  }

  function updatePartsUI() {
    if (!expenseDraft) return;
    const parts = expenseDraft.parts || [];
    const total = parseExpField('amount');
    const sum = partsTotalAmount(parts);
    document.querySelectorAll('.part-row').forEach(function (row) {
      const idx = Number(row.dataset.partIndex);
      const part = parts[idx];
      if (!part) return;
      const input = row.querySelector('[data-part-field="amount"]');
      if (input && document.activeElement !== input) input.value = fmt(part.amount);
      const pctEl = row.querySelector('[data-part-pct]');
      if (pctEl) pctEl.textContent = (total > 0 ? Math.round(part.amount / total * 100) : 0) + '%';
    });
    const totalEl = document.querySelector('[data-parts-total]');
    if (totalEl) totalEl.textContent = money(sum);
  }

  function renderExpenseModal(calc) {
    const isSavings = expenseDraft.kind === 'savings';
    const existing = expenseDraft.id ? (isSavings ? state.savingsItem : state.expenses.find(function (e) { return e.id === expenseDraft.id; })) : null;
    const amountVal = existing ? fmt(existing.amount) : '';
    const share1Val = existing ? fmt(existing.share1) : '';
    const share2Val = existing ? fmt(existing.amount - existing.share1) : '';
    const title = isSavings ? 'Статья накоплений' : (existing ? 'Статья расходов' : 'Новая статья расходов');
    const subtitle = isSavings
      ? 'Накопления — отдельная статья бюджета'
      : (existing ? 'Измените сумму, график платежей или распределение' : 'Постоянный ежемесячный платёж');
    const iconButtons = EXPENSE_ICONS.map(function (ic) {
      const active = expenseDraft.icon === ic;
      return '<button type="button" class="icon-pick' + (active ? ' is-active' : '') + '" data-icon-pick="' + ic + '" aria-label="' + (ICON_TITLES[ic] || ic) + '" aria-pressed="' + (active ? 'true' : 'false') + '" title="' + (ICON_TITLES[ic] || ic) + '">' + icon(ic) + '</button>';
    }).join('');
    const deleteBtn = existing
      ? (isSavings
        ? ''
        : '<button type="button" class="btn btn-danger-soft modal-delete" data-action="delete-expense" data-id="' + esc(expenseDraft.id) + '">' + icon('trash') + 'Удалить</button>')
      : '';
    return '<div class="modal modal--md" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
      '<div class="modal-head"><div><div class="card-eyebrow">' + (isSavings ? 'Накопления' : 'Бюджет') + '</div><h2 class="modal-title" id="modalTitle">' + title + '</h2><p class="modal-sub">' + subtitle + '</p></div>' +
      '<button type="button" class="icon-btn modal-close" data-action="close-modal" aria-label="Закрыть">' + icon('close') + '</button></div>' +
      '<div class="modal-body">' +
      '<form id="expenseForm" class="modal-form" novalidate>' +
      '<div class="form-row">' +
      '<label class="field field--grow" for="expName"><span class="field-label">Название</span><input class="input" id="expName" name="name" type="text" maxlength="40" autocomplete="off" placeholder="Например, Продукты" value="' + esc(existing ? existing.name : '') + '" data-autofocus></label>' +
      '<label class="field field--amount" for="expAmount"><span class="field-label">Сумма в месяц</span><span class="money-input"><input class="input input--money" id="expAmount" name="amount" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="' + amountVal + '" data-exp-field="amount"><span class="money-input-suffix">₽</span></span></label>' +
      '</div>' +
      '<div class="field"><span class="field-label">Иконка</span><div class="icon-picker" role="group" aria-label="Иконка статьи">' + iconButtons + '</div></div>' +
      '<fieldset class="split-fieldset"><legend class="field-label">Кто платит</legend>' +
      '<p class="field-hint">Распределите сумму между членами семьи. При изменении одной доли вторая посчитается автоматически.</p>' +
      '<div class="split-presets" role="group" aria-label="Способ распределения">' +
      '<button type="button" class="chip-btn' + (expenseDraft.splitMode === 'half' ? ' is-active' : '') + '" data-split-preset="half" aria-pressed="' + (expenseDraft.splitMode === 'half' ? 'true' : 'false') + '">Поровну</button>' +
      '<button type="button" class="chip-btn' + (expenseDraft.splitMode === 'income' ? ' is-active' : '') + '" data-split-preset="income" aria-pressed="' + (expenseDraft.splitMode === 'income' ? 'true' : 'false') + '">По доходу</button>' +
      '<button type="button" class="chip-btn' + (expenseDraft.splitMode === 'manual' ? ' is-active' : '') + '" data-split-preset="manual" aria-pressed="' + (expenseDraft.splitMode === 'manual' ? 'true' : 'false') + '">Вручную</button>' +
      '</div>' +
      '<div class="split-grid">' +
      '<label class="split-box split-box--m1" for="expShare1"><span class="split-name"><i class="dot dot--m1"></i>' + esc(displayName(0)) + '</span><span class="money-input"><input class="input" id="expShare1" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="' + share1Val + '" data-exp-field="share1"><span class="money-input-suffix">₽</span></span></label>' +
      '<label class="split-box split-box--m2" for="expShare2"><span class="split-name"><i class="dot dot--m2"></i>' + esc(displayName(1)) + '</span><span class="money-input"><input class="input" id="expShare2" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="' + share2Val + '" data-exp-field="share2"><span class="money-input-suffix">₽</span></span></label>' +
      '</div>' +
      '<div class="split-preview"><div class="split-preview-bar"><span class="sp-m1"></span><span class="sp-m2"></span></div>' +
      '<div class="split-preview-meta"><span>Вместе: <b data-split-total>' + money(parseMoney(share1Val) + parseMoney(share2Val)) + '</b></span><span>Сумма статьи: <b data-split-amount>' + money(parseMoney(amountVal)) + '</b></span></div></div>' +
      '</fieldset>' +
      '<div id="expenseParts">' + partsSectionHTML() + '</div>' +
      '<p class="form-error" id="expenseFormError" role="alert" hidden></p>' +
      '<div class="modal-actions">' + deleteBtn +
      '<div class="modal-actions-right"><button type="button" class="btn btn-secondary" data-action="close-modal">Отмена</button>' +
      '<button type="submit" class="btn btn-primary" id="expenseSubmitBtn">' + (existing ? 'Сохранить' : 'Добавить статью') + '</button></div></div>' +
      '</form></div></div>';
  }

  function renderConfirmModal() {
    const tone = modal.tone || 'primary';
    return '<div class="modal modal--sm" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
      '<div class="modal-head"><div><h2 class="modal-title" id="modalTitle">' + esc(modal.title) + '</h2></div>' +
      '<button type="button" class="icon-btn modal-close" data-action="close-modal" aria-label="Закрыть">' + icon('close') + '</button></div>' +
      '<div class="modal-body"><div class="confirm-badge confirm-badge--' + tone + '">' + icon(modal.icon || 'alert') + '</div>' +
      '<p class="confirm-text">' + esc(modal.message) + '</p>' +
      '<div class="modal-actions modal-actions--end"><button type="button" class="btn btn-secondary" data-action="close-modal" data-autofocus>Отмена</button>' +
      '<button type="button" class="btn ' + (tone === 'danger' ? 'btn-danger' : 'btn-primary') + '" data-action="confirm-action">' + esc(modal.confirmLabel) + '</button></div></div></div>';
  }

  function renderDataModal() {
    const hasCloud = cloudHasConfig();
    const signedOut = hasCloud && !cloudUser;
    const cloudSection = hasCloud ? cloudPanelHTML() : '';
    const intro = hasCloud
      ? '<div class="data-divider data-divider--first"><span>Резервная копия</span></div>'
      : '<div class="data-hero"><span class="data-hero-icon">' + icon('shield') + '</span><div><strong>Всё хранится в вашем браузере</strong><p>План не отправляется на сервер и сохраняется автоматически. Чтобы перенести его на другое устройство, скачайте резервную копию.</p></div></div>';
    return '<div class="modal modal--md" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
      '<div class="modal-head"><div><div class="card-eyebrow">Настройки</div><h2 class="modal-title" id="modalTitle">Данные бюджета</h2><p class="modal-sub">' + (hasCloud ? 'Синхронизация, резервная копия и управление планом' : 'Резервная копия и управление планом') + '</p></div>' +
      '<button type="button" class="icon-btn modal-close" data-action="close-modal" aria-label="Закрыть"' + (signedOut ? '' : ' data-autofocus') + '>' + icon('close') + '</button></div>' +
      '<div class="modal-body">' +
      cloudSection +
      intro +
      '<div class="data-actions">' +
      '<button type="button" class="data-action" data-action="export-data"><span class="data-action-icon">' + icon('download') + '</span><span class="data-action-text"><strong>Скачать резервную копию</strong><small>Файл JSON со всеми доходами, статьями и целями</small></span>' + icon('chevron-right') + '</button>' +
      '<button type="button" class="data-action" data-action="trigger-import"><span class="data-action-icon">' + icon('upload') + '</span><span class="data-action-text"><strong>Загрузить из файла</strong><small>Восстановить план из сохранённой копии</small></span>' + icon('chevron-right') + '</button>' +
      '<input type="file" id="importFile" class="visually-hidden" accept="application/json,.json" tabindex="-1">' +
      '</div>' +
      '<div class="data-divider"><span>Управление данными</span></div>' +
      '<div class="data-danger-actions">' +
      '<button type="button" class="btn btn-secondary btn-block" data-action="ask-reset-demo">' + icon('reset') + 'Загрузить демо-данные</button>' +
      '<button type="button" class="btn btn-danger-soft btn-block" data-action="ask-clear-data">' + icon('trash') + 'Очистить все данные</button>' +
      '</div>' +
      '<p class="data-footnote">Демо-данные заменят текущий план примером с Анной и Иваном. Очистка удалит все доходы, статьи и цель накоплений.' + (hasCloud && cloudUser ? ' Если включена синхронизация, изменения также сохранятся в облако.' : '') + '</p>' +
      '</div></div>';
  }

  function renderCloudClaimModal() {
    const err = cloudStatus.state === 'error' ? '<div class="cloud-message cloud-message--error" id="cloudClaimError">' + esc(cloudStatus.message) + '</div>' : '';
    return '<div class="modal modal--sm" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
      '<div class="modal-head"><div><div class="card-eyebrow">Синхронизация</div><h2 class="modal-title" id="modalTitle">Сохранить бюджет в облако?</h2></div>' +
      '<button type="button" class="icon-btn modal-close" data-action="close-modal" aria-label="Закрыть">' + icon('close') + '</button></div>' +
      '<div class="modal-body"><div class="confirm-badge confirm-badge--cloud">' + icon('cloud') + '</div>' +
      '<p class="confirm-text">Вы вошли как <strong>' + esc(cloudUser ? cloudUser.email : '') + '</strong>. В облаке пока нет сохранённого бюджета. Загрузить текущие данные с этого устройства?</p>' +
      '<p class="cloud-claim-note">Если вы открыли письмо на другом устройстве и хотите загрузить бюджет, созданный ранее, нажмите «Не сейчас» и войдите на том устройстве, где данные уже есть.</p>' +
      err +
      '<div class="modal-actions modal-actions--end"><button type="button" class="btn btn-secondary" data-action="close-modal">Не сейчас</button>' +
      '<button type="button" class="btn btn-primary" data-action="cloud-upload-local" data-autofocus>' + (cloudUploading ? 'Загружаем…' : 'Загрузить в облако') + '</button></div></div></div>';
  }

  function renderDayModal(calc, key) {
    const date = parseDateKey(key);
    const period = getPeriodForDateInCycle(date, calc);
    const isToday = key === dateKey(new Date());
    return '<div class="modal modal--day" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
      '<div class="modal-head"><div><div class="card-eyebrow">Период ' + period + ' · ' + formatPeriodDates(period, calc.year, calc.monthIndex) + '</div>' +
      '<h2 class="modal-title" id="modalTitle">' + date.getDate() + ' ' + MONTHS_GEN[date.getMonth()] + '</h2>' +
      '<p class="modal-sub">' + WEEKDAYS_FULL[date.getDay()] + (isToday ? ' · сегодня' : '') + '</p></div>' +
      '<button type="button" class="icon-btn modal-close" data-action="close-modal" aria-label="Закрыть" data-autofocus>' + icon('close') + '</button></div>' +
      '<div class="modal-body"><div class="day-events-list">' + dayEventsHTML(calc, key) + '</div></div></div>';
  }

  function renderModal(calc) {
    const root = document.getElementById('modalRoot');
    if (!modal) {
      root.innerHTML = '';
      return;
    }
    let html = '';
    switch (modal.type) {
      case 'expense': html = renderExpenseModal(calc); break;
      case 'confirm': html = renderConfirmModal(); break;
      case 'data': html = renderDataModal(); break;
      case 'cloud-claim': html = renderCloudClaimModal(); break;
      case 'day': html = renderDayModal(calc, modal.key); break;
      default: html = '';
    }
    root.innerHTML = html ? '<div class="modal-backdrop">' + html + '</div>' : '';
  }

  function closeModal() {
    if (!modal) return;
    modal = null;
    expenseDraft = null;
    renderApp();
  }

  function focusModal() {
    requestAnimationFrame(function () {
      const root = document.getElementById('modalRoot');
      if (!root) return;
      const target = root.querySelector('[data-autofocus]') || root.querySelector('.modal-close') || root.querySelector('button, input, select');
      if (target) {
        try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); }
      }
    });
  }

  // ───────────────────────────── Сборка приложения ─────────────────────────────

  function renderShell(calc) {
    return '<div class="app-shell">' + renderSidebar(calc) +
      '<div class="main-wrap">' + renderTopbar(calc) + renderMobileHeader(calc) +
      '<main class="view" id="viewRoot">' + renderView(calc) + '</main>' +
      '</div>' + renderBottomNav() + '</div>';
  }

  function renderView(calc) {
    switch (currentView) {
      case 'income': return renderIncomeView(calc);
      case 'expenses': return renderExpensesView(calc);
      case 'calendar': return renderCalendarView(calc);
      case 'savings': return renderSavingsView(calc);
      default: return renderOverview(calc);
    }
  }

  function renderApp(opts) {
    opts = opts || {};
    const scrollY = window.scrollY;
    const calc = getCycleData(state);
    document.getElementById('app').innerHTML = renderShell(calc);
    renderModal(calc);
    document.body.classList.toggle('modal-open', !!modal);
    if (opts.scrollTop) window.scrollTo(0, 0);
    else window.scrollTo(0, scrollY);
    if (modal) focusModal();
  }

  function navigate(view) {
    if (!VIEWS[view]) return;
    currentView = view;
    modal = null;
    expenseDraft = null;
    if (view === 'calendar') selectedDayKey = null;
    renderApp({ scrollTop: true });
  }

  function changeMonth(delta) {
    state.ui.month = addMonthsYm(state.ui.month, delta);
    selectedDayKey = null;
    saveState();
    renderApp();
  }

  function goToday() {
    state.ui.month = currentYm();
    selectedDayKey = dateKey(new Date());
    saveState();
    renderApp();
  }

  // ───────────────────────────── Точечные обновления ─────────────────────────────

  function formatMoneyField(el) {
    const raw = el.value;
    const caret = typeof el.selectionStart === 'number' ? el.selectionStart : raw.length;
    const digitsBefore = raw.slice(0, caret).replace(/\D/g, '').length;
    const digits = raw.replace(/\D/g, '').slice(0, 12);
    const num = digits ? Math.min(parseInt(digits, 10), MAX_AMOUNT) : 0;
    const formatted = digits ? fmt(num) : '';
    el.value = formatted;
    if (digits && document.activeElement === el) {
      let pos = 0;
      let count = 0;
      while (pos < formatted.length && count < Math.min(digitsBefore, digits.length)) {
        if (/\d/.test(formatted.charAt(pos))) count++;
        pos++;
      }
      try { el.setSelectionRange(pos, pos); } catch (err) { /* noop */ }
    }
    return num;
  }

  function updateIncomeLive() {
    const calc = getCycleData(state);
    const summary = document.getElementById('incomeSummary');
    if (summary) summary.innerHTML = incomeSummaryInner(calc);
    [0, 1].forEach(function (i) {
      const total = document.getElementById('memberTotal' + i);
      if (total) total.textContent = money(memberIncome(i));
      const share = document.getElementById('memberShare' + i);
      if (share) share.innerHTML = memberShareInner(i, calc);
      const avatar = document.querySelector('[data-avatar="' + i + '"]');
      if (avatar) avatar.textContent = memberInitials(i);
    });
  }

  function updateSavingsLive() {
    const calc = getCycleData(state);
    const goal = document.getElementById('goalDerived');
    if (goal) goal.innerHTML = goalDerivedHTML(calc);
    const summary = document.getElementById('projectionSummary');
    if (summary) summary.innerHTML = projectionSummaryHTML(calc);
    const chart = document.getElementById('projectionChart');
    if (chart) chart.innerHTML = projectionChartHTML(calc);
    document.querySelectorAll('[data-action="set-horizon"]').forEach(function (btn) {
      if (btn.classList.contains('horizon-opt')) {
        const active = Number(btn.dataset.months) === state.savings.horizon;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    });
  }

  // ── форма статьи (модальное окно) ──

  function expField(name) { return document.querySelector('[data-exp-field="' + name + '"]'); }
  function parseExpField(name) { const el = expField(name); return el ? parseMoney(el.value) : 0; }

  function setExpFieldValue(name, value) {
    const el = expField(name);
    if (el) el.value = value === '' ? '' : fmt(value);
  }

  function splitByIncome(amount) {
    const inc1 = memberIncome(0);
    const inc2 = memberIncome(1);
    const total = inc1 + inc2;
    if (total <= 0) return Math.floor(amount / 2);
    return clamp(Math.round(amount * inc1 / total), 0, amount);
  }

  function updateExpenseSplitUI() {
    if (!expenseDraft) return;
    const amount = parseExpField('amount');
    const s1 = parseExpField('share1');
    const s2 = parseExpField('share2');
    const total = s1 + s2;
    const base = Math.max(total, 1);
    const p1 = total > 0 ? s1 / base * 100 : 0;
    const p2 = total > 0 ? s2 / base * 100 : 0;
    const bar = document.querySelector('.split-preview-bar');
    if (bar) {
      const m1 = bar.querySelector('.sp-m1');
      const m2 = bar.querySelector('.sp-m2');
      if (m1) m1.style.width = p1.toFixed(2) + '%';
      if (m2) m2.style.width = p2.toFixed(2) + '%';
    }
    const totalEl = document.querySelector('[data-split-total]');
    if (totalEl) totalEl.textContent = money(total);
    const amountEl = document.querySelector('[data-split-amount]');
    if (amountEl) amountEl.textContent = money(amount);
    document.querySelectorAll('[data-split-preset]').forEach(function (btn) {
      const active = btn.dataset.splitPreset === expenseDraft.splitMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function recalcSplitFromAmount(amount) {
    if (amount <= 0) {
      setExpFieldValue('share1', '');
      setExpFieldValue('share2', '');
      expenseDraft.lastAmount = 0;
      expenseDraft.lastShare1 = 0;
      return;
    }
    let s1;
    if (expenseDraft.splitMode === 'half') s1 = Math.floor(amount / 2);
    else if (expenseDraft.splitMode === 'income') s1 = splitByIncome(amount);
    else {
      const ratio = expenseDraft.lastAmount > 0 ? expenseDraft.lastShare1 / expenseDraft.lastAmount : 0.5;
      s1 = clamp(Math.round(amount * ratio), 0, amount);
    }
    setExpFieldValue('share1', s1);
    setExpFieldValue('share2', amount - s1);
    expenseDraft.lastAmount = amount;
    expenseDraft.lastShare1 = s1;
  }

  function recalcPartsForTotal(oldTotal, newTotal) {
    if (!expenseDraft || !Array.isArray(expenseDraft.parts) || !expenseDraft.parts.length) return;
    const parts = expenseDraft.parts;
    if (parts.length === 1) {
      parts[0].amount = Math.max(0, newTotal);
      return;
    }
    if (oldTotal <= 0) distributePartsEvenly(parts, newTotal);
    else scalePartsToTotal(parts, newTotal);
  }

  function handlePartAmountInput(el) {
    if (!expenseDraft || !Array.isArray(expenseDraft.parts)) return;
    const idx = Number(el.dataset.partIndex);
    const parts = expenseDraft.parts;
    if (!parts[idx] || idx === parts.length - 1) return;
    hideFormError();
    const total = parseExpField('amount');
    const raw = formatMoneyField(el);
    let others = 0;
    for (let i = 0; i < parts.length - 1; i++) if (i !== idx) others += parts[i].amount;
    const maxVal = Math.max(0, total - others - 1);
    const val = Math.min(raw, maxVal);
    parts[idx].amount = val;
    let editableSum = 0;
    for (let j = 0; j < parts.length - 1; j++) editableSum += parts[j].amount;
    parts[parts.length - 1].amount = Math.max(0, total - editableSum);
    if (val !== raw) el.value = fmt(val);
    updatePartsUI();
  }

  function addExpensePart() {
    if (!expenseDraft || !Array.isArray(expenseDraft.parts) || expenseDraft.parts.length >= MAX_PARTS) return;
    hideFormError();
    const parts = expenseDraft.parts;
    const lastDay = parts[parts.length - 1].day;
    const newDay = lastDay === 10 ? 25 : lastDay === 25 ? 10 : (lastDay <= 15 ? 25 : 15);
    parts.push({ day: newDay, amount: 0 });
    distributePartsEvenly(parts, parseExpField('amount'));
    renderPartsSection();
    updatePartsUI();
  }

  function removeExpensePart(index) {
    if (!expenseDraft || !Array.isArray(expenseDraft.parts) || expenseDraft.parts.length <= 1) return;
    const parts = expenseDraft.parts;
    if (!parts[index]) return;
    hideFormError();
    const total = parseExpField('amount');
    parts.splice(index, 1);
    if (parts.length === 1) parts[0].amount = Math.max(0, total);
    else scalePartsToTotal(parts, total);
    renderPartsSection();
    updatePartsUI();
  }

  function splitPartsEvenly() {
    if (!expenseDraft || !Array.isArray(expenseDraft.parts) || expenseDraft.parts.length < 2) return;
    hideFormError();
    distributePartsEvenly(expenseDraft.parts, parseExpField('amount'));
    renderPartsSection();
    updatePartsUI();
  }

  function syncPartsFromDOM() {
    if (!expenseDraft) return;
    const rows = document.querySelectorAll('.part-row');
    if (!rows.length) return;
    const parts = [];
    rows.forEach(function (row) {
      const dayEl = row.querySelector('[data-part-field="day"]');
      const amountEl = row.querySelector('[data-part-field="amount"]');
      parts.push({
        day: clamp(parseInt(dayEl ? dayEl.value : '15', 10) || 15, 1, 31),
        amount: parseMoney(amountEl ? amountEl.value : '')
      });
    });
    if (parts.length) expenseDraft.parts = parts;
  }

  function handleExpenseFieldInput(el) {
    if (!expenseDraft) return;
    hideFormError();
    const field = el.dataset.expField;
    if (field === 'amount') {
      const oldAmount = expenseDraft.lastAmount || 0;
      const amount = parseMoney(el.value);
      recalcPartsForTotal(oldAmount, amount);
      recalcSplitFromAmount(amount);
      updateExpenseSplitUI();
      updatePartsUI();
    } else if (field === 'share1') {
      const amount = parseExpField('amount');
      const s1 = clamp(parseMoney(el.value), 0, amount);
      setExpFieldValue('share2', amount - s1);
      expenseDraft.splitMode = 'manual';
      expenseDraft.lastAmount = amount;
      expenseDraft.lastShare1 = s1;
      updateExpenseSplitUI();
    } else if (field === 'share2') {
      const amount = parseExpField('amount');
      const s2 = clamp(parseMoney(el.value), 0, amount);
      setExpFieldValue('share1', amount - s2);
      expenseDraft.splitMode = 'manual';
      expenseDraft.lastAmount = amount;
      expenseDraft.lastShare1 = amount - s2;
      updateExpenseSplitUI();
    }
  }

  function applySplitPreset(preset) {
    if (!expenseDraft) return;
    hideFormError();
    expenseDraft.splitMode = preset;
    const amount = parseExpField('amount');
    if (preset === 'half' || preset === 'income') {
      const s1 = preset === 'half' ? Math.floor(amount / 2) : splitByIncome(amount);
      setExpFieldValue('share1', s1);
      setExpFieldValue('share2', amount - s1);
      expenseDraft.lastAmount = amount;
      expenseDraft.lastShare1 = s1;
    }
    updateExpenseSplitUI();
  }

  function formatExpenseModalFields() {
    if (!expenseDraft || modal && modal.type !== 'expense') return;
    const amount = parseExpField('amount');
    let s1 = clamp(parseExpField('share1'), 0, amount);
    let s2 = amount - s1;
    setExpFieldValue('amount', amount);
    setExpFieldValue('share1', s1);
    setExpFieldValue('share2', s2);
    expenseDraft.lastAmount = amount;
    expenseDraft.lastShare1 = s1;
    updateExpenseSplitUI();
    updatePartsUI();
  }

  function showFormError(message) {
    const el = document.getElementById('expenseFormError');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
  }
  function hideFormError() {
    const el = document.getElementById('expenseFormError');
    if (el) { el.hidden = true; el.textContent = ''; }
  }

  function submitExpenseForm() {
    if (!expenseDraft) return;
    const nameEl = document.getElementById('expName');
    const amountEl = expField('amount');
    const name = (nameEl ? nameEl.value : '').trim().slice(0, 40);
    const amount = parseMoney(amountEl ? amountEl.value : '');
    const s1 = parseMoney(expField('share1') ? expField('share1').value : '');
    const s2 = parseMoney(expField('share2') ? expField('share2').value : '');
    if (!name) { showFormError('Введите название статьи.'); if (nameEl) nameEl.focus(); return; }
    if (amount <= 0) { showFormError('Укажите сумму статьи больше нуля.'); if (amountEl) amountEl.focus(); return; }
    if (s1 + s2 !== amount) { showFormError('Сумма взносов должна совпадать с суммой статьи.'); return; }
    syncPartsFromDOM();
    const parts = (expenseDraft.parts || []).map(function (p) {
      return { day: clamp(Math.round(Number(p.day)) || 15, 1, 31), amount: clampAmount(p.amount) };
    });
    if (!parts.length) { showFormError('Добавьте хотя бы один платёж в графике.'); return; }
    if (parts.some(function (p) { return p.amount <= 0; })) {
      showFormError('Каждая часть платежа должна быть больше нуля. Уменьшите другую часть или удалите лишний платёж.');
      return;
    }
    const partsSum = parts.reduce(function (sum, p) { return sum + p.amount; }, 0);
    if (partsSum !== amount) { showFormError('Сумма платежей по датам должна совпадать с суммой статьи.'); return; }
    const dueDay = parts[0].day;
    const iconName = expenseDraft.icon || (expenseDraft.kind === 'savings' ? 'piggy' : 'wallet');
    if (expenseDraft.kind === 'savings') {
      state.savingsItem = normalizeItem({ id: 'savings', name: name, amount: amount, share1: s1, dueDay: dueDay, icon: iconName, parts: parts }, 'savings');
      showToast('Статья накоплений сохранена');
    } else if (expenseDraft.id) {
      const idx = state.expenses.findIndex(function (e) { return e.id === expenseDraft.id; });
      if (idx !== -1) state.expenses[idx] = normalizeItem({ id: expenseDraft.id, name: name, amount: amount, share1: s1, dueDay: dueDay, icon: iconName, parts: parts }, 'expense');
      showToast('Изменения сохранены');
    } else {
      state.expenses.push(normalizeItem({ id: uid('exp'), name: name, amount: amount, share1: s1, dueDay: dueDay, icon: iconName, parts: parts }, 'expense'));
      showToast('Статья добавлена');
    }
    modal = null;
    expenseDraft = null;
    saveState();
    renderApp();
  }

  function deleteExpense(id) {
    const entry = state.expenses.find(function (e) { return e.id === id; });
    if (!entry) return;
    state.expenses = state.expenses.filter(function (e) { return e.id !== id; });
    modal = null;
    expenseDraft = null;
    saveState();
    renderApp();
    showToast('Статья «' + entry.name + '» удалена');
  }

  // ───────────────────────────── Экспорт / импорт ─────────────────────────────

  function exportData() {
    const payload = {
      app: 'tandem-budget',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: { members: state.members, expenses: state.expenses, savingsItem: state.savingsItem, savings: state.savings }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tandem-budget-' + dateKey(new Date()) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    showToast('Резервная копия скачана');
  }

  function importDataFromFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result));
        const data = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        if (!data || !Array.isArray(data.members) || !Array.isArray(data.expenses)) throw new Error('bad file');
        const preservedMonth = state.ui.month;
        const next = normalizeState(Object.assign({}, data, { ui: { month: preservedMonth } }));
        state = next;
        modal = null;
        expenseDraft = null;
        selectedDayKey = null;
        saveState();
        renderApp();
        showToast('Данные загружены из файла');
      } catch (err) {
        const input = document.getElementById('importFile');
        if (input) input.value = '';
        showToast('Не удалось прочитать файл. Проверьте, что это резервная копия.', 'error');
      }
    };
    reader.onerror = function () { showToast('Не удалось открыть файл', 'error'); };
    reader.readAsText(file);
  }

  // ───────────────────────────── Облачная синхронизация ─────────────────────────────

  function cloudHasConfig() { return !!(cloud && CLOUD_CONFIG.url && CLOUD_CONFIG.key); }

  function getAppUrl() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return undefined;
    return location.origin + location.pathname.replace(/index\.html$/i, '');
  }

  function budgetSnapshot() {
    return {
      version: 2,
      members: state.members.map(function (m) {
        return { id: m.id, name: m.name, salary: clampAmount(m.salary), advance: clampAmount(m.advance) };
      }),
      expenses: state.expenses.map(function (it) {
        return {
          id: it.id, name: it.name, amount: it.amount, share1: it.share1, dueDay: it.dueDay, icon: it.icon,
          parts: (it.parts || []).map(function (p) { return { day: p.day, amount: p.amount }; })
        };
      }),
      savingsItem: {
        id: 'savings', name: state.savingsItem.name, amount: state.savingsItem.amount,
        share1: state.savingsItem.share1, dueDay: state.savingsItem.dueDay, icon: state.savingsItem.icon,
        parts: (state.savingsItem.parts || []).map(function (p) { return { day: p.day, amount: p.amount }; })
      },
      savings: {
        goalName: state.savings.goalName, initial: state.savings.initial,
        target: state.savings.target, horizon: state.savings.horizon
      }
    };
  }

  function cloudTimeLabel(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return ' · ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  function translateCloudError(error) {
    const msg = (error && (error.message || error.error_description || error.msg)) || '';
    const low = msg.toLowerCase();
    if (low.indexOf('invalid login credentials') !== -1) return 'Неверный e-mail или пароль.';
    if (low.indexOf('email not confirmed') !== -1) return 'Почта ещё не подтверждена. Перейдите по ссылке из письма, затем войдите.';
    if (low.indexOf('user already registered') !== -1 || low.indexOf('already been registered') !== -1) return 'Аккаунт с таким e-mail уже существует. Нажмите «Войти».';
    if (low.indexOf('password') !== -1 && (low.indexOf('6') !== -1 || low.indexOf('least') !== -1 || low.indexOf('short') !== -1)) return 'Пароль должен содержать минимум 6 символов.';
    if (low.indexOf('invalid email') !== -1 || low.indexOf('unable to validate email') !== -1) return 'Проверьте правильность e-mail.';
    if (low.indexOf('rate limit') !== -1 || low.indexOf('too many') !== -1) return 'Слишком много попыток. Попробуйте чуть позже.';
    if (low.indexOf('failed to fetch') !== -1 || low.indexOf('network') !== -1) return 'Нет связи с облаком. Проверьте интернет и попробуйте снова.';
    return msg || 'Не удалось выполнить действие. Попробуйте ещё раз.';
  }

  function cloudStatusLineHTML() {
    return '<div class="cloud-status cloud-status--' + (cloudStatus.state || 'signed-out') + '" id="cloudSyncStatus"><span class="cloud-dot"></span><span>' + esc(cloudStatus.message || '') + '</span></div>';
  }

  function updateCloudUI() {
    const el = document.getElementById('cloudSyncStatus');
    if (!el) return;
    el.className = 'cloud-status cloud-status--' + (cloudStatus.state || 'signed-out');
    const text = el.querySelector('span:last-child');
    if (text) text.textContent = cloudStatus.message || '';
  }

  function familyPanelHTML() {
    if (!cloudFamily || !cloudFamily.id) return '';
    const members = Array.isArray(cloudFamily.members) ? cloudFamily.members : [];
    const memberRows = members.map(function (m) {
      const isOwner = m.role === 'owner';
      const isMe = cloudUser && m.user_id === cloudUser.id;
      const email = m.email || 'Участник';
      const shortName = email.split('@')[0];
      return '<div class="family-member">' +
        '<span class="family-member-avatar">' + esc(initials(shortName)) + '</span>' +
        '<span class="family-member-email">' + esc(email) + (isMe ? ' <small>это вы</small>' : '') + '</span>' +
        (isOwner ? '<span class="mini-tag mini-tag--gold">владелец</span>' : '') +
        '</div>';
    }).join('');
    return '<div class="family-block">' +
      '<div class="family-head"><span class="family-icon">' + icon('users') + '</span><div><strong>Семья</strong><p>Все участники семьи видят один и тот же бюджет и могут его менять.</p></div></div>' +
      '<div class="family-code-row"><div class="family-code-main"><span class="field-label">Код приглашения</span><div class="family-code" id="familyInviteCode">' + esc(cloudFamily.invite_code) + '</div></div>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="family-copy-code">' + icon('copy') + 'Скопировать</button></div>' +
      '<div class="family-members"><div class="field-label">Участники <span class="family-count">' + members.length + '</span></div>' + memberRows + '</div>' +
      '<form id="familyJoinForm" class="family-join-form" novalidate>' +
      '<label class="field" for="familyCodeInput"><span class="field-label">Войти в другую семью по коду</span>' +
      '<input class="input family-code-input" id="familyCodeInput" type="text" maxlength="12" autocomplete="off" spellcheck="false" placeholder="Например, A1B2C3D4"></label>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="family-join">Присоединиться</button></form>' +
      '<p class="family-note">Передайте код второму участнику — он введёт его в своём аккаунте и увидит этот же бюджет. Если у аккаунта уже был свой облачный бюджет, при присоединении он заменится общим.</p>' +
      '<p class="cloud-message family-message" id="familyNotice" role="status" hidden></p>' +
      '</div>';
  }

  function cloudPanelHTML() {
    if (!cloudHasConfig()) return '';
    if (cloudUser && cloudLoadedUserId === cloudUser.id) {
      const actionBtn = cloudRowReady
        ? '<button type="button" class="btn btn-secondary btn-sm" data-action="cloud-save-now">' + icon('reset') + 'Сохранить в облако</button>'
        : '<button type="button" class="btn btn-primary btn-sm" data-action="cloud-upload-local">' + icon('upload') + 'Загрузить бюджет в облако</button>';
      const note = cloudRowReady
        ? 'Изменения сохраняются в облако автоматически. На другом устройстве войдите в этот же аккаунт или присоединитесь к семье по коду — бюджет загрузится сам.'
        : 'В облаке пока нет данных для этой семьи. Загрузите текущий бюджет, чтобы открывать его на других устройствах.';
      return '<div class="cloud-card">' +
        '<div class="cloud-head"><span class="cloud-icon">' + icon('cloud') + '</span><div class="cloud-head-main"><strong>' + esc(cloudUser.email || 'Аккаунт') + '</strong>' + cloudStatusLineHTML() + '</div></div>' +
        '<div class="cloud-actions">' + actionBtn +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="cloud-signout">' + icon('log-out') + 'Выйти</button></div>' +
        '<p class="cloud-note">' + note + '</p>' +
        familyPanelHTML() + '</div>';
    }
    if (cloudUser) {
      const retryBtn = cloudStatus.state === 'error'
        ? '<button type="button" class="btn btn-secondary btn-sm" data-action="cloud-retry-load">' + icon('reset') + 'Повторить</button>'
        : '';
      return '<div class="cloud-card">' +
        '<div class="cloud-head"><span class="cloud-icon">' + icon('cloud') + '</span><div class="cloud-head-main"><strong>' + esc(cloudUser.email || 'Аккаунт') + '</strong>' + cloudStatusLineHTML() + '</div></div>' +
        '<div class="cloud-actions">' + retryBtn +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="cloud-signout">' + icon('log-out') + 'Выйти</button></div></div>';
    }
    return '<div class="cloud-card">' +
      '<div class="cloud-head"><span class="cloud-icon">' + icon('cloud') + '</span><div class="cloud-head-main"><strong>Синхронизация между устройствами</strong>' +
      '<p>Войдите в один аккаунт на телефоне и компьютере — бюджет будет сохраняться в облаке автоматически. А чтобы один бюджет был доступен с разных аккаунтов, создайте семью и пригласите второго участника по коду.</p></div></div>' +
      '<form id="cloudAuthForm" class="cloud-form" novalidate>' +
      '<label class="field" for="authEmail"><span class="field-label">E-mail</span><input class="input" id="authEmail" type="email" autocomplete="email" placeholder="you@example.com" data-autofocus></label>' +
      '<label class="field" for="authPassword"><span class="field-label">Пароль</span><input class="input" id="authPassword" type="password" autocomplete="current-password" placeholder="Минимум 6 символов"></label>' +
      '<div class="cloud-auth-actions"><button type="button" class="btn btn-primary" data-action="cloud-signin">Войти</button>' +
      '<button type="button" class="btn btn-secondary" data-action="cloud-signup">Создать аккаунт</button></div>' +
      '<p class="cloud-message" id="authNotice" role="status" hidden></p>' +
      '<p class="cloud-note">При создании аккаунта придёт письмо для подтверждения почты. Откройте ссылку из письма в этом же браузере, затем войдите.</p>' +
      '</form></div>';
  }

  function showFamilyNotice(text, tone) {
    const el = document.getElementById('familyNotice');
    if (!el) return;
    el.textContent = text;
    el.className = 'cloud-message family-message cloud-message--' + (tone || 'info');
    el.hidden = false;
  }

  async function copyFamilyCode() {
    if (!cloudFamily || !cloudFamily.invite_code) return;
    const code = cloudFamily.invite_code;
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
        copied = true;
      }
    } catch (err) {
      copied = false;
    }
    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { copied = document.execCommand('copy'); } catch (err2) { copied = false; }
      ta.remove();
    }
    if (copied) showToast('Код приглашения скопирован: ' + code);
    else showToast('Не удалось скопировать автоматически. Код: ' + code, 'error');
  }

  async function handleFamilyJoin() {
    if (!cloud || !cloudUser || !cloudFamily || familyBusy) return;
    const input = document.getElementById('familyCodeInput');
    const code = input ? input.value.trim().toUpperCase().replace(/\s+/g, '') : '';
    if (!code) {
      showFamilyNotice('Введите код приглашения.', 'error');
      if (input) input.focus();
      return;
    }
    familyBusy = true;
    const btn = document.querySelector('[data-action="family-join"]');
    if (btn) btn.disabled = true;
    showFamilyNotice('Присоединяемся к семье…', 'info');
    try {
      const result = await cloud.rpc('join_family_by_code', { p_code: code });
      if (result.error) throw result.error;
      clearTimeout(cloudSaveTimer);
      cloudSaveTimer = null;
      cloudStatus = { state: 'loading', message: 'Загружаем общий бюджет…' };
      familyBusy = false;
      const ok = await startCloudSession(cloudUser.id);
      if (ok) {
        const status = result.data && result.data.status;
        showToast(status === 'already_member' ? 'Вы уже состоите в этой семье' : 'Вы присоединились к семье');
      }
    } catch (err) {
      familyBusy = false;
      const btn2 = document.querySelector('[data-action="family-join"]');
      if (btn2) btn2.disabled = false;
      let msg = (err && (err.message || err.details)) || 'Не удалось присоединиться к семье';
      if (msg.indexOf('Код приглашения не найден') !== -1) msg = 'Код приглашения не найден. Проверьте код и попробуйте снова.';
      else if (msg.indexOf('уже состоите в семье') !== -1) msg = 'Вы уже состоите в семье с другими участниками. Выйти из неё пока нельзя.';
      showFamilyNotice(msg, 'error');
    }
  }

  function showAuthNotice(text, tone) {
    const el = document.getElementById('authNotice');
    if (!el) return;
    el.textContent = text;
    el.className = 'cloud-message cloud-message--' + (tone || 'info');
    el.hidden = false;
  }

  function setAuthBusy(busy) {
    authBusy = busy;
    document.querySelectorAll('[data-action="cloud-signin"], [data-action="cloud-signup"]').forEach(function (btn) {
      btn.disabled = busy;
    });
  }

  function readAuthForm() {
    const emailEl = document.getElementById('authEmail');
    const passEl = document.getElementById('authPassword');
    const email = emailEl ? emailEl.value.trim() : '';
    const password = passEl ? passEl.value : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showAuthNotice('Введите корректный e-mail.', 'error');
      if (emailEl) emailEl.focus();
      return null;
    }
    if (!password || password.length < 6) {
      showAuthNotice('Пароль должен содержать минимум 6 символов.', 'error');
      if (passEl) passEl.focus();
      return null;
    }
    return { email: email, password: password };
  }

  async function handleCloudSignIn() {
    if (!cloud || authBusy) return;
    const creds = readAuthForm();
    if (!creds) return;
    setAuthBusy(true);
    showAuthNotice('Входим…', 'info');
    try {
      const result = await cloud.auth.signInWithPassword(creds);
      if (result.error) {
        setAuthBusy(false);
        showAuthNotice(translateCloudError(result.error), 'error');
      }
    } catch (err) {
      setAuthBusy(false);
      showAuthNotice(translateCloudError(err), 'error');
    }
  }

  async function handleCloudSignUp() {
    if (!cloud || authBusy) return;
    const creds = readAuthForm();
    if (!creds) return;
    setAuthBusy(true);
    showAuthNotice('Создаём аккаунт…', 'info');
    try {
      const options = {};
      const appUrl = getAppUrl();
      if (appUrl) options.emailRedirectTo = appUrl;
      const result = await cloud.auth.signUp({ email: creds.email, password: creds.password, options: options });
      if (result.error) {
        setAuthBusy(false);
        showAuthNotice(translateCloudError(result.error), 'error');
        return;
      }
      if (result.data && result.data.session) {
        // Вход произойдёт автоматически через onAuthStateChange.
        return;
      }
      setAuthBusy(false);
      showAuthNotice('Аккаунт создан. Мы отправили письмо на ' + creds.email + '. Подтвердите почту по ссылке из письма, затем нажмите «Войти».', 'success');
    } catch (err) {
      setAuthBusy(false);
      showAuthNotice(translateCloudError(err), 'error');
    }
  }

  async function handleCloudSignOut() {
    if (!cloud) return;
    if (cloudUser && cloudFamily && cloudRowReady && cloudLoadedUserId === cloudUser.id) {
      clearTimeout(cloudSaveTimer);
      cloudSaveTimer = null;
      await saveCloudBudget();
    }
    try {
      const result = await cloud.auth.signOut();
      if (result.error) showToast(translateCloudError(result.error), 'error');
    } catch (err) {
      showToast(translateCloudError(err), 'error');
    }
  }

  function scheduleCloudSave() {
    if (!cloud || !cloudUser || !cloudFamily || !cloudRowReady || cloudLoadedUserId !== cloudUser.id) return;
    clearTimeout(cloudSaveTimer);
    cloudStatus = { state: 'pending', message: 'Сохраняем изменения в облако…' };
    updateCloudUI();
    cloudSaveTimer = setTimeout(function () {
      cloudSaveTimer = null;
      saveCloudBudget();
    }, 750);
  }

  async function saveCloudBudget(force) {
    if (!cloud || !cloudUser || !cloudFamily || cloudLoadedUserId !== cloudUser.id) return false;
    if (!cloudRowReady && !force) return false;
    if (cloudSyncing) { cloudSaveAgain = true; return false; }
    cloudSyncing = true;
    const familyId = cloudFamily.id;
    const snapshot = budgetSnapshot();
    const nowIso = new Date().toISOString();
    const wasError = cloudStatus.state === 'error';
    cloudStatus = { state: 'saving', message: 'Сохраняем в облако…' };
    updateCloudUI();
    let ok = false;
    try {
      const result = await cloud.from(CLOUD_CONFIG.table).upsert(
        { family_id: familyId, data: snapshot, updated_at: nowIso },
        { onConflict: 'family_id' }
      ).select('updated_at');
      if (result.error) throw result.error;
      const savedRow = Array.isArray(result.data) ? result.data[0] : result.data;
      lastCloudUpdatedAt = (savedRow && savedRow.updated_at) || nowIso;
      cloudRowReady = true;
      cloudStatus = { state: 'synced', message: 'Сохранено в облако' + cloudTimeLabel(lastCloudUpdatedAt) };
      updateCloudUI();
      ok = true;
    } catch (err) {
      let msg = translateCloudError(err);
      if (msg.indexOf('Нет связи') === 0) msg = 'Нет связи с облаком — изменения сохранены на устройстве';
      else msg = 'Не удалось сохранить в облако. ' + msg;
      cloudStatus = { state: 'error', message: msg };
      updateCloudUI();
      if (!wasError) showToast('Не удалось сохранить данные в облако', 'error');
    } finally {
      cloudSyncing = false;
      if (cloudSaveAgain) {
        cloudSaveAgain = false;
        if (cloudUser && cloudFamily && cloudRowReady && cloudLoadedUserId === cloudUser.id) {
          cloudSaveTimer = setTimeout(function () { cloudSaveTimer = null; saveCloudBudget(); }, 300);
        }
      }
    }
    return ok;
  }

  async function uploadLocalToCloud() {
    if (!cloud || !cloudUser || cloudUploading) return;
    cloudUploading = true;
    const ok = await saveCloudBudget(true);
    cloudUploading = false;
    if (ok) {
      if (modal && modal.type === 'cloud-claim') modal = null;
      renderApp();
      showToast('Бюджет сохранён в облако');
    } else {
      renderApp();
    }
  }

  async function startCloudSession(userId) {
    if (!cloud || !cloudUser || cloudUser.id !== userId) return false;
    cloudLoadingUserId = userId;
    cloudLoadedUserId = null;
    cloudFamily = null;
    cloudRowReady = false;
    cloudStatus = { state: 'loading', message: 'Загружаем семью и бюджет…' };
    updateCloudUI();
    try {
      const familyResult = await cloud.rpc('family_state');
      if (familyResult.error) throw familyResult.error;
      const family = familyResult.data;
      if (!family || !family.id) throw new Error('Не удалось определить семью');
      cloudFamily = family;
      const result = await cloud.from(CLOUD_CONFIG.table)
        .select('data, updated_at')
        .eq('family_id', family.id)
        .limit(1);
      if (result.error) throw result.error;
      const cloudRow = Array.isArray(result.data) ? result.data[0] : result.data;
      cloudLoadingUserId = null;
      if (!cloudUser || cloudUser.id !== userId) return false;
      cloudLoadedUserId = userId;
      familyBusy = false;
      if (cloudRow && cloudRow.data) {
        const preservedMonth = state.ui && state.ui.month ? state.ui.month : currentYm();
        const next = normalizeState(cloudRow.data);
        next.ui = { month: preservedMonth };
        state = next;
        selectedDayKey = null;
        saveState({ skipCloud: true });
        lastCloudUpdatedAt = cloudRow.updated_at || null;
        cloudRowReady = true;
        cloudStatus = { state: 'synced', message: 'Данные загружены из облака' + cloudTimeLabel(lastCloudUpdatedAt) };
        if (modal && modal.type === 'cloud-claim') modal = null;
        renderApp();
        showToast('Бюджет загружен из облака');
      } else {
        cloudRowReady = false;
        lastCloudUpdatedAt = null;
        cloudStatus = { state: 'empty', message: 'В облаке пока нет данных' };
        modal = { type: 'cloud-claim' };
        renderApp();
      }
      return true;
    } catch (err) {
      cloudLoadingUserId = null;
      cloudLoadedUserId = null;
      cloudRowReady = false;
      cloudFamily = null;
      familyBusy = false;
      cloudStatus = { state: 'error', message: 'Не удалось загрузить данные из облака. ' + translateCloudError(err) };
      renderApp();
      showToast('Не удалось загрузить данные из облака', 'error');
      return false;
    }
  }

  function onCloudSignedIn(session) {
    if (!cloud || !session || !session.user) return;
    const user = session.user;
    const email = user.email || '';
    if (cloudUser && cloudUser.id === user.id) {
      if (email) cloudUser.email = email;
      if (cloudLoadedUserId === user.id || cloudLoadingUserId === user.id) {
        updateCloudUI();
        return;
      }
    }
    cloudUser = { id: user.id, email: email };
    cloudFamily = null;
    cloudLoadedUserId = null;
    cloudLoadingUserId = null;
    cloudRowReady = false;
    lastCloudUpdatedAt = null;
    authBusy = false;
    familyBusy = false;
    clearTimeout(cloudSaveTimer);
    cloudSaveTimer = null;
    cloudStatus = { state: 'loading', message: 'Загружаем семью и бюджет…' };
    if (modal && modal.type === 'data') renderApp();
    startCloudSession(user.id);
  }

  function onCloudSignedOut(silent) {
    const hadUser = !!cloudUser;
    clearTimeout(cloudSaveTimer);
    cloudSaveTimer = null;
    cloudUser = null;
    cloudLoadedUserId = null;
    cloudLoadingUserId = null;
    cloudRowReady = false;
    lastCloudUpdatedAt = null;
    cloudSyncing = false;
    cloudSaveAgain = false;
    cloudFetching = false;
    cloudUploading = false;
    authBusy = false;
    familyBusy = false;
    cloudFamily = null;
    cloudStatus = { state: 'signed-out', message: '' };
    if (hadUser && !silent) showToast('Вы вышли из аккаунта');
    if (modal && (modal.type === 'data' || modal.type === 'cloud-claim')) {
      if (modal.type === 'cloud-claim') modal = null;
      renderApp();
    }
  }

  function handleAuthEvent(event, session) {
    if (!cloud) return;
    if (event === 'SIGNED_OUT') {
      onCloudSignedOut();
      return;
    }
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
      if (session && session.user) onCloudSignedIn(session);
      else if (event === 'INITIAL_SESSION') onCloudSignedOut(true);
    }
  }

  async function refreshCloudIfNewer() {
    if (!cloud || !cloudUser || !cloudFamily || !cloudRowReady || cloudLoadedUserId !== cloudUser.id) return;
    if (modal || cloudSyncing || cloudFetching || cloudSaveTimer) return;
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    const familyId = cloudFamily.id;
    cloudFetching = true;
    try {
      const result = await cloud.from(CLOUD_CONFIG.table)
        .select('data, updated_at')
        .eq('family_id', familyId)
        .limit(1);
      if (result.error) throw result.error;
      const cloudRow = Array.isArray(result.data) ? result.data[0] : result.data;
      if (!cloudUser || !cloudFamily || cloudFamily.id !== familyId || !cloudRowReady) return;
      if (cloudRow && cloudRow.data) {
        const remoteTs = Date.parse(cloudRow.updated_at || '') || 0;
        const localTs = Date.parse(lastCloudUpdatedAt || '') || 0;
        if (remoteTs > localTs) {
          const preservedMonth = state.ui && state.ui.month ? state.ui.month : currentYm();
          const next = normalizeState(cloudRow.data);
          next.ui = { month: preservedMonth };
          state = next;
          selectedDayKey = null;
          saveState({ skipCloud: true });
          lastCloudUpdatedAt = cloudRow.updated_at || null;
          cloudStatus = { state: 'synced', message: 'Обновлено из облака' + cloudTimeLabel(lastCloudUpdatedAt) };
          renderApp();
          showToast('Бюджет обновлён из облака');
        }
      }
    } catch (err) {
      // Фоновое обновление не должно мешать работе приложения.
    } finally {
      cloudFetching = false;
    }
  }

  function maybeRefreshFromCloud() {
    if (!cloud || !cloudUser || !cloudFamily || !cloudRowReady) return;
    if (document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (now - lastCloudFocusSync < 8000) return;
    lastCloudFocusSync = now;
    refreshCloudIfNewer();
  }

  // ───────────────────────────── Уведомления ─────────────────────────────

  function showToast(message, tone) {
    const root = document.getElementById('toastRoot');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast' + (tone === 'error' ? ' toast--error' : '');
    el.innerHTML = '<span class="toast-icon">' + icon(tone === 'error' ? 'alert' : 'check') + '</span><span class="toast-text"></span>';
    el.querySelector('.toast-text').textContent = message;
    root.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('is-visible'); });
    setTimeout(function () {
      el.classList.remove('is-visible');
      setTimeout(function () { el.remove(); }, 260);
    }, 3200);
  }

  // ───────────────────────────── События ─────────────────────────────

  function handleSelectDay(key) {
    selectedDayKey = key;
    if (window.matchMedia('(max-width: 720px)').matches) {
      modal = { type: 'day', key: key };
      renderApp();
    } else {
      renderApp();
    }
  }

  document.addEventListener('click', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('modal-backdrop')) {
      closeModal();
      return;
    }
    const iconPick = e.target.closest('[data-icon-pick]');
    if (iconPick) {
      if (!expenseDraft) return;
      expenseDraft.icon = iconPick.dataset.iconPick;
      document.querySelectorAll('[data-icon-pick]').forEach(function (btn) {
        const active = btn === iconPick;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      return;
    }
    const presetBtn = e.target.closest('[data-split-preset]');
    if (presetBtn) {
      applySplitPreset(presetBtn.dataset.splitPreset);
      return;
    }
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    switch (action) {
      case 'navigate':
        navigate(actionEl.dataset.view);
        break;
      case 'prev-month':
        changeMonth(-1);
        break;
      case 'next-month':
        changeMonth(1);
        break;
      case 'go-today':
        goToday();
        break;
      case 'new-expense':
        openExpenseModal('expense', null);
        break;
      case 'edit-expense': {
        const id = actionEl.dataset.id;
        if (id && state.expenses.some(function (x) { return x.id === id; })) openExpenseModal('expense', id);
        break;
      }
      case 'edit-savings':
        openExpenseModal('savings', 'savings');
        break;
      case 'delete-expense': {
        const id = actionEl.dataset.id;
        const entry = state.expenses.find(function (x) { return x.id === id; });
        if (!entry) break;
        askConfirm({
          action: 'delete-expense', payload: id,
          title: 'Удалить статью?',
          message: 'Статья «' + entry.name + '» больше не будет учитываться в бюджете. Личные деньги и календарь пересчитаются.',
          confirmLabel: 'Удалить', tone: 'danger', icon: 'trash'
        });
        break;
      }
      case 'open-data':
        expenseDraft = null;
        modal = { type: 'data' };
        renderApp();
        break;
      case 'cloud-signin':
        handleCloudSignIn();
        break;
      case 'cloud-signup':
        handleCloudSignUp();
        break;
      case 'cloud-signout':
        handleCloudSignOut();
        break;
      case 'cloud-save-now':
        saveCloudBudget();
        break;
      case 'cloud-upload-local':
        uploadLocalToCloud();
        break;
      case 'cloud-retry-load':
        if (cloudUser) {
          cloudStatus = { state: 'loading', message: 'Загружаем семью и бюджет…' };
          renderApp();
          startCloudSession(cloudUser.id);
        }
        break;
      case 'family-copy-code':
        copyFamilyCode();
        break;
      case 'family-join':
        handleFamilyJoin();
        break;
      case 'add-part':
        addExpensePart();
        break;
      case 'remove-part':
        removeExpensePart(Number(actionEl.dataset.partIndex));
        break;
      case 'split-even':
        splitPartsEvenly();
        break;
      case 'close-modal':
        closeModal();
        break;
      case 'export-data':
        exportData();
        break;
      case 'trigger-import': {
        const input = document.getElementById('importFile');
        if (input) input.click();
        break;
      }
      case 'ask-reset-demo':
        askConfirm({
          action: 'reset-demo',
          title: 'Загрузить демо-данные?',
          message: 'Текущий план будет заменён примером с Анной и Иваном: доходами, статьями и целью накоплений. Это действие нельзя отменить.',
          confirmLabel: 'Загрузить демо', tone: 'primary', icon: 'reset'
        });
        break;
      case 'ask-clear-data':
        askConfirm({
          action: 'clear-data',
          title: 'Очистить все данные?',
          message: 'Будут удалены доходы, все статьи расходов, накопления и цель. Отменить это действие не получится.',
          confirmLabel: 'Очистить всё', tone: 'danger', icon: 'trash'
        });
        break;
      case 'confirm-action':
        runConfirmAction();
        break;
      case 'set-horizon': {
        const months = clamp(parseInt(actionEl.dataset.months, 10) || 12, 1, 60);
        state.savings.horizon = months;
        saveState();
        renderApp();
        break;
      }
      case 'select-day':
        if (actionEl.dataset.date) handleSelectDay(actionEl.dataset.date);
        break;
      default:
        break;
    }
  });

  function runConfirmAction() {
    if (!modal || modal.type !== 'confirm') return;
    const action = modal.action;
    const payload = modal.payload;
    if (action === 'delete-expense') {
      deleteExpense(payload);
    } else if (action === 'reset-demo') {
      const ym = state.ui.month || currentYm();
      state = normalizeState(Object.assign(demoState(ym), { ui: { month: ym } }));
      modal = null;
      expenseDraft = null;
      selectedDayKey = null;
      saveState();
      renderApp();
      showToast('Демо-данные загружены');
    } else if (action === 'clear-data') {
      const ym = state.ui.month || currentYm();
      state = normalizeState(Object.assign(emptyState(ym), { ui: { month: ym } }));
      modal = null;
      expenseDraft = null;
      selectedDayKey = null;
      saveState();
      currentView = 'overview';
      renderApp({ scrollTop: true });
      showToast('Все данные очищены');
    }
  }

  document.addEventListener('input', function (e) {
    const el = e.target;
    if (!el || !el.matches) return;
    if (el.id === 'expName') {
      hideFormError();
      return;
    }
    if (el.dataset.partField === 'amount') {
      handlePartAmountInput(el);
      return;
    }
    if (el.dataset.expField) {
      handleExpenseFieldInput(el);
      return;
    }
    const bind = el.dataset.bind;
    if (!bind) return;
    if (bind === 'member-name') {
      const idx = Number(el.dataset.index);
      if (idx === 0 || idx === 1) {
        state.members[idx].name = el.value.slice(0, 24);
        saveState();
        updateIncomeLive();
      }
    } else if (bind === 'member-salary' || bind === 'member-advance') {
      const idx = Number(el.dataset.index);
      if (idx === 0 || idx === 1) {
        state.members[idx][bind === 'member-salary' ? 'salary' : 'advance'] = formatMoneyField(el);
        saveState();
        updateIncomeLive();
      }
    } else if (bind === 'goal-name') {
      state.savings.goalName = el.value.slice(0, 48);
      saveState();
      updateSavingsLive();
    } else if (bind === 'goal-initial') {
      state.savings.initial = formatMoneyField(el);
      saveState();
      updateSavingsLive();
    } else if (bind === 'goal-target') {
      state.savings.target = formatMoneyField(el);
      saveState();
      updateSavingsLive();
    } else if (bind === 'horizon') {
      const digits = el.value.replace(/\D/g, '').slice(0, 3);
      if (el.value !== digits) el.value = digits;
      if (!digits) return;
      state.savings.horizon = clamp(parseInt(digits, 10) || 12, 1, 60);
      saveState();
      updateSavingsLive();
    }
  });

  document.addEventListener('change', function (e) {
    const el = e.target;
    if (!el || !el.matches) return;
    if (el.matches('[data-part-field="day"]')) {
      if (!expenseDraft || !Array.isArray(expenseDraft.parts)) return;
      const idx = Number(el.dataset.partIndex);
      const val = clamp(parseInt(el.value, 10) || 15, 1, 31);
      if (expenseDraft.parts[idx]) {
        expenseDraft.parts[idx].day = val;
        hideFormError();
      }
    } else if (el.id === 'importFile') {
      const file = el.files && el.files[0];
      importDataFromFile(file);
    }
  });

  document.addEventListener('focusout', function (e) {
    const el = e.target;
    if (!el || !el.matches) return;
    if (el.matches('[data-bind="member-name"]')) {
      const idx = Number(el.dataset.index);
      if (idx !== 0 && idx !== 1) return;
      const trimmed = el.value.trim();
      const fallback = 'Член ' + (idx + 1);
      if (!trimmed) {
        state.members[idx].name = fallback;
        el.value = fallback;
      } else if (trimmed !== el.value) {
        state.members[idx].name = trimmed;
        el.value = trimmed;
      }
      saveState();
      updateIncomeLive();
    } else if (el.matches('[data-bind="member-salary"], [data-bind="member-advance"]')) {
      const idx = Number(el.dataset.index);
      if (idx !== 0 && idx !== 1) return;
      const field = el.dataset.bind === 'member-salary' ? 'salary' : 'advance';
      state.members[idx][field] = parseMoney(el.value);
      el.value = fmt(state.members[idx][field]);
      saveState();
      updateIncomeLive();
    } else if (el.matches('[data-bind="goal-name"]')) {
      const trimmed = el.value.trim();
      const fallback = 'Моя цель';
      if (!trimmed) {
        state.savings.goalName = fallback;
        el.value = fallback;
      } else if (trimmed !== el.value) {
        state.savings.goalName = trimmed;
        el.value = trimmed;
      }
      saveState();
      updateSavingsLive();
    } else if (el.matches('[data-bind="goal-initial"]')) {
      state.savings.initial = parseMoney(el.value);
      el.value = fmt(state.savings.initial);
      saveState();
      updateSavingsLive();
    } else if (el.matches('[data-bind="goal-target"]')) {
      state.savings.target = parseMoney(el.value);
      el.value = fmt(state.savings.target);
      saveState();
      updateSavingsLive();
    } else if (el.matches('[data-bind="horizon"]')) {
      const preset = [3, 6, 12, 24].indexOf(state.savings.horizon) !== -1;
      el.value = preset ? '' : String(state.savings.horizon);
    } else if (el.matches('[data-part-field="amount"]')) {
      if (!expenseDraft || !Array.isArray(expenseDraft.parts)) return;
      const idx = Number(el.dataset.partIndex);
      if (expenseDraft.parts[idx]) {
        el.value = fmt(expenseDraft.parts[idx].amount);
        updatePartsUI();
      }
    } else if (el.matches('[data-exp-field="amount"], [data-exp-field="share1"], [data-exp-field="share2"]')) {
      formatExpenseModalFields();
    }
  });

  document.addEventListener('submit', function (e) {
    if (e.target && e.target.id === 'expenseForm') {
      e.preventDefault();
      submitExpenseForm();
    } else if (e.target && e.target.id === 'cloudAuthForm') {
      e.preventDefault();
      handleCloudSignIn();
    } else if (e.target && e.target.id === 'familyJoinForm') {
      e.preventDefault();
      handleFamilyJoin();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal) {
      e.preventDefault();
      closeModal();
      return;
    }
    if (e.key === 'Tab' && modal) {
      const root = document.getElementById('modalRoot');
      if (!root) return;
      const items = Array.prototype.slice.call(root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(function (el) { return el.tabIndex >= 0 && el.offsetParent !== null; });
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('.cal-day[data-action="select-day"]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  // ───────────────────────────── Старт ─────────────────────────────

  window.addEventListener('storage', function (e) {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      state = normalizeState(JSON.parse(e.newValue));
      renderApp();
    } catch (err) { /* noop */ }
  });

  window.addEventListener('focus', maybeRefreshFromCloud);
  document.addEventListener('visibilitychange', maybeRefreshFromCloud);
  window.addEventListener('online', function () {
    if (cloud && cloudUser && cloudFamily && cloudRowReady) saveCloudBudget();
  });

  if (cloud) {
    cloud.auth.onAuthStateChange(function (event, session) {
      setTimeout(function () { handleAuthEvent(event, session); }, 0);
    });
  }

  renderApp({ scrollTop: true });
})();
