/**
 * Saves a generated file. Inside a claude.ai artifact the page frame blocks
 * ordinary downloads, so the platform's downloads capability is used there;
 * anywhere else a normal link download works.
 */

interface DownloadsCapability {
  save(file: {filename: string; data: Blob}): Promise<unknown>;
}

interface ClaudeRuntime {
  use(name: string): Promise<unknown>;
}

export type Saver = (filename: string, data: Blob) => Promise<void>;

function linkDownload(filename: string, data: Blob): Promise<void> {
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
  return Promise.resolve();
}

function claudeRuntime(): ClaudeRuntime | undefined {
  return (globalThis as {claude?: ClaudeRuntime}).claude;
}

/** Resolves to a saver, or null when this page cannot save files at all. */
export async function findSaver(): Promise<Saver | null> {
  const runtime = claudeRuntime();
  if (!runtime) return linkDownload;
  const downloads = (await runtime
    .use('downloads')
    .catch(() => null)) as DownloadsCapability | null;
  if (!downloads) return null;
  return async (filename, data) => {
    await downloads.save({filename, data});
  };
}
