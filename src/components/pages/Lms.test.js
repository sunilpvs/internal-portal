import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Lms, { DecisionDialog } from "./Lms";
import {
  approveCancellation,
  getApprovalRequests,
  getCancellationRequests,
  getLeaveBalance,
  getLeaveDetails,
  getLeaveTypes,
  getManagerInfo,
  getMyLeaveRequests,
  submitCancellationRequest,
} from "../../services/lms/lmsService";

jest.mock("../Navbar", () => () => null);
jest.mock("../Footer", () => () => null);
jest.mock("../PageHeader", () => () => null);
jest.mock("../../services/lms/lmsService", () => ({
  approveCancellation: jest.fn(),
  approveLeave: jest.fn(),
  createLeaveRequest: jest.fn(),
  getApprovalRequests: jest.fn(),
  getCancellationRequests: jest.fn(),
  getErrorMessage: jest.fn((error, fallback) => error?.response?.data?.error || fallback),
  getLeaveBalance: jest.fn(),
  getLeaveDetails: jest.fn(),
  getLeaveTypes: jest.fn(),
  getManagerInfo: jest.fn(),
  getMyLeaveRequests: jest.fn(),
  getSupportingDocument: jest.fn(),
  rejectCancellation: jest.fn(),
  rejectLeave: jest.fn(),
  submitCancellationRequest: jest.fn(),
}));

const response = (data) => ({ data: { data } });

beforeEach(() => {
  getLeaveTypes.mockResolvedValue(response([
    { id: 1, leave_type_name: "Sick Leave" },
    { id: 2, leave_type_name: "Maternity Leave" },
  ]));
  getManagerInfo.mockResolvedValue(response({ name: "Manager", email: "manager@example.com" }));
  getLeaveBalance.mockResolvedValue(response([]));
  getMyLeaveRequests.mockResolvedValue(response([]));
  getApprovalRequests.mockResolvedValue(response([]));
  getCancellationRequests.mockResolvedValue(response([]));
  getLeaveDetails.mockResolvedValue(response({}));
  approveCancellation.mockResolvedValue({ data: { message: "Cancellation approved." } });
  submitCancellationRequest.mockResolvedValue({
    data: {
      message: "Leave cancellation request submitted successfully.",
      data: { cancellation_reference: "LC-00000045", leave_reference: "LR-00000123", leave_request_id: 123 },
    },
  });
});

test("shows leave-type-specific fields and requires maternity evidence", async () => {
  render(<Lms />);
  await screen.findByText("Employee dashboard");
  fireEvent.click(screen.getByRole("button", { name: "Apply for Leave" }));

  const leaveType = screen.getByLabelText(/Leave type/);
  await screen.findByRole("option", { name: "Sick Leave" });
  fireEvent.change(leaveType, { target: { value: "1" } });
  expect(screen.getByLabelText(/Supporting document/)).not.toBeRequired();
  expect(screen.getByText(/required when Sick Leave exceeds 3 working days/i)).toBeInTheDocument();

  fireEvent.change(leaveType, { target: { value: "2" } });
  expect(screen.queryByLabelText(/required when Sick Leave/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Maternity event type/), { target: { value: "MATERNITY_BIRTH" } });
  expect(screen.getByLabelText(/Expected delivery date/)).toBeRequired();
  expect(screen.getByLabelText(/Supporting document/)).toBeRequired();
  expect(screen.getByLabelText(/Previous children/)).toBeRequired();
});

