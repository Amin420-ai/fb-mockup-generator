// F&B MOCKUP GENERATOR - Core Application
const STATE = {
  images: [],
  settings: {
    googleApiKey: '',
    replicateKey: '',
    aestheticTheme: 'Zus Coffee minimalist aesthetic',
    outputStyle: 'white background product focused'
  }
};

window.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  document.getElementById('aestheticTheme').addEventListener('change', function () {
    document.getElementById('customTheme').classList.toggle('hidden', this.value !== 'custom');
  });
});

function loadSettings() {
  const saved = localStorage.getItem('fb_mockup_settings');
  if (saved) {
    STATE.settings = { ...STATE.settings, ...JSON.parse(saved) };
    document.getElementById('googleApiKey').value = STATE.settings.googleApiKey || '';
    document.getElementById('replicateKey').value = STATE.settings.replicateKey || '';
    document.getElementById('aestheticTheme').value = STATE.settings.aestheticTheme;
    document.getElementById('outputStyle').value = STATE.settings.outputStyle;
  }
}

function saveSettings() {
  const theme = document.getElementById('aestheticTheme').value;
  STATE.settings = {
    googleApiKey: document.getElementById('googleApiKey').value.trim(),
    replicateKey: document.getElementById('replicateKey').value.trim(),
    aestheticTheme: theme === 'custom' ? document.getElementById('customTheme').value.trim() : theme,
    outputStyle: document.getElementById('outputStyle').value
  };
  localStorage.setItem('fb_mockup_settings', JSON.stringify(STATE.settings));
  showToast('Settings saved!');
  toggleSettings();
}

function toggleSettings() {
  document.getElementById('settingsModal').classList.toggle('hidden');
}

function handleDrop(e) {
  e.preventDefault();
  document.getElementById('uploadArea').classList.remove('drag-over');
  const files = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/'));
  addImages(files);
}

function handleFileInput(e) {
  const files = [...e.target.files];
  addImages(files);
  e.target.value = '';
}

function addImages(files) {
  const remaining = 50 - STATE.images.length;
  const toAdd = files.slice(0, remaining);
  if (files.length > remaining) showToast('Only ' + remaining + ' slots left. Added first ' + remaining + ' images.');
  toAdd.forEach(file => {
    const id = 'img_' + Date.now() + '_' + Math.random().toString(36).slice(2);
    const url = URL.createObjectURL(file);
    STATE.images.push({ id, file, url, name: file.name, status: 'pending', inspiration: [], selectedInspiration: null, mockupUrl: null });
  });
  renderGrid();
  updateStats();
}

function clearAll() {
  STATE.images.forEach(img => URL.revokeObjectURL(img.url));
  STATE.images = [];
  renderGrid();
  updateStats();
  document.getElementById('gridSection').style.display = 'none';
  document.getElementById('exportSection').style.display = 'none';
}

function renderGrid() {
  const grid = document.getElementById('imageGrid');
  grid.innerHTML = '';
  STATE.images.forEach(img => {
    const card = document.createElement('div');
    card.className = 'image-card';
    card.id = 'card_' + img.id;
    const overlay = (img.status === 'searching' || img.status === 'generating')
      ? '<div class="card-overlay">Processing...</div>' : '';
    const mockupImg = img.mockupUrl
      ? '<img src="' + img.mockupUrl + '" alt="mockup" />'
      : '<img src="' + img.url + '" alt="' + img.name + '" />';
    const inspirationPanel = img.inspiration.length > 0 ? '<div class="inspiration-panel"><p>Inspirations:</p><div class="inspiration-thumbs">' +
      img.inspiration.map((ins, i) => '<img src="' + ins + '" data-id="' + img.id + '" data-idx="' + i + '" class="' + (img.selectedInspiration === i ? 'selected' : '') + '" onclick="selectInspiration(\'' + img.id + '\',' + i + ')" onerror="this.style.display=\'none\'" />').join('') +
      '</div></div>' : '';
    card.innerHTML = mockupImg + overlay + '<div class="card-info"><div class="card-name" title="' + img.name + '">' + img.name + '</div><span class="card-status status-' + img.status + '">' + statusLabel(img.status) + '</span></div>' + inspirationPanel + '<div class="card-actions"><button class="btn-inspire" onclick="findInspiration(\'' + img.id + '\')">Find Style</button><button class="btn-generate" onclick="generateMockup(\'' + img.id + '\')">Generate</button></div>';
    grid.appendChild(card);
  });
  document.getElementById('gridSection').style.display = STATE.images.length > 0 ? '' : 'none';
  document.getElementById('exportSection').style.display = STATE.images.length > 0 ? '' : 'none';
  updateExportCount();
}

