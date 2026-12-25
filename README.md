# Tiznal

[![Tests](https://github.com/NeddM/tiznal/actions/workflows/tests.yml/badge.svg)](https://github.com/NeddM/tiznal/actions/workflows/tests.yml) · [Roadmap](ROADMAP.md) · [MIT](LICENSE)

Write Markdown offline and sync changes between browser profiles without creating an account. Tiznal saves edits in the browser and encrypts the collection before sending it to the local Node server.

**Experimental alpha.** Use sample notes while testing. Local storage is plaintext unless you opt into profile encryption. Keep the default server on loopback. For two devices on a trusted network, see the experimental [private HTTPS deployment](docs/self-hosting.md). Read the [security limitations](SECURITY.md) before pairing browsers.

![Light editor with a sample travel note](docs/editor.png)

## Podman and a custom domain

Follow the [private HTTPS quickstart](docs/podman-domain.md) to deploy Tiznal and Caddy in one pod. Start with internal certificates or configure Let’s Encrypt with HTTP-01 validation.

## Run locally

Install Node.js 22 and Git, then run

```sh
git clone https://github.com/NeddM/tiznal.git
cd tiznal
npm ci
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). Keep the same host and port to access your browser's existing notes. Only one tab per profile can edit at a time.

## Pair two browsers

1. In the first profile choose **Sync → Create chain → Invite device**. Privately share the two-minute, single-use invitation. The owner manages membership.
2. In a separate profile on the same local server choose **Sync**, paste the invitation or use **Read QR image**, and select **Join and merge notes**. Keep the dialog open. Compare all fingerprint groups on both screens. Only the owner should press **Approve matching device**, and only if the codes match. Approval shares **all** local notes in the joining profile with the chain.
3. Edit either copy. Managed profiles wait for change notifications and recheck when the tab resumes. Legacy profiles and fallback mode poll every two seconds. To try offline editing, stop the server after the initial page load, edit the same note in both profiles and restart the server. Choose **Compare conflicting versions** to review and combine both drafts.

Use **Cancel invitation** to withdraw a pending request. A server restart also expires pending requests. QR images are decoded locally. A profile counts as one device, even when two profiles share a computer.

### Moving from permanent codes

In a managed chain, open **Sync** on the owner profile. Identify a device by its fingerprint and choose **Revoke** to remove it and rotate the collection key. **Rotate key** alone keeps all members. Other authorized profiles can reconnect after working offline. Revocation cannot erase earlier copies. Disconnecting the owner loses management access.

Old chains continue to sync for existing members. Do not share an old code. Back up each profile, confirm all are synced, then disconnect each profile through **Sync**. Create a new chain in one trusted profile and pair the others individually. Disconnecting retains local notes. It does not erase the old server snapshot or invalidate old codes. Do not resume work on the legacy chain.

## Import notes

Choose **Import** in the sidebar. Use **Choose files** for UTF-8 Markdown files (.md or .markdown), or **Choose folder** for a directory including its subfolders.

- **Obsidian** — select the vault folder. Tiznal skips dot-prefixed folders such as .obsidian.
- **Joplin** — export the notes as Markdown and select the exported folder. JEX archives and live databases are unsupported.
- **Other editors** — select Markdown files or an extracted Markdown export. Do not select unrelated private folders.

Review the counts and first 20 titles. Choose **Cancel** to discard the selection or **Import notes** to save the batch locally. If paired, the notes also sync to the chain. Start with a small sample and keep your originals.

Subfolders become part of the title, as in *Work / Guide*. Identical title and text pairs are skipped. Different text under the same title gets a numbered copy. Front matter and wiki links remain text. Attachments, plugin behavior and link resolution are outside this importer. Dot-prefixed paths and other file extensions are skipped. Keep the entire serialized collection below 4 MB. A failed batch leaves the previous collection intact.

## Writing

Choose **Live preview** in the footer to render Markdown while you type. Source and preview sit side by side on wide screens and stack on small screens. Toggle it off for plain text or use **Preview** to read the rendered note alone. The live setting stays in this browser. Tables, fenced code and wiki links work offline. Raw HTML is sanitized in the preview.

Open **Commands** with Ctrl or Cmd + K. Type part of an action name, move with the arrow keys and press Enter to run it. Escape returns to the previous field. Search notes directly with Ctrl or Cmd + Shift + F. Use Ctrl or Cmd + B or I for bold or italic. Hide the sidebar to focus, switch themes with the moon button and choose **Preview** to render Markdown. The download button exports the current note as a .md file.

| Action | Shortcut | Focus requirement |
| --- | --- | --- |
| Command palette | `Ctrl+K` / `Cmd+K` | Outside dialogs |
| Search notes | `Ctrl+Shift+F` / `Cmd+Shift+F` | Anywhere (when no dialog is open) |
| Bold | `Ctrl+B` / `Cmd+B` | Note editor |
| Italic | `Ctrl+I` / `Cmd+I` | Note editor |
| Move from title to editor | `Enter` | Note title (outside preview) |

![Dark theme with rendered Markdown](docs/preview.png)

## How sync works

Each editing session tracks observed revisions with a version vector. Concurrent edits survive as separate versions. A deletion only replaces revisions the deleting profile has seen. The server checks the previous revision before accepting a write and keeps an encrypted checkpoint and up to 32 encrypted changes per managed chain. Legacy chains still transfer full snapshots. Clients retry after conflicting writes.

Update the server and reload every paired profile before editing. A 0.6 client cannot read a managed chain with pending incremental changes. Managed updates support up to 4,800,000 bytes of serialized collection data. See [transfer measurements and recovery](docs/incremental.md).

The entire collection travels on each fetch. Keep test collections below 4 MB and watch browser storage quotas. Export important work separately. Sync is not a backup.

The [SpiderNotes sync guarantees](https://github.com/MastMind/SpiderNotes/blob/main/SYNC_GUARANTEES.md) inspired the conflict handling. Tiznal uses an independent implementation with a local server.

[Contribute](CONTRIBUTING.md) · [Community guidelines](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md)

## Upgrading from an earlier build

Keep the same host, port and profile. Save an independent copy of important text before upgrading. Close old tabs and reload twice if the offline cache serves the previous interface. The first launch verifies the IndexedDB snapshot and leaves the legacy data untouched. Older clients in this profile cannot see newer local changes. Do not switch back and forth.

## Portable backups

[Backup design and step-by-step recovery drill](docs/backups.md)

Select **Backup ZIP** to download active notes and conflict versions as **unencrypted** Markdown files and a versioned manifest. Numbered paths keep duplicate or unsafe titles out of filenames. Keep the original ZIP unchanged. Extract a separate copy for use with other editors.

Use **Restore ZIP** with the untouched archive in an empty profile. Restoration adds new copies, including duplicate titles, and never replaces existing notes. Pairing credentials, local history and trash are excluded. Check the note count and content before retiring the source. Keep a separate backup before clearing site data.

## Trash

Removing a note from a chain hides it on connected browsers. Each updated profile that observes the removal keeps its own trash copy until explicitly purged or site data is cleared. Trash uses local storage space and does not travel to new devices. Restore creates a new note that syncs normally. Permanent removal applies only to that trash copy. It cannot erase other devices, old exports or migration snapshots. An independent offline edit survives deletion.

## Local version history

Choose **History** to inspect and restore prior revisions of the current note. Each saved edit can create a revision, including individual keystrokes. Restoring creates a fresh revision that syncs. Previous versions remain local, up to 30 per note and 8 MB overall. Older entries may be discarded, and the browser may drop history to save the current collection if space runs out. History is not an independent backup.

## Resolve conflicting edits

Select a version in the sidebar and choose **Compare conflicting versions**. Review the two originals and edit the proposed title and text. Cancel leaves both untouched. Confirm **Replace both versions** to sync the combined revision. A third branch remains available for separate review. If either original has changed, copy your draft before reopening the comparison.

## Organize notes

Choose **Folder & tags** above the title. Enter a path such as `Research/Birds` and comma-separated tags. A blank path moves the note to the root. Select the whole-folder option to rename a populated folder or move it and its descendants to an unused path. Empty folders disappear. The sidebar combines full-text search, a folder including its descendants and a tag filter. Metadata follows each note revision through sync and ZIP restoration. Upgrade all paired clients before editing organized notes, since older editors can drop metadata.

Use the star above the title to mark a favorite and the sidebar star to show favorites only. The pin keeps a matching note at the top in either sort mode. Both buttons work with Tab and Space or Enter. Search and filters also apply to pinned notes. Flags sync and survive backup and trash restoration.

## Link ideas

Type `[[Title]]` or `[[Title|label]]`. Open **Links** below the editor or click a resolved link in Preview. Backlinks list the notes that refer to the current title. Titles are matched without regard to case. If several notes match, inspect the candidates in Links. Missing titles remain visible. Renaming a target does not rewrite other notes. Update the Markdown link to match the new title. Fenced and inline code examples are excluded from the index.

## Optional profile encryption

First test a private backup in a separate profile. Select **Encrypt** in the footer and enter a long, unique passphrase twice. The app reloads locked. Use **Lock** when you leave your device. Each browser needs its own setup. There is no password reset. An independent ZIP can restore active notes, but not device credentials or history.

The local vault covers the collection, trash, history and sync credential. It does not erase older disk blocks, downloaded files, the clipboard or other browser profiles. ZIPs remain plaintext. Read the [threat model](docs/threat-model.md) before use.

### Advanced local search

Press Ctrl/Cmd + Shift + F or open **Search tips** in the sidebar. Search runs locally, including offline. All terms must match, in any order, ignoring case. Sidebar filters remain active. **Clear filters** resets the query, folder, tag and favorites filter together.

| Query | Matches |
| --- | --- |
| `weekly budget` | Both words anywhere in the title or body |
| `"weekly plan" -draft` | A contiguous phrase without the excluded term |
| `title:meeting tag:work -tag:done` | Title containing meeting, exact work tag, no done tag |
| `folder:"Team A" tag:"New York"` | Team A and its subfolders with the specified tag |

Use straight double quotes. Search for a literal operator with `"tag:work"`, a leading minus with `\-draft`, a quote with `\"` and a backslash with `\\`. Unknown prefixes are ordinary text. An unfinished quote, empty phrase or missing filter value such as `tag:` shows a hint until corrected. Run `node --test tests/search.test.js` for the 10,000-note filter benchmark, excluding rendering.

### Check sync progress

Open **Sync** in a paired profile to see the last confirmed sync in this session. A local save can still be waiting for the server. **Retry now** runs the normal merge immediately, preserving pending edits. If access is denied, check membership with the chain owner before reconnecting. The confirmation time resets on reload or disconnect and is never written to browser storage. Confirmation means the server accepted or already had the current state. Other devices may still be offline.

### Scan an invitation

In an unpaired profile, open **Sync → Scan with camera** and allow camera access. Point the camera at the owner's QR code. Tiznal reads frames locally and stops the camera when it finds an invitation. Select **Join and merge notes** and compare fingerprints before approval. Scanning alone does not join a chain. **Stop camera**, closing the dialog or hiding the tab stops capture. If the camera is unavailable, paste the invitation or use **Read QR image**. Ask for a new invitation if the previous one expired.

### Complete wiki links

Type `[[` in the Markdown editor to see up to eight local titles. Keep typing to filter. Use ↑ and ↓ then Enter, or click a suggestion. Escape dismisses the list without changing the text. Suggestions work offline and show the folder next to the title.

Unique titles use `[[Title]]`. Duplicate titles use a path such as `[[/Projects/Title]]` when possible. Exact note titles take precedence over paths. If a target is still ambiguous, choose from the Links panel. Moving or renaming a target can break a path link. Existing links are not rewritten.
