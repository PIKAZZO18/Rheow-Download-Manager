import React, { useState, useEffect, useRef } from 'react';
import { Globe, X, Link2, User, KeyRound, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { ModalDialog } from './ui/ModalDialog';

interface AddUrlModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (params: { url: string; username?: string; password?: string }) => void;
}

/**
 * `AddUrlModal` matching FigCraft `06A` & `06L` (`R06A_Modals_Add_Setup.png` & `M03_Modals_Extra1.png`).
 */
export const AddUrlModal: React.FC<AddUrlModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const [url, setUrl] = useState('');
  const [useAuth, setUseAuth] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const tryClipboard = async () => {
      try {
        const clip = await invoke<string>('read_clipboard_text');
        if (active && clip && /^(https?|ftp):\/\//i.test(clip.trim())) {
          setUrl(clip.trim());
        }
      } catch {
        // Fallback when not in Tauri
      }
      if (active) {
        window.setTimeout(() => inputRef.current?.focus(), 40);
      }
    };
    void tryClipboard();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handlePaste = async () => {
    try {
      let text = '';
      try {
        text = await invoke<string>('read_clipboard_text');
      } catch {
        text = await navigator.clipboard.readText();
      }
      if (text && text.trim()) {
        setUrl(text.trim());
        setUrlError(null);
      }
    } catch {
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = url.trim();
    if (!cleaned || !/^(https?|ftp):\/\/.+/i.test(cleaned)) {
      setUrlError('Enter a valid HTTP, HTTPS, or FTP URL.');
      return;
    }
    try {
      new URL(cleaned);
    } catch {
      setUrlError('Enter a valid HTTP, HTTPS, or FTP URL.');
      return;
    }
    setUrlError(null);
    onSubmit({
      url: cleaned,
      username: useAuth && username.trim() ? username.trim() : undefined,
      password: useAuth && password ? password : undefined,
    });
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="add-url-title" maxWidthClass="w-[540px]">
      {/* Header (`31369`) */}
      <div className="min-h-[57px] px-[18px] py-[14px] bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-[7px] bg-[#172554] border border-[#242429] flex items-center justify-center text-[#60A5FA]">
            <Globe size={14} strokeWidth={1.8} />
          </span>
          <h1 id="add-url-title" className="text-[14px] font-semibold text-[#F4F4F5]">
            Add New Download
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

      {/* Form Body */}
      <form onSubmit={handleSubmit}>
        <div className="p-5 flex flex-col gap-3.5">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="add-url-input" className="text-[12px] font-medium text-[#A1A1AA]">
                Download URL
              </label>
              <button
                type="button"
                onClick={() => void handlePaste()}
                className="text-[11.5px] font-medium text-[#60A5FA] hover:text-[#93C5FD] transition-colors"
              >
                Paste from clipboard
              </button>
            </div>

            <div
              className={`h-[36px] rounded-[8px] bg-[#141416] border px-3 flex items-center gap-2 transition-colors ${
                urlError
                  ? 'border-[#EF4444] focus-within:border-[#EF4444]'
                  : 'border-[#71717A] focus-within:border-[#3B82F6]'
              }`}
            >
              <Link2 size={13} className="text-[#60A5FA] shrink-0" />
              <input
                ref={inputRef}
                id="add-url-input"
                type="text"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (urlError) setUrlError(null);
                }}
                placeholder="https://releases.ubuntu.com/24.04/ubuntu-24.04-desktop-amd64.iso"
                className="flex-1 bg-transparent font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none min-w-0"
              />
            </div>

            {urlError && (
              <p className="text-[12px] text-[#F87171]">{urlError}</p>
            )}
          </div>

          {/* HTTP Auth Block (`31369` AuthCard) */}
          <div className="rounded-[12px] bg-[#18181B] border border-[#242429] p-[14px] flex flex-col gap-3">
            <label className="flex items-center gap-2.5 text-[12.5px] font-medium text-[#F4F4F5] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useAuth}
                onChange={(e) => setUseAuth(e.target.checked)}
                className="w-4 h-4 rounded accent-[#2563EB]"
              />
              <span>Use HTTP authentication</span>
            </label>

            {useAuth && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="h-8 rounded-[8px] bg-[#141416] border border-[#71717A] focus-within:border-[#3B82F6] px-2.5 flex items-center gap-2">
                  <User size={12} className="text-[#8B8B94] shrink-0" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    className="flex-1 bg-transparent font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none min-w-0"
                  />
                </div>

                <div className="h-8 rounded-[8px] bg-[#141416] border border-[#71717A] focus-within:border-[#3B82F6] px-2.5 flex items-center gap-2">
                  <KeyRound size={12} className="text-[#8B8B94] shrink-0" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="flex-1 bg-transparent font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-[#8B8B94] hover:text-[#F4F4F5]"
                  >
                    {showPassword ? <EyeOff size={12} /> : <Eye size={12} />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rheow-btn-primary h-8 px-4 text-[12px] font-medium flex items-center gap-1.5"
          >
            <ArrowRight size={13} />
            <span>Continue</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
