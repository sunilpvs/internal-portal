import axiosInstance from "../../utils/axiosInstance";

export const getEmployeeIdentity = (employeeId) =>
  axiosInstance.get("api/hr/employee", { params: { id: employeeId } })
    .then((response) => response.data?.employee || response.data);

export const getSalary = (employeeId) =>
  axiosInstance.get("api/hr/salary", { params: { employee_id: employeeId } })
    .then((response) => response.data);

export const getSalaryComponents = (employeeId) =>
  axiosInstance.get("api/hr/salary-components", { params: { employee_id: employeeId } })
    .then((response) => response.data);

export const getVariableComponents = (employeeId) =>
  axiosInstance.get("api/variable-components/items-api.php", {
    params: { employee_id: employeeId, limit: 200, page: 1, status: "LOCKED" },
  }).then((response) => response.data);

export const getAdvances = (employeeId) =>
  axiosInstance.get("api/hr/advance/advance-api.php", {
    params: { employee_id: employeeId },
  }).then((response) => response.data);

export const getTdsSummary = (employeeId, fyStartYear) =>
  axiosInstance.get("api/hr/tds/employee-api.php", {
    params: { employee_id: employeeId, fy_start_year: fyStartYear },
  }).then((response) => response.data);

export const getSalaryAnalytics = (employeeId, fyStartYear) =>
  axiosInstance.get("api/hr/payslips/report-api.php", {
    params: { employee_id: employeeId, fy_start_year: fyStartYear },
  }).then((response) => response.data?.data || response.data);

export const downloadPayslip = (payslipId) =>
  axiosInstance.get("api/hr/payslips/pdf-api.php", {
    params: { payslip_id: payslipId },
    responseType: "blob",
  }).then((response) => {
    const disposition = response.headers?.["content-disposition"] || "";
    const match = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)|filename\s*=\s*"?([^";]+)"?/i);
    return {
      blob: response.data,
      filename: match?.[1]
        ? decodeURIComponent(match[1])
        : match?.[2] || `Payslip-${payslipId}.pdf`,
    };
  });
