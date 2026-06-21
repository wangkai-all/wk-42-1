## 1. 架构设计

```mermaid
flowchart TB
    subgraph "UI 层 (React)"
        A1["App 主容器"]
        A2["工具栏组件"]
        A3["瀑布图组件 (Canvas)"]
        A4["依赖图组件 (SVG)"]
        A5["诊断面板组件"]
        A6["对比视图组件"]
        A7["详情面板组件"]
        A8["虚拟滚动列表"]
    end
    
    subgraph "状态管理层 (Zustand)"
        B1["Trace 数据 Store"]
        B2["UI 状态 Store"]
        B3["诊断结果 Store"]
    end
    
    subgraph "核心业务层"
        C1["Trace 解析器"]
        C2["DAG 构建器"]
        C3["关键路径计算"]
        C4["诊断规则引擎"]
        C5["Diff 对比引擎"]
        C6["报告生成器"]
    end
    
    subgraph "渲染层"
        D1["Canvas 瀑布渲染器"]
        D2["SVG 依赖图渲染器"]
        D3["虚拟滚动管理器"]
    end
    
    subgraph "工具层"
        E1["时间轴工具"]
        E2["颜色映射器"]
        E3["数据归一化器"]
    end
    
    A1 --> B1
    A1 --> B2
    A3 --> D1
    A4 --> D2
    A8 --> D3
    B1 --> C1
    B1 --> C2
    B1 --> C3
    B1 --> C4
    B1 --> C5
    B1 --> C6
    D1 --> E1
    D1 --> E2
    C1 --> E3
    C2 --> E1
```

## 2. 技术描述

- **前端框架**：React@18 + TypeScript@5 + Vite@5
- **样式方案**：TailwindCSS@3 + CSS 变量主题系统
- **状态管理**：Zustand（轻量级，高性能）
- **图形渲染**：
  - 瀑布图：HTML5 Canvas 2D（高性能，支持万级数据）
  - 依赖图：SVG + d3-hierarchy（交互友好）
- **虚拟滚动**：自定义实现（针对瀑布图和列表优化）
- **图表辅助**：d3-scale（时间/像素映射）、d3-shape（贝塞尔曲线）
- **导出功能**：html2canvas（PNG 导出）、原生 Blob API（JSON 导出）
- **构建工具**：Vite + SWC

## 3. 目录结构

```
src/
├── types/              # 类型定义
│   └── trace.ts        # Trace 数据结构
├── core/               # 核心业务逻辑
│   ├── parser.ts       # Trace 解析器
│   ├── dag.ts          # DAG 构建与关键路径
│   ├── diagnostics.ts  # 诊断规则引擎
│   ├── diff.ts         # 对比引擎
│   └── reporter.ts     # 报告生成
├── renderers/          # 渲染器
│   ├── waterfall.ts    # Canvas 瀑布图渲染
│   ├── dependency.ts   # SVG 依赖图渲染
│   └── virtualScroll.ts # 虚拟滚动管理
├── store/              # 状态管理
│   ├── traceStore.ts   # Trace 数据 store
│   └── uiStore.ts      # UI 状态 store
├── components/         # React 组件
│   ├── Toolbar.tsx
│   ├── WaterfallView.tsx
│   ├── DependencyView.tsx
│   ├── DiagnosticsPanel.tsx
│   ├── DiffView.tsx
│   ├── DetailPanel.tsx
│   ├── RequestList.tsx
│   └── ImportModal.tsx
├── hooks/              # 自定义 Hooks
│   ├── useCanvas.ts
│   ├── useVirtualScroll.ts
│   └── useTimeline.ts
├── utils/              # 工具函数
│   ├── time.ts
│   ├── colors.ts
│   └── normalize.ts
├── data/               # 示例数据
│   └── sampleTrace.ts
├── App.tsx
├── main.tsx
└── index.css
```

## 4. 核心数据类型定义

