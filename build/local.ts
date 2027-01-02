/** Loopback-only answers for `npm start`. Nothing here is part of the published app. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import type { Plugin } from 'vite';
import type { Grade } from '../src/library';
import type { Round } from '../src/practice';
import type { SyncRequest } from '../src/progress';
import { empty, finish, practice, sync, type Account } from './backend';

/** Kindergarten is always there. Another grade joins once its private file exists. */
const catalogOf = (grade: string) => `.private/v0-catalog${grade === 'K' ? '' : '-' + grade}.json`;
const GRADES = ['K', ...Array.from({ length: 12 }, (_, i) => String(i + 1))];
function grades(): Grade[] {
  return GRADES.filter((id) => existsSync(catalogOf(id))).map((id) => ({
    id,
    label: id === 'K' ? 'Kindergarten' : 'Grade ' + id,
    words: (JSON.parse(readFileSync(catalogOf(id), 'utf8')) as { deck: unknown[] }).deck.length,
  }));
}
const SAVED = '.private/preview';
const ACCOUNTS = [1, 2].map((n) => '00000000-0000-4000-8000-00000000000' + n);

async function body(req: IncomingMessage): Promise<unknown> {
  let text = '';
  for await (const part of req) {
    text += String(part);
    if (text.length > 200000) throw Error('Too large');
  }
  return JSON.parse(text);
}
function reply(res: ServerResponse, status: number, data: string | Buffer = '') {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(data);
}

/** Only the confirmed reviewer's own token opens the local library. No ID from the browser grants access. */
export async function isReviewer(
  authorization: string | undefined,
  reviewer: string | undefined,
  getUser: (token: string) => Promise<{ id: string; confirmed: boolean } | null>,
): Promise<boolean> {
  if (!reviewer || !/^Bearer \S+$/.test(authorization ?? '')) return false;
  const user = await getUser((authorization ?? '').slice(7));
  return user?.id === reviewer && user.confirmed;
}

export function local(mode: string, env: Record<string, string>): Plugin {
  return {
    name: 'talesaurus-local',
    apply: 'serve',
    configureServer(server) {
      const verifier =
        mode === 'google'
          ? createClient(
              env.TALESAURUS_SUPABASE_URL ?? '',
              env.TALESAURUS_SUPABASE_PUBLISHABLE_KEY ?? '',
              {
                auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
              },
            )
          : null;
      const answer = async (req: IncomingMessage, res: ServerResponse) => {
        const host = req.headers.host ?? '';
        if (!/^127\.0\.0\.1:\d+$/.test(host)) return reply(res, 403);
        if (req.headers.origin && req.headers.origin !== 'http://' + host) return reply(res, 403);
        const [path, query] = (req.url ?? '').split('?');
        const grade = GRADES.find((id) => id === (new URLSearchParams(query).get('grade') ?? 'K'));
        if (!grade) return reply(res, 404);
        if (verifier) {
          if (path !== '/catalog' || req.method !== 'GET') return reply(res, 405);
          const allowed = await isReviewer(
            req.headers.authorization,
            env.TALESAURUS_LOCAL_REVIEWER_ID,
            async (token) => {
              const { data, error } = await verifier.auth.getUser(token);
              return error ? null : { id: data.user.id, confirmed: !!data.user.email_confirmed_at };
            },
          );
          return allowed ? reply(res, 200, readFileSync(catalogOf('K'))) : reply(res, 403);
        }
        const id = ACCOUNTS.find((account) => account === req.headers['x-preview-account']);
        if (!id) return reply(res, 403);
        if (path === '/grades') return reply(res, 200, JSON.stringify(grades()));
        if (path === '/catalog') return reply(res, 200, readFileSync(catalogOf(grade)));
        const file = `${SAVED}/${id}.json`;
        const account = existsSync(file)
          ? (JSON.parse(readFileSync(file, 'utf8')) as Account)
          : empty();
        if (path === '/practice') return reply(res, 200, JSON.stringify(practice(account)));
        if (req.method !== 'POST') return reply(res, 405);
        let result: unknown = null;
        if (path === '/sync') result = sync(account, (await body(req)) as SyncRequest);
        else if (path === '/finish')
          finish(account, (await body(req)) as Round, new Date().toISOString().slice(0, 10));
        else return reply(res, 404);
        mkdirSync(SAVED, { recursive: true });
        writeFileSync(file, JSON.stringify(account));
        reply(res, 200, JSON.stringify(result));
      };
      server.middlewares.use('/local', (req, res) => {
        answer(req, res).catch(() => reply(res, 400));
      });
    },
  };
}
