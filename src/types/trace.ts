export type EntryType = 'navigation' | 'script' | 'stylesheet' | 'image' | 'font' | 'xhr' | 'fetch' | 'other';

export type CacheStatus = 'hit' | 'miss' | 'revalidate' | 'none';

export type AlertType = 'duplicate' | 'cache' | 'cors' | 'mixed-content' | 'slow-ttfb' | 'large-payload';

export type AlertSeverity = 'info' | 'warning' | 'error';

export interface Timing {
  queueStart: number;
  queueEnd: number;
  dnsStart: number;
  dnsEnd: number;
  tcpStart: number;
  tcpEnd: number;
  tlsStart: number;
  tlsEnd: number;
  requestStart: number;
  responseStart: number;
  responseEnd: number;
}

export interface TraceEntry {
  id: string;
  name: string;
  url: string;
  type: EntryType;
  method: string;
  status: number;
  startTime: number;
  duration: number;
  timing: Timing;
  transferSize: number;
  encodedBodySize: number;
  decodedBodySize: number;
  fromCache: boolean;
  cacheStatus: CacheStatus;
  protocol: string;
  isCors: boolean;
  isMixedContent: boolean;
  initiator: string | null;
  dependencies: string[];
}

export interface DAGNode {
  id: string;
  entry: TraceEntry;
  level: number;
  isCritical: boolean;
  criticalPathDuration: number;
  x?: number;
  y?: number;
}

export interface DAGEdge {
  from: string;
  to: string;
  weight: number;
}

export interface DAG {
  nodes: Map<string, DAGNode>;
  edges: DAGEdge[];
  criticalPath: string[];
  totalDuration: number;
}

export interface DiagnosticAlert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  message: string;
  requestIds: string[];
  details: Record<string, any>;
}

export interface DiffChange {
  field: string;
  before: any;
  after: any;
  delta: number;
}

export interface DiffModified {
  before: TraceEntry;
  after: TraceEntry;
  changes: DiffChange[];
}

export interface DiffSummary {
  totalRequestsBefore: number;
  totalRequestsAfter: number;
  totalDurationBefore: number;
  totalDurationAfter: number;
  transferredBytesBefore: number;
  transferredBytesAfter: number;
}

export interface DiffResult {
  added: TraceEntry[];
  removed: TraceEntry[];
  modified: DiffModified[];
  summary: DiffSummary;
}

export interface TimelinePhase {
  name: string;
  start: number;
  end: number;
  color: string;
}

export interface ViewState {
  viewMode: 'waterfall' | 'dependency' | 'diff';
  selectedId: string | null;
  hoveredId: string | null;
  timeRange: [number, number] | null;
  searchQuery: string;
  filterTypes: EntryType[];
  zoom: number;
  scrollTop: number;
  scrollLeft: number;
}

export type ImportSource = 'clipboard' | 'file' | 'performance' | 'sample';
