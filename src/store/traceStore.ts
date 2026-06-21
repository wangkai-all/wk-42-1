import { create } from 'zustand';
import type { TraceEntry, DAG, DiagnosticAlert, DiffResult, EntryType, ViewState, ImportSource } from '@/types/trace';
import { traceParser } from '@/core/parser';
import { dagBuilder } from '@/core/dag';
import { diagnosticsEngine } from '@/core/diagnostics';
import { diffEngine } from '@/core/diff';
import { sampleTrace } from '@/data/sampleTrace';

interface TraceState {
  entries: TraceEntry[];
  dag: DAG | null;
  diagnostics: DiagnosticAlert[];
  diff: DiffResult | null;
  secondaryEntries: TraceEntry[];
  filteredEntries: TraceEntry[];
  isLoading: boolean;
  error: string | null;
  importSource: ImportSource | null;
  loadTrace: (input: any, source: ImportSource) => Promise<void>;
  loadSample: () => void;
  loadSecondary: (input: any) => Promise<void>;
  clearSecondary: () => void;
  clearAll: () => void;
  computeDiff: () => void;
}

const filterEntries = (
  entries: TraceEntry[],
  searchQuery: string,
  filterTypes: EntryType[],
  timeRange: [number, number] | null
): TraceEntry[] => {
  return entries.filter(entry => {
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      if (!entry.url.toLowerCase().includes(query) && 
          !entry.name.toLowerCase().includes(query)) {
        return false;
      }
    }

    if (filterTypes.length > 0 && !filterTypes.includes(entry.type)) {
      return false;
    }

    if (timeRange) {
      const [start, end] = timeRange;
      if (entry.startTime + entry.duration < start || entry.startTime > end) {
        return false;
      }
    }

    return true;
  });
};

export const useTraceStore = create<TraceState>((set, get) => ({
  entries: [],
  dag: null,
  diagnostics: [],
  diff: null,
  secondaryEntries: [],
  filteredEntries: [],
  isLoading: false,
  error: null,
  importSource: null,

  loadTrace: async (input: any, source: ImportSource) => {
    set({ isLoading: true, error: null });
    try {
      let entries: TraceEntry[];
      if (Array.isArray(input) && input.length > 0 && 'type' in input[0] && 'timing' in input[0]) {
        entries = input as TraceEntry[];
      } else {
        entries = traceParser.parse(input);
      }

      const dag = dagBuilder.build(entries);
      const diagnostics = diagnosticsEngine.run(entries);

      const { searchQuery, filterTypes, timeRange } = useUIStore.getState();
      const filtered = filterEntries(entries, searchQuery, filterTypes, timeRange);

      set({
        entries,
        dag,
        diagnostics,
        filteredEntries: filtered,
        isLoading: false,
        importSource: source,
      });
    } catch (error) {
      set({ 
        error: error instanceof Error ? error.message : '解析失败',
        isLoading: false 
      });
    }
  },

  loadSample: () => {
    const entries = [...sampleTrace];
    const dag = dagBuilder.build(entries);
    const diagnostics = diagnosticsEngine.run(entries);
    
    const { searchQuery, filterTypes, timeRange } = useUIStore.getState();
    const filtered = filterEntries(entries, searchQuery, filterTypes, timeRange);

    set({
      entries,
      dag,
      diagnostics,
      filteredEntries: filtered,
      error: null,
      importSource: 'sample',
    });
  },

  loadSecondary: async (input: any) => {
    set({ isLoading: true, error: null });
    try {
      let entries: TraceEntry[];
      if (Array.isArray(input) && input.length > 0 && 'type' in input[0] && 'timing' in input[0]) {
        entries = input as TraceEntry[];
      } else {
        entries = traceParser.parse(input);
      }
      set({ secondaryEntries: entries, isLoading: false });
    } catch (error) {
      set({ 
        error: error instanceof Error ? error.message : '解析失败',
        isLoading: false 
      });
    }
  },

  clearSecondary: () => {
    set({ secondaryEntries: [], diff: null });
  },

  clearAll: () => {
    set({
      entries: [],
      dag: null,
      diagnostics: [],
      diff: null,
      secondaryEntries: [],
      filteredEntries: [],
      error: null,
      importSource: null,
    });
    useUIStore.getState().resetView();
  },

  computeDiff: () => {
    const { entries, secondaryEntries } = get();
    if (entries.length === 0 || secondaryEntries.length === 0) return;
    
    const diff = diffEngine.compare(entries, secondaryEntries);
    set({ diff });
  },
}));

