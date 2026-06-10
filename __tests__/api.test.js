const {
  STATE,
  findInspiration, findInspirationAll,
  generateMockup, generateMockupAll, pollPrediction,
} = require('../app');

const makeFile = (name = 'photo.jpg') => new File([''], name, { type: 'image/jpeg' });

const pushImage = (overrides = {}) => {
  const img = {
    id: 'test-img',
    file: makeFile(),
    url: 'blob:test',
    name: 'test.jpg',
    status: 'pending',
    inspiration: [],
    selectedInspiration: null,
    mockupUrl: null,
    ...overrides,
  };
  STATE.images.push(img);
  return img;
};

beforeEach(() => {
  STATE.images = [];
  STATE.settings = {
    googleApiKey: 'test-google-key',
    replicateKey: 'test-replicate-key',
    aestheticTheme: 'Test Theme',
    outputStyle: 'white background',
  };
  document.getElementById('toast').textContent = '';
  document.getElementById('toast').classList.add('hidden');

  // FileReader that resolves on next tick
  global.FileReader = class {
    readAsDataURL() {
      setTimeout(() => this.onload({ target: { result: 'data:image/jpeg;base64,mockbase64' } }), 0);
    }
  };

  global.fetch = jest.fn();
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

// ─── findInspiration ─────────────────────────────────────────────────────────

describe('findInspiration', () => {
  test('shows toast and skips fetch when no Google API key is set', async () => {
    STATE.settings.googleApiKey = '';
    pushImage();
    const p = findInspiration('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(global.fetch).not.toHaveBeenCalled();
    expect(document.getElementById('toast').textContent).toContain('Google Vision');
  });

  test('returns without calling fetch for an unknown image ID', async () => {
    const p = findInspiration('no-such-id');
    await jest.runAllTimersAsync();
    await p;
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('populates inspiration with visually similar images, capped at 6', async () => {
    pushImage();
    const urls = Array.from({ length: 10 }, (_, i) => ({ url: `http://img${i}.jpg` }));
    global.fetch.mockResolvedValue({
      json: () => Promise.resolve({ responses: [{ webDetection: { visuallySimilarImages: urls } }] }),
    });
    const p = findInspiration('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(STATE.images[0].inspiration).toHaveLength(6);
    expect(STATE.images[0].inspiration[0]).toBe('http://img0.jpg');
    expect(STATE.images[0].status).toBe('ready');
    expect(STATE.images[0].selectedInspiration).toBe(0);
  });

  test('collects partialMatchingImages from pagesWithMatchingImages', async () => {
    pushImage();
    global.fetch.mockResolvedValue({
      json: () => Promise.resolve({
        responses: [{
          webDetection: {
            pagesWithMatchingImages: [
              { partialMatchingImages: [{ url: 'http://page-img.jpg' }] },
            ],
          },
        }],
      }),
    });
    const p = findInspiration('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(STATE.images[0].inspiration).toContain('http://page-img.jpg');
    expect(STATE.images[0].status).toBe('ready');
  });

  test('handles empty webDetection without throwing', async () => {
    pushImage();
    global.fetch.mockResolvedValue({
      json: () => Promise.resolve({ responses: [{}] }),
    });
    const p = findInspiration('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(STATE.images[0].inspiration).toEqual([]);
    expect(STATE.images[0].status).toBe('ready');
  });

  test('sets status to error and shows toast on network failure', async () => {
    pushImage();
    global.fetch.mockRejectedValue(new Error('Network failure'));
    const p = findInspiration('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(STATE.images[0].status).toBe('error');
    expect(document.getElementById('toast').textContent).toContain('Vision API error');
  });
});

// ─── findInspirationAll ──────────────────────────────────────────────────────

describe('findInspirationAll', () => {
  test('shows toast and returns when no Google API key is set', async () => {
    STATE.settings.googleApiKey = '';
    const p = findInspirationAll();
    await jest.runAllTimersAsync();
    await p;
    expect(global.fetch).not.toHaveBeenCalled();
    expect(document.getElementById('toast').textContent).toContain('Google Vision');
  });

  test('processes only pending and error images — skips ready and done', async () => {
    STATE.images = [
      { id: 'a', file: makeFile(), url: 'blob:a', name: 'a.jpg', status: 'pending', inspiration: [], selectedInspiration: null, mockupUrl: null },
      { id: 'b', file: makeFile(), url: 'blob:b', name: 'b.jpg', status: 'ready', inspiration: ['u'], selectedInspiration: 0, mockupUrl: null },
      { id: 'c', file: makeFile(), url: 'blob:c', name: 'c.jpg', status: 'error', inspiration: [], selectedInspiration: null, mockupUrl: null },
      { id: 'd', file: makeFile(), url: 'blob:d', name: 'd.jpg', status: 'done', inspiration: [], selectedInspiration: null, mockupUrl: 'http://x.jpg' },
    ];
    global.fetch.mockResolvedValue({ json: () => Promise.resolve({ responses: [{ webDetection: {} }] }) });
    const p = findInspirationAll();
    await jest.runAllTimersAsync();
    await p;
    // fetch is called once per image that triggers findInspiration (a and c)
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});

// ─── generateMockup ──────────────────────────────────────────────────────────

describe('generateMockup', () => {
  test('shows toast and skips fetch when no Replicate API token is set', async () => {
    STATE.settings.replicateKey = '';
    pushImage();
    const p = generateMockup('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(global.fetch).not.toHaveBeenCalled();
    expect(document.getElementById('toast').textContent).toContain('Replicate');
  });

  test('returns without calling fetch for an unknown image ID', async () => {
    const p = generateMockup('no-such-id');
    await jest.runAllTimersAsync();
    await p;
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('sets mockupUrl and status to done on successful generation', async () => {
    pushImage({ status: 'ready' });
    global.fetch
      .mockResolvedValueOnce({ json: () => Promise.resolve({ id: 'pred-abc' }) })
      .mockResolvedValue({ json: () => Promise.resolve({ status: 'succeeded', output: ['http://mockup.jpg'] }) });
    const p = generateMockup('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(STATE.images[0].mockupUrl).toBe('http://mockup.jpg');
    expect(STATE.images[0].status).toBe('done');
  });

  test('sets status to error when prediction response has no ID', async () => {
    pushImage();
    global.fetch.mockResolvedValueOnce({ json: () => Promise.resolve({ detail: 'Unauthorized' }) });
    const p = generateMockup('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(STATE.images[0].status).toBe('error');
    expect(document.getElementById('toast').textContent).toContain('Generation error');
  });

  test('sets status to error when prediction output is empty', async () => {
    pushImage();
    global.fetch
      .mockResolvedValueOnce({ json: () => Promise.resolve({ id: 'pred-x' }) })
      .mockResolvedValue({ json: () => Promise.resolve({ status: 'succeeded', output: [] }) });
    const p = generateMockup('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(STATE.images[0].status).toBe('error');
  });

  test('embeds aestheticTheme and outputStyle in the prediction prompt', async () => {
    pushImage();
    global.fetch.mockResolvedValue({ json: () => Promise.resolve({ detail: 'fail' }) });
    const p = generateMockup('test-img');
    await jest.runAllTimersAsync();
    await p;
    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.input.prompt).toContain('Test Theme');
    expect(body.input.prompt).toContain('white background');
  });

  test('sends replicateKey as Bearer token in Authorization header', async () => {
    pushImage();
    global.fetch.mockResolvedValue({ json: () => Promise.resolve({ detail: 'fail' }) });
    const p = generateMockup('test-img');
    await jest.runAllTimersAsync();
    await p;
    expect(global.fetch.mock.calls[0][1].headers['Authorization']).toBe('Token test-replicate-key');
  });
});

// ─── pollPrediction ──────────────────────────────────────────────────────────

describe('pollPrediction', () => {
  test('returns prediction data when status is succeeded', async () => {
    global.fetch.mockResolvedValue({
      json: () => Promise.resolve({ status: 'succeeded', output: ['http://result.jpg'] }),
    });
    const p = pollPrediction('pred-123');
    await jest.runAllTimersAsync();
    const result = await p;
    expect(result.output[0]).toBe('http://result.jpg');
  });

  test('throws when prediction status is failed', async () => {
    global.fetch.mockResolvedValue({
      json: () => Promise.resolve({ status: 'failed', error: 'model crashed' }),
    });
    const p = pollPrediction('pred-456');
    const assertion = expect(p).rejects.toThrow('Prediction failed: model crashed');
    await jest.runAllTimersAsync();
    await assertion;
  });

  test('throws a timeout error after 60 unsuccessful polls', async () => {
    global.fetch.mockResolvedValue({
      json: () => Promise.resolve({ status: 'processing' }),
    });
    const p = pollPrediction('pred-789');
    const assertion = expect(p).rejects.toThrow('Prediction timed out');
    await jest.runAllTimersAsync();
    await assertion;
    expect(global.fetch).toHaveBeenCalledTimes(60);
  });

  test('uses replicateKey in Authorization header when polling', async () => {
    STATE.settings.replicateKey = 'my-secret-token';
    global.fetch.mockResolvedValue({
      json: () => Promise.resolve({ status: 'succeeded', output: ['url'] }),
    });
    const p = pollPrediction('pred-123');
    await jest.runAllTimersAsync();
    await p;
    expect(global.fetch.mock.calls[0][1].headers['Authorization']).toBe('Token my-secret-token');
  });

  test('succeeds on a later poll after several processing responses', async () => {
    global.fetch
      .mockResolvedValueOnce({ json: () => Promise.resolve({ status: 'processing' }) })
      .mockResolvedValueOnce({ json: () => Promise.resolve({ status: 'processing' }) })
      .mockResolvedValue({ json: () => Promise.resolve({ status: 'succeeded', output: ['http://late.jpg'] }) });
    const p = pollPrediction('pred-late');
    await jest.runAllTimersAsync();
    const result = await p;
    expect(result.output[0]).toBe('http://late.jpg');
    expect(global.fetch).toHaveBeenCalledTimes(3);
  });
});

// ─── generateMockupAll ───────────────────────────────────────────────────────

describe('generateMockupAll', () => {
  test('shows toast and returns when no Replicate token is set', async () => {
    STATE.settings.replicateKey = '';
    const p = generateMockupAll();
    await jest.runAllTimersAsync();
    await p;
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('only processes ready and pending images — skips done and error', async () => {
    STATE.images = [
      { id: 'a', file: makeFile(), url: 'blob:a', name: 'a.jpg', status: 'ready', inspiration: [], selectedInspiration: null, mockupUrl: null },
      { id: 'b', file: makeFile(), url: 'blob:b', name: 'b.jpg', status: 'done', inspiration: [], selectedInspiration: null, mockupUrl: 'http://x.jpg' },
      { id: 'c', file: makeFile(), url: 'blob:c', name: 'c.jpg', status: 'pending', inspiration: [], selectedInspiration: null, mockupUrl: null },
      { id: 'd', file: makeFile(), url: 'blob:d', name: 'd.jpg', status: 'error', inspiration: [], selectedInspiration: null, mockupUrl: null },
    ];
    // Return no id so generateMockup fails fast (1 fetch per image, no polling)
    global.fetch.mockResolvedValue({ json: () => Promise.resolve({ detail: 'fail' }) });
    const p = generateMockupAll();
    await jest.runAllTimersAsync();
    await p;
    // a (ready) and c (pending) each trigger one fetch; b (done) and d (error) are skipped
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});
