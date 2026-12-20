# Changelog

## v0.7.1

- Deploy Caddy and Tiznal in a Podman pod with a custom HTTPS origin and persistent certificate state.
- Configure internal certificates or Let's Encrypt HTTP-01. Limit failed logins and optionally close chain creation.
- Retain direct TLS and loopback workflows.

## v0.7.0

- Transfer encrypted changes between managed profiles and recover from a checkpoint after missed updates.
- Serve a private HTTPS origin on Docker or Podman. Test two isolated browser profiles against both runtimes.
- Wait for change notifications with periodic revision checks, bounded retries and polling fallback.
- Update all managed profiles together. Back up before changing origins. Physical-device verification is pending.

## v0.6.0

- Encrypt a browser profile with a passphrase and unlock it offline. Keep independent backups. ZIP exports remain plaintext.
- Pair profiles using short-lived invitations, QR images and owner approval.
- Rotate collection keys and revoke individual profiles on new chains. Existing shared-code chains require manual migration.
- Document the threat model, recovery limits and loopback deployment boundary.

## v0.5.0

- Organize notes with nested folders, tags, favorites and pins. Include note metadata in ZIP backups.
- Navigate wiki links and backlinks. Review duplicate titles before opening a note.
- Enable an optional live Markdown preview with table and code rendering.

Update every paired profile before editing organized notes. Older editors can omit the new fields.

## v0.4.0

- Migrate the current collection to IndexedDB while retaining the legacy snapshot.
- Export plaintext Markdown ZIPs and restore them into a clean profile.
- Recover local deletions, restore previous revisions and compare conflicting edits.
- Document backup destinations and the [recovery drill](docs/backups.md).

## v0.3.0

- Separate persistence and transport from the editor. Keep failed saves visible even if earlier requests finish.

- Import Markdown files and folders with a preview, duplicate detection and collision-safe titles.
- Use English throughout the interface and guides, including accessible toolbar names.
- Compile the shared note model with strict TypeScript before startup and testing.

The project is now Tiznal. Existing browser profiles and sync chains continue to work at the same origin.

## v0.2.0-alpha

First public web alpha. Includes local Markdown editing, preview, export, search, light and dark themes, offline loading and encrypted snapshot sync. Concurrent edits remain visible as separate versions.

Use test data only. Local notes and pairing codes are unencrypted. The server is intended for loopback use. See [Security](SECURITY.md).
