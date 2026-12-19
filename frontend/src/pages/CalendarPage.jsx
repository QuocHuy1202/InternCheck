import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, MapPin } from "lucide-react";
import api, { getMediaUrl } from "../api/client";
import { useI18n } from "../i18n/I18nContext";

function formatTime(iso, locale) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

export default function CalendarPage() {
  const { lang, t } = useI18n();
  const locale = lang === "en" ? "en-US" : "vi-VN";
  const weekdays = t("calendar.weekdays");

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [records, setRecords] = useState([]);
  const [selectedDay, setSelectedDay] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/attendance/dashboard?year=${year}&month=${month}`)
      .then((res) => setRecords(res.data.records || []))
      .finally(() => setLoading(false));
  }, [year, month]);

  const recordByDate = useMemo(() => {
    const map = {};
    for (const r of records) {
      map[r.work_date] = r;
    }
    return map;
  }, [records]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ day: d, dateStr, record: recordByDate[dateStr] || null });
    }
    return cells;
  }, [year, month, recordByDate]);

  const changeMonth = (delta) => {
    const next = new Date(year, month - 1 + delta, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth() + 1);
    setSelectedDay(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("calendar.title")}</h2>
        </div>

        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl p-1 self-start sm:self-auto">
          <button
            onClick={() => changeMonth(-1)}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-3 text-sm font-semibold text-slate-800 min-w-[120px] text-center">
            {t("calendar.monthLabel", { month: String(month).padStart(2, "0"), year })}
          </span>
          <button
            onClick={() => changeMonth(1)}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs">
          <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
            {Array.isArray(weekdays) &&
              weekdays.map((wd) => (
                <div key={wd} className="text-center text-xs font-semibold text-slate-400 py-2">
                  {wd}
                </div>
              ))}
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-slate-400">{t("calendar.loading")}</div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {calendarCells.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="aspect-square" />;
                const rec = cell.record;
                const isSelected = selectedDay?.dateStr === cell.dateStr;
                const statusColor = !rec
                  ? "bg-slate-50 border-slate-100 text-slate-600 hover:bg-slate-100"
                  : rec.status === "completed"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100"
                  : rec.status === "missed_checkout"
                  ? "bg-rose-50 border-rose-200 text-rose-900 hover:bg-rose-100"
                  : "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100";

                return (
                  <button
                    key={cell.dateStr}
                    onClick={() => setSelectedDay(cell)}
                    className={`aspect-square rounded-xl border p-1.5 sm:p-2 flex flex-col justify-between items-start transition-all cursor-pointer ${statusColor} ${
                      isSelected ? "ring-2 ring-indigo-600 ring-offset-1" : ""
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-semibold">{cell.day}</span>
                    {rec && (
                      <div className="w-full text-left">
                        <span className="hidden sm:block text-[11px] font-medium truncate">
                          {formatTime(rec.check_in_time, locale)}
                        </span>
                        <span
                          className={`inline-block sm:hidden w-2 h-2 rounded-full ${
                            rec.status === "completed"
                              ? "bg-emerald-500"
                              : rec.status === "missed_checkout"
                              ? "bg-rose-500"
                              : "bg-amber-500"
                          }`}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-200 border border-emerald-300" />
              {t("calendar.legendCompleted")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-200 border border-amber-300" />
              {t("calendar.legendPending")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-rose-200 border border-rose-300" />
              {t("calendar.legendMissed")}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs h-fit">
          <h3 className="text-base font-bold text-slate-900 mb-4">
            {selectedDay
              ? t("calendar.detailDateTitle", {
                  date: selectedDay.dateStr.split("-").reverse().join("/"),
                })
              : t("calendar.detailTitle")}
          </h3>

          {!selectedDay ? (
            <p className="text-sm text-slate-500 py-8 text-center">{t("calendar.selectHint")}</p>
          ) : !selectedDay.record ? (
            <p className="text-sm text-slate-500 py-8 text-center">{t("calendar.noData")}</p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-xs text-slate-500">Check-in</p>
                  <p className="text-base font-bold text-slate-900 mt-0.5">
                    {formatTime(selectedDay.record.check_in_time, locale)}
                  </p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-1">
                    <MapPin className="w-3 h-3 shrink-0" />{" "}
                    {selectedDay.record.check_in_location || selectedDay.record.check_in_ip || "-"}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-xs text-slate-500">Check-out</p>
                  <p className="text-base font-bold text-slate-900 mt-0.5">
                    {formatTime(selectedDay.record.check_out_time, locale)}
                  </p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-1">
                    <MapPin className="w-3 h-3 shrink-0" />{" "}
                    {selectedDay.record.check_out_location ||
                      selectedDay.record.check_out_ip ||
                      "-"}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50 text-indigo-800 text-sm font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4" /> {t("calendar.totalHours")}
                </span>
                <strong>
                  {selectedDay.record.work_hours} {t("calendar.hoursUnit")}
                </strong>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {selectedDay.record.check_in_photo && (
                  <div>
                    <p className="text-xs font-medium text-slate-500 mb-1">
                      {t("checkin.checkInPhoto")}
                    </p>
                    <img
                      src={getMediaUrl(selectedDay.record.check_in_photo)}
                      alt="Check-in"
                      className="w-full h-28 object-cover rounded-xl border border-slate-200"
                    />
                  </div>
                )}
                {selectedDay.record.check_out_photo && (
                  <div>
                    <p className="text-xs font-medium text-slate-500 mb-1">
                      {t("checkin.checkOutPhoto")}
                    </p>
                    <img
                      src={getMediaUrl(selectedDay.record.check_out_photo)}
                      alt="Check-out"
                      className="w-full h-28 object-cover rounded-xl border border-slate-200"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
