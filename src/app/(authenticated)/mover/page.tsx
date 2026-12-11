"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import DriverService from "@/lib/api/admin/drivers";
import DataTable from "@/components/shared/DataTable";
import SearchBar from "@/components/shared/SearchBar";
import StatusBadge from "@/components/shared/StatusBadge";
import CellStack from "@/components/shared/CellStack";
import StatCards from "@/components/shared/StatCards";
import { useListStats } from "@/hooks/useListStats";
import RegisteredRangeChip, { useRegisteredRange } from "@/components/shared/RegisteredRangeChip";
import { usePermissions } from "@/lib/auth/permissions";
import Button from "@/components/shared/Button";
import Toast, { ToastRef } from "@/components/shared/Toast";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { useDebounce } from "@/hooks/useDebounce";
import ExcelExportButton from "@/components/shared/ExcelExportButton";
import { downloadExcel, fetchAllPages, formatExportDate, yesNo } from "@/lib/exportExcel";

interface VerificationStatus {
  personal_info: "PENDING" | "VERIFIED" | "REJECTED";
  document: "PENDING" | "VERIFIED" | "REJECTED";
  vehicle: "PENDING" | "VERIFIED" | "REJECTED";
  id_confirmation: "PENDING" | "VERIFIED" | "REJECTED";
  bank_account: "PENDING" | "VERIFIED" | "REJECTED";
}

interface Driver {
  id: number;
  public_id: string;
  short_code: string;
  first_name: string | null;
  last_name: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  picture: string | null;
  profile_image_url: string | null;
  uploaded_files?: {
    profile_image?: string;
    national_id_image?: string;
    driver_license_image?: string;
    vehicle_image?: string;
    vehicle_certificate?: string;
    selfie_image?: string;
  };
  otp_verified: boolean;
  provider: string;
  apple_id: string | null;
  birth_date: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  full_name: string | null;
  kyc_status: string;
  status: string;
  no_show_count: number;
  verificationStatus: VerificationStatus;
  verificationProgress: string;
  suspended_at?: string | null;
  approvalChecklist?: ApprovalChecklist;
}

interface ApprovalChecklist {
  ready_to_approve: boolean;
  fully_verified: boolean;
  not_submitted: string[];
  rejected: string[];
  awaiting_review: string[];
}

