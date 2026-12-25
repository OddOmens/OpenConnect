import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import pkg from '@/package.json';

export const dynamic = 'force-dynamic';

// `app` lets the desktop app (desktop/) recognise an OpenConnect server before it connects.
export function GET() {
  try {
    getDb().prepare('SELECT 1').get();
    return NextResponse.json({ ok: true, app: 'OpenConnect', version: pkg.version });
  } catch (error: any) {
    return NextResponse.json({ ok: false, app: 'OpenConnect', error: error.message }, { status: 500 });
  }
}
