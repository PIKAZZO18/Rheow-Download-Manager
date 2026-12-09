import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FolderOpen,
  Globe,
} from 'lucide-react';
import { nativeBridge } from '../lib/native-bridge';
import type { BrowserIntegrationStatus, BrowserLaunchInfo } from '../types/settings';
import { Button } from './ui/Button';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';

export type BrowserSetupStep = 'waiting' | 'connected-step1' | 'complete';

export interface BrowserSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Optional deterministic initial state for `?__mock=` / Playwright verification (`06E`, `06N`, `06O`). */
  initialStep?: BrowserSetupStep;
  initialBrowserName?: string;
  initialExtensionsUrl?: string;
  initialExtensionPath?: string;
  initialExtensionVersion?: string;
}

const DEFAULT_EXTENSION_PATH =
  'C:\\Users\\USER\\AppData\\Local\\com.rheow.app\\browser-extension';
const DEFAULT_BROWSER_NAME = 'Microsoft Edge';
const DEFAULT_EXTENSIONS_URL = 'edge://extensions';
const DEFAULT_EXTENSION_VERSION = '1.4.2';

function shortBrowserLabel(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('edge')) return 'Edge';
  if (lower.includes('chrome')) return 'Chrome';
  if (lower.includes('brave')) return 'Brave';
  if (lower.includes('opera')) return 'Opera';
  if (lower.includes('vivaldi')) return 'Vivaldi';
  return name || 'Browser';
}

interface BrowserSetupContentProps {
  onClose: () => void;
  initialStep?: BrowserSetupStep;
  initialBrowserName?: string;
  initialExtensionsUrl?: string;
  initialExtensionPath?: string;
  initialExtensionVersion?: string;
}

