# Incremental sync

A managed profile caches the last confirmed remote collection in memory. Each poll sends its revision. An unchanged revision returns only a revision and a size budget. A write sends the encrypted clock, removed revision IDs and new immutable revisions when smaller than a snapshot. The relay checks membership and the expected revision on each request.

The relay stores a checkpoint and at most 32 changes totaling at most 1 MiB of encoded ciphertext. A write that exceeds either bound replaces the checkpoint. Rotation also replaces it. A cold browser or a client missing the retained window downloads the checkpoint and replays all retained changes. Existing local edits still go through the normal version-vector merge. A stale write triggers a fresh read on retry.

The relay can observe change sizes and timing. It still reads the stored file on each poll. This optimization reduces network traffic. It does not eliminate polling or the local cost of comparing the collection.

## Reproduce

Run `node --test tests/incremental.test.js` with Node 22. The test uses a temporary relay and independent client caches. Counts include UTF-8 request and response JSON, excluding HTTP headers and transport overhead. Each synthetic note has a 128-character body. Idle means one warm poll. Edit includes the writer's poll and write. The old write size is calculated from the serialized edited snapshot, encryption overhead and base64 expansion. Receive measures one other warm profile fetching the change.

| Notes | Old idle | Idle | Old edit | Edit | Receive |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 28,229 | 275 | 55,982 | 976 | 777 |
| 10,000 | 2,873,433 | 275 | 5,746,394 | 984 | 785 |

Real transfers depend on note length, identifier sizes and the number of writers in the clock. Full checkpoints still incur the full collection cost.

## Change notifications

After sync, a managed client sends an authenticated watch request for the confirmed revision. The relay responds immediately if it changed, otherwise it holds the request for up to 20 seconds. Each response triggers a fresh revision check. The notification carries no note content. Up to 64 requests per chain may wait at once.

Saving locally, resuming a tab or coming online interrupts the wait. If the transport drops notifications, a 25-second deadline forces a recheck. Failed watches fall back to two-second polling for one minute. Transient sync failures use randomized exponential delays capped at 30 seconds. Legacy profiles continue polling. The table above measures individual polls and excludes watch traffic.
