import { 
  Upload, Search, Moon, Sun, Download, BarChart3, GitBranch, GitCompare,
  AlertTriangle, PanelRight, Filter, ZoomIn, ZoomOut, Play, FileJson, Image,
  Clipboard, Database, Trash2
} from 'lucide-react';
import { useUIStore, useTraceStore } from '@/store/traceStore';
import { reportGenerator } from '@/core/reporter';
import { formatBytes, formatTime } from '@/utils/time';
import { SEVERITY_COLORS } from '@/utils/colors';
import type { EntryType } from '@/types/trace';

const ENTRY_TYPES: { type: EntryType; label: string }[] = [
  { type: 'navigation', label: 'HTML' },
  { type: 'script', label: 'JS' },
  { type: 'stylesheet', label: 'CSS' },
  { type: 'image', label: '图片' },
  { type: 'font', label: '字体' },
  { type: 'xhr', label: 'XHR' },
  { type: 'fetch', label: 'Fetch' },
  { type: 'other', label: '其他' },
];

export function Toolbar() {
  const { 
    theme, toggleTheme, viewMode, setViewMode, searchQuery, setSearchQuery,
    zoom, setZoom, showImportModal, setShowImportModal, showDetailPanel,
    setShowDetailPanel, showDiagnostics, setShowDiagnostics,
    filterTypes, toggleFilterType
  } = useUIStore();
  
  const { entries, loadSample, clearAll, diagnostics, dag } = useTraceStore();

  const handleExportJSON = async () => {
    const { entries, dag, diagnostics, diff } = useTraceStore.getState();
    await reportGenerator.downloadJSON(entries, dag, diagnostics, diff);
  };

  const handleExportPNG = async () => {
    const canvas = document.querySelector('.waterfall-canvas') as HTMLCanvasElement;
    if (!canvas) return;
    await reportGenerator.downloadPNG(canvas, entries);
  };

  const handleLoadClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const data = JSON.parse(text);
      await useTraceStore.getState().loadTrace(data, 'clipboard');
      setShowImportModal(false);
    } catch (e) {
      alert('剪贴板内容无效，请确保是有效的 JSON 数据');
    }
  };

  const handleLoadPerformance = async () => {
    try {
      const entries = performance.getEntriesByType('resource');
      const nav = performance.getEntriesByType('navigation');
      await useTraceStore.getState().loadTrace([...nav, ...entries], 'performance');
      setShowImportModal(false);
    } catch (e) {
      alert('无法获取 Performance 数据');
    }
  };

  const totalDuration = entries.length > 0 
    ? Math.max(...entries.map(e => e.startTime + e.duration)) 
    : 0;
  const totalTransferred = entries.reduce((s, e) => s + e.transferSize, 0);
  const errorCount = diagnostics.filter(d => d.severity === 'error').length;
  const warningCount = diagnostics.filter(d => d.severity === 'warning').length;

  return (
    <div className="border-b border-slate-700 bg-slate-900">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-sky-400" />
            <span className="font-semibold text-slate-100">Fetch Analyzer</span>
          </div>

          <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg">
            <button
              onClick={() => setViewMode('waterfall')}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${
                viewMode === 'waterfall'
                  ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              瀑布图
            </button>
            <button
              onClick={() => setViewMode('dependency')}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${
                viewMode === 'dependency'
                  ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GitBranch className="w-4 h-4" />
              依赖图
            </button>
            <button
              onClick={() => setViewMode('diff')}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${
                viewMode === 'diff'
                  ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GitCompare className="w-4 h-4" />
              对比
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {entries.length > 0 && (
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">请求</span>
                <span className="text-slate-200 font-mono font-semibold">{entries.length}</span>
              </div>
              <div className="w-px h-4 bg-slate-700" />
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">耗时</span>
                <span className="text-slate-200 font-mono font-semibold">{formatTime(totalDuration)}</span>
              </div>
              <div className="w-px h-4 bg-slate-700" />
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">传输</span>
                <span className="text-slate-200 font-mono font-semibold">{formatBytes(totalTransferred)}</span>
              </div>
              <div className="w-px h-4 bg-slate-700" />
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">关键路径</span>
                <span className="text-violet-400 font-mono font-semibold">{formatTime(dag?.totalDuration || 0)}</span>
              </div>
              {(errorCount > 0 || warningCount > 0) && (
                <>
                  <div className="w-px h-4 bg-slate-700" />
                  <div className="flex items-center gap-1">
                    <AlertTriangle className="w-4 h-4" style={{ color: SEVERITY_COLORS.error }} />
                    <span className="text-red-400 font-mono font-semibold">{errorCount}</span>
                    <span className="text-amber-400 font-mono font-semibold ml-1">{warningCount}</span>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => setZoom(Math.max(0.5, zoom - 0.1))}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title="缩小"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs text-slate-400 w-12 text-center font-mono">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom(Math.min(3, zoom + 0.1))}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title="放大"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          <div className="w-px h-6 bg-slate-700" />

          <div className="relative group">
            <button
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title="筛选类型"
            >
              <Filter className="w-4 h-4" />
            </button>
            <div className="absolute right-0 top-full mt-2 bg-slate-800 border border-slate-700 rounded-lg p-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 min-w-[140px] shadow-xl">
              {ENTRY_TYPES.map(({ type, label }) => (
                <button
                  key={type}
                  onClick={() => toggleFilterType(type)}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm transition-colors ${
                    filterTypes.includes(type)
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ 
                    backgroundColor: filterTypes.includes(type) ? '#38bdf8' : '#475569' 
                  }} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => setShowDiagnostics(!showDiagnostics)}
            className={`p-1.5 rounded-lg transition-colors ${
              showDiagnostics ? 'text-amber-400 bg-amber-400/10' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title="诊断面板"
          >
            <AlertTriangle className="w-4 h-4" />
          </button>

          <button
            onClick={() => setShowDetailPanel(!showDetailPanel)}
            className={`p-1.5 rounded-lg transition-colors ${
              showDetailPanel ? 'text-sky-400 bg-sky-400/10' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title="详情面板"
          >
            <PanelRight className="w-4 h-4" />
          </button>

          <div className="w-px h-6 bg-slate-700" />

          <div className="relative group">
            <button
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title="导出"
              disabled={entries.length === 0}
            >
              <Download className="w-4 h-4" />
            </button>
            <div className="absolute right-0 top-full mt-2 bg-slate-800 border border-slate-700 rounded-lg p-1 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 min-w-[140px] shadow-xl">
              <button
                onClick={handleExportJSON}
                className="w-full flex items-center gap-2 px-3 py-2 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <FileJson className="w-4 h-4" />
                导出 JSON
              </button>
              <button
                onClick={handleExportPNG}
                className="w-full flex items-center gap-2 px-3 py-2 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <Image className="w-4 h-4" />
                导出 PNG
              </button>
            </div>
          </div>

          <div className="relative group">
            <button className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-sm font-medium transition-colors flex items-center gap-1.5 shadow-lg shadow-sky-500/20">
              <Upload className="w-4 h-4" />
              导入数据
            </button>
            <div className="absolute right-0 top-full mt-2 bg-slate-800 border border-slate-700 rounded-lg p-1 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 min-w-[180px] shadow-xl">
              <button
                onClick={handleLoadClipboard}
                className="w-full flex items-center gap-2 px-3 py-2 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <Clipboard className="w-4 h-4" />
                从剪贴板粘贴
              </button>
              <button
                onClick={handleLoadPerformance}
                className="w-full flex items-center gap-2 px-3 py-2 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <Database className="w-4 h-4" />
                当前页面 Performance
              </button>
              <label className="w-full flex items-center gap-2 px-3 py-2 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer">
                <FileJson className="w-4 h-4" />
                选择 JSON 文件
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const text = await file.text();
                      const data = JSON.parse(text);
                      await useTraceStore.getState().loadTrace(data, 'file');
                    }
                  }}
                />
              </label>
              <div className="border-t border-slate-700 my-1" />
              <button
                onClick={loadSample}
                className="w-full flex items-center gap-2 px-3 py-2 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <Play className="w-4 h-4" />
                加载示例数据
              </button>
            </div>
          </div>

          {entries.length > 0 && (
            <button
              onClick={clearAll}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-400/10 transition-colors"
              title="清空"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          <div className="w-px h-6 bg-slate-700" />

          <button
            onClick={toggleTheme}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            title="切换主题"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="px-4 py-2 flex items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索 URL 或名称..."
            className="w-full pl-9 pr-4 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500/20 transition-all"
          />
        </div>

        {filterTypes.length > 0 && (
          <div className="flex items-center gap-1">
            <span className="text-xs text-slate-500">已筛选:</span>
            {filterTypes.map(t => (
              <span key={t} className="text-xs px-2 py-0.5 bg-sky-500/20 text-sky-400 rounded font-mono">
                {ENTRY_TYPES.find(e => e.type === t)?.label || t}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
