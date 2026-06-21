export interface VirtualScrollState {
  scrollTop: number;
  scrollLeft: number;
  viewportHeight: number;
  viewportWidth: number;
  totalItems: number;
  itemHeight: number;
  totalWidth: number;
  overscan: number;
}

export interface VisibleRange {
  startIndex: number;
  endIndex: number;
  visibleCount: number;
  offsetY: number;
  offsetX: number;
}

export class VirtualScrollManager {
  private state: VirtualScrollState;
  private listeners: Set<(range: VisibleRange) => void> = new Set();

  constructor(initial: Partial<VirtualScrollState> = {}) {
    this.state = {
      scrollTop: 0,
      scrollLeft: 0,
      viewportHeight: 600,
      viewportWidth: 800,
      totalItems: 0,
      itemHeight: 28,
      totalWidth: 2000,
      overscan: 20,
      ...initial,
    };
  }

  setState(updates: Partial<VirtualScrollState>): void {
    this.state = { ...this.state, ...updates };
    this.notifyListeners();
  }

  getState(): VirtualScrollState {
    return { ...this.state };
  }

  getVisibleRange(): VisibleRange {
    const { scrollTop, scrollLeft, viewportHeight, itemHeight, totalItems, overscan } = this.state;
    
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const endIndex = Math.min(
      totalItems,
      Math.ceil((scrollTop + viewportHeight) / itemHeight) + overscan
    );

    return {
      startIndex,
      endIndex,
      visibleCount: endIndex - startIndex,
      offsetY: startIndex * itemHeight,
      offsetX: scrollLeft,
    };
  }

  getTotalHeight(): number {
    return this.state.totalItems * this.state.itemHeight;
  }

  scrollToIndex(index: number): void {
    const { itemHeight, viewportHeight } = this.state;
    const targetTop = index * itemHeight - viewportHeight / 2;
    this.setState({ scrollTop: Math.max(0, targetTop) });
  }

  getIndexAtPosition(y: number): number {
    const { scrollTop, itemHeight } = this.state;
    return Math.floor((y + scrollTop) / itemHeight);
  }

  subscribe(listener: (range: VisibleRange) => void): () => void {
    this.listeners.add(listener);
    listener(this.getVisibleRange());
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    const range = this.getVisibleRange();
    for (const listener of this.listeners) {
      listener(range);
    }
  }
}