test("requires manager comments before approving a balance exception", async () => {
  const onConfirm = jest.fn();
  const onCommentsChange = jest.fn();
  const props = {
    decision: "approve",
    kind: "leave",
    request: { leave_title: "Casual Leave", balance_exception_required: true },
    comments: "",
    onCommentsChange,
    onCancel: jest.fn(),
    onConfirm,
    submitting: false,
  };
  const { rerender } = render(<DecisionDialog {...props} />);
  expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
  expect(screen.getByText(/comments are required to authorize/i)).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText(/Additional notes/), { target: { value: "Approved as an exception." } });
  await waitFor(() => expect(onCommentsChange).toHaveBeenCalledWith("Approved as an exception."));
  rerender(<DecisionDialog {...props} comments="Approved as an exception." />);
  fireEvent.click(screen.getByRole("button", { name: "Approve" }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test("shows cancellation decision separately from the parent leave status", async () => {
  getCancellationRequests.mockImplementation((type) => response(type === "my-cancellation-requests" ? [{
    cancellation_request_id: 45,
    cancellation_reference: "LC-00000045",
    leave_request_id: 123,
    leave_reference: "LR-00000123",
    leave_title: "Annual Leave",
    leave_type_name: "Annual Leave",
    status: 18,
    start_date: "2026-11-11",
    end_date: "2026-11-13",
    cancellation_status_code: 18,
    cancellation_status: "Rejected",
    leave_status_code: 19,
    leave_status_name: "Cancelled",
    reason: "Plans changed",
    manager_comments: "Please contact your manager",
  }] : []));

  render(<Lms />);
  await screen.findByText("Employee dashboard");
  fireEvent.click(screen.getByRole("button", { name: "My Leave Requests" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancellation requests" }));

  expect(await screen.findByText("LC-00000045")).toBeInTheDocument();
  expect(screen.getByText(/LR-00000123/)).toBeInTheDocument();
  expect(screen.getAllByText("Rejected").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Cancelled").length).toBeGreaterThan(0);
  expect(screen.getByText("Please contact your manager")).toBeInTheDocument();
  expect(screen.getByText("11-11-2026")).toBeInTheDocument();
  expect(screen.getByText("to 13-11-2026")).toBeInTheDocument();
});

test("loads the full manager cancellation inbox and only enables actions for pending decisions", async () => {
  getCancellationRequests.mockImplementation((type) => response(type === "cancellation-requests" ? [
    {
      cancellation_request_id: 45,
      cancellation_reference: "LC-00000045",
      leave_reference: "LR-00000123",
      leave_title: "Annual Leave",
      leave_type_name: "Annual Leave",
      cancellation_status_code: 16,
      cancellation_status: "Pending",
      reason: "Change of plans",
      cancellation_manager_comments: null,
    },
    {
      cancellation_request_id: 46,
      cancellation_reference: "LC-00000046",
      leave_reference: "LR-00000124",
      leave_title: "Sick Leave",
      leave_type_name: "Sick Leave",
      cancellation_status_code: 18,
      cancellation_status: "Rejected",
      reason: "Medical appointment",
      cancellation_manager_comments: "Please contact your manager",
    },
  ] : []));

  render(<Lms />);
  await screen.findByText("Employee dashboard");
  fireEvent.click(await screen.findByRole("button", { name: /Approval Inbox/ }));

  expect(await screen.findByText("LC-00000046")).toBeInTheDocument();
  expect(getCancellationRequests).toHaveBeenCalledWith("cancellation-requests", 1, 10);
  expect(screen.getAllByRole("button", { name: "Approve" })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Reject" })).toHaveLength(1);
  expect(screen.getByText("Please contact your manager")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Approve" }));
  const decisionDialog = await screen.findByRole("dialog", { name: "Approve cancellation request" });
  fireEvent.click(within(decisionDialog).getByRole("button", { name: "Approve" }));
  await waitFor(() => expect(approveCancellation).toHaveBeenCalledWith("LC-00000045", ""));
});

test("requests leave details by reference and displays the reference", async () => {
  getApprovalRequests.mockResolvedValue(response([{
    id: 123,
    leave_reference: "LR-00000123",
    leave_title: "Annual Leave",
    leave_type_name: "Annual Leave",
    status: 16,
    status_name: "Pending",
  }]));
  getLeaveDetails.mockResolvedValue(response({
    id: 123,
    leave_reference: "LR-00000123",
    leave_title: "Annual Leave",
    leave_type_name: "Annual Leave",
    status_id: 16,
    status_name: "Pending",
  }));

  render(<Lms />);
  await screen.findByText("Employee dashboard");
  fireEvent.click(await screen.findByRole("button", { name: /Approval Inbox/ }));
  fireEvent.click(await screen.findByRole("button", { name: "View Details" }));

  expect(await screen.findByRole("dialog")).toBeInTheDocument();
  expect(getLeaveDetails).toHaveBeenCalledWith("LR-00000123");
  expect(screen.getAllByText("LR-00000123").length).toBeGreaterThan(0);
});

test("submits cancellation using the leave reference and refreshes the affected details", async () => {
  getMyLeaveRequests.mockResolvedValue(response([{
    id: 123,
    leave_reference: "LR-00000123",
    leave_title: "Annual Leave",
    leave_type_name: "Annual Leave",
    start_date: "2026-12-01",
    end_date: "2026-12-02",
    status: 17,
    status_name: "Approved",
    is_active: true,
  }]));
  getLeaveDetails.mockResolvedValue(response({
    id: 123,
    leave_reference: "LR-00000123",
    status: 17,
    status_name: "Approved",
  }));

  render(<Lms />);
  await screen.findByText("Employee dashboard");
  fireEvent.click(screen.getByRole("button", { name: "My Leave Requests" }));
  fireEvent.click(await screen.findByRole("button", { name: "Request cancellation" }));
  fireEvent.change(screen.getByLabelText(/Cancellation reason/), { target: { value: "Plans changed" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm request" }));

  await waitFor(() => expect(submitCancellationRequest).toHaveBeenCalledWith("LR-00000123", "Plans changed"));
  await waitFor(() => expect(getLeaveDetails).toHaveBeenCalledWith("LR-00000123"));
});

test("filters my leave request table as a reference is typed", async () => {
  getMyLeaveRequests.mockResolvedValue(response([
    { id: 123, leave_reference: "LR-00000123", leave_title: "Annual Leave", leave_type_name: "Annual Leave", status: 17, status_name: "Approved" },
    { id: 124, leave_reference: "LR-00000124", leave_title: "Sick Leave", leave_type_name: "Sick Leave", status: 16, status_name: "Pending" },
  ]));

  render(<Lms />);
  await screen.findByText("Employee dashboard");
  fireEvent.click(screen.getByRole("button", { name: "My Leave Requests" }));
  expect(await screen.findByText("LR-00000124")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search my leave requests by reference" }), {
    target: { value: "lr-00000123" },
  });

  expect(screen.getByText("LR-00000123")).toBeInTheDocument();
  expect(screen.queryByText("LR-00000124")).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(getLeaveDetails).not.toHaveBeenCalled();
});

test("filters approval inbox rows by reference without opening details", async () => {
  getApprovalRequests.mockResolvedValue(response([
    { id: 123, leave_reference: "LR-00000123", leave_title: "Annual Leave", leave_type_name: "Annual Leave", status: 16, status_name: "Pending" },
    { id: 124, leave_reference: "LR-00000124", leave_title: "Sick Leave", leave_type_name: "Sick Leave", status: 16, status_name: "Pending" },
  ]));

  render(<Lms />);
  await screen.findByText("Employee dashboard");
  fireEvent.click(await screen.findByRole("button", { name: /Approval Inbox/ }));
  expect(await screen.findByText("LR-00000124")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search approval inbox by leave reference" }), {
    target: { value: "LR-00000123" },
  });

  expect(screen.getByText("LR-00000123")).toBeInTheDocument();
  expect(screen.queryByText("LR-00000124")).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(getLeaveDetails).not.toHaveBeenCalled();
});
