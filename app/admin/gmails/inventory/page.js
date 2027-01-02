import React from 'react';
import Header from '@/components/admin/Header';
import { createClient } from '@/utils/supabase/server';
import StatCard from '@/components/admin/StatCard';
import GmailInventoryDataTable from '@/components/admin/gmail/GmailInventoryDataTable';
import { mergeAndSortGmails } from '@/utils/gmails/inventory';
import { FcGoogle, FcDatabase, FcCheckmark } from 'react-icons/fc';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return {
    title: "Storage Inventory | Admin Panel",
  };
}

export default async function AdminGmailsInventoryPage() {
  const supabase = await createClient();

  const [
    { data: gmailsData },
    { data: inventoryData },
    { data: capacityData },
  ] = await Promise.all([
    supabase.from('gmails').select('*'),
    supabase.from('gmail_inventory').select('*'),
    supabase.from('gmail_capacities').select('*'),
  ]);

  const allGmails = mergeAndSortGmails(
    gmailsData || [],
    inventoryData || [],
    capacityData || []
  );
  const totalGmail = allGmails.length;
  const allocatedCount = allGmails.filter((item) => item.is_used).length;
  const standbyCount = totalGmail - allocatedCount;
  const totalPoolGB = allGmails.reduce(
    (sum, item) => sum + (parseFloat(item.capacity_gb) || 15),
    0
  );
  const totalUsedGB = allGmails.reduce(
    (sum, item) => sum + (parseFloat(item.used_space) || 0),
    0
  );
  const totalFreeGB = Math.max(0, totalPoolGB - totalUsedGB);

  const statsConfig = [
    {
      label: "Total Gmail Inventory",
      count: totalGmail,
      smallText: `${Number(totalPoolGB.toFixed(1))} GB Total Pool`,
      accentClass: "border-l-indigo-600",
      textClass: "text-indigo-700",
      iconBg: "bg-indigo-50/80 border-indigo-100",
      icon: <FcGoogle className="text-2xl" />
    },
    {
      label: "Active Storage Accounts",
      count: allocatedCount,
      smallText: `${totalUsedGB.toFixed(1)} GB Used`,
      accentClass: "border-l-blue-600",
      textClass: "text-blue-700",
      iconBg: "bg-blue-50/80 border-blue-100",
      icon: <FcDatabase className="text-2xl" />
    },
    {
      label: "Free Standby Accounts",
      count: standbyCount,
      smallText: `${totalFreeGB.toFixed(1)} GB Available`,
      accentClass: "border-l-emerald-600",
      textClass: "text-emerald-700",
      iconBg: "bg-emerald-50/80 border-emerald-100",
      icon: <FcCheckmark className="text-2xl" />
    }
  ];

  return (
    <>
      <Header title="Storage Inventory" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
        {statsConfig.map((stat) => (
          <StatCard 
            key={stat.label}
            label={stat.label}
            smallText={stat.smallText}
            text={stat.count}
            accentClass={stat.accentClass}
            textClass={stat.textClass}
            iconBg={stat.iconBg}
            icon={stat.icon}
          />
        ))}
      </div>
      
      <GmailInventoryDataTable initialInventory={allGmails} />
    </>
  );
}
