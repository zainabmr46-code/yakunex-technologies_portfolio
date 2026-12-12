import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_URL = import.meta.env.VITE_API_URL || "/api";

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [enquiries, setEnquiries] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    new: 0,
    in_progress: 0,
    replied: 0,
    closed: 0,
    archived: 0,
  });
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [view, setView] = useState("active");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const request = useCallback(
    async (path, options = {}) => {
      const token = localStorage.getItem("adminToken");

      if (!token) {
        navigate("/admin/login");
        throw new Error("Please sign in first.");
      }

      const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...options.headers,
        },
      });

      const data = await response.json().catch(() => ({}));

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("adminToken");
        navigate("/admin/login");
        throw new Error("Session expired or access denied.");
      }

      if (!response.ok) {
        throw new Error(data.message || "Request failed.");
      }

      return data;
    },
    [navigate],
  );

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ view, page: String(page) });
      if (appliedSearch) params.set("search", appliedSearch);
      if (statusFilter) params.set("status", statusFilter);

      const data = await request(`/admin/enquiries?${params.toString()}`);
      if (page > data.meta.last_page) {
        setPage(data.meta.last_page || 1);
        return;
      }
      setEnquiries(Array.isArray(data.data) ? data.data : []);
      setMeta(data.meta);
      setSummary(data.summary);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, page, request, statusFilter, view]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) loadEnquiries();
    });
    return () => {
      active = false;
    };
  }, [loadEnquiries]);

  async function updateStatus(id, status) {
    try {
      await request(`/admin/enquiries/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadEnquiries();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleArchive(item) {
    try {
      await request(`/admin/enquiries/${item.id}/archive`, {
        method: "PATCH",
        body: JSON.stringify({ archived: view !== "archived" }),
      });
      await loadEnquiries();
    } catch (err) {
      setError(err.message);
    }
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(search.trim());
  }

  function clearFilters() {
    setSearch("");
    setAppliedSearch("");
    setStatusFilter("");
    setView("active");
    setPage(1);
  }

  async function downloadCsv() {
    const token = localStorage.getItem("adminToken");
    if (!token) {
      navigate("/admin/login");
      return;
    }

    const params = new URLSearchParams({ view });
    if (appliedSearch) params.set("search", appliedSearch);
    if (statusFilter) params.set("status", statusFilter);

    try {
      const response = await fetch(
        `${API_URL}/admin/enquiries/export?${params.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("adminToken");
        navigate("/admin/login");
        return;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "CSV export failed.");
      }

      const fileUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = fileUrl;
      link.download = "enquiries.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    } catch (err) {
      setError(err.message);
    }
  }

  async function logout() {
    try {
      await request("/admin/logout", { method: "POST" });
    } catch {
      // Clear the local token even if logout cannot reach the API.
    } finally {
      localStorage.removeItem("adminToken");
      navigate("/admin/login");
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm uppercase tracking-widest text-gold">
              Yakunex Technologies
            </p>
            <h1 className="mt-2 text-3xl font-bold">Admin Dashboard</h1>
          </div>

          <div className="flex gap-3">
            <button
              onClick={loadEnquiries}
              className="rounded-lg border border-slate-700 px-4 py-2"
            >
              Refresh
            </button>
            <button
              onClick={logout}
              className="rounded-lg bg-gold px-4 py-2 font-semibold text-slate-950"
            >
              Log out
            </button>
          </div>
        </header>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-lg bg-red-950 p-3 text-red-300"
          >
            {error}
          </p>
        )}

        <section className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[
            ["Total", summary.total, ""],
            ["New", summary.new, "New"],
            ["In Progress", summary.in_progress, "In Progress"],
            ["Replied", summary.replied, "Replied"],
            ["Closed", summary.closed, "Closed"],
            ["Archived", summary.archived, "archived"],
          ].map(([label, count, filter]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter(filter === "archived" ? "" : filter);
                setView(filter === "archived" ? "archived" : "active");
              }}
              className="rounded-lg border border-slate-800 bg-slate-900 p-4 text-left transition hover:border-gold"
            >
              <span className="text-sm text-slate-400">{label} enquiries</span>
              <span className="mt-2 block text-2xl font-bold">{count}</span>
            </button>
          ))}
        </section>

        <section className="mt-8 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Enquiries</h2>
            <button
              type="button"
              onClick={downloadCsv}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium hover:border-gold"
            >
              Export CSV
            </button>
          </div>

          <form
            onSubmit={applySearch}
            className="mt-5 grid gap-3 md:grid-cols-[minmax(12rem,1fr)_12rem_10rem_auto_auto]"
          >
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search enquiries"
              aria-label="Search enquiries"
              className="min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white placeholder-slate-500"
            />
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            >
              <option value="">All statuses</option>
              <option value="New">New</option>
              <option value="In Progress">In Progress</option>
              <option value="Replied">Replied</option>
              <option value="Closed">Closed</option>
            </select>
            <select
              value={view}
              onChange={(event) => {
                setView(event.target.value);
                setPage(1);
              }}
              aria-label="Choose enquiry view"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-gold px-4 py-2 font-semibold text-slate-950"
            >
              Search
            </button>
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-slate-700 px-4 py-2"
            >
              Clear
            </button>
          </form>

          {loading ? (
            <p className="mt-5 text-slate-400">Loading enquiries...</p>
          ) : enquiries.length === 0 ? (
            <p className="mt-5 text-slate-400">
              {view === "archived"
                ? "No archived enquiries found."
                : "No enquiries match these filters."}
            </p>
          ) : (
            <div className="mt-5 divide-y divide-slate-800">
              {enquiries.map((item) => (
                <article key={item.id} className="py-5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold">{item.name}</h3>
                      <a
                        href={`mailto:${item.email}`}
                        className="break-all text-gold hover:underline"
                      >
                        {item.email}
                      </a>
                    </div>
                    <span className="rounded-md border border-slate-700 px-2 py-1 text-sm text-slate-300">
                      {item.status || "New"}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                    {item.company && <p>Company: {item.company}</p>}
                    {item.phone && <p>Phone: {item.phone}</p>}
                    <p>
                      <strong>Need:</strong> {item.need}
                    </p>
                    {item.timeline && (
                      <p>
                        <strong>Timeline:</strong> {item.timeline}
                      </p>
                    )}
                  </div>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-300">
                    <strong className="text-white">Message:</strong>{" "}
                    {item.message}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Submitted:{" "}
                    {item.created_at
                      ? new Date(item.created_at).toLocaleString()
                      : "Unknown"}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <label htmlFor={`status-${item.id}`} className="text-sm">
                      Status
                    </label>
                    <select
                      id={`status-${item.id}`}
                      value={item.status || "New"}
                      onChange={(event) =>
                        updateStatus(item.id, event.target.value)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                    >
                      <option value="New">New</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Replied">Replied</option>
                      <option value="Closed">Closed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => toggleArchive(item)}
                      className="rounded-lg border border-slate-700 px-3 py-2 text-sm hover:border-gold"
                    >
                      {view === "archived" ? "Restore" : "Archive"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {!loading && meta.total > 0 && (
            <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
              <p className="text-sm text-slate-400">
                Showing {(meta.current_page - 1) * meta.per_page + 1}–
                {Math.min(meta.current_page * meta.per_page, meta.total)} of{" "}
                {meta.total}
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={meta.current_page <= 1}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-sm text-slate-400">
                  Page {meta.current_page} of {meta.last_page}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) => Math.min(meta.last_page, current + 1))
                  }
                  disabled={meta.current_page >= meta.last_page}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </footer>
          )}
        </section>
      </div>
    </main>
  );
}