function statusLabel(s) {
  const labels = { pending: 'Pending', searching: 'Searching...', ready: 'Inspired', generating: 'Generating...', done: 'Done!', error: 'Error' };
  return labels[s] || s;
}

function updateStats() {
  const count = STATE.images.length;
  document.getElementById('uploadCount').textContent = count;
  document.getElementById('uploadStats').classList.toggle('hidden', count === 0);
}

function updateExportCount() {
  const done = STATE.images.filter(i => i.status === 'done' || i.status === 'ready').length;
  document.getElementById('readyCount').textContent = done;
}

function selectInspiration(id, idx) {
  const img = STATE.images.find(i => i.id === id);
  if (img) { img.selectedInspiration = idx; renderGrid(); }
}

async function findInspiration(id) {
  const img = STATE.images.find(i => i.id === id);
  if (!img) return;
  if (!STATE.settings.googleApiKey) { showToast('Add Google Vision API Key in Settings'); return; }
  img.status = 'searching';
  renderGrid();
  try {
    const base64 = await fileToBase64(img.file);
    const response = await fetch('https://vision.googleapis.com/v1/images:annotate?key=' + STATE.settings.googleApiKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ image: { content: base64.split(',')[1] }, features: [{ type: 'WEB_DETECTION', maxResults: 10 }] }] })
    });
    const data = await response.json();
    const web = data.responses?.[0]?.webDetection;
    const urls = [];
    if (web?.visuallySimilarImages) web.visuallySimilarImages.forEach(i => { if (i.url) urls.push(i.url); });
    if (web?.pagesWithMatchingImages) web.pagesWithMatchingImages.forEach(p => { if (p.partialMatchingImages) p.partialMatchingImages.forEach(i => { if (i.url) urls.push(i.url); }); });
    img.inspiration = urls.slice(0, 6);
    img.selectedInspiration = 0;
    img.status = 'ready';
  } catch (err) {
    img.status = 'error';
    showToast('Vision API error: ' + err.message);
  }
  renderGrid();
}

async function findInspirationAll() {
  if (!STATE.settings.googleApiKey) { showToast('Add Google Vision API Key in Settings'); toggleSettings(); return; }
  showToast('Finding inspiration for all images...');
  for (const img of STATE.images) {
    if (img.status === 'pending' || img.status === 'error') { await findInspiration(img.id); await delay(500); }
  }
  showToast('Inspiration search complete!');
}

async function generateMockup(id) {
  const img = STATE.images.find(i => i.id === id);
  if (!img) return;
  if (!STATE.settings.replicateKey) { showToast('Add Replicate API Token in Settings'); return; }
  img.status = 'generating';
  renderGrid();
  try {
    const base64 = await fileToBase64(img.file);
    const prompt = 'Professional F&B product photo, ' + STATE.settings.aestheticTheme + ', ' + STATE.settings.outputStyle + ', high quality commercial photography, clean and professional, warm lighting, premium aesthetic, Instagram-worthy, product centered, sharp focus';
    const response = await fetch('https://api.replicate.com/v1/predictions', {
      method: 'POST',
      headers: { 'Authorization': 'Token ' + STATE.settings.replicateKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 'stability-ai/sdxl:39ed52f2a78e934b3ba6e2a89f5b1c712de7dfea535525255b1aa35c5565e08b', input: { prompt: prompt, image: base64, prompt_strength: 0.6, num_inference_steps: 30, guidance_scale: 7.5, width: 1080, height: 1080 } })
    });
    const prediction = await response.json();
    if (!prediction.id) throw new Error(prediction.detail || 'Failed to start prediction');
    const result = await pollPrediction(prediction.id);
    if (result.output && result.output[0]) { img.mockupUrl = result.output[0]; img.status = 'done'; }
    else throw new Error('No output generated');
  } catch (err) {
    img.status = 'error';
    showToast('Generation error: ' + err.message);
  }
  renderGrid();
}

