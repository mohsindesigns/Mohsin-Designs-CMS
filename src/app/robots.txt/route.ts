import { getRobotsTxt } from '@/lib/seoFiles-server';

// Rules come from Admin > SEO Files > robots.txt (default rules or the custom text saved there);
// Settings > "Discourage search engines" overrides both with "Disallow: /".
export const dynamic = 'force-dynamic';

export async function GET() {
  const body = await getRobotsTxt();
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      // Short, so a change saved in the dashboard reaches crawlers within minutes.
      'Cache-Control': 'public, max-age=300, s-maxage=300',
    },
  });
}
