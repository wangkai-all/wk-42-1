import { useEffect } from 'react';
import { Toolbar } from '@/components/Toolbar';
import { WaterfallView } from '@/components/WaterfallView';
import { DependencyView } from '@/components/DependencyView';
import { DiffView } from '@/components/DiffView';
import { DiagnosticsPanel } from '@/components/DiagnosticsPanel';
import { DetailPanel } from '@/components/DetailPanel';
import { useUIStore, useTraceStore } from '@/store/traceStore';
import { sampleTrace } from '@/data/sampleTrace';
import { dagBuilder } from '@/core/dag';
import { diagnosticsEngine } from '@/core/diagnostics';

export default function Home() {
  const { viewMode, theme } = useUIStore();
  const { loadSample } = useTraceStore();

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as 'dark' | 'light' | null;
    if (savedTheme) {
      useUIStore.getState().setTheme(savedTheme);
    }
    
    document.documentElement.classList.toggle('dark', theme === 'dark');

    const entries = [...sampleTrace];
    const dag = dagBuilder.build(entries);
    const diagnostics = diagnosticsEngine.run(entries);
    
    useTraceStore.setState({
      entries,
      dag,
      diagnostics,
      filteredEntries: entries,
      importSource: 'sample',
    });
  }, []);

  return (
    <div className="h-full flex flex-col bg-slate-900">
      <Toolbar />
      
      <div className="flex-1 flex overflow-hidden">
        <main className="flex-1 flex overflow-hidden">
          {viewMode === 'waterfall' && <WaterfallView />}
          {viewMode === 'dependency' && <DependencyView />}
          {viewMode === 'diff' && <DiffView />}
        </main>
        
        {viewMode !== 'diff' && <DiagnosticsPanel />}
        {viewMode !== 'diff' && <DetailPanel />}
      </div>
    </div>
  );
}
