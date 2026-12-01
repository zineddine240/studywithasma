"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import {
  Check,
  X,
  Eye,
  Edit,
  UserPlus,
  UserX,
  Phone,
  Globe,
  Award,
  BookOpen,
  Calendar,
  CreditCard,
  MessageSquare,
  Group,
  Search,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DatePicker } from "@/components/ui/date-picker";
import { parseISO } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

const DURATION_OPTIONS = [
  { value: "1", label: "1 Month" },
  { value: "3", label: "3 Months" },
  { value: "6", label: "6 Months" },
  { value: "permanent", label: "Permanent / No Expiry" },
  { value: "custom", label: "Specific Expiry Date (Custom Date Range)" },
];

const EDIT_DURATION_OPTIONS = [
  { value: "keep", label: "Keep Current Expiry" },
  { value: "1", label: "+1 Month from Today" },
  { value: "3", label: "+3 Months from Today" },
  { value: "6", label: "+6 Months from Today" },
  { value: "permanent", label: "Permanent / No Expiry" },
  { value: "custom", label: "Specific Expiry Date (Custom Date Range)" },
];
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  approveEnrollment,
  rejectEnrollment,
  updateEnrollmentAction,
  revokeEnrollmentAction,
  createDirectEnrollmentAction,
} from "./actions";
import { approveStudentIntoCohort } from "@/lib/cohorts/actions";

interface EnrollmentRequest {
  id: string;
  student_id: string;
  course_id: string;
  current_english_level?: string;
  target_band?: string;
  reason?: string;
  additional_message?: string;
  status: string;
  expires_at?: string;
  created_at: string;
  student?: {
    id: string;
    full_name: string;
    email: string;
    phone?: string;
    country?: string;
    target_band?: string;
    group_name?: string;
    enrollment_expiry?: string;
    is_enrolled?: boolean;
  };
  course?: {
    id: string;
    title: string;
    badge?: string;
  };
  requested_cohort?: {
    id: string;
    name: string;
    max_students: number;
  };
}

interface CourseItem {
  id: string;
  title: string;
  badge?: string;
}

interface StudentItem {
  id: string;
  full_name: string;
  email: string;
  is_enrolled?: boolean;
  enrolled_course_id?: string;
  target_band?: string;
  group_name?: string;
}

import { AdminPagination } from "@/components/admin/AdminPagination";
import { searchStudentsAction } from "./search-student-action";

