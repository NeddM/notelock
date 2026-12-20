# Security

Only the latest alpha receives fixes. This prototype has not been independently audited. Do not use it for sensitive material or expose the server to the Internet.

## Report privately

[Open a private security advisory](https://github.com/NeddM/tiznal/security/advisories/new). Include the version, browser, impact and reproduction steps using synthetic data. Never include a real pairing code, notes, browser storage or server snapshots. Avoid public issues for suspected vulnerabilities.

## Trust boundaries

- On legacy chains, a browser generates 32 random bytes. Their SHA-256 digest identifies the chain. Web Crypto encrypts each snapshot with AES-GCM and a fresh random 12-byte IV.
- The legacy permanent code grants read and write access. Legacy chains cannot revoke individual devices. Managed chains rotate the collection key on revocation. Previously downloaded copies remain readable. Neither mode guarantees key recovery or protection against snapshot rollback.
- Without opt-in encryption, IndexedDB stores plaintext notes and local storage retains credentials and any pre-migration snapshot. Enabling encryption removes those legacy keys after the encrypted record commits. Anyone with access to an unlocked profile may read them. Clearing site data removes local access. Keep independent exports.
- The server can observe timing and sizes. It also delivers the JavaScript, so a compromised server can compromise the client. The loopback service has no user accounts, rate limiting or per-user quotas. New chains require device credentials and owner approval. Do not expose the service to the Internet.

See the [threat model and upgrade design](docs/threat-model.md) for proposed changes and recovery limits.

Private mode adds HTTPS and a shared gateway password. Use only a trusted private network. The gateway protects network access, while offline data and cached browser login sessions require separate protection. See [deployment and recovery](docs/self-hosting.md).
