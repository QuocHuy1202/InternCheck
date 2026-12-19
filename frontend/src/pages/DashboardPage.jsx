import { useEffect, useState } from "react";
import { CalendarCheck2, CheckCircle2, Clock, Download, TrendingUp } from "lucide-react";
import api, { downloadExcel } from "../api/client";
import { useI18n } from "../i18n/I18nContext";

function formatTime(iso, locale) {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

export default function DashboardPage() {
  const { lang, t } = useI18n();
  const locale = lang === "en" ? "en-US" : "vi-VN";
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/attendance/dashboard?year=${year}&month=${month}`)
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, [year, month]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadExcel(
        `/attendance/export?year=${year}&month=${month}`,
        `diemdanh_thang_${month}_${year}.xlsx`
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("dashboard.title")}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5">
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="text-sm font-medium text-slate-800 bg-transparent focus:outline-none cursor-pointer"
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
              className="text-sm font-medium text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            >
              {[year - 1, year, year + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
          >
            <Download className="w-4 h-4" />
            {exporting ? t("dashboard.exporting") : t("dashboard.exportExcel")}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">{t("dashboard.daysWorked")}</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-3">
            {data?.total_days_worked ?? 0}
            <span className="text-sm font-normal text-slate-400">
              {" "}
              {t("dashboard.standardDays", { days: data?.standard_work_days ?? 0 })}
            </span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">{t("dashboard.totalHours")}</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-3">
            {data?.total_hours ?? 0}{" "}
            <span className="text-sm font-normal text-slate-400">{t("dashboard.hoursUnit")}</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">{t("dashboard.avgPerDay")}</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-3">
            {data?.avg_hours_per_day ?? 0}{" "}
            <span className="text-sm font-normal text-slate-400">{t("dashboard.hoursUnit")}</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              {t("dashboard.attendanceRate")}
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-3">{data?.attendance_rate ?? 0}%</p>
        </div>
      </div>

      {/* Records Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="font-bold text-slate-900 text-base">
            {t("dashboard.detailHeader", { month: String(month).padStart(2, "0"), year })}
          </h3>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">{t("dashboard.loading")}</div>
        ) : !data?.records?.length ? (
          <div className="p-10 text-center text-sm text-slate-500">{t("dashboard.empty")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3">{t("dashboard.colDate")}</th>
                  <th className="px-5 py-3">{t("dashboard.colCheckIn")}</th>
                  <th className="px-5 py-3 hidden sm:table-cell">{t("dashboard.colLocation")}</th>
                  <th className="px-5 py-3">{t("dashboard.colCheckOut")}</th>
                  <th className="px-5 py-3">{t("dashboard.colHours")}</th>
                  <th className="px-5 py-3">{t("dashboard.colStatus")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {rec.work_date.split("-").reverse().join("/")}
                    </td>
                    <td className="px-5 py-3.5 tabular-nums">
                      {formatTime(rec.check_in_time, locale)}
                    </td>
                    <td className="px-5 py-3.5 hidden sm:table-cell text-slate-600">
                      {rec.check_in_location || rec.check_in_ip || "-"}
                    </td>
                    <td className="px-5 py-3.5 tabular-nums">
                      {formatTime(rec.check_out_time, locale)}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-800">{rec.work_hours}h</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${
                          rec.status === "completed"
                            ? "bg-emerald-50 text-emerald-700"
                            : rec.status === "missed_checkout"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {rec.status === "completed"
                          ? t("dashboard.statusCompleted")
                          : rec.status === "missed_checkout"
                          ? t("dashboard.statusMissed")
                          : t("dashboard.statusPending")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
