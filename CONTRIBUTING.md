# Contributing to Tiznal

Follow the [setup guide](README.md#run-locally) in your fork. Start a branch from main. Discuss changes to the sync protocol or storage format in an issue before implementation.

## Tests

Run `npm run build` first, then `node --test tests/model.test.js` for the merge model. Run `npm test` for the complete suite with Brave on macOS, or point BROWSER_PATH to a Chromium-compatible executable. For example, on Linux run

```sh
BROWSER_PATH="$(command -v google-chrome)" npm test
```

The browser test starts an isolated server on port 14173 with temporary storage. Add regression tests for merge changes, including offline edits and deletion. Check both themes for interface changes.

## Code map

- public/app.js handles the editor and tab lock. public/controller.js coordinates edits, persistence and sync.
- src/model.ts persists and merges revisions. Preserve the existing local storage keys.
- public/sync.js handles Web Crypto and conditional HTTP requests.
- server.js lists the files served to the browser. Add new browser modules there and in public/sw.js. Bump the service worker cache name when assets change.

Describe the user impact, tests and compatibility in your pull request. Use fictional notes in screenshots. Contributions are licensed under the [MIT license](LICENSE). Follow the [community guidelines](CODE_OF_CONDUCT.md).

## Find work

Start with the [roadmap](ROADMAP.md) and check the issue's milestone and dependencies. The **good first issue** label marks small tasks suitable for a first contribution. **Help wanted** invites collaboration on larger tasks. For **design** issues, share a proposal and discuss alternatives before writing production code.

Comment on an issue before starting to avoid overlapping work. Link your pull request with `Closes #123` when it addresses the entire issue, or `Refs #123` for a partial change. Include test results for each relevant acceptance criterion.

## JavaScript quality checks

After `npm ci`, run `npm run lint` and `npm run format:check` before `npm test`. Use `npm run format` to apply Prettier locally and review the diff before committing. CI runs both checks on pushes and pull requests. ESLint uses separate globals for browser modules, the service worker and Node.js.

## TypeScript model

Edit `src/model.ts`. Both `npm start` and `npm test` compile it to the ignored browser module `public/model.js`. Run `npm run typecheck` to check types without emitting files. After changing the model, rebuild and bump the service worker cache version before testing offline updates.

## Persistence

The first launch migrates the legacy collection to a versioned IndexedDB record, validates it and reads it back before enabling edits. Subsequent launches use IndexedDB. The original localStorage snapshot is retained for recovery and can become stale. Do not alternate between old and new builds on one origin. The pairing code stays in localStorage. Both stores start unencrypted. Opting in encrypts the record and removes redundant legacy storage keys.
