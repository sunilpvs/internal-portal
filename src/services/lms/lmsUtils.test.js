import {
  buildLeavePayload,
  getLeaveFormError,
  getLeaveStatusLabel,
  getLeaveTypeCode,
} from "./lmsUtils";
import { getErrorMessage } from "./lmsService";

const validForm = {
  leaveTitle: "Sick leave",
  startDate: "2026-11-25",
  endDate: "2026-11-26",
  leaveType: "2",
  reason: "Medical appointment",
};

describe("LMS helpers", () => {
  test("matches leave types by code or displayed name without relying on IDs", () => {
    expect(getLeaveTypeCode({ id: 21, leave_type_name: "Casual Leave" })).toBe("CL");
    expect(getLeaveTypeCode({ id: 99, code: "ML" })).toBe("ML");
  });

  test("uses response status labels and maps known response codes", () => {
    expect(getLeaveStatusLabel({ status: 19 })).toBe("Cancelled");
    expect(getLeaveStatusLabel({ status: 17, status_name: "Approved by manager" })).toBe("Approved by manager");
    expect(getLeaveStatusLabel({ status: 42 })).toBe("Status unavailable");
  });

  test("preserves API validation messages and maps common LMS error statuses", () => {
    expect(getErrorMessage({ response: { status: 400, data: { error: "Leave dates overlap." } } })).toBe("Leave dates overlap.");
    expect(getErrorMessage({ response: { status: 401 } })).toMatch(/session has expired/i);
    expect(getErrorMessage({ response: { status: 403 } })).toMatch(/do not have access/i);
    expect(getErrorMessage({ response: { status: 404 } })).toMatch(/unavailable/i);
    expect(getErrorMessage({ response: { status: 405 } })).toMatch(/not supported/i);
    expect(getErrorMessage({ response: { status: 500 } })).toMatch(/server is unavailable/i);
  });

  test("keeps sick leave certificate requirement server-authoritative when working days are unknown", () => {
    expect(getLeaveFormError(validForm, "SL", null)).toBe("");
  });

  test("requires maternity/paternity event fields and evidence", () => {
    expect(getLeaveFormError({ ...validForm, eventType: "MATERNITY_BIRTH" }, "ML", null)).toMatch(/delivery date/i);
    const maternityForm = {
      ...validForm,
      eventType: "MATERNITY_BIRTH",
      expectedDeliveryDate: "2026-12-01",
      previousChildren: "1",
    };
    expect(getLeaveFormError(maternityForm, "ML", null)).toMatch(/supporting document/i);
    expect(getLeaveFormError({ ...validForm, eventType: "PATERNITY_BIRTH", eventDate: "2026-11-20" }, "PL", null)).toMatch(/supporting document/i);
  });

  test("rejects unsupported or oversized documents", () => {
    expect(getLeaveFormError(validForm, "SL", { name: "notes.docx", size: 10 })).toMatch(/PDF, JPG, or PNG/i);
    expect(getLeaveFormError(validForm, "SL", { name: "certificate.pdf", size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/i);
  });

  test("sends ordinary requests as JSON and evidence requests as multipart with the API field names", () => {
    const ordinary = buildLeavePayload({ ...validForm, relationship: "Parent" }, null);
    expect(ordinary).toEqual({ ...validForm, leaveType: 2, relationship: "Parent" });
    expect(ordinary.emailOfEmployee).toBeUndefined();

    const evidence = new File(["certificate"], "certificate.pdf", { type: "application/pdf" });
    const multipart = buildLeavePayload({
      ...validForm,
      eventType: "MATERNITY_BIRTH",
      expectedDeliveryDate: "2026-12-01",
      previousChildren: "1",
    }, evidence);
    expect(multipart).toBeInstanceOf(FormData);
    expect(multipart.get("leaveType")).toBe("2");
    expect(multipart.get("eventType")).toBe("MATERNITY_BIRTH");
    expect(multipart.get("expectedDeliveryDate")).toBe("2026-12-01");
    expect(multipart.get("previousChildren")).toBe("1");
    expect(multipart.get("supportingDocument")).toBe(evidence);
  });
});
