import snapshot from './example.json';

// This route cannot access a session, production database or provider.
export function GET() {
  if (process.env.NEXT_PUBLIC_RESEARCH_DEMO !== 'true') {
    return new Response(null, { status: 404 });
  }
  return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
}
