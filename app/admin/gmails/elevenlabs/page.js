import React from 'react';
import Header from '@/components/admin/Header';
import { createClient } from '@/utils/supabase/server';
import ElevenLabsDataTable from '@/components/admin/gmail/ElevenLabsDataTable';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return {
    title: "ElevenLabs Tracker | Admin Panel",
  };
}

export default async function AdminElevenLabsPage() {
  const supabase = await createClient();

  const [
    { data: elevenlabsData },
    { data: inventoryData },
    { data: gmailsData },
  ] = await Promise.all([
    supabase.from('elevenlabs').select('*').order('reset_date', { ascending: true }),
    supabase.from('gmail_inventory').select('email'),
    supabase.from('gmails').select('email'),
  ]);

  // Combine & deduplicate all Gmail options from inventory and active gmails
  const emailSet = new Set();
  for (const row of inventoryData || []) {
    const email = String(row.email || row.name || '').trim();
    if (email) emailSet.add(email);
  }
  for (const row of gmailsData || []) {
    const email = String(row.email || row.name || '').trim();
    if (email) emailSet.add(email);
  }
  const gmailOptions = Array.from(emailSet).sort((a, b) => a.localeCompare(b));

  return (
    <>
      <Header title="ElevenLabs Tracker" />
      <ElevenLabsDataTable
        initialRecords={elevenlabsData || []}
        gmailOptions={gmailOptions}
      />
    </>
  );
}
