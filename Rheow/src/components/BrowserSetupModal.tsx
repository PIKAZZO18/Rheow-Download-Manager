import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  X,
  FolderOpen,
  Copy,
  Check,
  Globe,
  CheckCircle2,
  Loader2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { RheowLogo } from './brand/RheowLogo';
import { ModalDialog } from './ui/ModalDialog';

interface BrowserSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BridgeStatus {
  running: boolean;
  extension_connected: boolean;
}

interface BrowserIntegrationStatus {
  bridge: BridgeStatus;
  extension_path: string | null;
  extension_setup_path: string | null;
  extension_version: string | null;
}

interface ExtensionSetupInfo {
  path: string;
  version: string | null;
  copied: boolean;
}

interface BrowserLaunchInfo {
  browser: string;
  extensions_url: string;
}

type Step = 1 | 2;
type BusyAction = 'browser' | 'folder' | 'copy' | 'check' | null;

const primaryButton =
  'h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

const secondaryButton =
  'h-8 px-3 rounded-lg border border-[#27272A] bg-[#1F1F24] hover:bg-[#27272D] text-[#F4F4F5] text-xs font-medium flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer';

export const BrowserSetupModal: React.FC<BrowserSetupModalProps> = ({ isOpen, onClose }) => {
  const [step, setStep] = useState<Step>(1);
  const [info, setInfo] = useState<ExtensionSetupInfo | null>(null);
  const [launch, setLaunch] = useState<BrowserLaunchInfo | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [copiedPath, setCopiedPath] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkMessage, setCheckMessage] = useState<string | null>(null);

  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setStep(1);
    setInfo(null);
    setLaunch(null);
    setConnected(false);
    setBusy(null);
    setError(null);
    setCheckMessage(null);
    setCopiedPath(false);

    invoke<ExtensionSetupInfo>('prepare_browser_extension')
      .then((res) => {
        if (!cancelled) setInfo(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });

    invoke<BrowserLaunchInfo | null>('detect_browser_for_extension')
      .then((res) => {
        if (!cancelled && res) setLaunch(res);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const refresh = async () => {
      try {
        const status = await invoke<BrowserIntegrationStatus>('get_browser_integration_status');
        if (cancelled) return;
        const isConnected = status.bridge?.extension_connected ?? false;
        setConnected(isConnected);
        if (!info && status.extension_setup_path) {
          setInfo({
            path: status.extension_setup_path,
            version: status.extension_version,
            copied: false,
          });
        }
        if (isConnected) {
          setCheckMessage(null);
          setStep(2);
        }
      } catch {}
    };

    void refresh();
    const interval = window.setInterval(() => void refresh(), 2000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isOpen, info]);

  useEffect(() => {
    return () => {
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  if (!isOpen) return null;

  const extensionPath = info?.path ?? null;
  const extensionVersion = info?.version ?? '1.0.0';
  const address = launch?.extensions_url ?? 'chrome://extensions  ·  edge://extensions';
  const browserName = launch?.browser ?? 'your browser';
  const openLabel = launch ? `Open ${launch.browser}` : 'Open browser';

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="browser-setup-title" maxWidthClass="max-w-[540px]">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5 min-w-0">
          <RheowLogo variant="tile-dark" className="w-7 h-7" />
          <h1 id="browser-setup-title" className="text-sm font-semibold text-[#F4F4F5] truncate">
            Connect Your Browser
          </h1>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close browser setup"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4 stroke-[2.2]" />
        </button>
      </div>

      {/* Steps */}
      <div className="px-5 py-2.5 border-b border-[#27272A] bg-[#18181B]/60 flex items-center gap-2.5">
        {[
          { id: 1 as Step, label: 'Install in browser' },
          { id: 2 as Step, label: 'Connected' },
        ].map((entry, idx) => {
          const isActive = step === entry.id;
          const isComplete = step > entry.id;
          return (
            <React.Fragment key={entry.id}>
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-semibold border ${
                    isComplete
                      ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]'
                      : isActive
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-[#141416] border-[#27272A] text-[#71717A]'
                  }`}
                >
                  {isComplete ? <Check className="w-3 h-3 stroke-[3]" /> : entry.id}
                </span>
                <span
                  className={`text-xs font-medium ${
                    isActive || isComplete ? 'text-[#F4F4F5]' : 'text-[#71717A]'
                  }`}
                >
                  {entry.label}
                </span>
              </div>
              {idx === 0 && <span className="flex-1 h-px bg-[#27272A]" aria-hidden="true" />}
            </React.Fragment>
          );
        })}
      </div>

      {/* Body */}
      <div className="px-5 py-4 space-y-3.5 max-h-[65vh] overflow-y-auto rheow-scrollbar">
        {step === 1 ? (
          <>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-[#F4F4F5]">Add Rheow to {browserName}</h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-[#3F3F46] bg-[#09090B] font-mono text-[11px] text-[#A1A1AA] flex items-center select-text">
                <span className="truncate">{address}</span>
              </div>
              <button
                type="button"
                disabled={busy === 'browser'}
                onClick={async () => {
                  setBusy('browser');
                  setError(null);
                  try {
                    const res = await invoke<BrowserLaunchInfo>('open_browser_for_extension');
                    setLaunch(res);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : String(err));
                  } finally {
                    setBusy(null);
                  }
                }}
                className={`${primaryButton} shrink-0`}
              >
                {busy === 'browser' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="w-3.5 h-3.5" />
                )}
                <span>{openLabel}</span>
              </button>
            </div>

            <ol className="space-y-2 text-xs text-[#A1A1AA] leading-relaxed">
              <li className="flex gap-2">
                <span className="w-4 h-4 rounded-full bg-[#1F1F24] border border-[#27272A] text-[10px] font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Open <strong className="text-[#F4F4F5]">{openLabel}</strong> and switch on{' '}
                  <strong className="text-[#F4F4F5]">Developer mode</strong>.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="w-4 h-4 rounded-full bg-[#1F1F24] border border-[#27272A] text-[10px] font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Click <strong className="text-[#F4F4F5]">Load unpacked</strong> and select this
                  extension folder:
                </span>
              </li>
            </ol>

            <div className="rounded-xl border border-[#27272A] bg-[#18181B] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[#A1A1AA] truncate select-text">
                  {extensionPath || 'Preparing extension folder…'}
                </span>
                <span className="text-[10px] font-mono text-[#71717A] shrink-0">
                  v{extensionVersion}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!extensionPath || busy === 'copy'}
                  onClick={async () => {
                    if (!extensionPath) return;
                    setBusy('copy');
                    try {
                      await invoke('copy_text_to_clipboard', { text: extensionPath });
                      setCopiedPath(true);
                      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
                      copiedTimer.current = window.setTimeout(() => setCopiedPath(false), 2000);
                    } finally {
                      setBusy(null);
                    }
                  }}
                  className={secondaryButton}
                >
                  {copiedPath ? (
                    <Check className="w-3.5 h-3.5 text-[#34D399]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedPath ? 'Copied' : 'Copy Path'}</span>
                </button>

                <button
                  type="button"
                  disabled={busy === 'folder'}
                  onClick={async () => {
                    setBusy('folder');
                    try {
                      const res = await invoke<ExtensionSetupInfo>('open_extension_folder');
                      setInfo(res);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : String(err));
                    } finally {
                      setBusy(null);
                    }
                  }}
                  className={secondaryButton}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Open Folder</span>
                </button>
              </div>
            </div>

            {checkMessage && (
              <div className="p-2.5 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#FBBF24] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{checkMessage}</span>
              </div>
            )}

            {error && (
              <div className="p-2.5 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#F87171] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </>
        ) : (
          <div className="py-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/35 flex items-center justify-center text-[#34D399] mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h2 className="text-sm font-semibold text-[#F4F4F5]">
              Browser Extension Connected
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Downloads in {browserName} will now automatically hand off to Rheow.
            </p>
          </div>
        )}
      </div>

      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-between gap-2">
        <button type="button" onClick={onClose} className={secondaryButton}>
          {connected ? 'Done' : 'Skip for Now'}
        </button>

        {!connected && (
          <button
            type="button"
            disabled={busy === 'check'}
            onClick={async () => {
              setBusy('check');
              setCheckMessage(null);
              try {
                const status = await invoke<BrowserIntegrationStatus>(
                  'get_browser_integration_status'
                );
                const ok = status.bridge?.extension_connected ?? false;
                setConnected(ok);
                if (ok) {
                  setStep(2);
                } else {
                  setCheckMessage(
                    'Not detected yet. Ensure Developer mode is enabled and the unpacked folder is loaded.'
                  );
                }
              } finally {
                setBusy(null);
              }
            }}
            className={primaryButton}
          >
            {busy === 'check' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Check Connection</span>
          </button>
        )}
      </div>
    </ModalDialog>
  );
};
