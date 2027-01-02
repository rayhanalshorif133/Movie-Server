import { createClient } from '@/utils/supabase/server';
import { NextResponse } from 'next/server';

export async function POST(request) {
  try {
    const { emailTitle } = await request.json();
    const normalizedEmail = String(emailTitle || '').trim().toLowerCase();
    if (!normalizedEmail) {
      return NextResponse.json({ error: 'Email title is required' }, { status: 400 });
    }

    const supabase = await createClient();

    const [{ data: existingInv }, { data: existingGmail }] = await Promise.all([
      supabase.from('gmail_inventory').select('id').eq('email', normalizedEmail).maybeSingle(),
      supabase.from('gmails').select('id').eq('name', normalizedEmail).maybeSingle(),
    ]);

    if (existingInv || existingGmail) {
      return NextResponse.json(
        { error: `"${normalizedEmail}" already exists in the Gmail inventory.` },
        { status: 409 }
      );
    }

    const { data, error } = await supabase
      .from('gmail_inventory')
      .insert([{ email: normalizedEmail, last_login: new Date().toISOString() }]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ message: 'Email inserted successfully', data });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
