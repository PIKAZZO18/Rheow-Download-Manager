import React, { useState } from 'react';
import {
  Download,
  Pause,
  Play,
  Plus,
  Trash2,
  ListPlus,
  RefreshCw,
  FolderOpen,
  Settings,
  Sun,
  Moon,
  MoreHorizontal,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { FileTypeBadge } from '../ui/FileTypeBadge';
import { StatusBadge, type StatusBadgeTone } from '../ui/StatusBadge';
import { Select } from '../ui/Select';
import { Switch } from '../ui/Switch';
import { ModalDialog, ModalHeader, ModalFooter } from '../ui/ModalDialog';
import { RheowLogo } from '../brand/RheowLogo';

const ALL_STATUSES: StatusBadgeTone[] = [
  'downloading',
  'completed',
  'paused',
  'queued',
  'error',
  'cancelled',
  'running',
  'idle',
  'connected',
  'offline',
  'checking',
  'available',
  'ready',
  'selected',
];

const ALL_CATEGORIES = ['Programs', 'Compressed', 'Video', 'Documents', 'Music', 'Other'] as const;

const TOKEN_SWATCHES = [
  { name: 'bg-canvas', cssVar: '--tok-background', hex: '#141416' },
  { name: 'bg-sidebar', cssVar: '--tok-sidebar', hex: '#111113' },
  { name: 'bg-card', cssVar: '--tok-card', hex: '#18181B' },
  { name: 'bg-popover', cssVar: '--tok-popover', hex: '#1F1F24' },
  { name: 'bg-muted', cssVar: '--tok-muted', hex: '#232329' },
  { name: 'bg-hover', cssVar: '--tok-bg-hover', hex: '#27272D' },
  { name: 'border-default', cssVar: '--tok-border', hex: '#242429' },
  { name: 'border-divider', cssVar: '--tok-border-divider', hex: '#1E1E22' },
  { name: 'border-hover', cssVar: '--tok-border-hover', hex: '#34343D' },
  { name: 'border-control', cssVar: '--tok-border-control', hex: '#52525B' },
  { name: 'border-input', cssVar: '--tok-border-input-strong', hex: '#71717A' },
  { name: 'accent-blue', cssVar: '--tok-primary', hex: '#2563EB' },
  { name: 'accent-primary', cssVar: '--tok-primary-accent', hex: '#3B82F6' },
  { name: 'status-success', cssVar: '--tok-success', hex: '#10B981' },
  { name: 'status-warning', cssVar: '--tok-warning', hex: '#F59E0B' },
  { name: 'status-danger', cssVar: '--tok-destructive', hex: '#EF4444' },
];

/**
 * Dev-only `/__design-audit` component & token verification matrix (Phase 2B).
 * Lazy-loaded strictly under `import.meta.env.DEV` so zero bytes ship to production.
 */
export const DesignAuditPage: React.FC = () => {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [checkedA, setCheckedA] = useState(true);
  const [checkedB, setCheckedB] = useState(false);
  const [switchOn, setSwitchOn] = useState(true);
  const [switchOff, setSwitchOff] = useState(false);
  const [selectVal, setSelectVal] = useState('2');
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div
      data-theme={theme === 'light' ? 'light' : undefined}
      className="h-full w-full overflow-y-auto custom-scrollbar bg-bg-canvas text-text-primary p-8"
    >
      <main className="max-w-[1120px] mx-auto flex flex-col gap-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-divider pb-4">
          <div className="flex items-center gap-3">
            <RheowLogo variant="flow" size="md" />
            <div>
              <h1 className="text-[18px] font-semibold tracking-[-0.015em] text-text-primary">
                Rheow Design Audit Matrix
              </h1>
              <p className="text-[12px] text-text-muted">
                Mintify Bites Design System — Canonical Phase 2 Base Primitives &amp; Token Swatches
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="md"
            leftIcon={theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          >
            Mode: {theme === 'dark' ? 'Dark' : 'Light'}
          </Button>
        </div>

        {/* Section 1: Brand Logo & FileTypeBadge */}
        <section className="rheow-card p-5 flex flex-col gap-4">
          <h2 className="text-[14px] font-semibold text-text-primary">1. Brand Logo &amp; File Type Badges</h2>
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-3">
              <RheowLogo variant="flow" size="sm" />
              <RheowLogo variant="flow" size="md" />
              <RheowLogo variant="flow" size="lg" />
            </div>
            <div className="w-px h-8 bg-border-divider" />
            <div className="flex items-center gap-2">
              {ALL_CATEGORIES.map((cat) => (
                <FileTypeBadge key={`row-${cat}`} category={cat} size="row" />
              ))}
            </div>
            <div className="w-px h-8 bg-border-divider" />
            <div className="flex items-center gap-2">
              {ALL_CATEGORIES.map((cat) => (
                <FileTypeBadge key={`modal-${cat}`} category={cat} size="modal" />
              ))}
            </div>
            <div className="w-px h-8 bg-border-divider" />
            <div className="flex items-center gap-2">
              {ALL_CATEGORIES.map((cat) => (
                <FileTypeBadge key={`hero-${cat}`} category={cat} size="hero" />
              ))}
            </div>
          </div>
        </section>

        {/* Section 2: Buttons */}
        <section className="rheow-card p-5 flex flex-col gap-4">
          <h2 className="text-[14px] font-semibold text-text-primary">2. Buttons (Variants, Sizes &amp; States)</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="md" leftIcon={<Plus size={13} strokeWidth={2} />}>
              Add Download
            </Button>
            <Button variant="primary" size="md" disabled leftIcon={<Download size={13} />}>
              Primary Disabled
            </Button>
            <Button variant="primary" size="md" loading>
              Probing
            </Button>
            <Button variant="secondary" size="md" leftIcon={<Pause size={13} />}>
              Pause All
            </Button>
            <Button variant="ghost" size="md" leftIcon={<ListPlus size={13} />}>
              Add Batch
            </Button>
            <Button variant="outline" size="md" leftIcon={<FolderOpen size={13} />}>
              Browse
            </Button>
            <Button variant="danger" size="sm" leftIcon={<Trash2 size={12} />}>
              Delete
            </Button>
            <Button variant="icon" size="sm" aria-label="Pause row">
              <Pause size={13} />
            </Button>
            <Button variant="icon" size="md" aria-label="Pause hero">
              <Play size={13} />
            </Button>
            <Button variant="icon" size="md" aria-label="More actions">
              <MoreHorizontal size={13} />
            </Button>
          </div>
        </section>

        {/* Section 3: Status Badges */}
        <section className="rheow-card p-5 flex flex-col gap-4">
          <h2 className="text-[14px] font-semibold text-text-primary">3. Status Badges</h2>
          <div className="flex flex-wrap items-center gap-2">
            {ALL_STATUSES.map((st) => (
              <StatusBadge key={st} status={st} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['downloading', 'completed', 'paused', 'queued', 'error'] as const).map((st) => (
              <StatusBadge key={`dot-${st}`} status={st} showDot />
            ))}
          </div>
        </section>

        {/* Section 4: Form Controls (Checkbox, Switch, Select, ModalDialog) */}
        <section className="rheow-card p-5 flex flex-col gap-4">
          <h2 className="text-[14px] font-semibold text-text-primary">4. Controls &amp; Native Dialog</h2>
          <div className="flex flex-wrap items-center gap-6">
            <Checkbox checked={checkedA} onChange={setCheckedA} label="Checked" />
            <Checkbox checked={false} indeterminate onChange={() => {}} label="Indeterminate" />
            <Checkbox checked={checkedB} onChange={setCheckedB} label="Unchecked" />
            <Checkbox checked={false} disabled onChange={() => {}} label="Disabled" />
            <div className="w-px h-6 bg-border-divider" />
            <div className="flex items-center gap-2">
              <Switch checked={switchOn} onChange={setSwitchOn} ariaLabel="Switch on" />
              <Switch checked={switchOff} onChange={setSwitchOff} ariaLabel="Switch off" />
              <Switch checked={true} disabled onChange={() => {}} ariaLabel="Switch disabled" />
            </div>
            <div className="w-px h-6 bg-border-divider" />
            <Select
              value={selectVal}
              onChange={setSelectVal}
              ariaLabel="Concurrency select"
              options={[
                { value: '1', label: '1 file' },
                { value: '2', label: '2 files' },
                { value: '4', label: '4 files' },
                { value: '8', label: '8 files' },
              ]}
            />
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Settings size={12} />}
              onClick={() => setModalOpen(true)}
            >
              Preview ModalDialog
            </Button>
          </div>
        </section>

        {/* Section 5: Token Swatches */}
        <section className="rheow-card p-5 flex flex-col gap-4">
          <h2 className="text-[14px] font-semibold text-text-primary">5. Semantic Token Swatches</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {TOKEN_SWATCHES.map((sw) => (
              <div
                key={sw.name}
                className="flex items-center gap-2.5 p-2 rounded-md bg-bg-canvas border border-border-default"
              >
                <span
                  className="w-7 h-7 rounded-sm border border-border-hover shrink-0"
                  style={{ backgroundColor: `var(${sw.cssVar})` }}
                />
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-text-primary truncate">{sw.name}</div>
                  <div className="font-mono text-[11px] text-text-muted">{sw.hex}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <ModalDialog isOpen={modalOpen} onClose={() => setModalOpen(false)} titleId="audit-modal-title">
        <ModalHeader
          title="Sample Glass Modal"
          titleId="audit-modal-title"
          icon={<RefreshCw size={14} strokeWidth={1.8} />}
          iconTone="blue"
          onClose={() => setModalOpen(false)}
        />
        <div className="p-[18px] text-[13px] text-text-secondary">
          Native top-layer &lt;dialog&gt; with Mintify Bites glass surface and Apple spring entrance.
        </div>
        <ModalFooter>
          <Button variant="ghost" size="md" onClick={() => setModalOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={() => setModalOpen(false)}>
            Confirm
          </Button>
        </ModalFooter>
      </ModalDialog>
    </div>
  );
};

export default DesignAuditPage;
