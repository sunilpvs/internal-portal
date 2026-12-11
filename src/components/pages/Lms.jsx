import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import Navbar from "../Navbar";
import Footer from "../Footer";
import PageHeader from "../PageHeader";
import {
  approveLeave,
  approveCancellation,
  createLeaveRequest,
  getCancellationRequests,
  getApprovalRequests,
  getErrorMessage,
  getLeaveBalance,
  getLeaveDetails,
  getLeaveTypes,
  getManagerInfo,
  getMyLeaveRequests,
  getSupportingDocument,
  rejectLeave,
  rejectCancellation,
  submitCancellationRequest,
} from "../../services/lms/lmsService";
import {
  buildLeavePayload,
  getLeaveFormError,
  getLeaveStatusLabel,
  getLeaveTypeCode,
  validateSupportingDocument,
} from "../../services/lms/lmsUtils";
import "./Lms.css";
import "./LmsEnhancements.css";

const LIMIT = 10;
const currentYear = new Date().getFullYear();
const emptyForm = {
  leaveTitle: "", startDate: "", endDate: "", leaveType: "", reason: "",
  eventType: "", eventDate: "", expectedDeliveryDate: "", previousChildren: "", relationship: "",
};

const responseData = (response) => response?.data?.data;
const listData = (response) => (Array.isArray(responseData(response)) ? responseData(response) : []);
const display = (value, fallback = "Not provided") => value === null || value === undefined || value === "" ? fallback : value;
const cancellationStatus = { 16: "Pending", 17: "Approved", 18: "Rejected" };
const statusLabel = (request) => request?.status_name || cancellationStatus[request?.status] || getLeaveStatusLabel(request);
const cancellationStatusLabel = (request) => request?.cancellation_status || cancellationStatus[request?.cancellation_status_code ?? request?.status] || "Status unavailable";
const leaveReference = (request) => request?.leave_reference || request?.leave_request_reference;
const isTrueFlag = (value) => [true, 1, "1", "true"].includes(value);
const balanceExceptionRequired = (request) => isTrueFlag(request?.balance_exception_required);

function StatusBadge({ request, label }) {
  const statusName = label || statusLabel(request);
  const statusClass = String(statusName || "unknown").toLowerCase().replace(/\s+/g, "-");
  return <span className={`lms-status lms-status-${statusClass}`}>{statusName ?? "Status unavailable"}</span>;
}

function ReferenceSearch({ id, label, value, onChange, onSubmit, loading }) {
  return <form className="lms-reference-search" onSubmit={onSubmit}>
    <label className="lms-visually-hidden" htmlFor={id}>{label}</label>
    <input
      id={id}
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="LR-00000123"
      aria-label={label}
      required
    />
    <button type="submit" className="lms-button lms-button-secondary" disabled={loading}>
      {loading ? "Searching..." : "Search"}
    </button>
  </form>;
}