async function pollPrediction(predictionId) {
  for (let i = 0; i < 60; i++) {
    await delay(3000);
    const res = await fetch('https://api.replicate.com/v1/predictions/' + predictionId, { headers: { 'Authorization': 'Token ' + STATE.settings.replicateKey } });
    const data = await res.json();
    if (data.status === 'succeeded') return data;
    if (data.status === 'failed') throw new Error('Prediction failed: ' + data.error);
  }
  throw new Error('Prediction timed out');
}

async function generateMockupAll() {
  if (!STATE.settings.replicateKey) { showToast('Add Replicate API Token in Settings'); toggleSettings(); return; }
  const toProcess = STATE.images.filter(i => i.status === 'ready' || i.status === 'pending');
  showToast('Generating ' + toProcess.length + ' mockups...');
  for (const img of toProcess) { await generateMockup(img.id); await delay(1000); }
  showToast('All mockups generated!');
}

async function exportAll() {
  const ready = STATE.images.filter(i => i.mockupUrl || i.url);
  if (ready.length === 0) { showToast('No images to export'); return; }
  const doInstagram = document.getElementById('expInstagram').checked;
  const doTikTok = document.getElementById('expTikTok').checked;
  const doWeb = document.getElementById('expWeb').checked;
  showToast('Creating ZIP file...');
  const zip = new JSZip();
  const imgFolder = zip.folder('Images');
  const metadata = [];
  const formats = [];
  if (doInstagram) formats.push({ name: 'instagram', w: 1080, h: 1080 });
  if (doTikTok) formats.push({ name: 'tiktok', w: 1080, h: 1920 });
  if (doWeb) formats.push({ name: 'web', w: 1200, h: 800 });
  for (let i = 0; i < ready.length; i++) {
    const img = ready[i];
    const srcUrl = img.mockupUrl || img.url;
    const num = String(i + 1).padStart(3, '0');
    for (const fmt of formats) {
      try { const blob = await resizeImage(srcUrl, fmt.w, fmt.h); imgFolder.file('product-' + num + '-' + fmt.name + '.png', blob); } catch (e) { console.warn(e); }
    }
    metadata.push(num + ',' + img.name + ',' + img.status + ',' + (img.mockupUrl || 'original'));
  }
  zip.file('Metadata.csv', 'Index,Filename,Status,MockupURL\n' + metadata.join('\n'));
  zip.file('UsageGuide.txt', 'F&B Mockup Generator Export\nGenerated: ' + new Date().toLocaleString() + '\nTheme: ' + STATE.settings.aestheticTheme + '\n\nFiles: Instagram 1080x1080, TikTok 1080x1920, Web 1200x800\n\nPost 3-4x/week on Instagram, 2-3x/week on TikTok');
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'fb-mockup-batch-' + Date.now() + '.zip';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Exported ' + ready.length + ' images!');
}

async function resizeImage(src, w, h) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      const scale = Math.max(w / img.width, h / img.height);
      const nw = img.width * scale, nh = img.height * scale;
      ctx.drawImage(img, (w - nw) / 2, (h - nh) / 2, nw, nh);
      canvas.toBlob(resolve, 'image/png');
    };
    img.onerror = reject;
    img.src = src;
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
}

if (typeof module !== 'undefined') {
  module.exports = {
    STATE, loadSettings, saveSettings, toggleSettings,
    handleDrop, handleFileInput, addImages, clearAll,
    renderGrid, statusLabel, updateStats, updateExportCount,
    selectInspiration, findInspiration, findInspirationAll,
    generateMockup, generateMockupAll, pollPrediction,
    exportAll, resizeImage, fileToBase64, delay, showToast,
  };
}
