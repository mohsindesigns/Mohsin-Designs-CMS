import { MetadataRoute } from 'next';
import { BASE_URL } from '@/lib/constants';
import { getGlobalNoIndex } from '@/lib/seo';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const isGlobalNoIndex = await getGlobalNoIndex();

  if (isGlobalNoIndex) {
    return {
      rules: [
        {
          userAgent: '*',
          disallow: '/',
        },
      ],
    };
  }

  // SEO and AI crawlers - explicitly allowed everywhere except Cloudflare's /cdn-cgi/
  const namedBots = [
    'AhrefsBot',
    'AhrefsSiteAudit',
    'GPTBot',
    'ChatGPT-User',
    'OAI-SearchBot',
    'ClaudeBot',
    'Claude-Web',
    'PerplexityBot',
    'Perplexity-User',
    'Google-Extended',
    'GoogleOther',
    'Applebot',
    'Applebot-Extended',
    'Bytespider',
    'Meta-ExternalAgent',
    'Meta-ExternalFetcher',
  ];

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/_next/image'],
        disallow: [
          '/api/',
          '/_next/static/',
          '/admin/',
          '/admin',
          '/xmlrpc.php',
          '/author/',
          '/tag/',
        ],
      },
      ...namedBots.map((userAgent) => ({ userAgent, allow: '/', disallow: '/cdn-cgi/' })),
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
