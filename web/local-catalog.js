// Only the optional loopback server uses this. No browser-supplied user ID grants access.
export async function isReviewer(authorization, reviewer, auth) {
  if (!reviewer || !/^Bearer [^\s]+$/.test(authorization || '')) return false;
  const { data, error } = await auth.getUser(authorization.slice(7));
  return !error && data?.user?.id === reviewer && Boolean(data.user.email_confirmed_at);
}
