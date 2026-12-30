// The browser bits that src/ touches while it builds geometry (canvas textures, key listeners, storage), as inert
// stand-ins: nothing is drawn, only the geometry is kept. Import this before anything from src/.
const gradient = { addColorStop() {} };
const ctx = (): unknown => new Proxy({} as Record<string | symbol, unknown>, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return () => ({ width: 0 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => gradient;
    if (k === 'getImageData' || k === 'createImageData') return (_x: number, _y: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
    return () => undefined;
  },
  set(t, k, v) { t[k] = v; return true; },
});
const element = (tag: string): Record<string, unknown> => {
  const el: Record<string, unknown> = {
    tagName: tag.toUpperCase(), style: { setProperty() {} }, dataset: {}, width: 1, height: 1, children: [], textContent: '', innerHTML: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute: () => null, removeAttribute() {},
    append() {}, appendChild() {}, prepend() {}, remove() {}, querySelector: () => element('div'), querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1, right: 1, bottom: 1 }), closest: () => null, focus() {}, blur() {}, click() {},
  };
  if (tag === 'canvas') { const c = ctx(); el.getContext = () => c; el.toDataURL = () => ''; }
  return el;
};
const doc = {
  ...element('document'), createElement: element, createElementNS: (_: string, t: string) => element(t), getElementById: () => element('div'),
  documentElement: element('html'), body: element('body'), head: element('head'), fonts: { load: async () => [], ready: Promise.resolve() }, hidden: false, activeElement: null,
};
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const g = globalThis as Record<string, unknown>;
const def = (k: string, v: unknown) => Object.defineProperty(g, k, { value: v, writable: true, configurable: true });
def('document', doc);
def('window', g);
def('localStorage', store);
def('navigator', { language: 'mk', languages: ['mk'], userAgent: 'node', maxTouchPoints: 0, getGamepads: () => [] });
def('location', { search: '', hash: '', pathname: '/', href: 'http://localhost/', origin: 'http://localhost' });
def('history', { replaceState() {}, pushState() {} });
def('addEventListener', () => {});
def('removeEventListener', () => {});
def('matchMedia', () => ({ matches: false, addEventListener() {} }));
def('innerWidth', 1600); def('innerHeight', 1000); def('devicePixelRatio', 1);
def('requestAnimationFrame', () => 0);
