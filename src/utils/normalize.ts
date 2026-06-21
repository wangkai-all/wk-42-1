import type { TraceEntry, EntryType } from '@/types/trace';

export function inferEntryType(url: string, initiatorType?: string): EntryType {
  if (initiatorType === 'navigation') return 'navigation';
  if (initiatorType === 'xmlhttprequest') return 'xhr';
  if (initiatorType === 'fetch') return 'fetch';
  if (initiatorType === 'script') return 'script';
  if (initiatorType === 'css') return 'stylesheet';
  if (initiatorType === 'link') return 'stylesheet';
  if (initiatorType === 'img') return 'image';

  const path = url.split('?')[0].toLowerCase();
  if (path.endsWith('.js') || path.includes('/js/')) return 'script';
  if (path.endsWith('.css') || path.includes('/css/')) return 'stylesheet';
  if (/\.(png|jpg|jpeg|gif|svg|webp|ico|bmp)$/.test(path)) return 'image';
  if (/\.(woff|woff2|ttf|otf|eot)$/.test(path)) return 'font';
  if (/\.(html|htm)$/.test(path)) return 'navigation';

  return 'other';
}

export function inferCacheStatus(
  transferSize: number,
  encodedBodySize: number,
  responseStart: number,
  requestStart: number
): 'hit' | 'miss' | 'revalidate' | 'none' {
  if (transferSize === 0 && encodedBodySize > 0) return 'hit';
  if (transferSize > 0 && transferSize < encodedBodySize) return 'revalidate';
  if (responseStart - requestStart < 50 && transferSize > 0) return 'hit';
  return 'miss';
}

export function isMixedContent(url: string, parentProtocol: string = 'https:'): boolean {
  try {
    const urlObj = new URL(url);
    return parentProtocol === 'https:' && urlObj.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isCorsRequest(url: string, pageOrigin: string): boolean {
  try {
    const urlObj = new URL(url);
    const originObj = new URL(pageOrigin);
    return urlObj.origin !== originObj.origin;
  } catch {
    return false;
  }
}

export function getFileNameFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const parts = pathname.split('/');
    return parts[parts.length - 1] || pathname || url;
  } catch {
    return url;
  }
}

export function sortEntriesByTime(entries: TraceEntry[]): TraceEntry[] {
  return [...entries].sort((a, b) => a.startTime - b.startTime);
}
