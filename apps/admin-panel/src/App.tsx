import { useState } from 'react';
import { AdminProvider, useAdmin } from './context/AdminContext';
import { AdminShell } from './components/layout/AdminShell';
import { ToastList } from './components/ui/AdminUI';
import { RpmSplashOverlay } from './components/brand/RpmSplashOverlay';
import { AdminLoginPage } from './pages/AdminLoginPage';
import {
  getSavedAdminSession,
  clearAdminSession,
  type AdminSession,
} from './services/apiClient';
import { ADMIN_ROLES, type AdminRole } from './types/admin';

import {
  OverallViewPage,
  BusinessOverviewPage,
  TodaysOperationsPage,
  AnalyticsReportsPage,
} from './pages/DashboardPages';
import {
  CustomersPage,
  ProvidersPage,
  ProviderVerificationPage,
  AccountRestrictionsPage,
} from './pages/UserManagementPages';
import {
  CustomerRegistrationOverviewPage,
  CustomerReviewsRatingsPage,
  CustomerNotificationsPage,
  CustomerBookingViewPage,
} from './pages/CustomerManagementPages';
import {
  CategoriesPage,
  AreasOfExpertisePage,
  ServiceListingsPage,
  ServiceApprovalPage,
  PricingPackagesPage,
  BookingDeliveryModelsPage,
  AvailabilityManagementPage,
} from './pages/ServicesCatalogPages';
import { BookingsOpsPage } from './pages/BookingsOpsPages';
import {
  TransactionsPage,
  RefundsPage,
  ProviderPayoutsPage,
  PlatformCommissionPage,
  RevenueReportsPage,
} from './pages/FinanceOpsPages';
import {
  SupportOpsPage,
  MessageTemplatesPage,
  AnnouncementsPage,
} from './pages/CommunicationPages';
import {
  CitiesServiceAreasPage,
  AdminUsersPermissionsPage,
  PolicySettingsPage,
  ActivityLogsPage,
} from './pages/PlatformSettingsPages';
import { DisputeResolutionPage } from './pages/DisputeResolutionPages';
import { DemandAnalyticsPage } from './pages/DemandAnalyticsPages';

