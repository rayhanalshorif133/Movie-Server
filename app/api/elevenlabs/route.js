import { createClient } from '@/utils/supabase/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// GET: Fetch all ElevenLabs records
export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('elevenlabs')
      .select('*')
      .order('reset_date', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ data: data || [] });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST: Create a new ElevenLabs record
export async function POST(request) {
  try {
    const body = await request.json();
    const email = String(body.email || '').trim();
    const reset_date = String(body.reset_date || '').trim();
    const notes = String(body.notes || '').trim();

    if (!email) {
      return NextResponse.json({ error: 'Gmail address is required' }, { status: 400 });
    }
    if (!reset_date) {
      return NextResponse.json({ error: 'ElevenLabs reset date is required' }, { status: 400 });
    }

    const supabase = await createClient();
    const newItem = {
      id: String(Date.now()),
      email,
      reset_date,
      notes,
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('elevenlabs')
      .insert([newItem]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      message: 'ElevenLabs record created successfully',
      data: data?.[0] || newItem,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// PUT: Update an existing ElevenLabs record
export async function PUT(request) {
  try {
    const body = await request.json();
    const id = String(body.id || '').trim();
    const email = String(body.email || '').trim();
    const reset_date = String(body.reset_date || '').trim();
    const notes = body.notes !== undefined ? String(body.notes || '').trim() : undefined;

    if (!id) {
      return NextResponse.json({ error: 'Record ID is required' }, { status: 400 });
    }
    if (!email) {
      return NextResponse.json({ error: 'Gmail address is required' }, { status: 400 });
    }
    if (!reset_date) {
      return NextResponse.json({ error: 'ElevenLabs reset date is required' }, { status: 400 });
    }

    const updatePayload = { email, reset_date };
    if (notes !== undefined) {
      updatePayload.notes = notes;
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('elevenlabs')
      .update(updatePayload)
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      message: 'ElevenLabs record updated successfully',
      data: data?.[0] || { id, ...updatePayload },
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// DELETE: Delete an ElevenLabs record by ID
export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    let id = searchParams.get('id');

    if (!id) {
      try {
        const body = await request.json();
        id = body?.id;
      } catch {
        // Ignore empty JSON body
      }
    }

    if (!id) {
      return NextResponse.json({ error: 'Record ID is required' }, { status: 400 });
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from('elevenlabs')
      .delete()
      .eq('id', String(id));

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ message: 'ElevenLabs record deleted successfully' });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
