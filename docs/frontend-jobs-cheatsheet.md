# Frontend jobs — quick reference (cheatsheet)

How to run git commands (and other backend "jobs") from the frontend, and consume
their output. For the full model and rationale, see `docs/streaming-jobs.md`.

## In one paragraph

Every entry point returns a **job handle** — one uniform object, whether the job is
sync or streamed, text or binary. The handle has a completion promise, a
subscription for live snapshots, and a small set of **data sinks**. Sinks return
plain data (string / `Uint8Array` / async iterator) — never a Vue object and never
a DOM `<a>` tag. Triggering a browser download is a separate helper.

- **Input:** a command array — `['git', 'status']`, `['git', 'cat-file', 'blob', spec]` —
  plus optional flags (`is_binary`, chunk sizes, `read_convention`, …).
- **Output:** a **job handle**:

| Member | Meaning |
| --- | --- |
| `handle.promise` | resolves when the job reaches `done`; rejects on error |
| `handle.promiseDownloadLinkReady` | resolves when the stream URL is known (not done) |
| `handle.subscribe(fn)` | `fn(snapshot)` on every poll; returns an unsubscribe fn |
| `handle.terminate()` | `DELETE /command/{id}` |
| `handle.getDownloadUrl(name)` | the stream URL |
| `handle.stream()` | async iterator of chunks (text lines, or `Uint8Array` when binary) |
| `handle.toBytes(name?)` | drain fully → `Uint8Array` (awaits done) |
| `handle.toText(name?)` | drain fully → `string`, UTF-8 decoded (awaits done) |
| `handle.pipe(dest)` | attach the next pipe participant → `{ job_id, … }` |
| `handle.join({inputs, processor, args})` | multi-input participant → `{ job_id, … }` |
| `handle.sendInput(input)` | one stdin request to a batch job → `{ job_id, … }` |

### Entry points (`repoActions`)

| Entry point | Mode | Resolves with |
| --- | --- | --- |
| `executeGitCommand(args)` | sync — **awaits completion internally** | final handle (read `stdout`/`stderr`/`exit_code`) |
| `executeGitAsyncCommand(args, {is_binary})` | interactive / streamed | live handle |
| `executeGitBinaryCommand(args)` | interactive + binary | live handle |
| `executeGitBatchCommand(args, {read_convention})` | batch stdin loop | live parent handle |
| `attachToRunningCommand(job_id, opts)` | adopt an existing job | live handle |

> **Golden rule** for streamed jobs: **start draining before you await
> completion** — otherwise the producer fills its OS pipe buffer and deadlocks.
> The sinks (`stream`/`toBytes`/`toText`/`pipe`) encode this: they await
> `promiseDownloadLinkReady` (not completion) before fetching.

`repoActions` is the app-wide action object (a component prop, or from
`getAppSetupExports()` in feature modules).

---

## 1. Sync, text — one final result

The common case: a quick text command where you only care about the final output.
`executeGitCommand` already awaits completion, so `stdout`/`stderr`/`exit_code` are
final when it resolves.

```js
const job = await repoActions.executeGitCommand(['git', 'ls-tree', '-r', '--name-only', hash]);
if (job.exit_code !== 0 || job.stderr)
  throw new Error(`ls-tree failed (${job.exit_code}): ${job.stderr}`);
const files = job.stdout.split('\n').filter(Boolean);
```

## 2. Streamed text — process output as it arrives

Use `executeGitAsyncCommand` + `stream()` when output should be handled
incrementally (it yields one text line per chunk).

```js
const job = await repoActions.executeGitAsyncCommand(['git', 'gc']);
for await (const line of job.stream()) {
  renderLine(line);              // runs as each line arrives
}
await job.promise;               // then read job.stderr / job.exit_code
```

## 3. Binary stream — decode to text (one final result)

Raw bytes that are really text (`git status --porcelain=v2 -z`,
`git diff --raw -z --stat`): stream the bytes and decode.

```js
const job = await repoActions.executeGitBinaryCommand(['git', 'status', '--porcelain=v2', '-z']);
const text = await job.toText(); // drains fully + awaits done + UTF-8 decodes
```

## 4. Binary — byte-accurate result

When you need exact bytes (a blob, an archive).

```js
const job = await repoActions.executeGitBinaryCommand(['git', 'cat-file', 'blob', spec]);
const bytes = await job.toBytes(); // Uint8Array
```

## 5. Auto-update a UI from live snapshots (`subscribe`)

Mirror discrete status fields (stderr, exit_code) as they change, without draining
stdout. `subscribe` fires with the latest snapshot on every poll and returns an
unsubscribe fn — call it when done so each invocation doesn't leak a listener.

```js
const job = await repoActions.executeGitAsyncCommand(['git', 'gc'], { stderr_chunk_size: 12 });
const unsubscribe = job.subscribe(snapshot => {
  outputs.stderr    = snapshot.stderr;
  outputs.exit_code = snapshot.exit_code;
});
// ... drain stdout separately via job.stream() ...
await job.promise;
unsubscribe();
```

## 6. Chain two commands (pipe)

Attach a downstream participant with `pipe()`, adopt it, then drain the last stage.

```js
const producer = await repoActions.executeGitBinaryCommand(['git', 'cat-file', 'blob', spec]);
const pipeDict = await producer.pipe(['textconv', '--filename', filename]); // PUT → { job_id }
const consumer = await repoActions.attachToRunningCommand(pipeDict.job_id, {
  parentJobId: producer.job_id, is_binary: true, is_interactive: true,
});
const text = await consumer.toText(filename); // drains the last stage
await producer.promise;                        // ensure the producer finished cleanly
```

## 7. Attach to an existing command

Adopt a job whose id you already know (a pipe participant, a batch child, …) under
the same handle contract.

```js
const child = await repoActions.attachToRunningCommand(childJobId, { parentJobId: parent.job_id });
const text  = await child.toText();
```

## 8. Trigger a browser download (fully streamed)

Let the browser download straight from the backend stream — no frontend buffering.

```js
import { triggerDownload } from '@/common_defs/helper_functions.js';

const job = await repoActions.executeGitBinaryCommand(['cat', filepath]);
await job.promiseDownloadLinkReady;
triggerDownload(job.getDownloadUrl(filename), filename);
```

## 9. Batch (long-lived stdin) commands

A process that answers many requests, one framed response each (e.g.
`git cat-file --batch`). `sendInput` returns a child job to attach to.

```js
const parent = await repoActions.executeGitBatchCommand(['git', 'cat-file', '--batch']);
const childDict = await parent.sendInput(spec);           // { job_id, … }
const child = await repoActions.attachToRunningCommand(childDict.job_id, { parentJobId: parent.job_id });
const bytes = await child.toBytes();
```

## 10. Multi-input join (two streams → one participant)

Feed several producers into one participant (the backend `diff`).

```js
const left  = await repoActions.executeGitBinaryCommand(['git', 'cat-file', 'blob', leftSpec]);
const right = await repoActions.executeGitBinaryCommand(['git', 'cat-file', 'blob', rightSpec]);
const joinDict = await left.join({ inputs: [left.job_id, right.job_id], processor: 'diff', args: [] });
const diff = await repoActions.attachToRunningCommand(joinDict.job_id);
const text = await diff.toText();
```

## 11. Terminate a running job

```js
await job.terminate();
```

---

### Legacy names (superseded)

`subscribeUpdates` (→ `subscribe`), `getData` (→ `stream`), `downloadFullStdout`
(→ `toBytes`), `configureStdoutReaderPipe` (→ `pipe`), `terminateJob` (→ `terminate`).
Still present for older call sites; prefer the new names above.
