"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import ConfigurationShell from "@/components/ConfigurationShell";

interface BusinessUnit {
  id: number;
  name: string;
  code: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const emptyForm = {
  name: "",
  code: "",
  isActive: true,
};

export default function BusinessUnitsPage() {
  const [units, setUnits] = useState<BusinessUnit[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  async function loadUnits() {
    const res = await fetch("/api/business-units");
    if (res.ok) {
      setUnits(await res.json());
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/business-units").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/accounts/check-role")
        .then((r) => (r.ok ? r.json() : { role: "user" }))
        .catch(() => ({ role: "user" })),
    ])
      .then(([unitsData, roleData]) => {
        if (!active) return;
        setUnits(unitsData);
        setIsAdmin(roleData.role === "admin");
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
    setEditingId(null);
    setModalOpen(true);
  }

  function openEditModal(unit: BusinessUnit) {
    setForm({
      name: unit.name,
      code: unit.code,
      isActive: unit.isActive,
    });
    setEditingId(unit.id);
    setModalOpen(true);
  }

  function closeModal() {
    setForm(emptyForm);
    setEditingId(null);
    setModalOpen(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) {
      toast.error("Business Unit name and code are required");
      return;
    }

    setSaving(true);
    try {
      const method = editingId ? "PUT" : "POST";
      const payload = editingId
        ? { id: editingId, name: form.name.trim(), code: form.code.trim().toUpperCase(), isActive: form.isActive }
        : { name: form.name.trim(), code: form.code.trim().toUpperCase(), isActive: form.isActive };

      const res = await fetch("/api/business-units", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to save business unit");
        return;
      }

      toast.success(editingId ? "Business Unit updated" : "Business Unit created");
      closeModal();
      await loadUnits();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingId) return;
    if (!confirm("Are you sure you want to delete this Business Unit?")) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/business-units?id=${editingId}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed to delete business unit");
        return;
      }
      toast.success("Business Unit deleted");
      closeModal();
      await loadUnits();
    } finally {
      setSaving(false);
    }
  }

  return (
    <ConfigurationShell
      sectionTitle="Business Units · 業務單位"
      action={
        isAdmin ? (
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-lg transition-colors font-semibold text-sm shadow-sm cursor-pointer"
          >
            + Add Business Unit
          </button>
        ) : undefined
      }
    >
      {loading ? (
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading...
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#1e3a5f] text-white text-xs uppercase tracking-wider">
                <th className="px-5 py-3.5 text-left font-semibold">Business Unit</th>
                <th className="px-5 py-3.5 text-left font-semibold w-40">Code</th>
                <th className="px-5 py-3.5 text-left font-semibold w-36">Status</th>
                {isAdmin && (
                  <th className="px-5 py-3.5 text-right font-semibold w-32">Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {units.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 4 : 3}
                    className="px-5 py-10 text-center text-gray-400"
                  >
                    No business units configured yet. Click &quot;+ Add Business Unit&quot; to add one.
                  </td>
                </tr>
              ) : (
                units.map((unit) => (
                  <tr
                    key={unit.id}
                    className="border-t border-gray-100 hover:bg-gray-50/80 transition-colors"
                  >
                    <td className="px-5 py-4 font-medium text-gray-900">{unit.name}</td>
                    <td className="px-5 py-4">
                      <span className="inline-block px-3 py-0.5 rounded-full bg-[#1e3a5f] text-white text-xs font-bold tracking-wide font-mono">
                        {unit.code}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          unit.isActive
                            ? "bg-[#dcfce7] text-[#15803d]"
                            : "bg-gray-200 text-gray-600"
                        }`}
                      >
                        {unit.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(unit)}
                          className="px-4 py-1.5 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-gray-200 w-full max-w-md overflow-hidden">
            <div className="bg-[#1e3a5f] text-white px-6 py-4">
              <h2 className="text-base font-semibold">
                {editingId ? "Edit Business Unit · 編輯業務單位" : "Add Business Unit · 新增業務單位"}
              </h2>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Business Unit Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  maxLength={100}
                  placeholder="e.g. Head Office"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#8b1d72] focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  maxLength={20}
                  placeholder="e.g. HO, PWH, CHT"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono uppercase focus:ring-2 focus:ring-[#8b1d72] focus:border-transparent"
                  required
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="bu-active"
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="h-4 w-4 rounded border-gray-300 text-[#1e3a5f]"
                />
                <label htmlFor="bu-active" className="text-sm text-gray-700">
                  Active
                </label>
              </div>

              <div className="pt-4 flex items-center justify-between gap-2 border-t border-gray-100">
                <div>
                  {editingId && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDelete}
                      className="px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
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
                    className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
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
    </ConfigurationShell>
  );
}
