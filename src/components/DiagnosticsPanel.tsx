import { AlertTriangle, AlertCircle, Info, X, ChevronRight, Copy } from 'lucide-react';
import { useTraceStore, useUIStore } from '@/store/traceStore';
import { SEVERITY_COLORS, ENTRY_TYPE_COLORS } from '@/utils/colors';
import { formatTime } from '@/utils/time';
import type { DiagnosticAlert } from '@/types/trace';
import { useState } from 'react';

const ALERT_ICONS = {
  duplicate: Copy,
  cache: Info,
  cors: AlertCircle,
  'mixed-content': AlertTriangle,
  'slow-ttfb': AlertCircle,
  'large-payload': AlertTriangle,
};

const ALERT_LABELS: Record<DiagnosticAlert['type'], string> = {
  duplicate: '重复请求',
  cache: '缓存优化',
  cors: '跨域请求',
  'mixed-content': '混合内容',
  'slow-ttfb': '慢 TTFB',
  'large-payload': '大负载',
};

export function DiagnosticsPanel() {
  const { diagnostics, entries } = useTraceStore();
  const { showDiagnostics, setSelectedId, setViewMode } = useUIStore();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!showDiagnostics || diagnostics.length === 0) return null;

  const handleAlertClick = (alert: DiagnosticAlert) => {
    if (alert.requestIds.length > 0) {
      setSelectedId(alert.requestIds[0]);
      setViewMode('waterfall');
    }
  };

  const groupedBySeverity = {
    error: diagnostics.filter(d => d.severity === 'error'),
    warning: diagnostics.filter(d => d.severity === 'warning'),
    info: diagnostics.filter(d => d.severity === 'info'),
  };

  const renderSeverityGroup = (severity: 'error' | 'warning' | 'info') => {
    const group = groupedBySeverity[severity];
    if (group.length === 0) return null;
    
    const SeverityIcon = severity === 'error' ? AlertCircle : severity === 'warning' ? AlertTriangle : Info;
    
    return (
      <div key={severity} className="border-b border-slate-800 last:border-b-0">
        <div className="px-4 py-2 bg-slate-800/50 flex items-center gap-2">
          <SeverityIcon className="w-4 h-4" style={{ color: SEVERITY_COLORS[severity] }} />
          <span className="text-xs font-medium" style={{ color: SEVERITY_COLORS[severity] }}>
            {severity === 'error' ? '错误' : severity === 'warning' ? '警告' : '提示'}
          </span>
          <span className="text-xs text-slate-500 ml-auto">{group.length}</span>
        </div>
        {group.map(alert => {
          const Icon = ALERT_ICONS[alert.type];
          const isExpanded = expandedId === alert.id;
          const firstEntry = entries.find(e => e.id === alert.requestIds[0]);
          
          return (
            <div key={alert.id} className="border-b border-slate-800/50 last:border-b-0">
              <button
                onClick={() => setExpandedId(isExpanded ? null : alert.id)}
                className="w-full px-4 py-3 hover:bg-slate-800/50 transition-colors text-left"
              >
                <div className="flex items-start gap-3">
                  <div 
                    className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: `${SEVERITY_COLORS[severity]}20` }}
                  >
                    <Icon className="w-4 h-4" style={{ color: SEVERITY_COLORS[severity] }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                        {ALERT_LABELS[alert.type]}
                      </span>
                      {firstEntry && (
                        <span 
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: ENTRY_TYPE_COLORS[firstEntry.type] }}
                        />
                      )}
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">{alert.message}</p>
                    {alert.requestIds.length > 1 && (
                      <p className="text-xs text-slate-500 mt-1">
                        影响 {alert.requestIds.length} 个请求
                      </p>
                    )}
                  </div>
                  <ChevronRight className={`w-4 h-4 text-slate-500 flex-shrink-0 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                </div>
              </button>
              
              {isExpanded && (
                <div className="px-4 pb-3 pl-15">
                  <div className="bg-slate-800/50 rounded-lg p-3">
                    {alert.details?.suggestion && (
                      <div className="mb-3">
                        <div className="text-xs text-slate-500 mb-1">建议</div>
                        <div className="text-sm text-slate-300">{alert.details.suggestion}</div>
                      </div>
                    )}
                    <div className="text-xs text-slate-500 mb-1">相关请求</div>
                    <div className="space-y-1">
                      {alert.requestIds.slice(0, 5).map(id => {
                        const entry = entries.find(e => e.id === id);
                        if (!entry) return null;
                        return (
                          <button
                            key={id}
                            onClick={() => handleAlertClick(alert)}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-slate-700/50 transition-colors text-left"
                          >
                            <span 
                              className="w-2 h-2 rounded-full flex-shrink-0"
                              style={{ backgroundColor: ENTRY_TYPE_COLORS[entry.type] }}
                            />
                            <span className="text-sm text-slate-400 truncate flex-1 font-mono">
                              {entry.name}
                            </span>
                            <span className="text-xs text-slate-500 font-mono">
                              {formatTime(entry.duration)}
                            </span>
                          </button>
                        );
                      })}
                      {alert.requestIds.length > 5 && (
                        <div className="text-xs text-slate-500 px-2">
                          还有 {alert.requestIds.length - 5} 个...
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="w-80 border-l border-slate-700 bg-slate-900 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400" />
          <span className="font-medium text-slate-200 text-sm">诊断告警</span>
          <span className="text-xs px-1.5 py-0.5 bg-slate-800 text-slate-400 rounded font-mono">
            {diagnostics.length}
          </span>
        </div>
        <button
          onClick={() => useUIStore.getState().setShowDiagnostics(false)}
          className="p-1 rounded text-slate-500 hover:text-slate-300 hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {renderSeverityGroup('error')}
        {renderSeverityGroup('warning')}
        {renderSeverityGroup('info')}
      </div>
    </div>
  );
}
