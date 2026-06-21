import { linkHorizontal } from 'd3-shape';
import type { DAG, TraceEntry, DAGNode } from '@/types/trace';
import { ENTRY_TYPE_COLORS, THEME, rgba } from '@/utils/colors';

export interface DependencyRendererOptions {
  nodeWidth?: number;
  nodeHeight?: number;
  levelGap?: number;
  nodeGap?: number;
  theme?: 'dark' | 'light';
}

export class DependencyRenderer {
  private svg: SVGSVGElement;
  private dag: DAG | null = null;
  private entries: TraceEntry[] = [];
  private options: Required<DependencyRendererOptions>;
  private selectedId: string | null = null;
  private highlightedIds: Set<string> = new Set();
  private nodePositions: Map<string, { x: number; y: number }> = new Map();
  private onSelect: ((id: string | null) => void) | null = null;

  constructor(svg: SVGSVGElement, options: DependencyRendererOptions = {}) {
    this.svg = svg;
    this.options = {
      nodeWidth: 200,
      nodeHeight: 40,
      levelGap: 120,
      nodeGap: 12,
      theme: 'dark',
      ...options,
    };
  }

  setData(entries: TraceEntry[], dag: DAG | null): void {
    this.entries = entries;
    this.dag = dag;
    this.calculateLayout();
    this.render();
  }

  setSelectedId(id: string | null): void {
    this.selectedId = id;
    this.updateHighlightedIds();
    this.updateSelectionStyles();
  }

  setTheme(theme: 'dark' | 'light'): void {
    this.options.theme = theme;
    this.render();
  }

  on(event: 'select', handler: (id: string | null) => void): void {
    if (event === 'select') this.onSelect = handler;
  }

  resize(width: number, height: number): void {
    this.svg.setAttribute('width', String(width));
    this.svg.setAttribute('height', String(height));
    this.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    this.calculateLayout();
    this.render();
  }

  private calculateLayout(): void {
    if (!this.dag) return;

    const { nodeWidth, nodeHeight, levelGap, nodeGap } = this.options;
    const nodes = Array.from(this.dag.nodes.values());
    
    const levels = new Map<number, DAGNode[]>();
    for (const node of nodes) {
      if (!levels.has(node.level)) {
        levels.set(node.level, []);
      }
      levels.get(node.level)!.push(node);
    }

    const svgWidth = parseInt(this.svg.getAttribute('width') || '800');
    const svgHeight = parseInt(this.svg.getAttribute('height') || '600');
    
    const maxNodesPerLevel = Math.max(...Array.from(levels.values()).map(l => l.length));
    const totalHeightNeeded = maxNodesPerLevel * (nodeHeight + nodeGap) - nodeGap;
    const totalWidthNeeded = (levels.size - 1) * levelGap + nodeWidth;
    const paddingX = Math.max(40, (svgWidth - totalWidthNeeded) / 2);
    const paddingY = Math.max(40, (svgHeight - totalHeightNeeded) / 2);

    this.nodePositions.clear();

    for (const [level, levelNodes] of levels) {
      const levelHeight = levelNodes.length * (nodeHeight + nodeGap) - nodeGap;
      const startY = paddingY + (totalHeightNeeded - levelHeight) / 2;

      levelNodes.forEach((node, i) => {
        const x = paddingX + level * levelGap;
        const y = startY + i * (nodeHeight + nodeGap);
        this.nodePositions.set(node.id, { x, y });
        
        const dagNode = this.dag!.nodes.get(node.id)!;
        dagNode.x = x;
        dagNode.y = y;
      });
    }
  }

