// Deletes client photos that no booking uses any more, as listed by public.stale_photos(). It takes no input, and
// calling it from outside only does what the nightly schedule would do; that is why it needs no login.
const url = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

Deno.serve(async () => {
  const list = await fetch(`${url}/rest/v1/rpc/stale_photos`, { method: 'POST', headers, body: '{}' });
  if (!list.ok) { console.error('list', list.status, await list.text()); return Response.json({ ok: false }, { status: 500 }); }
  const prefixes = await list.json() as string[];
  if (prefixes.length) {
    const res = await fetch(`${url}/storage/v1/object/inspiration`, { method: 'DELETE', headers, body: JSON.stringify({ prefixes }) });
    if (!res.ok) { console.error('delete', res.status, await res.text()); return Response.json({ ok: false }, { status: 500 }); }
  }
  return Response.json({ ok: true, deleted: prefixes.length });
});
