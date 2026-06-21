import type { TraceEntry, DiagnosticAlert, AlertType, AlertSeverity } from '@/types/trace';
import { generateId } from '@/utils/time';

interface DiagnosticsConfig {
  slowTTFBThreshold: number;
  largePayloadThreshold: number;
  duplicateTimeWindow: number;
}

const DEFAULT_CONFIG: DiagnosticsConfig = {
  slowTTFBThreshold: 500,
  largePayloadThreshold: 1024 * 500,
  duplicateTimeWindow: 5000,
};

type RuleFn = (entries: TraceEntry[], config: DiagnosticsConfig) => DiagnosticAlert[];

export class DiagnosticsEngine {
  private config: DiagnosticsConfig;
  private rules: Map<AlertType, RuleFn>;

  constructor(config: Partial<DiagnosticsConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.rules = new Map();
    this.registerRules();
  }

  private registerRules(): void {
    this.rules.set('duplicate', this.detectDuplicateRequests.bind(this));
    this.rules.set('cache', this.analyzeCachePerformance.bind(this));
    this.rules.set('cors', this.detectCorsIssues.bind(this));
    this.rules.set('mixed-content', this.detectMixedContent.bind(this));
    this.rules.set('slow-ttfb', this.detectSlowTTFB.bind(this));
    this.rules.set('large-payload', this.detectLargePayloads.bind(this));
  }

  run(entries: TraceEntry[]): DiagnosticAlert[] {
    const alerts: DiagnosticAlert[] = [];
    for (const rule of this.rules.values()) {
      alerts.push(...rule(entries, this.config));
    }
    return alerts.sort((a, b) => {
      const severityOrder = { error: 0, warning: 1, info: 2 };
      return severityOrder[a.severity] - severityOrder[b.severity];
    });
  }

  private createAlert(
    type: AlertType,
    severity: AlertSeverity,
    message: string,
    requestIds: string[],
    details: Record<string, any> = {}
  ): DiagnosticAlert {
    return {
      id: `alert-${generateId()}`,
      type,
      severity,
      message,
      requestIds,
      details,
    };
  }

  private detectDuplicateRequests(entries: TraceEntry[], config: DiagnosticsConfig): DiagnosticAlert[] {
    const alerts: DiagnosticAlert[] = [];
    const urlGroups = new Map<string, TraceEntry[]>();

    for (const entry of entries) {
      const key = `${entry.method}:${entry.url}`;
      if (!urlGroups.has(key)) {
        urlGroups.set(key, []);
      }
      urlGroups.get(key)!.push(entry);
    }

    for (const [key, group] of urlGroups) {
      if (group.length > 1) {
        const sorted = [...group].sort((a, b) => a.startTime - b.startTime);
        const withinWindow: TraceEntry[] = [];
        let windowStart = sorted[0].startTime;

        for (const entry of sorted) {
          if (entry.startTime - windowStart <= config.duplicateTimeWindow) {
            withinWindow.push(entry);
          } else {
            if (withinWindow.length > 1) break;
            withinWindow.length = 0;
            withinWindow.push(entry);
            windowStart = entry.startTime;
          }
        }

        if (withinWindow.length > 1) {
          alerts.push(this.createAlert(
            'duplicate',
            'warning',
            `重复请求: ${key} 在 ${config.duplicateTimeWindow}ms 内发起了 ${withinWindow.length} 次`,
            withinWindow.map(e => e.id),
            {
              url: withinWindow[0].url,
              method: withinWindow[0].method,
              count: withinWindow.length,
              timeWindow: config.duplicateTimeWindow,
              timestamps: withinWindow.map(e => e.startTime),
            }
          ));
        }
      }
    }

    return alerts;
  }

  private analyzeCachePerformance(entries: TraceEntry[]): DiagnosticAlert[] {
    const alerts: DiagnosticAlert[] = [];
    const cacheableTypes = new Set(['script', 'stylesheet', 'image', 'font']);
    const unoptimizedEntries: TraceEntry[] = [];

    for (const entry of entries) {
      if (cacheableTypes.has(entry.type) && !entry.fromCache && entry.cacheStatus !== 'hit') {
        unoptimizedEntries.push(entry);
      }
    }

    const total = entries.filter(e => cacheableTypes.has(e.type)).length;
    const hitRate = total > 0 ? ((total - unoptimizedEntries.length) / total * 100).toFixed(1) : '0';

    if (unoptimizedEntries.length > 0 && total > 0) {
      alerts.push(this.createAlert(
        'cache',
        parseFloat(hitRate) < 50 ? 'warning' : 'info',
        `缓存命中率: ${hitRate}%, ${unoptimizedEntries.length} 个可缓存资源未使用缓存`,
        unoptimizedEntries.map(e => e.id),
        {
          hitRate: parseFloat(hitRate),
          unoptimizedCount: unoptimizedEntries.length,
          totalCacheable: total,
          suggestion: '考虑为静态资源添加适当的 Cache-Control 头',
        }
      ));
    }

    return alerts;
  }

