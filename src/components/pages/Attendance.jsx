import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "react-hot-toast";
import Navbar from "../Navbar";
import Footer from "../Footer";
import {
  actionAttendanceApproval,
  createWeekOffRule,
  deleteWeekOffRule,
  exportAttendance,
  getAttendanceApproval,
  getAttendanceApprovals,
  getAttendanceError,
  getAttendanceGrid,
  getAttendanceSettings,
  getEmployeeAttendance,
  getMyAttendance,
  getWeekOffRules,
  markAttendanceRange,
  markEmployeeAttendance,
  markMyAttendance,
  reopenAttendanceMonth,
  updateAttendanceSetting,
  updateWeekOffRule,
} from "../../services/attendance/attendanceService";
import { ATTENDANCE_STATUS, shiftAttendanceMonth } from "../../services/attendance/attendanceUtils";
import "./Attendance.css";

const currentDate = () => {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
};
const localDateString = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const responseBody = (response) => response?.data ?? {};
const normalizeApprovalStatus = (value) => {
  const normalized = String(value || "").trim().toUpperCase();
  if (normalized === "P" || normalized === "PENDING") return "PENDING";
  if (normalized === "A" || normalized === "APPROVED") return "APPROVED";
  if (normalized === "R" || normalized === "REJECTED") return "REJECTED";
  return normalized;
};
const listBody = (response) => {
  const body = responseBody(response);
  return Array.isArray(body) ? body : Array.isArray(body?.data) ? body.data : [];
};
const monthTitle = (year, month) =>
  new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
const displayCode = (day) => day?.status === "L" ? "L" : day?.code || day?.status || "NONE";
const statusInfo = (day) => {
  const code = displayCode(day);
  if (ATTENDANCE_STATUS[code]) return ATTENDANCE_STATUS[code];
  return code && code !== "NONE" ? ATTENDANCE_STATUS.L : ATTENDANCE_STATUS.NONE;
};
const dayStatusText = (day) => {
  const code = displayCode(day);
  const configured = ATTENDANCE_STATUS[code]?.label || code;
  if (code === "L") return `${day?.label || "Leave"}${day?.code && day.code !== "L" ? ` (${day.code})` : ""}`;
  return day?.label || configured;
};

function MonthSelector({ year, month, onChange }) {
  const move = (delta) => onChange(shiftAttendanceMonth(year, month, delta));
  return (
    <div className="attendance-month-control" aria-label="Attendance month selector">
      <button type="button" aria-label="Previous month" onClick={() => move(-1)}>‹</button>
      <label>
        <span className="sr-only">Month</span>
        <input type="month" value={`${year}-${String(month).padStart(2, "0")}`} onChange={(event) => {
          if (!event.target.value) return;
          const [nextYear, nextMonth] = event.target.value.split("-").map(Number);
          onChange({ year: nextYear, month: nextMonth });
        }} />
      </label>
      <button type="button" aria-label="Next month" onClick={() => move(1)}>›</button>
    </div>
  );
}

function SummaryStrip({ summary = {} }) {
  const items = [
    ["Present", "present"], ["Half Day", "half_day"], ["Absent", "absent"],
    ["Leave", "leave"], ["Holiday", "holiday"], ["Week Off", "week_off"],
    ["Not Marked", "not_marked"], ["Paid Days", "paid_days"], ["LOP Days", "lop_days"],
  ];
  return <div className="attendance-summary" aria-label="Attendance summary">
    {items.map(([label, key]) => <div className="attendance-summary-chip" key={key}>
      <span>{label}</span><strong>{summary[key] ?? 0}</strong>
    </div>)}
  </div>;
}

