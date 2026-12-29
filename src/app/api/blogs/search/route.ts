import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import Post from '@/models/Post';
import Category from '@/models/Category';
import Tag from '@/models/Tag';
import { PUBLIC_POST_QUERY } from '@/lib/blog-public';

// Full-text search for the "Search articles" box on /blogs/.
//
// The box used to filter only on the card title + category name, so a word that appears in an
// article's excerpt, body, focus keyword or tags (e.g. "flutter") returned "No matching articles".
// This route searches those fields and returns only the ids of matching public posts; the listing
// already holds the cards, so it just intersects with them.
//
// GET /api/blogs/search/?q=<text>  ->  200 { ids: string[] }   400 / 429 / 500 { error }

export const dynamic = 'force-dynamic';

const MIN_QUERY = 2;
const MAX_QUERY = 100;
const MAX_TERMS = 6;
const MAX_RESULTS = 200;

// Best-effort in-memory rate limit per client IP (per server instance), same pattern as /api/chat.
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 60;
const rateHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  if (!ip || ip === 'unknown') return false;
  const now = Date.now();
  const recent = (rateHits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    rateHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateHits.set(ip, recent);
  if (rateHits.size > 5000) {
    for (const [key, times] of rateHits) {
      if (!times.some((t) => now - t < RATE_WINDOW_MS)) rateHits.delete(key);
    }
  }
  return false;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Up to MAX_TERMS distinct words of 2+ characters; every word must match somewhere in the post. */
function searchTerms(q: string): string[] {
  const words = q
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+#]+$/gu, '')) // keeps "c++", "c#"
    .filter((w) => w.length >= MIN_QUERY);
  return [...new Set(words)].slice(0, MAX_TERMS);
}

export async function GET(req: NextRequest) {
  const clientIp =
    (req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown').split(',')[0].trim() || 'unknown';
  if (isRateLimited(clientIp)) {
    return NextResponse.json({ error: 'Too many searches. Please wait a moment and try again.' }, { status: 429 });
  }

  const raw = req.nextUrl.searchParams.get('q');
  const q = typeof raw === 'string' ? raw.trim() : '';
  if (q.length < MIN_QUERY || q.length > MAX_QUERY) {
    return NextResponse.json({ error: 'Invalid search query.' }, { status: 400 });
  }
  const terms = searchTerms(q);
  if (terms.length === 0) return NextResponse.json({ ids: [] });

  try {
    await connectToDatabase();

    const regexes = terms.map((t) => new RegExp(escapeRegex(t), 'i'));
    const anyTerm = { $in: regexes };
    const [cats, tags] = await Promise.all([
      Category.find({ name: anyTerm }).select('_id name').lean(),
      Tag.find({ name: anyTerm }).select('_id name').lean(),
    ]);

    const conditions = regexes.map((re) => {
      const catIds = (cats as any[]).filter((c) => re.test(String(c.name))).map((c) => c._id);
      const tagIds = (tags as any[]).filter((t) => re.test(String(t.name))).map((t) => t._id);
      const or: Record<string, unknown>[] = [
        { title: re },
        { excerpt: re },
        { 'seo.metaDescription': re },
        { 'seo.focusKeyword': re },
        { content: re },
      ];
      if (catIds.length) or.push({ categories: { $in: catIds } });
      if (tagIds.length) or.push({ tags: { $in: tagIds } });
      return { $or: or };
    });

    const posts = await Post.find({
      ...PUBLIC_POST_QUERY,
      'seo.metaRobotsIndex': { $ne: 'noindex' },
      $and: conditions,
    })
      .select('_id')
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(MAX_RESULTS)
      .lean();

    return NextResponse.json(
      { ids: posts.map((p: any) => String(p._id)) },
      { headers: { 'Cache-Control': 'public, max-age=60' } }
    );
  } catch (error) {
    console.error('Blog search API error:', error);
    return NextResponse.json({ error: 'Search is unavailable right now.' }, { status: 500 });
  }
}
