import { useRef, useEffect, useCallback } from 'react';
import type { WaterfallRenderer } from '@/renderers/waterfall';

export function useWaterfall(
  containerRef: React.RefObject<HTMLDivElement>,
  options: {
    onHover?: (id: string | null) => void;
    onClick?: (id: string | null) => void;
  } = {}
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<WaterfallRenderer | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    const { WaterfallRenderer } = require('@/renderers/waterfall');
    const renderer = new WaterfallRenderer(canvasRef.current);
    rendererRef.current = renderer;

    if (options.onHover) renderer.on('hover', options.onHover);
    if (options.onClick) renderer.on('click', options.onClick);

    const resizeObserver = new ResizeObserver(() => {
      if (containerRef.current) {
        renderer.setViewport(
          containerRef.current.clientWidth,
          containerRef.current.clientHeight
        );
      }
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
      renderer.setViewport(
        containerRef.current.clientWidth,
        containerRef.current.clientHeight
      );
    }

    return () => {
      resizeObserver.disconnect();
      renderer.destroy();
    };
  }, []);

  const setData = useCallback((entries: any[], dag: any | null = null) => {
    rendererRef.current?.setData(entries, dag);
  }, []);

  const setZoom = useCallback((zoom: number) => {
    rendererRef.current?.setZoom(zoom);
  }, []);

  const setSelectedId = useCallback((id: string | null) => {
    rendererRef.current?.setSelectedId(id);
  }, []);

  const setHighlightedIds = useCallback((ids: Set<string>) => {
    rendererRef.current?.setHighlightedIds(ids);
  }, []);

  const setTheme = useCallback((theme: 'dark' | 'light') => {
    rendererRef.current?.setTheme(theme);
  }, []);

  const setScrollPosition = useCallback((top: number, left: number) => {
    rendererRef.current?.setScrollPosition(top, left);
  }, []);

  const setTimeRange = useCallback((range: [number, number] | null) => {
    rendererRef.current?.setTimeRange(range);
  }, []);

  const getCanvas = useCallback(() => canvasRef.current, []);

  const getRenderer = useCallback(() => rendererRef.current, []);

  return {
    canvasRef,
    setData,
    setZoom,
    setSelectedId,
    setHighlightedIds,
    setTheme,
    setScrollPosition,
    setTimeRange,
    getCanvas,
    getRenderer,
  };
}
