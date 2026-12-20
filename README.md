# NoteLock

[![Tests](https://github.com/NeddM/notelock/actions/workflows/tests.yml/badge.svg)](https://github.com/NeddM/notelock/actions/workflows/tests.yml) · [Español](docs/README.es.md) · [Roadmap](ROADMAP.md) · [MIT](LICENSE)

Write Markdown offline and sync changes between browser profiles without creating an account. NoteLock saves edits in the browser and encrypts the collection before sending it to the local Node server. The interface is currently in Spanish.

**Experimental alpha.** Use sample notes while testing. Notes and the permanent sync code are stored in plaintext in your browser. Keep the server on loopback. Read the [security limitations](SECURITY.md) before pairing browsers.

![Light editor with a sample travel note](docs/editor.png)

## Run locally

Install Node.js 22 and Git, then run

```sh
git clone https://github.com/NeddM/notelock.git
cd notelock
npm ci
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). Keep the same host and port to access your browser's existing notes. Only one tab per profile can edit at a time.

## Pair two browsers

1. Write a sample note. Choose **Sincronización → Crear cadena**. Wait for **Sincronizado** and copy the code privately.
2. Open the same URL in another browser profile on this computer. Choose **Sincronización**, paste the code and select **Unirme y combinar notas**. This shares **all** local notes in that profile with the chain.
3. Edit either copy. Active pages check for updates every two seconds. To try offline editing, stop the server after the initial page load, edit the same note in both profiles and restart the server. Compare both versions before manually discarding either one.

## Writing

Search with Ctrl or Cmd + K. Use Ctrl or Cmd + B or I for bold or italic. Hide the sidebar to focus, switch themes with the moon button and choose **Vista previa** to render Markdown. The download button exports the current note as a .md file.

| Action | Shortcut | Focus requirement |
| --- | --- | --- |
| Search notes | `Ctrl+K` / `Cmd+K` | Anywhere (when no dialog is open) |
| Bold | `Ctrl+B` / `Cmd+B` | Note editor |
| Italic | `Ctrl+I` / `Cmd+I` | Note editor |
| Move from title to editor | `Enter` | Note title (outside preview) |

![Dark theme with rendered Markdown](docs/preview.png)

## How sync works

Each editing session tracks observed revisions with a version vector. Concurrent edits survive as separate versions. A deletion only replaces revisions the deleting profile has seen. The server checks the previous revision before accepting a write and keeps one encrypted snapshot per chain in the data directory. Clients retry after conflicting writes.

The entire collection travels on each fetch. Keep test collections below 4 MB and watch browser storage quotas. Export important work separately. Sync is not a backup.

The [SpiderNotes sync guarantees](https://github.com/MastMind/SpiderNotes/blob/main/SYNC_GUARANTEES.md) inspired the conflict handling. NoteLock uses an independent implementation with a local server.

[Contribute](CONTRIBUTING.md) · [Community guidelines](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md)