function AttendanceDayCard({ day, onMark, readOnly = false }) {
  const info = statusInfo(day);
  const lockedReason = day?.block_reason || day?.lock_reason;
  const canMark = !readOnly && (day?.can_mark || day?.hr_can_mark) && !day?.locked;
  return <article className={`attendance-day-card attendance-${info.className}`}>
    <div className="attendance-day-date">
      <strong>{new Date(`${day.date}T00:00:00`).getDate()}</strong>
      <span>{day.weekday || new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</span>
    </div>
    <div className="attendance-day-track">
      <span className="attendance-track-dot" />
      <span className="attendance-track-line" />
      <span className="attendance-day-pill">{dayStatusText(day)}</span>
      <span className="attendance-track-line" />
      <span className="attendance-track-dot" />
    </div>
    <div className="attendance-day-action">
      {day?.source === "AUTO" && <span className="attendance-auto-tag">Auto</span>}
      {day?.remarks && <span className="attendance-day-remarks">{day.remarks}</span>}
      {canMark ? <button type="button" className="attendance-button attendance-button-light" onClick={() => onMark(day)}>
        {day.status ? "Edit" : "Mark"}
      </button> : <span className="attendance-lock" title={lockedReason || (day?.locked ? "This day is locked." : "")}>
        {day?.locked ? "🔒 Locked" : "—"}
      </span>}
      {lockedReason && !canMark && <small className="attendance-block-reason">{lockedReason}</small>}
    </div>
  </article>;
}

function MarkDialog({ day, employeeId, onClose, onSaved }) {
  const [status, setStatus] = useState(["P", "HD", "A"].includes(day?.status) ? day.status : "P");
  const [remarks, setRemarks] = useState(day?.remarks || "");
  const [saving, setSaving] = useState(false);
  if (!day) return null;
  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await onSaved({ employeeId, date: day.date, status, remarks: remarks.trim() || undefined });
      onClose();
    } catch (error) {
      toast.error(getAttendanceError(error));
    } finally {
      setSaving(false);
    }
  };
  return <div className="attendance-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}>
    <form className="attendance-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-mark-title" onSubmit={submit}>
      <button type="button" className="attendance-modal-close" aria-label="Close" onClick={onClose}>×</button>
      <span className="attendance-eyebrow">Attendance entry</span>
      <h2 id="attendance-mark-title">{day.status ? "Edit" : "Mark"} attendance</h2>
      <p>{new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { dateStyle: "full" })}</p>
      <fieldset className="attendance-status-options">
        <legend>Status</legend>
        {["P", "HD", "A"].map((code) => <label key={code} className={`attendance-status-option attendance-${statusInfo({ status: code }).className}`}>
          <input type="radio" name="attendance-status" value={code} checked={status === code} onChange={() => setStatus(code)} />
          <span>{ATTENDANCE_STATUS[code].label}</span>
        </label>)}
      </fieldset>
      <label className="attendance-field">Remarks (optional)
        <textarea rows="3" value={remarks} maxLength="500" onChange={(event) => setRemarks(event.target.value)} />
      </label>
      <div className="attendance-modal-actions">
        <button type="button" className="attendance-button attendance-button-light" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="attendance-button attendance-button-primary" disabled={saving}>{saving ? "Saving…" : "Save attendance"}</button>
      </div>
    </form>
  </div>;
}

function ApprovalBanner({ approval }) {
  if (!approval) return <div className="attendance-banner attendance-banner-info">No attendance submission or approval exists for this month yet.</div>;
  const status = normalizeApprovalStatus(approval.status);
  const state = status.toLowerCase();
  return <div className={`attendance-banner attendance-banner-${state}`}>
    <strong>{status}</strong>
    <span>{approval.approver_name ? `Approver: ${approval.approver_name}` : "Attendance approval"}</span>
    {state === "approved" && <span>Locked, approved by manager.</span>}
    {state === "rejected" && approval.manager_comments && <span className="attendance-manager-comment">{approval.manager_comments}</span>}
    {approval.approvable_from && state === "pending" && <span>Available for approval from {approval.approvable_from}.</span>}
  </div>;
}

function Timeline({ days, onMark, readOnly }) {
  if (!days.length) return <div className="attendance-empty">No attendance days were returned for this month.</div>;
  return <div className="attendance-timeline">{days.map((day) => <AttendanceDayCard key={day.date} day={day} onMark={onMark} readOnly={readOnly} />)}</div>;
}

function CalendarGrid({ year, month, days, onMark, readOnly }) {
  const offset = new Date(year, month - 1, 1).getDay();
  const count = new Date(year, month, 0).getDate();
  const byDate = new Map(days.map((day) => [Number(day.date.slice(-2)), day]));
  return <div className="attendance-calendar-grid">
    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((weekday) => <strong className="attendance-calendar-weekday" key={weekday}>{weekday}</strong>)}
    {Array.from({ length: offset }, (_, index) => <span className="attendance-calendar-empty" key={`empty-${index}`} />)}
    {Array.from({ length: count }, (_, index) => {
      const dayNumber = index + 1;
      const day = byDate.get(dayNumber);
      const info = statusInfo(day || {});
      const canMark = !readOnly && day && (day.can_mark || day.hr_can_mark) && !day.locked;
      return <button key={dayNumber} type="button" disabled={!canMark} className={`attendance-calendar-day attendance-${info.className}`} title={day?.block_reason || dayStatusText(day)} onClick={() => canMark && onMark(day)}>
        <strong>{dayNumber}</strong><span>{day ? dayStatusText(day) : "—"}</span>
      </button>;
    })}
  </div>;
}

