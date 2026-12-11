// Rheow Video & Media Sniffer Content Script
(() => {
  let mediaSnifferEnabled = true;
  const inspectedElements = new WeakMap();
  const activeBadges = new Set();

  const BADGE_SHADOW_CSS = `
    .rheow-sniffer-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 8px 5px 10px;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1px solid #e5e5e5;
      border-radius: 10px;
      box-shadow: 0 4px 16px -2px rgba(0, 0, 0, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.04);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      font-weight: 500;
      color: #171717;
      user-select: none;
      pointer-events: auto;
      opacity: 0;
      transform: translateY(-4px) scale(0.98);
      transition: opacity 0.2s cubic-bezier(0.23, 1, 0.32, 1),
                  transform 0.2s cubic-bezier(0.23, 1, 0.32, 1),
                  background-color 0.15s ease,
                  border-color 0.15s ease;
    }
    .rheow-sniffer-badge.rheow-visible {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
    .rheow-sniffer-action {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      background: none;
      border: none;
      padding: 0;
      margin: 0;
      font: inherit;
      color: inherit;
      text-decoration: none;
    }
    .rheow-sniffer-action:hover .rheow-sniffer-title { color: #000000; }
    .rheow-sniffer-icon {
      width: 14px;
      height: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 4px;
      background: #171717;
      color: #ffffff;
      padding: 2.5px;
      flex-shrink: 0;
    }
    .rheow-sniffer-icon svg { width: 100%; height: 100%; fill: currentColor; }
    .rheow-sniffer-title {
      font-size: 11.5px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: #171717;
      white-space: nowrap;
    }
    .rheow-sniffer-tag {
      font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      font-weight: 600;
      color: #525252;
      background: #f5f5f5;
      border: 1px solid #e5e5e5;
      border-radius: 4px;
      padding: 1px 5px;
      line-height: 1.2;
      white-space: nowrap;
    }
    .rheow-sniffer-close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      margin-left: 2px;
      padding: 0;
      background: transparent;
      border: none;
      border-radius: 4px;
      color: #737373;
      font-size: 14px;
      line-height: 1;
      cursor: pointer;
      transition: background-color 0.12s ease, color 0.12s ease;
    }
    .rheow-sniffer-close:hover { background: #f5f5f5; color: #171717; }
    .rheow-sniffer-badge.rheow-success {
      background: #dcfce7;
      border-color: #bbf7d0;
      color: #16a34a;
    }
    .rheow-sniffer-badge.rheow-success .rheow-sniffer-title { color: #16a34a; }
    .rheow-sniffer-badge.rheow-success .rheow-sniffer-icon { background: #16a34a; }
    .rheow-sniffer-badge:active { transform: scale(0.97); }
  `;

  // Read initial preference
  try {
    chrome.storage.local.get(['mediaSnifferEnabled'], (res) => {
      if (res && res.mediaSnifferEnabled !== undefined) {
        mediaSnifferEnabled = Boolean(res.mediaSnifferEnabled);
        if (!mediaSnifferEnabled) {
          hideAllBadges();
        }
      }
    });
  } catch {}

  // Sync preference dynamically
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.mediaSnifferEnabled) {
        mediaSnifferEnabled = Boolean(changes.mediaSnifferEnabled.newValue);
        if (!mediaSnifferEnabled) {
          hideAllBadges();
        } else {
          scanPage();
        }
      }
    });
  } catch {}

  function hideAllBadges() {
    activeBadges.forEach((b) => b.classList.remove('rheow-visible'));
  }

  function sanitizeFilenameLeaf(raw) {
    if (typeof raw !== 'string') return '';
    const leaf = raw.split(/[\\/]/).filter(Boolean).pop() || '';
    const cleaned = Array.from(leaf)
      .map((ch) => {
        const code = ch.charCodeAt(0);
        return code < 0x20 || code === 0x7f || /[\\/:*?"<>|]/.test(ch) ? '_' : ch;
      })
      .join('')
      .trim()
      .replace(/[. ]+$/, '')
      .trim();
    if (!cleaned || cleaned === '.' || cleaned === '..') return '';
    return cleaned;
  }

  function isFetchableUrl(url) {
    return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
  }

  function getMediaUrl(mediaEl) {
    if (isFetchableUrl(mediaEl.currentSrc)) return mediaEl.currentSrc;
    if (isFetchableUrl(mediaEl.src)) return mediaEl.src;

    const sources = mediaEl.querySelectorAll('source');
    for (const s of sources) {
      if (isFetchableUrl(s.src)) return s.src;
    }

    return null;
  }

  function getMediaExtension(url) {
    if (!url) return '';
    try {
      const clean = url.split(/[?#]/)[0];
      const ext = clean.split('.').pop()?.toLowerCase();
      if (ext && ext.length <= 5) return ext;
    } catch {}
    return '';
  }

  function getMediaLabel(mediaEl, url) {
    const isVideo = mediaEl.tagName.toLowerCase() === 'video';
    const ext = getMediaExtension(url);

    if (isVideo) {
      if (mediaEl.videoHeight) {
        return `${mediaEl.videoHeight}p`;
      }
      return ext ? ext.toUpperCase() : 'VIDEO';
    }
    return ext ? ext.toUpperCase() : 'AUDIO';
  }

  function guessFilename(mediaEl, url) {
    try {
      const clean = url.split(/[?#]/)[0];
      const segment = clean.split('/').filter(Boolean).pop();
      if (segment && segment.includes('.')) {
        const safe = sanitizeFilenameLeaf(decodeURIComponent(segment));
        if (safe) return safe;
      }
    } catch {}

    const isVideo = mediaEl.tagName.toLowerCase() === 'video';
    const ext = getMediaExtension(url) || (isVideo ? 'mp4' : 'mp3');
    const title = sanitizeFilenameLeaf(document.title || '') || 'media';
    return `${title}.${ext}`;
  }

  function createBadge(mediaEl, url) {
    const isVideo = mediaEl.tagName.toLowerCase() === 'video';
    const badge = document.createElement('div');
    badge.className = 'rheow-sniffer-badge';
    badge.setAttribute('data-rheow-badge', 'true');

    const actionBtn = document.createElement('button');
    actionBtn.className = 'rheow-sniffer-action';
    actionBtn.type = 'button';
    actionBtn.title = 'Send this media to Rheow Download Manager';

    const iconSpan = document.createElement('span');
    iconSpan.className = 'rheow-sniffer-icon';
    iconSpan.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 15V3m0 12l-4-4m4 4l4-4"/>
        <path d="M2 17l.621 2.485A2 2 0 0 0 4.561 21h14.878a2 2 0 0 0 1.94-1.515L22 17"/>
      </svg>
    `;

    const titleSpan = document.createElement('span');
    titleSpan.className = 'rheow-sniffer-title';
    titleSpan.textContent = isVideo ? 'Download Video' : 'Download Audio';

    const tagSpan = document.createElement('span');
    tagSpan.className = 'rheow-sniffer-tag';
    tagSpan.textContent = getMediaLabel(mediaEl, url);

    actionBtn.appendChild(iconSpan);
    actionBtn.appendChild(titleSpan);
    actionBtn.appendChild(tagSpan);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'rheow-sniffer-close';
    closeBtn.type = 'button';
    closeBtn.title = 'Dismiss';
    closeBtn.innerHTML = '&times;';

    badge.appendChild(actionBtn);
    badge.appendChild(closeBtn);

    let fadeTimer = null;

    const showBadgeTemporarily = (duration = 3500) => {
      if (!mediaSnifferEnabled) return;
      const data = inspectedElements.get(mediaEl);
      if (data && data.dismissed) return;

      badge.classList.add('rheow-visible');
      if (fadeTimer) clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => {
        if (!badge.matches(':hover') && !mediaEl.matches(':hover')) {
          badge.classList.remove('rheow-visible');
        }
      }, duration);
    };

    // Action button click: send download to Rheow (require real user gesture)
    actionBtn.addEventListener('click', (e) => {
      if (!e.isTrusted || !mediaSnifferEnabled) return;
      e.stopPropagation();
      e.preventDefault();

      const latestUrl = getMediaUrl(mediaEl) || url;
      if (!latestUrl) return;

      actionBtn.disabled = true;
      titleSpan.textContent = 'Sending...';

      chrome.runtime.sendMessage(
        {
          action: 'rheow_download_media',
          url: latestUrl,
          referer: window.location.href,
          filename: guessFilename(mediaEl, latestUrl)
        },
        (res) => {
          if (res && res.ok) {
            badge.classList.add('rheow-success');
            titleSpan.textContent = 'Sent to Rheow ✓';
            setTimeout(() => {
              badge.classList.remove('rheow-success');
              titleSpan.textContent = isVideo ? 'Download Video' : 'Download Audio';
              actionBtn.disabled = false;
              badge.classList.remove('rheow-visible');
            }, 2500);
          } else {
            titleSpan.textContent = res?.error === 'Rheow offline' ? 'Rheow Offline' : 'Failed';
            setTimeout(() => {
              titleSpan.textContent = isVideo ? 'Download Video' : 'Download Audio';
              actionBtn.disabled = false;
            }, 2000);
          }
        }
      );
    });

    // Close button click: dismiss for this media element
    closeBtn.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      e.stopPropagation();
      e.preventDefault();
      const data = inspectedElements.get(mediaEl);
      if (data) data.dismissed = true;
      badge.classList.remove('rheow-visible');
    });

    activeBadges.add(badge);

    return { badge, showBadgeTemporarily, updateLabel: (newUrl) => {
      tagSpan.textContent = getMediaLabel(mediaEl, newUrl);
    }};
  }

  function attachSniffer(mediaEl) {
    if (!mediaSnifferEnabled || !mediaEl || inspectedElements.has(mediaEl)) return;

    const url = getMediaUrl(mediaEl);
    if (!url) return;

    // Must be in DOM
    const parent = mediaEl.parentElement;
    if (!parent) return;

    // Ensure parent has position so badge pins inside
    const computedPos = window.getComputedStyle(parent).position;
    if (computedPos === 'static') {
      parent.style.position = 'relative';
    }

    const { badge, showBadgeTemporarily, updateLabel } = createBadge(mediaEl, url);

    // Mount inside a closed ShadowRoot so page scripts cannot invoke .click()
    // or inspect bridge status text ("Sent to Rheow" / "Rheow Offline").
    const host = document.createElement('div');
    host.style.cssText =
      'position:absolute;top:12px;right:12px;z-index:2147483640;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const styleEl = document.createElement('style');
    styleEl.textContent = BADGE_SHADOW_CSS;
    shadow.appendChild(styleEl);
    shadow.appendChild(badge);
    parent.appendChild(host);

    const record = { badge, url, dismissed: false };
    inspectedElements.set(mediaEl, record);

    // Event listeners on media element
    const onEnter = () => {
      if (mediaSnifferEnabled && !record.dismissed) {
        badge.classList.add('rheow-visible');
      }
    };

    const onLeave = () => {
      if (!badge.matches(':hover')) {
        badge.classList.remove('rheow-visible');
      }
    };

    mediaEl.addEventListener('mouseenter', onEnter);
    mediaEl.addEventListener('mouseleave', onLeave);
    parent.addEventListener('mouseenter', onEnter);
    parent.addEventListener('mouseleave', onLeave);

    badge.addEventListener('mouseenter', () => {
      if (mediaSnifferEnabled && !record.dismissed) {
        badge.classList.add('rheow-visible');
      }
    });

    badge.addEventListener('mouseleave', () => {
      if (!mediaEl.matches(':hover') && !parent.matches(':hover')) {
        badge.classList.remove('rheow-visible');
      }
    });

    // Show badge briefly when playback starts
    mediaEl.addEventListener('play', () => {
      const freshUrl = getMediaUrl(mediaEl);
      if (freshUrl) {
        record.url = freshUrl;
        updateLabel(freshUrl);
      }
      showBadgeTemporarily(3500);
    });

    mediaEl.addEventListener('loadeddata', () => {
      const freshUrl = getMediaUrl(mediaEl);
      if (freshUrl) {
        record.url = freshUrl;
        updateLabel(freshUrl);
      }
    });
  }

  // Scan document for video and audio elements
  function scanPage() {
    const mediaNodes = document.querySelectorAll('video, audio');
    mediaNodes.forEach(attachSniffer);
  }

  // Global listener on play/loadeddata in capture phase to catch dynamically attached players
  document.addEventListener('play', (e) => {
    if (e.target && (e.target.tagName === 'VIDEO' || e.target.tagName === 'AUDIO')) {
      attachSniffer(e.target);
    }
  }, true);

  document.addEventListener('loadeddata', (e) => {
    if (e.target && (e.target.tagName === 'VIDEO' || e.target.tagName === 'AUDIO')) {
      attachSniffer(e.target);
    }
  }, true);

  // Throttled MutationObserver for SPA / dynamic video loads
  let scanScheduled = false;
  const observer = new MutationObserver(() => {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => {
      scanScheduled = false;
      scanPage();
    });
  });

  if (document.body) {
    scanPage();
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      scanPage();
      observer.observe(document.body, { childList: true, subtree: true });
    });
  }
})();
