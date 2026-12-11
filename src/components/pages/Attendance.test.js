import { ATTENDANCE_STATUS, shiftAttendanceMonth } from "../../services/attendance/attendanceUtils";

describe("attendance helpers", () => {
  test("maps attendance statuses to named colours", () => {
    expect(ATTENDANCE_STATUS.P.className).toBe("present");
    expect(ATTENDANCE_STATUS.HD.className).toBe("half-day");
    expect(ATTENDANCE_STATUS.A.className).toBe("absent");
    expect(ATTENDANCE_STATUS.PH.className).toBe("holiday");
    expect(ATTENDANCE_STATUS.WO.className).toBe("week-off");
    expect(ATTENDANCE_STATUS.L.className).toBe("leave");
    expect(ATTENDANCE_STATUS.NA.className).toBe("not-applicable");
    expect(ATTENDANCE_STATUS.NONE.className).toBe("none");
  });

  test("navigates across year boundaries", () => {
    expect(shiftAttendanceMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftAttendanceMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftAttendanceMonth(2026, 10, -1)).toEqual({ year: 2026, month: 9 });
  });
});
