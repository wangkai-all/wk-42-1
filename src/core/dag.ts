import type { TraceEntry, DAG, DAGNode, DAGEdge } from '@/types/trace';
import { sortEntriesByTime } from '@/utils/normalize';
import { generateId } from '@/utils/time';

export class DAGBuilder {
  private entries: TraceEntry[] = [];
  private nodes: Map<string, DAGNode> = new Map();
  private edges: DAGEdge[] = [];

  build(entries: TraceEntry[]): DAG {
    this.entries = sortEntriesByTime(entries);
    this.nodes.clear();
    this.edges = [];

    this.createNodes();
    this.inferDependencies();
    this.calculateLevels();
    const { criticalPath, totalDuration } = this.calculateCriticalPath();
    this.markCriticalPath(criticalPath);

    return {
      nodes: new Map(this.nodes),
      edges: [...this.edges],
      criticalPath,
      totalDuration,
    };
  }

  private createNodes(): void {
    for (const entry of this.entries) {
      this.nodes.set(entry.id, {
        id: entry.id,
        entry,
        level: 0,
        isCritical: false,
        criticalPathDuration: entry.duration,
      });
    }
  }

  private inferDependencies(): void {
    const navigationEntries = this.entries.filter(e => e.type === 'navigation');
    const scriptEntries = this.entries.filter(e => e.type === 'script');
    const otherEntries = this.entries.filter(e => e.type !== 'navigation' && e.type !== 'script');

    const entryMap = new Map(this.entries.map(e => [e.id, e]));

    for (const entry of this.entries) {
      let initiatorId = entry.initiator;

      if (!initiatorId) {
        if (entry.type === 'navigation') {
          initiatorId = null;
        } else if (entry.type === 'script') {
          const precedingNav = navigationEntries
            .filter(n => n.startTime + n.duration <= entry.startTime + 10)
            .sort((a, b) => b.startTime - a.startTime)[0];
          initiatorId = precedingNav?.id || null;
        } else if (entry.type === 'xhr' || entry.type === 'fetch') {
          const precedingScript = scriptEntries
            .filter(s => s.startTime + s.duration <= entry.startTime + 50)
            .sort((a, b) => b.startTime - a.startTime)[0];
          initiatorId = precedingScript?.id || navigationEntries[0]?.id || null;
        } else {
          const precedingScripts = scriptEntries
            .filter(s => s.startTime + s.duration <= entry.startTime + 100)
            .sort((a, b) => b.startTime - a.startTime);
          
          const precedingNavs = navigationEntries
            .filter(n => n.startTime + n.duration <= entry.startTime + 100)
            .sort((a, b) => b.startTime - a.startTime);

          initiatorId = precedingScripts[0]?.id || precedingNavs[0]?.id || null;
        }
      }

      if (initiatorId && this.nodes.has(initiatorId) && initiatorId !== entry.id) {
        const initiator = entryMap.get(initiatorId);
        if (initiator && initiator.startTime <= entry.startTime) {
          this.edges.push({
            from: initiatorId,
            to: entry.id,
            weight: entry.duration,
          });

          const initiatorNode = this.nodes.get(initiatorId)!;
          if (!initiatorNode.entry.dependencies.includes(entry.id)) {
            initiatorNode.entry.dependencies.push(entry.id);
          }

          const targetNode = this.nodes.get(entry.id)!;
          targetNode.entry.initiator = initiatorId;
        }
      }
    }

    const orphans = this.entries.filter(e => 
      e.id !== e.initiator && 
      !this.edges.some(edge => edge.to === e.id) &&
      e.type !== 'navigation'
    );

    for (const orphan of orphans) {
      const navEntry = navigationEntries[0];
      if (navEntry && navEntry.id !== orphan.id) {
        this.edges.push({
          from: navEntry.id,
          to: orphan.id,
          weight: orphan.duration,
        });
        orphan.initiator = navEntry.id;
      }
    }
  }

