import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import User from '@/models/User';
import Role from '@/models/Role';
import { signToken } from '@/lib/auth';
import { recordActivity } from '@/lib/logger';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { sanitizeFormString } from '@/lib/sanitizeInput';
import ActivityLog from '@/models/ActivityLog';

// Brute-force protection. Both limits live in MongoDB (not process memory), so they hold
// across server instances and restarts.
//  - Per account: MAX_ACCOUNT_FAILURES consecutive wrong passwords lock the account for
//    LOCK_MS. "Forgot password" lifts the lock, so a locked-out owner is never stuck.
//  - Per IP: more than MAX_IP_FAILURES failed logins from one IP inside IP_WINDOW_MS are
//    refused, which stops one client spraying passwords across many usernames.
const MAX_ACCOUNT_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;
const MAX_IP_FAILURES = 20;
const IP_WINDOW_MS = 15 * 60 * 1000;

function minutesLeft(until: Date): number {
  return Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60000));
}

export async function POST(req: NextRequest) {
  // x-forwarded-for may be a list ("client, proxy1, proxy2"); the first entry is the client.
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || (req as any).ip || 'unknown';

  try {
    const body = await req.json();
    const { username: rawUsername, password, captchaToken } = body;

    // 1. Turnstile. With a real secret configured the token is REQUIRED - "verify only if
    //    provided" let anyone skip the captcha by simply omitting the field. Without a secret
    //    (local dev) the always-pass test keys are in use and a missing token is tolerated.
    if (captchaToken || process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY) {
      const captchaResult = await verifyTurnstileToken(captchaToken, ip);
      if (!captchaResult.success) {
        return NextResponse.json({ error: captchaResult.error || 'Captcha verification failed.' }, { status: 400 });
      }
    }

    const username = sanitizeFormString(rawUsername);

    await connectToDatabase();

    // 2. Per-IP throttle, counted from the LOGIN_FAILURE rows the audit log already keeps.
    if (ip !== 'unknown') {
      const recentIpFailures = await ActivityLog.countDocuments({
        action: 'LOGIN_FAILURE',
        ip,
        timestamp: { $gt: new Date(Date.now() - IP_WINDOW_MS) },
      });
      if (recentIpFailures >= MAX_IP_FAILURES) {
        return NextResponse.json(
          { error: 'Too many failed login attempts from this network. Please wait 15 minutes and try again.' },
          { status: 429 }
        );
      }
    }

    // Find user by username or email and populate role
    const escapedEmail = String(username || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const user = await User.findOne({
      $or: [
        { username },
        { email: new RegExp(`^${escapedEmail}$`, 'i') }
      ]
    }).populate('role');

    if (!user) {
      await recordActivity({
        action: 'LOGIN_FAILURE',
        userName: username,
        ip,
        status: 'failure',
        details: { message: 'User not found' }
      });
      return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
    }

    if (user.status !== 'active') {
      await recordActivity({
        user: user._id,
        userName: user.username,
        action: 'LOGIN_FAILURE',
        ip,
        status: 'failure',
        details: { message: 'Account is disabled' }
      });
      return NextResponse.json({ error: 'Your account has been disabled.' }, { status: 403 });
    }

    // 3. Account lockout. While locked the password is not even checked, so guessing
    //    during the lock gains nothing.
    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      return NextResponse.json(
        { error: `Too many failed attempts. This account is locked for ${minutesLeft(user.lockUntil)} more minute(s). You can also use "Lost your password?" to reset it.` },
        { status: 429 }
      );
    }

    const isMatch = await user.comparePassword(String(password ?? ''));

    if (!isMatch) {
      // Atomic increment so parallel guesses can't race past the limit.
      const updated = await User.findOneAndUpdate(
        { _id: user._id },
        { $inc: { failedLoginAttempts: 1 } },
        { new: true, projection: { failedLoginAttempts: 1 } }
      );
      const attempts = updated?.failedLoginAttempts || 0;
      const locked = attempts >= MAX_ACCOUNT_FAILURES;
      if (locked) {
        await User.updateOne(
          { _id: user._id },
          { $set: { lockUntil: new Date(Date.now() + LOCK_MS), failedLoginAttempts: 0 } }
        );
      }
      await recordActivity({
        user: user._id,
        userName: user.username,
        action: 'LOGIN_FAILURE',
        ip,
        status: 'failure',
        details: { message: locked ? `Incorrect password - account locked for ${LOCK_MS / 60000} minutes` : 'Incorrect password', attempts }
      });
      if (locked) {
        return NextResponse.json(
          { error: `Too many failed attempts. This account is locked for ${LOCK_MS / 60000} minutes. You can also use "Lost your password?" to reset it.` },
          { status: 429 }
        );
      }
      return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
    }

    // Success - clear the failure counter (its own write, so it can't be skipped by the
    // best-effort lastLogin save below).
    if (user.failedLoginAttempts || user.lockUntil) {
      await User.updateOne({ _id: user._id }, { $set: { failedLoginAttempts: 0 }, $unset: { lockUntil: 1 } });
      user.failedLoginAttempts = 0;
      user.lockUntil = undefined;
    }

    // Attempt to update lastLogin, but do not block login if storage quota or write fails
    try {
      user.lastLogin = new Date();
      await user.save();
    } catch (saveErr: any) {
      console.warn("Notice: Could not persist lastLogin timestamp (storage quota or read-only mode):", saveErr?.message || saveErr);
    }

    if (!user.customPermissions && (!user.role || typeof user.role !== 'object' || !user.role.permissions)) {
      return NextResponse.json({ error: 'Your role no longer exists. Ask an administrator to assign one.' }, { status: 403 });
    }
    const roleName = user.role?.name || 'Custom';
    const permissions = user.customPermissions || user.role.permissions;

    const token = await signToken({
      userId: user._id.toString(),
      username: user.username,
      roleName,
      permissions,
      tokenVersion: user.tokenVersion || 0
    });

    await recordActivity({
      user: user._id,
      userName: user.username,
      action: 'LOGIN_SUCCESS',
      ip,
      status: 'success'
    });

    const response = NextResponse.json({ 
      success: true,
      user: {
        username: user.username,
        email: user.email,
        role: roleName
      }
    });

    response.cookies.set('mohsin_admin_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 8, // 8 hours
    });

    return response;

  } catch (err: any) {
    console.error("Login error:", err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
