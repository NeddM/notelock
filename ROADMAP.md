# Tiznal roadmap

The [web alpha](https://github.com/NeddM/tiznal/releases/tag/v0.7.1) supports offline Markdown editing and encrypted sync between browser profiles. New chains support approved invitations and device revocation. Local encryption is opt-in. See [security limitations](SECURITY.md).

## Start here

The active milestone is **v0.7.2**. Physical-device testing of private sync remains open. The [interactive idea map](#planned-exploration--interactive-idea-map) is part of this milestone built on the wiki links introduced in 0.5.0.

- [First contributions](https://github.com/NeddM/tiznal/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) are small, independently testable changes.
- [Help wanted](https://github.com/NeddM/tiznal/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22) highlights work that benefits from community input.
- [Milestones](https://github.com/NeddM/tiznal/milestones) track progress. Later versions describe proposed scope, with no fixed dates. Desktop and mobile work follow the web milestones.

## Release plan

### [v0.3.0 · Engineering foundations](https://github.com/NeddM/tiznal/milestone/1)

Make changes safe to review while keeping existing browser profiles and encrypted snapshots compatible.

- [#1 Add ESLint and Prettier checks to CI](https://github.com/NeddM/tiznal/issues/1)
- [#2 Protect alpha compatibility with synthetic regression fixtures](https://github.com/NeddM/tiznal/issues/2)
- [#3 Introduce strict TypeScript for the note model](https://github.com/NeddM/tiznal/issues/3)
- [#4 Separate editor state from persistence and transport](https://github.com/NeddM/tiznal/issues/4)
- [#5 Use English throughout the app and documentation](https://github.com/NeddM/tiznal/issues/5)
- [#6 Document keyboard shortcuts in the user guide](https://github.com/NeddM/tiznal/issues/6)
- [#7 Give compact toolbar controls accessible names](https://github.com/NeddM/tiznal/issues/7)
- [#37 Import Markdown folders from Obsidian, Joplin and other editors](https://github.com/NeddM/tiznal/issues/37)

### [v0.4.0 · Recoverable storage](https://github.com/NeddM/tiznal/milestone/2)

Migrate existing notes without loss and prove recovery from deletion, corruption and failed imports.

- [#8 Add versioned IndexedDB storage and a reversible migration](https://github.com/NeddM/tiznal/issues/8)
- [#9 Export and restore a portable Markdown collection](https://github.com/NeddM/tiznal/issues/9)
- [#10 Move deleted notes to recoverable trash](https://github.com/NeddM/tiznal/issues/10)
- [#11 Keep revision history and restore a previous version](https://github.com/NeddM/tiznal/issues/11)
- [#12 Compare and resolve concurrent versions side by side](https://github.com/NeddM/tiznal/issues/12)
- [#13 Design automatic backups with a restore drill](https://github.com/NeddM/tiznal/issues/13)

### [v0.5.0 · Writing and organization](https://github.com/NeddM/tiznal/milestone/3)

Make larger collections navigable and Markdown editing accessible without sacrificing portability.

- [#14 Organize notes with nested folders and tags](https://github.com/NeddM/tiznal/issues/14)
- [#15 Add favorites and pinned notes to the sidebar](https://github.com/NeddM/tiznal/issues/15)
- [#16 Resolve wiki links and show backlinks](https://github.com/NeddM/tiznal/issues/16)
- [#17 Prototype live Markdown editing behind a preference](https://github.com/NeddM/tiznal/issues/17)

### [v0.6.0 · Device security](https://github.com/NeddM/tiznal/milestone/4)

Review trust boundaries and test recovery, pairing and revocation before expanding network access.

- [#18 Document the threat model and recovery guarantees](https://github.com/NeddM/tiznal/issues/18)
- [#19 Add an opt-in encrypted local vault](https://github.com/NeddM/tiznal/issues/19)
- [#20 Pair individual devices with expiring invitations](https://github.com/NeddM/tiznal/issues/20)
- [#21 Support device revocation and key rotation](https://github.com/NeddM/tiznal/issues/21)

### [v0.7.0 · Efficient self-hosted sync](https://github.com/NeddM/tiznal/milestone/5)

Prove authenticated incremental sync on a private deployment under intermittent connectivity.

- [#22 Sync incremental updates and measure transfer cost](https://github.com/NeddM/tiznal/issues/22)
- [#23 Add authenticated self-hosting for Podman and Docker](https://github.com/NeddM/tiznal/issues/23)
- [#60 Verify browser sync over private HTTPS](https://github.com/NeddM/tiznal/issues/60)
- [#24 Use change notifications with backoff and polling fallback](https://github.com/NeddM/tiznal/issues/24)

#### Follow-up work outside the release

- [#57 Validate two physical devices](https://github.com/NeddM/tiznal/issues/57)
- [#58 Specify standalone Relay compatibility](https://github.com/NeddM/tiznal/issues/58)

### [v0.7.1 · Private domains with Podman](https://github.com/NeddM/tiznal/milestone/9)

The [deployment guide](docs/podman-domain.md) covers canonical origins, Caddy, automatic TLS, configuration, authentication throttling and registration controls. [Alternative proxies](https://github.com/NeddM/tiznal/issues/95) and [public exposure review](https://github.com/NeddM/tiznal/issues/96) remain separate proposals.

### [v0.7.2 · Everyday use](https://github.com/NeddM/tiznal/milestone/10)

- [#61 Sync status and manual retry](https://github.com/NeddM/tiznal/issues/61)
- [#62 Camera pairing](https://github.com/NeddM/tiznal/issues/62)
- [#64 Add a keyboard command palette](https://github.com/NeddM/tiznal/issues/64)
- [#68 Autocomplete wiki links while typing](https://github.com/NeddM/tiznal/issues/68)
- [#74 Lock encrypted profiles after inactivity](https://github.com/NeddM/tiznal/issues/74)
- [#47 Interactive note graph](https://github.com/NeddM/tiznal/issues/47)

### [v0.8.0 · Desktop preview](https://github.com/NeddM/tiznal/milestone/6)

Validate a shared core and reproducible builds on Linux, macOS and Windows.

- [#25 Evaluate a desktop shell with a shared core](https://github.com/NeddM/tiznal/issues/25)
- [#26 Build desktop previews for Linux, macOS and Windows](https://github.com/NeddM/tiznal/issues/26)

### [v0.9.0 · Mobile and stabilization](https://github.com/NeddM/tiznal/milestone/7)

Evaluate mobile storage and offline behavior after the desktop core is stable.

- [#27 Validate Android and iOS lifecycle behavior](https://github.com/NeddM/tiznal/issues/27)
- [#28 Run long-lived cross-platform recovery scenarios](https://github.com/NeddM/tiznal/issues/28)

### [v1.0.0 · Stable release](https://github.com/NeddM/tiznal/milestone/8)

Require recovery evidence, independent security review and documented support boundaries before a stable release.

- [#29 Complete independent security review and remediation](https://github.com/NeddM/tiznal/issues/29)
- [#30 Verify stable release and recovery criteria](https://github.com/NeddM/tiznal/issues/30)

## Working agreement

Read the linked issue and its dependencies before starting. Comment with your proposed approach to avoid duplicate work. For design issues, agree on the trade-offs before implementing. Link the issue in your pull request and include evidence for each acceptance criterion.

Move unfinished work to a later milestone explicitly. Keep compatibility and recovery tests green before tagging a release. Report suspected security problems [privately](SECURITY.md).

See the [contribution guide](CONTRIBUTING.md) for local setup and test commands.

## Planned exploration — interactive idea map

[Track the note graph in #47](https://github.com/NeddM/tiznal/issues/47). This depends on [wiki links and backlinks](https://github.com/NeddM/tiznal/issues/16). No release date is assigned yet.

Each node represents a note. A line connects two notes when one links to the other. A global view will show the whole collection, while a local view will show the neighborhood of a selected idea. Selecting a node will open the note. Search, folder and tag filters, zoom, keyboard navigation and a list alternative will support exploration offline.

For example, the shared field observation below connects two projects in different folders.

```mermaid
graph LR
  A[Coastal survey] --> B[Heron sighting]
  C[Photography project] --> B
  B --> D[Migration patterns]
  C --> E[Lens tests]
```

## Community backlog

These proposals have no assigned release date.

- [#63 Migration assistance](https://github.com/NeddM/tiznal/issues/63)
- [#65 Create and reuse Markdown note templates](https://github.com/NeddM/tiznal/issues/65)
- [#66 Navigate daily notes with a calendar](https://github.com/NeddM/tiznal/issues/66)
- [#67 Support advanced local search filters and operators](https://github.com/NeddM/tiznal/issues/67)
- [#69 Open notes in multiple editor tabs](https://github.com/NeddM/tiznal/issues/69)
- [#70 Design an infinite canvas for notes and ideas](https://github.com/NeddM/tiznal/issues/70)
- [#71 Render Mermaid diagrams in Markdown previews](https://github.com/NeddM/tiznal/issues/71)
- [#72 Render inline and block mathematics offline](https://github.com/NeddM/tiznal/issues/72)
- [#73 Link to specific blocks within notes](https://github.com/NeddM/tiznal/issues/73)
- [#75 Evaluate WebAuthn for optional local vault unlock](https://github.com/NeddM/tiznal/issues/75)
- [#76 Provide encrypted portable backups](https://github.com/NeddM/tiznal/issues/76)
- [#77 Show a privacy-preserving device activity history](https://github.com/NeddM/tiznal/issues/77)
- [#79 Manage independent vaults in one browser profile](https://github.com/NeddM/tiznal/issues/79)
- [#80 Publish versioned Relay images to GitHub Container Registry](https://github.com/NeddM/tiznal/issues/80)
- [#81 Guide administrators through first-time installation](https://github.com/NeddM/tiznal/issues/81)
- [#82 Design a restricted Relay administration panel](https://github.com/NeddM/tiznal/issues/82)
- [#83 Monitor Relay storage and capacity](https://github.com/NeddM/tiznal/issues/83)
- [#84 Schedule and verify automated Relay backups](https://github.com/NeddM/tiznal/issues/84)
- [#85 Ship a Docker Compose deployment example](https://github.com/NeddM/tiznal/issues/85)
- [#86 Ship a Podman Quadlet deployment example](https://github.com/NeddM/tiznal/issues/86)