  private detectCorsIssues(entries: TraceEntry[]): DiagnosticAlert[] {
    const alerts: DiagnosticAlert[] = [];
    const corsEntries = entries.filter(e => e.isCors);
    const slowCors = corsEntries.filter(e => {
      const ttfb = e.timing.responseStart - e.timing.requestStart;
      return ttfb > this.config.slowTTFBThreshold;
    });

    if (corsEntries.length > 0) {
      alerts.push(this.createAlert(
        'cors',
        slowCors.length > 0 ? 'warning' : 'info',
        `检测到 ${corsEntries.length} 个跨域请求${slowCors.length > 0 ? `, 其中 ${slowCors.length} 个 TTFB 超过 ${this.config.slowTTFBThreshold}ms` : ''}`,
        corsEntries.map(e => e.id),
        {
          totalCors: corsEntries.length,
          slowCorsCount: slowCors.length,
          suggestion: '考虑使用 CDN 或预连接优化跨域请求',
        }
      ));
    }

    return alerts;
  }

  private detectMixedContent(entries: TraceEntry[]): DiagnosticAlert[] {
    const alerts: DiagnosticAlert[] = [];
    const mixedEntries = entries.filter(e => e.isMixedContent);

    if (mixedEntries.length > 0) {
      alerts.push(this.createAlert(
        'mixed-content',
        'error',
        `检测到 ${mixedEntries.length} 个混合内容请求（HTTP over HTTPS）`,
        mixedEntries.map(e => e.id),
        {
          count: mixedEntries.length,
          urls: mixedEntries.map(e => e.url),
          suggestion: '请将所有资源升级为 HTTPS 协议',
        }
      ));
    }

    return alerts;
  }

  private detectSlowTTFB(entries: TraceEntry[], config: DiagnosticsConfig): DiagnosticAlert[] {
    const alerts: DiagnosticAlert[] = [];
    const slowEntries: TraceEntry[] = [];

    for (const entry of entries) {
      const ttfb = entry.timing.responseStart - entry.timing.requestStart;
      if (ttfb > config.slowTTFBThreshold) {
        slowEntries.push(entry);
      }
    }

    if (slowEntries.length > 0) {
      const maxTTFB = Math.max(...slowEntries.map(e => e.timing.responseStart - e.timing.requestStart));
      alerts.push(this.createAlert(
        'slow-ttfb',
        'warning',
        `${slowEntries.length} 个请求 TTFB 超过 ${config.slowTTFBThreshold}ms，最长 ${maxTTFB.toFixed(0)}ms`,
        slowEntries.map(e => e.id),
        {
          count: slowEntries.length,
          maxTTFB,
          threshold: config.slowTTFBThreshold,
          suggestion: '考虑优化后端响应时间或使用缓存',
        }
      ));
    }

    return alerts;
  }

  private detectLargePayloads(entries: TraceEntry[], config: DiagnosticsConfig): DiagnosticAlert[] {
    const alerts: DiagnosticAlert[] = [];
    const largeEntries: TraceEntry[] = [];

    for (const entry of entries) {
      if (entry.encodedBodySize > config.largePayloadThreshold) {
        largeEntries.push(entry);
      }
    }

    if (largeEntries.length > 0) {
      const totalSize = largeEntries.reduce((sum, e) => sum + e.encodedBodySize, 0);
      alerts.push(this.createAlert(
        'large-payload',
        'warning',
        `${largeEntries.length} 个响应体超过 ${(config.largePayloadThreshold / 1024).toFixed(0)}KB，总计 ${(totalSize / 1024 / 1024).toFixed(2)}MB`,
        largeEntries.map(e => e.id),
        {
          count: largeEntries.length,
          totalSize,
          threshold: config.largePayloadThreshold,
          suggestion: '考虑启用压缩、分页或优化资源大小',
        }
      ));
    }

    return alerts;
  }

  getStats(entries: TraceEntry[]): {
    totalRequests: number;
    totalDuration: number;
    totalTransferred: number;
    totalDecoded: number;
    cacheHitRate: number;
    corsCount: number;
    errorCount: number;
  } {
    const totalRequests = entries.length;
    const totalDuration = entries.length > 0 
      ? Math.max(...entries.map(e => e.startTime + e.duration)) 
      : 0;
    const totalTransferred = entries.reduce((sum, e) => sum + e.transferSize, 0);
    const totalDecoded = entries.reduce((sum, e) => sum + e.decodedBodySize, 0);
    const cacheable = entries.filter(e => ['script', 'stylesheet', 'image', 'font'].includes(e.type));
    const cacheHits = cacheable.filter(e => e.fromCache || e.cacheStatus === 'hit').length;
    const cacheHitRate = cacheable.length > 0 ? cacheHits / cacheable.length : 0;
    const corsCount = entries.filter(e => e.isCors).length;
    const errorCount = entries.filter(e => e.status >= 400).length;

    return {
      totalRequests,
      totalDuration,
      totalTransferred,
      totalDecoded,
      cacheHitRate,
      corsCount,
      errorCount,
    };
  }
}

export const diagnosticsEngine = new DiagnosticsEngine();