function RequestTable({ requests, approval, onDecision, onCancellation, onDownload, downloading }) {
  if (!requests.length) return <div className="lms-empty">No requests found.</div>;

  return (
    <div className="lms-table-wrap">
      <table className="lms-table">
        <thead><tr>
          <th>{approval ? "Employee" : "Leave"}</th>
          <th>Dates</th><th>Days</th><th>Status</th><th>{approval ? "Action" : "Approver"}</th>
        </tr></thead>
        <tbody>{requests.map((request) => (
          <tr key={request.id}>
            {(() => {
              const cancellationLabel = request.cancellation_status || cancellationStatus[String(request.cancellation_status_code)] || "Cancellation request";
              const cancellationPending = request.cancellation_status === "Pending" || String(request.cancellation_status_code) === "16";
              const cancellationApproved = request.cancellation_status === "Approved" || String(request.cancellation_status_code) === "17";
              const parentStatus = request.status ?? request.status_id;
              return <>
            <td>
              <strong>{display(approval ? (request.employee_name || request.user_name || request.employee_email) : request.leave_title, "Leave request")}</strong>
              {!approval && leaveReference(request) && <small>{leaveReference(request)}</small>}
              <small>{display(approval ? request.leave_title : request.leave_type_name, "Leave type unavailable")}</small>
              {!approval && (request.approver_name || request.approver_email) && <small>Approver: {request.approver_name || request.approver_email}</small>}
              {!approval && request.admin_comments && <small>Manager comments: {request.admin_comments}</small>}
              {approval && request.employee_email && <small>{request.employee_email}</small>}
            </td>
            <td>{display(request.start_date)}<br />to {display(request.end_date)}</td>
            <td>{display(request.planned_leave_days, "-")}{request.actual_leave_days !== null && request.actual_leave_days !== undefined ? <small>Actual: {request.actual_leave_days}</small> : null}</td>
            <td><StatusBadge request={request} />{!approval && (request.cancellation_status || (request.cancellation_status_code !== null && request.cancellation_status_code !== undefined)) && <small>Cancellation: <StatusBadge label={cancellationLabel} />{request.cancellation_reference && ` ${request.cancellation_reference}`}</small>}</td>
            <td>
              {!approval && cancellationPending ? (
                <span className="lms-muted">Cancellation {cancellationLabel.toLowerCase()}</span>
              ) : !approval && !cancellationApproved && String(parentStatus) === "17" && isTrueFlag(request.is_active) && onCancellation ? (
                <button type="button" className="lms-button lms-button-secondary" onClick={() => onCancellation(request)}>Request cancellation</button>
              ) : approval && String(request.status) === "16" ? (
                <div className="lms-actions">
                  <button type="button" className="lms-button lms-button-primary" onClick={() => onDecision(request, "approve")}>Approve</button>
                  <button type="button" className="lms-button lms-button-danger" onClick={() => onDecision(request, "reject")}>Reject</button>
                </div>
              ) : <span className="lms-muted">{display(request.approver_name || request.approver_email)}</span>}
              {!approval && request.supporting_document_url && <button type="button" className="lms-button lms-button-secondary lms-document-button" onClick={() => onDownload(request)} disabled={downloading} aria-label={`Download supporting document for ${display(request.leave_title, "leave request")}`}>{downloading ? "Preparing download..." : "Download document"}</button>}
            </td></>;
            })()}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function CancellationCards({ requests, manager, onDecision }) {
  if (!requests.length) return <div className="lms-empty">No cancellation requests found.</div>;

  return <div className="lms-approval-grid">{requests.map((request) => (
    <article className="lms-approval-card" key={request.cancellation_request_id}>
      <div className="lms-approval-card-top">
        <div>
          <span className="lms-kicker">{manager ? "Cancellation request" : "Your request"}</span>
          <h3>{display(manager ? (request.employee_name || request.employee || request.employee_email) : request.leave_title, "Leave request")}</h3>
          {manager && request.employee_email && <p className="lms-muted">{request.employee_email}</p>}
          {manager && <p className="lms-muted">{display(request.leave_title, "Leave title unavailable")}</p>}
          {request.cancellation_reference && <p className="lms-muted">{request.cancellation_reference}</p>}
          {leaveReference(request) && <p className="lms-muted">Leave reference: {leaveReference(request)}</p>}
        </div>
        <StatusBadge label={cancellationStatusLabel(request)} />
      </div>
      <div className="lms-approval-summary">
        <span>{display(request.leave_type_name, "Leave type unavailable")}</span>
        <span>{display(request.start_date)} to {display(request.end_date)}</span>
        <span>{display(request.planned_leave_days, "-")} planned day(s)</span>
        <span>Requested {display(request.created_at)}</span>
      </div>
      <p className="lms-approval-reason"><strong>Cancellation reason:</strong> {display(request.reason)}</p>
      {(manager || request.manager_comments || request.cancellation_manager_comments) && <p className="lms-approval-reason"><strong>Manager comments:</strong> {display(request.cancellation_manager_comments || request.manager_comments)}</p>}
      {(request.leave_status_name || (request.leave_status_code !== null && request.leave_status_code !== undefined)) && <p className="lms-muted"><strong>Leave status:</strong> {getLeaveStatusLabel({ status: request.leave_status_code, status_name: request.leave_status_name })}</p>}
      {manager && request.cancellation_status_code === 16 && <div className="lms-card-actions">
        <button type="button" className="lms-button lms-button-primary" onClick={() => onDecision(request, "approve", "cancellation")}>Approve</button>
        <button type="button" className="lms-button lms-button-danger" onClick={() => onDecision(request, "reject", "cancellation")}>Reject</button>
      </div>}
    </article>
  ))}</div>;
}

function CancellationDialog({ request, reason, onReasonChange, onCancel, onConfirm, submitting }) {
  if (!request) return null;
  return <div className="lms-modal-backdrop" role="presentation">
    <div className="lms-modal" role="dialog" aria-modal="true" aria-labelledby="lms-cancellation-title">
      <span className="lms-kicker">Confirm action</span>
      <h2 id="lms-cancellation-title">Request leave cancellation</h2>
      <p>Submit a cancellation request for <strong>{display(request.leave_title, "this leave")}</strong>{leaveReference(request) ? ` (${leaveReference(request)})` : ""}?</p>
      <label>Cancellation reason *<textarea value={reason} onChange={(event) => onReasonChange(event.target.value)} rows="4" placeholder="Explain why this leave should be cancelled." required /></label>
      <div className="lms-modal-actions"><button type="button" className="lms-button lms-button-secondary" onClick={onCancel} disabled={submitting}>Cancel</button><button type="button" className="lms-button lms-button-primary" onClick={onConfirm} disabled={submitting || !reason.trim()}>{submitting ? "Submitting..." : "Confirm request"}</button></div>
    </div>
  </div>;
}

function ApprovalCards({ requests, onDecision, onDetails, onDownload, downloading }) {
  if (!requests.length) return <div className="lms-empty">No approval requests found.</div>;

  return <div className="lms-approval-grid">{requests.map((request) => (
    <article className="lms-approval-card" key={request.id}>
      <div className="lms-approval-card-top">
        <div>
          <span className="lms-kicker">Assigned request</span>
          <h3>{display(request.employee_name || request.employee || request.user_name || request.employee_email, "Employee unavailable")}</h3>
          {request.employee_email && <p className="lms-muted">{request.employee_email}</p>}
        </div>
        <StatusBadge label={cancellationStatusLabel(request)} />
      </div>
      <div className="lms-approval-summary">
        <strong>{display(request.leave_title, "Leave request")}</strong>
        {leaveReference(request) && <span>{leaveReference(request)}</span>}
        <span>{display(request.leave_type_name, "Leave type unavailable")}</span>
        <span>{display(request.start_date)} to {display(request.end_date)}</span>
        <span>{display(request.planned_leave_days, "-")} planned day(s)</span>
        {request.created_at && <span>Requested {request.created_at}</span>}
        {balanceExceptionRequired(request) && <span className="lms-exception-flag">Balance exception requires manager comments</span>}
      </div>
      {request.reason && <p className="lms-approval-reason"><strong>Reason:</strong> {request.reason}</p>}
      {(request.event_type || request.eventType || request.event_date || request.eventDate || request.expected_delivery_date || request.expectedDeliveryDate || request.relationship) && <p className="lms-approval-reason">
        <strong>Policy/event details:</strong>{" "}
        {[request.event_type || request.eventType, request.event_date || request.eventDate, (request.expected_delivery_date || request.expectedDeliveryDate) && `Expected delivery: ${request.expected_delivery_date || request.expectedDeliveryDate}`, request.relationship && `Relationship: ${request.relationship}`].filter(Boolean).join(" · ")}
      </p>}
      {request.admin_comments && <p className="lms-approval-reason"><strong>Existing comments:</strong> {request.admin_comments}</p>}
      {request.supporting_document_url && <button type="button" className="lms-button lms-button-secondary" onClick={() => onDownload(request)} disabled={downloading}>{downloading ? "Preparing download..." : "Download supporting document"}</button>}
      <div className="lms-card-actions">
        <button type="button" className="lms-button lms-button-secondary" onClick={() => onDetails(request)}>View Details</button>
        {String(request.status) === "16" && <>
          <button type="button" className="lms-button lms-button-primary" onClick={() => onDecision(request, "approve")}>Approve</button>
          <button type="button" className="lms-button lms-button-danger" onClick={() => onDecision(request, "reject")}>Reject</button>
        </>}
      </div>
    </article>
  ))}</div>;
}

export function DecisionDialog({ decision, kind, request, comments, onCommentsChange, onCancel, onConfirm, submitting }) {
  if (!decision || !request) return null;
  const actionLabel = decision === "approve" ? "Approve" : "Reject";
  const requestLabel = kind === "cancellation" ? "cancellation request" : "leave request";
  const commentsRequired = kind === "leave" && decision === "approve" && balanceExceptionRequired(request);
  return <div className="lms-modal-backdrop" role="presentation">
    <div className="lms-modal" role="dialog" aria-modal="true" aria-labelledby="lms-decision-title">
      <span className="lms-kicker">Confirm action</span>
      <h2 id="lms-decision-title">{actionLabel} {requestLabel}</h2>
      <p>Reviewing <strong>{display(request.leave_title, "this leave request")}</strong> for {display(request.employee_name || request.employee_email, "the employee")}.</p>
      <label>Additional notes {commentsRequired ? "*" : <span className="lms-muted">(optional)</span>}<textarea value={comments} onChange={(event) => onCommentsChange(event.target.value)} rows="4" placeholder={commentsRequired ? "Comments are required to authorize this balance exception." : "Add a note for the employee."} required={commentsRequired} /></label>
      {balanceExceptionRequired(request) && decision === "approve" && <p className="lms-policy-note">This request exceeds the available balance. Manager comments are required to authorize the exception.</p>}
      <div className="lms-modal-actions"><button type="button" className="lms-button lms-button-secondary" onClick={onCancel} disabled={submitting}>Cancel</button><button type="button" className={`lms-button ${decision === "approve" ? "lms-button-primary" : "lms-button-danger"}`} onClick={onConfirm} disabled={submitting || (commentsRequired && !comments.trim())}>{submitting ? `${actionLabel}ing...` : actionLabel}</button></div>
    </div>
  </div>;
}

function DetailsDialog({ request, details, loading, error, onClose, onDownload, downloading }) {
  if (!request) return null;
  const data = details?.data || details || request;
  return <div className="lms-modal-backdrop" role="presentation">
    <div className="lms-modal lms-details-modal" role="dialog" aria-modal="true" aria-labelledby="lms-details-title">
      <div className="lms-panel-heading"><div><span className="lms-kicker">Leave request</span><h2 id="lms-details-title">Request details</h2></div><button type="button" className="lms-icon-button" onClick={onClose} aria-label="Close details">×</button></div>
      {loading && <div className="lms-loading">Loading request details...</div>}
      {error && <div className="lms-alert" role="alert">{error}</div>}
      {!loading && !error && <>
        <dl className="lms-details-list">
          {(data.leave_reference || leaveReference(request)) && <div><dt>Leave reference</dt><dd>{data.leave_reference || leaveReference(request)}</dd></div>}
          <div><dt>Employee</dt><dd>{display(data.employee || data.employee_name || data.user_name || data.employee_email)}</dd></div>
          <div><dt>Leave</dt><dd>{display(data.leave_title)}</dd></div>
          <div><dt>Leave type</dt><dd>{display(data.leave_type_name)}</dd></div>
          <div><dt>Dates</dt><dd>{display(data.start_date)} to {display(data.end_date)}</dd></div>
          <div><dt>Planned days</dt><dd>{display(data.planned_leave_days, "-")}</dd></div>
          <div><dt>Status</dt><dd><StatusBadge request={data} /></dd></div>
          {(data.cancellation_status || (data.cancellation_status_code !== null && data.cancellation_status_code !== undefined)) && <div><dt>Cancellation status</dt><dd><StatusBadge label={cancellationStatusLabel(data)} /></dd></div>}
          {data.cancellation_reference && <div><dt>Cancellation reference</dt><dd>{data.cancellation_reference}</dd></div>}
          {(data.cancellation_manager_comments || data.cancellation_status === "Approved" || data.cancellation_status === "Rejected") && <div><dt>Cancellation manager comments</dt><dd>{display(data.cancellation_manager_comments)}</dd></div>}
          {(data.event_type || data.eventType) && <div><dt>Event type</dt><dd>{data.event_type || data.eventType}</dd></div>}
          {(data.event_date || data.eventDate) && <div><dt>Event date</dt><dd>{data.event_date || data.eventDate}</dd></div>}
          {(data.expected_delivery_date || data.expectedDeliveryDate) && <div><dt>Expected delivery date</dt><dd>{data.expected_delivery_date || data.expectedDeliveryDate}</dd></div>}
          {(data.previous_children !== null && data.previous_children !== undefined) || data.previousChildren !== undefined ? <div><dt>Previous children</dt><dd>{data.previous_children ?? data.previousChildren}</dd></div> : null}
          {data.relationship && <div><dt>Relationship</dt><dd>{data.relationship}</dd></div>}
          {(data.balance_exception_required !== null && data.balance_exception_required !== undefined) && <div><dt>Balance exception required</dt><dd>{balanceExceptionRequired(data) ? "Yes" : "No"}</dd></div>}
          {data.document_verified !== null && data.document_verified !== undefined && <div><dt>Document verified</dt><dd>{isTrueFlag(data.document_verified) ? "Verified" : "Not verified"}</dd></div>}
          <div className="lms-details-wide"><dt>Reason</dt><dd>{display(data.reason)}</dd></div>
          <div className="lms-details-wide"><dt>Additional notes</dt><dd>{display(data.admin_comments)}</dd></div>
        </dl>
        {(data.supporting_document_url || request.supporting_document_url) && <button type="button" className="lms-button lms-button-secondary" onClick={() => onDownload({ ...request, ...data, supporting_document_url: data.supporting_document_url || request.supporting_document_url })} disabled={downloading}>{downloading ? "Preparing download..." : "Download supporting document"}</button>}
      </>}
      <div className="lms-modal-actions"><button type="button" className="lms-button lms-button-secondary" onClick={onClose}>Close</button></div>
    </div>
  </div>;
}

function Lms() {
  const [activeSection, setActiveSection] = useState("dashboard");
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [manager, setManager] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [supportingFile, setSupportingFile] = useState(null);
  const [requests, setRequests] = useState([]);
  const [myLeaveReference, setMyLeaveReference] = useState("");
  const [requestType, setRequestType] = useState("my-leaves");
  const [requestPage, setRequestPage] = useState(1);
  const [cancellationRequests, setCancellationRequests] = useState([]);
  const [managerCancellationRequests, setManagerCancellationRequests] = useState([]);
  const [cancellationInboxPage, setCancellationInboxPage] = useState(1);
  const [cancellationPage, setCancellationPage] = useState(1);
  const [approvalRequests, setApprovalRequests] = useState([]);
  const [approvalType, setApprovalType] = useState("pending-approvals");
  const [approvalPage, setApprovalPage] = useState(1);
  const [approvalLeaveReference, setApprovalLeaveReference] = useState("");
  const [approvalVisible, setApprovalVisible] = useState(false);
  const [activeLeaves, setActiveLeaves] = useState([]);
  const [balance, setBalance] = useState([]);
  const [currentYearBalance, setCurrentYearBalance] = useState([]);
  const [balanceYear, setBalanceYear] = useState(currentYear);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [cancellationQueueLoading, setCancellationQueueLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellationRequest, setCancellationRequest] = useState(null);
  const [cancellationReason, setCancellationReason] = useState("");
  const [error, setError] = useState("");
  const [decisionDialog, setDecisionDialog] = useState(null);
  const [decisionComments, setDecisionComments] = useState("");
  const [detailsRequest, setDetailsRequest] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [downloadingDocument, setDownloadingDocument] = useState(false);
  const selectedLeaveType = leaveTypes.find((type) => String(type.id) === String(form.leaveType));
  const selectedLeaveTypeCode = getLeaveTypeCode(selectedLeaveType);

  const loadBalance = useCallback(async (year = balanceYear) => {
    try {
      const response = await getLeaveBalance(year);
      const data = listData(response);
      setBalance(data);
      if (year === currentYear) setCurrentYearBalance(data);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Unable to load leave balance."));
    }
  }, [balanceYear]);

  const loadRequests = useCallback(async (type = requestType, page = requestPage) => {
    setListLoading(true);
    try {
      const response = await getMyLeaveRequests(type, page, LIMIT);
      setRequests(listData(response));
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Unable to load your leave requests."));
      setRequests([]);
    } finally { setListLoading(false); }
  }, [requestPage, requestType]);

  const loadApprovals = useCallback(async (type = approvalType, page = approvalPage) => {
    setApprovalLoading(true);
    try {
      const response = await getApprovalRequests(type, page, LIMIT);
      const data = listData(response);
      setApprovalRequests(data);
      if (data.length || type === "pending-approvals") setApprovalVisible(true);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Unable to load approval work."));
    } finally {
      setApprovalLoading(false);
    }
  }, [approvalPage, approvalType]);

  const loadCancellationRequests = useCallback(async (page = cancellationPage) => {
    setListLoading(true);
    try {
      const response = await getCancellationRequests("my-cancellation-requests", page, LIMIT);
      const data = listData(response);
      setCancellationRequests(data);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Unable to load cancellation requests."));
      setCancellationRequests([]);
    } finally { setListLoading(false); }
  }, [cancellationPage]);

  const loadManagerCancellationRequests = useCallback(async (page = cancellationInboxPage) => {
    setCancellationQueueLoading(true);
    try {
      const response = await getCancellationRequests("cancellation-requests", page, LIMIT);
      const data = listData(response);
      setManagerCancellationRequests(data);
      if (data.length) setApprovalVisible(true);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Unable to load cancellation requests."));
    } finally {
      setCancellationQueueLoading(false);
    }
  }, [cancellationInboxPage]);

  useEffect(() => {
    let mounted = true;
    Promise.all([getLeaveTypes(), getManagerInfo(), getLeaveBalance(currentYear), getMyLeaveRequests("my-active-leaves", 1, LIMIT)])
      .then(([typesResponse, managerResponse, balanceResponse, activeResponse]) => {
        if (!mounted) return;
        setLeaveTypes(listData(typesResponse));
        setManager(responseData(managerResponse));
        setBalance(listData(balanceResponse));
        setCurrentYearBalance(listData(balanceResponse));
        setActiveLeaves(listData(activeResponse));
      })
      .catch((loadError) => mounted && setError(getErrorMessage(loadError, "Unable to load LMS information.")))
      .finally(() => mounted && setLoading(false));
    return () => { mounted = false; };
  }, []);

  useEffect(() => { if (!loading) loadRequests(); }, [loadRequests, loading]);
  useEffect(() => { if (!loading) loadCancellationRequests(); }, [loadCancellationRequests, loading]);
  useEffect(() => { if (!loading) loadApprovals(); }, [loadApprovals, loading]);
  useEffect(() => { if (!loading) loadManagerCancellationRequests(); }, [loadManagerCancellationRequests, loading]);

  const refreshBalances = async () => {
    if (balanceYear === currentYear) {
      await loadBalance(currentYear);
      return;
    }
    await Promise.all([
      loadBalance(balanceYear),
      getLeaveBalance(currentYear).then((response) => setCurrentYearBalance(listData(response)))
        .catch((loadError) => setError(getErrorMessage(loadError, "Unable to refresh current-year leave balance."))),
    ]);
  };

  const refreshActiveLeaves = async () => {
    try {
      const response = await getMyLeaveRequests("my-active-leaves", 1, LIMIT);
      setActiveLeaves(listData(response));
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Unable to refresh active leave requests."));
    }
  };

  const refreshAll = async () => {
    await Promise.all([loadRequests(), loadApprovals(), loadCancellationRequests(), loadManagerCancellationRequests(), refreshBalances(), refreshActiveLeaves()]);
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    if (name === "leaveType") {
      setForm({ ...emptyForm, leaveType: value });
      setSupportingFile(null);
      return;
    }
    if (name === "eventType") {
      setForm((currentForm) => ({ ...currentForm, eventType: value, eventDate: "", expectedDeliveryDate: "", previousChildren: "" }));
      return;
    }
    setForm((currentForm) => ({ ...currentForm, [name]: value }));
  };

  const handleDocumentDownload = async (request) => {
    if (!request?.supporting_document_url || !request.id) return;
    setDownloadingDocument(true);
    try {
      const response = await getSupportingDocument(request.id);
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      const contentType = response.headers?.["content-type"]?.split(";")[0];
      const extension = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" }[contentType];
      link.download = `leave-supporting-document${extension ? `.${extension}` : ""}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      toast.error(getErrorMessage(downloadError, "Unable to download the supporting document."));
    } finally { setDownloadingDocument(false); }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    const validationError = getLeaveFormError(form, selectedLeaveTypeCode, supportingFile);
    if (validationError) { toast.error(validationError); return; }
    setSubmitting(true); setError("");
    try {
      const response = await createLeaveRequest(buildLeavePayload(form, supportingFile));
      const created = response?.data?.data || {};
      const leaveRef = created.leave_reference;
      toast.success(`${response?.data?.message || "Leave request created successfully."}${leaveRef ? ` (${leaveRef})` : ""}`);
      setForm(emptyForm); setSupportingFile(null); setRequestType("my-pending-leaves"); setRequestPage(1); setActiveSection("requests");
      await Promise.all([loadRequests("my-pending-leaves", 1), refreshBalances()]);
    } catch (submitError) { toast.error(getErrorMessage(submitError, "Unable to submit leave request.")); }
    finally { setSubmitting(false); }
  };

  const openCancellationRequest = (request) => {
    setCancellationReason("");
    setCancellationRequest(request);
  };

  const refreshAffectedLeaveDetails = async (leave) => {
    const reference = leaveReference(leave) || leave?.leave_request_id || leave?.id;
    if (!reference) return;
    try {
      const response = await getLeaveDetails(reference);
      const updatedDetails = response?.data;
      const updatedLeave = updatedDetails?.data || updatedDetails;
      const currentLeaveId = detailsRequest?.id || detailsRequest?.leave_request_id;
      if (detailsRequest && currentLeaveId && String(currentLeaveId) === String(updatedLeave?.id || leave?.leave_request_id || leave?.id)) {
        setDetails(updatedDetails);
      }
    } catch (detailsLoadError) {
      setError(getErrorMessage(detailsLoadError, "Unable to refresh the affected leave details."));
    }
  };

  const submitCancellation = async () => {
    if (!cancellationRequest || !cancellationReason.trim()) {
      toast.error("Cancellation reason is required.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await submitCancellationRequest(leaveReference(cancellationRequest) || cancellationRequest.id, cancellationReason.trim());
      const created = response?.data?.data || {};
      const requestReferences = [created.cancellation_reference, created.leave_reference].filter(Boolean).join(" for ");
      toast.success(`${response?.data?.message || "Leave cancellation request submitted successfully."}${requestReferences ? ` (${requestReferences})` : ""}`);
      setCancellationRequest(null);
      setCancellationReason("");
      setCancellationPage(1);
      await Promise.all([refreshAll(), refreshAffectedLeaveDetails({
        ...cancellationRequest,
        leave_reference: created.leave_reference || leaveReference(cancellationRequest),
        leave_request_id: created.leave_request_id || cancellationRequest.id,
      })]);
    } catch (submitError) {
      toast.error(getErrorMessage(submitError, "Unable to submit leave cancellation request."));
    } finally { setSubmitting(false); }
  };

  const handleDecision = async (request, decision, kind = "leave") => {
    setDecisionComments("");
    setDecisionDialog({ request, decision, kind });
  };

  const submitDecision = async () => {
    if (!decisionDialog) return;
    const { request, decision, kind } = decisionDialog;
    if (kind === "leave" && decision === "approve" && balanceExceptionRequired(request) && !decisionComments.trim()) {
      toast.error("Manager comments are required to authorize this balance exception.");
      return;
    }
    setSubmitting(true);
    try {
      const response = kind === "cancellation"
        ? decision === "approve" ? await approveCancellation(request.cancellation_reference || request.cancellation_request_id, decisionComments) : await rejectCancellation(request.cancellation_reference || request.cancellation_request_id, decisionComments)
        : decision === "approve" ? await approveLeave(request.id, decisionComments) : await rejectLeave(request.id, decisionComments);
      toast.success(response?.data?.message || `Leave ${decision}d successfully.`);
      setDecisionDialog(null);
      if (kind === "cancellation") await refreshAffectedLeaveDetails(request);
      await refreshAll();
    } catch (decisionError) { toast.error(getErrorMessage(decisionError, `Unable to ${decision} this request.`)); }
    finally { setSubmitting(false); }
  };

  const showDetails = async (request) => {
    setDetailsRequest(request); setDetails(null); setDetailsError(""); setDetailsLoading(true);
    try { const response = await getLeaveDetails(leaveReference(request) || request.id); setDetails(response?.data); }
    catch (detailsLoadError) { setDetailsError(getErrorMessage(detailsLoadError, "Unable to load leave details.")); }
    finally { setDetailsLoading(false); }
  };

  const searchLeaveReference = (event, reference) => {
    event.preventDefault();
    const normalizedReference = reference.trim().toUpperCase();
    if (!normalizedReference) {
      toast.error("Enter a leave reference to search.");
      return;
    }
    showDetails({ id: normalizedReference, leave_reference: normalizedReference });
  };

  const navigate = (section) => { setError(""); setActiveSection(section); };
  const sectionTitle = { dashboard: "LMS Dashboard", apply: "Apply for Leave", requests: "My Leave Requests", cancellations: "Leave Cancellations", balance: "My Leave Balance", manager: "Manager Information", approvals: "Approval Inbox" }[activeSection];

  return <>
    <Navbar />
    <main className="lms-page"><PageHeader title={sectionTitle} />
      <div className="lms-layout">
        <aside className="lms-sidebar">
          <p className="lms-sidebar-label">Leave Management</p>
          {[['dashboard', 'Dashboard'], ['apply', 'Apply for Leave'], ['requests', 'My Leave Requests'], ['cancellations', 'Leave Cancellations'], ['balance', 'My Leave Balance'], ['manager', 'Manager Information']].map(([key, label]) => <button key={key} className={activeSection === key ? "active" : ""} onClick={() => navigate(key)}>{label}</button>)}
          {approvalVisible && <><p className="lms-sidebar-label lms-sidebar-spaced">Approvals</p><button className={activeSection === "approvals" ? "active" : ""} onClick={() => navigate("approvals")}>Approval Inbox <span className="lms-count">{approvalRequests.length}</span></button></>}
        </aside>
        <section className="lms-content">
          {error && <div className="lms-alert" role="alert">{error}<button type="button" onClick={() => setError("")}>Dismiss</button></div>}
          {loading ? <div className="lms-panel lms-loading">Loading your LMS workspace...</div> : <>
            {activeSection === "dashboard" && <div className="lms-dashboard"><div className="lms-dashboard-heading"><div><span className="lms-kicker">Leave management system</span><h2>Employee dashboard</h2></div><button className="lms-button lms-button-primary" onClick={() => navigate("apply")}>Apply for leave</button></div><div className="lms-stat-grid lms-stat-grid-four"><div><span>Current year balance</span><strong>{balance.reduce((total, item) => total + (Number(item.remaining_leaves) || 0), 0)}</strong></div><div><span>Pending</span><strong>{requests.filter((item) => String(item.status) === "16").length}</strong></div><div><span>Approved</span><strong>{requests.filter((item) => String(item.status) === "17").length}</strong></div><div><span>Rejected</span><strong>{requests.filter((item) => String(item.status) === "18").length}</strong></div></div><div className="lms-dashboard-panels"><div className="lms-dashboard-panel"><h3>Leave balance by type</h3>{balance.length ? <div className="lms-mini-table"><div className="lms-mini-row lms-mini-header"><span>Leave type</span><span>Annual quota</span><span>Taken</span><span>Remaining</span></div>{balance.map((item) => <div className="lms-mini-row" key={`${item.leave_type_id}-${item.year}`}><span>{display(item.leave_type_name, "Leave type")}</span><span>{display(item.annual_quota, "-")}</span><span>{display(item.leaves_taken, "0")}</span><span>{display(item.remaining_leaves, "-")}</span></div>)}</div> : <div className="lms-empty">No balance data returned.</div>}</div><div className="lms-dashboard-panel"><h3>Upcoming active leaves</h3>{activeLeaves.length ? activeLeaves.slice(0, 3).map((item) => <div className="lms-upcoming-leave" key={item.id}><strong>{display(item.leave_title, "Leave request")}</strong><span>{display(item.start_date)} - {display(item.end_date)}</span><span><StatusBadge request={item} /></span></div>) : <div className="lms-empty">No upcoming active leaves.</div>}</div></div></div>}
            {activeSection === "apply" && <div className="lms-panel">
              <div className="lms-panel-heading"><div><span className="lms-kicker">New request</span><h2>Apply for leave</h2></div><span className="lms-required">* Required</span></div>
              <form className="lms-form" onSubmit={handleCreate}>
                <label>Leave title *<input name="leaveTitle" value={form.leaveTitle} onChange={handleFormChange} placeholder="Annual Leave" required /></label>
                <label>Leave type *<select name="leaveType" value={form.leaveType} onChange={handleFormChange} required><option value="">Select leave type</option>{leaveTypes.map((type) => <option key={type.id} value={type.id}>{type.leave_type_name || type.name || type.label || type.code}</option>)}</select></label>
                <label>Start date *<input type="date" name="startDate" value={form.startDate} onChange={handleFormChange} required /></label>
                <label>End date *<input type="date" name="endDate" value={form.endDate} onChange={handleFormChange} min={form.startDate || undefined} required /></label>
                {["CL", "SL"].includes(selectedLeaveTypeCode) && (() => {
                  const balanceItem = currentYearBalance.find((item) => getLeaveTypeCode({ leave_type_name: item.leave_type_name }) === selectedLeaveTypeCode);
                  return <p className="lms-policy-note lms-full">{selectedLeaveTypeCode === "CL" ? "Casual Leave has a 12-day calendar-year entitlement; unused days do not carry forward." : "Sick Leave has a 12-day calendar-year entitlement; unused days do not carry forward. A medical certificate is required for more than 3 working days. The API calculates working days and validates this requirement."} {balanceItem ? `Current-year balance: ${display(balanceItem.remaining_leaves, "-")} remaining.` : `No current-year balance is available for this leave type.`}</p>;
                })()}
                {selectedLeaveTypeCode === "AL" && <p className="lms-policy-note lms-full">Annual Leave uses the existing policy and balance calculation. Final eligibility is validated by the server.</p>}
                {selectedLeaveTypeCode === "ML" && <>
                  <label>Maternity event type *<select name="eventType" value={form.eventType} onChange={handleFormChange} required><option value="">Select event type</option><option value="MATERNITY_BIRTH">Birth</option><option value="MATERNITY_MISCARRIAGE">Miscarriage</option><option value="MATERNITY_TERMINATION">Medical termination</option></select></label>
                  {form.eventType === "MATERNITY_BIRTH" ? <>
                    <label>Expected delivery date *<input type="date" name="expectedDeliveryDate" value={form.expectedDeliveryDate} onChange={handleFormChange} required /></label>
                    <label>Previous children *<input type="number" name="previousChildren" value={form.previousChildren} onChange={handleFormChange} min="0" step="1" required /></label>
                    <p className="lms-policy-note lms-full">Birth-related entitlement is 26 weeks for the first or second child and 12 weeks for the third or subsequent child. Leave cannot start more than 8 weeks before the expected delivery date. The server validates 80-day service eligibility and entitlement.</p>
                  </> : form.eventType && <>
                    <label>Event date *<input type="date" name="eventDate" value={form.eventDate} onChange={handleFormChange} required /></label>
                    <p className="lms-policy-note lms-full">Miscarriage and medical termination leave entitlement is 6 weeks. The server validates the request.</p>
                  </>}
                </>}
                {selectedLeaveTypeCode === "PL" && <>
                  <label>Paternity event type *<select name="eventType" value={form.eventType} onChange={handleFormChange} required><option value="">Select event type</option><option value="PATERNITY_BIRTH">Birth</option><option value="PATERNITY_ADOPTION">Adoption</option></select></label>
                  <label>Event date *<input type="date" name="eventDate" value={form.eventDate} onChange={handleFormChange} required /></label>
                  <p className="lms-policy-note lms-full">Up to 3 working days per event. Eligibility requires more than one year of continuous service; leave must start within 30 days of the event. The server enforces eligibility and the two-event tenure limit.</p>
                </>}
                {selectedLeaveTypeCode === "BL" && <>
                  <label>Relationship *<select name="relationship" value={form.relationship} onChange={handleFormChange} required><option value="">Select relationship</option><option value="Parent">Parent</option><option value="Sibling">Sibling</option><option value="Spouse">Spouse</option><option value="Child">Child</option></select></label>
                  <p className="lms-policy-note lms-full">Bereavement Leave is up to 11 continuous calendar days; weekends and public holidays are included.</p>
                </>}
                {["SL", "ML", "PL"].includes(selectedLeaveTypeCode) && <label className="lms-full">Supporting document {["ML", "PL"].includes(selectedLeaveTypeCode) ? "*" : "(required when Sick Leave exceeds 3 working days)"}<input key={selectedLeaveTypeCode} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required={["ML", "PL"].includes(selectedLeaveTypeCode)} onChange={(event) => {
                  const file = event.target.files?.[0] || null;
                  const fileError = validateSupportingDocument(file, false);
                  if (fileError) { toast.error(fileError); event.target.value = ""; setSupportingFile(null); return; }
                  setSupportingFile(file);
                }} /><small>PDF, JPG, or PNG up to 10 MB. Sick Leave working days are calculated by the server; provide a certificate if the period exceeds 3 working days.</small></label>}
                <label className="lms-full">Reason *<textarea name="reason" value={form.reason} onChange={handleFormChange} rows="4" placeholder="Tell your manager why you need leave." required /></label>
                <div className="lms-manager-note lms-full"><strong>Approver</strong><span>{manager?.name || "Manager information unavailable"}{manager?.email ? ` · ${manager.email}` : ""}</span></div>
                <div className="lms-form-actions lms-full"><button className="lms-button lms-button-primary" disabled={submitting}>{submitting ? "Submitting..." : "Submit request"}</button></div>
              </form>
            </div>}
            {activeSection === "requests" && <div className="lms-panel">
              <div className="lms-panel-heading">
                <div><span className="lms-kicker">Employee view</span><h2>Leave requests</h2></div>
                <div className="lms-request-controls">
                  <select aria-label="Filter leave requests" value={requestType} onChange={(event) => { setRequestType(event.target.value); setRequestPage(1); }}><option value="my-leaves">All returned requests</option><option value="my-pending-leaves">Pending</option><option value="my-approved-leaves">Approved</option><option value="my-rejected-leaves">Rejected</option><option value="my-cancelled-leaves">Cancelled</option></select>
                  <ReferenceSearch id="lms-my-leave-reference" label="Search my leave requests by reference" value={myLeaveReference} onChange={setMyLeaveReference} onSubmit={(event) => searchLeaveReference(event, myLeaveReference)} loading={detailsLoading} />
                </div>
              </div>
              {listLoading ? <div className="lms-loading">Loading requests...</div> : <RequestTable requests={requests} onCancellation={openCancellationRequest} onDownload={handleDocumentDownload} downloading={downloadingDocument} />}
              <div className="lms-pagination"><button disabled={requestPage === 1 || listLoading} onClick={() => setRequestPage(requestPage - 1)}>Previous</button><span>Page {requestPage}</span><button disabled={requests.length < LIMIT || listLoading} onClick={() => setRequestPage(requestPage + 1)}>Next</button></div>
            </div>}
            {activeSection === "cancellations" && <div className="lms-panel"><div className="lms-panel-heading"><div><span className="lms-kicker">Employee view</span><h2>Cancellation requests</h2></div></div>{listLoading ? <div className="lms-loading">Loading cancellation requests...</div> : <CancellationCards requests={cancellationRequests} />}{<div className="lms-pagination"><button disabled={cancellationPage === 1 || listLoading} onClick={() => setCancellationPage(cancellationPage - 1)}>Previous</button><span>Page {cancellationPage}</span><button disabled={cancellationRequests.length < LIMIT || listLoading} onClick={() => setCancellationPage(cancellationPage + 1)}>Next</button></div>}</div>}
            {activeSection === "balance" && <div className="lms-panel"><div className="lms-panel-heading"><div><span className="lms-kicker">Current year view</span><h2>Leave balance</h2></div><select value={balanceYear} onChange={async (event) => { const year = Number(event.target.value); setBalanceYear(year); await loadBalance(year); }}><option value={currentYear}>{currentYear}</option><option value={currentYear - 1}>{currentYear - 1}</option><option value={currentYear + 1}>{currentYear + 1}</option></select></div>{balance.length ? <div className="lms-balance-grid">{balance.map((item) => <div className="lms-balance-card" key={`${item.leave_type_id}-${item.year}`}><span>{display(item.leave_type_name, "Leave type")}</span><strong>{display(item.remaining_leaves, "-")}</strong><small>remaining of {display(item.annual_quota, "-")}</small><p>{display(item.leaves_taken, "0")} days taken</p></div>)}</div> : <div className="lms-empty">No balance data returned for {balanceYear}.</div>}</div>}
            {activeSection === "manager" && <div className="lms-panel lms-manager-panel"><span className="lms-kicker">Read-only information</span><h2>Your manager</h2>{manager ? <><strong>{display(manager.name)}</strong><span>{display(manager.email)}</span><p>Your manager is resolved by the LMS from your authenticated account. It cannot be changed from this form.</p></> : <div className="lms-empty">Manager information is unavailable.</div>}</div>}
            {activeSection === "approvals" && <div className="lms-panel">
              <div className="lms-panel-heading">
                <div><span className="lms-kicker">Assigned to you</span><h2>Approval inbox</h2></div>
                <div className="lms-manager-controls">
                  <label className="lms-visually-hidden" htmlFor="lms-approval-filter">Approval status</label>
                  <select id="lms-approval-filter" value={approvalType} onChange={(event) => { setApprovalType(event.target.value); setApprovalPage(1); }}>
                    <option value="pending-approvals">Pending</option><option value="approved-leaves">Approved</option><option value="rejected-leaves">Rejected</option>
                  </select>
                  <button className="lms-button lms-button-secondary" onClick={refreshAll} disabled={submitting || approvalLoading || cancellationQueueLoading}>Refresh</button>
                </div>
              </div>
              <p className="lms-muted lms-panel-copy">These requests are restricted by the server to work assigned to your authenticated email.</p>
              <ReferenceSearch id="lms-approval-reference" label="Search approval inbox by leave reference" value={approvalLeaveReference} onChange={setApprovalLeaveReference} onSubmit={(event) => searchLeaveReference(event, approvalLeaveReference)} loading={detailsLoading} />
              <p className="lms-muted lms-panel-copy">Reference search opens read-only details. Approval actions remain available only for requests in your assigned inbox.</p>
              {approvalLoading ? <div className="lms-loading">Loading approval requests...</div> : <ApprovalCards requests={approvalRequests} onDecision={handleDecision} onDetails={showDetails} onDownload={handleDocumentDownload} downloading={downloadingDocument} />}
              <div className="lms-pagination"><button disabled={approvalPage === 1 || approvalLoading} onClick={() => setApprovalPage(approvalPage - 1)}>Previous</button><span>Page {approvalPage}</span><button disabled={approvalRequests.length < LIMIT || approvalLoading} onClick={() => setApprovalPage(approvalPage + 1)}>Next</button></div>
              <div className="lms-subsection">
                <div className="lms-panel-heading"><div><span className="lms-kicker">Leave cancellation</span><h3>Cancellation inbox</h3></div></div>
                {cancellationQueueLoading ? <div className="lms-loading">Loading cancellation requests...</div> : <CancellationCards requests={managerCancellationRequests} manager onDecision={handleDecision} />}
                <div className="lms-pagination"><button disabled={cancellationInboxPage === 1 || cancellationQueueLoading} onClick={() => setCancellationInboxPage(cancellationInboxPage - 1)}>Previous</button><span>Page {cancellationInboxPage}</span><button disabled={managerCancellationRequests.length < LIMIT || cancellationQueueLoading} onClick={() => setCancellationInboxPage(cancellationInboxPage + 1)}>Next</button></div>
              </div>
            </div>}
          </>}
        </section>
      </div>
      <DecisionDialog decision={decisionDialog?.decision} kind={decisionDialog?.kind} request={decisionDialog?.request} comments={decisionComments} onCommentsChange={setDecisionComments} onCancel={() => setDecisionDialog(null)} onConfirm={submitDecision} submitting={submitting} />
      <CancellationDialog request={cancellationRequest} reason={cancellationReason} onReasonChange={setCancellationReason} onCancel={() => setCancellationRequest(null)} onConfirm={submitCancellation} submitting={submitting} />
      <DetailsDialog request={detailsRequest} details={details} loading={detailsLoading} error={detailsError} onClose={() => setDetailsRequest(null)} onDownload={handleDocumentDownload} downloading={downloadingDocument} />
    </main><Footer />
  </>;
}

export default Lms;
