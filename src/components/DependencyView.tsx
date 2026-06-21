import { useEffect, useRef } from 'react';
import { useTraceStore, useUIStore } from '@/store/traceStore';
import { useDependencyGraph } from '@/hooks/useDependencyGraph';

export function DependencyView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { entries, dag } = useTraceStore();
  const { selectedId, setSelectedId, theme } = useUIStore();

  const {
    svgRef,
    setData,
    setSelectedId: setRendererSelected,
    setTheme,
  } = useDependencyGraph(containerRef, {
    onSelect: (id) => setSelectedId(id),
  });

  useEffect(() => {
    setData(entries, dag);
  }, [entries, dag, setData]);

  useEffect(() => {
    setRendererSelected(selectedId);
  }, [selectedId, setRendererSelected]);

  useEffect(() => {
    setTheme(theme);
  }, [theme, setTheme]);

  if (entries.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-900">
        <div className="text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-slate-800 flex items-center justify-center">
            <svg className="w-10 h-10 text-slate-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-slate-300 mb-2">暂无数据</h3>
          <p className="text-slate-500 text-sm">导入数据后查看请求依赖关系</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex-1 relative bg-slate-900 overflow-auto">
      <svg ref={svgRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
