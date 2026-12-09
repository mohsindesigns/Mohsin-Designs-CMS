import { NextRequest, NextResponse } from 'next/server';
import { getPermissions, getSessionUser, checkPermission } from '@/lib/rbac';
import { recordActivity } from '@/lib/logger';
import { BASE_URL } from '@/lib/constants';
import { buildDefaultRobotsTxt, defaultLlmsConfig, normalizeLlmsConfig, normalizeRobotsConfig } from '@/lib/seoFiles';
import {
  buildLlmsFile,
  getGlobalNoIndexSetting,
  getLlmsConfig,
  getRobotsConfig,
  saveLlmsConfig,
  saveRobotsConfig,
} from '@/lib/seoFiles-server';

// Admin > SEO Files: robots.txt and llms.txt settings.
//   GET  -> both settings, the defaults, and whether this user may change them
//   PUT  -> { file: 'robots' | 'llms', config } saves one of them
//   POST -> { file: 'llms', config } previews unsaved llms.txt settings (nothing is stored)
// Viewing needs SEO "read" (or Settings "read"); saving needs SEO "update" (or Settings "update"),
// so an SEO Manager role can look after these files without access to the rest of Settings.

export const dynamic = 'force-dynamic';

type Perms = Record<string, any> | null;
const canRead = (p: Perms) => checkPermission(p, 'seo', 'read') || checkPermission(p, 'settings', 'read');
const canEdit = (p: Perms) => checkPermission(p, 'seo', 'update') || checkPermission(p, 'settings', 'update');

async function loadPermissions(req: NextRequest): Promise<Perms | NextResponse> {
  try {
    return await getPermissions(req);
  } catch {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }
}

export async function GET(req: NextRequest) {
  const perms = await loadPermissions(req);
  if (perms instanceof NextResponse) return perms;
  if (!canRead(perms)) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  try {
    const [robots, llms, globalNoIndex] = await Promise.all([getRobotsConfig(), getLlmsConfig(), getGlobalNoIndexSetting()]);
    return NextResponse.json({
      robots,
      llms,
      defaults: { robotsText: buildDefaultRobotsTxt(BASE_URL), llms: defaultLlmsConfig() },
      globalNoIndex,
      baseUrl: BASE_URL,
      canEdit: canEdit(perms),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Could not load the settings' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const perms = await loadPermissions(req);
  if (perms instanceof NextResponse) return perms;
  if (!canRead(perms)) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const body = await req.json().catch(() => null);
  // robots.txt needs no server preview: the page builds and checks it with the same pure helpers.
  if (body?.file !== 'llms') return NextResponse.json({ error: 'Unknown file' }, { status: 400 });
  try {
    return NextResponse.json(await buildLlmsFile(normalizeLlmsConfig(body.config)));
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Preview failed' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const perms = await loadPermissions(req);
  if (perms instanceof NextResponse) return perms;
  if (!canEdit(perms)) return NextResponse.json({ error: 'You do not have permission to change these files.' }, { status: 403 });

  const session: any = await getSessionUser(req);
  const body = await req.json().catch(() => null);
  const stamp = { updatedAt: new Date().toISOString(), updatedBy: String(session?.username || 'unknown') };
  const ip = req.headers.get('x-forwarded-for') || 'unknown';

  try {
    if (body?.file === 'robots') {
      const before = await getRobotsConfig();
      const config = { ...normalizeRobotsConfig(body.config), ...stamp };
      if (config.mode === 'custom' && !config.customText.trim()) {
        return NextResponse.json({ error: 'Write your rules, or switch back to the default rules.' }, { status: 400 });
      }
      await saveRobotsConfig(config);
      await recordActivity({
        user: session?.userId,
        userName: session?.username,
        action: 'UPDATE_ROBOTS_TXT',
        entity: 'SEO Files',
        entityId: 'robots.txt',
        details: {
          message: config.mode === 'custom' ? 'Saved custom robots.txt rules' : 'robots.txt uses the default rules',
          before: { mode: before.mode, customText: before.customText },
          after: { mode: config.mode, customText: config.customText },
        },
        ip,
      });
      return NextResponse.json({ robots: config });
    }

    if (body?.file === 'llms') {
      const before = await getLlmsConfig();
      const config = { ...normalizeLlmsConfig(body.config), ...stamp };
      if (config.mode === 'custom' && !config.customText.trim()) {
        return NextResponse.json({ error: 'Write the file, or switch back to auto-generate.' }, { status: 400 });
      }
      if (config.mode === 'auto' && !config.title.trim()) {
        return NextResponse.json({ error: 'The site name (first line of the file) is required.' }, { status: 400 });
      }
      await saveLlmsConfig(config);
      const { updatedAt: _a, updatedBy: _b, ...beforeFields } = before;
      const { updatedAt: _c, updatedBy: _d, ...afterFields } = config;
      await recordActivity({
        user: session?.userId,
        userName: session?.username,
        action: 'UPDATE_LLMS_TXT',
        entity: 'SEO Files',
        entityId: 'llms.txt',
        details: {
          message: config.mode === 'custom' ? 'Saved a hand-written llms.txt' : 'Saved llms.txt auto-generate settings',
          before: beforeFields,
          after: afterFields,
        },
        ip,
      });
      return NextResponse.json({ llms: config });
    }

    return NextResponse.json({ error: 'Unknown file' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Save failed' }, { status: 500 });
  }
}
