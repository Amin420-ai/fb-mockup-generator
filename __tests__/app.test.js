const {
  STATE, loadSettings, saveSettings, toggleSettings,
  addImages, clearAll, handleDrop, handleFileInput,
  renderGrid, statusLabel, updateStats, updateExportCount,
  selectInspiration, showToast, delay, fileToBase64,
} = require('../app');

const makeFile = (name = 'photo.jpg', type = 'image/jpeg') =>
  new File([''], name, { type });

const makeImage = (overrides = {}) => ({
  id: 'img-' + Math.random().toString(36).slice(2),
  file: makeFile(),
  url: 'blob:test',
  name: 'test.jpg',
  status: 'pending',
  inspiration: [],
  selectedInspiration: null,
  mockupUrl: null,
  ...overrides,
});

beforeEach(() => {
  STATE.images = [];
  STATE.settings = {
    googleApiKey: '',
    replicateKey: '',
    aestheticTheme: 'Zus Coffee minimalist aesthetic',
    outputStyle: 'white background product focused',
  };
  localStorage.clear();
  document.getElementById('imageGrid').innerHTML = '';
  document.getElementById('toast').textContent = '';
  document.getElementById('toast').classList.add('hidden');
  document.getElementById('uploadStats').classList.add('hidden');
  document.getElementById('gridSection').style.display = 'none';
  document.getElementById('exportSection').style.display = 'none';
  document.getElementById('googleApiKey').value = '';
  document.getElementById('replicateKey').value = '';
});

// ─── statusLabel ──────────────────────────────────────────────────────────────

describe('statusLabel', () => {
  test.each([
    ['pending', 'Pending'],
    ['searching', 'Searching...'],
    ['ready', 'Inspired'],
    ['generating', 'Generating...'],
    ['done', 'Done!'],
    ['error', 'Error'],
  ])('maps %s → %s', (input, expected) => {
    expect(statusLabel(input)).toBe(expected);
  });

  test('returns unknown status strings unchanged', () => {
    expect(statusLabel('unknown-xyz')).toBe('unknown-xyz');
  });
});

// ─── delay ───────────────────────────────────────────────────────────────────

describe('delay', () => {
  test('resolves after the given number of milliseconds', async () => {
    jest.useFakeTimers();
    const p = delay(1000);
    jest.advanceTimersByTime(1000);
    await expect(p).resolves.toBeUndefined();
    jest.useRealTimers();
  });

  test('does not resolve before the timeout', async () => {
    jest.useFakeTimers();
    let resolved = false;
    delay(500).then(() => { resolved = true; });
    jest.advanceTimersByTime(499);
    await Promise.resolve(); // flush microtasks
    expect(resolved).toBe(false);
    jest.useRealTimers();
  });
});

// ─── showToast ───────────────────────────────────────────────────────────────

describe('showToast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('sets toast text and removes hidden class', () => {
    showToast('Hello world');
    const toast = document.getElementById('toast');
    expect(toast.textContent).toBe('Hello world');
    expect(toast.classList.contains('hidden')).toBe(false);
  });

  test('hides toast after 3500ms', () => {
    showToast('Test message');
    jest.advanceTimersByTime(3500);
    expect(document.getElementById('toast').classList.contains('hidden')).toBe(true);
  });

  test('resets the hide timer when called a second time', () => {
    showToast('First');
    jest.advanceTimersByTime(2000);
    showToast('Second');
    jest.advanceTimersByTime(2000); // 2s after second call — first timer would have fired
    const toast = document.getElementById('toast');
    expect(toast.textContent).toBe('Second');
    expect(toast.classList.contains('hidden')).toBe(false);
  });
});

// ─── loadSettings ────────────────────────────────────────────────────────────

