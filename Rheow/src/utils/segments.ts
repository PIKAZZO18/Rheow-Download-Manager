import type { DownloadItem } from '../types/download';

export interface ConnectionLane {
  index: number;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
}

/**
 * Reduces dynamic byte-range chunks (`item.segments`) into active parallel
 * connection lanes (`#1..#N`) so both HeroActiveCard and PropertiesModal share
 * identical per-connection progress calculations.
 */
export function computeConnectionLanes(
  item: Pick<
    DownloadItem,
    'segments' | 'supportsRange' | 'segmentCount' | 'downloadedSize' | 'totalSize' | 'progressPercentage' | 'status'
  >,
  maxConnections = 8
): ConnectionLane[] {
  const rawSegments = item.segments ?? [];
  const hasRealSegments = rawSegments.length > 0;
  const targetLanes =
    item.supportsRange === false
      ? 1
      : Math.min(32, Math.max(1, item.segmentCount || maxConnections));
  const laneCount = hasRealSegments ? Math.min(rawSegments.length, targetLanes) : targetLanes;
  const isCompleted = item.status === 'completed';
  const fallbackPct = Math.round(item.progressPercentage);

  if (!hasRealSegments) {
    const perLaneTotal = item.totalSize > 0 ? Math.round(item.totalSize / laneCount) : 0;
    const perLaneDone = isCompleted
      ? perLaneTotal
      : item.downloadedSize > 0
      ? Math.round(item.downloadedSize / laneCount)
      : 0;
    return Array.from({ length: laneCount }, (_, index) => ({
      index,
      downloadedBytes: perLaneDone,
      totalBytes: perLaneTotal,
      percent: isCompleted ? 100 : fallbackPct,
    }));
  }

  return Array.from({ length: laneCount }, (_, lane) => {
    let done = 0;
    let total = 0;
    let allCompleted = true;
    let pctSum = 0;
    let chunkCount = 0;

    for (let i = lane; i < rawSegments.length; i += laneCount) {
      const s = rawSegments[i];
      const span = Math.max(1, s.endOffset - s.startOffset + 1);
      const segDone = Math.max(0, Math.min(span, s.currentOffset - s.startOffset));
      done += segDone;
      total += span;
      if (!s.isCompleted && segDone < span) allCompleted = false;
      pctSum += s.isCompleted
        ? 100
        : (s.progressPercentage ?? Math.round((segDone / span) * 100));
      chunkCount += 1;
    }

    const computedPct = Math.round((done / Math.max(1, total)) * 100);
    const avgPct = Math.round(pctSum / Math.max(1, chunkCount));
    const percent =
      isCompleted || (chunkCount > 0 && allCompleted)
        ? 100
        : Math.min(100, Math.max(computedPct, avgPct));

    return {
      index: lane,
      downloadedBytes: isCompleted ? total : done,
      totalBytes: total,
      percent,
    };
  });
}
