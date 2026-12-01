// Browser addresses for pictures, shared between components and freed once
// nobody shows them anymore. Keyed by a name of the picture (a photo's id)
// rather than by the Blob object: a fresh read from the database hands out new
// Blob objects for the same photo, and those must not cost a new address. A
// picture never changes under its name, so the first Blob seen is the picture.

interface Entry {
  url: string;
  users: number;
}

const entries = new Map<string, Entry>();
const RELEASE_DELAY_MS = 100; // a component that unmounts and mounts again keeps its address

export function urlFor(key: string, blob: Blob): string {
  let entry = entries.get(key);
  if (!entry) {
    entry = { url: URL.createObjectURL(blob), users: 0 };
    entries.set(key, entry);
  }
  return entry.url;
}

/** Counts a user of the picture's address; returns the function that lets go of it. */
export function holdUrl(key: string, blob: Blob): () => void {
  urlFor(key, blob);
  const entry = entries.get(key) as Entry;
  entry.users++;
  return () => {
    entry.users--;
    setTimeout(() => {
      if (entry.users === 0 && entries.get(key) === entry) {
        entries.delete(key);
        URL.revokeObjectURL(entry.url);
      }
    }, RELEASE_DELAY_MS);
  };
}