export default function EnrollmentDashboard({
  initialRequests,
  courses = [],
  allCohorts = [],
  currentPage,
  totalPages,
  totalMatches,
  counts = { all: 0, pending: 0, approved: 0, expired: 0, rejected: 0 },
  currentStatus = "all",
  currentQuery = "",
}: {
  initialRequests: any[];
  courses?: CourseItem[];
  allCohorts?: any[];
  currentPage: number;
  totalPages: number;
  totalMatches?: number;
  counts?: {
    all: number;
    pending: number;
    approved: number;
    expired: number;
    rejected: number;
  };
  currentStatus?: string;
  currentQuery?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isSearchPending, startSearchTransition] = useTransition();

  const [requests, setRequests] = useState<EnrollmentRequest[]>(initialRequests);
  const [selectedRequest, setSelectedRequest] = useState<EnrollmentRequest | null>(null);
  const [searchInput, setSearchInput] = useState(currentQuery);

  useEffect(() => {
    setRequests(initialRequests);
  }, [initialRequests]);

  useEffect(() => {
    setSearchInput(currentQuery);
  }, [currentQuery]);

  // Debounced server-side search synced to URL `?q=`
  useEffect(() => {
    const trimmedInput = searchInput.trim();
    const trimmedCurrent = currentQuery.trim();
    if (trimmedInput === trimmedCurrent) return;

    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (trimmedInput) {
        params.set("q", trimmedInput);
      } else {
        params.delete("q");
      }
      params.set("page", "1");
      startSearchTransition(() => {
        router.replace(`${pathname}?${params.toString()}`);
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [searchInput, currentQuery, pathname, router, searchParams]);

  const handleClearSearch = () => {
    setSearchInput("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("q");
    params.set("page", "1");
    startSearchTransition(() => {
      router.replace(`${pathname}?${params.toString()}`);
    });
  };

  // Modals state
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDirectEnrollOpen, setIsDirectEnrollOpen] = useState(false);
  const [isRevokeOpen, setIsRevokeOpen] = useState(false);

  // Form states for Approve / Edit
  const [editCourseId, setEditCourseId] = useState("");
  const [editTargetBand, setEditTargetBand] = useState("");
  const [editGroupName, setEditGroupName] = useState("");
  const [duration, setDuration] = useState<number | "permanent" | "keep" | "custom">(1);
  const [customExpiryDate, setCustomExpiryDate] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [assignedCohortId, setAssignedCohortId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Direct Enroll Form state
  const [directStudentId, setDirectStudentId] = useState("");
  const [directCourseId, setDirectCourseId] = useState("");
  const [directTargetBand, setDirectTargetBand] = useState("6.5");
  const [directGroupName, setDirectGroupName] = useState("Self-Paced");
  const [directDuration, setDirectDuration] = useState<number | "permanent" | "custom">(1);
  const [directCustomExpiryDate, setDirectCustomExpiryDate] = useState("");
  const [directNotes, setDirectNotes] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [searchResults, setSearchResults] = useState<StudentItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    if (studentSearch.length < 2) {
      setSearchResults([]);
      return;
    }
    const delay = setTimeout(async () => {
      setIsSearching(true);
      const res = await searchStudentsAction(studentSearch);
      setSearchResults(res);
      setIsSearching(false);
    }, 400);
    return () => clearTimeout(delay);
  }, [studentSearch]);

  // Helper to check if enrollment is expired
  const isEnrollmentExpired = (req: EnrollmentRequest): boolean => {
    if (req.status !== "approved") return false;
    const expiry = req.expires_at || req.student?.enrollment_expiry;
    if (!expiry) return false;
    return new Date(expiry) < new Date();
  };

  const handleTabChange = (st: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (st === "all") {
      params.delete("status");
    } else {
      params.set("status", st);
    }
    params.set("page", "1");
    router.push(`${pathname}?${params.toString()}`);
  };

  const filteredRequests = requests.filter((r) => {
    if (currentStatus === "all") return true;
    if (currentStatus === "pending") return r.status === "pending";
    if (currentStatus === "approved") return r.status === "approved" && !isEnrollmentExpired(r);
    if (currentStatus === "expired") return isEnrollmentExpired(r);
    if (currentStatus === "rejected") return r.status === "rejected";
    return true;
  });

  const getTabCount = (tab: string) => {
    return counts[tab as keyof typeof counts] ?? 0;
  };

  // Open Edit Modal
  const openEditModal = (req: EnrollmentRequest) => {
    setSelectedRequest(req);
    setEditCourseId(req.course_id || req.course?.id || (courses[0]?.id ?? ""));
    setEditTargetBand(req.target_band || req.student?.target_band || "6.5");
    setEditGroupName(req.student?.group_name || "Self-Paced");
    setDuration(isEnrollmentExpired(req) ? 1 : "keep");
    setCustomExpiryDate("");
    setPaymentNotes("");
    setIsEditOpen(true);
  };

  // Open View Modal
  const openViewModal = (req: EnrollmentRequest) => {
    setSelectedRequest(req);
    setIsViewOpen(true);
  };

  // Open Revoke Modal
  const openRevokeModal = (req: EnrollmentRequest) => {
    setSelectedRequest(req);
    setIsRevokeOpen(true);
  };

  // Submit Approval
  const handleApprove = async () => {
    if (!selectedRequest) return;
    setIsSubmitting(true);
    try {
      // Approve enrollment broadly
      const res = await approveEnrollment(
        selectedRequest.id,
        selectedRequest.student_id,
        selectedRequest.course_id,
        selectedRequest.target_band || "6.5",
        duration === "keep" ? 1 : duration,
        paymentNotes,
        customExpiryDate
      );
      if (res.error) throw new Error(res.error);

      // If a cohort is selected, assign it
      if (assignedCohortId && assignedCohortId !== "none") {
        const cohortRes = await approveStudentIntoCohort(selectedRequest.id, selectedRequest.student_id, assignedCohortId);
        if (cohortRes.error) throw new Error(cohortRes.error);
      }

      toast.success("Enrollment approved successfully!");
      setRequests((prev) =>
        prev.map((r) =>
          r.id === selectedRequest.id ? { ...r, status: "approved" } : r
        )
      );
      setIsApproveOpen(false);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Rejection
  const handleReject = async (requestId: string) => {
    if (!confirm("Are you sure you want to reject this request?")) return;
    try {
      const res = await rejectEnrollment(requestId);
      if (res.error) throw new Error(res.error);

      toast.success("Enrollment request rejected.");
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: "rejected" } : r))
      );
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  // Submit Edit Update
  const handleEditSubmit = async () => {
    if (!selectedRequest) return;
    setIsSubmitting(true);
    try {
      const res = await updateEnrollmentAction(
        selectedRequest.id,
        selectedRequest.student_id,
        editCourseId,
        editTargetBand,
        editGroupName,
        duration,
        paymentNotes,
        customExpiryDate
      );
      if (res.error) throw new Error(res.error);

      toast.success("Enrollment updated successfully!");
      const selectedCourse = courses.find((c) => c.id === editCourseId);
      setRequests((prev) =>
        prev.map((r) => {
          if (r.id !== selectedRequest.id) return r;
          return {
            ...r,
            course_id: editCourseId,
            target_band: editTargetBand,
            course: selectedCourse ? { id: selectedCourse.id, title: selectedCourse.title, badge: selectedCourse.badge || "" } : r.course,
            student: r.student ? { ...r.student, group_name: editGroupName, target_band: editTargetBand } : r.student,
          };
        })
      );
      setIsEditOpen(false);
      router.refresh();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Revoke Access
  const handleRevokeSubmit = async () => {
    if (!selectedRequest) return;
    setIsSubmitting(true);
    try {
      const res = await revokeEnrollmentAction(selectedRequest.id, selectedRequest.student_id);
      if (res.error) throw new Error(res.error);

      toast.success("Student access revoked.");
      setRequests((prev) =>
        prev.map((r) => (r.id === selectedRequest.id ? { ...r, status: "rejected" } : r))
      );
      setIsRevokeOpen(false);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Direct Manual Enrollment
  const handleDirectEnrollSubmit = async () => {
    if (!directStudentId || !directCourseId) {
      toast.error("Please select both a student and a course.");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await createDirectEnrollmentAction(
        directStudentId,
        directCourseId,
        directTargetBand,
        directGroupName,
        directDuration,
        directNotes,
        directCustomExpiryDate
      );
      if (res.error) throw new Error(res.error);

      toast.success("Student enrolled directly!");
      setIsDirectEnrollOpen(false);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Main Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Enrollment Requests
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage student course registrations, view profiles, and edit access.
          </p>
        </div>

        <Button
          onClick={() => {
            setDirectStudentId("");
            setDirectCourseId(courses[0]?.id || "");
            setIsDirectEnrollOpen(true);
          }}
          className="font-bold flex items-center gap-2"
        >
          <UserPlus className="w-4 h-4" />
          Direct Enroll Student
        </Button>
      </div>

      {/* Filter Tabs & Debounced Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {["all", "pending", "approved", "expired", "rejected"].map((st) => (
            <button
              key={st}
              onClick={() => handleTabChange(st)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                currentStatus === st
                  ? "bg-primary text-white"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {st} ({getTabCount(st)})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full lg:w-96">
          <div className="relative flex-1">
            {isSearchPending ? (
              <Loader2 className="w-4 h-4 text-primary animate-spin absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : (
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email, phone, country, course, band..."
              aria-label="Search students and enrollment requests"
              className="pl-9 pr-8 h-9 text-sm"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {currentQuery && typeof totalMatches === "number" && (
            <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              {totalMatches} {totalMatches === 1 ? "result" : "results"}
            </span>
          )}
        </div>
      </div>

      {/* Table Container */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Course</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRequests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  {currentQuery ? (
                    <div className="flex flex-col items-center gap-2">
                      <span>No enrollment requests match &ldquo;{currentQuery}&rdquo;.</span>
                      <Button type="button" variant="outline" size="sm" onClick={handleClearSearch}>
                        Clear search
                      </Button>
                    </div>
                  ) : (
                    "No enrollment requests found."
                  )}
                </TableCell>
              </TableRow>
            ) : (
              filteredRequests.map((request) => {
                const isExpired = isEnrollmentExpired(request);

                return (
                  <TableRow key={request.id}>
                    <TableCell>
                      <div className="font-bold text-foreground">
                        {request.student?.full_name || "Unknown Student"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {request.student?.email}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="font-bold text-foreground">{request.course?.title || "Course"}</div>
                      <div className="text-xs text-muted-foreground">
                        Target: Band {request.target_band || request.student?.target_band || "6.5"}
                      </div>
                    </TableCell>

                    <TableCell className="text-sm font-medium text-muted-foreground">
                      {format(new Date(request.created_at), "MMM d, yyyy")}
                    </TableCell>

                    <TableCell>
                      {isExpired ? (
                        <Badge
                          variant="outline"
                          className="font-bold px-2.5 py-0.5 border-amber-500/50 text-amber-600 bg-amber-500/10 dark:text-amber-400"
                        >
                          Expired
                        </Badge>
                      ) : (
                        <Badge
                          variant={
                            request.status === "approved"
                              ? "default"
                              : request.status === "rejected"
                              ? "destructive"
                              : "secondary"
                          }
                          className="font-bold px-2.5 py-0.5"
                        >
                          {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* View Button */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openViewModal(request)}
                          className="h-8 px-2 text-xs font-bold flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </Button>

                        {/* Pending: Approve / Reject */}
                        {request.status === "pending" && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedRequest(request);
                                setAssignedCohortId("none");
                                setIsApproveOpen(true);
                              }}
                              className="h-8 px-2 text-xs font-bold text-emerald-600 border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/20"
                            >
                              <Check className="w-3.5 h-3.5 mr-0.5" />
                              Approve
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleReject(request.id)}
                              className="h-8 px-2 text-xs text-destructive hover:bg-destructive/10"
                            >
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        )}

                        {/* Approved / Expired: Edit or Renew / Revoke */}
                        {request.status === "approved" && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEditModal(request)}
                              className={`h-8 px-2 text-xs font-bold ${
                                isExpired
                                  ? "text-amber-600 border-amber-300 hover:bg-amber-50 dark:text-amber-400 dark:border-amber-700 dark:hover:bg-amber-950/30"
                                  : "text-primary border-primary/20 hover:bg-primary/10"
                              }`}
                            >
                              <Edit className="w-3.5 h-3.5 mr-1" />
                              {isExpired ? "Renew Access" : "Edit"}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openRevokeModal(request)}
                              className="h-8 px-2 text-xs text-destructive hover:bg-destructive/10"
                              title="Revoke Access"
                            >
                              <UserX className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        )}

                        {/* Rejected: Allow Rollback / Re-Approve */}
                        {request.status === "rejected" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedRequest(request);
                              setIsApproveOpen(true);
                            }}
                            className="h-8 px-2 text-xs font-bold text-emerald-600 border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/20"
                          >
                            <Check className="w-3.5 h-3.5 mr-0.5" />
                            Approve
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <AdminPagination currentPage={currentPage} totalPages={totalPages} />

      {/* ── VIEW MODAL ── */}
      <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Enrollment Details</DialogTitle>
            <DialogDescription>
              Complete dossier for {selectedRequest?.student?.full_name}
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-4 py-2 text-sm">
              <div className="bg-muted/50 p-4 rounded-xl border border-border space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-foreground text-base">
                    {selectedRequest.student?.full_name}
                  </span>
                  <Badge variant={selectedRequest.status === "approved" ? "default" : "secondary"}>
                    {selectedRequest.status.toUpperCase()}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-primary" />
                    <span>{selectedRequest.student?.country || "Not specified"}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-primary" />
                    <span>{selectedRequest.student?.phone || "Not specified"}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between p-3 rounded-lg bg-card border border-border">
                  <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-primary" />
                    Course
                  </span>
                  <span className="font-bold text-foreground">{selectedRequest.course?.title}</span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-card border border-border">
                  <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-primary" />
                    Target Band
                  </span>
                  <span className="font-bold text-foreground">Band {selectedRequest.target_band || "6.5"}</span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-card border border-border">
                  <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Group className="w-4 h-4 text-primary" />
                    Requested Group
                  </span>
                  <span className="font-bold text-foreground">{selectedRequest.requested_cohort?.name || "None"}</span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-card border border-border">
                  <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-primary" />
                    Access Expiry
                  </span>
                  <span className="font-bold text-foreground">
                    {selectedRequest.student?.enrollment_expiry
                      ? format(new Date(selectedRequest.student.enrollment_expiry), "MMM d, yyyy")
                      : "Permanent / No Expiry"}
                  </span>
                </div>
              </div>

              {selectedRequest.reason && (
                <div className="p-3 rounded-lg bg-muted/30 border border-border">
                  <p className="text-xs font-bold text-muted-foreground mb-1 flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5 text-primary" />
                    Reason for joining
                  </p>
                  <p className="text-xs text-foreground leading-relaxed">{selectedRequest.reason}</p>
                </div>
              )}

              {selectedRequest.additional_message && (
                <div className="p-3 rounded-lg bg-muted/30 border border-border">
                  <p className="text-xs font-bold text-muted-foreground mb-1 flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5 text-primary" />
                    Notes / Message
                  </p>
                  <p className="text-xs text-foreground leading-relaxed">{selectedRequest.additional_message}</p>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsViewOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── APPROVE MODAL ── */}
      <Dialog open={isApproveOpen} onOpenChange={setIsApproveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Enrollment</DialogTitle>
            <DialogDescription>
              Grant access to {selectedRequest?.student?.full_name} for{" "}
              <span className="font-bold text-foreground">
                {selectedRequest?.course?.title}
              </span>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase">Assign Group</label>
              <Select
                value={assignedCohortId}
                onValueChange={(val) => setAssignedCohortId(val || "")}
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Select a cohort">
                    {(val: string) => {
                      if (!val || val === "none") return "No Group (Self-paced)";
                      return allCohorts.find((c) => c.id === val)?.name || "Select a cohort";
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No Group (Self-paced)</SelectItem>
                  {allCohorts.filter(c => c.course_id === selectedRequest?.course_id).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase">Access Duration</label>
              <Select
                value={String(duration)}
                onValueChange={(val) =>
                  setDuration(val === "permanent" ? "permanent" : val === "custom" ? "custom" : Number(val) || 1)
                }
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Select access duration">
                    {DURATION_OPTIONS.find((opt) => opt.value === String(duration))?.label}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {DURATION_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {duration === "custom" && (
                <div className="mt-2 space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Select Expiry Date</label>
                  <DatePicker
                    date={customExpiryDate ? parseISO(customExpiryDate) : undefined}
                    setDate={(date) => setCustomExpiryDate(date ? format(date, "yyyy-MM-dd") : "")}
                    placeholder="Select expiry date"
                    className="h-10 rounded-xl bg-background"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase">Payment Notes (Internal)</label>
              <Textarea
                placeholder="E.g., Paid via CCP on Jul 20, receipt #12345"
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsApproveOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleApprove} disabled={isSubmitting} className="font-bold">
              {isSubmitting ? "Approving..." : "Confirm Approval"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── EDIT MODAL ── */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Edit Enrollment</DialogTitle>
            <DialogDescription>
              Update course, group, target band or access duration for {selectedRequest?.student?.full_name}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase">Assigned Course</label>
              <Select
                value={editCourseId}
                onValueChange={(val) => val && setEditCourseId(val)}
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Select course">
                    {(val: string) =>
                      courses.find((c) => c.id === val)?.title || "Select course"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase">Target Band</label>
                <Input
                  value={editTargetBand}
                  onChange={(e) => setEditTargetBand(e.target.value)}
                  placeholder="6.5"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase">Group Batch</label>
                <Input
                  value={editGroupName}
                  onChange={(e) => setEditGroupName(e.target.value)}
                  placeholder="Self-Paced"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase">Extend / Reset Expiry</label>
              <Select
                value={String(duration)}
                onValueChange={(val) =>
                  setDuration(
                    val === "keep"
                      ? "keep"
                      : val === "permanent"
                      ? "permanent"
                      : val === "custom"
                      ? "custom"
                      : Number(val) || "keep"
                  )
                }
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Select duration action">
                    {EDIT_DURATION_OPTIONS.find((opt) => opt.value === String(duration))?.label}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {EDIT_DURATION_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {duration === "custom" && (
                <div className="mt-2 space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Select Expiry Date</label>
                  <DatePicker
                    date={customExpiryDate ? parseISO(customExpiryDate) : undefined}
                    setDate={(date) => setCustomExpiryDate(date ? format(date, "yyyy-MM-dd") : "")}
                    placeholder="Select expiry date"
                    className="h-10 rounded-xl bg-background"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase">Update Payment Notes</label>
              <Textarea
                placeholder="Update receipt or payment details..."
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleEditSubmit} disabled={isSubmitting} className="font-bold">
              {isSubmitting ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── REVOKE MODAL ── */}
      <Dialog open={isRevokeOpen} onOpenChange={setIsRevokeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-destructive flex items-center gap-2">
              <UserX className="w-5 h-5" />
              Revoke Student Access
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to revoke course access for{" "}
              <span className="font-bold text-foreground">
                {selectedRequest?.student?.full_name}
              </span>? They will no longer be able to view course materials or live classes.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setIsRevokeOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleRevokeSubmit} disabled={isSubmitting} className="font-bold">
              {isSubmitting ? "Revoking..." : "Confirm Revoke"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIRECT MANUAL ENROLLMENT MODAL ── */}
      <Dialog open={isDirectEnrollOpen} onOpenChange={setIsDirectEnrollOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-primary" />
              Direct Student Enrollment
            </DialogTitle>
            <DialogDescription>
              Manually enroll any registered student directly without waiting for a request form.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Student Search Async */}
            <div className="space-y-1.5 relative">
              <label className="text-xs font-bold text-muted-foreground uppercase">Search Registered Student</label>
              <Input
                placeholder="Type name or email to search..."
                value={studentSearch}
                onChange={(e) => {
                  setStudentSearch(e.target.value);
                  if (directStudentId) setDirectStudentId(""); // Clear selection if typing
                }}
                className="h-11 rounded-xl"
              />
              
              {studentSearch.length >= 2 && !directStudentId && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-background border border-border rounded-lg shadow-lg z-50 max-h-56 overflow-y-auto">
                  {isSearching ? (
                    <div className="p-3 text-sm text-muted-foreground text-center">Searching...</div>
                  ) : searchResults.length === 0 ? (
                    <div className="p-3 text-sm text-muted-foreground text-center">No students found.</div>
                  ) : (
                    searchResults.map((s) => (
                      <div
                        key={s.id}
                        className="p-3 text-sm cursor-pointer hover:bg-muted transition-colors border-b border-border/50 last:border-0"
                        onClick={() => {
                          setDirectStudentId(s.id);
                          setStudentSearch(`${s.full_name || "Unknown"} (${s.email})`);
                          setSearchResults([]);
                        }}
                      >
                        <div className="font-semibold flex items-center gap-2">
                          {s.full_name || "Unknown Student"}
                          {s.is_enrolled && (
                            <Badge variant="secondary" className="text-[10px]">Active</Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">{s.email}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Select Course */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase">Target Course</label>
              <Select
                value={directCourseId}
                onValueChange={(val) => val && setDirectCourseId(val)}
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Select course">
                    {courses.find((c) => c.id === directCourseId)?.title}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase">Target Band</label>
                <Input
                  value={directTargetBand}
                  onChange={(e) => setDirectTargetBand(e.target.value)}
                  placeholder="6.5"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase">Group Batch</label>
                <Input
                  value={directGroupName}
                  onChange={(e) => setDirectGroupName(e.target.value)}
                  placeholder="Self-Paced"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase">Access Duration</label>
              <Select
                value={String(directDuration)}
                onValueChange={(val) =>
                  setDirectDuration(val === "permanent" ? "permanent" : val === "custom" ? "custom" : Number(val) || 1)
                }
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Select access duration">
                    {DURATION_OPTIONS.find((opt) => opt.value === String(directDuration))?.label}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {DURATION_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {directDuration === "custom" && (
                <div className="mt-2 space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Select Expiry Date</label>
                  <DatePicker
                    date={directCustomExpiryDate ? parseISO(directCustomExpiryDate) : undefined}
                    setDate={(date) => setDirectCustomExpiryDate(date ? format(date, "yyyy-MM-dd") : "")}
                    placeholder="Select expiry date"
                    className="h-10 rounded-xl bg-background"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase">Payment Notes (Internal)</label>
              <Textarea
                placeholder="E.g. Bank transfer receipt #456..."
                value={directNotes}
                onChange={(e) => setDirectNotes(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDirectEnrollOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleDirectEnrollSubmit} disabled={isSubmitting} className="font-bold">
              {isSubmitting ? "Enrolling..." : "Enroll Student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
