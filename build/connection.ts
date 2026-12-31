/** Only these two public values reach the app. A secret key stops the build. */
export function connection(env: Record<string, string>, required: boolean) {
  const url = (env.TALESAURUS_SUPABASE_URL ?? '').replace(/\/$/, '');
  const key = env.TALESAURUS_SUPABASE_PUBLISHABLE_KEY ?? '';
  const valid = /^https:\/\/[a-z0-9.-]+$/.test(url) && key.startsWith('sb_publishable_');
  if ((url || key || required) && !valid)
    throw Error(
      'Set the Talesaurus HTTPS URL and a publishable key. Secret keys are never bundled.',
    );
  return { __SUPABASE_URL__: JSON.stringify(url), __SUPABASE_KEY__: JSON.stringify(key) };
}