  private calculateLevels(): void {
    const inDegree = new Map<string, number>();
    for (const node of this.nodes.values()) {
      inDegree.set(node.id, 0);
    }
    for (const edge of this.edges) {
      inDegree.set(edge.to, (inDegree.get(edge.to) || 0) + 1);
    }

    const queue: string[] = [];
    for (const [id, degree] of inDegree) {
      if (degree === 0) {
        queue.push(id);
        const node = this.nodes.get(id)!;
        node.level = 0;
      }
    }

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const currentNode = this.nodes.get(currentId)!;
      const outgoingEdges = this.edges.filter(e => e.from === currentId);

      for (const edge of outgoingEdges) {
        const targetNode = this.nodes.get(edge.to)!;
        targetNode.level = Math.max(targetNode.level, currentNode.level + 1);
        
        const newDegree = (inDegree.get(edge.to) || 1) - 1;
        inDegree.set(edge.to, newDegree);
        if (newDegree === 0) {
          queue.push(edge.to);
        }
      }
    }
  }

  private calculateCriticalPath(): { criticalPath: string[]; totalDuration: number } {
    const topoSorted = this.topoSort();
    const durations = new Map<string, number>();
    const predecessors = new Map<string, string | null>();

    for (const node of this.nodes.values()) {
      durations.set(node.id, node.entry.duration);
      predecessors.set(node.id, null);
    }

    for (const nodeId of topoSorted) {
      const outgoingEdges = this.edges.filter(e => e.from === nodeId);
      const currentDuration = durations.get(nodeId)!;

      for (const edge of outgoingEdges) {
        const targetNode = this.nodes.get(edge.to)!;
        const newDuration = currentDuration + targetNode.entry.duration;
        const existingDuration = durations.get(edge.to)!;

        if (newDuration > existingDuration) {
          durations.set(edge.to, newDuration);
          predecessors.set(edge.to, nodeId);
          targetNode.criticalPathDuration = newDuration;
        }
      }
    }

    let maxDuration = 0;
    let endNodeId: string | null = null;
    for (const [id, duration] of durations) {
      if (duration > maxDuration) {
        maxDuration = duration;
        endNodeId = id;
      }
    }

    const criticalPath: string[] = [];
    let currentId = endNodeId;
    while (currentId !== null) {
      criticalPath.unshift(currentId);
      currentId = predecessors.get(currentId) || null;
    }

    return {
      criticalPath,
      totalDuration: maxDuration,
    };
  }

  private topoSort(): string[] {
    const inDegree = new Map<string, number>();
    for (const node of this.nodes.values()) {
      inDegree.set(node.id, 0);
    }
    for (const edge of this.edges) {
      inDegree.set(edge.to, (inDegree.get(edge.to) || 0) + 1);
    }

    const result: string[] = [];
    const queue: string[] = [];
    
    for (const [id, degree] of inDegree) {
      if (degree === 0) {
        queue.push(id);
      }
    }

    while (queue.length > 0) {
      const current = queue.shift()!;
      result.push(current);

      const outgoingEdges = this.edges.filter(e => e.from === current);
      for (const edge of outgoingEdges) {
        const newDegree = (inDegree.get(edge.to) || 1) - 1;
        inDegree.set(edge.to, newDegree);
        if (newDegree === 0) {
          queue.push(edge.to);
        }
      }
    }

    return result;
  }

  private markCriticalPath(criticalPath: string[]): void {
    for (const nodeId of criticalPath) {
      const node = this.nodes.get(nodeId);
      if (node) {
        node.isCritical = true;
      }
    }
  }

  getSubgraph(nodeId: string, direction: 'up' | 'down' | 'both'): Set<string> {
    const result = new Set<string>([nodeId]);
    
    if (direction === 'up' || direction === 'both') {
      this.traverseEdges(nodeId, result, true);
    }
    if (direction === 'down' || direction === 'both') {
      this.traverseEdges(nodeId, result, false);
    }
    
    return result;
  }

  private traverseEdges(nodeId: string, visited: Set<string>, reverse: boolean): void {
    const edges = reverse
      ? this.edges.filter(e => e.to === nodeId)
      : this.edges.filter(e => e.from === nodeId);

    for (const edge of edges) {
      const nextId = reverse ? edge.from : edge.to;
      if (!visited.has(nextId)) {
        visited.add(nextId);
        this.traverseEdges(nextId, visited, reverse);
      }
    }
  }
}

export const dagBuilder = new DAGBuilder();
