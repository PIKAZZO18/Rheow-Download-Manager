import React, { useState, useEffect, useRef } from 'react';
import { Globe, X, Link2, Check, User, KeyRound, ClipboardPaste, Eye, EyeOff } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { ModalDialog } from './ui/ModalDialog';
import { Switch } from './ui/Switch';

interface AddUrlModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (params: { url: string; username?: string; password?: string }) => void;
}

export const AddUrlModal: React.FC<AddUrlModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const [url, setUrl] = useState('https://releases.ubuntu.com/24.04/ubuntu-24.04-desktop-amd64.iso');
  const [useAuth, setUseAuth] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [pastedFeedback, setPastedFeedback] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setUrlError(null);
    setPastedFeedback(false);
    setShowPassword(false);

    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 40);

    (async () => {
      try {
        const nativeText = await invoke<string>('read_clipboard_text');
        if (
          nativeText &&
          (nativeText.startsWith('http://') ||
            nativeText.startsWith('https://') ||
            nativeText.startsWith('ftp://'))
        ) {
          setUrl(nativeText.trim());
          return;
        }
      } catch {}

      try {
        if (navigator.clipboard?.readText) {
          const text = await navigator.clipboard.readText();
          if (
            text &&
            (text.startsWith('http://') ||
              text.startsWith('https://') ||
              text.startsWith('ftp://'))
          ) {
            setUrl(text.trim());
          }
        }
      } catch {}
    })();
  }, [isOpen]);

  const handlePasteClipboard = async () => {
    let pastedText = '';
    try {
      const nativeText = await invoke<string>('read_clipboard_text');
      if (nativeText?.trim()) pastedText = nativeText.trim();
    } catch {}

    if (!pastedText && navigator.clipboard?.readText) {
      try {
        const text = await navigator.clipboard.readText();
        if (text?.trim()) pastedText = text.trim();
      } catch {}
    }

    if (pastedText) {
      setUrl(pastedText);
      setUrlError(null);
      setPastedFeedback(true);
      setTimeout(() => setPastedFeedback(false), 1800);
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setUrlError('Please enter a download URL');
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'ftp:') {
        setUrlError('Only http://, https://, and ftp:// URLs are supported');
        return;
      }
    } catch {
      setUrlError('Please enter a valid URL starting with https:// or http://');
      return;
    }

    onSubmit({
      url: trimmed,
      username: useAuth && username.trim() ? username.trim() : undefined,
      password: useAuth && password ? password : undefined,
    });
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="add-url-title" maxWidthClass="max-w-[500px]">
      <form onSubmit={handleSubmit}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
              <Globe className="w-4 h-4 stroke-[2]" />
            </div>
            <h1 id="add-url-title" className="text-sm font-semibold text-[#F4F4F5]">
              Add New Download URL
            </h1>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add URL modal"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2]" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="add-url-input" className="block text-xs font-medium text-[#A1A1AA]">
              Download Address
            </label>
            <div className="flex items-center gap-2">
              <div
                className={`flex-1 h-9 px-3 rounded-lg bg-[#09090B] border flex items-center gap-2 transition-all ${
                  urlError
                    ? 'border-[#EF4444]'
                    : 'border-[#3F3F46] hover:border-[#52525B] focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/25'
                }`}
              >
                <Link2 className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                <input
                  id="add-url-input"
                  ref={inputRef}
                  type="text"
                  autoFocus
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (urlError) setUrlError(null);
                  }}
                  placeholder="https://example.com/file.zip"
                  className="w-full text-xs font-mono text-[#F4F4F5] placeholder-[#71717A] bg-transparent focus:outline-none select-text"
                />
              </div>
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="h-9 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {pastedFeedback ? (
                  <Check className="w-3.5 h-3.5 text-[#34D399]" />
                ) : (
                  <ClipboardPaste className="w-3.5 h-3.5 text-[#60A5FA]" />
                )}
                <span>{pastedFeedback ? 'Pasted' : 'Paste'}</span>
              </button>
            </div>
            {urlError && <p className="text-[11px] text-[#F87171]">{urlError}</p>}
          </div>

          <div className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#F4F4F5]">HTTP Authentication</span>
              <Switch
                checked={useAuth}
                onChange={setUseAuth}
                ariaLabel="Enable HTTP Authentication"
              />
            </div>

            {useAuth && (
              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#27272A]">
                <div className="h-8 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    className="w-full text-xs text-[#F4F4F5] placeholder-[#71717A] bg-transparent focus:outline-none select-text"
                  />
                </div>
                <div className="h-8 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full text-xs text-[#F4F4F5] placeholder-[#71717A] bg-transparent focus:outline-none select-text"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="text-[#71717A] hover:text-[#F4F4F5] cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold active:scale-95 transition-all cursor-pointer"
          >
            Continue
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
