"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

interface AppUser {
  id: number;
  email: string;
  name: string;
  accountType: "sso" | "email";
  hasPassword: boolean;
  role: "admin" | "site_admin" | "user";
  businessUnits: string[];
  isActive: boolean;
  createdAt: string;
}

interface BusinessUnit {
  id: number;
  name: string;
  code: string;
  isActive: boolean;
}

interface UserFormState {
  accountType: "sso" | "email";
  email: string;
  name: string;
  password: string;
  removePassword: boolean;
  role: "admin" | "site_admin" | "user";
  isActive: boolean;
  businessUnits: string[];
}

const emptyForm: UserFormState = {
  accountType: "sso",
  email: "",
  name: "",
  password: "",
  removePassword: false,
  role: "user",
  isActive: true,
  businessUnits: [],
};

function generateStrongPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export default function AccountsPage() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>([]);
  const [form, setForm] = useState<UserFormState>(emptyForm);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  // Search, column filters, and sorting
  const [searchQuery, setSearchQuery] = useState("");
  const [emailFilter, setEmailFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "sso" | "email">("all");
  const [nameFilter, setNameFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "admin" | "site_admin" | "user">("all");
  const [buFilter, setBuFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [sortCol, setSortCol] = useState<
    "email" | "name" | "accountType" | "role" | "businessUnits" | "status"
  >("email");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  async function reloadUsers() {
    const res = await fetch("/api/accounts");
    if (res.status === 403) {
      setForbidden(true);
      return;
    }
    if (res.ok) {
      setUsers(await res.json());
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/accounts").then(async (res) => ({
        status: res.status,
        data: res.ok ? await res.json() : [],
      })),
      fetch("/api/business-units")
        .then((res) => (res.ok ? res.json() : []))
        .catch(() => []),
    ])
      .then(([accountsRes, unitsData]) => {
        if (!active) return;
        if (accountsRes.status === 403) {
          setForbidden(true);
        } else {
          setUsers(accountsRes.data);
        }
        setBusinessUnits(unitsData);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openAddModal() {
    setForm(emptyForm);
    setEditingUser(null);
    setShowPassword(false);
    setModalOpen(true);
  }

  function openEditModal(user: AppUser) {
    setForm({
      accountType: user.accountType,
      email: user.email,
      name: user.name,
      password: "",
      removePassword: false,
      role: user.role,
      isActive: user.isActive,
      businessUnits: [...user.businessUnits],
    });
    setEditingUser(user);
    setShowPassword(false);
    setModalOpen(true);
  }

  function closeModal() {
    setForm(emptyForm);
    setEditingUser(null);
    setShowPassword(false);
    setModalOpen(false);
  }

  function handleAccountTypeChange(nextType: "sso" | "email") {
    if (
      form.accountType === "email" &&
      nextType === "sso" &&
      (form.password || editingUser?.hasPassword)
    ) {
      if (
        !confirm(
          "Switching to SSO will remove any backup password for this account. Continue?"
        )
      ) {
        return;
      }
    }
    setForm((prev) => ({
      ...prev,
      accountType: nextType,
      password: "",
      removePassword: false,
    }));
    setShowPassword(false);
  }

  function toggleBusinessUnit(code: string) {
    setForm((prev) => {
      const exists = prev.businessUnits.includes(code);
      return {
        ...prev,
        businessUnits: exists
          ? prev.businessUnits.filter((c) => c !== code)
          : [...prev.businessUnits, code],
      };
    });
  }

  function handleGeneratePassword() {
    const generated = generateStrongPassword(12);
    setForm((prev) => ({ ...prev, password: generated, removePassword: false }));
    setShowPassword(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.email.trim() || !form.name.trim()) {
      toast.error("Email and Name are required");
      return;
    }
    if (form.accountType === "email" && form.password && form.password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    setSaving(true);
    try {
      const method = editingUser ? "PUT" : "POST";
      const payload = {
        ...(editingUser ? { id: editingUser.id } : {}),
        accountType: form.accountType,
        email: form.email.trim().toLowerCase(),
        name: form.name.trim(),
        password: form.accountType === "email" ? form.password : "",
        removePassword: form.accountType === "email" ? form.removePassword : false,
        role: form.role,
        isActive: form.isActive,
        businessUnits: form.role === "admin" ? [] : form.businessUnits,
      };

      const res = await fetch("/api/accounts", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to save user");
        return;
      }

      toast.success(editingUser ? "User updated" : "User created");
      closeModal();
      await reloadUsers();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingUser) return;
    if (!confirm(`Are you sure you want to delete ${editingUser.email}?`)) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/accounts?id=${editingUser.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed to delete user");
        return;
      }
      toast.success("User deleted");
      closeModal();
      await reloadUsers();
    } finally {
      setSaving(false);
    }
  }

  const isSso = form.accountType === "sso";

  const buFilterOptions = useMemo(() => {
    const codes = new Set<string>();
    for (const bu of businessUnits) {
      if (bu.code) codes.add(bu.code.toUpperCase());
    }
    for (const u of users) {
      for (const c of u.businessUnits || []) {
        if (c) codes.add(c.toUpperCase());
      }
    }
    return Array.from(codes).sort();
  }, [businessUnits, users]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      emailFilter.trim() ||
      typeFilter !== "all" ||
      nameFilter.trim() ||
      roleFilter !== "all" ||
      buFilter !== "all" ||
      statusFilter !== "all"
  );

  function clearFilters() {
    setSearchQuery("");
    setEmailFilter("");
    setTypeFilter("all");
    setNameFilter("");
    setRoleFilter("all");
    setBuFilter("all");
    setStatusFilter("all");
  }

  function toggleSort(
    col: "email" | "name" | "accountType" | "role" | "businessUnits" | "status"
  ) {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
  }

  function roleLabel(role: AppUser["role"]): string {
    if (role === "admin") return "System Admin";
    if (role === "site_admin") return "Site Admin";
    return "General";
  }

  const visibleUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const ef = emailFilter.trim().toLowerCase();
    const nf = nameFilter.trim().toLowerCase();

    const filtered = users.filter((u) => {
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
        return false;
      }
      if (ef && !u.email.toLowerCase().includes(ef)) return false;
      if (typeFilter !== "all" && u.accountType !== typeFilter) return false;
      if (nf && !u.name.toLowerCase().includes(nf)) return false;
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (buFilter === "__ALL_ADMIN__") {
        if (u.role !== "admin") return false;
      } else if (buFilter !== "all") {
        if (u.role === "admin" || !u.businessUnits.includes(buFilter)) return false;
      }
      if (statusFilter === "active" && !u.isActive) return false;
      if (statusFilter === "inactive" && u.isActive) return false;
      return true;
    });

    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let av = "";
      let bv = "";
      if (sortCol === "email") {
        av = a.email.toLowerCase();
        bv = b.email.toLowerCase();
      } else if (sortCol === "name") {
        av = a.name.toLowerCase();
        bv = b.name.toLowerCase();
      } else if (sortCol === "accountType") {
        av = a.accountType;
        bv = b.accountType;
      } else if (sortCol === "role") {
        av = roleLabel(a.role).toLowerCase();
        bv = roleLabel(b.role).toLowerCase();
      } else if (sortCol === "businessUnits") {
        av = a.role === "admin" ? "all (system admin)" : a.businessUnits.join(",").toLowerCase();
        bv = b.role === "admin" ? "all (system admin)" : b.businessUnits.join(",").toLowerCase();
      } else if (sortCol === "status") {
        av = a.isActive ? "active" : "inactive";
        bv = b.isActive ? "active" : "inactive";
      }
      return av.localeCompare(bv) * dir;
    });
  }, [
    users,
    searchQuery,
    emailFilter,
    typeFilter,
    nameFilter,
    roleFilter,
    buFilter,
    statusFilter,
    sortCol,
    sortDir,
  ]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] bg-[#f5f6f8]">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] bg-[#f5f6f8]">
        <div className="text-center space-y-3 bg-white border border-gray-200 rounded-xl p-8 shadow-sm">
          <h2 className="text-xl font-bold text-gray-800">Access Denied</h2>
          <p className="text-gray-500 text-sm">
            Only administrators can access Account Management.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-90px)] bg-[#f5f6f8] py-7 px-4 md:px-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <h1 className="text-xl font-bold text-[#8b1d72]">
            Account Management · 帳戶管理
          </h1>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name or email…"
              className="w-60 h-9 bg-white border border-gray-300 rounded-lg px-3 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#8b1d72] focus:border-transparent shadow-sm"
            />
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-lg transition-colors font-semibold text-sm shadow-sm cursor-pointer"
            >
              + Add User
            </button>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#1e3a5f] text-white text-xs uppercase tracking-wider select-none">
                <th
                  onClick={() => toggleSort("email")}
                  className="px-4 py-3.5 text-left font-semibold cursor-pointer hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Email
                  <span className={`ml-1 ${sortCol === "email" ? "text-[#FFCC00]" : "text-white/40"}`}>
                    {sortCol === "email" ? (sortDir === "asc" ? "▲" : "▼") : "⇅"}
                  </span>
                </th>
                <th
                  onClick={() => toggleSort("name")}
                  className="px-4 py-3.5 text-left font-semibold cursor-pointer hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Name
                  <span className={`ml-1 ${sortCol === "name" ? "text-[#FFCC00]" : "text-white/40"}`}>
                    {sortCol === "name" ? (sortDir === "asc" ? "▲" : "▼") : "⇅"}
                  </span>
                </th>
                <th
                  onClick={() => toggleSort("accountType")}
                  className="px-4 py-3.5 text-center font-semibold cursor-pointer hover:bg-white/10 transition-colors whitespace-nowrap w-28"
                >
                  Type
                  <span className={`ml-1 ${sortCol === "accountType" ? "text-[#FFCC00]" : "text-white/40"}`}>
                    {sortCol === "accountType" ? (sortDir === "asc" ? "▲" : "▼") : "⇅"}
                  </span>
                </th>
                <th
                  onClick={() => toggleSort("role")}
                  className="px-4 py-3.5 text-left font-semibold cursor-pointer hover:bg-white/10 transition-colors whitespace-nowrap w-36"
                >
                  Role
                  <span className={`ml-1 ${sortCol === "role" ? "text-[#FFCC00]" : "text-white/40"}`}>
                    {sortCol === "role" ? (sortDir === "asc" ? "▲" : "▼") : "⇅"}
                  </span>
                </th>
                <th
                  onClick={() => toggleSort("businessUnits")}
                  className="px-4 py-3.5 text-left font-semibold cursor-pointer hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Business Units
                  <span className={`ml-1 ${sortCol === "businessUnits" ? "text-[#FFCC00]" : "text-white/40"}`}>
                    {sortCol === "businessUnits" ? (sortDir === "asc" ? "▲" : "▼") : "⇅"}
                  </span>
                </th>
                <th
                  onClick={() => toggleSort("status")}
                  className="px-4 py-3.5 text-center font-semibold cursor-pointer hover:bg-white/10 transition-colors whitespace-nowrap w-28"
                >
                  Status
                  <span className={`ml-1 ${sortCol === "status" ? "text-[#FFCC00]" : "text-white/40"}`}>
                    {sortCol === "status" ? (sortDir === "asc" ? "▲" : "▼") : "⇅"}
                  </span>
                </th>
                <th className="px-4 py-3.5 text-right font-semibold whitespace-nowrap w-24">
                  Actions
                </th>
              </tr>
              <tr className="bg-[#f8fafc] border-b border-gray-200">
                <th className="px-3 py-2 font-normal">
                  <input
                    type="text"
                    value={emailFilter}
                    onChange={(e) => setEmailFilter(e.target.value)}
                    placeholder="Filter email…"
                    className="h-[30px] w-full bg-white border border-gray-300 rounded px-2 text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#8b1d72]"
                  />
                </th>
                <th className="px-3 py-2 font-normal">
                  <input
                    type="text"
                    value={nameFilter}
                    onChange={(e) => setNameFilter(e.target.value)}
                    placeholder="Filter name…"
                    className="h-[30px] w-full bg-white border border-gray-300 rounded px-2 text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#8b1d72]"
                  />
                </th>
                <th className="px-3 py-2 font-normal">
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value as "all" | "sso" | "email")}
                    aria-label="Filter by account type"
                    className="h-[30px] w-full bg-white border border-gray-300 rounded px-2 text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#8b1d72]"
                  >
                    <option value="all">All</option>
                    <option value="sso">SSO</option>
                    <option value="email">Email</option>
                  </select>
                </th>
                <th className="px-3 py-2 font-normal">
                  <select
                    value={roleFilter}
                    onChange={(e) =>
                      setRoleFilter(
                        e.target.value as "all" | "admin" | "site_admin" | "user"
                      )
                    }
                    aria-label="Filter by role"
                    className="h-[30px] w-full bg-white border border-gray-300 rounded px-2 text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#8b1d72]"
                  >
                    <option value="all">All</option>
                    <option value="admin">System Admin</option>
                    <option value="site_admin">Site Admin</option>
                    <option value="user">General</option>
                  </select>
                </th>
                <th className="px-3 py-2 font-normal">
                  <select
                    value={buFilter}
                    onChange={(e) => setBuFilter(e.target.value)}
                    aria-label="Filter by business unit"
                    className="h-[30px] w-full bg-white border border-gray-300 rounded px-2 text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#8b1d72]"
                  >
                    <option value="all">All</option>
                    <option value="__ALL_ADMIN__">All (System Admin)</option>
                    {buFilterOptions.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </th>
                <th className="px-3 py-2 font-normal">
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as "all" | "active" | "inactive")
                    }
                    aria-label="Filter by status"
                    className="h-[30px] w-full bg-white border border-gray-300 rounded px-2 text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#8b1d72]"
                  >
                    <option value="all">All</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </th>
                <th className="px-3 py-2 text-right font-normal">
                  <button
                    type="button"
                    disabled={!hasActiveFilters}
                    onClick={clearFilters}
                    className="h-[30px] px-3 rounded border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    Clear
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-gray-400">
                    {users.length === 0
                      ? 'No accounts found. Click "+ Add User" to add one.'
                      : "No accounts match the current search or filters."}
                  </td>
                </tr>
              ) : (
                visibleUsers.map((user) => (
                  <tr
                    key={user.id}
                    className="border-t border-gray-100 hover:bg-gray-50/80 transition-colors"
                  >
                    <td className="px-4 py-3.5 text-gray-800 font-medium">
                      {user.email}
                    </td>
                    <td className="px-4 py-3.5 text-gray-800">{user.name}</td>
                    <td className="px-4 py-3.5 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          user.accountType === "sso"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-gray-200 text-gray-700"
                        }`}
                      >
                        {user.accountType === "sso" ? "SSO" : "Email"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          user.role === "admin"
                            ? "bg-red-100 text-red-700"
                            : user.role === "site_admin"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-green-100 text-green-700"
                        }`}
                      >
                        {roleLabel(user.role)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {user.role === "admin" ? (
                        <span className="text-xs text-gray-500">All (System Admin)</span>
                      ) : user.businessUnits.length === 0 ? (
                        <span className="text-xs text-gray-400">-</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {user.businessUnits.map((code) => (
                            <span
                              key={code}
                              className="inline-block px-2 py-0.5 rounded-full bg-[#1e3a5f] text-white text-[11px] font-bold font-mono"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          user.isActive
                            ? "bg-[#dcfce7] text-[#15803d]"
                            : "bg-gray-200 text-gray-600"
                        }`}
                      >
                        {user.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(user)}
                        className="px-4 py-1.5 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
            <h2 className="text-lg font-bold text-[#1c1917] mb-4">
              {editingUser ? "Edit User" : "Add User"}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                  Account Type
                </label>
                <select
                  value={form.accountType}
                  onChange={(e) =>
                    handleAccountTypeChange(e.target.value as "sso" | "email")
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#8b1d72] focus:border-transparent"
                >
                  <option value="sso">SSO - AEON Delight Email</option>
                  <option value="email">Email - Email One-Time Password</option>
                </select>
                <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
                  {isSso
                    ? "Signs in with their AEON Delight (Asia) Microsoft account — no password is stored here. The email is checked against the company directory when you save. 以公司 Microsoft 帳戶登入，儲存時會核對公司目錄。"
                    : "Signs in with a 6-digit email verification code (or an optional backup password). 以電郵 6 位驗證碼登入（可選設後備密碼）。"}
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  maxLength={100}
                  placeholder="user@aeondelightasia.com"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#8b1d72] focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  maxLength={100}
                  placeholder="Full Name"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#8b1d72] focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                  Password (≥ 6 characters)
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={isSso ? "" : form.password}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          password: e.target.value,
                          removePassword: false,
                        })
                      }
                      disabled={isSso}
                      placeholder={
                        isSso
                          ? "Not used (SSO account)"
                          : editingUser?.hasPassword
                          ? "Leave blank to keep existing"
                          : "Optional backup password"
                      }
                      className="w-full border border-gray-300 rounded-lg pl-3 pr-9 py-2 text-sm disabled:bg-gray-100 disabled:text-gray-400 focus:ring-2 focus:ring-[#8b1d72] focus:border-transparent"
                    />
                    <button
                      type="button"
                      disabled={isSso}
                      onClick={() => setShowPassword((v) => !v)}
                      title={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 disabled:opacity-40 cursor-pointer"
                    >
                      {showPassword ? "🙈" : "👁"}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={isSso}
                    onClick={handleGeneratePassword}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Generate
                  </button>
                </div>
                {!isSso && editingUser?.hasPassword && (
                  <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                    <input
                      type="checkbox"
                      checked={form.removePassword}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          removePassword: e.target.checked,
                          password: e.target.checked ? "" : form.password,
                        })
                      }
                      className="h-3.5 w-3.5 rounded border-gray-300"
                    />
                    Remove the backup password
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                  Role
                </label>
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      role: e.target.value as "admin" | "site_admin" | "user",
                    })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#8b1d72] focus:border-transparent"
                >
                  <option value="user">General — view only</option>
                  <option value="site_admin">Site Admin — manage staff &amp; log sheet</option>
                  <option value="admin">System Admin — full access, all business units</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <input
                  id="acct-active"
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600"
                />
                <label htmlFor="acct-active" className="text-sm font-medium text-gray-700">
                  Active
                </label>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                  Business Unit Access
                </div>
                {form.role === "admin" ? (
                  <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                    All business units (System Admin)
                  </p>
                ) : businessUnits.length === 0 ? (
                  <p className="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                    No business units configured yet (Configuration → Business Units).
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto border border-gray-200 rounded-lg p-2.5 bg-gray-50/50">
                    {businessUnits.map((bu) => (
                      <label
                        key={bu.id}
                        className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={form.businessUnits.includes(bu.code)}
                          onChange={() => toggleBusinessUnit(bu.code)}
                          className="h-4 w-4 rounded border-gray-300 text-blue-600"
                        />
                        <span>
                          {bu.name} ({bu.code})
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 flex items-center justify-between gap-2 border-t border-gray-100">
                <div>
                  {editingUser && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDelete}
                      className="px-4 py-2 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Delete
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={closeModal}
                    className="px-4 py-2 border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-lg text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
