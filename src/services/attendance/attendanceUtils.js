export const ATTENDANCE_STATUS = {
  P: { label: "Present", className: "present" },
  HD: { label: "Half Day", className: "half-day" },
  A: { label: "Absent", className: "absent" },
  PH: { label: "Public Holiday", className: "holiday" },
  WO: { label: "Week Off", className: "week-off" },
  L: { label: "Leave", className: "leave" },
  NA: { label: "Not Applicable", className: "not-applicable" },
  NONE: { label: "Not Marked", className: "none" },
};

export const shiftAttendanceMonth = (year, month, delta) => {
  const date = new Date(year, month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
};