describe('loadSettings', () => {
  test('populates STATE and DOM inputs from localStorage', () => {
    localStorage.setItem('fb_mockup_settings', JSON.stringify({
      googleApiKey: 'gkey-123',
      replicateKey: 'rkey-456',
      aestheticTheme: 'Kaffe minimalist aesthetic',
      outputStyle: 'lifestyle scene hand holding cup',
    }));
    loadSettings();
    expect(STATE.settings.googleApiKey).toBe('gkey-123');
    expect(STATE.settings.replicateKey).toBe('rkey-456');
    expect(document.getElementById('googleApiKey').value).toBe('gkey-123');
    expect(document.getElementById('replicateKey').value).toBe('rkey-456');
    expect(document.getElementById('aestheticTheme').value).toBe('Kaffe minimalist aesthetic');
  });

  test('merges partial saved settings with existing STATE defaults', () => {
    localStorage.setItem('fb_mockup_settings', JSON.stringify({ googleApiKey: 'partial-key' }));
    loadSettings();
    expect(STATE.settings.googleApiKey).toBe('partial-key');
    expect(STATE.settings.aestheticTheme).toBe('Zus Coffee minimalist aesthetic');
  });

  test('does nothing when localStorage has no saved settings', () => {
    loadSettings();
    expect(STATE.settings.googleApiKey).toBe('');
    expect(document.getElementById('googleApiKey').value).toBe('');
  });
});

// ─── saveSettings ────────────────────────────────────────────────────────────

describe('saveSettings', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const fillForm = ({ gkey = '', rkey = '', theme = 'Zus Coffee minimalist aesthetic', style = 'white background product focused' } = {}) => {
    document.getElementById('googleApiKey').value = gkey;
    document.getElementById('replicateKey').value = rkey;
    document.getElementById('aestheticTheme').value = theme;
    document.getElementById('outputStyle').value = style;
  };

  test('reads form values, updates STATE, and persists to localStorage', () => {
    fillForm({ gkey: 'new-gkey', rkey: 'new-rkey' });
    saveSettings();
    expect(STATE.settings.googleApiKey).toBe('new-gkey');
    expect(STATE.settings.replicateKey).toBe('new-rkey');
    const saved = JSON.parse(localStorage.getItem('fb_mockup_settings'));
    expect(saved.googleApiKey).toBe('new-gkey');
  });

  test('uses customTheme value when aesthetic is set to custom', () => {
    fillForm({ theme: 'custom' });
    document.getElementById('customTheme').value = 'My bespoke theme';
    saveSettings();
    expect(STATE.settings.aestheticTheme).toBe('My bespoke theme');
  });

  test('trims whitespace from API key inputs', () => {
    fillForm({ gkey: '  key-with-spaces  ', rkey: '  rkey  ' });
    saveSettings();
    expect(STATE.settings.googleApiKey).toBe('key-with-spaces');
    expect(STATE.settings.replicateKey).toBe('rkey');
  });

  test('shows a confirmation toast', () => {
    fillForm();
    saveSettings();
    expect(document.getElementById('toast').textContent).toBe('Settings saved!');
  });
});

// ─── toggleSettings ──────────────────────────────────────────────────────────

describe('toggleSettings', () => {
  test('toggles the hidden class on settingsModal', () => {
    const modal = document.getElementById('settingsModal');
    expect(modal.classList.contains('hidden')).toBe(true);
    toggleSettings();
    expect(modal.classList.contains('hidden')).toBe(false);
    toggleSettings();
    expect(modal.classList.contains('hidden')).toBe(true);
  });
});

// ─── addImages ───────────────────────────────────────────────────────────────

describe('addImages', () => {
  test('adds files to STATE with correct initial properties', () => {
    addImages([makeFile('burger.jpg'), makeFile('latte.png', 'image/png')]);
    expect(STATE.images).toHaveLength(2);
    expect(STATE.images[0].name).toBe('burger.jpg');
    expect(STATE.images[0].status).toBe('pending');
    expect(STATE.images[0].url).toMatch(/^blob:/);
    expect(STATE.images[0].inspiration).toEqual([]);
    expect(STATE.images[0].selectedInspiration).toBeNull();
    expect(STATE.images[0].mockupUrl).toBeNull();
  });

  test('assigns a unique ID to every image', () => {
    addImages([makeFile('a.jpg'), makeFile('b.jpg'), makeFile('c.jpg')]);
    const ids = STATE.images.map(i => i.id);
    expect(new Set(ids).size).toBe(3);
  });

  test('enforces 50-image limit — truncates excess files', () => {
    for (let i = 0; i < 45; i++) STATE.images.push(makeImage({ id: 'existing_' + i }));
    addImages(Array.from({ length: 10 }, (_, i) => makeFile('new' + i + '.jpg')));
    expect(STATE.images).toHaveLength(50);
  });

  test('shows toast when files exceed available slots', () => {
    jest.useFakeTimers();
    for (let i = 0; i < 48; i++) STATE.images.push(makeImage({ id: 'existing_' + i }));
    addImages([makeFile('a.jpg'), makeFile('b.jpg'), makeFile('c.jpg')]);
    expect(document.getElementById('toast').textContent).toContain('slots left');
    jest.useRealTimers();
  });

  test('accepts all files when STATE is exactly at 0', () => {
    addImages(Array.from({ length: 50 }, (_, i) => makeFile('img' + i + '.jpg')));
    expect(STATE.images).toHaveLength(50);
  });
});

