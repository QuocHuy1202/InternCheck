import { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Download,
  Edit3,
  Eye,
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  X,
} from "lucide-react";
import api, { downloadExcel, getMediaUrl } from "../api/client";
import { useI18n } from "../i18n/I18nContext";

function formatTime(iso, locale) {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

export default function AdminPage() {
  const { lang, t } = useI18n();
  const locale = lang === "en" ? "en-US" : "vi-VN";
  const today = new Date();
  const [subTab, setSubTab] = useState("summary");
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState([]);
  const [records, setRecords] = useState([]);
  const [allowedIps, setAllowedIps] = useState([]);

  const [photoModal, setPhotoModal] = useState(null);
  const [editTimeRecord, setEditTimeRecord] = useState(null);
  const [timeForm, setTimeForm] = useState({ checkIn: "", checkOut: "", note: "" });
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({
    username: "",
    full_name: "",
    email: "",
    department: "Thực tập sinh",
    role: "intern",
    password: "",
    is_active: true,
  });

  const [ipForm, setIpForm] = useState({
    cidr: "",
    label: "Văn phòng chính",
    latitude: null,
    longitude: null,
    radius_km: 1.0,
  });
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [error, setError] = useState("");

  const loadUsers = async () => {
    const res = await api.get("/admin/users");
    setUsers(res.data);
  };

  const loadSummary = async () => {
    const res = await api.get(`/admin/summary?year=${year}&month=${month}`);
    setSummary(res.data);
  };

  const loadRecords = async () => {
    const query = selectedUserId
      ? `/admin/attendance?year=${year}&month=${month}&user_id=${selectedUserId}`
      : `/admin/attendance?year=${year}&month=${month}`;
    const res = await api.get(query);
    setRecords(res.data);
  };

  const loadIps = async () => {
    const res = await api.get("/admin/allowed-ips");
    setAllowedIps(res.data);
  };

  useEffect(() => {
    loadUsers();
    loadIps();
  }, []);

  useEffect(() => {
    loadSummary();
    loadRecords();
  }, [year, month, selectedUserId]);

  const openCreateUser = () => {
    setEditingUser(null);
    setUserForm({
      username: "",
      full_name: "",
      email: "",
      department: "Thực tập sinh",
      role: "intern",
      password: "",
      is_active: true,
    });
    setError("");
    setUserModalOpen(true);
  };

  const openEditUser = (u) => {
    setEditingUser(u);
    setUserForm({
      username: u.username,
      full_name: u.full_name,
      email: u.email,
      department: u.department,
      role: u.role,
      password: "",
      is_active: u.is_active,
    });
    setError("");
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setError("");
    try {
      if (editingUser) {
        const payload = {
          full_name: userForm.full_name,
          email: userForm.email,
          department: userForm.department,
          role: userForm.role,
          is_active: userForm.is_active,
        };
        if (userForm.password.trim()) payload.password = userForm.password;
        await api.put(`/admin/users/${editingUser.id}`, payload);
      } else {
        await api.post("/admin/users", userForm);
      }
      setUserModalOpen(false);
      await Promise.all([loadUsers(), loadSummary()]);
    } catch (err) {
      setError(err.response?.data?.detail || "Error");
    }
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm(t("admin.confirmDeleteUser"))) return;
    try {
      await api.delete(`/admin/users/${id}`);
      await Promise.all([loadUsers(), loadSummary(), loadRecords()]);
    } catch (err) {
      alert(err.response?.data?.detail || "Error");
    }
  };

  const handleDetectCurrentLocation = async () => {
    setDetectingLoc(true);
    setError("");
    try {
      const ipRes = await api.get("/admin/current-ip");
      const detectedIp = ipRes.data.client_ip;
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setIpForm((prev) => ({
              ...prev,
              cidr: detectedIp,
              latitude: Number(pos.coords.latitude.toFixed(6)),
              longitude: Number(pos.coords.longitude.toFixed(6)),
            }));
            setDetectingLoc(false);
          },
          () => {
            setIpForm((prev) => ({ ...prev, cidr: detectedIp }));
            setDetectingLoc(false);
          }
        );
      } else {
        setIpForm((prev) => ({ ...prev, cidr: detectedIp }));
        setDetectingLoc(false);
      }
    } catch {
      setError("Error");
      setDetectingLoc(false);
    }
  };

  const handleAddIp = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await api.post("/admin/allowed-ips", ipForm);
      setIpForm({
        cidr: "",
        label: "Văn phòng chính",
        latitude: null,
        longitude: null,
        radius_km: 1.0,
      });
      await loadIps();
    } catch (err) {
      setError(err.response?.data?.detail || "Error");
    }
  };

  const handleDeleteIp = async (id) => {
    await api.delete(`/admin/allowed-ips/${id}`);
    await loadIps();
  };

  const handleExportAdmin = () => {
    const query = selectedUserId
      ? `/admin/export?year=${year}&month=${month}&user_id=${selectedUserId}`
      : `/admin/export?year=${year}&month=${month}`;
    downloadExcel(query, `admin_diemdanh_${year}_${month}.xlsx`);
  };

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterDate && r.work_date !== filterDate) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const name = (r.user_full_name || "").toLowerCase();
        const dept = (r.department || "").toLowerCase();
        if (!name.includes(q) && !dept.includes(q)) return false;
      }
      return true;
    });
  }, [records, filterDate, searchTerm]);

  const toHHMM = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  const openEditTime = (rec) => {
    setEditTimeRecord(rec);
    setTimeForm({
      checkIn: toHHMM(rec.check_in_time) || "08:00",
      checkOut: toHHMM(rec.check_out_time) || "17:00",
      note: rec.check_out_note || "",
    });
    setError("");
  };

  const handleSaveTime = async (e) => {
    e.preventDefault();
    if (!editTimeRecord) return;
    setError("");
    try {
      const workDate = editTimeRecord.work_date;
      await api.put(`/admin/attendance/${editTimeRecord.id}`, {
        check_in_time: `${workDate}T${timeForm.checkIn}:00`,
        check_out_time: `${workDate}T${timeForm.checkOut}:00`,
        note: timeForm.note || null,
      });
      setEditTimeRecord(null);
      await Promise.all([loadRecords(), loadSummary()]);
    } catch (err) {
      setError(err.response?.data?.detail || "Error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("admin.title")}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5">
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="text-sm font-medium bg-transparent focus:outline-none cursor-pointer"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {t("dashboard.monthPrefix", { month: m })}
                </option>
              ))}
            </select>
            <span className="text-slate-300">/</span>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="text-sm font-medium bg-transparent focus:outline-none cursor-pointer"
            >
              {[year - 1, year, year + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleExportAdmin}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {t("dashboard.exportExcel")}
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "summary", label: t("admin.tabSummary"), icon: Clock },
          { id: "history", label: t("admin.tabHistory"), icon: Eye },
          { id: "users", label: t("admin.tabUsers"), icon: Users },
          { id: "ips", label: t("admin.tabIps"), icon: Wifi },
        ].map((tabItem) => {
          const Icon = tabItem.icon;
          const active = subTab === tabItem.id;
          return (
            <button
              key={tabItem.id}
              onClick={() => setSubTab(tabItem.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? "bg-indigo-600 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tabItem.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Monthly Hours Summary */}
      {subTab === "summary" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="font-bold text-slate-900">
              {t("admin.summaryHeader", { month: String(month).padStart(2, "0"), year })}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3">{t("admin.colIntern")}</th>
                  <th className="px-5 py-3 hidden md:table-cell">{t("admin.colDepartment")}</th>
                  <th className="px-5 py-3">{t("admin.colDaysWorked")}</th>
                  <th className="px-5 py-3 hidden sm:table-cell">{t("admin.colCompleted")}</th>
                  <th className="px-5 py-3">{t("admin.colTotalHours")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.map((item) => (
                  <tr key={item.user_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{item.full_name}</p>
                    </td>
                    <td className="px-5 py-3.5 hidden md:table-cell text-slate-600">
                      {item.department}
                    </td>
                    <td className="px-5 py-3.5 font-medium">
                      {t("admin.daysUnit", { count: item.total_days_worked })}
                    </td>
                    <td className="px-5 py-3.5 hidden sm:table-cell text-slate-600">
                      {t("admin.daysUnit", { count: item.completed_days })}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold">
                        {t("admin.hoursUnit", { hours: item.total_hours })}
                      </span>
                    </td>
                  </tr>
                ))}
                {summary.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      {t("admin.noInterns")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Attendance History (Flat Table + Filters) */}
      {subTab === "history" && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t("admin.searchPlaceholder")}
                  className="pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">{t("admin.allUsers")}</option>
                {users
                  .filter((u) => u.role !== "admin")
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name}
                    </option>
                  ))}
              </select>

              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />

              {(filterDate || searchTerm || selectedUserId) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterDate("");
                    setSearchTerm("");
                    setSelectedUserId("");
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium cursor-pointer"
                >
                  {t("admin.clearFilter")}
                </button>
              )}
            </div>
            <span className="text-xs text-slate-500">
              {t("admin.recordCount", { count: filteredRecords.length })}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">{t("admin.colStaff")}</th>
                    <th className="px-4 py-3">{t("admin.colDate")}</th>
                    <th className="px-4 py-3">{t("admin.colCheckIn")}</th>
                    <th className="px-4 py-3">{t("admin.colCheckOut")}</th>
                    <th className="px-4 py-3 hidden md:table-cell">{t("admin.colLocation")}</th>
                    <th className="px-4 py-3">{t("admin.colHours")}</th>
                    <th className="px-4 py-3">{t("admin.colStatus")}</th>
                    <th className="px-4 py-3">{t("admin.colActions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{r.user_full_name}</p>
                        <p className="text-xs text-slate-500">{r.department}</p>
                      </td>
                      <td className="px-4 py-3">{r.work_date.split("-").reverse().join("/")}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {formatTime(r.check_in_time, locale)}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {formatTime(r.check_out_time, locale)}
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell text-xs text-slate-600">
                        {r.check_in_location || r.check_in_ip || "-"}
                      </td>
                      <td className="px-4 py-3 font-semibold">{r.work_hours}h</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                            r.status === "completed"
                              ? "bg-emerald-50 text-emerald-700"
                              : r.status === "missed_checkout"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {r.status === "completed"
                            ? t("dashboard.statusCompleted")
                            : r.status === "missed_checkout"
                            ? t("dashboard.statusMissed")
                            : t("dashboard.statusPending")}
                        </span>
                      </td>
                      <td className="px-4 py-3 space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => setPhotoModal(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> {t("admin.viewPhoto")}
                        </button>
                        <button
                          onClick={() => openEditTime(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-medium cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> {t("admin.editTime")}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredRecords.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500">
                        {t("admin.noHistory")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: User Management */}
      {subTab === "users" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={openCreateUser}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {t("admin.addUser")}
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="px-5 py-3">{t("admin.colFullName")}</th>
                    <th className="px-5 py-3 hidden sm:table-cell">{t("admin.colEmail")}</th>
                    <th className="px-5 py-3 hidden md:table-cell">{t("admin.colDepartment")}</th>
                    <th className="px-5 py-3">{t("admin.colRole")}</th>
                    <th className="px-5 py-3">{t("admin.colStatus")}</th>
                    <th className="px-5 py-3 text-right">{t("admin.colActions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{u.full_name}</p>
                        <p className="text-xs text-slate-500">@{u.username}</p>
                      </td>
                      <td className="px-5 py-3.5 hidden sm:table-cell text-slate-600">{u.email}</td>
                      <td className="px-5 py-3.5 hidden md:table-cell text-slate-600">
                        {u.department}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                            u.role === "admin"
                              ? "bg-purple-50 text-purple-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {u.role === "admin" && <Shield className="w-3 h-3" />}
                          {u.role === "admin" ? "Admin" : t("app.internRole")}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${
                            u.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {u.is_active ? t("admin.active") : t("admin.locked")}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2">
                        <button
                          onClick={() => openEditUser(u)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                        >
                          {t("admin.edit")}
                        </button>
                        <button
                          onClick={() => handleDeleteUser(u.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-medium cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Allowed IPs & Locations */}
      {subTab === "ips" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAddIp}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit"
          >
            <h3 className="font-bold text-slate-900">{t("admin.addLocationTitle")}</h3>

            <button
              type="button"
              onClick={handleDetectCurrentLocation}
              disabled={detectingLoc}
              className="w-full py-2.5 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-60"
            >
              {detectingLoc ? t("admin.detectingLoc") : t("admin.detectLocBtn")}
            </button>

            {error && <p className="text-xs text-rose-600">{error}</p>}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t("admin.locationName")}
              </label>
              <input
                required
                value={ipForm.label}
                onChange={(e) => setIpForm({ ...ipForm, label: e.target.value })}
                placeholder={t("admin.locationPlaceholder")}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t("admin.ipOrCidr")}
              </label>
              <input
                required
                value={ipForm.cidr}
                onChange={(e) => setIpForm({ ...ipForm, cidr: e.target.value })}
                placeholder={t("admin.ipPlaceholder")}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t("admin.radiusLabel")}
              </label>
              <select
                value={ipForm.radius_km}
                onChange={(e) => setIpForm({ ...ipForm, radius_km: Number(e.target.value) })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value={0.5}>500 m (0.5 km)</option>
                <option value={1}>1 km</option>
                <option value={2}>2 km</option>
                <option value={5}>5 km</option>
              </select>
            </div>

            {ipForm.latitude !== null && ipForm.longitude !== null && (
              <p className="text-xs text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
                {t("admin.gpsCaptured", { lat: ipForm.latitude, lon: ipForm.longitude })}
              </p>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {t("admin.saveLocation")}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">{t("admin.locationListTitle")}</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {allowedIps.map((ip) => (
                <div key={ip.id} className="flex items-center justify-between px-5 py-3.5">
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">{ip.label}</p>
                    <p className="text-xs text-slate-500">
                      IP: {ip.cidr} • {t("admin.radiusInfo", { km: ip.radius_km ?? 1 })}
                      {ip.latitude != null ? ` • GPS (${ip.latitude}, ${ip.longitude})` : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteIp(ip.id)}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Photo Preview Modal */}
      {photoModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                {t("admin.photoModalTitle", {
                  name: photoModal.user_full_name,
                  date: photoModal.work_date,
                })}
              </h3>
              <button
                onClick={() => setPhotoModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">
                  Check-in ({formatTime(photoModal.check_in_time, locale)})
                </p>
                {photoModal.check_in_photo ? (
                  <img
                    src={getMediaUrl(photoModal.check_in_photo)}
                    alt="Check-in"
                    className="w-full h-48 object-cover rounded-xl border"
                  />
                ) : (
                  <div className="h-48 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    {t("admin.noPhoto")}
                  </div>
                )}
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">
                  Check-out ({formatTime(photoModal.check_out_time, locale)})
                </p>
                {photoModal.check_out_photo ? (
                  <img
                    src={getMediaUrl(photoModal.check_out_photo)}
                    alt="Check-out"
                    className="w-full h-48 object-cover rounded-xl border"
                  />
                ) : (
                  <div className="h-48 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    {t("checkin.notCheckedOut")}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Attendance Time Modal */}
      {editTimeRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTime}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base">
                {t("admin.editTimeTitle", {
                  name: editTimeRecord.user_full_name,
                  date: editTimeRecord.work_date.split("-").reverse().join("/"),
                })}
              </h3>
              <button
                type="button"
                onClick={() => setEditTimeRecord(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">{error}</div>}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t("checkin.checkInTime")}
                </label>
                <input
                  type="time"
                  required
                  value={timeForm.checkIn}
                  onChange={(e) => setTimeForm({ ...timeForm, checkIn: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t("checkin.checkOutTime")}
                </label>
                <input
                  type="time"
                  required
                  value={timeForm.checkOut}
                  onChange={(e) => setTimeForm({ ...timeForm, checkOut: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t("admin.noteReasonLabel")}
              </label>
              <input
                type="text"
                value={timeForm.note}
                onChange={(e) => setTimeForm({ ...timeForm, note: e.target.value })}
                placeholder={t("admin.noteReasonPlaceholder")}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              {t("admin.saveTimeBtn")}
            </button>
          </form>
        </div>
      )}

      {/* User Create/Edit Modal */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUser}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-lg">
                {editingUser ? t("admin.editUserTitle") : t("admin.createUserTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">{error}</div>}

            {!editingUser && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t("auth.username")}
                </label>
                <input
                  required
                  value={userForm.username}
                  onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t("auth.fullName")}
              </label>
              <input
                required
                value={userForm.full_name}
                onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t("auth.email")}
              </label>
              <input
                type="email"
                required
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t("auth.department")}
                </label>
                <input
                  value={userForm.department}
                  onChange={(e) => setUserForm({ ...userForm, department: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t("admin.colRole")}
                </label>
                <select
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="intern">{t("app.internRole")}</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {editingUser ? t("admin.passwordOptional") : t("auth.password")}
              </label>
              <input
                type="password"
                required={!editingUser}
                minLength={6}
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            {editingUser && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={userForm.is_active}
                  onChange={(e) => setUserForm({ ...userForm, is_active: e.target.checked })}
                />
                {t("admin.isActiveLabel")}
              </label>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              {editingUser ? t("admin.saveChanges") : t("admin.createAccount")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