export default function DriverListPage() {
  const router = useRouter();
  const { can } = usePermissions();
  const searchParams = useSearchParams();
  const { createdFrom, createdTo } = useRegisteredRange();
  const [filtersReady, setFiltersReady] = useState(false);
  const toast = useRef<ToastRef>(null);
  const driverService = new DriverService();

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [allDrivers, setAllDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialLoad, setInitialLoad] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebounce(searchQuery, 500);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [kycStatusFilter, setKycStatusFilter] = useState<string>("");
  const [isVerifiedFilter, setIsVerifiedFilter] = useState<string>("");
  const [isRejectedFilter, setIsRejectedFilter] = useState<string>("");
  const [suspendedFilter, setSuspendedFilter] = useState<string>("");
  const [readyFilter, setReadyFilter] = useState<string>("");
  const { counts: moverCounts, reload: reloadMoverCounts } = useListStats("drivers");
  const [providerFilter, setProviderFilter] = useState<string>("");
  const [confirmDialog, setConfirmDialog] = useState<{
    visible: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    variant: "primary" | "danger" | "success";
  }>({
    visible: false,
    title: "",
    message: "",
    onConfirm: () => {},
    variant: "primary",
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
  });

  // Fetch on page / search / filter change — all server-side
  // Dashboard links open this list already filtered (?verified=false, ?status=AVAILABLE)
  useEffect(() => {
    setStatusFilter(searchParams.get("status") || "");
    setIsVerifiedFilter(searchParams.get("verified") || "");
    setReadyFilter(searchParams.get("ready") || "");
    setFiltersReady(true);
  }, [searchParams]);

  useEffect(() => {
    if (!filtersReady) return;
    loadDrivers(pagination.page, debouncedSearch, statusFilter, kycStatusFilter, isVerifiedFilter, isRejectedFilter, providerFilter);
  }, [filtersReady, pagination.page, debouncedSearch, statusFilter, kycStatusFilter, isVerifiedFilter, isRejectedFilter, suspendedFilter, readyFilter, providerFilter, createdFrom, createdTo]);

  // Reset to page 1 when search or filters change
  useEffect(() => {
    setPagination((prev) => ({ ...prev, page: 1 }));
  }, [debouncedSearch, statusFilter, kycStatusFilter, isVerifiedFilter, isRejectedFilter, suspendedFilter, readyFilter, providerFilter, createdFrom, createdTo]);

  const loadDrivers = async (page: number, search: string, status: string, kycStatus: string, isVerified: string, isRejected: string, provider: string) => {
    try {
      setLoading(true);
      const result = await driverService.getAllDrivers<Omit<Driver, "name">>({
        page,
        limit: pagination.limit,
        search: search || undefined,
        status: status || undefined,
        kyc_status: kycStatus || undefined,
        is_verified: isVerified || undefined,
        is_rejected: isRejected || undefined,
        suspended: suspendedFilter || undefined,
        ready: readyFilter || undefined,
        provider: provider || undefined,
        created_from: createdFrom || undefined,
        created_to: createdTo || undefined,
      });

      const formatted = result.data.map((driver) => ({
        ...driver,
        name: `${driver.first_name || ""} ${driver.last_name || ""}`.trim() || "No Name",
      }));

      setAllDrivers(formatted);
      setDrivers(formatted);
      setPagination((prev) => ({ ...prev, total: result.meta.total }));
      reloadMoverCounts();
    } catch (error) {
      toast.current?.show({
        severity: "error",
        summary: "Error",
        detail: "Failed to load movers",
        life: 3000,
      });
    } finally {
      setInitialLoad(false);
      setLoading(false);
    }
  };

  const confirmDelete = (driver: Driver) => {
    setConfirmDialog({
      visible: true,
      title: "Confirm Deletion",
      message: `Are you sure you want to delete ${driver.name}? This action cannot be undone.`,
      onConfirm: () => handleDelete(driver),
      variant: "danger",
    });
  };

  const handleDelete = async (driver: Driver) => {
    try {
      await driverService.deleteDriver(driver.id);
      toast.current?.show({
        severity: "success",
        summary: "Success",
        detail: `Mover ${driver.name} deleted successfully`,
        life: 3000,
      });
      loadDrivers(pagination.page, debouncedSearch, statusFilter, kycStatusFilter, isVerifiedFilter, isRejectedFilter, providerFilter);
    } catch (caught) {
      const error = caught as Error;
      toast.current?.show({
        severity: "error",
        summary: "Delete Failed",
        detail: error.message || "Failed to delete mover",
        life: 3000,
      });
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const getInitials = (first: string | null, last: string | null) => {
    return ((first?.charAt(0) || "") + (last?.charAt(0) || "")).toUpperCase() || "?";
  };

  const handleRowClick = async (driver: Driver) => {
    router.push(`/mover/${driver.short_code || driver.id}`);
  };

  const getVerificationProgress = (verificationStatus: VerificationStatus) => {
    const total = 5;
    const verified = Object.values(verificationStatus).filter(status => status === "VERIFIED").length;
    return `${verified}/${total}`;
  };

  const getOverallVerificationStatus = (verificationStatus: VerificationStatus) => {
    const statuses = Object.values(verificationStatus);
    const verifiedCount = statuses.filter(status => status === "VERIFIED").length;
    const rejectedCount = statuses.filter(status => status === "REJECTED").length;
    
    if (verifiedCount === 5) return "VERIFIED";
    if (rejectedCount > 0) return "REJECTED";
    return "PENDING";
  };

  // Get paginated data — server handles pagination, use drivers directly

  // Like "Review oldest pending" for business partners: open the mover who has waited longest with everything in
  const reviewOldestReady = async () => {
    try {
      const result = await driverService.getAllDrivers<{ id: number }>({ page: 1, limit: 1, ready: "true" });
      const next = result.data[0];
      if (next) router.push(`/mover/${next.id}`);
      else toast.current?.show({ severity: "info", summary: "Nothing to review", detail: "No movers are ready to approve right now", life: 3000 });
    } catch {
      toast.current?.show({ severity: "error", summary: "Error", detail: "Could not load the review queue", life: 3000 });
    }
  };

  const columns = [
    {
      field: "name",
      header: "Mover",
      sortable: true,
      body: (rowData: Driver) => (
        <div className="flex items-center gap-3">
          {(rowData.picture || rowData.profile_image_url || rowData.uploaded_files?.profile_image) ? (
            <img
              src={rowData.picture || rowData.profile_image_url || rowData.uploaded_files?.profile_image}
              alt={rowData.name}
              className="w-9 h-9 rounded-full object-cover shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#9c27b0] text-white flex items-center justify-center text-[11px] font-semibold shrink-0">
              {getInitials(rowData.first_name, rowData.last_name)}
            </div>
          )}
          <CellStack
            primary={rowData.name}
            secondary={<span className="font-mono">{rowData.short_code || "—"}</span>}
          />
        </div>
      ),
    },
    {
      field: "email",
      header: "Contact",
      sortable: true,
      body: (rowData: Driver) => (
        <CellStack primary={rowData.email || "N/A"} secondary={rowData.phone || "No phone"} />
      ),
    },
    {
      field: "status",
      header: "Status / KYC",
      sortable: true,
      body: (rowData: Driver) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={rowData.status} />
          {rowData.suspended_at && <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] font-semibold">Suspended</span>}
          <span className="text-[11px] text-[#525866]">KYC: {rowData.kyc_status.replace(/_/g, " ")}</span>
        </div>
      ),
    },
    {
      field: "verificationProgress",
      header: "Verification Progress",
      sortable: true,
      body: (rowData: Driver) => (
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-medium">
            {getVerificationProgress(rowData.verificationStatus)}
          </span>
          <StatusBadge status={getOverallVerificationStatus(rowData.verificationStatus)} />
        </div>
      ),
    },
    {
      field: "approvalChecklist",
      header: "Approval checklist",
      body: (rowData: Driver) => {
        const c = rowData.approvalChecklist;
        if (!c) return <span className="text-[#9CA3AF]">—</span>;
        if (c.fully_verified) return <span className="text-[11px] px-2 py-1 rounded-full bg-[#DBEAFE] text-[#1E40AF] font-semibold">Approved</span>;
        if (c.ready_to_approve) {
          return (
            <span title={`Awaiting review: ${c.awaiting_review.join(", ")}`} className="text-[11px] px-2 py-1 rounded-full bg-[#D1FAE5] text-[#065F46] font-semibold cursor-help">
              Ready to approve
            </span>
          );
        }
        return (
          <div className="flex flex-col items-start gap-1">
            {c.rejected.length > 0 && (
              <span title={`Rejected: ${c.rejected.join(", ")}`} className="text-[11px] px-2 py-1 rounded-full bg-[#FEE2E2] text-[#991B1B] font-semibold cursor-help">
                Rejected {c.rejected.length}
              </span>
            )}
            {c.not_submitted.length > 0 && (
              <span title={`Not submitted: ${c.not_submitted.join(", ")}`} className="text-[11px] px-2 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] font-semibold cursor-help">
                Missing {c.not_submitted.length}
              </span>
            )}
          </div>
        );
      },
    },
    {
      field: "created_at",
      header: "Joined Date",
      sortable: true,
      body: (rowData: Driver) => formatDate(rowData.created_at),
    },
    {
      field: "actions",
      header: "Actions",
      body: (rowData: Driver) => (
        <div className="flex items-center gap-2">
          <button
            disabled={!can("account.delete")}
            onClick={(e) => {
              e.stopPropagation();
              confirmDelete(rowData);
            }}
            className="text-[#DC2626] hover:underline text-[13px] font-semibold py-2.5 px-2 -mx-2 disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed"
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  const exportDrivers = async () => {
    try {
      const rows = await fetchAllPages<Driver>((page, limit) =>
        driverService.getAllDrivers<Driver>({
          page,
          limit,
          search: debouncedSearch || undefined,
          status: statusFilter || undefined,
          kyc_status: kycStatusFilter || undefined,
          is_verified: isVerifiedFilter || undefined,
          is_rejected: isRejectedFilter || undefined,
          suspended: suspendedFilter || undefined,
          ready: readyFilter || undefined,
          provider: providerFilter || undefined,
          created_from: createdFrom || undefined,
          created_to: createdTo || undefined,
        }),
      );
      if (rows.length === 0) {
        toast.current?.show({ severity: "warn", summary: "Nothing to export", detail: "No movers match the current filters", life: 3000 });
        return;
      }
      await downloadExcel("movers", "Movers", [
        { header: "Name", width: 26, value: (d: Driver) => `${d.first_name || ""} ${d.last_name || ""}`.trim() || "No Name" },
        { header: "Code", width: 14, value: (d: Driver) => d.short_code },
        { header: "Email", width: 30, value: (d: Driver) => d.email },
        { header: "Phone", width: 16, value: (d: Driver) => d.phone },
        { header: "Status", width: 14, value: (d: Driver) => d.status },
        { header: "KYC status", width: 14, value: (d: Driver) => d.kyc_status },
        { header: "Verification progress", width: 20, value: (d: Driver) => d.verificationProgress },
        {
          header: "Approval checklist",
          width: 40,
          value: (d: Driver) => {
            const c = d.approvalChecklist;
            if (!c) return "";
            if (c.fully_verified) return "Approved";
            if (c.ready_to_approve) return "Ready to approve";
            return [c.rejected.length ? `Rejected: ${c.rejected.join(", ")}` : "", c.not_submitted.length ? `Missing: ${c.not_submitted.join(", ")}` : ""].filter(Boolean).join("; ");
          },
        },
        { header: "Sign-up method", width: 16, value: (d: Driver) => d.provider },
        { header: "Joined", width: 22, value: (d: Driver) => formatExportDate(d.created_at) },
      ], rows);
      toast.current?.show({ severity: "success", summary: "Exported", detail: `${rows.length} movers exported`, life: 3000 });
    } catch (caught) {
      const error = caught as Error;
      toast.current?.show({ severity: "error", summary: "Export failed", detail: error.message || "Could not export movers", life: 4000 });
    }
  };

  return (
    <>
      <Toast ref={toast} />
      
      <ConfirmDialog
        visible={confirmDialog.visible}
        onHide={() => setConfirmDialog(prev => ({ ...prev, visible: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmVariant={confirmDialog.variant}
        icon={confirmDialog.variant === "danger" ? "pi-exclamation-triangle" : "pi-check-circle"}
      />

      <div className="flex flex-col gap-4">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-[24px] font-bold text-[#111827]">Mover Management</h1>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={reviewOldestReady}
              className="px-4 py-2 border border-[#2563EB] text-[#2563EB] rounded-lg text-[13px] font-semibold hover:bg-[#EFF6FF] transition-colors"
            >
              Review oldest ready
            </button>
            <ExcelExportButton onExport={exportDrivers} />
          <button
            disabled={!can("account.create")}
            onClick={() => router.push("/mover/create")}
            className="px-4 py-2 bg-[#2563EB] text-white rounded-lg text-[13px] font-semibold hover:bg-[#1d4ed8] transition-colors flex items-center gap-2"
          >
            <i className="pi pi-plus text-sm" />
            Create Mover
          </button>
          </div>
        </div>

        <StatCards
          cards={(() => {
            const none = !statusFilter && !isVerifiedFilter && !isRejectedFilter && !suspendedFilter && !readyFilter;
            const set = (verified: string, rejected: string, status = "", suspended = "", ready = "") => () => {
              setIsVerifiedFilter(verified);
              setIsRejectedFilter(rejected);
              setStatusFilter(status);
              setSuspendedFilter(suspended);
              setReadyFilter(ready);
            };
            const readyOnly = readyFilter === "true";
            const verifiedOnly = isVerifiedFilter === "true" && !isRejectedFilter && !statusFilter && !suspendedFilter && !readyFilter;
            const pending = isVerifiedFilter === "false" && isRejectedFilter === "false" && !statusFilter && !suspendedFilter && !readyFilter;
            const rejected = isRejectedFilter === "true" && !statusFilter && !suspendedFilter && !readyFilter;
            const suspended = suspendedFilter === "true";
            const available = statusFilter === "AVAILABLE" && isVerifiedFilter === "true" && !suspendedFilter;
            return [
              { key: "all", label: "All movers", value: moverCounts?.total, active: none, onClick: set("", "") },
              { key: "verified", label: "Verified", value: moverCounts?.verified, tone: "good" as const, active: verifiedOnly, onClick: verifiedOnly ? set("", "") : set("true", "") },
              { key: "ready", label: "Ready to approve", value: moverCounts?.ready_to_approve, tone: "good" as const, active: readyOnly, onClick: readyOnly ? set("", "") : set("", "", "", "", "true") },
              { key: "pending", label: "Awaiting verification", value: moverCounts?.pending, tone: "warn" as const, active: pending, onClick: pending ? set("", "") : set("false", "false") },
              { key: "rejected", label: "Rejected", value: moverCounts?.rejected, tone: "bad" as const, active: rejected, onClick: rejected ? set("", "") : set("", "true") },
              { key: "suspended", label: "Suspended", value: moverCounts?.suspended, tone: "bad" as const, active: suspended, onClick: suspended ? set("", "") : set("", "", "", "true") },
              { key: "available", label: "Available now", value: moverCounts?.available, tone: "good" as const, active: available, onClick: available ? set("", "") : set("true", "", "AVAILABLE") },
            ];
          })()}
        />

        <RegisteredRangeChip />

        {/* Search Bar and Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[250px]">
            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search movers by name, email, or phone..."
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 border border-[#E1E4EA] rounded-lg text-[13px] font-medium text-[#525866] focus:outline-none focus:border-[#2563EB] bg-white"
          >
            <option value="">All Status</option>
            <option value="OFFLINE">Offline</option>
            <option value="AVAILABLE">Available</option>
            <option value="ON_TRIP">On Trip</option>
            <option value="BUSY">Busy</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <select
            value={kycStatusFilter}
            onChange={(e) => setKycStatusFilter(e.target.value)}
            className="px-4 py-2 border border-[#E1E4EA] rounded-lg text-[13px] font-medium text-[#525866] focus:outline-none focus:border-[#2563EB] bg-white"
          >
            <option value="">All KYC Status</option>
            <option value="not_uploaded">Not Uploaded</option>
            <option value="pending">Pending</option>
            <option value="abandoned">Abandoned</option>
            <option value="failed">Failed</option>
            <option value="completed">Completed</option>
          </select>

          <select
            value={isVerifiedFilter}
            onChange={(e) => setIsVerifiedFilter(e.target.value)}
            className="px-4 py-2 border border-[#E1E4EA] rounded-lg text-[13px] font-medium text-[#525866] focus:outline-none focus:border-[#2563EB] bg-white"
          >
            <option value="">All Verification</option>
            <option value="true">Fully Verified</option>
            <option value="false">Not Verified</option>
          </select>

          <select
            value={isRejectedFilter}
            onChange={(e) => setIsRejectedFilter(e.target.value)}
            className="px-4 py-2 border border-[#E1E4EA] rounded-lg text-[13px] font-medium text-[#525866] focus:outline-none focus:border-[#2563EB] bg-white"
          >
            <option value="">All Rejection Status</option>
            <option value="true">Rejected</option>
            <option value="false">Not Rejected</option>
          </select>

          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="px-4 py-2 border border-[#E1E4EA] rounded-lg text-[13px] font-medium text-[#525866] focus:outline-none focus:border-[#2563EB] bg-white"
          >
            <option value="">All Providers</option>
            <option value="CREDENTIALS">Email/Password</option>
            <option value="GOOGLE">Google</option>
            <option value="APPLE">Apple</option>
            <option value="FACEBOOK">Facebook</option>
          </select>
        </div>
        {initialLoad && loading ? (
          <DataTable data={[]} columns={columns} loading pagination={pagination} />
        ) : (
          <DataTable
            data={drivers}
            columns={columns}
            loading={false}
            pagination={pagination}
            onPaginationChange={(newPagination) => setPagination(newPagination)}
            onRowClick={handleRowClick}
            emptyMessage="No movers found"
          />
        )}
      </div>
    </>
  );
}
