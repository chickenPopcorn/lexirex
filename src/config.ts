declare const __SUPABASE_URL__: string;
declare const __SUPABASE_KEY__: string;

export const SITE = 'https://vocab.pollos.us';
export const MEDIA = 'https://talesaurus-media.rxie25.workers.dev';
export const url = __SUPABASE_URL__;
export const key = __SUPABASE_KEY__;
/** The offline preview answers for Supabase itself. Only a loopback page can use it. */
export const preview = import.meta.env.MODE === 'preview' && location.hostname === '127.0.0.1';
/** A signed-in local page reads the reviewer's own library from this computer. */
export const localLibrary = import.meta.env.MODE === 'google' && location.hostname === '127.0.0.1';
