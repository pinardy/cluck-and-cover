// Hands the player a file the game made (a video of a replay). Where the game is shown inside
// claude.ai, files go through the page's downloads capability; anywhere else, a plain download.

type Downloads = { save(r: { filename: string; data: Blob }): Promise<unknown> };
type ClaudeHost = { use(name: string): Promise<unknown> };

let host: Promise<Downloads | null> | null = null;
function downloads(): Promise<Downloads | null> {
  const claude = (window as unknown as { claude?: ClaudeHost }).claude;
  if (!claude?.use) return Promise.resolve(null);
  return (host ??= claude.use("downloads").then((d) => (d as Downloads | null) ?? null, () => null));
}

/** Saves the file. Resolves false if the player said no or it could not be saved. */
export async function saveFile(filename: string, data: Blob): Promise<boolean> {
  const d = await downloads();
  if (d) {
    try {
      await d.save({ filename, data });
      return true;
    } catch {
      return false;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}

// Ask early, so the answer is ready by the time a video is done.
if (typeof window !== "undefined") void downloads();
