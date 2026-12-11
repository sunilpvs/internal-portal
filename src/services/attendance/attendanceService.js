import axiosInstance from "../../utils/axiosInstance";

const attendancePath = "api/hr/attendance";
const managePath = "api/hr/attendance-manage";
const approvalPath = "api/hr/attendance-approval";

/**
 * @typedef {Object} AttendanceDay
 * @property {string} date
 * @property {string} weekday
 * @property {string} status
 * @property {string} [code]
 * @property {string|null} [label]
 * @property {string} [source]
 * @property {boolean} [locked]
 * @property {string|null} [lock_reason]
 * @property {string|null} [remarks]
 * @property {boolean} [can_mark]
 * @property {boolean} [hr_can_mark]
 * @property {string|null} [block_reason]
 */

/**
 * @typedef {Object} AttendanceSummary
 * @property {number} present
 * @property {number} half_day
 * @property {number} absent
 * @property {number} leave
 * @property {number} holiday
 * @property {number} week_off
 * @property {number} not_marked
 * @property {number} paid_days
 * @property {number} lop_days
 */

/**
 * @typedef {Object} AttendanceMonthResponse
 * @property {Object} employee
 * @property {number} year
 * @property {number} month
 * @property {Object<string, number|string>} [settings]
 * @property {Object|null} approval
 * @property {AttendanceSummary} summary
 * @property {AttendanceDay[]} days
 */

/**
 * @typedef {Object} AttendanceGridRow
 * @property {number} employee_id
 * @property {string} emp_code
 * @property {string} name
 * @property {string} [department]
 * @property {string} [office_location]
 * @property {"SELF"|"HR"} attendance_mode
 * @property {string|null} [approval_status]
 * @property {AttendanceSummary} summary
 * @property {Record<string, string>} days
 */

/**
 * @typedef {Object} AttendanceGridResponse
 * @property {number} year
 * @property {number} month
 * @property {number} total
 * @property {AttendanceGridRow[]} data
 */

/**
 * @typedef {Object} AttendanceApprovalListItem
 * @property {string|number} id
 * @property {string|number} employee_id
 * @property {string|number} year
 * @property {string|number} month
 * @property {"PENDING"|"APPROVED"|"REJECTED"} status
 * @property {string} emp_code
 * @property {string} employee_name
 * @property {string} [employee_email]
 * @property {string} [approver_name]
 * @property {string} approvable_from
 * @property {boolean} can_approve
 */

/**
 * @typedef {Object} WeekOffRule
 * @property {string|number} id
 * @property {string|number} day_of_week
 * @property {string} weeks_of_month
 * @property {string|number|boolean} is_active
 */

/**
 * @typedef {Object} AttendanceRangeResult
 * @property {string} message
 * @property {string[]} applied_dates
 * @property {{date: string, reason: string}[]} skipped_dates
 */

/**
 * @typedef {Object} AttendanceApprovalListResponse
 * @property {number} total
 * @property {AttendanceApprovalListItem[]} data
 */

/**
 * @typedef {Object} AttendanceApprovalBulkResult
 * @property {string} message
 * @property {number} approved_count
 */

/**
 * @typedef {Object} AttendanceSetting
 * @property {string} setting_key
 * @property {string} setting_value
 * @property {string} [description]
 */

/** @typedef {{date: string, status: "P"|"HD"|"A", remarks?: string}} EmployeeAttendanceMark */
/** @typedef {{employee_id: number, date: string, status: "P"|"HD"|"A", remarks?: string}} HrAttendanceMark */
/** @typedef {{employee_id: number, from_date: string, to_date: string, status: "P"|"HD"|"A"}} HrAttendanceRange */

export const getMyAttendance = (year, month) =>
  axiosInstance.get(attendancePath, { params: { year, month } });

export const markMyAttendance = (payload) =>
  axiosInstance.post(attendancePath, payload);

export const getAttendanceGrid = (params) =>
  axiosInstance.get(managePath, { params: { type: "grid", ...params } });

export const getEmployeeAttendance = (employeeId, year, month) =>
  axiosInstance.get(managePath, { params: { employee_id: employeeId, year, month } });

export const markEmployeeAttendance = (payload) =>
  axiosInstance.post(managePath, payload);

export const markAttendanceRange = (payload) =>
  axiosInstance.post(managePath, payload);

export const reopenAttendanceMonth = (payload) =>
  axiosInstance.post(`${managePath}?action=reopen`, payload);

export const exportAttendance = (year, month) =>
  axiosInstance.get(managePath, {
    params: { export: true, year, month },
    responseType: "blob",
  });

export const getAttendanceSettings = () =>
  axiosInstance.get(managePath, { params: { type: "settings" } });

export const updateAttendanceSetting = (payload) =>
  axiosInstance.put(managePath, payload, { params: { type: "settings" } });

export const getWeekOffRules = () =>
  axiosInstance.get(managePath, { params: { type: "week-off-rules" } });

export const createWeekOffRule = (payload) =>
  axiosInstance.post(managePath, payload, { params: { type: "week-off-rules" } });

export const updateWeekOffRule = (payload) =>
  axiosInstance.put(managePath, payload, { params: { type: "week-off-rules" } });

export const deleteWeekOffRule = (id) =>
  axiosInstance.delete(managePath, { params: { type: "week-off-rules", id } });

export const getAttendanceApprovals = (status) =>
  axiosInstance.get(approvalPath, { params: { status } });

export const getAttendanceApproval = (id) =>
  axiosInstance.get(approvalPath, { params: { id } });

export const actionAttendanceApproval = (payload) =>
  axiosInstance.post(approvalPath, payload);

export const getAttendanceError = (error) =>
  error?.response?.data?.error ||
  error?.response?.data?.message ||
  "Unable to complete the attendance request. Please try again.";
