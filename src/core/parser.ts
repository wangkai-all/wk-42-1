import type { TraceEntry, Timing } from '@/types/trace';
import { inferEntryType, inferCacheStatus, isMixedContent, isCorsRequest, getFileNameFromUrl } from '@/utils/normalize';
import { generateId } from '@/utils/time';

interface PerformanceTiming {
  startTime: number;
  endTime: number;
  redirectStart?: number;
  redirectEnd?: number;
  fetchStart?: number;
  domainLookupStart?: number;
  domainLookupEnd?: number;
  connectStart?: number;
  connectEnd?: number;
  secureConnectionStart?: number;
  requestStart?: number;
  responseStart?: number;
  responseEnd?: number;
}

interface PerformanceEntryLike {
  name: string;
  entryType: string;
  startTime: number;
  duration: number;
  initiatorType?: string;
  transferSize?: number;
  encodedBodySize?: number;
  decodedBodySize?: number;
  nextHopProtocol?: string;
  serverTiming?: any[];
  workerStart?: number;
  redirectStart?: number;
  redirectEnd?: number;
  fetchStart?: number;
  domainLookupStart?: number;
  domainLookupEnd?: number;
  connectStart?: number;
  connectEnd?: number;
  secureConnectionStart?: number;
  requestStart?: number;
  responseStart?: number;
  responseEnd?: number;
}

interface HARLog {
  entries: HAREntry[];
  pages?: HARPage[];
}

interface HAREntry {
  request: {
    url: string;
    method: string;
    headers: { name: string; value: string }[];
  };
  response: {
    status: number;
    headers: { name: string; value: string }[];
    content: {
      size: number;
      mimeType: string;
      compression?: number;
    };
  };
  startedDateTime: string;
  time: number;
  timings: {
    blocked: number;
    dns: number;
    connect: number;
    send: number;
    wait: number;
    receive: number;
    ssl: number;
  };
  _initiator?: string;
  cache?: {
    beforeRequest?: any;
    afterRequest?: any;
  };
}

interface HARPage {
  startedDateTime: string;
  id: string;
  title: string;
  pageTimings: {
    onContentLoad: number;
    onLoad: number;
  };
}

export type TraceInput = PerformanceEntryLike[] | HARLog | TraceEntry[] | Record<string, any>;

export class TraceParser {
  private pageOrigin: string = 'https://example.com';
  private pageProtocol: string = 'https:';

  setOrigin(origin: string): void {
    try {
      const url = new URL(origin);
      this.pageOrigin = url.origin;
      this.pageProtocol = url.protocol;
    } catch {
      // keep defaults
    }
  }

  parse(input: TraceInput): TraceEntry[] {
    if (Array.isArray(input)) {
      if (input.length === 0) return [];
      const first = input[0];
      if ('entryType' in first && 'startTime' in first) {
        return this.parsePerformanceEntries(input as PerformanceEntryLike[]);
      }
      if ('type' in first && 'timing' in first) {
        return this.parseNativeEntries(input as TraceEntry[]);
      }
      return this.parsePerformanceEntries(input as PerformanceEntryLike[]);
    }

    if ('log' in input && input.log && Array.isArray(input.log.entries)) {
      return this.parseHAR(input as HARLog);
    }

    if ('entries' in input && Array.isArray(input.entries)) {
      return this.parse(input.entries as TraceInput);
    }

    throw new Error('Unsupported trace format');
  }

  private parsePerformanceEntries(entries: PerformanceEntryLike[]): TraceEntry[] {
    const navigationStart = entries.find(e => e.entryType === 'navigation')?.startTime || 
                           entries.reduce((min, e) => Math.min(min, e.startTime), Infinity);

    return entries.map((entry, idx) => {
      const type = inferEntryType(entry.name, entry.initiatorType);
      const timing = this.extractTiming(entry as any, navigationStart);
      
      const fromCache = entry.transferSize === 0 && entry.encodedBodySize && entry.encodedBodySize > 0;
      const cacheStatus = inferCacheStatus(
        entry.transferSize || 0,
        entry.encodedBodySize || 0,
        timing.responseStart,
        timing.requestStart
      );

      return {
        id: `perf-${idx}-${generateId()}`,
        name: getFileNameFromUrl(entry.name),
        url: entry.name,
        type,
        method: type === 'navigation' ? 'GET' : 'GET',
        status: 200,
        startTime: entry.startTime - navigationStart,
        duration: entry.duration,
        timing,
        transferSize: entry.transferSize || 0,
        encodedBodySize: entry.encodedBodySize || 0,
        decodedBodySize: entry.decodedBodySize || 0,
        fromCache,
        cacheStatus,
        protocol: entry.nextHopProtocol || 'h2',
        isCors: isCorsRequest(entry.name, this.pageOrigin),
        isMixedContent: isMixedContent(entry.name, this.pageProtocol),
        initiator: null,
        dependencies: [],
      };
    });
  }