function EmployeeAttendance() {
  const [period, setPeriod] = useState(currentDate);
  const [viewMode, setViewMode] = useState("list");
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingDay, setEditingDay] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRecord(responseBody(await getMyAttendance(period.year, period.month)));
    } catch (requestError) {
      const message = getAttendanceError(requestError);
      setError(message);
      setRecord(null);
    } finally {
      setLoading(false);
    }
  }, [period]);
  useEffect(() => { refresh(); }, [refresh]);

  const days = Array.isArray(record?.days) ? record.days : [];
  const today = localDateString();
  const todayEntry = days.find((day) => day.date === today);
  const hrMaintained = record?.employee?.attendance_mode === "HR";
  const save = async ({ date, status, remarks }) => {
    await markMyAttendance({ date, status, remarks });
    toast.success("Attendance saved successfully.");
    await refresh();
  };
  return <AttendanceShell title="My Attendance" eyebrow="Employee self-service" period={period} onPeriodChange={setPeriod}>
    {error && <div className="attendance-error" role="alert">{error}<button type="button" onClick={refresh}>Retry</button></div>}
    {loading ? <div className="attendance-loading" role="status">Loading attendance…</div> : record && <>
      <SummaryStrip summary={record.summary} />
      <ApprovalBanner approval={record.approval} />
      {hrMaintained && <div className="attendance-banner attendance-banner-info">Your attendance is maintained by HR. This screen is read-only.</div>}
      {todayEntry && <section className="attendance-today">
        <div><span className="attendance-eyebrow">Today</span><h2>{new Date(`${todayEntry.date}T00:00:00`).toLocaleDateString(undefined, { dateStyle: "full" })}</h2>
          {["P", "HD", "A"].includes(todayEntry.status) && <div className="attendance-today-marked" role="status">✓ Today's attendance has been marked as {ATTENDANCE_STATUS[todayEntry.status].label}</div>}</div>
        <div className="attendance-today-actions">
          {["P", "HD", "A"].map((code) => <button key={code} type="button" className={`attendance-button attendance-button-${statusInfo({ status: code }).className}`} disabled={hrMaintained || !todayEntry.can_mark} onClick={() => setEditingDay({ ...todayEntry, status: code })}>{ATTENDANCE_STATUS[code].label}</button>)}
        </div>
      </section>}
      <div className="attendance-section-heading"><div><span className="attendance-eyebrow">Daily records</span><h2>{monthTitle(period.year, period.month)}</h2></div>
        <div className="attendance-view-toggle" aria-label="Attendance display"><button type="button" aria-pressed={viewMode === "list"} className={viewMode === "list" ? "active" : ""} onClick={() => setViewMode("list")}>Timeline</button><button type="button" aria-pressed={viewMode === "calendar"} className={viewMode === "calendar" ? "active" : ""} onClick={() => setViewMode("calendar")}>Calendar</button></div>
      </div>
      {viewMode === "list" ? <Timeline days={days} onMark={setEditingDay} readOnly={hrMaintained} /> : <CalendarGrid year={period.year} month={period.month} days={days} onMark={setEditingDay} readOnly={hrMaintained} />}
    </>}
    <MarkDialog day={editingDay} onClose={() => setEditingDay(null)} onSaved={save} />
  </AttendanceShell>;
}

function AttendanceGrid({ year, month, onSelectEmployee, onMark, employees, loading, error, onRetry }) {
  const daysInMonth = new Date(year, month, 0).getDate();
  if (loading) return <div className="attendance-loading">Loading monthly grid…</div>;
  if (error) return <div className="attendance-error" role="alert">{error}<button type="button" onClick={onRetry}>Retry</button></div>;
  if (!employees.length) return <div className="attendance-empty">No employees found for these filters.</div>;
  return <div className="attendance-table-scroll"><table className="attendance-grid">
    <thead><tr><th className="attendance-sticky-code">Emp Code</th><th className="attendance-sticky-name">Employee</th>
      {Array.from({ length: daysInMonth }, (_, index) => <th key={index}>{index + 1}</th>)}
      {["Present", "Absent", "Leave", "Paid", "LOP", "Approval"].map((label) => <th key={label}>{label}</th>)}
      <th>Actions</th>
    </tr></thead>
    <tbody>{employees.map((employee) => <tr key={employee.employee_id}>
      <td className="attendance-sticky-code">{employee.emp_code}</td>
      <td className="attendance-sticky-name"><button type="button" className="attendance-link" onClick={() => onSelectEmployee(employee)}>{employee.name}</button><small>{employee.department || employee.office_location || ""}</small></td>
      {Array.from({ length: daysInMonth }, (_, index) => {
        const date = `${year}-${String(month).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`;
        const code = employee.days?.[date] || "";
        const info = statusInfo({ status: code });
        const locked = code !== "" && !["P", "HD", "A"].includes(code);
        return <td key={date}><button type="button" aria-label={`${date}: ${code || "Not marked"}`} title={`${date}: ${code || "Not marked"}`} className={`attendance-grid-code attendance-${info.className}`} disabled={locked || employee.attendance_mode !== "HR"} onClick={() => onMark(employee, date, code)}>{code || "·"}</button></td>;
      })}
      <td>{employee.summary?.present ?? 0}</td><td>{employee.summary?.absent ?? 0}</td><td>{employee.summary?.leave ?? 0}</td><td>{employee.summary?.paid_days ?? 0}</td><td>{employee.summary?.lop_days ?? 0}</td>
      <td><span className={`attendance-approval-tag attendance-approval-${String(employee.approval_status || "none").toLowerCase()}`}>{employee.approval_status || "—"}</span></td>
      <td><div className="attendance-row-actions"><button type="button" onClick={() => onSelectEmployee(employee)}>View</button><button type="button" onClick={() => onSelectEmployee({ ...employee, action: "range" })}>Mark range</button>{employee.approval_status === "APPROVED" && <button type="button" onClick={() => onSelectEmployee({ ...employee, action: "reopen" })}>Reopen</button>}</div></td>
    </tr>)}</tbody>
  </table></div>;
}

