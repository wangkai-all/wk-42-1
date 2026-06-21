import { useEffect, useRef } from 'react';
import { useTraceStore, useUIStore } from '@/store/traceStore';
import { useWaterfall } from '@/hooks/useWaterfall';

export function WaterfallView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { entries, dag, filteredEntries } = useTraceStore();
  const { selectedId, setSelectedId, hoveredId, setHoveredId, theme, zoom, timeRange } = useUIStore();

  const {
    canvasRef,
    setData,
    setZoom,
    setSelectedId: setRendererSelected,
    setTheme,
    setTimeRange,
  } = useWaterfall(containerRef, {
    onHover: (id) => setHoveredId(id),
    onClick: (id) => setSelectedId(id),
  });

  useEffect(() => {
    setData(filteredEntries.length > 0 ? filteredEntries : entries, dag);
  }, [entries, filteredEntries, dag, setData]);

  useEffect(() => {
    setZoom(zoom);
  }, [zoom, setZoom]);

  useEffect(() => {
    setRendererSelected(selectedId);
  }, [selectedId, setRendererSelected]);

  useEffect(() => {
    setTheme(theme);
  }, [theme, setTheme]);

  useEffect(() => {
    setTimeRange(timeRange);
  }, [timeRange, setTimeRange]);

  if (entries.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-900">
        <div className="text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-slate-800 flex items-center justify-center">
            <svg className="w-10 h-10 text-slate-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M3 12h4l3 8 4-16 3 8h4" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-slate-300 mb-2">暂无数据</h3>
          <p className="text-slate-500 text-sm">点击右上角「导入数据」或加载示例数据开始分析</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex-1 relative bg-slate-900 overflow-hidden">
      <canvas
        ref={canvasRef}
        className="waterfall-canvas absolute inset-0"
        style={{ cursor: 'grab' }}
      />
      {hoveredId && (
        <div className="absolute bottom-4 left-4 bg-slate-800/95 backdrop-blur-sm border border-slate-700 rounded-lg px-3 py-2 text-sm shadow-xl pointer-events-none">
          <div className="text-slate-400 text-xs mb-1">悬停请求</div>
          <div className="text-slate-200 font-mono truncate max-w-xs">
            {entries.find(e => e.id === hoveredId)?.name}
          </div>
        </div>
      )}
    </div>
  );
}
