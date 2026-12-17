"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import toast from "react-hot-toast";
import ConfigurationShell from "@/components/ConfigurationShell";

interface ApiIntegration {
  id: number;
  name: string;
  dns: string;
  apiKeyPrefix: string | null;
  defaultPrefix: string | null;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SystemCode {
  id: number;
  type: string;
  value: string;
}

const emptyForm = {
  name: "",
  dns: "",
  apiKey: "",
  defaultPrefix: "",
  description: "",
  isActive: true,
};

function generateClientApiKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `adl_${hex}`;
}

export default function ApiIntegrationPage() {
  const [integrations, setIntegrations] = useState<ApiIntegration[]>([]);
  const [prefixes, setPrefixes] = useState<SystemCode[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [newApiKey, setNewApiKey] = useState<{ name: string; key: string } | null>(null);
  const [regenerateKey, setRegenerateKey] = useState(false);
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ""
  );

  async function fetchData() {
    try {
      const [intRes, prefixRes] = await Promise.all([
        fetch("/api/integration/config"),
        fetch("/api/system-code?type=PREFIX"),
      ]);
      if (intRes.ok) {
        setIntegrations(await intRes.json());
      }
      if (prefixRes.ok) {
        setPrefixes(await prefixRes.json());
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch("/api/accounts/check-role")
      .then((res) => res.json())
      .then((data) => {
        const admin = data.role === "admin";
        setIsAdmin(admin);
        if (admin) {
          fetchData();
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        setIsAdmin(false);
        setLoading(false);
      });
  }, []);

  function startEdit(item: ApiIntegration) {
    setForm({
      name: item.name,
      dns: item.dns,
      apiKey: "",
      defaultPrefix: item.defaultPrefix || "",
      description: item.description || "",
      isActive: item.isActive,
    });
    setEditingId(item.id);
    setRegenerateKey(false);
    setShowForm(true);
  }

  function cancelForm() {
    setForm(emptyForm);
    setEditingId(null);
    setRegenerateKey(false);
    setShowForm(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.dns.trim()) {
      toast.error("System Name and Defined DNS are required");
      return;
    }

    const method = editingId ? "PUT" : "POST";
    const payload = editingId
      ? { ...form, id: editingId, regenerateKey }
      : form;

    const res = await fetch("/api/integration/config", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || "Failed to save API integration");
      return;
    }

    const saved = await res.json().catch(() => ({}));
    if (saved.apiKey) {
      setNewApiKey({ name: saved.name || form.name, key: saved.apiKey });
    }
    toast.success(editingId ? "API integration updated" : "API integration created");
    cancelForm();
    fetchData();
  }

  async function handleDelete(id: number) {
    if (!confirm("Are you sure you want to delete this defined DNS?")) return;
    const res = await fetch(`/api/integration/config?id=${id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Failed to delete API integration");
      return;
    }
    toast.success("API integration deleted");
    fetchData();
  }

  if (loading) {
    return (
      <ConfigurationShell sectionTitle="API Integration · API 整合">
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500">
          Loading...
        </div>
      </ConfigurationShell>
    );
  }

  return (
    <ConfigurationShell
      sectionTitle="API Integration · API 整合"
      action={
        isAdmin ? (
          <button
            onClick={() => (showForm ? cancelForm() : setShowForm(true))}
            className="px-4 py-2 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-lg transition-colors font-semibold text-sm shadow-sm cursor-pointer"
          >
            {showForm ? "Cancel" : "+ Add Defined DNS"}
          </button>
        ) : undefined
      }
    >
      <p className="text-sm text-gray-500 mb-5">
        Manage defined DNS hosts allowed to request and generate new Reference No. entries.
      </p>

      {!isAdmin ? (
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-gray-500">
          Admin access is required to view and manage API Integration settings.
        </div>
      ) : (
        <>
          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="bg-white border border-gray-200 rounded-xl p-6 mb-6 shadow-sm"
            >
              <h2 className="text-lg font-semibold text-[#1e3a5f] mb-4">
                {editingId ? "Edit Defined DNS" : "New Defined DNS"}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    System Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    maxLength={100}
                    placeholder="e.g. IT Tracker"
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Defined DNS <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.dns}
                    onChange={(e) => setForm({ ...form, dns: e.target.value })}
                    maxLength={255}
                    placeholder="e.g. ittracker.aeondelightasia.online"
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm font-mono focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Default Prefix
                  </label>
                  <select
                    value={form.defaultPrefix}
                    onChange={(e) => setForm({ ...form, defaultPrefix: e.target.value })}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent"
                  >
                    <option value="">-- Optional (require in payload) --</option>
                    {prefixes.map((p) => (
                      <option key={p.id} value={p.value}>
                        {p.value}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    maxLength={255}
                    placeholder="Optional integration notes"
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    API Key
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={form.apiKey}
                      onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                      placeholder={
                        editingId
                          ? "Leave blank to keep existing key, or click Generate API Key"
                          : "Click Generate API Key (or auto-generated on Save)"
                      }
                      className="flex-1 min-w-[220px] border border-gray-300 rounded-md px-3 py-2 text-sm font-mono focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const key = generateClientApiKey();
                        setForm((prev) => ({ ...prev, apiKey: key }));
                        setRegenerateKey(false);
                      }}
                      className="px-3.5 py-2 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-md text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Generate API Key
                    </button>
                    {form.apiKey && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(form.apiKey);
                          toast.success("API Key copied");
                        }}
                        className="px-3 py-2 border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-md text-xs font-medium transition-colors cursor-pointer"
                      >
                        Copy
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2">
                  <input
                    id="isActive"
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4 rounded border-gray-300 text-[#1e3a5f]"
                  />
                  <label htmlFor="isActive" className="text-sm text-gray-700">
                    Active (allow requests from this DNS)
                  </label>
                </div>
                {editingId && (
                  <div className="flex items-center gap-2">
                    <input
                      id="regenerateKey"
                      type="checkbox"
                      checked={regenerateKey}
                      onChange={(e) => setRegenerateKey(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-[#1e3a5f]"
                    />
                    <label htmlFor="regenerateKey" className="text-sm text-amber-700 font-medium">
                      Regenerate API Key (invalidates previous key)
                    </label>
                  </div>
                )}
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelForm}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-[#1e3a5f] text-white rounded-lg hover:bg-[#2d5a8e] transition-colors font-medium"
                >
                  {editingId ? "Update" : "Save"}
                </button>
              </div>
            </form>
          )}

          {newApiKey && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 mb-6 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-amber-900">
                    New API Key for {newApiKey.name} — Copy now (shown once)
                  </div>
                  <code className="mt-2 block bg-white border border-amber-200 rounded-md px-3 py-2 text-xs font-mono text-gray-900 break-all">
                    {newApiKey.key}
                  </code>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(newApiKey.key);
                      toast.success("API Key copied");
                    }}
                    className="px-3 py-1.5 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewApiKey(null)}
                    className="px-3 py-1.5 border border-amber-300 text-amber-900 rounded-lg text-xs font-medium hover:bg-amber-100 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden mb-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#1e3a5f] text-white">
                  <th className="px-4 py-3 text-left font-medium">System Name</th>
                  <th className="px-4 py-3 text-left font-medium">Defined DNS</th>
                  <th className="px-4 py-3 text-left font-medium">API Key</th>
                  <th className="px-4 py-3 text-left font-medium">Default Prefix</th>
                  <th className="px-4 py-3 text-left font-medium">Status</th>
                  <th className="px-4 py-3 text-left font-medium">Description</th>
                  <th className="px-4 py-3 text-center font-medium w-36">Actions</th>
                </tr>
              </thead>
              <tbody>
                {integrations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                      No defined DNS entries configured yet. Click &quot;+ Add Defined DNS&quot; to add one.
                    </td>
                  </tr>
                ) : (
                  integrations.map((item, i) => (
                    <tr
                      key={item.id}
                      className={`border-t border-gray-100 ${
                        i % 2 === 0 ? "bg-white" : "bg-gray-50/50"
                      } hover:bg-blue-50/50 transition-colors`}
                    >
                      <td className="px-4 py-3 font-medium">{item.name}</td>
                      <td className="px-4 py-3 font-mono text-xs">{item.dns}</td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-600">
                        {item.apiKeyPrefix || "-"}
                      </td>
                      <td className="px-4 py-3 font-mono">{item.defaultPrefix || "-"}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                            item.isActive
                              ? "bg-green-100 text-green-800"
                              : "bg-gray-200 text-gray-600"
                          }`}
                        >
                          {item.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{item.description || "-"}</td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => startEdit(item)}
                          className="text-blue-600 hover:text-blue-800 mr-3 text-sm font-medium"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="text-red-500 hover:text-red-700 text-sm font-medium"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#1e3a5f] mb-2">Integration API Details</h2>
            <p className="text-sm text-gray-600 mb-4">
              Only requests from an <strong>Active</strong> Defined DNS with a valid{" "}
              <code className="bg-gray-100 px-1 rounded">X-API-Key</code> header are accepted.
            </p>
            <div className="mb-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                Endpoint &amp; Required Headers
              </div>
              <code className="block bg-gray-900 text-gray-100 px-3 py-2 rounded-md text-xs font-mono whitespace-pre">
                {`POST ${origin}/api/integration/reference\nContent-Type: application/json\nX-API-Key: <generated-api-key>`}
              </code>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                  Request Body (JSON)
                </div>
                <pre className="bg-gray-50 border border-gray-200 rounded-md p-3 text-xs font-mono overflow-x-auto">{`{
  "date": "2026-12-16",
  "prefix": "ADA",
  "sender": "Michael Belshaw",
  "draftedBy": "Gigi Wu",
  "sendTo": "KCC",
  "description": "CQ",
  "remarks": "",
  "dryRun": false
}`}</pre>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                  Response (201 Created)
                </div>
                <pre className="bg-gray-50 border border-gray-200 rounded-md p-3 text-xs font-mono overflow-x-auto">{`{
  "id": 123,
  "reference": "ADA/MB/367/2026/gw",
  "prefix": "ADA",
  "sequence": 367,
  "year": 2026,
  "date": "2026-12-16"
}`}</pre>
              </div>
            </div>
          </div>
        </>
      )}
    </ConfigurationShell>
  );
}