function AdminRouter({
  adminSession,
  onLogout,
}: {
  adminSession: AdminSession;
  onLogout: () => void;
}) {
  const { activeModule, toasts, dismissToast } = useAdmin();

  const renderPage = () => {
    switch (activeModule) {
      // 01. Dashboard
      case 'overall-view':
        return <OverallViewPage />;
      case 'business-overview':
        return <BusinessOverviewPage />;
      case 'todays-operations':
        return <TodaysOperationsPage />;
      case 'analytics-reports':
        return <AnalyticsReportsPage />;

      // 02. User Management
      case 'customers':
        return <CustomersPage />;
      case 'providers':
        return <ProvidersPage />;
      case 'provider-verification':
        return <ProviderVerificationPage />;
      case 'reviews-ratings':
      case 'customer-reviews-ratings':
        return <CustomerReviewsRatingsPage />;
      case 'account-restrictions':
        return <AccountRestrictionsPage />;

      // 03. Customer App Management
      case 'customer-registration-overview':
        return <CustomerRegistrationOverviewPage />;
      case 'customer-notifications':
        return <CustomerNotificationsPage />;

      // 03. Expertise & Services
      case 'categories':
        return <CategoriesPage />;
      case 'areas-of-expertise':
        return <AreasOfExpertisePage />;
      case 'service-listings':
        return <ServiceListingsPage />;
      case 'service-approval':
        return <ServiceApprovalPage />;
      case 'pricing-packages':
        return <PricingPackagesPage />;
      case 'booking-delivery-models':
        return <BookingDeliveryModelsPage />;
      case 'availability-management':
        return <AvailabilityManagementPage />;

      // 04. Booking Management
      case 'bookings-all':
        return <BookingsOpsPage view="all" />;
      case 'bookings-today':
        return <BookingsOpsPage view="today" />;
      case 'bookings-pending':
        return <BookingsOpsPage view="pending" />;
      case 'bookings-upcoming':
        return <BookingsOpsPage view="upcoming" />;
      case 'bookings-in-progress':
        return <BookingsOpsPage view="in-progress" />;
      case 'bookings-completed':
        return <BookingsOpsPage view="completed" />;
      case 'bookings-cancelled-rescheduled':
        return <BookingsOpsPage view="cancelled-rescheduled" />;
      case 'bookings-disputes':
        return <BookingsOpsPage view="disputes" />;
      case 'bookings-customer-view':
        return <CustomerBookingViewPage />;

      // 05. Finance Management
      case 'transactions':
        return <TransactionsPage />;
      case 'refunds':
        return <RefundsPage />;
      case 'provider-payouts':
        return <ProviderPayoutsPage />;
      case 'platform-commission':
        return <PlatformCommissionPage />;
      case 'revenue-reports':
        return <RevenueReportsPage />;

      // 06. Communication & Support
      case 'support-tickets':
        return <SupportOpsPage kind="All" />;
      case 'customer-complaints':
        return <SupportOpsPage kind="Customer Complaint" />;
      case 'provider-support':
        return <SupportOpsPage kind="Provider Support" />;
      case 'notifications':
        return <MessageTemplatesPage notificationsView />;
      case 'message-templates':
        return <MessageTemplatesPage />;
      case 'announcements':
        return <AnnouncementsPage />;

      // 07. Platform Settings
      case 'cities-service-areas':
        return <CitiesServiceAreasPage />;
      case 'admin-users-permissions':
        return <AdminUsersPermissionsPage />;
      case 'booking-policies':
        return <PolicySettingsPage tab="booking" />;
      case 'payment-config':
        return <PolicySettingsPage tab="payment" />;
      case 'commission-config':
        return <PolicySettingsPage tab="commission" />;
      case 'general-settings':
        return <PolicySettingsPage tab="general" />;
      case 'activity-logs':
        return <ActivityLogsPage />;

      // 09. Dispute & Resolution Centre
      case 'disputes-all':
        return <DisputeResolutionPage view="all" />;
      case 'disputes-customer':
        return <DisputeResolutionPage view="customer" />;
      case 'disputes-expert':
        return <DisputeResolutionPage view="expert" />;
      case 'disputes-payment':
        return <DisputeResolutionPage view="payment" />;
      case 'disputes-quality':
        return <DisputeResolutionPage view="quality" />;
      case 'disputes-noshow':
        return <DisputeResolutionPage view="noshow" />;
      case 'disputes-refunds':
        return <DisputeResolutionPage view="refunds" />;
      case 'disputes-investigation':
        return <DisputeResolutionPage view="investigation" />;
      case 'disputes-resolved':
        return <DisputeResolutionPage view="resolved" />;
      case 'disputes-escalated':
        return <DisputeResolutionPage view="escalated" />;
      case 'disputes-history':
        return <DisputeResolutionPage view="history" />;

      // 10. Demand & Coverage Analytics
      case 'demand-overview':
        return <DemandAnalyticsPage view="overview" />;
      case 'demand-expertise':
        return <DemandAnalyticsPage view="expertise" />;
      case 'demand-services':
        return <DemandAnalyticsPage view="services" />;
      case 'demand-unfulfilled':
        return <DemandAnalyticsPage view="unfulfilled" />;
      case 'demand-localities':
        return <DemandAnalyticsPage view="localities" />;
      case 'demand-availability':
        return <DemandAnalyticsPage view="availability" />;
      case 'demand-gaps':
        return <DemandAnalyticsPage view="gaps" />;
      case 'demand-search-trends':
        return <DemandAnalyticsPage view="search-trends" />;
      case 'demand-category-perf':
        return <DemandAnalyticsPage view="category-perf" />;
      case 'demand-city-expansion':
        return <DemandAnalyticsPage view="city-expansion" />;

      default:
        return <BusinessOverviewPage />;
    }
  };

  return (
    <>
      <RpmSplashOverlay />
      <AdminShell adminSession={adminSession} onLogout={onLogout}>
        <div key={activeModule} className="rpm-page-enter">
          {renderPage()}
        </div>
      </AdminShell>
      <ToastList toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

function AuthenticatedAdminApp({
  adminSession,
  onLogout,
}: {
  adminSession: AdminSession;
  onLogout: () => void;
}) {
  const { setCurrentRole } = useAdmin();
  const [syncedRole, setSyncedRole] = useState(false);

  if (!syncedRole) {
    const matched = ADMIN_ROLES.find((r) => r === adminSession.roleLabel) as AdminRole | undefined;
    if (matched) setCurrentRole(matched);
    setSyncedRole(true);
  }

  return <AdminRouter adminSession={adminSession} onLogout={onLogout} />;
}

export default function App() {
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() => getSavedAdminSession());

  const handleLogout = () => {
    clearAdminSession();
    setAdminSession(null);
  };

  if (!adminSession) {
    return (
      <>
        <RpmSplashOverlay />
        <AdminLoginPage onSuccess={(session) => setAdminSession(session)} />
      </>
    );
  }

  return (
    <AdminProvider>
      <AuthenticatedAdminApp adminSession={adminSession} onLogout={handleLogout} />
    </AdminProvider>
  );
}
