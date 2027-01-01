/** Links to private media expire. Whoever still holds an old one can ask for the current one here. */
type Renew = (old: string) => Promise<string>;
let renew: Renew | null = null;

/** Returns a function that takes this source away again. */
export function renewWith(fn: Renew): () => void {
  renew = fn;
  return () => {
    if (renew === fn) renew = null;
  };
}

/** Waits for a renewal that is due. Gives back the same link when there is no newer one. */
export async function currentLink(old: string): Promise<string> {
  try {
    return (await renew?.(old)) ?? old;
  } catch {
    return old;
  }
}
