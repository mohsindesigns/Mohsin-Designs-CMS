import { buildLlmsFile } from '@/lib/seoFiles-server';

// Built on every request from the live database (every published page, service, location, case
// study and blog post) and the settings in Admin > SEO Files > llms.txt, so new content appears
// without anyone editing the file.
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { text } = await buildLlmsFile();
    return new Response(text, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=300',
      },
    });
  } catch (err) {
    console.error('llms.txt: could not build the file', err);
    return new Response('llms.txt is temporarily unavailable.\n', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '120' },
    });
  }
}