function SettingsPanel({ onError }) {
  const [settings, setSettings] = useState({ BACKDATE_DAYS: "", APPROVAL_DAY_OF_MONTH: "" });
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ruleForm, setRuleForm] = useState({ id: "", day_of_week: "6", weeks_of_month: "ALL", is_active: true });
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsResponse, rulesResponse] = await Promise.all([getAttendanceSettings(), getWeekOffRules()]);
      const settingsData = listBody(settingsResponse);
      setSettings(settingsData.reduce((result, item) => ({ ...result, [item.setting_key]: item.setting_value }), { BACKDATE_DAYS: "", APPROVAL_DAY_OF_MONTH: "" }));
      setRules(listBody(rulesResponse));
    } catch (error) {
      onError(error);
    } finally { setLoading(false); }
  }, [onError]);
  useEffect(() => { load(); }, [load]);
  const saveSettings = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await Promise.all(Object.entries(settings).map(([setting_key, setting_value]) => updateAttendanceSetting({ setting_key, setting_value: Number(setting_value) })));
      toast.success("Attendance settings saved.");
    } catch (error) { onError(error); } finally { setSaving(false); }
  };
  const saveRule = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { id, ...rule } = ruleForm;
      const payload = { ...rule, day_of_week: Number(rule.day_of_week), is_active: Boolean(rule.is_active) };
      if (id) await updateWeekOffRule({ id: Number(id), ...payload });
      else await createWeekOffRule(payload);
      toast.success("Week-off rule saved.");
      setRuleForm({ id: "", day_of_week: "6", weeks_of_month: "ALL", is_active: true });
      await load();
    } catch (error) { onError(error); } finally { setSaving(false); }
  };
  const removeRule = async (id) => {
    setSaving(true);
    try { await deleteWeekOffRule(id); toast.success("Week-off rule deleted."); await load(); }
    catch (error) { onError(error); } finally { setSaving(false); }
  };
  const toggleRule = async (rule) => {
    setSaving(true);
    try {
      await updateWeekOffRule({
        id: Number(rule.id),
        day_of_week: Number(rule.day_of_week),
        weeks_of_month: rule.weeks_of_month,
        is_active: !(String(rule.is_active) === "1" || rule.is_active === true),
      });
      await load();
      toast.success("Week-off rule updated.");
    } catch (error) { onError(error); } finally { setSaving(false); }
  };
  if (loading) return <div className="attendance-loading">Loading settings…</div>;
  return <div className="attendance-settings">
    <form className="attendance-panel" onSubmit={saveSettings}>
      <h2>Attendance settings</h2>
      <div className="attendance-settings-fields">
        <label className="attendance-field">Back-date limit (days)<input type="number" min="0" value={settings.BACKDATE_DAYS} onChange={(event) => setSettings({ ...settings, BACKDATE_DAYS: event.target.value })} required /></label>
        <label className="attendance-field">Approval day of month<input type="number" min="1" max="28" value={settings.APPROVAL_DAY_OF_MONTH} onChange={(event) => setSettings({ ...settings, APPROVAL_DAY_OF_MONTH: event.target.value })} required /></label>
      </div>
      <p className="attendance-muted">Approval day must be between 1 and 28.</p>
      <button className="attendance-button attendance-button-primary" disabled={saving}>{saving ? "Saving…" : "Save settings"}</button>
    </form>
    <section className="attendance-panel">
      <h2>Week-off rules</h2>
      <p className="attendance-muted">For example, Saturday + 1st, 3rd means the first and third Saturdays are week offs.</p>
      <form className="attendance-rule-form" onSubmit={saveRule}>
        <label className="attendance-field">Day<select value={ruleForm.day_of_week} onChange={(event) => setRuleForm({ ...ruleForm, day_of_week: event.target.value })}>{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</select></label>
        <label className="attendance-field">Weeks<select multiple value={ruleForm.weeks_of_month === "ALL" ? [] : ruleForm.weeks_of_month.split(",")} onChange={(event) => {
          const selected = Array.from(event.target.selectedOptions, (option) => option.value);
          setRuleForm({ ...ruleForm, weeks_of_month: selected.length ? selected.sort().join(",") : "ALL" });
        }}><option value="1">1st week</option><option value="2">2nd week</option><option value="3">3rd week</option><option value="4">4th week</option><option value="5">5th week</option></select><small>Select none for every week; use Ctrl/Cmd for multiple weeks.</small></label>
        <button className="attendance-button attendance-button-primary" disabled={saving}>{ruleForm.id ? "Update rule" : "Add rule"}</button>
        {ruleForm.id && <button type="button" className="attendance-button attendance-button-light" onClick={() => setRuleForm({ id: "", day_of_week: "6", weeks_of_month: "ALL", is_active: true })}>Cancel edit</button>}
      </form>
      {!rules.length ? <div className="attendance-empty">No week-off rules configured.</div> : <div className="attendance-table-scroll"><table className="attendance-simple-table"><thead><tr><th>Day</th><th>Weeks</th><th>Active</th><th>Actions</th></tr></thead><tbody>{rules.map((rule) => {
        const dayNumber = Number(rule.day_of_week);
        return <tr key={rule.id}><td>{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][dayNumber - 1] || "Unknown"}</td><td>{rule.weeks_of_month === "ALL" ? "Every week" : rule.weeks_of_month}</td><td>{String(rule.is_active) === "1" || rule.is_active === true ? "Active" : "Inactive"}</td><td><button type="button" disabled={saving} onClick={() => toggleRule(rule)}>Toggle active</button><button type="button" onClick={() => setRuleForm({ ...rule, is_active: String(rule.is_active) === "1" || rule.is_active === true })}>Edit</button><button type="button" disabled={saving} onClick={() => removeRule(rule.id)}>Delete</button></td></tr>;
      })}</tbody></table></div>}
    </section>
  </div>;
}

