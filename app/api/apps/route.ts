import { NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { removeApp, restoreApp, setAppHidden } from '@/lib/queries';
import { appsResponse } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const denied = guard(request);
  if (denied) return denied;
  try {
    return NextResponse.json(appsResponse());
  } catch (error: any) {
    return NextResponse.json({ apps: [], removed: [], error: error.message }, { status: 500 });
  }
}

/** { apple_id, hidden? } hides or shows an app; { apple_id, restore: true } lets a removed app back in. */
export async function PATCH(request: Request) {
  const denied = guard(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    if (!body.apple_id) {
      return NextResponse.json({ error: 'Missing apple_id' }, { status: 400 });
    }
    if (body.restore === true) {
      if (!restoreApp(String(body.apple_id))) return NextResponse.json({ error: 'That app is not removed.' }, { status: 404 });
      return NextResponse.json({ success: true });
    }
    setAppHidden(String(body.apple_id), typeof body.hidden === 'boolean' ? body.hidden : undefined);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

/** ?apple_id=… removes an app and all its data; syncs leave it out until it is restored. */
export async function DELETE(request: Request) {
  const denied = guard(request);
  if (denied) return denied;
  const appleId = new URL(request.url).searchParams.get('apple_id');
  if (!appleId) return NextResponse.json({ error: 'Missing apple_id' }, { status: 400 });
  try {
    if (!removeApp(appleId)) return NextResponse.json({ error: 'No such app.' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