  render(): void {
    const theme = THEME[this.options.theme];
    this.svg.innerHTML = '';
    this.svg.style.background = theme.background;

    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    
    const arrowMarker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    arrowMarker.setAttribute('id', 'arrowhead');
    arrowMarker.setAttribute('viewBox', '-0 -5 10 10');
    arrowMarker.setAttribute('refX', '9');
    arrowMarker.setAttribute('refY', '0');
    arrowMarker.setAttribute('orient', 'auto');
    arrowMarker.setAttribute('markerWidth', '6');
    arrowMarker.setAttribute('markerHeight', '6');
    
    const arrowPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    arrowPath.setAttribute('d', 'M 0,-5 L 10,0 L 0,5');
    arrowPath.setAttribute('fill', theme.textDim);
    arrowMarker.appendChild(arrowPath);
    defs.appendChild(arrowMarker);

    const glowFilter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    glowFilter.setAttribute('id', 'glow');
    const feGaussianBlur = document.createElementNS('http://www.w3.org/2000/svg', 'feGaussianBlur');
    feGaussianBlur.setAttribute('stdDeviation', '3');
    feGaussianBlur.setAttribute('result', 'coloredBlur');
    const feMerge = document.createElementNS('http://www.w3.org/2000/svg', 'feMerge');
    const feMergeNode1 = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode');
    feMergeNode1.setAttribute('in', 'coloredBlur');
    const feMergeNode2 = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode');
    feMergeNode2.setAttribute('in', 'SourceGraphic');
    feMerge.appendChild(feMergeNode1);
    feMerge.appendChild(feMergeNode2);
    glowFilter.appendChild(feGaussianBlur);
    glowFilter.appendChild(feMerge);
    defs.appendChild(glowFilter);

    this.svg.appendChild(defs);

    const linksGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    linksGroup.setAttribute('class', 'links');

    if (this.dag) {
      const linkGenerator = linkHorizontal<any, any>()
        .x(d => d.x)
        .y(d => d.y + this.options.nodeHeight / 2);

      for (const edge of this.dag.edges) {
        const fromPos = this.nodePositions.get(edge.from);
        const toPos = this.nodePositions.get(edge.to);
        if (!fromPos || !toPos) continue;

        const isHighlighted = this.highlightedIds.size === 0 || 
          (this.highlightedIds.has(edge.from) && this.highlightedIds.has(edge.to));
        const isCritical = this.dag.nodes.get(edge.from)?.isCritical && 
                          this.dag.nodes.get(edge.to)?.isCritical;

        const source = { x: fromPos.x + this.options.nodeWidth, y: fromPos.y };
        const target = { x: toPos.x, y: toPos.y };
        const pathData = linkGenerator({ source, target });

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', pathData || '');
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', isCritical ? theme.critical : theme.textDim);
        path.setAttribute('stroke-width', isCritical ? '2' : '1.5');
        path.setAttribute('marker-end', 'url(#arrowhead)');
        path.setAttribute('data-from', edge.from);
        path.setAttribute('data-to', edge.to);
        
        if (!isHighlighted) {
          path.setAttribute('opacity', '0.2');
        }
        if (isCritical) {
          path.setAttribute('filter', 'url(#glow)');
          path.style.animation = 'pulse 2s infinite';
        }

        linksGroup.appendChild(path);
      }
    }

    this.svg.appendChild(linksGroup);

    const nodesGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    nodesGroup.setAttribute('class', 'nodes');

    if (this.dag) {
      for (const [nodeId, pos] of this.nodePositions) {
        const node = this.dag.nodes.get(nodeId);
        if (!node) continue;

        const isHighlighted = this.highlightedIds.size === 0 || this.highlightedIds.has(nodeId);
        const isSelected = this.selectedId === nodeId;

        const nodeGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        nodeGroup.setAttribute('class', 'node');
        nodeGroup.setAttribute('data-id', nodeId);
        nodeGroup.style.cursor = 'pointer';
        nodeGroup.style.opacity = isHighlighted ? '1' : '0.3';

        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('x', String(pos.x));
        rect.setAttribute('y', String(pos.y));
        rect.setAttribute('width', String(this.options.nodeWidth));
        rect.setAttribute('height', String(this.options.nodeHeight));
        rect.setAttribute('rx', '6');
        rect.setAttribute('ry', '6');
        rect.setAttribute('fill', theme.surface);
        rect.setAttribute('stroke', node.isCritical ? theme.critical : (isSelected ? theme.primary : theme.border));
        rect.setAttribute('stroke-width', isSelected || node.isCritical ? '2' : '1');
        
        if (node.isCritical) {
          rect.setAttribute('filter', 'url(#glow)');
        }

        const typeColor = ENTRY_TYPE_COLORS[node.entry.type];
        const typeIndicator = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        typeIndicator.setAttribute('x', String(pos.x));
        typeIndicator.setAttribute('y', String(pos.y));
        typeIndicator.setAttribute('width', '4');
        typeIndicator.setAttribute('height', String(this.options.nodeHeight));
        typeIndicator.setAttribute('rx', '6');
        typeIndicator.setAttribute('fill', typeColor);

        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', String(pos.x + 16));
        text.setAttribute('y', String(pos.y + this.options.nodeHeight / 2 + 4));
        text.setAttribute('fill', theme.text);
        text.setAttribute('font-size', '12');
        text.setAttribute('font-family', 'Inter, system-ui, sans-serif');
        text.textContent = node.entry.name.length > 24 
          ? node.entry.name.slice(0, 24) + '...' 
          : node.entry.name;

        const durationText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        durationText.setAttribute('x', String(pos.x + this.options.nodeWidth - 8));
        durationText.setAttribute('y', String(pos.y + this.options.nodeHeight / 2 + 4));
        durationText.setAttribute('fill', theme.textMuted);
        durationText.setAttribute('font-size', '11');
        durationText.setAttribute('font-family', 'JetBrains Mono, monospace');
        durationText.setAttribute('text-anchor', 'end');
        durationText.textContent = `${node.entry.duration.toFixed(0)}ms`;

        if (node.entry.fromCache) {
          const cacheBadge = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          cacheBadge.setAttribute('cx', String(pos.x + this.options.nodeWidth - 8));
          cacheBadge.setAttribute('cy', String(pos.y + 8));
          cacheBadge.setAttribute('r', '4');
          cacheBadge.setAttribute('fill', '#34d399');
          nodeGroup.appendChild(cacheBadge);
        }

        nodeGroup.appendChild(rect);
        nodeGroup.appendChild(typeIndicator);
        nodeGroup.appendChild(text);
        nodeGroup.appendChild(durationText);

        nodeGroup.addEventListener('click', () => {
          this.setSelectedId(nodeId);
          this.onSelect?.(nodeId);
        });

        nodeGroup.addEventListener('mouseenter', () => {
          rect.setAttribute('stroke', theme.primary);
          rect.setAttribute('stroke-width', '2');
        });

        nodeGroup.addEventListener('mouseleave', () => {
          if (this.selectedId !== nodeId) {
            rect.setAttribute('stroke', node.isCritical ? theme.critical : theme.border);
            rect.setAttribute('stroke-width', node.isCritical ? '2' : '1');
          }
        });

        nodesGroup.appendChild(nodeGroup);
      }
    }

    this.svg.appendChild(nodesGroup);

    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = `
      @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.6; }
      }
    `;
    this.svg.appendChild(style);
  }