function ManagementDialog({ employee, action, year, month, onClose, onSubmit, busy }) {
  const [form, setForm] = useState({ from_date: "", to_date: "", status: "P", comments: "" });
  if (!employee || !action) return null;
  const isRange = action === "range";
  return <div className="attendance-modal-backdrop" role="presentation"><form className="attendance-modal" role="dialog" aria-modal="true" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
    <button type="button" className="attendance-modal-close" aria-label="Close" onClick={onClose}>×</button>
    <h2>{isRange ? "Mark attendance range" : "Reopen approved month"}</h2>
    <p>{employee.name} ({employee.emp_code})</p>
    {isRange ? <>
      <label className="attendance-field">From date<input type="date" required value={form.from_date} onChange={(event) => setForm({ ...form, from_date: event.target.value })} /></label>
      <label className="attendance-field">To date<input type="date" min={form.from_date || undefined} required value={form.to_date} onChange={(event) => setForm({ ...form, to_date: event.target.value })} /></label>
      <label className="attendance-field">Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="P">Present</option><option value="HD">Half Day</option><option value="A">Absent</option></select></label>
    </> : <label className="attendance-field">Comments<textarea required rows="3" value={form.comments} onChange={(event) => setForm({ ...form, comments: event.target.value })} /></label>}
    <div className="attendance-modal-actions"><button type="button" className="attendance-button attendance-button-light" onClick={onClose}>Cancel</button><button className="attendance-button attendance-button-primary" disabled={busy}>{busy ? "Working…" : isRange ? "Apply range" : "Reopen month"}</button></div>
  </form></div>;
}

