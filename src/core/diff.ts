import type { TraceEntry, DiffResult, DiffModified, DiffChange } from '@/types/trace';

export class DiffEngine {
  compare(before: TraceEntry[], after: TraceEntry[]): DiffResult {
    const beforeMap = new Map(before.map(e => [this.getKey(e), e]));
    const afterMap = new Map(after.map(e => [this.getKey(e), e]));
    const allKeys = new Set([...beforeMap.keys(), ...afterMap.keys()]);

    const added: TraceEntry[] = [];
    const removed: TraceEntry[] = [];
    const modified: DiffModified[] = [];

    for (const key of allKeys) {
      const hasBefore = beforeMap.has(key);
      const hasAfter = afterMap.has(key);

      if (hasBefore && !hasAfter) {
        removed.push(beforeMap.get(key)!);
      } else if (!hasBefore && hasAfter) {
        added.push(afterMap.get(key)!);
      } else if (hasBefore && hasAfter) {
        const beforeEntry = beforeMap.get(key)!;
        const afterEntry = afterMap.get(key)!;
        const changes = this.computeChanges(beforeEntry, afterEntry);
        if (changes.length > 0) {
          modified.push({ before: beforeEntry, after: afterEntry, changes });
        }
      }
    }

    const summary = {
      totalRequestsBefore: before.length,
      totalRequestsAfter: after.length,
      totalDurationBefore: before.length > 0 ? Math.max(...before.map(e => e.startTime + e.duration)) : 0,
      totalDurationAfter: after.length > 0 ? Math.max(...after.map(e => e.startTime + e.duration)) : 0,
      transferredBytesBefore: before.reduce((sum, e) => sum + e.transferSize, 0),
      transferredBytesAfter: after.reduce((sum, e) => sum + e.transferSize, 0),
    };

    return { added, removed, modified, summary };
  }

  private getKey(entry: TraceEntry): string {
    return `${entry.method}:${entry.url}`;
  }

  private computeChanges(before: TraceEntry, after: TraceEntry): DiffChange[] {
    const changes: DiffChange[] = [];
    const numericFields = [
      'duration',
      'startTime',
      'transferSize',
      'encodedBodySize',
      'decodedBodySize',
    ] as const;

    for (const field of numericFields) {
      const beforeVal = before[field];
      const afterVal = after[field];
      if (Math.abs(afterVal - beforeVal) > 1) {
        changes.push({
          field,
          before: beforeVal,
          after: afterVal,
          delta: afterVal - beforeVal,
        });
      }
    }

    const timingFields: (keyof TraceEntry['timing'])[] = [
      'queueStart', 'queueEnd', 'dnsStart', 'dnsEnd',
      'tcpStart', 'tcpEnd', 'tlsStart', 'tlsEnd',
      'requestStart', 'responseStart', 'responseEnd',
    ];

    for (const field of timingFields) {
      const beforeVal = before.timing[field];
      const afterVal = after.timing[field];
      if (Math.abs(afterVal - beforeVal) > 1) {
        changes.push({
          field: `timing.${field}`,
          before: beforeVal,
          after: afterVal,
          delta: afterVal - beforeVal,
        });
      }
    }

    if (before.status !== after.status) {
      changes.push({
        field: 'status',
        before: before.status,
        after: after.status,
        delta: after.status - before.status,
      });
    }

    if (before.cacheStatus !== after.cacheStatus) {
      changes.push({
        field: 'cacheStatus',
        before: before.cacheStatus,
        after: after.cacheStatus,
        delta: 0,
      });
    }

    if (before.fromCache !== after.fromCache) {
      changes.push({
        field: 'fromCache',
        before: before.fromCache,
        after: after.fromCache,
        delta: 0,
      });
    }

    return changes;
  }

  getDiffStats(diff: DiffResult): {
    requestDelta: number;
    durationDelta: number;
    transferredDelta: number;
    durationDeltaPercent: number;
    transferredDeltaPercent: number;
  } {
    const { summary } = diff;
    const requestDelta = summary.totalRequestsAfter - summary.totalRequestsBefore;
    const durationDelta = summary.totalDurationAfter - summary.totalDurationBefore;
    const transferredDelta = summary.transferredBytesAfter - summary.transferredBytesBefore;

    return {
      requestDelta,
      durationDelta,
      transferredDelta,
      durationDeltaPercent: summary.totalDurationBefore > 0 
        ? (durationDelta / summary.totalDurationBefore) * 100 
        : 0,
      transferredDeltaPercent: summary.transferredBytesBefore > 0
        ? (transferredDelta / summary.transferredBytesBefore) * 100
        : 0,
    };
  }
}

export const diffEngine = new DiffEngine();
