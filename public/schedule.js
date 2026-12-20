// One outstanding wait per profile. A local save or resumed tab supersedes it.
export function scheduleSync({
  chain,
  blocked,
  sync,
  watch,
  random = Math.random,
}) {
  let timer,
    request,
    generation = 0,
    failures = 0,
    unsupportedUntil = 0;
  const later = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(run, ms);
  };
  function wake(delay = 0) {
    generation++;
    request?.abort();
    later(delay);
  }
  async function run() {
    const code = chain();
    if (!code) return later(2000);
    if (blocked()) return later(400);
    const id = ++generation;
    const result = await sync();
    if (id !== generation) return;
    if (result === "retry") {
      const max = Math.min(30000, 2000 * 2 ** Math.min(5, failures++));
      return later(max * (0.5 + random() / 2));
    }
    failures = 0;
    if (
      result !== "synced" ||
      code !== chain() ||
      !code.startsWith("{") ||
      Date.now() < unsupportedUntil
    )
      return later(2000);
    const active = (request = new AbortController());
    const timeout = setTimeout(() => active.abort(), 25000);
    try {
      await watch(code, request.signal);
      if (id === generation) later(100);
    } catch {
      if (id === generation) {
        unsupportedUntil = Date.now() + 60000;
        later(2000);
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  wake();
  return wake;
}
