(() => {
  'use strict';

  // ── CHANGE THIS before sharing the link anywhere ──
  const PASSCODE = '2468';

  const LS_UNLOCK = 'cw_unlocked_v1';
  const LS_TASKS  = 'cw_tasks_v1';
  const LS_LOGS   = 'cw_logs_v1';
  const LS_EVENTS = 'cw_events_v1';

  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  const todayKey = (d = new Date()) => {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  const dateFromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

  const loadTasks  = () => { try { return JSON.parse(localStorage.getItem(LS_TASKS)) || []; } catch { return []; } };
  const saveTasks  = t => localStorage.setItem(LS_TASKS, JSON.stringify(t));
  const loadLogs   = () => { try { return JSON.parse(localStorage.getItem(LS_LOGS)) || {}; } catch { return {}; } };
  const saveLogs   = l => localStorage.setItem(LS_LOGS, JSON.stringify(l));
  const loadEvents = () => { try { return JSON.parse(localStorage.getItem(LS_EVENTS)) || []; } catch { return []; } };
  const saveEvents = e => localStorage.setItem(LS_EVENTS, JSON.stringify(e));

  let tasks  = loadTasks();
  let logs   = loadLogs(); // { taskId: { 'YYYY-MM-DD': true } }
  let events = loadEvents(); // [{ id, title, time:'HH:MM'|'', kind:'once'|'weekly', date:'YYYY-MM-DD'?, days:[0-6]? }]
  let selectedTaskId = 'all';
  let dayModalDate = null;

  // ───────────────── LOCK SCREEN ─────────────────
  function initLock() {
    const lock = $('#cwLock');
    const app = $('#cwApp');
    const form = $('#cwLockForm');
    const input = $('#cwPasscode');
    const err = $('#cwLockError');

    if (localStorage.getItem(LS_UNLOCK) === '1') {
      lock.hidden = true;
      app.hidden = false;
      initApp();
      return;
    }

    form.addEventListener('submit', e => {
      e.preventDefault();
      if (input.value === PASSCODE) {
        localStorage.setItem(LS_UNLOCK, '1');
        lock.hidden = true;
        app.hidden = false;
        err.hidden = true;
        initApp();
      } else {
        err.hidden = false;
        input.value = '';
        input.focus();
      }
    });

    $('#cwLockOut')?.addEventListener('click', () => {
      localStorage.removeItem(LS_UNLOCK);
      location.reload();
    });
  }

  let appInited = false;
  function initApp() {
    if (appInited) return;
    appInited = true;

    $('#cwLockOut').addEventListener('click', () => {
      localStorage.removeItem(LS_UNLOCK);
      location.reload();
    });

    $('#cwAddBtn').addEventListener('click', addTask);
    $('#cwNewTask').addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });

    initTabs();
    initSchedForm();
    initDayModal();
    initMonthNav();

    renderToday();
    renderHeatSelect();
    renderHeat();
    renderStats();
    renderWeek();
    renderYear();
    renderMonth();
  }

  // ───────────────── TABS ─────────────────
  function initTabs() {
    $$('.cw-tabs__btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        $$('.cw-tabs__btn').forEach(b => b.classList.toggle('is-active', b === btn));
        $$('.cw-tab').forEach(p => { p.hidden = p.dataset.tabPanel !== tab; });
        if (tab === 'week') renderWeek();
        if (tab === 'year') renderYear();
        if (tab === 'month') renderMonth();
      });
    });
  }

  function addTask() {
    const input = $('#cwNewTask');
    const name = input.value.trim();
    if (!name) return;
    tasks.push({ id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, createdAt: todayKey() });
    saveTasks(tasks);
    input.value = '';
    renderToday();
    renderHeatSelect();
    renderHeat();
    renderStats();
  }

  function removeTask(id) {
    tasks = tasks.filter(t => t.id !== id);
    saveTasks(tasks);
    delete logs[id];
    saveLogs(logs);
    if (selectedTaskId === id) selectedTaskId = 'all';
    renderToday();
    renderHeatSelect();
    renderHeat();
    renderStats();
  }

  function toggleToday(id) {
    const k = todayKey();
    logs[id] = logs[id] || {};
    if (logs[id][k]) delete logs[id][k];
    else logs[id][k] = true;
    saveLogs(logs);
    renderToday();
    renderHeat();
    renderStats();
  }

  function streakFor(id) {
    const map = logs[id] || {};
    let streak = 0;
    let d = new Date();
    // if today not done yet, start counting from yesterday (today still "in progress")
    if (!map[todayKey(d)]) d.setDate(d.getDate() - 1);
    while (map[todayKey(d)]) {
      streak++;
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }

  // ───────────────── TODAY LIST ─────────────────
  function renderToday() {
    const wrap = $('#cwToday');
    if (!tasks.length) {
      wrap.innerHTML = '<p class="cw-empty">No tasks yet — add one above to start tracking.</p>';
      return;
    }
    const k = todayKey();
    wrap.innerHTML = tasks.map(t => {
      const done = !!(logs[t.id] && logs[t.id][k]);
      const streak = streakFor(t.id);
      return `
        <div class="cw-row" data-id="${t.id}">
          <button class="cw-row__check${done ? ' is-done' : ''}" aria-label="Toggle ${t.name} for today" data-action="toggle">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
          </button>
          <span class="cw-row__name">${escapeHtml(t.name)}</span>
          <span class="cw-row__streak">${streak > 0 ? `🔥 ${streak}d streak` : 'no streak yet'}</span>
          <button class="cw-row__del" aria-label="Delete ${t.name}" data-action="delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>`;
    }).join('');

    wrap.querySelectorAll('[data-action="toggle"]').forEach(btn => {
      btn.addEventListener('click', () => toggleToday(btn.closest('.cw-row').dataset.id));
    });
    wrap.querySelectorAll('[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const row = btn.closest('.cw-row');
        if (confirm(`Delete "${tasks.find(t => t.id === row.dataset.id)?.name}" and all its history?`)) {
          removeTask(row.dataset.id);
        }
      });
    });
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ───────────────── HEATMAP TASK SELECTOR ─────────────────
  function renderHeatSelect() {
    const wrap = $('#cwHeatSelect');
    const opts = [{ id: 'all', name: 'All tasks' }, ...tasks];
    if (!opts.find(o => o.id === selectedTaskId)) selectedTaskId = 'all';
    wrap.innerHTML = opts.map(o =>
      `<button class="cw-heat-select__btn${o.id === selectedTaskId ? ' is-active' : ''}" data-id="${o.id}">${escapeHtml(o.name)}</button>`
    ).join('');
    wrap.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedTaskId = btn.dataset.id;
        renderHeatSelect();
        renderHeat();
        renderStats();
      });
    });
  }

  // ───────────────── HEATMAP ─────────────────
  function doneCountFor(dateKey) {
    if (selectedTaskId === 'all') {
      if (!tasks.length) return { done: 0, total: 0 };
      let done = 0;
      tasks.forEach(t => { if (logs[t.id] && logs[t.id][dateKey]) done++; });
      return { done, total: tasks.length };
    }
    const done = !!(logs[selectedTaskId] && logs[selectedTaskId][dateKey]);
    return { done: done ? 1 : 0, total: 1 };
  }

  function levelFor(done, total) {
    if (total === 0 || done === 0) return 0;
    const ratio = done / total;
    if (ratio >= 1) return 4;
    if (ratio >= 0.66) return 3;
    if (ratio >= 0.33) return 2;
    return 1;
  }

  function renderHeat() {
    const el = $('#cwHeat');
    const WEEKS = 53;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Align end-of-grid to the coming Saturday so columns are full weeks
    const end = new Date(today);
    end.setDate(end.getDate() + (6 - end.getDay()));
    const start = new Date(end);
    start.setDate(start.getDate() - (WEEKS * 7 - 1));

    let html = '';
    const cursor = new Date(start);
    for (let i = 0; i < WEEKS * 7; i++) {
      const key = todayKey(cursor);
      const isFuture = cursor > today;
      if (isFuture) {
        html += `<div class="cw-heat-cell is-future"></div>`;
      } else {
        const { done, total } = doneCountFor(key);
        const level = levelFor(done, total);
        const label = selectedTaskId === 'all'
          ? `${done}/${total} tasks done on ${key}`
          : `${done ? 'Done' : 'Not done'} on ${key}`;
        html += `<div class="cw-heat-cell" data-level="${level}" title="${label}"></div>`;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    el.innerHTML = html;
    el.scrollLeft = el.scrollWidth;
    const scrollWrap = el.parentElement;
    if (scrollWrap) scrollWrap.scrollLeft = scrollWrap.scrollWidth;
  }

  // ───────────────── STATS ─────────────────
  function longestStreakFor(id) {
    const map = logs[id] || {};
    const keys = Object.keys(map).filter(k => map[k]).sort();
    if (!keys.length) return 0;
    let longest = 1, cur = 1;
    for (let i = 1; i < keys.length; i++) {
      const prev = new Date(keys[i - 1]);
      const curD = new Date(keys[i]);
      const diffDays = Math.round((curD - prev) / 86400000);
      if (diffDays === 1) { cur++; longest = Math.max(longest, cur); }
      else cur = 1;
    }
    return longest;
  }

  function renderStats() {
    const wrap = $('#cwStats');
    if (!tasks.length) { wrap.innerHTML = ''; return; }

    if (selectedTaskId === 'all') {
      const totalLogged = tasks.reduce((sum, t) => sum + Object.keys(logs[t.id] || {}).filter(k => logs[t.id][k]).length, 0);
      const bestStreak = Math.max(0, ...tasks.map(t => longestStreakFor(t.id)));
      const curStreaks = tasks.map(t => streakFor(t.id));
      const activeNow = curStreaks.filter(s => s > 0).length;
      wrap.innerHTML = `
        ${stat(tasks.length, 'Tasks tracked')}
        ${stat(totalLogged, 'Total check-ins')}
        ${stat(bestStreak, 'Best streak (days)')}
        ${stat(activeNow, 'Tasks on a streak')}
      `;
    } else {
      const map = logs[selectedTaskId] || {};
      const totalLogged = Object.keys(map).filter(k => map[k]).length;
      const cur = streakFor(selectedTaskId);
      const longest = longestStreakFor(selectedTaskId);
      const t = tasks.find(t => t.id === selectedTaskId);
      const daysSinceCreated = t ? Math.max(1, Math.round((new Date(todayKey()) - new Date(t.createdAt)) / 86400000) + 1) : totalLogged;
      const rate = Math.round((totalLogged / daysSinceCreated) * 100);
      wrap.innerHTML = `
        ${stat(totalLogged, 'Total check-ins')}
        ${stat(cur, 'Current streak')}
        ${stat(longest, 'Longest streak')}
        ${stat(rate + '%', 'Consistency')}
      `;
    }
  }

  function stat(num, label) {
    return `<div class="cw-stat"><div class="cw-stat__num">${num}</div><div class="cw-stat__label">${label}</div></div>`;
  }

  // ───────────────── SCHEDULED TASKS (events) ─────────────────
  let schedSelectedDays = new Set();

  function initSchedForm() {
    const form = $('#cwSchedForm');
    const dateInput = $('#cwSchedDate');
    dateInput.value = todayKey();

    $$('#cwSchedDays .cw-day-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        const day = Number(pill.dataset.day);
        if (schedSelectedDays.has(day)) { schedSelectedDays.delete(day); pill.classList.remove('is-active'); }
        else { schedSelectedDays.add(day); pill.classList.add('is-active'); }
      });
    });

    form.addEventListener('submit', e => {
      e.preventDefault();
      const title = $('#cwSchedTitle').value.trim();
      if (!title) return;
      const time = $('#cwSchedTime').value || '';
      const date = dateInput.value || todayKey();

      if (schedSelectedDays.size) {
        addEvent({ title, time, kind: 'weekly', days: Array.from(schedSelectedDays).sort() });
      } else {
        addEvent({ title, time, kind: 'once', date });
      }

      $('#cwSchedTitle').value = '';
      $('#cwSchedTime').value = '';
      schedSelectedDays.clear();
      $$('#cwSchedDays .cw-day-pill').forEach(p => p.classList.remove('is-active'));
      renderWeek();
      renderYear();
      renderMonth();
    });
  }

  function addEvent(data) {
    events.push({ id: 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...data });
    saveEvents(events);
  }

  function removeEvent(id) {
    events = events.filter(e => e.id !== id);
    saveEvents(events);
    renderWeek();
    renderYear();
    renderMonth();
    if (dayModalDate) openDayModal(dayModalDate);
  }

  function occursOn(ev, dateObj, dateKey) {
    if (ev.kind === 'weekly') return ev.days.includes(dateObj.getDay());
    return ev.date === dateKey;
  }

  function eventsForDate(dateKey) {
    const dateObj = dateFromKey(dateKey);
    return events
      .filter(ev => occursOn(ev, dateObj, dateKey))
      .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  }

  const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function formatTime(t) {
    if (!t) return 'All day';
    const [h, m] = t.split(':').map(Number);
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
  }

  // ───────────────── WEEK AHEAD ─────────────────
  function renderWeek() {
    const wrap = $('#cwWeek');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let html = '';
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      const key = todayKey(d);
      const dayEvents = eventsForDate(key);
      const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : WEEKDAY_NAMES[d.getDay()];
      html += `
        <div class="cw-day-card">
          <div class="cw-day-card__head">
            <span class="cw-day-card__label">${label}</span>
            <span class="cw-day-card__date">${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}</span>
          </div>
          ${dayEvents.length
            ? `<ul class="cw-day-card__list">${dayEvents.map(ev => eventItemHtml(ev)).join('')}</ul>`
            : `<p class="cw-day-card__empty">Nothing scheduled</p>`}
        </div>`;
    }
    wrap.innerHTML = html;
    wrap.querySelectorAll('[data-action="del-event"]').forEach(btn => {
      btn.addEventListener('click', () => removeEvent(btn.dataset.id));
    });
  }

  function eventItemHtml(ev) {
    return `
      <li class="cw-event">
        <span class="cw-event__time">${formatTime(ev.time)}</span>
        <span class="cw-event__title">${escapeHtml(ev.title)}</span>
        ${ev.kind === 'weekly' ? '<span class="cw-event__repeat" title="Repeats weekly">↻</span>' : ''}
        <button class="cw-event__del" data-action="del-event" data-id="${ev.id}" aria-label="Delete">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </li>`;
  }

  // ───────────────── YEAR AHEAD ─────────────────
  function renderYear() {
    const today = new Date();
    const wrap = $('#cwYear');
    $('#cwYearLabel').textContent = `${MONTH_NAMES[today.getMonth()]} ${today.getFullYear()} → ${MONTH_NAMES[today.getMonth()]} ${today.getFullYear() + 1}`;

    let html = '';
    for (let i = 0; i < 12; i++) {
      const monthDate = new Date(today.getFullYear(), today.getMonth() + i, 1);
      html += renderMonthMini(monthDate, today);
    }
    wrap.innerHTML = html;

    wrap.querySelectorAll('.cw-year-day[data-key]').forEach(cell => {
      cell.addEventListener('click', () => openDayModal(cell.dataset.key));
    });
  }

  function renderMonthMini(monthDate, today) {
    const y = monthDate.getFullYear(), m = monthDate.getMonth();
    const firstDay = new Date(y, m, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const todayKeyStr = todayKey(today);

    let cells = '';
    for (let i = 0; i < startOffset; i++) cells += `<span class="cw-year-day cw-year-day--pad"></span>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const cellDate = new Date(y, m, d);
      const key = todayKey(cellDate);
      const count = eventsForDate(key).length;
      const isToday = key === todayKeyStr;
      const isPast = cellDate < new Date(today.getFullYear(), today.getMonth(), today.getDate());
      cells += `<span class="cw-year-day${isToday ? ' is-today' : ''}${isPast ? ' is-past' : ''}${count ? ' has-events' : ''}" data-key="${key}" title="${count} scheduled">${d}</span>`;
    }

    return `
      <div class="cw-year-month">
        <p class="cw-year-month__name">${MONTH_NAMES[m]} ${y}</p>
        <div class="cw-year-month__weekdays">
          <span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span>
        </div>
        <div class="cw-year-month__grid">${cells}</div>
      </div>`;
  }

  // ───────────────── DAY MODAL ─────────────────
  function initDayModal() {
    $('#cwDayModalClose').addEventListener('click', closeDayModal);
    $('#cwDayModal').addEventListener('click', e => { if (e.target.id === 'cwDayModal') closeDayModal(); });
    $('#cwDayModalAddForm').addEventListener('submit', e => {
      e.preventDefault();
      const title = $('#cwDayModalAddTitle').value.trim();
      if (!title || !dayModalDate) return;
      const time = $('#cwDayModalAddTime').value || '';
      addEvent({ title, time, kind: 'once', date: dayModalDate });
      $('#cwDayModalAddTitle').value = '';
      $('#cwDayModalAddTime').value = '';
      renderWeek();
      renderYear();
      renderMonth();
      openDayModal(dayModalDate);
    });
  }

  function openDayModal(key) {
    dayModalDate = key;
    const d = dateFromKey(key);
    $('#cwDayModalTitle').textContent = `${WEEKDAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
    const dayEvents = eventsForDate(key);
    $('#cwDayModalBody').innerHTML = dayEvents.length
      ? `<ul class="cw-day-card__list">${dayEvents.map(ev => eventItemHtml(ev)).join('')}</ul>`
      : `<p class="cw-day-card__empty">Nothing scheduled for this day.</p>`;
    $('#cwDayModalBody').querySelectorAll('[data-action="del-event"]').forEach(btn => {
      btn.addEventListener('click', () => removeEvent(btn.dataset.id));
    });
    $('#cwDayModal').hidden = false;
  }

  function closeDayModal() {
    $('#cwDayModal').hidden = true;
    dayModalDate = null;
  }

  // ───────────────── MONTH VIEW (Google Calendar-style) ─────────────────
  let monthCursor = new Date(); // first-of-month tracked via getFullYear()/getMonth()

  function initMonthNav() {
    $('#cwMonthPrev').addEventListener('click', () => { monthCursor.setMonth(monthCursor.getMonth() - 1); renderMonth(); });
    $('#cwMonthNext').addEventListener('click', () => { monthCursor.setMonth(monthCursor.getMonth() + 1); renderMonth(); });
    $('#cwMonthToday').addEventListener('click', () => { monthCursor = new Date(); renderMonth(); });

    // swipe left/right to change month on touch devices
    const grid = $('#cwMonthGrid');
    let touchStartX = null;
    grid.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; }, { passive: true });
    grid.addEventListener('touchend', e => {
      if (touchStartX === null) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) > 50) {
        monthCursor.setMonth(monthCursor.getMonth() + (dx < 0 ? 1 : -1));
        renderMonth();
      }
      touchStartX = null;
    }, { passive: true });
  }

  function renderMonth() {
    const y = monthCursor.getFullYear(), m = monthCursor.getMonth();
    const today = new Date();
    const todayKeyStr = todayKey(today);
    $('#cwMonthLabel').textContent = `${MONTH_NAMES[m]} ${y}`;

    const firstDay = new Date(y, m, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const prevMonthDays = new Date(y, m, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    let html = '';
    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - startOffset + 1;
      let cellDate, isOtherMonth = false;
      if (dayNum < 1) { cellDate = new Date(y, m - 1, prevMonthDays + dayNum); isOtherMonth = true; }
      else if (dayNum > daysInMonth) { cellDate = new Date(y, m + 1, dayNum - daysInMonth); isOtherMonth = true; }
      else cellDate = new Date(y, m, dayNum);

      const key = todayKey(cellDate);
      const dayEvents = eventsForDate(key);
      const isToday = key === todayKeyStr;

      const chips = dayEvents.slice(0, 2).map(ev =>
        `<span class="cw-month-chip">${ev.time ? `<b>${formatTime(ev.time).replace(' ', '')}</b> ` : ''}${escapeHtml(ev.title)}</span>`
      ).join('');
      const more = dayEvents.length > 2 ? `<span class="cw-month-chip cw-month-chip--more">+${dayEvents.length - 2} more</span>` : '';

      html += `
        <div class="cw-month-day${isOtherMonth ? ' is-other-month' : ''}${isToday ? ' is-today' : ''}${dayEvents.length ? ' has-events' : ''}" data-key="${key}">
          <span class="cw-month-day__num">${cellDate.getDate()}</span>
          <div class="cw-month-day__chips">${chips}${more}</div>
        </div>`;
    }
    $('#cwMonthGrid').innerHTML = html;
    $$('#cwMonthGrid .cw-month-day').forEach(cell => {
      cell.addEventListener('click', () => openDayModal(cell.dataset.key));
    });
  }

  document.addEventListener('DOMContentLoaded', initLock);
})();