  private updateHighlightedIds(): void {
    if (this.selectedId && this.dag) {
      const upstream = new Set<string>();
      const downstream = new Set<string>();
      this.traverseUpstream(this.selectedId, upstream);
      this.traverseDownstream(this.selectedId, downstream);
      this.highlightedIds = new Set([this.selectedId, ...upstream, ...downstream]);
    } else {
      this.highlightedIds = new Set();
    }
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

  private updateSelectionStyles(): void {
    const nodes = this.svg.querySelectorAll('.node');
    const links = this.svg.querySelectorAll('.links path');
    
    nodes.forEach(node => {
      const id = node.getAttribute('data-id');
      const isHighlighted = this.highlightedIds.size === 0 || this.highlightedIds.has(id!);
      (node as SVGGElement).style.opacity = isHighlighted ? '1' : '0.3';
      
      const rect = node.querySelector('rect');
      if (id === this.selectedId && rect) {
        rect.setAttribute('stroke', THEME[this.options.theme].primary);
        rect.setAttribute('stroke-width', '2');
      }
    });

    links.forEach(link => {
      const from = link.getAttribute('data-from');
      const to = link.getAttribute('data-to');
      const isHighlighted = this.highlightedIds.size === 0 || 
        (this.highlightedIds.has(from!) && this.highlightedIds.has(to!));
      (link as SVGPathElement).setAttribute('opacity', isHighlighted ? '1' : '0.2');
    });
  }
}
