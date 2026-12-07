// Telegram Web App SDK 通过 CDN 加载（在 index.html 中引入）
// 这里直接使用 window.Telegram.WebApp

const tg = window.Telegram?.WebApp;

// 初始化 Telegram Web App
if (tg) {
  tg.ready();
  tg.expand();
}

// Canvas 设置
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let dpr = window.devicePixelRatio || 1;
let viewW = 0, viewH = 0;

function resizeCanvas() {
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = viewW * dpr;
  canvas.height = viewH * dpr;
  canvas.style.width = viewW + 'px';
  canvas.style.height = viewH + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

window.addEventListener('resize', resizeCanvas);

// Cloudflare Workers API base
const API_BASE = '/api'; // e.g. /api/cell?x=0&y=0

// 网格参数
const CELL_SIZE = 28; // 每格 28px（约 1cm 在屏幕上）
let offsetX = 0; // 画布原点偏移（格子 (0,0) 的屏幕坐标）
let offsetY = 0;

// 模拟数据：已占领的格子
// key: "x,y", value: { img, link, owner }
const occupied = new Map();

// 初始化中心点
function centerView() {
  offsetX = viewW / 2;
  offsetY = viewH / 2;
  draw();
}

// 绘制
function isDarkMode() {
  return document.body.classList.contains('dark');
}

function draw() {
  ctx.clearRect(0, 0, viewW, viewH);

  const dark = isDarkMode();

  // 背景
  ctx.fillStyle = dark ? '#1a1a23' : '#ffffff';
  ctx.fillRect(0, 0, viewW, viewH);

  // 计算可见格子范围
  const startCol = Math.floor(-offsetX / CELL_SIZE) - 1;
  const endCol = Math.ceil((viewW - offsetX) / CELL_SIZE) + 1;
  const startRow = Math.floor(-offsetY / CELL_SIZE) - 1;
  const endRow = Math.ceil((viewH - offsetY) / CELL_SIZE) + 1;

  // 绘制网格线
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 1;

  for (let col = startCol; col <= endCol; col++) {
    const x = offsetX + col * CELL_SIZE;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, viewH);
    ctx.stroke();
  }
  for (let row = startRow; row <= endRow; row++) {
    const y = offsetY + row * CELL_SIZE;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(viewW, y);
    ctx.stroke();
  }

  // 绘制已占领格子
  for (const [key, data] of occupied) {
    const [gx, gy] = key.split(',').map(Number);
    if (gx < startCol || gx > endCol || gy < startRow || gy > endRow) continue;

    const x = offsetX + gx * CELL_SIZE;
    const y = offsetY + gy * CELL_SIZE;

    if (data.img) {
      // 如果有图片，绘制图片（这里用色块模拟，实际应加载 Image 对象）
      ctx.fillStyle = data.color || '#3b6eff';
      ctx.fillRect(x + 1, y + 1, CELL_SIZE - 2, CELL_SIZE - 2);
    } else {
      ctx.fillStyle = 'rgba(59,110,255,0.3)';
      ctx.fillRect(x + 1, y + 1, CELL_SIZE - 2, CELL_SIZE - 2);
    }

    // 如果有链接，画个小标记
    if (data.link) {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(x + CELL_SIZE - 6, y + 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 坐标显示
  const centerCol = Math.round(-offsetX / CELL_SIZE);
  const centerRow = Math.round(-offsetY / CELL_SIZE);
  document.getElementById('coord-display').textContent = `(${centerCol}, ${centerRow})`;
}

// 拖动
let isDragging = false;
let dragStartX = 0, dragStartY = 0;
let startOffsetX = 0, startOffsetY = 0;
let moved = false;

canvas.addEventListener('pointerdown', (e) => {
  isDragging = true;
  moved = false;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  startOffsetX = offsetX;
  startOffsetY = offsetY;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!isDragging) return;
  const dx = e.clientX - dragStartX;
  const dy = e.clientY - dragStartY;
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
  offsetX = startOffsetX + dx;
  offsetY = startOffsetY + dy;
  draw();
});

canvas.addEventListener('pointerup', (e) => {
  if (!isDragging) return;
  isDragging = false;
  if (!moved) {
    // 点击（非拖动）
    const col = Math.floor((e.clientX - offsetX) / CELL_SIZE);
    const row = Math.floor((e.clientY - offsetY) / CELL_SIZE);
    openCell(col, row);
  }
});

// 面板逻辑
const panel = document.getElementById('panel');
const panelTitle = document.getElementById('panel-title');
const stateEmpty = document.getElementById('state-empty');
const stateOccupied = document.getElementById('state-occupied');
const stateLoading = document.getElementById('state-loading');
const fileInput = document.getElementById('file-input');
const linkInput = document.getElementById('link-input');
const btnUpload = document.getElementById('btn-upload');
const btnPay = document.getElementById('btn-pay');
const btnClose = document.getElementById('panel-close');
const occupiedImg = document.getElementById('occupied-img');
const occupiedLink = document.getElementById('occupied-link');
const occupiedLinkWrap = document.getElementById('occupied-link-wrap');
const occupierSpan = document.getElementById('occupier');
const blockHeightSpan = document.getElementById('block-height');
const toast = document.getElementById('toast');

let currentCell = null; // { col, row }
let pendingImage = null; // File 对象

function showPanel() {
  panel.classList.remove('hidden');
}
function hidePanel() {
  panel.classList.add('hidden');
  currentCell = null;
  pendingImage = null;
  fileInput.value = '';
  linkInput.value = '';
  btnPay.disabled = true;
}

function showState(state) {
  stateEmpty.classList.add('hidden');
  stateOccupied.classList.add('hidden');
  stateLoading.classList.add('hidden');
  if (state === 'empty') stateEmpty.classList.remove('hidden');
  else if (state === 'occupied') stateOccupied.classList.remove('hidden');
  else if (state === 'loading') stateLoading.classList.remove('hidden');
}

function openCell(col, row) {
  currentCell = { col, row };
  panelTitle.textContent = `格子 (${col}, ${row})`;
  const key = `${col},${row}`;
  // 先查本地缓存，再查 API
  const fetchCell = async () => {
    try {
      const res = await fetch(`${API_BASE}/cell?x=${col}&y=${row}`);
      const json = await res.json();
      return json.cell || null;
    } catch (e) {
      return null;
    }
  };
  (async () => {
    let data = null;
    // 本地 Map 缓存优先
    data = occupied.get(key) || null;
    if (!data) {
      data = await fetchCell();
      if (data) occupied.set(key, data);
    }

    if (data) {
      showState('occupied');
      if (data.image_url) {
        occupiedImg.src = data.image_url;
        occupiedImg.style.display = 'block';
      } else {
        occupiedImg.style.display = 'none';
      }
      if (data.link) {
        occupiedLink.href = data.link;
        occupiedLinkWrap.classList.remove('hidden');
      } else {
        occupiedLinkWrap.classList.add('hidden');
      }
      occupierSpan.textContent = data.owner || '匿名用户';
      blockHeightSpan.textContent = data.block_height || '未知';
    } else {
      showState('empty');
      pendingImage = null;
      btnPay.disabled = true;
    }
    showPanel();
  })();
}

btnClose.addEventListener('click', hidePanel);

btnUpload.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast('图片不能超过 2MB');
    return;
  }
  pendingImage = file;
  btnPay.disabled = false;
  showToast(`已选择: ${file.name}`);
});

