import { API_BASE } from '@/lib/serviceUrls';
import { getSupabaseAuth } from '@/lib/supabaseAuth';
import { requireOk } from '@/lib/apiError';

export async function workspaceRequest(userId: string, changes?: unknown, resource = 'workspace', method = changes ? 'PUT' : 'GET') {
  const { data: { session } } = await getSupabaseAuth().auth.getSession();
  if (!session || userId !== session.user.id) throw new Error('Your account changed. Reload to continue.');
  const response = await fetch(API_BASE + '/api/member/' + resource, {
    method,
    headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: changes ? JSON.stringify(changes) : undefined,
    cache: 'no-store',
  });
  await requireOk(response, 'Could not access your workspace. Try again.');
  return response.json();
}
