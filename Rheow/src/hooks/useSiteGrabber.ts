import { useCallback, useEffect, useState } from 'react';
import { onNativeEvent, startSiteGrab, stopSiteGrab } from '../lib/native-bridge';
import type { MockScenario } from '../lib/mock-bridge';
import type { GrabbedSiteItem, SiteGrabberProgress } from '../types/download';

const IDLE_PROGRESS: SiteGrabberProgress = {
  running: false,
  pagesScanned: 0,
  filesFound: 0,
  currentUrl: '',
  done: false,
  error: null,
};

export interface UseSiteGrabberOptions {
  mockScenario?: MockScenario | null;
}

export interface UseSiteGrabberResult {
  items: GrabbedSiteItem[];
  selectedIds: Set<string>;
  progress: SiteGrabberProgress;
  startScan: (url: string, maxDepth: number, filter?: string | null) => Promise<void>;
  stopScan: () => Promise<void>;
  toggleSelect: (id: string) => void;
  toggleSelectAll: (visibleIds: string[]) => void;
  clearSelection: () => void;
  clearResults: () => void;
}

export function useSiteGrabber(
  options: UseSiteGrabberOptions = {}
): UseSiteGrabberResult {
  const { mockScenario = null } = options;

  const [items, setItems] = useState<GrabbedSiteItem[]>(() =>
    mockScenario ? mockScenario.grabber.items : []
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() =>
    mockScenario ? new Set(mockScenario.grabber.selectedIds) : new Set()
  );
  const [progress, setProgress] = useState<SiteGrabberProgress>(() =>
    mockScenario ? mockScenario.grabber.progress : IDLE_PROGRESS
  );

  // Subscribe to the 2 site-grabber Tauri events
  useEffect(() => {
    const unlistenItem = onNativeEvent('site-grabber-item', (item) => {
      setItems((prev) => {
        if (prev.some((existing) => existing.url === item.url)) return prev;
        return [...prev, item];
      });
    });

    const unlistenProgress = onNativeEvent('site-grabber-progress', (payload) => {
      setProgress(payload);
    });

    return () => {
      void unlistenItem.then((fn) => fn());
      void unlistenProgress.then((fn) => fn());
    };
  }, []);

  const startScan = useCallback(
    async (url: string, maxDepth: number, filter?: string | null): Promise<void> => {
      setItems([]);
      setSelectedIds(new Set());
      await startSiteGrab({ url, maxDepth, filter: filter ?? null });
    },
    []
  );

  const stopScan = useCallback(async (): Promise<void> => {
    await stopSiteGrab();
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback((visibleIds: string[]) => {
    setSelectedIds((prev) => {
      const allSelected = visibleIds.length > 0 && visibleIds.every((id) => prev.has(id));
      const next = new Set(prev);
      visibleIds.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const clearResults = useCallback(() => {
    setItems([]);
    setSelectedIds(new Set());
    setProgress(IDLE_PROGRESS);
  }, []);

  return {
    items,
    selectedIds,
    progress,
    startScan,
    stopScan,
    toggleSelect,
    toggleSelectAll,
    clearSelection,
    clearResults,
  };
}
