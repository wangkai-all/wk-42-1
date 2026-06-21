import { useState, useMemo } from 'react';
import { Upload, ArrowRight, Plus, X, Play, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { useTraceStore, useUIStore } from '@/store/traceStore';
import { diffEngine } from '@/core/diff';
import { ENTRY_TYPE_COLORS } from '@/utils/colors';
import { formatTime, formatBytes } from '@/utils/time';
import type { TraceEntry } from '@/types/trace';

export function DiffView() {
  const { entries, secondaryEntries, diff, computeDiff, loadSecondary, clearSecondary, loadSample } = useTraceStore();
  const { setSelectedId } = useUIStore();
  const [loadingSecondary, setLoadingSecondary] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLoadingSecondary(true);
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        await loadSecondary(data);
        computeDiff();
      } finally {
        setLoadingSecondary(false);
      }
    }
  };

  const loadSecondarySample = () => {
    const modified = entries.map((e, i) => ({
      ...e,
      id: `secondary-${e.id}`,
      duration: e.duration * (0.8 + Math.random() * 0.4),
      startTime: e.startTime + (i % 3 === 0 ? 50 : 0),
      transferSize: Math.floor(e.transferSize * (0.9 + Math.random() * 0.2)),
    }));
    
    if (entries.length > 5) {
      modified.splice(3, 2);
    }
    
    useTraceStore.setState({ secondaryEntries: modified });
    computeDiff();
  };

  const stats = useMemo(() => {
    if (!diff) return null;
    return diffEngine.getDiffStats(diff);
  }, [diff]);

  const DiffBadge = ({ value, type }: { value: number; type: 'time' | 'size' | 'count' }) => {
    if (value === 0) {
      return <span className="text-slate-400 text-xs font-mono flex items-center gap-1"><Minus className="w-3 h-3" /> 无变化</span>;
    }
    
    const isPositive = value > 0;
    const isGood = type === 'time' ? !isPositive : (type === 'size' ? !isPositive : !isPositive);
    const Icon = isPositive ? TrendingUp : TrendingDown;
    
    return (
      <span className={`text-xs font-mono flex items-center gap-1 ${isGood ? 'text-green-400' : 'text-red-400'}`}>
        <Icon className="w-3 h-3" />
        {isPositive ? '+' : ''}{type === 'time' ? formatTime(value) : type === 'size' ? formatBytes(value) : value}
      </span>
    );
  };

  const DiffRow = ({ before, after, changes }: { before?: TraceEntry; after?: TraceEntry; changes?: any[] }) => {
    const entry = after || before;
    if (!entry) return null;

    const getStatusClass = () => {
      if (!before) return 'bg-green-500/10 border-green-500/30';
      if (!after) return 'bg-red-500/10 border-red-500/30';
      return 'bg-slate-800/50 border-slate-700';
    };

    const durationBefore = before?.duration || 0;
    const durationAfter = after?.duration || 0;
    const durationDelta = durationAfter - durationBefore;

    return (
      <button
        onClick={() => setSelectedId(after?.id || before?.id || null)}
        className={`w-full p-3 rounded-lg border ${getStatusClass()} hover:border-sky-500/50 transition-colors text-left mb-2`}
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span 
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ backgroundColor: ENTRY_TYPE_COLORS[entry.type] }}
            />
            <span className="text-sm text-slate-200 truncate">{entry.name}</span>
          </div>
          
          <div className="flex items-center gap-4">
            {before && (
              <div className="text-right">
                <div className="text-xs text-slate-500 mb-0.5">之前</div>
                <div className="text-sm text-slate-400 font-mono">{formatTime(before.duration)}</div>
              </div>
            )}
            
            {before && after && (
              <ArrowRight className="w-4 h-4 text-slate-600" />
            )}
            
            {after && (
              <div className="text-right">
                <div className="text-xs text-slate-500 mb-0.5">之后</div>
                <div className="text-sm text-slate-200 font-mono">{formatTime(after.duration)}</div>
              </div>
            )}
            
            <div className="w-20 text-right">
              {!before && <span className="text-xs text-green-400 font-medium">新增</span>}
              {!after && <span className="text-xs text-red-400 font-medium">移除</span>}
              {before && after && (
                <DiffBadge value={durationDelta} type="time" />
              )}
            </div>
          </div>
        </div>
        
        {changes && changes.length > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-700/50">
            <div className="flex flex-wrap gap-2">
              {changes.slice(0, 4).map((change, i) => (
                <span key={i} className="text-xs px-2 py-0.5 rounded bg-slate-700/50 text-slate-400">
                  {change.field}: {typeof change.before === 'number' ? formatTime(change.before) : String(change.before)} → {typeof change.after === 'number' ? formatTime(change.after) : String(change.after)}
                </span>
              ))}
            </div>
          </div>
        )}
      </button>
    );
  };

  if (entries.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-900">
        <div className="text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-slate-800 flex items-center justify-center">
            <ArrowRight className="w-10 h-10 text-slate-600" />
          </div>
          <h3 className="text-lg font-medium text-slate-300 mb-2">请先导入基准数据</h3>
          <p className="text-slate-500 text-sm mb-4">在瀑布图视图中导入或加载示例数据</p>
          <button
            onClick={loadSample}
            className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 mx-auto"
          >
            <Play className="w-4 h-4" />
            加载示例数据
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex bg-slate-900 overflow-hidden">
      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-4xl mx-auto">
          <div className="mb-6">
            <h2 className="text-lg font-medium text-slate-200 mb-4">对比分析</h2>
            
            {secondaryEntries.length === 0 ? (
              <div className="border-2 border-dashed border-slate-700 rounded-xl p-8 text-center hover:border-sky-500/50 transition-colors">
                <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-slate-800 flex items-center justify-center">
                  <Plus className="w-8 h-8 text-slate-600" />
                </div>
                <h3 className="text-base font-medium text-slate-300 mb-2">添加对比数据</h3>
                <p className="text-slate-500 text-sm mb-4">导入第二份 trace 数据进行对比分析</p>
                <div className="flex items-center gap-3 justify-center">
                  <label className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium rounded-lg transition-colors cursor-pointer flex items-center gap-2">
                    <Upload className="w-4 h-4" />
                    选择 JSON 文件
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                  </label>
                  <button
                    onClick={loadSecondarySample}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
                  >
                    <Play className="w-4 h-4" />
                    生成模拟对比
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-4">
                  <div className="bg-slate-800 rounded-lg px-4 py-3 flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-sky-400" />
                    <div>
                      <div className="text-xs text-slate-500">基准数据</div>
                      <div className="text-sm text-slate-200 font-mono">{entries.length} 个请求</div>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-600" />
                  <div className="bg-slate-800 rounded-lg px-4 py-3 flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-violet-400" />
                    <div>
                      <div className="text-xs text-slate-500">对比数据</div>
                      <div className="text-sm text-slate-200 font-mono">{secondaryEntries.length} 个请求</div>
                    </div>
                  </div>
                </div>
                <button
                  onClick={clearSecondary}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {stats && (
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
                <div className="text-xs text-slate-500 mb-1">请求数量变化</div>
                <div className="flex items-end justify-between">
                  <div className="text-2xl font-bold text-slate-200 font-mono">
                    {stats.requestDelta > 0 ? '+' : ''}{stats.requestDelta}
                  </div>
                  <DiffBadge value={stats.requestDelta} type="count" />
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {diff.summary.totalRequestsBefore} → {diff.summary.totalRequestsAfter}
                </div>
              </div>
              
              <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
                <div className="text-xs text-slate-500 mb-1">总耗时变化</div>
                <div className="flex items-end justify-between">
                  <div className="text-2xl font-bold font-mono" style={{
                    color: stats.durationDelta < 0 ? '#34d399' : stats.durationDelta > 0 ? '#f87171' : '#94a3b8'
                  }}>
                    {stats.durationDelta > 0 ? '+' : ''}{formatTime(stats.durationDelta)}
                  </div>
                  <DiffBadge value={stats.durationDelta} type="time" />
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {formatTime(diff.summary.totalDurationBefore)} → {formatTime(diff.summary.totalDurationAfter)}
                </div>
              </div>
              
              <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
                <div className="text-xs text-slate-500 mb-1">传输大小变化</div>
                <div className="flex items-end justify-between">
                  <div className="text-2xl font-bold font-mono" style={{
                    color: stats.transferredDelta < 0 ? '#34d399' : stats.transferredDelta > 0 ? '#f87171' : '#94a3b8'
                  }}>
                    {stats.transferredDelta > 0 ? '+' : ''}{formatBytes(stats.transferredDelta)}
                  </div>
                  <DiffBadge value={stats.transferredDelta} type="size" />
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {formatBytes(diff.summary.transferredBytesBefore)} → {formatBytes(diff.summary.transferredBytesAfter)}
                </div>
              </div>
            </div>
          )}

          {diff && (
            <div className="space-y-6">
              {diff.added.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="w-2 h-2 rounded-full bg-green-400" />
                    <span className="text-sm font-medium text-slate-300">新增请求</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-green-500/20 text-green-400 font-mono">
                      +{diff.added.length}
                    </span>
                  </div>
                  {diff.added.map(entry => (
                    <DiffRow key={entry.id} after={entry} />
                  ))}
                </div>
              )}

              {diff.removed.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="w-2 h-2 rounded-full bg-red-400" />
                    <span className="text-sm font-medium text-slate-300">移除请求</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-red-500/20 text-red-400 font-mono">
                      -{diff.removed.length}
                    </span>
                  </div>
                  {diff.removed.map(entry => (
                    <DiffRow key={entry.id} before={entry} />
                  ))}
                </div>
              )}

              {diff.modified.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span className="text-sm font-medium text-slate-300">有变化的请求</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 font-mono">
                      {diff.modified.length}
                    </span>
                  </div>
                  {diff.modified.map(({ before, after, changes }) => (
                    <DiffRow key={before.id} before={before} after={after} changes={changes} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
