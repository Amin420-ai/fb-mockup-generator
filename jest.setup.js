document.body.innerHTML = `
  <div id="settingsModal" class="hidden"></div>
  <input id="googleApiKey" type="password" value="" />
  <input id="replicateKey" type="password" value="" />
  <select id="aestheticTheme">
    <option value="Zus Coffee minimalist aesthetic">Zus Coffee</option>
    <option value="Kaffe minimalist aesthetic">Kaffe</option>
    <option value="custom">Custom</option>
  </select>
  <input id="customTheme" class="hidden" value="" />
  <select id="outputStyle">
    <option value="white background product focused">White Background</option>
    <option value="lifestyle scene hand holding cup">Lifestyle Scene</option>
  </select>
  <div id="uploadStats" class="hidden">
    <span id="uploadCount">0</span>
  </div>
  <div id="uploadArea"></div>
  <div id="gridSection" style="display:none">
    <div id="imageGrid"></div>
  </div>
  <div id="exportSection" style="display:none">
    <span id="readyCount">0</span>
    <input type="checkbox" id="expInstagram" checked />
    <input type="checkbox" id="expTikTok" checked />
    <input type="checkbox" id="expWeb" checked />
  </div>
  <div id="toast" class="hidden"></div>
`;

// localStorage mock
const localStorageMock = (() => {
  let store = {};
  return {
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, value) => { store[key] = String(value); },
    removeItem: (key) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();
Object.defineProperty(window, 'localStorage', { value: localStorageMock, writable: true });

// URL mocks
global.URL.createObjectURL = () => 'blob:mock-' + Math.random().toString(36).slice(2);
global.URL.revokeObjectURL = () => {};