function HrAttendance() {
  const today = currentDate();
  const [period, setPeriod] = useState(today);
  const [activeTab, setActiveTab] = useState("grid");
  const [filters, setFilters] = useState({ office_location_id: "", attendance_mode: "", entity_id: "", search: "" });
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [employeeRecord, setEmployeeRecord] = useState(null);
  const [editingDay, setEditingDay] = useState(null);
  const [managementDialog, setManagementDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const showAttendanceError = useCallback((error) => toast.error(getAttendanceError(error)), []);

  const fetchGrid = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = { year: period.year, month: period.month };
      if (filters.office_location_id) params.office_location_id = filters.office_location_id;
      if (filters.attendance_mode) params.attendance_mode = filters.attendance_mode;
      if (filters.entity_id) params.entity_id = filters.entity_id;
      const data = responseBody(await getAttendanceGrid(params));
      setEmployees(Array.isArray(data.data) ? data.data : []);
    } catch (requestError) { setError(getAttendanceError(requestError)); setEmployees([]); }
    finally { setLoading(false); }
  }, [period, filters.office_location_id, filters.attendance_mode, filters.entity_id]);
  useEffect(() => { if (activeTab === "grid" && !selectedEmployee) fetchGrid(); }, [activeTab, selectedEmployee, fetchGrid]);

  const visibleEmployees = useMemo(() => employees.filter((employee) => {
    const query = filters.search.trim().toLowerCase();
    return !query || `${employee.name || ""} ${employee.emp_code || ""}`.toLowerCase().includes(query);
  }), [employees, filters.search]);

  const openEmployee = async (employee) => {
    setSelectedEmployee(employee);
    if (employee.action) { setManagementDialog({ employee, action: employee.action }); return; }
    setLoading(true); setError("");
    try { setEmployeeRecord(responseBody(await getEmployeeAttendance(employee.employee_id, period.year, period.month))); }
    catch (requestError) { setError(getAttendanceError(requestError)); }
    finally { setLoading(false); }
  };
  const saveMark = async ({ employeeId, date, status, remarks }) => {
    await markEmployeeAttendance({ employee_id: employeeId || selectedEmployee?.employee_id, date, status, remarks });
    toast.success("Attendance saved successfully.");
    if (selectedEmployee) await openEmployee(selectedEmployee); else await fetchGrid();
  };
  const submitManagement = async (form) => {
    setBusy(true);
    try {
      if (managementDialog.action === "range") {
        const result = responseBody(await markAttendanceRange({
          employee_id: managementDialog.employee.employee_id,
          from_date: form.from_date,
          to_date: form.to_date,
          status: form.status,
        }));
        const applied = result.applied_dates?.length ?? 0;
        const skipped = result.skipped_dates || [];
        toast.success(`Applied ${applied} day${applied === 1 ? "" : "s"}.`);
        if (skipped.length) toast((t) => <div className="attendance-toast-detail"><strong>Skipped dates</strong>{skipped.map((item) => <div key={item.date}>{item.date}: {item.reason}</div>)}<button type="button" onClick={() => toast.dismiss(t.id)}>Dismiss</button></div>, { duration: 9000 });
      } else {
        await reopenAttendanceMonth({ employee_id: managementDialog.employee.employee_id, year: period.year, month: period.month, comments: form.comments });
        toast.success("Attendance month reopened.");
      }
      setManagementDialog(null);
      setSelectedEmployee(null);
      await fetchGrid();
    } catch (error) { toast.error(getAttendanceError(error)); }
    finally { setBusy(false); }
  };
  const downloadExcel = async () => {
    setBusy(true);
    try {
      const response = await exportAttendance(period.year, period.month);
      const contentDisposition = response.headers?.["content-disposition"] || "";
      const filename = contentDisposition.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i)?.[1]?.replace(/"/g, "") || `attendance-${period.year}-${String(period.month).padStart(2, "0")}.xlsx`;
      const url = URL.createObjectURL(new Blob([response.data], { type: response.headers?.["content-type"] || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const link = document.createElement("a");
      link.href = url; link.download = decodeURIComponent(filename); link.click();
      URL.revokeObjectURL(url);
      toast.success("Attendance file downloaded.");
    } catch (error) { toast.error(getAttendanceError(error)); }
    finally { setBusy(false); }
  };
  const closeEmployee = () => { setSelectedEmployee(null); setEmployeeRecord(null); setError(""); };

  return <AttendanceShell title="Attendance Management" eyebrow="Human resources" period={period} onPeriodChange={setPeriod}>
    <div className="attendance-tabs" role="tablist" aria-label="Attendance management sections">
      <button role="tab" aria-selected={activeTab === "grid"} className={activeTab === "grid" ? "active" : ""} onClick={() => { closeEmployee(); setActiveTab("grid"); }}>Monthly grid</button>
      <button role="tab" aria-selected={activeTab === "settings"} className={activeTab === "settings" ? "active" : ""} onClick={() => { closeEmployee(); setActiveTab("settings"); }}>Settings</button>
    </div>
    {activeTab === "settings" ? <SettingsPanel onError={showAttendanceError} /> : selectedEmployee && !managementDialog ? <>
      <div className="attendance-section-heading"><div><span className="attendance-eyebrow">Employee attendance</span><h2>{selectedEmployee.name} · {selectedEmployee.emp_code}</h2></div><button type="button" className="attendance-button attendance-button-light" onClick={closeEmployee}>Back to grid</button></div>
      {error && <div className="attendance-error" role="alert">{error}</div>}
      {loading ? <div className="attendance-loading">Loading employee attendance…</div> : employeeRecord && <>
        <SummaryStrip summary={employeeRecord.summary} /><ApprovalBanner approval={employeeRecord.approval} />
        <Timeline days={employeeRecord.days || []} onMark={(day) => setEditingDay(day)} />
      </>}
      <MarkDialog day={editingDay} employeeId={selectedEmployee.employee_id} onClose={() => setEditingDay(null)} onSaved={saveMark} />
    </> : <div className="attendance-panel">
      <div className="attendance-filter-row">
        <label className="attendance-field">Office location<input value={filters.office_location_id} onChange={(event) => setFilters({ ...filters, office_location_id: event.target.value })} placeholder="Location ID" /></label>
        <label className="attendance-field">Attendance mode<select value={filters.attendance_mode} onChange={(event) => setFilters({ ...filters, attendance_mode: event.target.value })}><option value="">All modes</option><option value="SELF">Self</option><option value="HR">HR maintained</option></select></label>
        <label className="attendance-field">Entity<input value={filters.entity_id} onChange={(event) => setFilters({ ...filters, entity_id: event.target.value })} placeholder="Entity ID" /></label>
        <label className="attendance-field">Search<input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Name or employee code" /></label>
        <button type="button" className="attendance-button attendance-button-secondary" disabled={busy} onClick={downloadExcel}>Download Excel</button>
      </div>
      <AttendanceGrid year={period.year} month={period.month} employees={visibleEmployees} loading={loading} error={error} onRetry={fetchGrid} onSelectEmployee={openEmployee}
        onMark={(employee, date, code) => setEditingDay({ ...employee, date, status: code, can_mark: true })} />
      <MarkDialog day={editingDay} employeeId={editingDay?.employee_id} onClose={() => setEditingDay(null)} onSaved={saveMark} />
    </div>}
    <ManagementDialog employee={managementDialog?.employee} action={managementDialog?.action} year={period.year} month={period.month} onClose={() => { setManagementDialog(null); setSelectedEmployee(null); }} onSubmit={submitManagement} busy={busy} />
  </AttendanceShell>;
}

function ApprovalReview({ id, onClose, onChanged }) {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setRecord(responseBody(await getAttendanceApproval(id))); }
    catch (requestError) { setError(getAttendanceError(requestError)); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const act = async (action) => {
    if (action === "reject" && !comments.trim()) { toast.error("Comments are required to reject attendance."); return; }
    setBusy(true);
    try {
      await actionAttendanceApproval({ action, id: Number(id), comments: comments.trim() });
      toast.success(action === "approve" ? "Attendance approved." : "Attendance rejected.");
      await onChanged(); onClose();
    } catch (requestError) { toast.error(getAttendanceError(requestError)); }
    finally { setBusy(false); }
  };
  const canApprove = record?.can_approve === true || record?.can_approve === 1 || record?.can_approve === "1";
  return <div className="attendance-review">
    <div className="attendance-section-heading"><div><span className="attendance-eyebrow">Approval review</span><h2>{record?.employee?.name || record?.employee_name || "Employee attendance"}</h2></div><button type="button" className="attendance-button attendance-button-light" onClick={onClose}>Back to approvals</button></div>
    {error && <div className="attendance-error" role="alert">{error}<button type="button" onClick={load}>Retry</button></div>}
    {loading ? <div className="attendance-loading">Loading review…</div> : record && <>
      <SummaryStrip summary={record.summary} />
      <ApprovalBanner approval={record.approval} />
      {normalizeApprovalStatus(record.approval?.status) === "PENDING" && !canApprove && <div className="attendance-banner attendance-banner-info">Available from {record.approval?.approvable_from || "the approval window"}.</div>}
      <Timeline days={record.days || []} onMark={() => {}} readOnly />
      {normalizeApprovalStatus(record.approval?.status) === "PENDING" && <div className="attendance-review-actions">
        <label className="attendance-field">Manager comments<textarea rows="3" value={comments} onChange={(event) => setComments(event.target.value)} placeholder="Required when rejecting" /></label>
        <button type="button" className="attendance-button attendance-button-primary" disabled={busy || !canApprove} onClick={() => act("approve")}>{busy ? "Working…" : "Approve"}</button>
        <button type="button" className="attendance-button attendance-button-danger" disabled={busy || !canApprove || !comments.trim()} onClick={() => act("reject")}>Reject</button>
      </div>}
    </>}
  </div>;
}

function ManagerApprovals() {
  const today = currentDate();
  const [period, setPeriod] = useState(today);
  const [status, setStatus] = useState("PENDING");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [bulkDialog, setBulkDialog] = useState(false);
  const [comments, setComments] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const data = responseBody(await getAttendanceApprovals(status));
      const rows = Array.isArray(data.data) ? data.data : [];
      setRequests(rows.filter((row) => Number(row.year) === period.year && Number(row.month) === period.month));
    } catch (requestError) { setError(getAttendanceError(requestError)); setRequests([]); }
    finally { setLoading(false); }
  }, [status, period]);
  useEffect(() => { load(); }, [load]);
  const pending = requests.filter((row) => normalizeApprovalStatus(row.status) === "PENDING");
  const earliestOpening = pending.map((row) => row.approvable_from).filter(Boolean).sort()[0];
  const windowOpen = !pending.length || pending.every((row) => row.can_approve === true || row.can_approve === 1 || row.can_approve === "1");
  const bulkApprove = async () => {
    setBusy(true);
    try {
      const result = responseBody(await actionAttendanceApproval({ action: "approve_all", year: period.year, month: period.month, comments: comments.trim() }));
      toast.success(`Approved ${result.approved_count ?? pending.length} attendance record${(result.approved_count ?? pending.length) === 1 ? "" : "s"}.`);
      setBulkDialog(false); setComments(""); await load();
    } catch (requestError) { toast.error(getAttendanceError(requestError)); }
    finally { setBusy(false); }
  };
  return <AttendanceShell title="Attendance Approvals" eyebrow="Manager review" period={period} onPeriodChange={setPeriod}>
    {selectedId ? <ApprovalReview id={selectedId} onClose={() => setSelectedId(null)} onChanged={load} /> : <>
      <div className="attendance-tabs" role="tablist" aria-label="Approval status">
        {["PENDING", "APPROVED", "REJECTED"].map((value) => <button key={value} role="tab" aria-selected={status === value} className={status === value ? "active" : ""} onClick={() => setStatus(value)}>{value.charAt(0) + value.slice(1).toLowerCase()}</button>)}
      </div>
      {status === "PENDING" && <div className="attendance-bulk-actions">
        <span>{pending.length} pending {pending.length === 1 ? "record" : "records"} for {monthTitle(period.year, period.month)}</span>
        {!windowOpen && earliestOpening && <span>Available from {earliestOpening}</span>}
        <button type="button" className="attendance-button attendance-button-primary" disabled={!pending.length || !windowOpen || busy} onClick={() => setBulkDialog(true)}>Approve all</button>
      </div>}
      {error && <div className="attendance-error" role="alert">{error}<button type="button" onClick={load}>Retry</button></div>}
      {loading ? <div className="attendance-loading">Loading approvals…</div> : !requests.length ? <div className="attendance-empty">No {status.toLowerCase()} attendance approvals for {monthTitle(period.year, period.month)}.</div> : <div className="attendance-table-scroll"><table className="attendance-simple-table"><thead><tr><th>Emp Code</th><th>Employee</th><th>Month</th><th>Status</th><th>Actions</th></tr></thead><tbody>{requests.map((request) => <tr key={request.id} onClick={() => setSelectedId(request.id)}><td>{request.emp_code}</td><td>{request.employee_name}<small>{request.employee_email}</small></td><td>{monthTitle(Number(request.year), Number(request.month))}</td><td><span className={`attendance-approval-tag attendance-approval-${String(request.status).toLowerCase()}`}>{request.status}</span></td><td><button type="button" onClick={(event) => { event.stopPropagation(); setSelectedId(request.id); }}>Review</button></td></tr>)}</tbody></table></div>}
    </>}
    {bulkDialog && <div className="attendance-modal-backdrop" role="presentation"><div className="attendance-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-bulk-title">
      <h2 id="attendance-bulk-title">Approve attendance for all {pending.length} pending employees for {monthTitle(period.year, period.month)}?</h2>
      <label className="attendance-field">Comments (optional)<textarea rows="3" value={comments} onChange={(event) => setComments(event.target.value)} /></label>
      <div className="attendance-modal-actions"><button type="button" className="attendance-button attendance-button-light" disabled={busy} onClick={() => setBulkDialog(false)}>Cancel</button><button type="button" className="attendance-button attendance-button-primary" disabled={busy || !windowOpen} onClick={bulkApprove}>{busy ? "Approving…" : "Approve all"}</button></div>
    </div></div>}
  </AttendanceShell>;
}

function AttendanceShell({ title, eyebrow, period, onPeriodChange, children }) {
  return <div className="attendance-page"><Navbar /><main className="attendance-content">
    <header className="attendance-header"><div><span className="attendance-eyebrow">{eyebrow}</span><h1>{title}</h1><p>Accurate attendance, clear approvals, and a complete view of every workday.</p></div>
      <div className="attendance-header-period"><span>Attendance Month</span><MonthSelector year={period.year} month={period.month} onChange={onPeriodChange} /></div>
    </header>
    {children}
  </main><Footer /></div>;
}

export default function Attendance() {
  const location = useLocation();
  if (location.pathname.startsWith("/hr/")) return <HrAttendance />;
  if (location.pathname.startsWith("/manager/")) return <ManagerApprovals />;
  return <EmployeeAttendance />;
}