```typescript
// 归一化后的请求条目
interface TraceEntry {
  id: string;
  name: string;
  url: string;
  type: 'navigation' | 'script' | 'stylesheet' | 'image' | 'font' | 'xhr' | 'fetch' | 'other';
  method: string;
  status: number;
  startTime: number;
  duration: number;
  
  // 各阶段时间戳（相对 navigationStart）
  timing: {
    queueStart: number;
    queueEnd: number;
    dnsStart: number;
    dnsEnd: number;
    tcpStart: number;
    tcpEnd: number;
    tlsStart: number;
    tlsEnd: number;
    requestStart: number;
    responseStart: number;  // TTFB
    responseEnd: number;
  };
  
  // 传输信息
  transferSize: number;
  encodedBodySize: number;
  decodedBodySize: number;
  
  // 缓存信息
  fromCache: boolean;
  cacheStatus: 'hit' | 'miss' | 'revalidate' | 'none';
  
  // 协议信息
  protocol: string;
  isCors: boolean;
  isMixedContent: boolean;
  
  // 依赖关系
  initiator: string | null;  // 发起者请求 ID
  dependencies: string[];    // 依赖的请求 ID 列表
}

// DAG 节点
interface DAGNode {
  id: string;
  entry: TraceEntry;
  level: number;           // 层级（用于布局）
  isCritical: boolean;     // 是否在关键路径上
  criticalPathDuration: number;
}

interface DAGEdge {
  from: string;
  to: string;
  weight: number;          // 边权重（下游依赖耗时）
}

interface DAG {
  nodes: Map<string, DAGNode>;
  edges: DAGEdge[];
  criticalPath: string[];
  totalDuration: number;
}

// 诊断告警
interface DiagnosticAlert {
  id: string;
  type: 'duplicate' | 'cache' | 'cors' | 'mixed-content' | 'slow-ttfb' | 'large-payload';
  severity: 'info' | 'warning' | 'error';
  message: string;
  requestIds: string[];
  details: Record<string, any>;
}

// Diff 结果
interface DiffResult {
  added: TraceEntry[];
  removed: TraceEntry[];
  modified: {
    before: TraceEntry;
    after: TraceEntry;
    changes: {
      field: string;
      before: any;
      after: any;
      delta: number;
    }[];
  }[];
  summary: {
    totalRequestsBefore: number;
    totalRequestsAfter: number;
    totalDurationBefore: number;
    totalDurationAfter: number;
    transferredBytesBefore: number;
    transferredBytesAfter: number;
  };
}
```

## 5. 核心模块职责

### 5.1 Trace 解析器 (core/parser.ts)
- 支持 PerformanceResourceTiming[] 格式
- 支持 HAR 文件格式
- 支持自定义 JSON trace 格式
- 数据归一化、时间戳对齐、类型推断

### 5.2 DAG 构建器 (core/dag.ts)
- navigation → script → xhr/fetch 依赖推断
- 基于 initiator 和时间顺序构建边
- 拓扑排序计算层级
- 最长路径算法计算关键路径

### 5.3 诊断规则引擎 (core/diagnostics.ts)
- 重复请求检测：相同 URL + 相同方法
- 缓存分析：fromCache、transferSize 对比
- CORS 检测：crossOrigin 属性 + 预检请求
- 慢请求检测：TTFB > 阈值
- 大负载检测：encodedBodySize > 阈值

### 5.4 Diff 对比引擎 (core/diff.ts)
- 基于 URL + 方法匹配请求对
- LCS 算法处理顺序变化
- 计算各字段差异（时间、大小等）
- 生成差异摘要

### 5.5 Canvas 瀑布渲染器 (renderers/waterfall.ts)
- 分阶段绘制：排队(DNS前)、DNS、TCP、TLS、TTFB、下载
- 虚拟滚动：只渲染可视区域请求
- 交互：hover 高亮、点击选中、滚轮缩放、拖拽平移
- 关键路径高亮、告警标记

### 5.6 报告生成器 (core/reporter.ts)
- JSON 导出：包含原始数据、DAG、诊断结果
- PNG 导出：Canvas 转图片，带图例和统计信息
- 支持导出当前筛选视图

## 6. 路由定义

| 路由 | 目的 |
|-------|---------|
| / | 主工作台，默认显示瀑布图视图 |
| /dependency | 依赖图视图 |
| /diff | 对比视图 |

## 7. 性能优化策略

1. **虚拟滚动**：瀑布图和请求列表只渲染可视区域，支持 10,000+ 请求
2. **Canvas 分层**：背景网格、时间轴、请求条、交互层分离渲染
3. **Web Worker**：DAG 构建、诊断分析、Diff 计算在 Worker 中执行
4. **增量渲染**：数据更新时只重绘变化的部分
5. **requestIdleCallback**：非关键计算（如统计指标）在空闲时执行
6. **内存管理**：Canvas 离屏缓冲复用，大数据集及时清理引用

## 8. 核心算法

### 8.1 关键路径算法
- 拓扑排序后进行动态规划
- `criticalPathDuration[node] = max(criticalPathDuration[dep]) + node.duration`
- 回溯构建关键路径

### 8.2 依赖推断
- 按时间排序后，每个请求的发起者是最近结束的 script/navigation
- 优先使用 Performance API 的 initiatorType 属性
- XHR/Fetch 推断为最近解析的 script 的依赖

### 8.3 虚拟滚动
- 基于滚动位置计算可见行索引范围
- 行高固定（28px），计算偏移量
- 预渲染上下各 20 行作为缓冲
