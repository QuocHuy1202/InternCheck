import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  ShieldAlert,
  Wifi,
} from "lucide-react";
import api, { getMediaUrl } from "../api/client";
import WebcamCapture from "../components/WebcamCapture";
import { useI18n } from "../i18n/I18nContext";

function formatTime(iso, locale) {
  if (!iso) return "--:--";
  return new Date(iso).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function CheckInPage() {
  const { lang, t } = useI18n();
  const locale = lang === "en" ? "en-US" : "vi-VN";
  const [now, setNow] = useState(new Date());
  const [ipStatus, setIpStatus] = useState(null);
  const [coords, setCoords] = useState({ lat: null, lon: null });
  const [todayRecord, setTodayRecord] = useState(null);
  const [photo, setPhoto] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const fetchData = async (lat = null, lon = null) => {
    try {
      const ipUrl =
        lat !== null && lon !== null
          ? `/attendance/ip-status?lat=${lat}&lon=${lon}`
          : "/attendance/ip-status";
      const [ipRes, todayRes] = await Promise.all([
        api.get(ipUrl),
        api.get("/attendance/today"),
      ]);
      setIpStatus(ipRes.data);
      setTodayRecord(todayRes.data);
    } catch {
      setFeedback({ type: "error", message: t("checkin.loadError") });
    }
  };

  useEffect(() => {
    fetchData();
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          setCoords({ lat: latitude, lon: longitude });
          fetchData(latitude, longitude);
        },
        () => {}
      );
    }
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isCheckedIn = Boolean(todayRecord?.check_in_time);
  const isCompleted = todayRecord?.status === "completed";

  const handleSubmit = async (action) => {
    if (!photo) {
      setFeedback({ type: "error", message: t("checkin.needPhoto") });
      return;
    }
    setSubmitting(true);
    setFeedback({ type: "", message: "" });
    try {
      const res = await api.post(`/attendance/${action}`, {
        photo_base64: photo,
        note: note.trim() || null,
        latitude: coords.lat,
        longitude: coords.lon,
      });
      setTodayRecord(res.data);
      setPhoto("");
      setNote("");
      setFeedback({
        type: "success",
        message: action === "checkin" ? t("checkin.checkInSuccess") : t("checkin.checkOutSuccess"),
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.response?.data?.detail || t("checkin.actionError"),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t("checkin.title")}</h2>
          <p className="text-sm text-slate-500">
            {now.toLocaleDateString(locale, {
              weekday: "long",
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
            })}
          </p>
        </div>

        {/* IP & Location Badge */}
        {ipStatus && (
          <div
            className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border text-sm font-medium ${
              ipStatus.is_allowed
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            {ipStatus.is_allowed ? (
              <Wifi className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>
              {ipStatus.is_allowed ? (
                <>
                  {t("checkin.location")}:{" "}
                  <strong>{ipStatus.location_name || t("checkin.officeDefault")}</strong>
                  {ipStatus.distance_km !== null && ipStatus.distance_km !== undefined
                    ? ` (${t("checkin.distanceAway", { km: ipStatus.distance_km })})`
                    : ` • IP: ${ipStatus.client_ip}`}
                </>
              ) : (
                <>
                  IP: <strong>{ipStatus.client_ip}</strong> • {t("checkin.outsideZone")}
                </>
              )}
            </span>
          </div>
        )}
      </div>

      {/* Clock & Today Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-indigo-600 to-blue-700 text-white rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-2 text-indigo-100 text-sm">
            <Clock className="w-4 h-4" />
            <span>{t("checkin.currentTime")}</span>
          </div>
          <div className="text-3xl sm:text-4xl font-bold tracking-tight mt-2 tabular-nums">
            {now.toLocaleTimeString(locale)}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            {t("checkin.checkInTime")}
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatTime(todayRecord?.check_in_time, locale)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {todayRecord?.check_in_location
              ? `${t("checkin.location")}: ${todayRecord.check_in_location}`
              : todayRecord?.check_in_ip
              ? `IP: ${todayRecord.check_in_ip}`
              : t("checkin.notCheckedIn")}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            {t("checkin.checkOutTime")}
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatTime(todayRecord?.check_out_time, locale)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {isCompleted
              ? t("checkin.totalHoursToday", { hours: todayRecord.work_hours })
              : isCheckedIn
              ? t("checkin.inShift")
              : t("checkin.notCheckedOut")}
          </p>
        </div>
      </div>

      {feedback.message && (
        <div
          className={`flex items-center gap-3 p-4 rounded-2xl border text-sm ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Main Check-in/Check-out Card */}
      {isCompleted ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">{t("checkin.completedToday")}</h3>
          <p className="text-sm text-slate-600">
            {t("checkin.completedSummary", {
              inTime: formatTime(todayRecord.check_in_time, locale),
              outTime: formatTime(todayRecord.check_out_time, locale),
              hours: todayRecord.work_hours,
            })}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl mx-auto pt-2">
            {todayRecord.check_in_photo && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">{t("checkin.checkInPhoto")}</p>
                <img
                  src={getMediaUrl(todayRecord.check_in_photo)}
                  alt="Check-in"
                  className="w-full h-40 object-cover rounded-xl border border-slate-200"
                />
              </div>
            )}
            {todayRecord.check_out_photo && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">{t("checkin.checkOutPhoto")}</p>
                <img
                  src={getMediaUrl(todayRecord.check_out_photo)}
                  alt="Check-out"
                  className="w-full h-40 object-cover rounded-xl border border-slate-200"
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 space-y-6">
          <div className="text-center">
            <h3 className="text-lg font-bold text-slate-900">
              {isCheckedIn ? t("checkin.confirmCheckOut") : t("checkin.confirmCheckIn")}
            </h3>
          </div>

          <WebcamCapture
            capturedImage={photo}
            onCapture={setPhoto}
            onClear={() => setPhoto("")}
          />

          <div className="max-w-md mx-auto space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t("checkin.noteLabel")}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("checkin.notePlaceholder")}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {!ipStatus?.is_allowed && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                {t("checkin.ipWarning")}
              </div>
            )}

            <button
              type="button"
              disabled={submitting || !photo || !ipStatus?.is_allowed}
              onClick={() => handleSubmit(isCheckedIn ? "checkout" : "checkin")}
              className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-white font-semibold text-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isCheckedIn
                  ? "bg-amber-600 hover:bg-amber-700"
                  : "bg-indigo-600 hover:bg-indigo-700"
              }`}
            >
              {isCheckedIn ? <LogOut className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
              {submitting
                ? t("checkin.processing")
                : isCheckedIn
                ? t("checkin.confirmCheckOut")
                : t("checkin.confirmCheckIn")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
