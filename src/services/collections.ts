/**
 * Firestore collection IDs — must match the web ERP application exactly.
 */
export const COLLECTIONS = {
  /** Login profiles (role, tenantId, orgName, avatar, …) */
  userProfiles: 'userProfiles',
  /** Organisation / tenant accounts (superadmin-managed) */
  organisationTenants: 'organisationTenants',
  /** Employees belonging to a tenant */
  tenantEmployees: 'tenantEmployees',
  /** Client projects per tenant */
  tenantProjects: 'tenantProjects',
  /** Sales pipeline leads */
  salesLeads: 'salesLeads',
  /** Company hardware / software / access assets */
  companyAssets: 'companyAssets',
  /** Internal noticeboard posts */
  companyNotices: 'companyNotices',
  /** Client payments linked to projects */
  projectPayments: 'projectPayments',
  /** Tenant overhead & project expenses */
  tenantExpenses: 'tenantExpenses',
  /** Client & employer invoices */
  clientInvoices: 'clientInvoices',
  /** Admin internal notes (general, project, employee, meeting) */
  internalAdminNotes: 'internalAdminNotes',
  /** Department-wide tasks assigned by admin */
  departmentAssignedTasks: 'departmentAssignedTasks',
  /** Employee-owned kanban tasks (synced for admin team status) */
  tenantEmployeeTasks: 'tenantEmployeeTasks',
  /** Approved / announced employee leave */
  employeeLeaveNotices: 'employeeLeaveNotices',
  /** Pending employee leave requests */
  employeeLeaveRequests: 'employeeLeaveRequests',
  /** Website checkout / subscription orders */
  websiteSubscriptionOrders: 'websiteSubscriptionOrders',
  /** Superadmin-created billing invoices for tenant subscriptions */
  subscriptionInvoices: 'subscriptionInvoices',
  /** Public pricing plan catalog */
  subscriptionPricingPlans: 'subscriptionPricingPlans',
  /** Superadmin platform-level expenses */
  superadminPlatformExpenses: 'superadminPlatformExpenses',
  /** Support & tenant admin DM threads */
  supportChatThreads: 'supportChatThreads',
  /** Platform bootstrap config (doc: config) */
  platformSettings: 'platformSettings',
  /** Per-user workspace calendar events */
  userCalendarEvents: 'userCalendarEvents',
  /** Active clock-in session per user (cross-device sync) */
  employeeActiveSessions: 'employeeActiveSessions',
  /** Completed attendance records */
  employeeAttendanceRecords: 'employeeAttendanceRecords',
  /** Performance points log entries */
  employeePointsEntries: 'employeePointsEntries',
  /** Shift templates per tenant */
  tenantShiftTemplates: 'tenantShiftTemplates',
  /** Shift assignments per tenant */
  tenantShiftAssignments: 'tenantShiftAssignments',
  /** HR disciplinary records (admin + HR only) */
  disciplinaryRecords: 'disciplinaryRecords',
  /** Flagged suspicious auto clock-out sessions */
  suspiciousSessions: 'suspiciousSessions',
  /** WhatsApp Cloud API message logs (admin send, webhook receive) */
  whatsappMessageLogs: 'whatsappMessageLogs',
  /** Tenant-wide connected provider accounts (Microsoft / Google, no secrets) */
  integrationAccounts: 'integrationAccounts',
  /** Official email inbox and outbound email records */
  officialEmailMessages: 'officialEmailMessages',
  /** Google Meet / calendar meetings created from CRM */
  tenantMeetings: 'tenantMeetings',
  /** Workspace channels (Slack-style) per tenant — cross-device via Firestore */
  tenantWorkspaceChannels: 'tenantWorkspaceChannels',
  /** Subcollection under tenantWorkspaceChannels for channel messages */
  tenantWorkspaceChannelMessages: 'tenantWorkspaceChannelMessages',
  /** Coupons for subscription plans */
  coupons: 'coupons',
  /** Tenant documents and file storage */
  tenantDocuments: 'tenantDocuments',
  /** Tenant backup records (admin/hr only) */
  tenantBackups: 'tenantBackups',
} as const;

/** Subcollection under supportChatThreads */
export const SUPPORT_MESSAGES = 'supportChatMessages' as const;
