import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, Eye, EyeOff, Globe, Link2, Lock, User } from 'lucide-react';
import { nativeBridge } from '../lib/native-bridge';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';

export interface AddUrlModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (params: { url: string; username?: string; password?: string }) => void;
  initialUrl?: string;
  initialUseAuth?: boolean;
  initialUsername?: string;
  initialPassword?: string;
  initialError?: string | null;
}

type AddUrlModalBodyProps = Omit<AddUrlModalProps, 'isOpen'>;

const AddUrlModalBody: React.FC<AddUrlModalBodyProps> = ({
  onClose,
  onSubmit,
  initialUrl,
  initialUseAuth = false,
  initialUsername = '',
  initialPassword = '',
  initialError = null,
}) => {
  const [url, setUrl] = useState(initialUrl ?? '');
  const [useAuth, setUseAuth] = useState(initialUseAuth);
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState(initialPassword);
  const [showPassword, setShowPassword] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(initialError);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    let focusTimer: number | undefined;

    if (initialUrl !== undefined) {
      if (!initialError) {
        focusTimer = window.setTimeout(() => {
          const el = inputRef.current;
          if (!el) return;
          el.focus();
          el.setSelectionRange(0, 0);
          el.scrollLeft = 0;
        }, 40);
      }
      return () => {
        if (focusTimer !== undefined) window.clearTimeout(focusTimer);
      };
    }

    const tryClipboard = async () => {
      try {
        const clip = await nativeBridge.readClipboardText();
        if (active && clip && /^https?:\/\//i.test(clip.trim())) {
          setUrl(clip.trim());
        }
      } catch {
        // Ignore clipboard read failures
      }
      if (active) {
        focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40);
      }
    };
    void tryClipboard();
    return () => {
      active = false;
      if (focusTimer !== undefined) window.clearTimeout(focusTimer);
    };
  }, [initialUrl, initialError]);

  const handlePaste = async () => {
    try {
      let text = '';
      try {
        text = await nativeBridge.readClipboardText();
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
    if (!cleaned) {
      setUrlError('Enter a valid HTTP or HTTPS URL.');
      return;
    }
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(cleaned) && !/^https?:\/\//i.test(cleaned)) {
      setUrlError('Only HTTP and HTTPS URLs are supported.');
      return;
    }
    if (!/^https?:\/\/.+/i.test(cleaned)) {
      setUrlError('Enter a valid HTTP or HTTPS URL.');
      return;
    }
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setUrlError('Only HTTP and HTTPS URLs are supported.');
        return;
      }
    } catch {
      setUrlError('Enter a valid HTTP or HTTPS URL.');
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
    <>
      <ModalHeader
        title="Add New Download"
        titleId="add-url-title"
        icon={<Globe size={14} strokeWidth={1.8} />}
        iconTone="blue"
        onClose={onClose}
        className="py-[14px]"
      />

      <form onSubmit={handleSubmit} noValidate>
        <div className={`p-5 flex flex-col ${urlError ? 'gap-[14px]' : 'gap-4'}`}>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="add-url-input"
                className="text-[12px] font-medium leading-[16px] text-text-secondary"
              >
                Download URL
              </label>
              <button
                type="button"
                onClick={() => void handlePaste()}
                className="text-[12px] font-medium leading-[16px] text-accent-text hover:text-ink-info-light transition-colors"
              >
                Paste from clipboard
              </button>
            </div>

            <div
              className={`h-[36px] rounded-md bg-bg-canvas border px-3 flex items-center gap-2 transition-colors ${
                urlError
                  ? 'border-status-danger focus-within:border-status-danger'
                  : 'border-accent-primary focus-within:border-accent-primary'
              }`}
            >
              <Link2
                size={13}
                strokeWidth={1.8}
                aria-hidden="true"
                className={`shrink-0 ${urlError ? 'text-ink-danger-bright' : 'text-accent-text'}`}
              />
              <input
                ref={inputRef}
                id="add-url-input"
                type="text"
                value={url}
                aria-invalid={Boolean(urlError)}
                aria-describedby={urlError ? 'add-url-error' : undefined}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (urlError) setUrlError(null);
                }}
                placeholder="https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso"
                className="flex-1 bg-transparent font-mono text-[12px] leading-[16px] text-text-primary placeholder:text-border-input focus:outline-none min-w-0 select-text"
              />
            </div>

            {urlError && (
              <p
                id="add-url-error"
                role="alert"
                className="text-[12px] font-medium leading-[16px] text-ink-danger-bright"
              >
                {urlError}
              </p>
            )}
          </div>

          <div className="rounded-lg bg-bg-card border border-border-default p-[14px] flex flex-col gap-3">
            <Checkbox
              id="add-url-use-auth"
              checked={useAuth}
              onChange={setUseAuth}
              label="Use HTTP authentication"
              className="p-1"
            />

            {useAuth && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="h-8 rounded-md bg-bg-canvas border border-border-input focus-within:border-accent-primary px-3 flex items-center gap-2 transition-colors">
                  <User size={13} strokeWidth={1.8} className="text-text-muted shrink-0" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    className="flex-1 bg-transparent text-[13px] text-text-primary placeholder:text-border-input focus:outline-none min-w-0 select-text"
                  />
                </div>

                <div className="h-8 rounded-md bg-bg-canvas border border-border-input focus-within:border-accent-primary px-3 flex items-center gap-2 transition-colors">
                  <Lock size={13} strokeWidth={1.8} className="text-text-muted shrink-0" aria-hidden="true" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    aria-label="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="flex-1 bg-transparent font-mono text-[12px] text-text-primary placeholder:text-border-input focus:outline-none min-w-0 select-text"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-text-muted hover:text-text-primary transition-colors shrink-0"
                  >
                    {showPassword ? (
                      <EyeOff size={13} strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <Eye size={13} strokeWidth={1.8} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <ModalFooter align="end" className="gap-3">
          <Button variant="ghost" size="md" onClick={onClose} className="px-3">
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            type="submit"
            leftIcon={<ArrowRight size={13} strokeWidth={2} aria-hidden="true" />}
          >
            Continue
          </Button>
        </ModalFooter>
      </form>
    </>
  );
};

/**
 * `AddUrlModal` matching FigCraft `06A` (`31043`) and `06L` (`36044`).
 */
export const AddUrlModal: React.FC<AddUrlModalProps> = ({ isOpen, ...props }) => {
  if (!isOpen) return null;

  const resetKey = `${props.initialUrl ?? ''}|${String(props.initialUseAuth ?? false)}|${props.initialUsername ?? ''}|${props.initialError ?? ''}`;

  return (
    <ModalDialog isOpen={isOpen} onClose={props.onClose} titleId="add-url-title" maxWidthClass="w-[540px]">
      <AddUrlModalBody key={resetKey} {...props} />
    </ModalDialog>
  );
};
