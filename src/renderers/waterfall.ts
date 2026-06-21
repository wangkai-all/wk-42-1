import { scaleLinear } from 'd3-scale';
import type { TraceEntry, DAG } from '@/types/trace';
import { PHASE_COLORS, ENTRY_TYPE_COLORS, THEME, rgba } from '@/utils/colors';
import { formatTime } from '@/utils/time';
import { VirtualScrollManager, type VisibleRange } from './virtualScroll';

export interface WaterfallRendererOptions {
  rowHeight?: number;
  nameColumnWidth?: number;
  timeColumnWidth?: number;
  padding?: { top: number; right: number; bottom: number; left: number };
  theme?: 'dark' | 'light';
}

interface RenderState {
  zoom: number;
  timeRange: [number, number] | null;
  selectedId: string | null;
  hoveredId: string | null;
  highlightedIds: Set<string>;
  showCriticalPathOnly: boolean;
}

export class WaterfallRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private entries: TraceEntry[] = [];
  private dag: DAG | null = null;
  private virtualScroll: VirtualScrollManager;
  private options: Required<WaterfallRendererOptions>;
  private state: RenderState;
  private timeScale: any = null;
  private onHover: ((id: string | null) => void) | null = null;
  private onClick: ((id: string | null) => void) | null = null;
  private animationFrame: number | null = null;
  private needsRender: boolean = true;

  constructor(canvas: HTMLCanvasElement, options: WaterfallRendererOptions = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    this.ctx = ctx;

    this.options = {
      rowHeight: 28,
      nameColumnWidth: 280,
      timeColumnWidth: 80,
      padding: { top: 40, right: 20, bottom: 30, left: 0 },
      theme: 'dark',
      ...options,
    };

    this.virtualScroll = new VirtualScrollManager({
      itemHeight: this.options.rowHeight,
    });

    this.state = {
      zoom: 1,
      timeRange: null,
      selectedId: null,
      hoveredId: null,
      highlightedIds: new Set(),
      showCriticalPathOnly: false,
    };

    this.setupEventListeners();
  }

  setData(entries: TraceEntry[], dag: DAG | null = null): void {
    this.entries = entries;
    this.dag = dag;
    this.virtualScroll.setState({ totalItems: entries.length });
    this.updateTimeScale();
    this.scheduleRender();
  }

  setZoom(zoom: number): void {
    this.state.zoom = zoom;
    this.updateTimeScale();
    this.scheduleRender();
  }

  setTimeRange(range: [number, number] | null): void {
    this.state.timeRange = range;
    this.updateTimeScale();
    this.scheduleRender();
  }

  setSelectedId(id: string | null): void {
    this.state.selectedId = id;
    this.updateHighlightedIds();
    this.scheduleRender();
  }

  setHighlightedIds(ids: Set<string>): void {
    this.state.highlightedIds = ids;
    this.scheduleRender();
  }

  setScrollPosition(scrollTop: number, scrollLeft: number): void {
    this.virtualScroll.setState({ scrollTop, scrollLeft });
    this.scheduleRender();
  }

  setTheme(theme: 'dark' | 'light'): void {
    this.options.theme = theme;
    this.scheduleRender();
  }

  setViewport(width: number, height: number): void {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.scale(dpr, dpr);
    this.virtualScroll.setState({ viewportHeight: height, viewportWidth: width });
    this.updateTimeScale();
    this.scheduleRender();
  }

  on(event: 'hover', handler: (id: string | null) => void): void;
  on(event: 'click', handler: (id: string | null) => void): void;
  on(event: string, handler: any): void {
    if (event === 'hover') this.onHover = handler;
    if (event === 'click') this.onClick = handler;
  }

  getVirtualScroll(): VirtualScrollManager {
    return this.virtualScroll;
  }

  resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    this.setViewport(clientWidth, clientHeight);
  }

  render(): void {
    if (!this.needsRender) return;
    this.needsRender = false;

    const theme = THEME[this.options.theme];
    const { padding, rowHeight, nameColumnWidth, timeColumnWidth } = this.options;
    const width = this.canvas.width / (window.devicePixelRatio || 1);
    const height = this.canvas.height / (window.devicePixelRatio || 1);
    const timelineWidth = width - nameColumnWidth - timeColumnWidth - padding.left - padding.right;

    this.ctx.clearRect(0, 0, width, height);

    this.ctx.fillStyle = theme.background;
    this.ctx.fillRect(0, 0, width, height);

    const range = this.virtualScroll.getVisibleRange();
    const timelineStartX = padding.left + nameColumnWidth;

    this.drawGrid(timelineStartX, padding.top, timelineWidth, height - padding.top - padding.bottom, theme);
    this.drawTimeAxis(timelineStartX, padding.top, timelineWidth, theme);
    this.drawNameColumn(padding.left, padding.top, nameColumnWidth, height - padding.top, range, theme);
    this.drawTimeColumn(width - timeColumnWidth - padding.right, padding.top, timeColumnWidth, height - padding.top, range, theme);
    this.drawWaterfallBars(timelineStartX, padding.top, timelineWidth, range, theme);
    this.drawVerticalSeparator(timelineStartX - 1, 0, height, theme);
    this.drawVerticalSeparator(width - timeColumnWidth - padding.right - 1, 0, height, theme);
  }

  private updateTimeScale(): void {
    if (this.entries.length === 0) {
      this.timeScale = null;
      return;
    }

    const { padding, nameColumnWidth, timeColumnWidth } = this.options;
    const width = this.canvas.width / (window.devicePixelRatio || 1);
    const timelineWidth = width - nameColumnWidth - timeColumnWidth - padding.left - padding.right;

    let minTime: number, maxTime: number;
    if (this.state.timeRange) {
      [minTime, maxTime] = this.state.timeRange;
    } else {
      minTime = Math.min(...this.entries.map(e => e.startTime));
      maxTime = Math.max(...this.entries.map(e => e.startTime + e.duration));
    }

    const paddingTime = (maxTime - minTime) * 0.05;
    this.timeScale = scaleLinear()
      .domain([minTime - paddingTime, maxTime + paddingTime])
      .range([0, timelineWidth * this.state.zoom]);

    this.virtualScroll.setState({ totalWidth: timelineWidth * this.state.zoom });
  }

  private drawGrid(x: number, y: number, width: number, height: number, theme: typeof THEME.dark): void {
    const { scrollLeft } = this.virtualScroll.getState();
    
    this.ctx.fillStyle = theme.surface;
    this.ctx.fillRect(x, y, width, height);

    this.ctx.strokeStyle = theme.gridLine;
    this.ctx.lineWidth = 0.5;

    if (this.timeScale) {
      const ticks = this.timeScale.ticks(10);
      for (const tick of ticks) {
        const tx = x + this.timeScale(tick) - scrollLeft;
        if (tx >= x && tx <= x + width) {
          this.ctx.beginPath();
          this.ctx.moveTo(tx, y);
          this.ctx.lineTo(tx, y + height);
          this.ctx.stroke();
        }
      }
    }

    const { rowHeight } = this.options;
    const range = this.virtualScroll.getVisibleRange();
    for (let i = range.startIndex; i < range.endIndex; i++) {
      const ry = y + (i * rowHeight) - range.offsetY;
      if (i % 2 === 0) {
        this.ctx.fillStyle = rgba(theme.text, 0.02);
        this.ctx.fillRect(x, ry, width, rowHeight);
      }
      this.ctx.beginPath();
      this.ctx.moveTo(x, ry + rowHeight);
      this.ctx.lineTo(x + width, ry + rowHeight);
      this.ctx.stroke();
    }
  }

  private drawTimeAxis(x: number, y: number, width: number, theme: typeof THEME.dark): void {
    const { scrollLeft } = this.virtualScroll.getState();
    
    this.ctx.fillStyle = theme.background;
    this.ctx.fillRect(x, 0, width, y);

    this.ctx.strokeStyle = theme.border;
    this.ctx.lineWidth = 1;
    this.ctx.beginPath();
    this.ctx.moveTo(x, y - 1);
    this.ctx.lineTo(x + width, y - 1);
    this.ctx.stroke();

    if (this.timeScale) {
      const ticks = this.timeScale.ticks(10);
      this.ctx.font = '11px JetBrains Mono, monospace';
      this.ctx.fillStyle = theme.textMuted;
      this.ctx.textAlign = 'center';

      for (const tick of ticks) {
        const tx = x + this.timeScale(tick) - scrollLeft;
        if (tx >= x && tx <= x + width) {
          this.ctx.beginPath();
          this.ctx.moveTo(tx, y - 15);
          this.ctx.lineTo(tx, y - 5);
          this.ctx.stroke();
          this.ctx.fillText(formatTime(tick), tx, y - 20);
        }
      }
    }
  }

  private drawNameColumn(x: number, y: number, width: number, height: number, range: VisibleRange, theme: typeof THEME.dark): void {
    this.ctx.fillStyle = theme.surface;
    this.ctx.fillRect(x, y, width, height);

    const { rowHeight } = this.options;
    this.ctx.font = '12px Inter, system-ui, sans-serif';
    this.ctx.textBaseline = 'middle';

    for (let i = range.startIndex; i < range.endIndex; i++) {
      const entry = this.entries[i];
      if (!entry) continue;

      const ry = y + (i * rowHeight) - range.offsetY + rowHeight / 2;
      
      if (entry.id === this.state.selectedId) {
        this.ctx.fillStyle = rgba(theme.primary, 0.2);
        this.ctx.fillRect(x, ry - rowHeight / 2, width, rowHeight);
      } else if (entry.id === this.state.hoveredId) {
        this.ctx.fillStyle = rgba(theme.primary, 0.1);
        this.ctx.fillRect(x, ry - rowHeight / 2, width, rowHeight);
      } else if (this.state.highlightedIds.size > 0 && !this.state.highlightedIds.has(entry.id)) {
        this.ctx.globalAlpha = 0.3;
      }

      const typeColor = ENTRY_TYPE_COLORS[entry.type];
      this.ctx.fillStyle = typeColor;
      this.ctx.fillRect(x + 8, ry - 6, 3, 12);

      const node = this.dag?.nodes.get(entry.id);
      if (node?.isCritical) {
        this.ctx.strokeStyle = THEME[this.options.theme].critical;
        this.ctx.lineWidth = 1.5;
        this.ctx.strokeRect(x + 14, ry - 10, width - 22, rowHeight - 8);
      }

      this.ctx.fillStyle = theme.text;
      this.ctx.textAlign = 'left';
      this.ctx.fillText(entry.name, x + 20, ry);

      if (entry.fromCache) {
        this.ctx.fillStyle = '#34d399';
        this.ctx.font = '10px JetBrains Mono, monospace';
        this.ctx.fillText('CACHE', x + width - 50, ry);
        this.ctx.font = '12px Inter, system-ui, sans-serif';
      }

      this.ctx.globalAlpha = 1;
    }
  }

  private drawTimeColumn(x: number, y: number, width: number, height: number, range: VisibleRange, theme: typeof THEME.dark): void {
    this.ctx.fillStyle = theme.surface;
    this.ctx.fillRect(x, y, width, height);

    const { rowHeight } = this.options;
    this.ctx.font = '11px JetBrains Mono, monospace';
    this.ctx.fillStyle = theme.textMuted;
    this.ctx.textAlign = 'right';
    this.ctx.textBaseline = 'middle';

    for (let i = range.startIndex; i < range.endIndex; i++) {
      const entry = this.entries[i];
      if (!entry) continue;

      const ry = y + (i * rowHeight) - range.offsetY + rowHeight / 2;
      
      if (entry.id === this.state.selectedId) {
        this.ctx.fillStyle = rgba(theme.primary, 0.2);
        this.ctx.fillRect(x, ry - rowHeight / 2, width, rowHeight);
        this.ctx.fillStyle = theme.text;
      } else if (entry.id === this.state.hoveredId) {
        this.ctx.fillStyle = rgba(theme.primary, 0.1);
        this.ctx.fillRect(x, ry - rowHeight / 2, width, rowHeight);
        this.ctx.fillStyle = theme.textMuted;
      } else if (this.state.highlightedIds.size > 0 && !this.state.highlightedIds.has(entry.id)) {
        this.ctx.globalAlpha = 0.3;
        this.ctx.fillStyle = theme.textMuted;
      } else {
        this.ctx.fillStyle = theme.textMuted;
      }

      this.ctx.fillText(formatTime(entry.duration), x + width - 12, ry);
      this.ctx.globalAlpha = 1;
    }
  }

  private drawWaterfallBars(x: number, y: number, width: number, range: VisibleRange, theme: typeof THEME.dark): void {
    if (!this.timeScale) return;

    const { rowHeight } = this.options;
    const { scrollLeft } = this.virtualScroll.getState();

    for (let i = range.startIndex; i < range.endIndex; i++) {
      const entry = this.entries[i];
      if (!entry) continue;

      const ry = y + (i * rowHeight) - range.offsetY;
      const barY = ry + 4;
      const barHeight = rowHeight - 8;

      const fade = this.state.highlightedIds.size > 0 && !this.state.highlightedIds.has(entry.id);
      if (fade) this.ctx.globalAlpha = 0.2;

      const phases = this.getPhases(entry);
      for (const phase of phases) {
        const px = x + this.timeScale(phase.start) - scrollLeft;
        const pWidth = Math.max(1, this.timeScale(phase.end) - this.timeScale(phase.start));
        
        if (px + pWidth < x || px > x + width) continue;

        this.ctx.fillStyle = phase.color;
        this.ctx.fillRect(px, barY, pWidth, barHeight);
      }

      const node = this.dag?.nodes.get(entry.id);
      if (node?.isCritical) {
        const barStart = x + this.timeScale(entry.startTime) - scrollLeft;
        const barWidth = Math.max(2, this.timeScale(entry.startTime + entry.duration) - this.timeScale(entry.startTime));
        this.ctx.strokeStyle = THEME[this.options.theme].critical;
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(barStart - 1, barY - 1, barWidth + 2, barHeight + 2);
      }

      if (entry.id === this.state.selectedId) {
        const barStart = x + this.timeScale(entry.startTime) - scrollLeft;
        const barWidth = Math.max(2, this.timeScale(entry.startTime + entry.duration) - this.timeScale(entry.startTime));
        this.ctx.strokeStyle = theme.primary;
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(barStart - 1, barY - 1, barWidth + 2, barHeight + 2);
      }

      this.ctx.globalAlpha = 1;
    }
  }

  private getPhases(entry: TraceEntry): { start: number; end: number; color: string }[] {
    const { timing } = entry;
    const phases: { start: number; end: number; color: string }[] = [];

    if (timing.queueEnd > timing.queueStart) {
      phases.push({ start: timing.queueStart, end: timing.queueEnd, color: PHASE_COLORS.queue });
    }
    if (timing.dnsEnd > timing.dnsStart) {
      phases.push({ start: timing.dnsStart, end: timing.dnsEnd, color: PHASE_COLORS.dns });
    }
    if (timing.tcpEnd > timing.tcpStart) {
      phases.push({ start: timing.tcpStart, end: timing.tcpEnd, color: PHASE_COLORS.tcp });
    }
    if (timing.tlsEnd > timing.tlsStart) {
      phases.push({ start: timing.tlsStart, end: timing.tlsEnd, color: PHASE_COLORS.tls });
    }
    if (timing.responseStart > timing.requestStart) {
      phases.push({ start: timing.requestStart, end: timing.responseStart, color: PHASE_COLORS.ttfb });
    }
    if (timing.responseEnd > timing.responseStart) {
      phases.push({ start: timing.responseStart, end: timing.responseEnd, color: PHASE_COLORS.download });
    }

    return phases;
  }

  private drawVerticalSeparator(x: number, y: number, height: number, theme: typeof THEME.dark): void {
    this.ctx.fillStyle = theme.border;
    this.ctx.fillRect(x, y, 1, height);
  }

  private updateHighlightedIds(): void {
    if (this.state.selectedId && this.dag) {
      const selectedEntry = this.entries.find(e => e.id === this.state.selectedId);
      if (selectedEntry) {
        const upstream = new Set<string>();
        const downstream = new Set<string>();
        this.traverseUpstream(this.state.selectedId, upstream);
        this.traverseDownstream(this.state.selectedId, downstream);
        this.state.highlightedIds = new Set([this.state.selectedId, ...upstream, ...downstream]);
        return;
      }
    }
    this.state.highlightedIds = new Set();
  }

  private traverseUpstream(id: string, visited: Set<string>): void {
    if (!this.dag) return;
    const incoming = this.dag.edges.filter(e => e.to === id);
    for (const edge of incoming) {
      if (!visited.has(edge.from)) {
        visited.add(edge.from);
        this.traverseUpstream(edge.from, visited);
      }
    }
  }

  private traverseDownstream(id: string, visited: Set<string>): void {
    if (!this.dag) return;
    const outgoing = this.dag.edges.filter(e => e.from === id);
    for (const edge of outgoing) {
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        this.traverseDownstream(edge.to, visited);
      }
    }
  }

  private setupEventListeners(): void {
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;
    let startScrollTop = 0;

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (isDragging) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        const { scrollLeft, scrollTop } = this.virtualScroll.getState();
        this.virtualScroll.setState({
          scrollLeft: Math.max(0, startScrollLeft - dx),
          scrollTop: Math.max(0, startScrollTop - dy),
        });
        this.scheduleRender();
        return;
      }

      const { nameColumnWidth, padding } = this.options;
      if (x > padding.left && x < padding.left + nameColumnWidth) {
        const index = this.virtualScroll.getIndexAtPosition(y - padding.top);
        const entry = this.entries[index];
        if (entry?.id !== this.state.hoveredId) {
          this.state.hoveredId = entry?.id || null;
          this.onHover?.(this.state.hoveredId);
          this.scheduleRender();
        }
      } else if (this.state.hoveredId) {
        this.state.hoveredId = null;
        this.onHover?.(null);
        this.scheduleRender();
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        const { scrollLeft, scrollTop } = this.virtualScroll.getState();
        startScrollLeft = scrollLeft;
        startScrollTop = scrollTop;
        this.canvas.style.cursor = 'grabbing';
      }
    });

    this.canvas.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        this.canvas.style.cursor = '';
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      isDragging = false;
      this.canvas.style.cursor = '';
      if (this.state.hoveredId) {
        this.state.hoveredId = null;
        this.onHover?.(null);
        this.scheduleRender();
      }
    });

    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const { nameColumnWidth, timeColumnWidth, padding } = this.options;
      const width = this.canvas.width / (window.devicePixelRatio || 1);

      if (x > padding.left && x < width - timeColumnWidth - padding.right) {
        const index = this.virtualScroll.getIndexAtPosition(y - padding.top);
        const entry = this.entries[index];
        this.setSelectedId(entry?.id || null);
        this.onClick?.(entry?.id || null);
      }
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const { scrollTop, scrollLeft } = this.virtualScroll.getState();
      
      if (e.ctrlKey || e.metaKey) {
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        this.setZoom(Math.max(0.5, Math.min(5, this.state.zoom * delta)));
      } else {
        this.virtualScroll.setState({
          scrollTop: Math.max(0, scrollTop + e.deltaY),
          scrollLeft: Math.max(0, scrollLeft + e.deltaX),
        });
        this.scheduleRender();
      }
    }, { passive: false });
  }

  private scheduleRender(): void {
    this.needsRender = true;
    if (this.animationFrame === null) {
      this.animationFrame = requestAnimationFrame(() => {
        this.animationFrame = null;
        this.render();
      });
    }
  }

  destroy(): void {
    if (this.animationFrame !== null) {
      cancelAnimationFrame(this.animationFrame);
    }
  }
}
