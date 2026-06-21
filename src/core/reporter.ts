import type { TraceEntry, DAG, DiagnosticAlert, DiffResult } from '@/types/trace';
import { PHASE_COLORS, ENTRY_TYPE_COLORS } from '@/utils/colors';
import { formatTime, formatBytes } from '@/utils/time';

interface ReportOptions {
  title?: string;
  includeRawData?: boolean;
  includeDiagnostics?: boolean;
  includeDAG?: boolean;
}

interface JSONReport {
  metadata: {
    title: string;
    generatedAt: string;
    version: string;
  };
  summary: {
    totalRequests: number;
    totalDuration: number;
    totalTransferred: number;
    cacheHitRate: number;
    criticalPathDuration: number;
  };
  entries?: TraceEntry[];
  dag?: {
    criticalPath: string[];
    totalDuration: number;
    edges: { from: string; to: string; weight: number }[];
  };
  diagnostics?: DiagnosticAlert[];
  diff?: DiffResult;
  legend: {
    phases: Record<string, string>;
    entryTypes: Record<string, string>;
  };
}

export class ReportGenerator {
  async exportJSON(
    entries: TraceEntry[],
    dag: DAG | null,
    diagnostics: DiagnosticAlert[] | null,
    diff: DiffResult | null,
    options: ReportOptions = {}
  ): Promise<Blob> {
    const report = this.buildJSONReport(entries, dag, diagnostics, diff, options);
    const json = JSON.stringify(report, null, 2);
    return new Blob([json], { type: 'application/json' });
  }

  async downloadJSON(
    entries: TraceEntry[],
    dag: DAG | null,
    diagnostics: DiagnosticAlert[] | null,
    diff: DiffResult | null,
    options: ReportOptions = {}
  ): Promise<void> {
    const blob = await this.exportJSON(entries, dag, diagnostics, diff, options);
    this.downloadBlob(blob, `${this.getFileName(options.title)}.json`);
  }

  async exportPNG(
    canvas: HTMLCanvasElement,
    entries: TraceEntry[],
    options: { title?: string; includeStats?: boolean } = {}
  ): Promise<Blob> {
    const padding = { top: 80, right: 40, bottom: 60, left: 40 };
    const statsHeight = options.includeStats ? 100 : 0;
    const width = canvas.width + padding.left + padding.right;
    const height = canvas.height + padding.top + padding.bottom + statsHeight;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = width;
    exportCanvas.height = height;
    const ctx = exportCanvas.getContext('2d')!;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 24px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(options.title || 'Fetch 链路分析报告', padding.left, 45);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px Inter, system-ui, sans-serif';
    ctx.fillText(`生成时间: ${new Date().toLocaleString('zh-CN')}`, padding.left, 70);

    ctx.drawImage(canvas, padding.left, padding.top + statsHeight);

    if (options.includeStats !== false) {
      const stats = this.calcStats(entries);
      const statsY = padding.top + 20;
      const statItems = [
        { label: '请求总数', value: String(stats.totalRequests) },
        { label: '总耗时', value: formatTime(stats.totalDuration) },
        { label: '传输大小', value: formatBytes(stats.totalTransferred) },
        { label: '缓存命中率', value: `${(stats.cacheHitRate * 100).toFixed(1)}%` },
      ];

      const itemWidth = (width - padding.left - padding.right) / statItems.length;
      statItems.forEach((item, i) => {
        const x = padding.left + i * itemWidth;
        ctx.fillStyle = '#64748b';
        ctx.font = '12px Inter, system-ui, sans-serif';
        ctx.fillText(item.label, x, statsY);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 20px Inter, system-ui, sans-serif';
        ctx.fillText(item.value, x, statsY + 30);
      });
    }

    this.drawLegend(ctx, padding.left, height - 40, width - padding.left - padding.right);

    return new Promise((resolve) => {
      exportCanvas.toBlob((blob) => resolve(blob!), 'image/png');
    });
  }

