"use client";

import React, { useState, useMemo } from "react";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Loader2,
  Copy,
  Check,
  RefreshCw,
  Calendar,
  Mail,
  AudioLines,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  AlertCircle,
  Clock,
  CheckCircle2,
} from "lucide-react";
import Swal from "sweetalert2";

// Normalize a date string (YYYY-MM-DD or ISO timestamp from Sheets) to YYYY-MM-DD
function toDateInputValue(raw) {
  if (!raw) return "";
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return "";
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, "0");
  const d = String(parsed.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDaysUntilReset(raw) {
  const dateStr = toDateInputValue(raw);
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

function formatDisplayDate(raw) {
  const dateStr = toDateInputValue(raw);
  if (!dateStr) return "Not set";
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getStatusInfo(days) {
  if (days === null) {
    return {
      key: "unknown",
      label: "No Date",
      badgeClass: "bg-gray-50 text-gray-600 border-gray-200",
      icon: Clock,
    };
  }
  if (days < 0) {
    const abs = Math.abs(days);
    return {
      key: "due",
      label: `Reset Due (${abs}d ago)`,
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      icon: AlertCircle,
    };
  }
  if (days === 0) {
    return {
      key: "due",
      label: "Resets Today!",
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      icon: AlertCircle,
    };
  }
  if (days <= 7) {
    return {
      key: "soon",
      label: `In ${days} day${days === 1 ? "" : "s"}`,
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      icon: Clock,
    };
  }
  return {
    key: "upcoming",
    label: `In ${days} days`,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: CheckCircle2,
  };
}

export default function ElevenLabsDataTable({
  initialRecords = [],
  gmailOptions = [],
}) {
  const [records, setRecords] = useState(initialRecords);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("reset_date");
  const [sortDir, setSortDir] = useState("asc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [copiedId, setCopiedId] = useState(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [formEmail, setFormEmail] = useState("");
  const [formResetDate, setFormResetDate] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [emailSearch, setEmailSearch] = useState("");
  const [isCustomEmail, setIsCustomEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const filteredGmailOptions = useMemo(() => {
    const q = emailSearch.trim().toLowerCase();
    if (!q) return gmailOptions;
    return gmailOptions.filter((email) => email.toLowerCase().includes(q));
  }, [gmailOptions, emailSearch]);

  // Compute live summary stats from client state so updates reflect instantly
  const stats = useMemo(() => {
    let due = 0;
    let soon = 0;
    for (const r of records) {
      const days = getDaysUntilReset(r.reset_date);
      if (days !== null) {
        if (days <= 0) due += 1;
        else if (days <= 7) soon += 1;
      }
    }
    return { total: records.length, soon, due };
  }, [records]);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/elevenlabs", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && Array.isArray(json.data)) {
        setRecords(json.data);
      }
    } catch (err) {
      console.error("Failed to fetch ElevenLabs records:", err);
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingRecord(null);
    setFormEmail(gmailOptions[0] || "");
    setFormResetDate("");
    setFormNotes("");
    setEmailSearch("");
    setIsCustomEmail(gmailOptions.length === 0);
    setIsModalOpen(true);
  };

  const openEditModal = (record) => {
    setEditingRecord(record);
    const emailVal = record.email || "";
    const inOptions = gmailOptions.some(
      (opt) => opt.toLowerCase() === emailVal.toLowerCase()
    );
    setIsCustomEmail(!inOptions && emailVal !== "");
    setFormEmail(emailVal);
    setFormResetDate(toDateInputValue(record.reset_date));
    setFormNotes(record.notes || "");
    setEmailSearch("");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingRecord(null);
    setFormEmail("");
    setFormResetDate("");
    setFormNotes("");
    setEmailSearch("");
    setIsCustomEmail(false);
    setSubmitting(false);
  };

  const handleSetQuickDate = (daysToAdd) => {
    const d = new Date();
    d.setDate(d.getDate() + daysToAdd);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    setFormResetDate(`${y}-${m}-${day}`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const email = formEmail.trim();
    const reset_date = formResetDate.trim();
    const notes = formNotes.trim();

    if (!email || !reset_date) {
      Swal.fire({
        title: "Missing Fields",
        text: "Please select a Gmail address and pick a reset date.",
        icon: "warning",
      });
      return;
    }

    setSubmitting(true);
    try {
      const isEdit = Boolean(editingRecord);
      const res = await fetch("/api/elevenlabs", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? { id: editingRecord.id, email, reset_date, notes }
            : { email, reset_date, notes }
        ),
      });

      const json = await res.json();
      if (!res.ok) {
        Swal.fire({
          title: "Error",
          text: json.error || "Something went wrong.",
          icon: "error",
        });
        return;
      }

      closeModal();
      await fetchRecords();
      Swal.fire({
        title: isEdit ? "Updated!" : "Created!",
        text: isEdit
          ? "ElevenLabs reset date updated successfully."
          : "ElevenLabs account added successfully.",
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error("Save ElevenLabs error:", err);
      Swal.fire({
        title: "Error",
        text: "Could not save record. Please try again.",
        icon: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (record) => {
    const confirm = await Swal.fire({
      title: "Delete Record?",
      text: `Remove "${record.email}" from ElevenLabs tracker?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#e11d48",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Yes, delete",
    });

    if (!confirm.isConfirmed) return;

    try {
      const res = await fetch(
        `/api/elevenlabs?id=${encodeURIComponent(record.id)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        Swal.fire({
          title: "Error",
          text: json.error || "Failed to delete record.",
          icon: "error",
        });
        return;
      }

      setRecords((prev) => prev.filter((item) => String(item.id) !== String(record.id)));
      Swal.fire({
        title: "Deleted!",
        text: "ElevenLabs record removed.",
        icon: "success",
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error("Delete ElevenLabs error:", err);
      Swal.fire({
        title: "Error",
        text: "Could not delete record.",
        icon: "error",
      });
    }
  };

  const handleCopyEmail = (id, email) => {
    if (!email) return;
    navigator.clipboard.writeText(email);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  const renderSortIcon = (col) => {
    if (sortBy !== col) {
      return <ChevronsUpDown className="w-3.5 h-3.5 text-gray-300" />;
    }
    return sortDir === "asc" ? (
      <ChevronUp className="w-3.5 h-3.5 text-violet-600" />
    ) : (
      <ChevronDown className="w-3.5 h-3.5 text-violet-600" />
    );
  };

  const filteredRecords = useMemo(() => {
    let list = records.map((r) => {
      const days = getDaysUntilReset(r.reset_date);
      return { ...r, _days: days, _status: getStatusInfo(days) };
    });

    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(
        (r) =>
          (r.email || "").toLowerCase().includes(q) ||
          (r.notes || "").toLowerCase().includes(q) ||
          formatDisplayDate(r.reset_date).toLowerCase().includes(q)
      );
    }

    if (statusFilter !== "all") {
      list = list.filter((r) => r._status.key === statusFilter);
    }

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "reset_date") {
        const da = a._days === null ? 999999 : a._days;
        const db = b._days === null ? 999999 : b._days;
        cmp = da - db;
      } else if (sortBy === "email") {
        cmp = String(a.email || "").localeCompare(String(b.email || ""));
      } else if (sortBy === "created_at") {
        cmp =
          new Date(a.created_at || 0).getTime() -
          new Date(b.created_at || 0).getTime();
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [records, search, statusFilter, sortBy, sortDir]);

  // Pagination calculation
  const totalItems = filteredRecords.length;
  const effectivePageSize = pageSize === "all" ? totalItems || 1 : Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / effectivePageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedRecords = useMemo(() => {
    if (pageSize === "all") return filteredRecords;
    const from = (validCurrentPage - 1) * effectivePageSize;
    return filteredRecords.slice(from, from + effectivePageSize);
  }, [filteredRecords, validCurrentPage, effectivePageSize, pageSize]);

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
  const endRecord =
    pageSize === "all"
      ? totalItems
      : Math.min(validCurrentPage * effectivePageSize, totalItems);

  return (
    <div className="space-y-6">
      {/* Live Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-2xs hover:shadow-md transition-all duration-300 border-l-4 border-l-violet-600 group">
          <div className="flex justify-between items-start">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
              Tracked ElevenLabs
            </span>
            <div className="p-2 rounded-xl border bg-violet-50/80 border-violet-100 shadow-2xs group-hover:scale-110 transition-transform">
              <AudioLines className="w-5 h-5 text-violet-600" />
            </div>
          </div>
          <div className="text-3xl font-black mt-3 tracking-tight text-violet-700">
            {stats.total}
          </div>
          <p className="text-[11px] font-medium text-gray-400 mt-2">
            Total Gmail accounts linked
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-2xs hover:shadow-md transition-all duration-300 border-l-4 border-l-amber-500 group">
          <div className="flex justify-between items-start">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
              Resetting Soon (≤ 7 Days)
            </span>
            <div className="p-2 rounded-xl border bg-amber-50/80 border-amber-100 shadow-2xs group-hover:scale-110 transition-transform">
              <Clock className="w-5 h-5 text-amber-600" />
            </div>
          </div>
          <div className="text-3xl font-black mt-3 tracking-tight text-amber-600">
            {stats.soon}
          </div>
          <p className="text-[11px] font-medium text-gray-400 mt-2">
            Upcoming credit resets
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-2xs hover:shadow-md transition-all duration-300 border-l-4 border-l-rose-500 group">
          <div className="flex justify-between items-start">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
              Reset Due / Today
            </span>
            <div className="p-2 rounded-xl border bg-rose-50/80 border-rose-100 shadow-2xs group-hover:scale-110 transition-transform">
              <AlertCircle className="w-5 h-5 text-rose-600" />
            </div>
          </div>
          <div className="text-3xl font-black mt-3 tracking-tight text-rose-600">
            {stats.due}
          </div>
          <p className="text-[11px] font-medium text-gray-400 mt-2">
            Ready to use or update date
          </p>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-2xs overflow-hidden">
        {/* Toolbar */}
        <div className="p-5 border-b border-gray-100 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-100 flex items-center justify-center">
                  <AudioLines className="w-5 h-5 text-violet-600" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    ElevenLabs Accounts & Reset Dates
                  </h2>
                  <p className="text-xs text-gray-400">
                    Select Gmail, track monthly reset dates, and manage notes
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <button
                onClick={fetchRecords}
                disabled={loading}
                className="cursor-pointer inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-gray-700 bg-gray-50 hover:bg-gray-100 border border-gray-200 transition-colors disabled:opacity-60"
                title="Refresh data"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>

              <button
                onClick={openCreateModal}
                className="cursor-pointer flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-violet-600 hover:bg-violet-700 shadow-sm shadow-violet-500/20 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Add ElevenLabs Account</span>
              </button>
            </div>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search by Gmail, date or note..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50/70 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: "all", label: "All" },
                { id: "due", label: "Reset Due" },
                { id: "soon", label: "Soon (≤ 7d)" },
                { id: "upcoming", label: "Upcoming" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setCurrentPage(1);
                  }}
                  className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                    statusFilter === tab.id
                      ? "bg-violet-50 text-violet-700 border-violet-200"
                      : "bg-white text-gray-500 border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <select
                value={pageSize}
                onChange={(e) => {
                  const val = e.target.value;
                  setPageSize(val === "all" ? "all" : Number(val));
                  setCurrentPage(1);
                }}
                aria-label="Rows per page"
                className="cursor-pointer ml-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-gray-600 border border-gray-200 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value="all">All</option>
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-100 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                <th className="px-5 py-3.5 w-12">#</th>
                <th className="px-5 py-3.5">
                  <button
                    onClick={() => handleSort("email")}
                    className="cursor-pointer inline-flex items-center gap-1.5 hover:text-gray-800"
                  >
                    Gmail Account {renderSortIcon("email")}
                  </button>
                </th>
                <th className="px-5 py-3.5">
                  <button
                    onClick={() => handleSort("reset_date")}
                    className="cursor-pointer inline-flex items-center gap-1.5 hover:text-gray-800"
                  >
                    Reset Date {renderSortIcon("reset_date")}
                  </button>
                </th>
                <th className="px-5 py-3.5">Status / Countdown</th>
                <th className="px-5 py-3.5">Notes</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-14 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-violet-50 border border-violet-100 flex items-center justify-center">
                        <AudioLines className="w-6 h-6 text-violet-500" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-800">
                          {records.length === 0
                            ? "No ElevenLabs accounts added yet"
                            : "No matching records found"}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {records.length === 0
                            ? "Add a Gmail and its ElevenLabs reset date to start tracking."
                            : "Try changing your search or status filter."}
                        </p>
                      </div>
                      {records.length === 0 && (
                        <button
                          onClick={openCreateModal}
                          className="cursor-pointer mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-violet-600 hover:bg-violet-700 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add First Account</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((item, idx) => {
                  const StatusIcon = item._status.icon;
                  const rowNumber =
                    pageSize === "all"
                      ? idx + 1
                      : (validCurrentPage - 1) * effectivePageSize + idx + 1;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-violet-50/20 transition-colors"
                    >
                      <td className="px-5 py-3.5 text-xs font-semibold text-gray-400">
                        {rowNumber}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0">
                            <Mail className="w-4 h-4 text-rose-500" />
                          </div>
                          <span className="font-semibold text-gray-900 break-all">
                            {item.email}
                          </span>
                          <button
                            onClick={() => handleCopyEmail(item.id, item.email)}
                            className="cursor-pointer p-1 rounded-md text-gray-400 hover:text-violet-600 hover:bg-violet-50 transition-colors shrink-0"
                            title="Copy Gmail"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="inline-flex items-center gap-1.5 font-semibold text-gray-800">
                          <Calendar className="w-3.5 h-3.5 text-violet-500" />
                          <span>{formatDisplayDate(item.reset_date)}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${item._status.badgeClass}`}
                        >
                          <StatusIcon className="w-3.5 h-3.5" />
                          {item._status.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-gray-500 max-w-xs truncate">
                        {item.notes || <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(item)}
                            className="cursor-pointer p-2 rounded-lg text-blue-600 bg-blue-50/70 hover:bg-blue-100 border border-blue-100 transition-colors"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(item)}
                            className="cursor-pointer p-2 rounded-lg text-rose-600 bg-rose-50/70 hover:bg-rose-100 border border-rose-100 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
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
              <span className="font-bold text-gray-700">{totalItems}</span> accounts
            </span>

            {totalPages > 1 && pageSize !== "all" && (
              <div className="flex items-center gap-1.5 select-none flex-wrap justify-center">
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
                          ? "bg-violet-600 text-white shadow-xs"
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
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-violet-50/40">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-violet-100 flex items-center justify-center">
                  <AudioLines className="w-5 h-5 text-violet-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">
                    {editingRecord
                      ? "Edit ElevenLabs Account"
                      : "Add ElevenLabs Account"}
                  </h3>
                  <p className="text-xs text-gray-500">
                    Link a Gmail and set its reset date
                  </p>
                </div>
              </div>
              <button
                onClick={closeModal}
                className="cursor-pointer p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Gmail Field */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Gmail Account *
                  </label>
                  {gmailOptions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomEmail((prev) => !prev);
                        setEmailSearch("");
                        setFormEmail(isCustomEmail ? gmailOptions[0] || "" : "");
                      }}
                      className="cursor-pointer text-[11px] font-semibold text-violet-600 hover:text-violet-800"
                    >
                      {isCustomEmail ? "Select from list" : "Enter custom Gmail"}
                    </button>
                  )}
                </div>

                {!isCustomEmail && gmailOptions.length > 0 ? (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={emailSearch}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEmailSearch(val);
                          const q = val.trim().toLowerCase();
                          const matches = q
                            ? gmailOptions.filter((em) => em.toLowerCase().includes(q))
                            : gmailOptions;
                          if (matches.length === 1) {
                            setFormEmail(matches[0]);
                          } else if (
                            matches.length > 0 &&
                            !matches.some((em) => em === formEmail)
                          ) {
                            setFormEmail(matches[0]);
                          }
                        }}
                        placeholder="Search Gmail before selecting..."
                        className="w-full pl-9 pr-16 py-2 text-xs bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all"
                      />
                      {emailSearch && (
                        <button
                          type="button"
                          onClick={() => setEmailSearch("")}
                          className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-gray-400 hover:text-gray-700"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <select
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 text-sm bg-gray-50/70 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all"
                    >
                      {filteredGmailOptions.length === 0 ? (
                        <option value="">No matching Gmail found</option>
                      ) : (
                        <>
                          <option value="">-- Select a Gmail --</option>
                          {filteredGmailOptions.map((email) => (
                            <option key={email} value={email}>
                              {email}
                            </option>
                          ))}
                        </>
                      )}
                    </select>

                    {emailSearch.trim() && (
                      <p className="text-[11px] text-gray-400">
                        Showing{" "}
                        <span className="font-semibold text-violet-600">
                          {filteredGmailOptions.length}
                        </span>{" "}
                        of {gmailOptions.length} Gmail accounts
                      </p>
                    )}
                  </div>
                ) : (
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    required
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50/70 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all"
                  />
                )}
              </div>

              {/* Reset Date Field */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    ElevenLabs Reset Date *
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSetQuickDate(7)}
                      className="cursor-pointer text-[10px] font-semibold px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 hover:bg-violet-100 hover:text-violet-700"
                    >
                      +7d
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetQuickDate(30)}
                      className="cursor-pointer text-[10px] font-semibold px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 hover:bg-violet-100 hover:text-violet-700"
                    >
                      +30d
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  value={formResetDate}
                  onChange={(e) => setFormResetDate(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50/70 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all"
                />
              </div>

              {/* Notes Field */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="e.g., 10k credits remaining, Free plan"
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50/70 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all"
                />
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="cursor-pointer px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-violet-600 hover:bg-violet-700 shadow-sm shadow-violet-500/20 transition-all disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingRecord ? "Save Changes" : "Create Record"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
