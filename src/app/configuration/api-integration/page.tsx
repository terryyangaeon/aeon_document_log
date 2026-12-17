"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import toast from "react-hot-toast";
import ConfigurationShell from "@/components/ConfigurationShell";

interface ApiIntegration {
  id: number;
  name: string;
  dns: string;
  apiKey: string | null;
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
  const [editingHasKey, setEditingHasKey] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [activeTab, setActiveTab] = useState<"dns" | "details">("dns");
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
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
      apiKey: item.apiKey || "",
      defaultPrefix: item.defaultPrefix || "",
      description: item.description || "",
      isActive: item.isActive,
    });
    setEditingId(item.id);
    setEditingHasKey(Boolean(item.apiKey || item.apiKeyPrefix));
    setShowApiKey(false);
    setShowForm(true);
  }

  function cancelForm() {
    setForm(emptyForm);
    setEditingId(null);
    setEditingHasKey(false);
    setShowApiKey(false);
    setShowForm(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.dns.trim()) {
      toast.error("System Name and Defined DNS are required");
      return;
    }
    if (!editingId && !form.apiKey.trim()) {
      toast.error("API Key is required — click Generate API Key first");
      return;
    }

    const method = editingId ? "PUT" : "POST";
    const payload = editingId ? { ...form, id: editingId } : form;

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

  const hasExistingKey = Boolean(form.apiKey.trim()) || editingHasKey;

  return (
    <ConfigurationShell
      sectionTitle="API Integration · API 整合"
      action={
        isAdmin && activeTab === "dns" ? (
          <button
            onClick={() => (showForm ? cancelForm() : setShowForm(true))}
            className="px-4 py-2 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-lg transition-colors font-semibold text-sm shadow-sm cursor-pointer"
          >
            {showForm ? "Cancel" : "+ Add Allowed DNS"}
          </button>
        ) : undefined
      }
    >
      {!isAdmin ? (
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-gray-500">
          Admin access is required to view and manage API Integration settings.
        </div>
      ) : (
        <>
          <div className="flex gap-2 border-b border-gray-200 mb-5">
            <button
              type="button"
              onClick={() => setActiveTab("dns")}
              className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "dns"
                  ? "border-[#8b1d72] text-[#8b1d72]"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              Allowed DNS
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("details")}
              className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "details"
                  ? "border-[#8b1d72] text-[#8b1d72]"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              Integration API Details
            </button>
          </div>

          {activeTab === "dns" && (
            <>
              <p className="text-sm text-gray-500 mb-5">
                Manage allowed DNS hosts permitted to request and generate new Reference No. entries.
              </p>
          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="bg-white border border-gray-200 rounded-xl p-6 mb-6 shadow-sm"
            >
              <h2 className="text-lg font-semibold text-[#1e3a5f] mb-4">
                {editingId ? "Edit Allowed DNS" : "New Allowed DNS"}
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
                    Allowed DNS <span className="text-red-500">*</span>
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
                    API Key <span className="text-red-500">*</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[220px]">
                      <input
                        type={showApiKey ? "text" : "password"}
                        value={form.apiKey}
                        onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                        placeholder={
                          editingId && editingHasKey && !form.apiKey
                            ? "Click Regenerate to create a viewable API key"
                            : "Click Generate API Key"
                        }
                        required={!editingId}
                        className="w-full border border-gray-300 rounded-md pl-3 pr-20 py-2 text-sm font-mono focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent"
                      />
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!form.apiKey}
                          onClick={() => setShowApiKey((v) => !v)}
                          title={showApiKey ? "Hide API Key" : "Show API Key"}
                          className="p-1.5 text-gray-500 hover:text-gray-800 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          {showApiKey ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                              <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                              <line x1="1" y1="1" x2="23" y2="23" />
                            </svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={!form.apiKey}
                          onClick={() => {
                            navigator.clipboard.writeText(form.apiKey);
                            toast.success("API Key copied");
                          }}
                          title="Copy API Key"
                          className="p-1.5 text-gray-500 hover:text-gray-800 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                          </svg>
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const key = generateClientApiKey();
                        setForm((prev) => ({ ...prev, apiKey: key }));
                        setShowApiKey(true);
                      }}
                      className="px-3.5 py-2 bg-[#FFCC00] hover:bg-[#f0c000] text-[#1c1917] rounded-md text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {hasExistingKey ? "Regenerate" : "Generate API Key"}
                    </button>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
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
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelForm}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-[#1e3a5f] text-white rounded-lg hover:bg-[#2d5a8e] transition-colors font-medium cursor-pointer"
                >
                  {editingId ? "Update" : "Save"}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden mb-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#1e3a5f] text-white">
                  <th className="px-4 py-3 text-left font-medium">System Name</th>
                  <th className="px-4 py-3 text-left font-medium">Allowed DNS</th>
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
                      No allowed DNS entries configured yet. Click &quot;+ Add Allowed DNS&quot; to add one.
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
                        <div className="flex gap-1 justify-center">
                          <button
                            onClick={() => startEdit(item)}
                            className="px-3 py-1 text-xs bg-amber-500 text-white rounded hover:bg-amber-600 transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(item.id)}
                            className="px-3 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600 transition-colors cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
            </>
          )}

          {activeTab === "details" && (
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-[#1e3a5f] mb-2">Integration API Details</h2>
              <p className="text-sm text-gray-600">
                Only requests from an <strong>Active</strong> Allowed DNS with a valid{" "}
                <code className="bg-gray-100 px-1 rounded">X-API-Key</code> header are accepted.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#1e3a5f] mb-2">
                1. Generate Reference No.
              </h3>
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

            <div className="pt-5 border-t border-gray-200">
              <h3 className="text-sm font-semibold text-[#1e3a5f] mb-2">
                2. Retrieve Active Staff Options (for <code className="bg-gray-100 px-1 rounded">sender</code> &amp; <code className="bg-gray-100 px-1 rounded">draftedBy</code> Dropdowns)
              </h3>
              <div className="mb-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                  Endpoint &amp; Required Header
                </div>
                <code className="block bg-gray-900 text-gray-100 px-3 py-2 rounded-md text-xs font-mono whitespace-pre">
                  {`GET ${origin}/api/integration/staff\nX-API-Key: <generated-api-key>`}
                </code>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                  Response (200 OK)
                </div>
                <pre className="bg-gray-50 border border-gray-200 rounded-md p-3 text-xs font-mono overflow-x-auto">{`{
  "staff": [
    {
      "id": 1,
      "name": "Michael Belshaw",
      "initial": "MB",
      "staffNo": "MP0001",
      "email": "michael.belshaw@aeondelightasia.com"
    },
    {
      "id": 2,
      "name": "Gigi Wu",
      "initial": "GW",
      "staffNo": "MP0002",
      "email": "gigi.wu@aeondelightasia.com"
    }
  ],
  "senders": [ ... ],
  "draftedBy": [ ... ]
}`}</pre>
              </div>
            </div>
          </div>
          )}
        </>
      )}
    </ConfigurationShell>
  );
}
