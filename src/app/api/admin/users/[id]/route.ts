import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import User from '@/models/User';
import Role from '@/models/Role';
import { hasPermission, getSessionUser } from '@/lib/rbac';
import { recordActivity } from '@/lib/logger';
import { signToken } from '@/lib/auth';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionUser(req);
  if (!(await hasPermission(req, 'users', 'update'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const { id } = await params;

  try {
    await connectToDatabase();
    const body = await req.json();
    const { username, email, password, roleId, status, displayName, jobTitle } = body;

    const user = await User.findById(id);
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const before = { username: user.username, email: user.email, roleId: user.role.toString(), status: user.status };

    user.username = username || user.username;
    user.email = email || user.email;
    user.role = roleId || user.role;
    user.status = status || user.status;
    // Blog byline fields: an empty string clears them (the username is then shown).
    if (typeof displayName === 'string') user.displayName = displayName.trim().slice(0, 80);
    if (typeof jobTitle === 'string') user.jobTitle = jobTitle.trim().slice(0, 80);
    if (password) user.password = password;
    const bumped = !!(password || user.status !== before.status || user.role.toString() !== before.roleId);
    if (bumped) {
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }

    await user.save();

    let selfToken: string | null = null;
    if (bumped && id === (session as any)?.userId && user.status === 'active') {
      const role: any = await Role.findById(user.role).lean();
      const permissions = user.customPermissions || role?.permissions;
      if (permissions) {
        selfToken = await signToken({
          userId: user._id.toString(),
          username: user.username,
          roleName: role?.name || 'Custom',
          permissions,
          tokenVersion: user.tokenVersion || 0
        });
      }
    }

    await recordActivity({
      user: (session as any).userId,
      userName: (session as any).username,
      action: 'UPDATE_USER',
      entity: 'User',
      entityId: id,
      details: { before, after: { username, email, roleId, status } },
      ip: req.headers.get('x-forwarded-for') || (req as any).ip || 'unknown'
    });

    const userResponse = user.toObject();
    delete userResponse.password;

    const res = NextResponse.json(userResponse);
    if (selfToken) {
      res.cookies.set('mohsin_admin_session', selfToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 8,
      });
    }
    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionUser(req);
  if (!(await hasPermission(req, 'users', 'delete'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const { id } = await params;

  try {
    await connectToDatabase();
    
    // Check if trying to delete self
    if (id === (session as any).userId) {
      return NextResponse.json({ error: 'You cannot delete yourself' }, { status: 400 });
    }

    const user = await User.findByIdAndDelete(id);
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    await recordActivity({
      user: (session as any).userId,
      userName: (session as any).username,
      action: 'DELETE_USER',
      entity: 'User',
      entityId: id,
      details: { username: user.username },
      ip: req.headers.get('x-forwarded-for') || (req as any).ip || 'unknown'
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
