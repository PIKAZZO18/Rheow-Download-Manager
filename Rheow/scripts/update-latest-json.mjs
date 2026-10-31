import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { plainReleaseNotes } from '../src/utils/releaseNotes.ts';

const rawBody = `This maintenance release introduces instant auto-saving for the Download Scheduler, polishes dialog interfaces by removing clutter and redundant text, and fixes clean text rendering for in-app release notes.

### Changed

- Replaced the manual "Save Settings" button in the Download Scheduler view with automatic persistence: toggling the master switch immediately enables or disables the schedule, and all scheduling options save instantly with subtle inline feedback.
- Removed redundant schedule summary subtitle from the Download Scheduler header for a cleaner, high-focus layout.
- Removed redundant automatic save note from the Updates settings tab footer.
- Removed redundant URL extraction tip box from the Batch Add dialog.

### Fixed

- Purged leftovers from the batch test suite and showcase fixtures on startup so pre-populated test rows never remain in the downloads list.
- The uninstaller now completely removes %APPDATA%\\Rheow when you choose to delete your database and application data.
- Release notes in **Settings → Updates**, the update notice, and the **What's new** dialog now render as clean text. Cached notes from earlier builds no longer show a JSON wrapper, literal \\n escapes, or garbled characters.
`;

const notes = plainReleaseNotes(rawBody);

const res = await fetch('https://github.com/PIKAZZO18/Rheow-Download-Manager/releases/latest/download/latest.json');
if (!res.ok) {
  throw new Error(`Failed to fetch latest.json: ${res.status} ${res.statusText}`);
}
const json = await res.json();
json.notes = notes;

const outPath = path.join(os.tmpdir(), 'latest.json');
fs.writeFileSync(outPath, JSON.stringify(json, null, 2), 'utf8');
console.log(`Successfully generated ${outPath}`);
console.log('Notes preview:\n' + json.notes);
