import type { TraceEntry } from '@/types/trace';

const BASE_URL = 'https://example.com';

function createEntry(
  id: string,
  url: string,
  type: TraceEntry['type'],
  startTime: number,
  duration: number,
  overrides: Partial<TraceEntry> = {}
): TraceEntry {
  const queueStart = startTime;
  const queueEnd = queueStart + Math.min(duration * 0.1, 20);
  const dnsStart = queueEnd;
  const dnsEnd = dnsStart + Math.min(duration * 0.15, 30);
  const tcpStart = dnsEnd;
  const tcpEnd = tcpStart + Math.min(duration * 0.2, 40);
  const tlsStart = tcpEnd;
  const tlsEnd = tlsStart + Math.min(duration * 0.15, 30);
  const requestStart = tlsEnd;
  const responseStart = requestStart + Math.min(duration * 0.25, 80);
  const responseEnd = startTime + duration;

  return {
    id,
    name: url.split('/').pop() || url,
    url,
    type,
    method: 'GET',
    status: 200,
    startTime,
    duration,
    timing: {
      queueStart,
      queueEnd,
      dnsStart,
      dnsEnd,
      tcpStart,
      tcpEnd,
      tlsStart,
      tlsEnd,
      requestStart,
      responseStart,
      responseEnd,
    },
    transferSize: 1024 * 50,
    encodedBodySize: 1024 * 45,
    decodedBodySize: 1024 * 100,
    fromCache: false,
    cacheStatus: 'miss',
    protocol: 'h2',
    isCors: false,
    isMixedContent: false,
    initiator: null,
    dependencies: [],
    ...overrides,
  };
}

export const sampleTrace: TraceEntry[] = [
  createEntry('nav-1', `${BASE_URL}/`, 'navigation', 0, 450),
  
  createEntry('css-1', `${BASE_URL}/styles/main.css`, 'stylesheet', 50, 200, {
    initiator: 'nav-1',
  }),
  createEntry('css-2', `${BASE_URL}/styles/vendor.css`, 'stylesheet', 55, 180, {
    initiator: 'nav-1',
  }),
  
  createEntry('js-1', `${BASE_URL}/js/vendor.js`, 'script', 100, 350, {
    initiator: 'nav-1',
    transferSize: 1024 * 200,
    encodedBodySize: 1024 * 180,
    decodedBodySize: 1024 * 500,
  }),
  createEntry('js-2', `${BASE_URL}/js/app.js`, 'script', 120, 280, {
    initiator: 'nav-1',
  }),
  createEntry('js-3', `${BASE_URL}/js/utils.js`, 'script', 150, 150, {
    initiator: 'nav-1',
  }),
  
  createEntry('img-1', `${BASE_URL}/images/logo.png`, 'image', 200, 120, {
    initiator: 'css-1',
    fromCache: true,
    cacheStatus: 'hit',
    transferSize: 0,
  }),
  createEntry('img-2', `${BASE_URL}/images/hero.jpg`, 'image', 220, 400, {
    initiator: 'css-1',
    transferSize: 1024 * 300,
    encodedBodySize: 1024 * 280,
    decodedBodySize: 1024 * 800,
  }),
  createEntry('img-3', `${BASE_URL}/images/icon.svg`, 'image', 230, 80, {
    initiator: 'css-1',
    fromCache: true,
    cacheStatus: 'hit',
    transferSize: 0,
  }),
  createEntry('img-4', `${BASE_URL}/images/banner.png`, 'image', 250, 350, {
    initiator: 'css-2',
    transferSize: 1024 * 250,
    encodedBodySize: 1024 * 230,
    decodedBodySize: 1024 * 600,
  }),
  createEntry('img-5', `${BASE_URL}/images/logo.png`, 'image', 260, 115, {
    initiator: 'js-2',
    fromCache: true,
    cacheStatus: 'hit',
    transferSize: 0,
  }),
  
  createEntry('font-1', `${BASE_URL}/fonts/inter.woff2`, 'font', 300, 200, {
    initiator: 'css-1',
  }),
  createEntry('font-2', `${BASE_URL}/fonts/jetbrains-mono.woff2`, 'font', 310, 180, {
    initiator: 'css-1',
  }),
  
  createEntry('api-1', `${BASE_URL}/api/user`, 'fetch', 450, 150, {
    initiator: 'js-2',
    method: 'GET',
  }),
  createEntry('api-2', `${BASE_URL}/api/products`, 'xhr', 470, 200, {
    initiator: 'js-2',
    method: 'GET',
  }),
  createEntry('api-3', `${BASE_URL}/api/settings`, 'fetch', 480, 120, {
    initiator: 'js-2',
    method: 'GET',
  }),
  createEntry('api-4', `${BASE_URL}/api/notifications`, 'xhr', 500, 180, {
    initiator: 'js-1',
    method: 'GET',
  }),
  createEntry('api-5', `${BASE_URL}/api/analytics`, 'fetch', 520, 80, {
    initiator: 'js-1',
    method: 'POST',
  }),
  
  createEntry('img-6', `${BASE_URL}/images/product1.jpg`, 'image', 680, 300, {
    initiator: 'api-2',
    transferSize: 1024 * 150,
  }),
  createEntry('img-7', `${BASE_URL}/images/product2.jpg`, 'image', 690, 280, {
    initiator: 'api-2',
    transferSize: 1024 * 140,
  }),
  createEntry('img-8', `${BASE_URL}/images/product3.jpg`, 'image', 700, 320, {
    initiator: 'api-2',
    transferSize: 1024 * 160,
  }),
  createEntry('img-9', `${BASE_URL}/images/avatar.png`, 'image', 600, 100, {
    initiator: 'api-1',
    fromCache: true,
    cacheStatus: 'hit',
    transferSize: 0,
  }),
  
  createEntry('other-1', `${BASE_URL}/manifest.json`, 'other', 400, 60, {
    initiator: 'nav-1',
  }),
];

export function generateLargeTrace(count: number): TraceEntry[] {
  const entries: TraceEntry[] = [];
  const types: TraceEntry['type'][] = ['script', 'stylesheet', 'image', 'xhr', 'fetch', 'other'];
  
  entries.push(createEntry('nav-0', `${BASE_URL}/`, 'navigation', 0, 300));
  
  for (let i = 0; i < count; i++) {
    const type = types[Math.floor(Math.random() * types.length)];
    const startTime = 100 + Math.random() * 5000;
    const duration = 50 + Math.random() * 500;
    const id = `entry-${i}`;
    
    const initiatorIdx = Math.floor(Math.random() * Math.min(i + 1, entries.length));
    const initiator = entries[initiatorIdx]?.id || 'nav-0';
    
    entries.push(createEntry(id, `${BASE_URL}/resource/${i}`, type, startTime, duration, {
      initiator,
      fromCache: Math.random() > 0.7,
      cacheStatus: Math.random() > 0.7 ? 'hit' : 'miss',
    }));
  }
  
  return entries.sort((a, b) => a.startTime - b.startTime);
}