  async downloadPNG(
    canvas: HTMLCanvasElement,
    entries: TraceEntry[],
    options: { title?: string; includeStats?: boolean } = {}
  ): Promise<void> {
    const blob = await this.exportPNG(canvas, entries, options);
    this.downloadBlob(blob, `${this.getFileName(options.title)}.png`);
  }

  private buildJSONReport(
    entries: TraceEntry[],
    dag: DAG | null,
    diagnostics: DiagnosticAlert[] | null,
    diff: DiffResult | null,
    options: ReportOptions
  ): JSONReport {
    const stats = this.calcStats(entries);

    const report: JSONReport = {
      metadata: {
        title: options.title || 'Fetch 链路分析报告',
        generatedAt: new Date().toISOString(),
        version: '1.0.0',
      },
      summary: {
        totalRequests: stats.totalRequests,
        totalDuration: stats.totalDuration,
        totalTransferred: stats.totalTransferred,
        cacheHitRate: stats.cacheHitRate,
        criticalPathDuration: dag?.totalDuration || stats.totalDuration,
      },
      legend: {
        phases: PHASE_COLORS,
        entryTypes: ENTRY_TYPE_COLORS,
      },
    };

    if (options.includeRawData !== false) {
      report.entries = entries;
    }

    if (options.includeDAG !== false && dag) {
      report.dag = {
        criticalPath: dag.criticalPath,
        totalDuration: dag.totalDuration,
        edges: dag.edges,
      };
    }

    if (options.includeDiagnostics !== false && diagnostics) {
      report.diagnostics = diagnostics;
    }

    if (diff) {
      report.diff = diff;
    }

    return report;
  }

  private calcStats(entries: TraceEntry[]): {
    totalRequests: number;
    totalDuration: number;
    totalTransferred: number;
    cacheHitRate: number;
  } {
    const totalRequests = entries.length;
    const totalDuration = entries.length > 0
      ? Math.max(...entries.map(e => e.startTime + e.duration))
      : 0;
    const totalTransferred = entries.reduce((sum, e) => sum + e.transferSize, 0);
    const cacheable = entries.filter(e => ['script', 'stylesheet', 'image', 'font'].includes(e.type));
    const cacheHits = cacheable.filter(e => e.fromCache || e.cacheStatus === 'hit').length;
    const cacheHitRate = cacheable.length > 0 ? cacheHits / cacheable.length : 0;

    return { totalRequests, totalDuration, totalTransferred, cacheHitRate };
  }

  private drawLegend(ctx: CanvasRenderingContext2D, x: number, y: number, width: number): void {
    const phases = [
      { name: '排队', color: PHASE_COLORS.queue },
      { name: 'DNS', color: PHASE_COLORS.dns },
      { name: 'TCP', color: PHASE_COLORS.tcp },
      { name: 'TLS', color: PHASE_COLORS.tls },
      { name: 'TTFB', color: PHASE_COLORS.ttfb },
      { name: '下载', color: PHASE_COLORS.download },
    ];

    const boxSize = 12;
    const gap = 20;
    let currentX = x;

    ctx.font = '12px Inter, system-ui, sans-serif';
    for (const phase of phases) {
      ctx.fillStyle = phase.color;
      ctx.fillRect(currentX, y, boxSize, boxSize);
      
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'left';
      ctx.fillText(phase.name, currentX + boxSize + 5, y + boxSize - 2);
      
      currentX += ctx.measureText(phase.name).width + boxSize + gap + 10;
      
      if (currentX > x + width - 100) break;
    }
  }

  private getFileName(title?: string): string {
    const base = title?.replace(/[^a-z0-9\u4e00-\u9fa5]/gi, '_') || 'fetch_analysis';
    const date = new Date().toISOString().slice(0, 10);
    return `${base}_${date}`;
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

export const reportGenerator = new ReportGenerator();
