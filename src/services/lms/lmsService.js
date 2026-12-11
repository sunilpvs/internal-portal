import axiosInstance from "../../utils/axiosInstance";

const leaveRequest = (type, page = 1, limit = 10) =>
  axiosInstance.get("api/lms/leave/get.php", { params: { type, page, limit } });

export const getLeaveTypes = () =>
  axiosInstance.get("api/lms/leave-type/get.php", { params: { type: "combo" } });

export const getManagerInfo = () =>
  axiosInstance.get("api/lms/leave/get.php", { params: { type: "manager-info" } });

export const createLeaveRequest = (payload) =>
  axiosInstance.post("api/lms/leave/create.php", payload);

export const getMyLeaveRequests = (type = "my-leaves", page = 1, limit = 10) =>
  leaveRequest(type, page, limit);

export const getApprovalRequests = (type = "pending-approvals", page = 1, limit = 10) =>
  leaveRequest(type, page, limit);

export const getLeaveDetails = (id) =>
  axiosInstance.get("api/lms/leave/get.php", { params: { type: "leave-details", id } });

export const getSupportingDocument = (id) =>
  axiosInstance.get("api/lms/leave/document.php", { params: { id }, responseType: "blob" });

export const getLeaveBalance = (year) =>
  axiosInstance.get("api/lms/balance/get.php", { params: { year } });

export const approveLeave = (id, adminComments = "") =>
  axiosInstance.post("api/lms/leave/approve.php", { id, adminComments });

export const rejectLeave = (id, adminComments = "") =>
  axiosInstance.post("api/lms/leave/reject.php", { id, adminComments });

export const submitCancellationRequest = (leaveRequestId, reason) =>
  axiosInstance.post("api/lms/leave/cancel-request.php", {
    leave_request_id: leaveRequestId,
    reason,
  });

export const getCancellationRequests = (type, page = 1, limit = 10) =>
  leaveRequest(type, page, limit);

export const approveCancellation = (cancellationRequestId, managerComments = "") =>
  axiosInstance.post("api/lms/leave/cancel-approve.php", {
    cancellation_request_id: cancellationRequestId,
    manager_comments: managerComments,
  });

export const rejectCancellation = (cancellationRequestId, managerComments = "") =>
  axiosInstance.post("api/lms/leave/cancel-reject.php", {
    cancellation_request_id: cancellationRequestId,
    manager_comments: managerComments,
  });

export const getErrorMessage = (error, fallback = "Something went wrong. Please try again.") => {
  const status = error?.response?.status;
  const serverMessage = error?.response?.data?.message || error?.response?.data?.error;

  if (serverMessage) return serverMessage;
  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 403) return "You do not have access to this LMS feature.";
  if (status === 404) return "The requested LMS resource is unavailable.";
  if (status === 405) return "This LMS action is not supported by the server.";
  if (status === 400) return "The LMS rejected the request. Check the details and try again.";
  if (status === 409) return "This LMS request conflicts with the current request state.";
  if (status === 422) return "The LMS could not validate this request.";
  if (status >= 500) return "The LMS server is unavailable. Please retry shortly.";
  return fallback;
};
