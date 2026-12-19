import { useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { I18nProvider, useI18n } from "./i18n/I18nContext";
import Layout from "./components/Layout";
import LoginPage from "./pages/LoginPage";
import CheckInPage from "./pages/CheckInPage";
import CalendarPage from "./pages/CalendarPage";
import DashboardPage from "./pages/DashboardPage";
import AdminPage from "./pages/AdminPage";

function AppContent() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState("checkin");

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        {t("app.loading")}
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const currentTab = user.role === "admin" ? "admin" : activeTab === "admin" ? "checkin" : activeTab;

  return (
    <Layout activeTab={currentTab} onChangeTab={setActiveTab}>
      {currentTab === "checkin" && <CheckInPage />}
      {currentTab === "calendar" && <CalendarPage />}
      {currentTab === "dashboard" && <DashboardPage />}
      {currentTab === "admin" && user.role === "admin" && <AdminPage />}
    </Layout>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </I18nProvider>
  );
}
