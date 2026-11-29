import {scheduleFilterSearch} from './reader-state.mjs';

const returnLink = document.querySelector('#return-schedule');
returnLink.href = '/schedule' + scheduleFilterSearch(location.hash.slice(1));

const grid = document.querySelector('#courts');
const template = document.querySelector('#court');
const status = document.querySelector('#status');
const updated = document.querySelector('#updated');
const fullscreen = document.querySelector('#fullscreen');
const timeFormat = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const defaultCourts = Array.from('ABCD', letter => ({
  name: letter + ' 場地', current: null, next: null,
}));
let lastBoard = '';
let request;

function setTime(element, value, fallback) {
  element.textContent = value ? timeFormat.format(new Date(value)) : fallback;
  if (value) element.dateTime = value;
  else element.removeAttribute('datetime');
}

function render(courts) {
  grid.replaceChildren(...courts.map(court => {
    const panel = template.content.firstElementChild.cloneNode(true);
    panel.querySelector('h2').textContent = court.name;
    [court.current, court.next].forEach((match, index) => {
      const slot = panel.querySelectorAll('.slot')[index];
      slot.toggleAttribute('data-empty', !match);
      slot.toggleAttribute('data-playing', Boolean(match?.in_progress));
      if (match?.in_progress) slot.querySelector('h3').textContent = '目前場次 · 進行中';
      slot.querySelector('.code').textContent = match ? '第 ' + match.code + ' 場' : '尚未安排';
      if (!match) return;
      const names = slot.querySelector('.players');
      names.textContent = match.side_a + ' 對 ' + match.side_b;
      names.hidden = false;
      const planned = slot.querySelector('.planned');
      setTime(planned.querySelector('time'), match.planned_start_at, '待定');
      planned.hidden = false;
    });
    return panel;
  }));
}

function showStatus(state, message) {
  status.dataset.state = state;
  if (status.textContent !== message) status.textContent = message;
}

function disconnected() {
  request?.abort();
  showStatus('offline', '連線中斷');
}

async function refresh() {
  if (request) return;
  if (!navigator.onLine) return disconnected();
  request = new AbortController();
  try {
    const response = await fetch('/public/court-board.json', {
      cache: 'no-store', credentials: 'omit',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
    });
    if (!response.ok) throw new Error('Board unavailable');
    const board = await response.json();
    if (!Array.isArray(board.courts) || (board.updated_at !== null && !Number.isFinite(Date.parse(board.updated_at)))) {
      throw new Error('Invalid board');
    }
    const fingerprint = JSON.stringify(board.courts);
    if (fingerprint !== lastBoard) render(board.courts.length ? board.courts : defaultCourts);
    lastBoard = fingerprint;
    setTime(updated, board.updated_at, '—');
    showStatus('online', board.updated_at ? '已連線' : '等待發布候場順序');
  } catch {
    showStatus('offline', '連線中斷');
  } finally {
    request = undefined;
  }
}

if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
  fullscreen.hidden = false;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      fullscreen.textContent = '全螢幕暫時無法使用';
    }
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? '離開全螢幕' : '進入全螢幕';
  });
}

render(defaultCourts);
window.addEventListener('online', refresh);
window.addEventListener('offline', disconnected);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refresh();
});
setInterval(refresh, 10000);
void refresh();