  private extractTiming(entry: PerformanceTiming, navigationStart: number): Timing {
    const base = entry.startTime - navigationStart;
    
    const queueStart = base;
    const queueEnd = base + Math.max(0, (entry.fetchStart || entry.startTime) - entry.startTime);
    const dnsStart = queueEnd;
    const dnsEnd = dnsStart + Math.max(0, (entry.domainLookupEnd || entry.fetchStart || entry.startTime) - (entry.domainLookupStart || entry.fetchStart || entry.startTime));
    const tcpStart = dnsEnd;
    const hasTls = entry.secureConnectionStart && entry.secureConnectionStart > 0;
    const tcpEnd = tcpStart + Math.max(0, (hasTls ? entry.secureConnectionStart! : entry.connectEnd || entry.domainLookupEnd) - (entry.connectStart || entry.domainLookupEnd || 0));
    const tlsStart = hasTls ? tcpEnd : tcpEnd;
    const tlsEnd = hasTls ? tlsStart + Math.max(0, (entry.connectEnd || entry.secureConnectionStart!) - entry.secureConnectionStart!) : tcpEnd;
    const requestStart = tlsEnd;
    const responseStart = requestStart + Math.max(0, (entry.responseStart || entry.requestStart || entry.startTime) - (entry.requestStart || entry.connectEnd || entry.startTime));
    const responseEnd = base + entry.endTime - entry.startTime;

    return {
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
    };
  }

  private parseHAR(har: HARLog): TraceEntry[] {
    const pageStartTime = har.pages?.[0]?.startedDateTime 
      ? new Date(har.pages[0].startedDateTime).getTime() 
      : har.entries.length > 0 
        ? new Date(har.entries[0].startedDateTime).getTime() 
        : 0;

    return har.entries.map((entry, idx) => {
      const startTime = new Date(entry.startedDateTime).getTime() - pageStartTime;
      const duration = entry.time;
      const type = inferEntryType(entry.request.url, entry._initiator);
      
      const timings = entry.timings;
      const queueStart = startTime;
      const queueEnd = startTime + Math.max(0, timings.blocked);
      const dnsStart = queueEnd;
      const dnsEnd = dnsStart + Math.max(0, timings.dns);
      const tcpStart = dnsEnd;
      const hasTls = timings.ssl > 0;
      const tcpEnd = tcpStart + Math.max(0, hasTls ? timings.connect - timings.ssl : timings.connect);
      const tlsStart = hasTls ? tcpEnd : tcpEnd;
      const tlsEnd = hasTls ? tlsStart + Math.max(0, timings.ssl) : tcpEnd;
      const requestStart = tlsEnd;
      const responseStart = requestStart + Math.max(0, timings.wait);
      const responseEnd = responseStart + Math.max(0, timings.receive);

      const transferSize = entry.response.content.size + (entry.response.content.compression || 0);
      const encodedBodySize = entry.response.content.size;
      const fromCache = !!entry.cache?.beforeRequest;
      const cacheStatus = fromCache ? 'hit' : inferCacheStatus(transferSize, encodedBodySize, timings.wait, 0);

      return {
        id: `har-${idx}-${generateId()}`,
        name: getFileNameFromUrl(entry.request.url),
        url: entry.request.url,
        type,
        method: entry.request.method,
        status: entry.response.status,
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
        transferSize,
        encodedBodySize,
        decodedBodySize: entry.response.content.size,
        fromCache,
        cacheStatus,
        protocol: 'h2',
        isCors: isCorsRequest(entry.request.url, this.pageOrigin),
        isMixedContent: isMixedContent(entry.request.url, this.pageProtocol),
        initiator: null,
        dependencies: [],
      };
    });
  }

  private parseNativeEntries(entries: TraceEntry[]): TraceEntry[] {
    return entries.map((entry, idx) => ({
      ...entry,
      id: entry.id || `native-${idx}-${generateId()}`,
      name: entry.name || getFileNameFromUrl(entry.url),
      isCors: entry.isCors ?? isCorsRequest(entry.url, this.pageOrigin),
      isMixedContent: entry.isMixedContent ?? isMixedContent(entry.url, this.pageProtocol),
      dependencies: entry.dependencies || [],
    }));
  }
}

export const traceParser = new TraceParser();
