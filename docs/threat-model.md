# Trust boundaries and recovery

Design for the 0.6 web preview. These decisions are engineering assumptions, not an independent audit. See [current limitations](../SECURITY.md) before using a build.

## Assets and trust

| Boundary | Protection goal | Outside the guarantee |
| --- | --- | --- |
| Locked profile | Opt-in encryption of current notes, titles, folders, tags, trash, history and pairing material in IndexedDB. No persisted search index. | A short password can be guessed offline. Old disk blocks, OS backups, downloads, clipboard and browser form recovery can retain plaintext. |
| Unlocked tab | Keys and rendered notes are available to the running app. | A malicious extension, same-origin script, compromised build, local administrator or stolen unlocked session can read them. Reload to end the session. |
| Loopback relay | Only authorized device credentials can retrieve or replace a managed snapshot. A passive copy of relay files should not reveal note text. | The relay sees request timing, sizes, IP addresses, public keys, group and device identifiers, roles, membership and revisions. It can deny service, withhold updates or replay old data. |
| Code delivery | Trust the local machine and server to deliver authentic scripts and enforce membership. | An actively malicious server can replace JavaScript, lie about devices or subvert pairing. The loopback server must not be exposed publicly. |
| Paired profile | Members can read and write the shared collection. Only the owner approves devices and changes membership. | Members can copy, change, delete or disclose shared data. Revocation cannot recall copies or undo prior writes. A cloned profile is the same device. |

## Storage decision

Use browser Web Crypto, without a remote password service. A random salt and PBKDF2-HMAC-SHA-256 (600,000 iterations) derive a non-exportable AES-256-GCM key. Generate a fresh random 96-bit IV per write. Check version and authenticated decryption before opening an existing record. Never silently initialize an empty collection on failure. Parameters follow the [OWASP PBKDF2 guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2) and [Web Crypto IV guidance](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams).

Before opting in, export and test a private backup. Verify encryption by decrypting the candidate before replacing the record in a single transaction. A quota failure must leave the previous record intact. Remove redundant legacy plaintext keys only after commit and repeat cleanup after interruption. Never write the password to disk intentionally. Theme, layout and the presence and size of an encrypted vault are public. Locking reloads the document after saves finish. Do not promise memory erasure.

## Managed chains

Each profile generates a separate RSA-OAEP key pair and random bearer credential. Keep the private key and credential in the profile. The relay stores credential digests, public keys and an encrypted copy of the random collection key for each authorized device. The owner wraps the key for each public key. Snapshots use Web Crypto AES-GCM. Separate managed and legacy namespaces.

A short-lived high-entropy invitation is shared as text or QR. The recipient submits a public key and credential digest. Compare the public key fingerprint on both screens over a trusted channel before owner approval. Reject a second claim, cancellation, expiry, server restart or a changed fingerprint. Never put credentials in URLs. A leaked invitation can cause denial of service. A leaked device credential plus its private key grants that device's access.

## Revocation and offline edits

Before removing a profile, synchronize the owner and resolve outstanding edits where possible. Generate a new collection key, encrypt the current snapshot and wrap the new key for each remaining device. Commit the new snapshot, membership and key envelopes together against the current revision. Reject stale writes. Invalidate pending invitations. A remaining offline member retrieves its new envelope on reconnect and merges local edits normally. A revoked profile retains local work but cannot read or upload future revisions through the relay. Export its work separately for manual review. Rejoining requires fresh approval.

## Upgrade and loss

- Existing shared-code chains continue to use their old protocol. Upgrade all clients first. Back up, sync and explicitly leave the old chain, then create a managed chain from one trusted profile and pair others. Old snapshots and old codes remain valid for the old chain. Never resume writing new content there.
- Losing the owner does not grant another device administrative rights. Recover from an unlocked member or independent export and form a fresh chain. There is no password reset or server-side key escrow.
- A forgotten vault password makes that profile inaccessible. Restore an unchanged ZIP into a clean profile or pair a clean profile with an available owner. [Recovery drill](backups.md). ZIPs are plaintext and exclude credentials, trash and history.
- If the relay or browser bundle was compromised, move to a trusted installation before recovering. Treat every secret exposed while unlocked as compromised. No rollback detection, remote wiping or forward secrecy is claimed.

## Release checks

Exercise a failed migration, wrong password, offline unlock, clean-profile recovery, cancelled and expired invitations, duplicate claims, owner-only approval, rejected stale writes, revoked access and a remaining offline writer. Review again before any remote deployment.
