# Backup design and recovery drill

## Decision for 0.4

Use explicit, user-initiated plaintext ZIP downloads. No background job writes notes to disk outside the profile or uploads them. Confirm the warning before each download. Store exports on media you control. A pairing code cannot recover overwritten server data.

| Destination | Consent and execution | Retention and disclosure | Failure signal |
| --- | --- | --- | --- |
| Downloaded ZIP (shipped) | Confirm each export. Browser chooses the save location. | User manages copies. Titles and Markdown are readable. | A download request does not prove a disk write. Check the file and test a restore. |
| IndexedDB (shipped) | Local autosave with revision history | Plaintext, shared browser quota. Clearing site data removes both. | Save failure blocks synchronization and warns before leaving. Older history can be evicted. |
| User-selected folder (proposal) | Explicit opt-in and directory selection on supporting browsers. Reconfirm after permission loss. | Encrypt on the client before writing. Retain seven daily and four weekly verified copies. | Show the last verified backup time and a persistent failure notice with a retry action. |
| Self-hosted destination (deferred) | Configure endpoint and credentials separately from note sync. | Require client encryption, version retention and an independent restore secret. | Detect authentication, quota and connectivity errors. Never advance the verified timestamp on failure. |

## Constraints on future automation

Browser timers can pause in background tabs. A closed browser cannot guarantee a scheduled backup. Offer a catch-up run when the app is opened, one verified run per day after edits, and a manual fallback on unsupported browsers. Do not silently downgrade to plaintext. Require a reviewed key-recovery plan and a successful recovery exercise before enabling automatic external writes.

Write a candidate under a fresh name, read it back, decrypt and validate before pruning any previous file. Restrict pruning to files created by the configured job. Stopping backups must not delete existing copies.

## Manual recovery drill

1. Use a disposable profile with no real chain. Create two notes with the same title, one containing Unicode and one empty. Include a slash in the title.
2. Select **Backup ZIP** and confirm the plaintext warning. Keep the unmodified original. Check that the ZIP contains manifest.json and numbered Markdown files.
3. In a separate empty profile, open Tiznal at the same URL. Choose **Restore ZIP** and confirm. Do not pair either profile.
4. Reload. Verify the count, titles, empty body and Unicode text. Confirm that the profile is still unpaired.
5. Modify one byte of a copy of the archive and try again. Expect rejection with the earlier collection unchanged.

Run `npm run build` then `node --test --test-name-pattern="restore a portable" tests/browser.test.js` with the browser setup described in [Contributing](../CONTRIBUTING.md). The automated drill uses synthetic notes and temporary browser contexts. It does not certify durability of a particular disk or provider.

## Boundaries

ZIP v1 contains active title and body pairs only. It excludes pairing secrets, history, trash, clocks and device identity. Restore creates new identities and appends notes. Use an empty target to avoid duplicates. Restore checks the original ZIP layout and rejects modified or repacked files. This is a corruption check, not proof of authorship. Restore only trusted archives. The normal 4 MB serialized collection limit applies. For larger collections, extract the Markdown and import smaller selections.
