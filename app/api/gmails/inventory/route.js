import { mergeAndSortGmails } from '@/utils/gmails/inventory';
import { createClient } from '@/utils/supabase/server';
import { NextResponse } from 'next/server';

export async function GET(request) {
  const { searchParams } = new URL(request.url);

  const page = Number(searchParams.get('page')) || 0;
  const limit = Number(searchParams.get('limit')) || 1000;
  const search = (searchParams.get('search') || '').trim().toLowerCase();
  const orderBy = searchParams.get('order_by') || 'email';

  const supabase = await createClient();

  const [
    { data: gmailsData, error: gmailsError },
    { data: inventoryData, error: inventoryError },
    { data: capacityData },
  ] = await Promise.all([
    supabase.from('gmails').select('*'),
    supabase.from('gmail_inventory').select('*'),
    supabase.from('gmail_capacities').select('*'),
  ]);

  if (gmailsError) {
    return NextResponse.json({ error: gmailsError.message }, { status: 500 });
  }
  if (inventoryError) {
    return NextResponse.json({ error: inventoryError.message }, { status: 500 });
  }

  let combined = mergeAndSortGmails(
    gmailsData || [],
    inventoryData || [],
    capacityData || []
  );

  if (search) {
    combined = combined.filter((item) =>
      item.email.toLowerCase().includes(search)
    );
  }

  if (orderBy === 'used_space') {
    combined.sort((a, b) => (b.used_space || 0) - (a.used_space || 0));
  } else if (orderBy === 'last_login') {
    combined.sort(
      (a, b) =>
        new Date(b.last_login || 0).getTime() -
        new Date(a.last_login || 0).getTime()
    );
  } else if (orderBy === 'created_at') {
    combined.sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
    );
  }

  const total = combined.length;
  const from = page * limit;
  const data = combined.slice(from, from + limit);

  return NextResponse.json({
    data,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}
