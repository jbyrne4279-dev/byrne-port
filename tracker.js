(() => {
  'use strict';

  // ── CHANGE THIS before sharing the link anywhere ──
  const PASSCODE = '2468';

  const LS_UNLOCK = 'trk_unlocked_v1';
  const LS_TASKS  = 'trk_tasks_v1';
  const LS_LOGS   = 'trk_logs_v1';

  const $ = sel => document.querySelector(sel);

  const todayKey = (d = new Date()) => {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const loadTasks = () => { try { return JSON.parse(localStorage.getItem(LS_TASKS)) || []; } catch { return []; } };
  const saveTasks = t => localStorage.setItem(LS_TASKS, JSON.stringify(t));
  const loadLogs  = () => { try { return JSON.parse(localStorage.getItem(LS_LOGS)) || {}; } catch { return {}; } };
  const saveLogs  = l => localStorage.setItem(LS_LOGS, JSON.stringify(l));

  let tasks = loadTasks();
  let logs  = loadLogs(); // { taskId: { 'YYYY-MM-DD': true } }
  let selectedTaskId = 'all';

  // ───────────────── LOCK SCREEN ─────────────────
  function initLock() {
    const lock = $('#trkLock');
    const app = $('#trkApp');
    const form = $('#trkLockForm');
    const input = $('#trkPasscode');
    const err = $('#trkLockError');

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

    $('#trkLockOut')?.addEventListener('click', () => {
      localStorage.removeItem(LS_UNLOCK);
      location.reload();
    });
  }

  let appInited = false;
  function initApp() {
    if (appInited) return;
    appInited = true;

    $('#trkLockOut').addEventListener('click', () => {
      localStorage.removeItem(LS_UNLOCK);
      location.reload();
    });

    $('#trkAddBtn').addEventListener('click', addTask);
    $('#trkNewTask').addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });

    renderToday();
    renderHeatSelect();
    renderHeat();
    renderStats();
  }

  function addTask() {
    const input = $('#trkNewTask');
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
    const wrap = $('#trkToday');
    if (!tasks.length) {
      wrap.innerHTML = '<p class="trk-empty">No tasks yet — add one above to start tracking.</p>';
      return;
    }
    const k = todayKey();
    wrap.innerHTML = tasks.map(t => {
      const done = !!(logs[t.id] && logs[t.id][k]);
      const streak = streakFor(t.id);
      return `
        <div class="trk-row" data-id="${t.id}">
          <button class="trk-row__check${done ? ' is-done' : ''}" aria-label="Toggle ${t.name} for today" data-action="toggle">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
          </button>
          <span class="trk-row__name">${escapeHtml(t.name)}</span>
          <span class="trk-row__streak">${streak > 0 ? `🔥 ${streak}d streak` : 'no streak yet'}</span>
          <button class="trk-row__del" aria-label="Delete ${t.name}" data-action="delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>`;
    }).join('');

    wrap.querySelectorAll('[data-action="toggle"]').forEach(btn => {
      btn.addEventListener('click', () => toggleToday(btn.closest('.trk-row').dataset.id));
    });
    wrap.querySelectorAll('[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const row = btn.closest('.trk-row');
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
    const wrap = $('#trkHeatSelect');
    const opts = [{ id: 'all', name: 'All tasks' }, ...tasks];
    if (!opts.find(o => o.id === selectedTaskId)) selectedTaskId = 'all';
    wrap.innerHTML = opts.map(o =>
      `<button class="trk-heat-select__btn${o.id === selectedTaskId ? ' is-active' : ''}" data-id="${o.id}">${escapeHtml(o.name)}</button>`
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
    const el = $('#trkHeat');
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
        html += `<div class="trk-heat-cell is-future"></div>`;
      } else {
        const { done, total } = doneCountFor(key);
        const level = levelFor(done, total);
        const label = selectedTaskId === 'all'
          ? `${done}/${total} tasks done on ${key}`
          : `${done ? 'Done' : 'Not done'} on ${key}`;
        html += `<div class="trk-heat-cell" data-level="${level}" title="${label}"></div>`;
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
    const wrap = $('#trkStats');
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
    return `<div class="trk-stat"><div class="trk-stat__num">${num}</div><div class="trk-stat__label">${label}</div></div>`;
  }

  document.addEventListener('DOMContentLoaded', initLock);
})();