const BrowserSetupContent: React.FC<BrowserSetupContentProps> = ({
  onClose,
  initialStep,
  initialBrowserName,
  initialExtensionsUrl,
  initialExtensionPath,
  initialExtensionVersion,
}) => {
  const [status, setStatus] = useState<BrowserIntegrationStatus | null>(null);
  const [detectedBrowser, setDetectedBrowser] = useState<BrowserLaunchInfo | null>(() =>
    initialBrowserName || initialExtensionsUrl
      ? {
          browser: initialBrowserName ?? DEFAULT_BROWSER_NAME,
          extensions_url: initialExtensionsUrl ?? DEFAULT_EXTENSIONS_URL,
        }
      : null
  );
  const [setupPath, setSetupPath] = useState<string>(initialExtensionPath ?? '');
  const [setupVersion, setSetupVersion] = useState<string>(initialExtensionVersion ?? '');
  const [copiedPath, setCopiedPath] = useState(false);
  const [step, setStep] = useState<BrowserSetupStep>(initialStep ?? 'waiting');

  useEffect(() => {
    if (initialStep !== undefined) return;

    let active = true;
    let wasDisconnected = false;

    const init = async () => {
      try {
        const info = await nativeBridge.prepareBrowserExtension();
        if (active) {
          if (info.path) setSetupPath(info.path);
          if (info.version) setSetupVersion(info.version);
        }
      } catch {
        // Standalone / fallback preview
      }

      try {
        const browserInfo = await nativeBridge.detectBrowserForExtension();
        if (active && browserInfo) {
          setDetectedBrowser(browserInfo);
        }
      } catch {
        // Fallback to default Edge label
      }

      try {
        const st = await nativeBridge.getBrowserIntegrationStatus();
        if (active) {
          setStatus(st);
          if (st.extension_setup_path) setSetupPath(st.extension_setup_path);
          if (st.extension_version) setSetupVersion(st.extension_version);
          if (st.bridge?.extension_connected) {
            setStep('connected-step1');
          } else {
            wasDisconnected = true;
            setStep('waiting');
          }
        }
      } catch {
        // Ignore in standalone preview
      }
    };

    void init();

    const timer = window.setInterval(async () => {
      try {
        const st = await nativeBridge.getBrowserIntegrationStatus();
        if (!active) return;
        setStatus(st);
        if (st.extension_setup_path) setSetupPath(st.extension_setup_path);
        if (st.extension_version) setSetupVersion(st.extension_version);
        if (st.bridge?.extension_connected) {
          setStep(wasDisconnected ? 'complete' : 'connected-step1');
        } else {
          wasDisconnected = true;
          setStep('waiting');
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2500);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [initialStep]);

  const isComplete = step === 'complete';
  const isConnected = step === 'connected-step1' || step === 'complete';

  const browserName =
    initialBrowserName || detectedBrowser?.browser || DEFAULT_BROWSER_NAME;
  const shortBrowser = shortBrowserLabel(browserName);
  const extensionsUrl =
    initialExtensionsUrl || detectedBrowser?.extensions_url || DEFAULT_EXTENSIONS_URL;
  const extensionVersion =
    initialExtensionVersion ||
    setupVersion ||
    status?.extension_version ||
    DEFAULT_EXTENSION_VERSION;
  const displayPath =
    initialExtensionPath ||
    setupPath ||
    status?.extension_setup_path ||
    status?.extension_path ||
    DEFAULT_EXTENSION_PATH;

  const handleCopyPath = async () => {
    try {
      await nativeBridge.copyTextToClipboard(displayPath);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      try {
        await navigator.clipboard.writeText(displayPath);
        setCopiedPath(true);
        window.setTimeout(() => setCopiedPath(false), 1800);
      } catch {
        // Ignore clipboard errors
      }
    }
  };

  const handleOpenFolder = () => {
    void nativeBridge.openExtensionFolder().catch(() => {
      void nativeBridge.openFolder(displayPath).catch(() => {});
    });
  };

  const handleOpenBrowserExtensions = () => {
    void nativeBridge.openBrowserForExtension().catch(() => {
      void nativeBridge.copyTextToClipboard(extensionsUrl).catch(() => {
        void navigator.clipboard.writeText(extensionsUrl).catch(() => {});
      });
    });
  };

  return (
    <>
      <ModalHeader
        title="Connect Your Browser"
        titleId="browser-setup-title"
        icon={
          <Globe
            size={14}
            strokeWidth={1.8}
            className={isComplete ? 'text-icon-green-bright' : undefined}
          />
        }
        iconTone={isComplete ? 'green' : 'blue'}
        onClose={onClose}
        className="min-h-[57px] py-[14px]"
      />

      {isComplete ? (
        /* `06O` Browser Setup Complete (`37024`) */
        <>
          <div className="px-7 py-[34px] flex flex-col items-center text-center gap-3">
            <div className="w-[54px] h-[54px] rounded-full bg-surface-success-subtle border border-border-success-subtle flex items-center justify-center text-status-success">
              <Check size={24} strokeWidth={2.2} aria-hidden="true" />
            </div>
            <h2 className="text-[18px] font-semibold leading-[1.25] tracking-[-0.015em] text-text-primary">
              You&rsquo;re all set
            </h2>
            <p className="text-[13px] font-normal leading-[1.45] text-text-secondary max-w-[340px]">
              Rheow extension is connected to {browserName} for full multi-threaded capture.
            </p>
          </div>

          <ModalFooter className="min-h-[57px]">
            <Button
              variant="primary"
              size="md"
              leftIcon={<Check size={13} strokeWidth={2} aria-hidden="true" />}
              onClick={onClose}
            >
              Done
            </Button>
          </ModalFooter>
        </>
      ) : (
        /* `06E` Connected Step 1 (`32608`) / `06N` Step 1 Waiting (`36699`) */
        <>
          <div className="p-5 flex flex-col gap-[14px]">
            {/* Step Heading Row */}
            <div className="flex items-center gap-2">
              <span className="h-6 px-2 rounded-sm bg-bg-muted border border-border-zinc text-[11px] font-medium leading-[1.3] text-text-zinc-200 inline-flex items-center shrink-0">
                Step 1 of 2
              </span>
              <span className="text-[13px] font-medium leading-[1.4] text-text-primary truncate">
                {isConnected
                  ? `Load Rheow Extension in ${browserName}`
                  : `Load Unpacked Extension in ${browserName}`}
              </span>
            </div>

            {/* Browser Extensions Address Row (NO Copy button here per HANDOFF & 06E/06N) */}
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 h-[34px] rounded-md bg-bg-canvas border border-border-input px-3 flex items-center gap-2 select-text">
                <Globe
                  size={13}
                  strokeWidth={1.8}
                  className="text-text-muted shrink-0"
                  aria-hidden="true"
                />
                <span className="font-mono text-[12px] font-normal leading-[1.2] text-text-primary truncate">
                  {extensionsUrl}
                </span>
              </div>
              <Button
                variant="primary"
                size="md"
                className="h-[34px] pl-[13px] pr-[15px]"
                leftIcon={<ExternalLink size={13} strokeWidth={1.8} aria-hidden="true" />}
                onClick={handleOpenBrowserExtensions}
              >
                Open {shortBrowser}
              </Button>
            </div>

            {/* Unpacked Extension Folder Card (`ExtFolderCard`) */}
            <div className="rounded-modal bg-bg-card border border-border-default p-2 flex flex-col gap-2">
              <span className="text-[11px] font-medium leading-[1.3] text-text-muted">
                Unpacked Extension Folder (v{extensionVersion})
              </span>
              <div className="h-8 rounded-md bg-bg-canvas border border-border-input px-3 flex items-center select-text overflow-hidden">
                <span className="font-mono text-[12px] font-normal leading-[1.2] text-text-primary truncate">
                  {displayPath}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-[30px] rounded-md pl-[11px] pr-[13px] w-full"
                  leftIcon={
                    copiedPath ? (
                      <Check
                        size={13}
                        strokeWidth={2}
                        className="text-status-success"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy size={13} strokeWidth={1.8} aria-hidden="true" />
                    )
                  }
                  onClick={() => void handleCopyPath()}
                >
                  {copiedPath ? 'Copied Path' : 'Copy Path'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-[30px] rounded-md pl-[11px] pr-[13px] w-full"
                  leftIcon={<FolderOpen size={13} strokeWidth={1.8} aria-hidden="true" />}
                  onClick={handleOpenFolder}
                >
                  Open Folder
                </Button>
              </div>
            </div>

            {/* Live Connection Status Banner (`WaitCard`) */}
            {isConnected ? (
              <div className="rounded-popover bg-surface-success-subtle border border-border-success-subtle p-3 flex items-center gap-2.5 text-[12px] font-normal leading-[1.45] text-ink-success-light">
                <CheckCircle2
                  size={16}
                  strokeWidth={1.8}
                  className="text-status-success shrink-0"
                  aria-hidden="true"
                />
                <span>Extension connected &middot; Ready to intercept browser downloads</span>
              </div>
            ) : (
              <div className="rounded-popover bg-surface-warning-subtle border border-border-warning-subtle p-3 flex items-center gap-2.5 text-[12px] font-normal leading-[1.45] text-ink-warning-light">
                <Clock
                  size={16}
                  strokeWidth={1.8}
                  className="text-ink-warning-bright shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Waiting for connection &middot; Enable Developer mode &amp; click Load unpacked
                </span>
              </div>
            )}
          </div>

          <ModalFooter className="min-h-[57px] gap-3">
            <Button variant="ghost" size="md" className="px-3" onClick={onClose}>
              Close
            </Button>
            {isConnected && (
              <Button
                variant="primary"
                size="md"
                leftIcon={<Check size={13} strokeWidth={2} aria-hidden="true" />}
                onClick={onClose}
              >
                Done
              </Button>
            )}
          </ModalFooter>
        </>
      )}
    </>
  );
};

/**
 * `BrowserSetupModal` matching FigCraft `06E` (`32608`), `06N` (`36699`), and `06O` (`37024`).
 * Uses strictly typed `nativeBridge` commands (ENG-01 fix) and keeps ZERO Copy button
 * next to the browser address bar (only Copy Path on the Unpacked Extension Folder card).
 */
export const BrowserSetupModal: React.FC<BrowserSetupModalProps> = ({
  isOpen,
  onClose,
  initialStep,
  initialBrowserName,
  initialExtensionsUrl,
  initialExtensionPath,
  initialExtensionVersion,
}) => {
  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId="browser-setup-title"
      maxWidthClass="w-[510px]"
    >
      {isOpen && (
        <BrowserSetupContent
          key={`${initialStep ?? 'live'}:${initialBrowserName ?? ''}:${initialExtensionsUrl ?? ''}:${initialExtensionPath ?? ''}`}
          onClose={onClose}
          initialStep={initialStep}
          initialBrowserName={initialBrowserName}
          initialExtensionsUrl={initialExtensionsUrl}
          initialExtensionPath={initialExtensionPath}
          initialExtensionVersion={initialExtensionVersion}
        />
      )}
    </ModalDialog>
  );
};
