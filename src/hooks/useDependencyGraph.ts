import { useRef, useEffect, useCallback } from 'react';
import type { DependencyRenderer } from '@/renderers/dependency';

export function useDependencyGraph(
  containerRef: React.RefObject<HTMLDivElement>,
  options: {
    onSelect?: (id: string | null) => void;
  } = {}
) {
  const svgRef = useRef<SVGSVGElement>(null);
  const rendererRef = useRef<DependencyRenderer | null>(null);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current) return;

    const { DependencyRenderer } = require('@/renderers/dependency');
    const renderer = new DependencyRenderer(svgRef.current);
    rendererRef.current = renderer;

    if (options.onSelect) renderer.on('select', options.onSelect);

    const resizeObserver = new ResizeObserver(() => {
      if (containerRef.current) {
        renderer.resize(
          containerRef.current.clientWidth,
          containerRef.current.clientHeight
        );
      }
    });

    resizeObserver.observe(containerRef.current);
    renderer.resize(
      containerRef.current.clientWidth,
      containerRef.current.clientHeight
    );

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  const setData = useCallback((entries: any[], dag: any | null) => {
    rendererRef.current?.setData(entries, dag);
  }, []);

  const setSelectedId = useCallback((id: string | null) => {
    rendererRef.current?.setSelectedId(id);
  }, []);

  const setTheme = useCallback((theme: 'dark' | 'light') => {
    rendererRef.current?.setTheme(theme);
  }, []);

  const getSvg = useCallback(() => svgRef.current, []);

  return {
    svgRef,
    setData,
    setSelectedId,
    setTheme,
    getSvg,
  };
}
