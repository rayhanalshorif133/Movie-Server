import { createClient } from '@/utils/supabase/server';
import { NextResponse } from 'next/server';

async function handleCapacityUpdate(request) {
  try {
    const body = await request.json();
    const id = body.id;
    const email = String(body.email || '').trim().toLowerCase();
    const sourceTable = body.sourceTable === 'gmails' ? 'gmails' : 'inventory';

    if (!email) {
      return NextResponse.json(
        { error: 'Gmail address is required' },
        { status: 400 }
      );
    }

    const parsedUsed = parseFloat(body.used_space);
    const parsedCapacity = parseFloat(body.capacity_gb);

    if (!Number.isFinite(parsedUsed) || parsedUsed < 0) {
      return NextResponse.json(
        { error: 'Used space must be 0 or greater' },
        { status: 400 }
      );
    }

    if (!Number.isFinite(parsedCapacity) || parsedCapacity <= 0) {
      return NextResponse.json(
        { error: 'Total capacity must be greater than 0 GB' },
        { status: 400 }
      );
    }

    const usedSpace = Number(parsedUsed.toFixed(2));
    const capacityGB = Number(parsedCapacity.toFixed(2));
    const supabase = await createClient();

    if (sourceTable === 'gmails') {
      let updateQuery = supabase
        .from('gmails')
        .update({ used_space: usedSpace });

      if (id !== undefined && id !== null && String(id).trim() !== '') {
        updateQuery = updateQuery.eq('id', String(id));
      } else {
        updateQuery = updateQuery.eq('name', email);
      }

      const { error: gmailUpdateError } = await updateQuery;
      if (gmailUpdateError) {
        return NextResponse.json(
          { error: gmailUpdateError.message },
          { status: 500 }
        );
      }
    }

    const { data, error: capacityError } = await supabase
      .from('gmail_capacities')
      .upsert(
        [
          {
            email,
            used_space: usedSpace,
            capacity_gb: capacityGB,
            updated_at: new Date().toISOString(),
          },
        ],
        { onConflict: 'email' }
      )
      .single();

    if (capacityError) {
      return NextResponse.json(
        { error: capacityError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: 'Capacity updated successfully',
      data: {
        email,
        used_space: usedSpace,
        capacity_gb: capacityGB,
        record: data,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || 'Failed to update capacity' },
      { status: 500 }
    );
  }
}

export async function PUT(request) {
  return handleCapacityUpdate(request);
}

export async function PATCH(request) {
  return handleCapacityUpdate(request);
}
