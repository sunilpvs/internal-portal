const TYPE_ALIASES = {
  CL: ["CL", "CASUAL", "CASUAL LEAVE"],
  SL: ["SL", "SICK", "SICK LEAVE"],
  AL: ["AL", "ANNUAL", "ANNUAL LEAVE"],
  ML: ["ML", "MATERNITY", "MATERNITY LEAVE"],
  PL: ["PL", "PATERNITY", "PATERNITY LEAVE"],
  BL: ["BL", "BEREAVEMENT", "BEREAVEMENT LEAVE"],
};

const normalize = (value) => String(value || "").trim().toUpperCase().replace(/[_-]+/g, " ");

export const getLeaveTypeCode = (leaveType) => {
  const values = [
    leaveType?.leave_type_code,
    leaveType?.code,
    leaveType?.short_name,
    leaveType?.leave_type_name,
    leaveType?.name,
    leaveType?.label,
  ].map(normalize);

  return Object.entries(TYPE_ALIASES).find(([, aliases]) =>
    values.some((value) => aliases.includes(value))
  )?.[0] || "";
};

export const getLeaveStatusLabel = (request) => {
  if (request?.status_name) return request.status_name;
  const labels = { 16: "Pending", 17: "Approved", 18: "Rejected", 19: "Cancelled" };
  return labels[String(request?.status ?? request?.status_id)] || "Status unavailable";
};

export const validateSupportingDocument = (file, required) => {
  if (!file) return required ? "A supporting document is required for this leave type." : "";
  const extension = file.name?.split(".").pop()?.toLowerCase();
  if (!["pdf", "jpg", "jpeg", "png"].includes(extension)) {
    return "Upload a PDF, JPG, or PNG document.";
  }
  if (file.size > 10 * 1024 * 1024) return "The supporting document must be 10 MB or smaller.";
  return "";
};

export const getLeaveFormError = (form, code, file) => {
  if (!form.leaveTitle?.trim() || !form.startDate || !form.endDate || !form.leaveType || !form.reason?.trim()) {
    return "Complete all required leave fields.";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(form.endDate)) {
    return "Enter valid dates in YYYY-MM-DD format.";
  }
  if (form.endDate < form.startDate) return "End date cannot be before start date.";

  if (code === "ML") {
    if (!form.eventType) return "Select the maternity event type.";
    if (form.eventType === "MATERNITY_BIRTH") {
      if (!form.expectedDeliveryDate || !/^\d{4}-\d{2}-\d{2}$/.test(form.expectedDeliveryDate)) {
        return "Enter a valid expected delivery date.";
      }
      if (form.previousChildren === "" || !Number.isInteger(Number(form.previousChildren)) || Number(form.previousChildren) < 0) {
        return "Enter the number of previous children.";
      }
    } else if (!form.eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(form.eventDate)) {
      return "Enter a valid event date.";
    }
  }
  if (code === "PL") {
    if (!form.eventType) return "Select the paternity event type.";
    if (!form.eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(form.eventDate)) return "Enter a valid event date.";
  }
  if (code === "BL" && !["Parent", "Sibling", "Spouse", "Child"].includes(form.relationship)) {
    return "Select an eligible relationship for bereavement leave.";
  }

  const documentError = validateSupportingDocument(file, code === "ML" || code === "PL");
  if (documentError) return documentError;
  return "";
};

export const buildLeavePayload = (form, file) => {
  const fields = {
    leaveTitle: form.leaveTitle.trim(),
    startDate: form.startDate,
    endDate: form.endDate,
    leaveType: form.leaveType,
    reason: form.reason.trim(),
  };
  if (form.eventType) fields.eventType = form.eventType;
  if (form.eventDate) fields.eventDate = form.eventDate;
  if (form.expectedDeliveryDate) fields.expectedDeliveryDate = form.expectedDeliveryDate;
  if (form.previousChildren !== "" && form.previousChildren !== undefined) fields.previousChildren = form.previousChildren;
  if (form.relationship) fields.relationship = form.relationship;

  if (!file && !form.eventType && !form.eventDate && !form.expectedDeliveryDate) {
    return { ...fields, leaveType: Number(fields.leaveType) };
  }

  const payload = new FormData();
  Object.entries(fields).forEach(([key, value]) => payload.append(key, value));
  if (file) payload.append("supportingDocument", file);
  return payload;
};