btnPay.addEventListener('click', async () => {
  if (!pendingImage || !currentCell) return;

  showState('loading');
  document.getElementById('loading-text').textContent = '正在上传图片...';

  // 读取文件并上传到 Cloudflare R2 + D1
  const reader = new FileReader();
  reader.onload = async () => {
    const fileBlob = new Blob([pendingImage], { type: 'image/png' });
    const url = URL.createObjectURL(fileBlob);
    
    try {
      const res = await fetch(`${API_BASE}/cell?x=${currentCell.col}&y=${currentCell.row}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageFile: url,
          x: currentCell.col,
          y: currentCell.row
        })
      });
      const json = await res.json();
      
      if (json.success) {
        pendingImage = null;
        btnPay.disabled = true;
        showToast(`已提交: ${currentCell.col},${currentCell.row}`);
      } else {
        alert(json.error || '支付失败');
      }
    } catch (e) {
      console.error(e);
      alert('上传失败');
    } finally {
      reader.dispose();
    }
  };
  reader.readAsDataURL(pendingImage);
});

// 回到中心
const homeBtn = document.getElementById('btn-home');
if (homeBtn) {
  homeBtn.addEventListener('click', () => centerView());
}

// 刷新（重新加载模拟数据）
const refreshBtn = document.getElementById('btn-refresh');
if (refreshBtn) {
  refreshBtn.addEventListener('click', () => {
    occupied.clear();
    // 添加几个示例格子
    occupied.set('0,0', { img: null, link: 'https://example.com', owner: 'Demo', height: '1', color: '#22c55e' });
    occupied.set('1,0', { img: null, link: null, owner: 'Alice', height: '1', color: '#f59e0b' });
    occupied.set('-1,1', { img: null, link: 'https://github.com', owner: 'Bob', height: '2', color: '#8b5cf6' });
    draw();
    showToast('已刷新示例数据');
  });
}

// Toast
let toastTimer = null;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 2500);
}

// 初始化
function init() {
  resizeCanvas();
  centerView();
  updateCoord();
  
  // 主题与语言自动切换逻辑
  const themeBtn = document.getElementById('btn-theme');
  let themeMode = 'auto'; // light, dark, auto

  function applyTheme() {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = themeMode === 'dark' || (themeMode === 'auto' && prefersDark);
    document.body.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    themeBtn.textContent = isDark ? '☀️' : '🌙';
    draw();
  }

  themeBtn.addEventListener('click', () => {
    if (themeMode === 'auto') themeMode = 'light';
    else if (themeMode === 'light') themeMode = 'dark';
    else themeMode = 'auto';
    applyTheme();
  });

  // 语言切换：直接在中/英之间 toggling，无“auto”中间态
  const langBtn = document.getElementById('btn-lang');
  let langMode = navigator.language.startsWith('zh') ? 'zh-CN' : 'en-US';

  // 所有可翻译文案
  const STRINGS = {
    coord: { 'zh-CN': '(0, 0)', 'en-US': '(0, 0)' },
    panelTitle: { 'zh-CN': '格子 (0, 0)', 'en-US': 'Grid (0, 0)' },
    hintEmpty: { 'zh-CN': '此格子尚未被占领', 'en-US': 'This cell is unoccupied' },
    btnUpload: { 'zh-CN': '上传图片 (必填)', 'en-US': 'Upload image (required)' },
    uploadSupport: { 'zh-CN': '支持 JPG/PNG/WebP，最大 2MB', 'en-US': 'JPG/PNG/WebP, max 2MB' },
    labelLink: { 'zh-CN': '关联链接 (选填)', 'en-US': 'Optional link' },
    btnPay: { 'zh-CN': '支付 0.99 USDT 占领', 'en-US': 'Occupy for 0.99 USDT' },
    close: { 'zh-CN': '关闭', 'en-US': 'Close' },
    about: { 'zh-CN': '关于', 'en-US': 'About' },
    help: { 'zh-CN': '帮助', 'en-US': 'Help' }
  };

  function t(key) {
    return STRINGS[key] ? STRINGS[key][langMode] : '';
  }

  function applyLanguage() {
    document.documentElement.lang = langMode;
    langBtn.textContent = langMode === 'zh-CN' ? '中' : 'EN';
    langBtn.title = langMode === 'zh-CN' ? '切换语言' : 'Switch language';

    document.getElementById('coord-display').textContent = t('coord');
    document.getElementById('panel-title').textContent = t('panelTitle');
    var hintEl = document.querySelector('#state-empty > .hint');
    if (hintEl) hintEl.textContent = t('hintEmpty');
    var supportEl = document.querySelector('#upload-area .hint');
    if (supportEl) supportEl.textContent = t('uploadSupport');
    document.getElementById('btn-upload').textContent = t('btnUpload');
    var labelEl = document.querySelector('#state-empty .form-group label');
    if (labelEl) labelEl.textContent = t('labelLink');
    document.getElementById('btn-pay').textContent = t('btnPay');
    document.getElementById('panel-close').title = t('close');
    document.getElementById('link-about').textContent = t('about');
    document.getElementById('link-help').textContent = t('help');
  }

  langBtn.addEventListener('click', function () {
    langMode = langMode === 'zh-CN' ? 'en-US' : 'zh-CN';
    applyLanguage();
  });

  applyTheme();
  applyLanguage();

  // 添加示例数据
  occupied.set('0,0', { img: null, link: 'https://example.com', owner: 'Demo', height: '1', color: '#22c55e' });
  occupied.set('1,0', { img: null, link: null, owner: 'Alice', height: '1', color: '#f59e0b' });
  occupied.set('-1,1', { img: null, link: 'https://github.com', owner: 'Bob', height: '2', color: '#8b5cf6' });
  draw();
}

function updateCoord() {
  const centerCol = Math.round(-offsetX / CELL_SIZE);
  const centerRow = Math.round(-offsetY / CELL_SIZE);
  document.getElementById('coord-display').textContent = `(${centerCol}, ${centerRow})`;
}

init();