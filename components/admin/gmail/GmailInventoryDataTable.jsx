"use client";

import React, { useState, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Search,
  Check,
  Copy,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  RefreshCw,
  Plus,
  Mail,
  Pencil,
  HardDrive,
} from "lucide-react";
import axios from "axios";
import LastLoginTime from "./_partials/LastLoginTime";
import GmailOrderByToggle from "./_partials/GmailOrderByToggle";
import AutoSyncProgressModal from "./AutoSyncProgressModal";
import { compareEmailsAsc } from "@/utils/gmails/inventory";
import Swal from "sweetalert2";
import { RxCross2 } from "react-icons/rx";
import { IoReload } from "react-icons/io5";

const INVENTORY_SORT_OPTIONS = [
  { label: "A–Z", name: "email" },
  { label: "Capacity", name: "used_space" },
  { label: "Last Login", name: "last_login" },
];

const CAPACITY_PRESETS = [
  { label: "15 GB", value: 15 },
  { label: "30 GB", value: 30 },
  { label: "100 GB", value: 100 },
  { label: "200 GB", value: 200 },
  { label: "2 TB", value: 2048 },
];

export default function GmailInventoryDataTable({ initialInventory = [] }) {
  const router = useRouter();
  const [inventory, setInventory] = useState(initialInventory);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [autoUpdating, setAutoUpdating] = useState(false);
  const [orderBy, setOrderBy] = useState("email");
  const [sortDirection, setSortDirection] = useState("asc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [copiedId, setCopiedId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newGmail, setNewGmail] = useState("");
  const [addingGmail, setAddingGmail] = useState(false);
  const [, startTransition] = useTransition();

  // Capacity Edit Modal State
  const [editingItem, setEditingItem] = useState(null);
  const [editUsedSpace, setEditUsedSpace] = useState("0");
  const [editCapacityGB, setEditCapacityGB] = useState("15");
  const [savingCapacity, setSavingCapacity] = useState(false);

  // Progress Countdown Modal State
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState("syncing");
  const [syncError, setSyncError] = useState("");

  // Dynamically estimate processing duration
  const estimatedSyncSeconds = useMemo(() => {
    const count = inventory.length || 8;
    return Math.max(10, Math.min(20, Math.round(count * 0.7 + 6)));
  }, [inventory.length]);

  // Fetch / refresh inventory from API
  const getData = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/gmails/inventory?page=0&limit=1000", {
        cache: "no-store",
      });
      const result = await response.json();
      if (response.ok && Array.isArray(result.data)) {
        startTransition(() => {
          setInventory(result.data);
        });
      }
    } catch (error) {
      console.error("Fetch inventory error:", error);
    } finally {
      setLoading(false);
    }
  };

  // Auto Gmail Update action with live countdown & progress tracker
  const autoGmailUpdateBtn = async () => {
    setSyncStatus("syncing");
    setSyncError("");
    setSyncModalOpen(true);
    setAutoUpdating(true);

    try {
      await axios.get("/api/gmails/autoupdate");
      await getData();
      router.refresh();
      setSyncStatus("success");

      setTimeout(() => {
        setSyncModalOpen(false);
        setAutoUpdating(false);
        Swal.fire({
          title: "Synchronized!",
          text: "Inventory and storage allocation nodes have been updated.",
          icon: "success",
          timer: 1500,
          showConfirmButton: false,
        });
      }, 900);
    } catch (error) {
      console.error("Network error:", error);
      setSyncStatus("error");
      setSyncError(
        error.response?.data?.error || error.message || "Failed to auto-update Gmail inventory."
      );
      setAutoUpdating(false);
    }
  };

  // Add new Gmail to inventory
  const handleAddNewGmail = async (e) => {
    e?.preventDefault();
    const emailToInsert = newGmail.trim();
    if (!emailToInsert) return;

    setAddingGmail(true);
    try {
      const res = await axios.post("/api/gmails/inventory/create-new", {
        emailTitle: emailToInsert,
      });

      if (res.data?.error) {
        Swal.fire({
          title: "Error!",
          text: res.data.error,
          icon: "error",
        });
      } else {
        setNewGmail("");
        setIsModalOpen(false);
        Swal.fire({
          title: "Added!",
          text: `"${emailToInsert}" added to Gmail inventory pool.`,
          icon: "success",
          timer: 1500,
          showConfirmButton: false,
        });
        await getData();
        router.refresh();
      }
    } catch (error) {
      console.error("Create gmail error:", error);
      Swal.fire({
        title: "Error!",
        text: error.response?.data?.error || "Could not add email to inventory.",
        icon: "error",
      });
    } finally {
      setAddingGmail(false);
    }
  };

  // Open Capacity Edit Modal
  const openEditCapacityModal = (item) => {
    setEditingItem(item);
    setEditUsedSpace(String(parseFloat(item.used_space) || 0));
    setEditCapacityGB(String(parseFloat(item.capacity_gb) || 15));
  };

  // Save edited Capacity
  const handleSaveCapacity = async (e) => {
    e?.preventDefault();
    if (!editingItem) return;

    const usedNum = parseFloat(editUsedSpace);
    const capNum = parseFloat(editCapacityGB);

    if (!Number.isFinite(usedNum) || usedNum < 0) {
      Swal.fire({
        title: "Invalid Used Space",
        text: "Used space must be 0 GB or greater.",
        icon: "warning",
      });
      return;
    }

    if (!Number.isFinite(capNum) || capNum <= 0) {
      Swal.fire({
        title: "Invalid Capacity",
        text: "Total capacity must be greater than 0 GB.",
        icon: "warning",
      });
      return;
    }

    const emailAddress = editingItem.email || editingItem.name || "";
    setSavingCapacity(true);
    try {
      await axios.put("/api/gmails/inventory/capacity", {
        id: editingItem.id,
        email: emailAddress,
        sourceTable: editingItem.sourceTable || "inventory",
        used_space: usedNum,
        capacity_gb: capNum,
      });

      const updatedUsed = Number(usedNum.toFixed(2));
      const updatedCap = Number(capNum.toFixed(2));

      setInventory((prev) =>
        prev.map((row) => {
          const rowKey = row.uid || row.email || row.name;
          const targetKey = editingItem.uid || emailAddress;
          if (rowKey === targetKey) {
            return {
              ...row,
              used_space: updatedUsed,
              capacity_gb: updatedCap,
              is_used: row.sourceTable === "gmails" || updatedUsed > 0,
            };
          }
          return row;
        })
      );

      setEditingItem(null);
      router.refresh();
      Swal.fire({
        title: "Capacity Updated!",
        text: `${emailAddress}: ${updatedUsed} / ${updatedCap} GB`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error("Update capacity error:", error);
      Swal.fire({
        title: "Update Failed",
        text: error.response?.data?.error || "Could not update account capacity.",
        icon: "error",
      });
    } finally {
      setSavingCapacity(false);
    }
  };

  // Copy email to clipboard
  const handleCopyEmail = (uid, email) => {
    if (!email) return;
    navigator.clipboard.writeText(email);
    setCopiedId(uid);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Handle column header sort
  const handleSort = (field) => {
    if (orderBy === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setOrderBy(field);
      setSortDirection(field === "last_login" || field === "used_space" ? "desc" : "asc");
    }
    setCurrentPage(1);
  };

  // Filter & Sort
  const filteredInventory = useMemo(() => {
    let result = [...inventory];

    // Search filter
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      result = result.filter((item) => {
        const emailMatch = (item.email || item.name || "").toLowerCase().includes(q);
        const usedGB = parseFloat(item.used_space) || 0;
        const capGB = parseFloat(item.capacity_gb) || 15;
        const capacityMatch =
          `${usedGB} / ${capGB} gb`.includes(q) ||
          (usedGB === 0 && "free standby".includes(q));
        return emailMatch || capacityMatch;
      });
    }

    // Sorting
    result.sort((a, b) => {
      if (orderBy === "used_space") {
        const usedA = parseFloat(a.used_space) || 0;
        const usedB = parseFloat(b.used_space) || 0;
        if (usedA !== usedB) {
          return sortDirection === "asc" ? usedA - usedB : usedB - usedA;
        }
        return compareEmailsAsc(a.email || a.name, b.email || b.name);
      }

      if (orderBy === "last_login") {
        const dateA = new Date(a.last_login || 0).getTime();
        const dateB = new Date(b.last_login || 0).getTime();
        if (dateA !== dateB) {
          return sortDirection === "asc" ? dateA - dateB : dateB - dateA;
        }
        return compareEmailsAsc(a.email || a.name, b.email || b.name);
      }

      const cmp = compareEmailsAsc(a.email || a.name, b.email || b.name);
      return sortDirection === "asc" ? cmp : -cmp;
    });

    return result;
  }, [inventory, search, orderBy, sortDirection]);

  // Pagination calculation
  const totalItems = filteredInventory.length;
  const effectivePageSize = pageSize === "all" ? totalItems || 1 : Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / effectivePageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedInventory = useMemo(() => {
    if (pageSize === "all") return filteredInventory;
    const from = (validCurrentPage - 1) * effectivePageSize;
    return filteredInventory.slice(from, from + effectivePageSize);
  }, [filteredInventory, validCurrentPage, effectivePageSize, pageSize]);

  // Pagination window generator
  const paginationRange = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const current = validCurrentPage;
    if (current <= 4) {
      return [1, 2, 3, 4, 5, "...", totalPages];
    }
    if (current >= totalPages - 3) {
      return [1, "...", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, "...", current - 1, current, current + 1, "...", totalPages];
  }, [totalPages, validCurrentPage]);

  const startRecord = totalItems === 0 ? 0 : (validCurrentPage - 1) * effectivePageSize + 1;
  const endRecord = pageSize === "all" ? totalItems : Math.min(validCurrentPage * effectivePageSize, totalItems);

  // Live preview numbers inside Edit Capacity Modal
  const previewUsed = Math.max(0, parseFloat(editUsedSpace) || 0);
  const previewCap = Math.max(0.01, parseFloat(editCapacityGB) || 15);
  const previewFree = Math.max(0, previewCap - previewUsed);
  const previewPct = Math.min(100, Math.round((previewUsed / previewCap) * 100));

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-2xs overflow-hidden">
      {/* Header Toolbar */}
      <div className="p-5 border-b border-gray-100 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-bold text-gray-900 text-lg">Gmail Storage Inventory</h3>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                {inventory.length} Total Gmails
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              Complete A–Z list of all Google storage accounts, editable capacity, and last login status
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {/* Auto Update Sync Button */}
            <button
              onClick={autoGmailUpdateBtn}
              disabled={autoUpdating}
              title="Sync inventory allocations"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold transition active:scale-95 disabled:opacity-50 cursor-pointer shadow-2xs"
            >
              <IoReload className={`text-sm ${autoUpdating ? "animate-spin text-indigo-600" : ""}`} />
              <span>{autoUpdating ? "Syncing..." : "Auto Sync"}</span>
            </button>

            {/* Refresh Button */}
            <button
              onClick={getData}
              disabled={loading}
              title="Refresh inventory records"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold transition active:scale-95 disabled:opacity-50 cursor-pointer shadow-2xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-indigo-600" : ""}`} />
              <span>Refresh</span>
            </button>

            {/* Add New Gmail Button */}
            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Gmail</span>
            </button>
          </div>
        </div>

        {/* Filter & Sort Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          {/* Search Box */}
          <div className="relative lg:col-span-5">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search Gmail address..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors shadow-2xs"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer p-0.5"
              >
                <RxCross2 className="text-sm" />
              </button>
            )}
          </div>

          {/* Quick Sort Toggle Pill */}
          <div className="lg:col-span-4 flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-400 shrink-0">Sort By:</span>
            <GmailOrderByToggle
              options={INVENTORY_SORT_OPTIONS}
              orderBy={orderBy}
              setOrderBy={(field) => {
                setOrderBy(field);
                setSortDirection(field === "last_login" || field === "used_space" ? "desc" : "asc");
                setCurrentPage(1);
              }}
            />
          </div>

          {/* Page Size Selector */}
          <div className="lg:col-span-3 flex items-center justify-end gap-2 text-xs text-gray-500">
            <span className="shrink-0 font-medium">Show:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                const val = e.target.value === "all" ? "all" : Number(e.target.value);
                setPageSize(val);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-700 focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors cursor-pointer shadow-2xs"
            >
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
              <option value="all">View All</option>
            </select>
          </div>
        </div>
      </div>

      {/* DataTable */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-gray-50/75 border-b border-gray-100 select-none">
            <tr>
              <th className="px-6 py-3.5 text-[11px] font-bold text-gray-400 uppercase tracking-wider w-16">
                #SL
              </th>
              <th
                onClick={() => handleSort("email")}
                className="px-6 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wider cursor-pointer hover:text-indigo-600 transition-colors group"
              >
                <div className="flex items-center gap-1.5">
                  <span>Gmail</span>
                  {orderBy === "email" ? (
                    sortDirection === "asc" ? (
                      <ChevronUp className="w-3.5 h-3.5 text-indigo-600" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-indigo-600" />
                    )
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-gray-300 group-hover:text-gray-500" />
                  )}
                </div>
              </th>
              <th
                onClick={() => handleSort("used_space")}
                className="px-6 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wider cursor-pointer hover:text-indigo-600 transition-colors group"
              >
                <div className="flex items-center gap-1.5">
                  <span>Capacity</span>
                  {orderBy === "used_space" ? (
                    sortDirection === "asc" ? (
                      <ChevronUp className="w-3.5 h-3.5 text-indigo-600" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-indigo-600" />
                    )
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-gray-300 group-hover:text-gray-500" />
                  )}
                </div>
              </th>
              <th
                onClick={() => handleSort("last_login")}
                className="px-6 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wider cursor-pointer hover:text-indigo-600 transition-colors group"
              >
                <div className="flex items-center gap-1.5">
                  <span>Last Login</span>
                  {orderBy === "last_login" ? (
                    sortDirection === "asc" ? (
                      <ChevronUp className="w-3.5 h-3.5 text-indigo-600" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-indigo-600" />
                    )
                  ) : (
                    <ChevronsUpDown className="w-3.5 h-3.5 text-gray-300 group-hover:text-gray-500" />
                  )}
                </div>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="py-20 text-center">
                  <Loader2 className="w-8 h-8 animate-spin mx-auto text-indigo-600" />
                  <p className="text-xs text-gray-400 mt-2 font-medium">Loading Gmail inventory...</p>
                </td>
              </tr>
            ) : paginatedInventory.length > 0 ? (
              paginatedInventory.map((item, index) => {
                const emailAddress = item.email || item.name || "";
                const rowKey = item.uid || emailAddress;
                const isCopied = copiedId === rowKey;
                const globalIndex =
                  pageSize === "all"
                    ? index + 1
                    : (validCurrentPage - 1) * effectivePageSize + index + 1;

                const totalCapacityGB = parseFloat(item.capacity_gb) || 15;
                const usedGB = parseFloat(item.used_space) || 0;
                const freeGB = Math.max(0, totalCapacityGB - usedGB);
                const percentage = Math.min(100, Math.round((usedGB / totalCapacityGB) * 100));

                let barColor = "bg-emerald-500";
                let freeTextClass = "text-emerald-600";
                if (percentage >= 95) {
                  barColor = "bg-rose-500";
                  freeTextClass = "text-rose-600";
                } else if (percentage >= 80) {
                  barColor = "bg-amber-500";
                  freeTextClass = "text-amber-600";
                }

                return (
                  <tr key={rowKey} className="hover:bg-indigo-50/20 transition-colors">
                    {/* #SL */}
                    <td className="px-6 py-4 text-xs font-bold text-gray-400">
                      {globalIndex}
                    </td>

                    {/* Gmail with 1-click copy */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-gray-800 lowercase">
                          {emailAddress}
                        </span>
                        <button
                          onClick={() => handleCopyEmail(rowKey, emailAddress)}
                          title={isCopied ? "Copied!" : "Copy email address"}
                          className="p-1 text-gray-400 hover:text-indigo-600 rounded transition cursor-pointer"
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>

                    {/* Capacity with Edit Button */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex flex-col gap-1.5 min-w-[170px] max-w-[220px] flex-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-bold text-gray-800">
                              {Number(usedGB.toFixed(2))} / {Number(totalCapacityGB.toFixed(2))} GB
                            </span>
                            <span className={`text-[11px] font-semibold ${freeTextClass}`}>
                              {freeGB <= 0.01 ? "Full" : `${Number(freeGB.toFixed(2))} GB free`}
                            </span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </div>

                        <button
                          onClick={() => openEditCapacityModal(item)}
                          title="Edit Capacity"
                          className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white border border-indigo-200 transition-all cursor-pointer shrink-0 shadow-2xs"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Last Login */}
                    <td className="px-6 py-4">
                      <LastLoginTime
                        getData={getData}
                        id={item.id}
                        last_login={item.last_login}
                        type={item.sourceTable || "inventory"}
                      />
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={4} className="px-6 py-16 text-center text-gray-400">
                  <p className="text-sm font-semibold text-gray-600">No Gmail accounts found</p>
                  <p className="text-xs text-gray-400 mt-1">
                    No accounts matched your search keyword &apos;{search}&apos;.
                  </p>
                  <button
                    onClick={() => {
                      setSearch("");
                      setCurrentPage(1);
                    }}
                    className="mt-3 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 text-xs font-semibold transition cursor-pointer"
                  >
                    Clear Search
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {totalItems > 0 && (
        <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <span className="text-gray-400">
            Showing <span className="font-bold text-gray-700">{startRecord}</span> to{" "}
            <span className="font-bold text-gray-700">{endRecord}</span> of{" "}
            <span className="font-bold text-gray-700">{totalItems}</span> Gmail accounts
          </span>

          {totalPages > 1 && pageSize !== "all" && (
            <div className="flex items-center gap-1.5 select-none">
              <button
                onClick={() => setCurrentPage(1)}
                disabled={validCurrentPage === 1}
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-medium transition cursor-pointer text-gray-700"
              >
                « First
              </button>

              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={validCurrentPage === 1}
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-medium transition cursor-pointer text-gray-700"
              >
                ‹ Prev
              </button>

              {paginationRange.map((p, idx) => {
                if (p === "...") {
                  return (
                    <span key={`ellipsis-${idx}`} className="px-1 text-gray-400 font-bold">
                      ...
                    </span>
                  );
                }

                return (
                  <button
                    key={p}
                    onClick={() => setCurrentPage(p)}
                    className={`w-8 h-8 rounded-lg font-semibold transition cursor-pointer flex items-center justify-center ${
                      p === validCurrentPage
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-white hover:bg-gray-50 text-gray-700 border border-gray-200"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={validCurrentPage === totalPages}
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-medium transition cursor-pointer text-gray-700"
              >
                Next ›
              </button>

              <button
                onClick={() => setCurrentPage(totalPages)}
                disabled={validCurrentPage === totalPages}
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-medium transition cursor-pointer text-gray-700"
              >
                Last »
              </button>
            </div>
          )}
        </div>
      )}

      {/* Add New Gmail Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex justify-center items-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-2xl shadow-xl w-full max-w-md border border-gray-100">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-gray-900">Register New Gmail</h4>
                  <p className="text-xs text-gray-400">Add account to storage inventory pool</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg cursor-pointer"
              >
                <RxCross2 className="text-lg" />
              </button>
            </div>

            <form onSubmit={handleAddNewGmail} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Gmail Account Address
                </label>
                <input
                  type="email"
                  placeholder="e.g. storageaccount@gmail.com"
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors"
                  value={newGmail}
                  onChange={(e) => setNewGmail(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingGmail || !newGmail.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {addingGmail ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Add to Inventory</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Capacity Modal */}
      {editingItem && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex justify-center items-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-2xl shadow-xl w-full max-w-md border border-gray-100">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-base font-bold text-gray-900">Edit Storage Capacity</h4>
                  <p className="text-xs text-gray-500 truncate lowercase">
                    {editingItem.email || editingItem.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingItem(null)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg cursor-pointer shrink-0"
              >
                <RxCross2 className="text-lg" />
              </button>
            </div>

            <form onSubmit={handleSaveCapacity} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Used Space (GB)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editUsedSpace}
                    onChange={(e) => setEditUsedSpace(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors"
                    required
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Total Capacity (GB)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={editCapacityGB}
                    onChange={(e) => setEditCapacityGB(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors"
                    required
                  />
                </div>
              </div>

              {/* Quick Total Capacity Presets */}
              <div>
                <span className="block text-[11px] font-semibold text-gray-400 mb-1.5">
                  Quick Capacity Presets:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CAPACITY_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setEditCapacityGB(String(preset.value))}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                        Number(editCapacityGB) === preset.value
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Preview Box */}
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-gray-700">
                    {Number(previewUsed.toFixed(2))} / {Number(previewCap.toFixed(2))} GB
                  </span>
                  <span className="font-semibold text-indigo-600">
                    {previewFree <= 0.01
                      ? "Full"
                      : `${Number(previewFree.toFixed(2))} GB free`}{" "}
                    ({previewPct}%)
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      previewPct >= 95
                        ? "bg-rose-500"
                        : previewPct >= 80
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                    }`}
                    style={{ width: `${previewPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCapacity}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {savingCapacity ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Capacity</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Auto Sync Countdown & Progress Tracker Modal */}
      <AutoSyncProgressModal
        isOpen={syncModalOpen}
        status={syncStatus}
        errorMessage={syncError}
        estimatedSeconds={estimatedSyncSeconds}
        onClose={() => setSyncModalOpen(false)}
      />
    </div>
  );
}
