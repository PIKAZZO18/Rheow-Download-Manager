import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  X,
  FolderOpen,
  Copy,
  Check,
  Globe,
  CheckCircle2,
  Clock,
  ExternalLink,
} from 'lucide-react';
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
}

/**
 * `BrowserSetupModal` matching FigCraft `06E`, `06N`, and `06O`
 * (`R06A_Modals_Add_Setup.png`, `M03_Modals_Extra1.png`, `M04_Modals_Extra2.png`).
 */
export const BrowserSetupModal: React.FC<BrowserSetupModalProps> = ({ isOpen, onClose }) => {
  const [status, setStatus] = useState<BrowserIntegrationStatus | null>(null);
  const [setupPath, setSetupPath] = useState<string>('');
  const [copiedPath, setCopiedPath] = useState(false);
  const [showCompleteState, setShowCompleteState] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const init = async () => {
      try {
        const info = await invoke<ExtensionSetupInfo>('prepare_extension_setup');
        if (active && info?.path) setSetupPath(info.path);
      } catch {
        // Standalone browser fallback
      }
      try {
        const st = await invoke<BrowserIntegrationStatus>('get_browser_integration_status');
        if (active) {
          setStatus(st);
          if (st.extension_setup_path) setSetupPath(st.extension_setup_path);
        }
      } catch {
        // Ignore in standalone preview
      }
    };

    void init();
    const timer = window.setInterval(async () => {
      try {
        const st = await invoke<BrowserIntegrationStatus>('get_browser_integration_status');
        if (active) {
          setStatus(st);
          if (st.bridge?.extension_connected) {
            setShowCompleteState(true);
          }
        }
      } catch {
        // Ignore
      }
    }, 2500);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isOpen]);

  const isConnected = status?.bridge?.extension_connected ?? false;
  const extensionVersion = status?.extension_version || '1.1.1';
  const displayPath =
    setupPath ||
    status?.extension_setup_path ||
    status?.extension_path ||
    'C:\\Users\\USER\\AppData\\Local\\com.rheow.app\\browser-extension';

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(displayPath);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleOpenFolder = () => {
    invoke('open_folder', { path: displayPath }).catch(() => {});
  };

  const handleOpenBrowserExtensions = () => {
    invoke('open_url_in_browser', { url: 'edge://extensions' }).catch(() => {
      navigator.clipboard.writeText('edge://extensions').catch(() => {});
    });
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="browser-setup-title" maxWidthClass="w-[510px]">
      <div className="min-h-[57px] px-[18px] py-[14px] bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-7 h-7 rounded-[7px] border border-[#242429] flex items-center justify-center ${
              showCompleteState && isConnected
                ? 'bg-[#052E16] text-[#34D399]'
                : 'bg-[#172554] text-[#60A5FA]'
            }`}
          >
            <Globe size={14} strokeWidth={1.8} />
          </span>
          <h1 id="browser-setup-title" className="text-[14px] font-semibold text-[#F4F4F5]">
            Connect Your Browser
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
        >
          <X size={13} />
        </button>
      </div>

      {showCompleteState && isConnected ? (
        /* `06O` Browser Setup Complete */
        <>
          <div className="px-6 py-9 flex flex-col items-center text-center gap-2.5">
            <div className="w-11 h-11 rounded-full bg-[#052E16] border border-[#166534] flex items-center justify-center text-[#10B981] mb-1">
              <Check size={20} strokeWidth={2.4} />
            </div>
            <h2 className="text-[15px] font-semibold text-[#F4F4F5]">You&apos;re all set</h2>
            <p className="text-[12.5px] text-[#A1A1AA] max-w-[340px] leading-relaxed">
              Rheow extension is connected to your browser for full multi-threaded download capture.
            </p>
          </div>
          <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rheow-btn-primary h-8 px-4 text-[12px] font-medium flex items-center gap-1.5"
            >
              <Check size={13} />
              <span>Done</span>
            </button>
          </div>
        </>
      ) : (
        /* `06E` / `06N` Setup Wizard (`32934`) */
        <>
          <div className="p-5 flex flex-col gap-3.5">
            {/* Step 1: Open Extensions Page */}
            <div className="rounded-[12px] bg-[#18181B] border border-[#242429] p-[14px] flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <span className="h-6 px-2 rounded-[6px] bg-[#232329] border border-[#3F3F46] text-[11px] font-medium text-[#E4E4E7] inline-flex items-center">
                  Step 1 of 2
                </span>
                <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                  Load Unpacked Extension in Edge or Chrome
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 h-[34px] rounded-[8px] bg-[#141416] border border-[#71717A] px-3 flex items-center gap-2 font-mono text-[12px] text-[#F4F4F5]">
                  <Globe size={12} className="text-[#8B8B94] shrink-0" />
                  <span>edge://extensions</span>
                </div>
                <button
                  type="button"
                  onClick={handleOpenBrowserExtensions}
                  className="rheow-btn-primary h-[34px] px-3 text-[12px] font-medium flex items-center gap-1.5 shrink-0"
                >
                  <ExternalLink size={12} />
                  <span>Open Edge</span>
                </button>
              </div>
            </div>

            {/* Step 2: Unpacked Folder (`32934` ExtFolderCard) */}
            <div className="rounded-[12px] bg-[#18181B] border border-[#242429] p-[14px] flex flex-col gap-2.5">
              <span className="text-[12px] font-medium text-[#A1A1AA]">
                Unpacked Extension Folder (v{extensionVersion})
              </span>
              <div className="h-8 rounded-[8px] bg-[#141416] border border-[#71717A] px-3 flex items-center font-mono text-[11.5px] text-[#F4F4F5] truncate">
                <span className="truncate">{displayPath}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyPath()}
                  className="rheow-btn-ghost h-8 text-[12px] font-medium flex items-center justify-center gap-1.5"
                >
                  {copiedPath ? <Check size={12} className="text-[#10B981]" /> : <Copy size={12} />}
                  <span>{copiedPath ? 'Copied Path' : 'Copy Path'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenFolder}
                  className="rheow-btn-ghost h-8 text-[12px] font-medium flex items-center justify-center gap-1.5"
                >
                  <FolderOpen size={12} />
                  <span>Open Folder</span>
                </button>
              </div>
            </div>

            {/* Live Connection Status Banner (`32934` WaitCard) */}
            {isConnected ? (
              <div className="rounded-[10px] bg-[#052E16] border border-[#166534] px-3.5 py-2.5 flex items-center gap-2 text-[12px] text-[#A7F3D0]">
                <CheckCircle2 size={14} className="text-[#10B981] shrink-0" />
                <span>Extension connected · Ready to intercept browser downloads</span>
              </div>
            ) : (
              <div className="rounded-[10px] bg-[#451A03] border border-[#B45309] px-3.5 py-2.5 flex items-center gap-2 text-[12px] text-[#FDE68A]">
                <Clock size={14} className="text-[#FBBF24] shrink-0" />
                <span>Waiting for connection · Enable Developer mode &amp; click Load unpacked</span>
              </div>
            )}
          </div>

          <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium"
            >
              Close
            </button>
            {isConnected && (
              <button
                type="button"
                onClick={onClose}
                className="rheow-btn-primary h-8 px-4 text-[12px] font-medium flex items-center gap-1.5"
              >
                <Check size={13} />
                <span>Done</span>
              </button>
            )}
          </div>
        </>
      )}
    </ModalDialog>
  );
};