interface UIStore extends ViewState {
  theme: 'dark' | 'light';
  showImportModal: boolean;
  showDiagnostics: boolean;
  showDetailPanel: boolean;
  setTheme: (theme: 'dark' | 'light') => void;
  toggleTheme: () => void;
  setViewMode: (mode: ViewState['viewMode']) => void;
  setSelectedId: (id: string | null) => void;
  setHoveredId: (id: string | null) => void;
  setSearchQuery: (query: string) => void;
  setFilterTypes: (types: EntryType[]) => void;
  toggleFilterType: (type: EntryType) => void;
  setZoom: (zoom: number) => void;
  setScrollPosition: (top: number, left: number) => void;
  setTimeRange: (range: [number, number] | null) => void;
  setShowImportModal: (show: boolean) => void;
  setShowDiagnostics: (show: boolean) => void;
  setShowDetailPanel: (show: boolean) => void;
  resetView: () => void;
}

export const useUIStore = create<UIStore>((set, get) => ({
  viewMode: 'waterfall',
  selectedId: null,
  hoveredId: null,
  timeRange: null,
  searchQuery: '',
  filterTypes: [],
  zoom: 1,
  scrollTop: 0,
  scrollLeft: 0,
  theme: 'dark',
  showImportModal: false,
  showDiagnostics: true,
  showDetailPanel: true,

  setTheme: (theme) => {
    set({ theme });
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('theme', theme);
  },

  toggleTheme: () => {
    const newTheme = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(newTheme);
  },

  setViewMode: (mode) => set({ viewMode: mode }),

  setSelectedId: (id) => set({ selectedId: id }),

  setHoveredId: (id) => set({ hoveredId: id }),

  setSearchQuery: (query) => {
    set({ searchQuery: query });
    const { entries } = useTraceStore.getState();
    const { filterTypes, timeRange } = get();
    useTraceStore.setState({
      filteredEntries: filterEntries(entries, query, filterTypes, timeRange)
    });
  },

  setFilterTypes: (types) => {
    set({ filterTypes: types });
    const { entries } = useTraceStore.getState();
    const { searchQuery, timeRange } = get();
    useTraceStore.setState({
      filteredEntries: filterEntries(entries, searchQuery, types, timeRange)
    });
  },

  toggleFilterType: (type) => {
    const current = get().filterTypes;
    const next = current.includes(type) 
      ? current.filter(t => t !== type)
      : [...current, type];
    get().setFilterTypes(next);
  },

  setZoom: (zoom) => set({ zoom }),

  setScrollPosition: (top, left) => set({ scrollTop: top, scrollLeft: left }),

  setTimeRange: (range) => {
    set({ timeRange: range });
    const { entries } = useTraceStore.getState();
    const { searchQuery, filterTypes } = get();
    useTraceStore.setState({
      filteredEntries: filterEntries(entries, searchQuery, filterTypes, range)
    });
  },

  setShowImportModal: (show) => set({ showImportModal: show }),

  setShowDiagnostics: (show) => set({ showDiagnostics: show }),

  setShowDetailPanel: (show) => set({ showDetailPanel: show }),

  resetView: () => {
    set({
      selectedId: null,
      hoveredId: null,
      timeRange: null,
      searchQuery: '',
      filterTypes: [],
      zoom: 1,
      scrollTop: 0,
      scrollLeft: 0,
    });
  },
}));
