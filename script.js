'use strict';

const yearElement = document.getElementById('currentYear');
if (yearElement) yearElement.textContent = new Date().getFullYear();

const revealElements = document.querySelectorAll('.reveal');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (reducedMotion || !('IntersectionObserver' in window)) {
  revealElements.forEach(element => element.classList.add('is-visible'));
} else {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -40px',
  });

  revealElements.forEach(element => observer.observe(element));
}

const toast = document.getElementById('downloadToast');
let toastTimer = 0;
const segmentedPanel = document.getElementById('segmentedDownloadPanel');
const segmentedTitle = document.getElementById('segmentedDownloadTitle');
const segmentedBar = document.getElementById('segmentedDownloadBar');
const segmentedStatus = document.getElementById('segmentedDownloadStatus');
const segmentedCancel = document.getElementById('segmentedDownloadCancel');
const SEGMENT_SIZE = 8 * 1024 * 1024;
const SEGMENT_CONCURRENCY = 6;
let segmentedController = null;

function showDownloadToast(name) {
  if (!toast) return;
  toast.textContent = `正在打开${name}下载…`;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function formatMiB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function updateSegmentedProgress(received, total, startedAt) {
  const percent = total > 0 ? Math.min(100, received / total * 100) : 0;
  const elapsed = Math.max(0.001, (performance.now() - startedAt) / 1000);
  const speed = received / elapsed;
  if (segmentedBar) segmentedBar.style.width = `${percent.toFixed(1)}%`;
  if (segmentedStatus) {
    segmentedStatus.textContent =
      `${percent.toFixed(0)}% · ${formatMiB(received)} / ${formatMiB(total)}`
      + ` · ${formatMiB(speed)}/s`;
  }
}

function resetSegmentedPanel() {
  segmentedController = null;
  segmentedPanel?.classList.remove('is-error');
  if (segmentedPanel) segmentedPanel.hidden = true;
  if (segmentedBar) segmentedBar.style.width = '0%';
  if (segmentedCancel) {
    segmentedCancel.disabled = false;
    segmentedCancel.textContent = '取消';
  }
}

function fallbackDownload(link, message) {
  if (segmentedTitle) segmentedTitle.textContent = '分段下载不可用';
  if (segmentedStatus) segmentedStatus.textContent = `${message}，正在切换普通下载…`;
  segmentedPanel?.classList.add('is-error');
  segmentedController = null;
  setTimeout(() => {
    window.location.href = link.href;
  }, 700);
}

async function fetchSegment(url, start, end, total, signal) {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { Range: `bytes=${start}-${end}` },
        signal,
      });
      if (response.status !== 206) {
        try { await response.body?.cancel(); } catch {}
        throw new Error(`Range request returned ${response.status}`);
      }
      const contentRange = response.headers.get('content-range') || '';
      const match = contentRange.match(/^bytes\s+\d+-\d+\/(\d+)$/i);
      if (!match || Number(match[1]) !== total) {
        try { await response.body?.cancel(); } catch {}
        throw new Error('文件总长度不一致');
      }
      const buffer = await response.arrayBuffer();
      const expected = end - start + 1;
      if (buffer.byteLength !== expected) {
        throw new Error('分段长度不一致');
      }
      return buffer;
    } catch (error) {
      if (signal.aborted) throw error;
      lastError = error;
      await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
    }
  }
  throw lastError || new Error('分段下载失败');
}

async function downloadInSegments(link) {
  if (segmentedController) return;
  const total = Number(link.dataset.size);
  if (!Number.isFinite(total) || total <= 0 || typeof fetch !== 'function') {
    window.location.href = link.href;
    return;
  }

  segmentedController = new AbortController();
  const signal = segmentedController.signal;
  const startedAt = performance.now();
  const count = Math.ceil(total / SEGMENT_SIZE);
  const parts = new Array(count);
  let nextIndex = 0;
  let received = 0;

  if (segmentedPanel) segmentedPanel.hidden = false;
  segmentedPanel?.classList.remove('is-error');
  if (segmentedTitle) segmentedTitle.textContent = '正在分段下载';
  if (segmentedCancel) segmentedCancel.disabled = false;
  updateSegmentedProgress(0, total, startedAt);

  async function worker() {
    while (nextIndex < count && !signal.aborted) {
      const index = nextIndex++;
      const start = index * SEGMENT_SIZE;
      const end = Math.min(total - 1, start + SEGMENT_SIZE - 1);
      const buffer = await fetchSegment(link.href, start, end, total, signal);
      parts[index] = buffer;
      received += buffer.byteLength;
      updateSegmentedProgress(received, total, startedAt);
    }
  }

  try {
    await Promise.all(
      Array.from(
        { length: Math.min(SEGMENT_CONCURRENCY, count) },
        () => worker()
      )
    );
    if (signal.aborted) throw new DOMException('Download cancelled', 'AbortError');
    if (received !== total || parts.some(part => !part)) {
      throw new Error('合并前的文件长度不完整');
    }
    if (segmentedTitle) segmentedTitle.textContent = '正在合并文件';
    if (segmentedStatus) segmentedStatus.textContent = '分段下载完成，正在生成安装包…';
    await new Promise(resolve => setTimeout(resolve, 40));
    const blob = new Blob(parts, { type: 'application/octet-stream' });
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = downloadUrl;
    anchor.download = link.getAttribute('download') || link.href.split('/').pop();
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 120000);
    if (segmentedTitle) segmentedTitle.textContent = '下载完成';
    if (segmentedStatus) segmentedStatus.textContent =
      `${formatMiB(total)} · 已生成安装包，请查看浏览器下载记录`;
    segmentedController = null;
    if (segmentedCancel) {
      segmentedCancel.disabled = true;
      segmentedCancel.textContent = '完成';
    }
  } catch (error) {
    if (error?.name === 'AbortError') {
      if (segmentedTitle) segmentedTitle.textContent = '下载已取消';
      if (segmentedStatus) segmentedStatus.textContent = '分段数据已丢弃';
      resetSegmentedPanel();
      return;
    }
    console.warn('[download] segmented download failed', error);
    segmentedController?.abort();
    fallbackDownload(link, '分段下载失败');
  }
}

segmentedCancel?.addEventListener('click', () => {
  segmentedController?.abort();
});

document.querySelectorAll('.download-link').forEach(link => {
  link.addEventListener('click', event => {
    if (link.hasAttribute('data-segmented-download')) {
      event.preventDefault();
      downloadInSegments(link);
      return;
    }
    showDownloadToast(link.dataset.download || '文件');
  });
});
