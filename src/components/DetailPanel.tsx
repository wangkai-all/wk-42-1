import { X, Clock, Database, Globe, Shield, FileCode, TrendingUp, Layers } from 'lucide-react';
import { useTraceStore, useUIStore } from '@/store/traceStore';
import { PHASE_COLORS, ENTRY_TYPE_COLORS } from '@/utils/colors';
import { formatTime, formatBytes } from '@/utils/time';

export function DetailPanel() {
  const { entries, dag } = useTraceStore();
  const { selectedId, showDetailPanel, setShowDetailPanel } = useUIStore();

  if (!showDetailPanel) return null;

  const selectedEntry = entries.find(e => e.id === selectedId);
  const dagNode = dag?.nodes.get(selectedId || '');

  if (!selectedEntry) {
    return (
      <div className="w-80 border-l border-slate-700 bg-slate-900 flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <span className="font-medium text-slate-200 text-sm">请求详情</span>
          <button
            onClick={() => setShowDetailPanel(false)}
            className="p-1 rounded text-slate-500 hover:text-slate-300 hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center p-6">
            <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-slate-800 flex items-center justify-center">
              <FileCode className="w-6 h-6 text-slate-600" />
            </div>
            <p className="text-sm text-slate-500">选择一个请求查看详情</p>
          </div>
        </div>
      </div>
    );
  }

  const { timing } = selectedEntry;
  const phases = [
    { name: '排队', start: timing.queueStart, end: timing.queueEnd, color: PHASE_COLORS.queue },
    { name: 'DNS', start: timing.dnsStart, end: timing.dnsEnd, color: PHASE_COLORS.dns },
    { name: 'TCP', start: timing.tcpStart, end: timing.tcpEnd, color: PHASE_COLORS.tcp },
    { name: 'TLS', start: timing.tlsStart, end: timing.tlsEnd, color: PHASE_COLORS.tls },
    { name: 'TTFB', start: timing.requestStart, end: timing.responseStart, color: PHASE_COLORS.ttfb },
    { name: '下载', start: timing.responseStart, end: timing.responseEnd, color: PHASE_COLORS.download },
  ].filter(p => p.end > p.start);

  const maxPhaseTime = Math.max(...phases.map(p => p.end - p.start), 1);

  const getRelatedEntries = () => {
    if (!dag) return { upstream: [], downstream: [] };
    const upstream = dag.edges.filter(e => e.to === selectedId).map(e => entries.find(en => en.id === e.from)).filter(Boolean);
    const downstream = dag.edges.filter(e => e.from === selectedId).map(e => entries.find(en => en.id === e.to)).filter(Boolean);
    return { upstream, downstream };
  };

  const { upstream, downstream } = getRelatedEntries();

  return (
    <div className="w-80 border-l border-slate-700 bg-slate-900 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
        <span className="font-medium text-slate-200 text-sm">请求详情</span>
        <button
          onClick={() => setShowDetailPanel(false)}
          className="p-1 rounded text-slate-500 hover:text-slate-300 hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="p-4 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-2">
            <span 
              className="w-3 h-3 rounded-full flex-shrink-0"
              style={{ backgroundColor: ENTRY_TYPE_COLORS[selectedEntry.type] }}
            />
            <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-800 text-slate-400 uppercase">
              {selectedEntry.method}
            </span>
            <span className={`text-xs font-medium px-2 py-0.5 rounded ${
              selectedEntry.status >= 400 ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'
            }`}>
              {selectedEntry.status}
            </span>
            {dagNode?.isCritical && (
              <span className="text-xs font-medium px-2 py-0.5 rounded bg-violet-500/20 text-violet-400">
                关键路径
              </span>
            )}
          </div>
          <h3 className="text-sm font-medium text-slate-200 mb-1 truncate" title={selectedEntry.name}>
            {selectedEntry.name}
          </h3>
          <p className="text-xs text-slate-500 font-mono truncate" title={selectedEntry.url}>
            {selectedEntry.url}
          </p>
        </div>

        <div className="p-4 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-medium text-slate-400">时间分布</span>
          </div>
          <div className="flex gap-1 h-6 rounded-md overflow-hidden mb-3 bg-slate-800">
            {phases.map((phase, i) => (
              <div
                key={i}
                className="h-full"
                style={{
                  width: `${((phase.end - phase.start) / selectedEntry.duration) * 100}%`,
                  backgroundColor: phase.color,
                  minWidth: '2px',
                }}
                title={`${phase.name}: ${formatTime(phase.end - phase.start)}`}
              />
            ))}
          </div>
          <div className="space-y-2">
            {phases.map((phase, i) => (
              <div key={i} className="flex items-center gap-2">
                <div 
                  className="w-3 h-3 rounded-sm flex-shrink-0"
                  style={{ backgroundColor: phase.color }}
                />
                <span className="text-xs text-slate-400 w-12">{phase.name}</span>
                <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div 
                    className="h-full rounded-full"
                    style={{ 
                      width: `${((phase.end - phase.start) / maxPhaseTime) * 100}%`,
                      backgroundColor: phase.color,
                    }}
                  />
                </div>
                <span className="text-xs text-slate-300 font-mono w-16 text-right">
                  {formatTime(phase.end - phase.start)}
                </span>
              </div>
            ))}
            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <TrendingUp className="w-3 h-3 text-sky-400" />
              <span className="text-xs text-slate-400 w-12">总计</span>
              <span className="flex-1" />
              <span className="text-sm text-sky-400 font-mono font-semibold">
                {formatTime(selectedEntry.duration)}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-3">
            <Database className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-medium text-slate-400">传输信息</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-800/50 rounded-lg p-3">
              <div className="text-xs text-slate-500 mb-1">传输大小</div>
              <div className="text-sm text-slate-200 font-mono">
                {formatBytes(selectedEntry.transferSize)}
              </div>
            </div>
            <div className="bg-slate-800/50 rounded-lg p-3">
              <div className="text-xs text-slate-500 mb-1">压缩后</div>
              <div className="text-sm text-slate-200 font-mono">
                {formatBytes(selectedEntry.encodedBodySize)}
              </div>
            </div>
            <div className="bg-slate-800/50 rounded-lg p-3">
              <div className="text-xs text-slate-500 mb-1">解压后</div>
              <div className="text-sm text-slate-200 font-mono">
                {formatBytes(selectedEntry.decodedBodySize)}
              </div>
            </div>
            <div className="bg-slate-800/50 rounded-lg p-3">
              <div className="text-xs text-slate-500 mb-1">缓存</div>
              <div className={`text-sm font-mono ${selectedEntry.fromCache ? 'text-green-400' : 'text-slate-400'}`}>
                {selectedEntry.fromCache ? '命中' : '未命中'}
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-3">
            <Globe className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-medium text-slate-400">协议信息</span>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">协议</span>
              <span className="text-slate-300 font-mono">{selectedEntry.protocol.toUpperCase()}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">跨域</span>
              <span className={selectedEntry.isCors ? 'text-amber-400' : 'text-slate-400'}>
                {selectedEntry.isCors ? '是' : '否'}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">混合内容</span>
              <span className={selectedEntry.isMixedContent ? 'text-red-400' : 'text-slate-400'}>
                {selectedEntry.isMixedContent ? '是' : '否'}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-3">
            <Layers className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-medium text-slate-400">依赖关系</span>
          </div>
          
          {upstream.length > 0 && (
            <div className="mb-3">
              <div className="text-xs text-slate-500 mb-2">上游依赖 ({upstream.length})</div>
              <div className="space-y-1">
                {upstream.slice(0, 3).map(entry => entry && (
                  <div key={entry.id} className="flex items-center gap-2 px-2 py-1.5 rounded bg-slate-800/30">
                    <span 
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: ENTRY_TYPE_COLORS[entry.type] }}
                    />
                    <span className="text-xs text-slate-400 truncate flex-1">{entry.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {downstream.length > 0 && (
            <div>
              <div className="text-xs text-slate-500 mb-2">下游依赖 ({downstream.length})</div>
              <div className="space-y-1">
                {downstream.slice(0, 3).map(entry => entry && (
                  <div key={entry.id} className="flex items-center gap-2 px-2 py-1.5 rounded bg-slate-800/30">
                    <span 
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: ENTRY_TYPE_COLORS[entry.type] }}
                    />
                    <span className="text-xs text-slate-400 truncate flex-1">{entry.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {upstream.length === 0 && downstream.length === 0 && (
            <p className="text-xs text-slate-500">无依赖关系</p>
          )}
        </div>

        <div className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Shield className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-medium text-slate-400">时间戳</span>
          </div>
          <div className="space-y-1 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-slate-500">开始</span>
              <span className="text-slate-300">{formatTime(selectedEntry.startTime)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">TTFB</span>
              <span className="text-slate-300">{formatTime(timing.responseStart - timing.requestStart)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">结束</span>
              <span className="text-slate-300">{formatTime(selectedEntry.startTime + selectedEntry.duration)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