// ─── clearAll ────────────────────────────────────────────────────────────────

describe('clearAll', () => {
  beforeEach(() => {
    global.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    global.URL.revokeObjectURL = () => {};
  });

  test('revokes the blob URL of every image', () => {
    STATE.images = [
      makeImage({ id: '1', url: 'blob:url1' }),
      makeImage({ id: '2', url: 'blob:url2' }),
    ];
    clearAll();
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:url1');
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:url2');
    expect(global.URL.revokeObjectURL).toHaveBeenCalledTimes(2);
  });

  test('empties STATE.images', () => {
    STATE.images = [makeImage()];
    clearAll();
    expect(STATE.images).toHaveLength(0);
  });

  test('hides grid and export sections', () => {
    document.getElementById('gridSection').style.display = '';
    document.getElementById('exportSection').style.display = '';
    clearAll();
    expect(document.getElementById('gridSection').style.display).toBe('none');
    expect(document.getElementById('exportSection').style.display).toBe('none');
  });

  test('hides uploadStats', () => {
    document.getElementById('uploadStats').classList.remove('hidden');
    clearAll();
    expect(document.getElementById('uploadStats').classList.contains('hidden')).toBe(true);
  });
});

// ─── handleDrop ──────────────────────────────────────────────────────────────

describe('handleDrop', () => {
  test('filters out non-image files and adds only images', () => {
    const event = {
      preventDefault: jest.fn(),
      dataTransfer: {
        files: [
          new File([''], 'photo.jpg', { type: 'image/jpeg' }),
          new File([''], 'doc.pdf', { type: 'application/pdf' }),
          new File([''], 'icon.png', { type: 'image/png' }),
        ],
      },
    };
    document.getElementById('uploadArea').classList.add('drag-over');
    handleDrop(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(document.getElementById('uploadArea').classList.contains('drag-over')).toBe(false);
    expect(STATE.images).toHaveLength(2);
    expect(STATE.images.map(i => i.name)).toEqual(['photo.jpg', 'icon.png']);
  });

  test('adds no images when all dropped files are non-images', () => {
    const event = {
      preventDefault: jest.fn(),
      dataTransfer: { files: [new File([''], 'doc.pdf', { type: 'application/pdf' })] },
    };
    handleDrop(event);
    expect(STATE.images).toHaveLength(0);
  });
});

// ─── handleFileInput ─────────────────────────────────────────────────────────

describe('handleFileInput', () => {
  test('adds files from the input and resets the input value', () => {
    const event = {
      target: { files: [makeFile('product.jpg')], value: 'C:\\fakepath\\product.jpg' },
    };
    handleFileInput(event);
    expect(STATE.images).toHaveLength(1);
    expect(event.target.value).toBe('');
  });
});

// ─── updateStats ─────────────────────────────────────────────────────────────

describe('updateStats', () => {
  test('displays the current image count and shows the stats bar', () => {
    STATE.images = [makeImage(), makeImage()];
    updateStats();
    expect(document.getElementById('uploadCount').textContent).toBe('2');
    expect(document.getElementById('uploadStats').classList.contains('hidden')).toBe(false);
  });

  test('hides uploadStats when count is 0', () => {
    STATE.images = [];
    updateStats();
    expect(document.getElementById('uploadStats').classList.contains('hidden')).toBe(true);
  });
});

// ─── updateExportCount ───────────────────────────────────────────────────────

describe('updateExportCount', () => {
  test('counts only done and ready images', () => {
    STATE.images = [
      makeImage({ status: 'done' }),
      makeImage({ status: 'ready' }),
      makeImage({ status: 'pending' }),
      makeImage({ status: 'error' }),
      makeImage({ status: 'generating' }),
    ];
    updateExportCount();
    expect(document.getElementById('readyCount').textContent).toBe('2');
  });

  test('shows 0 when no images are done or ready', () => {
    STATE.images = [makeImage({ status: 'pending' })];
    updateExportCount();
    expect(document.getElementById('readyCount').textContent).toBe('0');
  });
});

// ─── selectInspiration ───────────────────────────────────────────────────────

describe('selectInspiration', () => {
  test('updates selectedInspiration on the target image', () => {
    const img = makeImage({ id: 'img1', status: 'ready', inspiration: ['u1', 'u2', 'u3'], selectedInspiration: 0 });
    STATE.images = [img];
    selectInspiration('img1', 2);
    expect(STATE.images[0].selectedInspiration).toBe(2);
  });

  test('does nothing for an unknown image ID', () => {
    const img = makeImage({ id: 'img1', selectedInspiration: 0 });
    STATE.images = [img];
    selectInspiration('no-such-id', 1);
    expect(STATE.images[0].selectedInspiration).toBe(0);
  });
});

// ─── renderGrid ──────────────────────────────────────────────────────────────

describe('renderGrid', () => {
  test('renders one card per image', () => {
    STATE.images = [
      makeImage({ id: 'img1', name: 'burger.jpg' }),
      makeImage({ id: 'img2', name: 'latte.jpg' }),
    ];
    renderGrid();
    expect(document.querySelectorAll('.image-card')).toHaveLength(2);
    expect(document.getElementById('card_img1')).not.toBeNull();
    expect(document.getElementById('card_img2')).not.toBeNull();
  });

  test('shows gridSection and exportSection when images exist', () => {
    STATE.images = [makeImage()];
    renderGrid();
    expect(document.getElementById('gridSection').style.display).toBe('');
    expect(document.getElementById('exportSection').style.display).toBe('');
  });

  test('hides gridSection and exportSection when STATE.images is empty', () => {
    renderGrid();
    expect(document.getElementById('gridSection').style.display).toBe('none');
    expect(document.getElementById('exportSection').style.display).toBe('none');
  });

  test('shows processing overlay for searching and generating statuses', () => {
    STATE.images = [makeImage({ id: 'a', status: 'searching' })];
    renderGrid();
    expect(document.getElementById('imageGrid').innerHTML).toContain('card-overlay');
  });

  test('does not show overlay for pending, done, or error statuses', () => {
    STATE.images = [makeImage({ id: 'a', status: 'done' })];
    renderGrid();
    expect(document.getElementById('imageGrid').innerHTML).not.toContain('card-overlay');
  });

  test('uses mockupUrl as img src when present, not the blob URL', () => {
    STATE.images = [makeImage({ id: 'a', url: 'blob:original', mockupUrl: 'http://mockup.jpg', status: 'done' })];
    renderGrid();
    expect(document.getElementById('imageGrid').innerHTML).toContain('http://mockup.jpg');
    expect(document.getElementById('imageGrid').innerHTML).not.toContain('blob:original');
  });
});

// ─── fileToBase64 ────────────────────────────────────────────────────────────

describe('fileToBase64', () => {
  test('resolves with a data URL string', async () => {
    const originalFileReader = global.FileReader;
    global.FileReader = class {
      readAsDataURL() {
        setTimeout(() => this.onload({ target: { result: 'data:image/jpeg;base64,abc123' } }), 0);
      }
    };
    await expect(fileToBase64(makeFile())).resolves.toBe('data:image/jpeg;base64,abc123');
    global.FileReader = originalFileReader;
  });

  test('rejects when FileReader fires an error', async () => {
    const originalFileReader = global.FileReader;
    global.FileReader = class {
      readAsDataURL() {
        setTimeout(() => this.onerror(new Error('read failed')), 0);
      }
    };
    await expect(fileToBase64(makeFile())).rejects.toBeDefined();
    global.FileReader = originalFileReader;
  });
});
