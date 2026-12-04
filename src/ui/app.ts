import { IndexedDBCache } from '../core/cache';
import { JmDownloader, triggerBrowserDownload } from '../core/downloader';
import { TaskCancelledError } from '../core/taskQueue';
import { DataSourceAdapter, DownloadProgress, ImageProcessor } from '../core/types';
import { validateComicId } from '../core/validation';

export function mountApp(
  adapter: DataSourceAdapter,
  imageProcessor: ImageProcessor
): void {
  const form = document.getElementById('download-form') as HTMLFormElement | null;
  const input = document.getElementById('comic-id-input') as HTMLInputElement | null;
  const submitBtn = document.getElementById('submit-btn') as HTMLButtonElement | null;
  const cancelBtn = document.getElementById('cancel-btn') as HTMLButtonElement | null;
  const errorBox = document.getElementById('error-box') as HTMLDivElement | null;
  const progressPanel = document.getElementById('progress-panel') as HTMLDivElement | null;
  const progressTitle = document.getElementById('progress-title') as HTMLSpanElement | null;
  const progressPercent = document.getElementById('progress-percent') as HTMLSpanElement | null;
  const progressTrack = document.getElementById('progress-track') as HTMLDivElement | null;
  const progressFill = document.getElementById('progress-fill') as HTMLDivElement | null;
  const progressPages = document.getElementById('progress-pages') as HTMLSpanElement | null;
  const progressSpeed = document.getElementById('progress-speed') as HTMLSpanElement | null;
  const progressEta = document.getElementById('progress-eta') as HTMLSpanElement | null;
  const datasourceBadge = document.getElementById('datasource-badge') as HTMLSpanElement | null;
  const clearCacheBtn = document.getElementById('clear-cache-btn') as HTMLButtonElement | null;

  if (
    !form ||
    !input ||
    !submitBtn ||
    !cancelBtn ||
    !errorBox ||
    !progressPanel ||
    !progressTitle ||
    !progressPercent ||
    !progressTrack ||
    !progressFill ||
    !progressPages ||
    !progressSpeed ||
    !progressEta ||
    !datasourceBadge ||
    !clearCacheBtn
  ) {
    return;
  }

  datasourceBadge.textContent =
    adapter.name === 'mock-authorized-test'
      ? '模式：本地授权测试源'
      : '模式：授权 API 数据源';

  const cache = new IndexedDBCache();
  const downloader = new JmDownloader(adapter, imageProcessor, cache);
  let activeController: AbortController | null = null;

  const setRunningState = (running: boolean) => {
    input.disabled = running;
    submitBtn.disabled = running;
    submitBtn.hidden = running;
    cancelBtn.hidden = !running;
  };

  const showError = (msg: string) => {
    errorBox.textContent = msg;
    errorBox.hidden = false;
  };

  const clearError = () => {
    errorBox.textContent = '';
    errorBox.hidden = true;
  };

  const updateProgressUI = (p: DownloadProgress) => {
    progressPanel.hidden = false;
    const pct =
      p.totalPages > 0
        ? Math.min(100, Math.round((p.completedPages / p.totalPages) * 100))
        : 0;
    progressTitle.textContent = p.albumTitle ? `${p.albumTitle} — ${p.message}` : p.message;
    progressPercent.textContent = `${pct}%`;
    progressTrack.setAttribute('aria-valuenow', String(pct));
    progressFill.style.width = `${pct}%`;
    progressPages.textContent = `${p.completedPages} / ${p.totalPages} 页`;
    progressSpeed.textContent = formatSpeed(p.bytesPerSecond);
    progressEta.textContent = p.etaSeconds !== null ? `剩余 ${p.etaSeconds}s` : '剩余 --';
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError();

    const validation = validateComicId(input.value);
    if (!validation.valid || !validation.normalizedId) {
      showError(validation.error || '请输入有效的漫画 ID');
      return;
    }

    activeController = new AbortController();
    setRunningState(true);

    try {
      const result = await downloader.downloadToPdf(validation.normalizedId, {
        concurrency: 4,
        timeoutMs: 15000,
        maxRetries: 2,
        useCache: true,
        signal: activeController.signal,
        onProgress: updateProgressUI
      });
      triggerBrowserDownload(result.pdfBytes, result.filename);
    } catch (err) {
      if (err instanceof TaskCancelledError || (err instanceof Error && err.name === 'AbortError')) {
        progressTitle.textContent = '下载已取消';
        progressEta.textContent = '已中止';
      } else {
        showError(err instanceof Error ? err.message : '下载失败，请稍后重试');
      }
    } finally {
      activeController = null;
      setRunningState(false);
    }
  });

  cancelBtn.addEventListener('click', () => {
    activeController?.abort();
  });

  clearCacheBtn.addEventListener('click', async () => {
    await cache.clearAll();
    clearCacheBtn.textContent = '缓存已清理';
    setTimeout(() => {
      clearCacheBtn.textContent = '清理本地缓存';
    }, 2000);
  });
}

function formatSpeed(bytesPerSec: number): string {
  if (bytesPerSec <= 0) return '0 KB/s';
  if (bytesPerSec < 1024 * 1024) {
    return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  }
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
}
