# Security

Only the latest alpha receives fixes. This prototype has not been independently audited. Do not use it for sensitive material or expose the server to the Internet.

## Report privately

[Open a private security advisory](https://github.com/NeddM/tiznal/security/advisories/new). Include the version, browser, impact and reproduction steps using synthetic data. Never include a real pairing code, notes, browser storage or server snapshots. Avoid public issues for suspected vulnerabilities.

## Trust boundaries

- A browser generates 32 random bytes. Their SHA-256 digest identifies the chain. Web Crypto encrypts each snapshot with AES-GCM and a fresh random 12-byte IV.
- The permanent code grants read and write access. There is no individual device revocation, key recovery or protection against restoration of older snapshots.
- Without opt-in encryption, IndexedDB stores plaintext notes and local storage retains credentials and any pre-migration snapshot. Enabling encryption removes those legacy keys after the encrypted record commits. Anyone with access to an unlocked profile may read them. Clearing site data removes local access. Keep independent exports.
- The server can observe timing and sizes. It also delivers the JavaScript, so a compromised server can compromise the client. The loopback service lacks user authentication, rate limiting and per-user quotas.

See the [threat model and upgrade design](docs/threat-model.md) for proposed changes and recovery limits.
