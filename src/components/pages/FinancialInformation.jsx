import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { AppContext } from "../../context/AppContext";
import Navbar from "../Navbar";
import Footer from "../Footer";
import {
  downloadPayslip,
  getEmployeeIdentity,
  getAdvances,
  getSalary,
  getSalaryAnalytics,
  getSalaryComponents,
  getTdsSummary,
  getVariableComponents,
} from "../../services/hr/financialService";
import "./FinancialInformation.css";

const currency = (value) => {
  const amount = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
};

const date = (value) => {
  if (!value) return "—";
  const parsed = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? String(value)
    : parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const period = (value) => {
  if (!value) return "—";
  const parsed = new Date(`${String(value).slice(0, 7)}-01T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? String(value)
    : parsed.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
};

const currentFy = () => {
  const now = new Date();
  return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
};

const isEffectiveForMonth = (record, selectedMonth) => {
  if (!selectedMonth) return true;
  const monthEnd = new Date(`${selectedMonth}-01T00:00:00`);
  monthEnd.setMonth(monthEnd.getMonth() + 1);
  monthEnd.setDate(0);
  const effectiveFrom = record?.effective_from ? new Date(`${record.effective_from}T00:00:00`) : null;
  const effectiveTo = record?.effective_to ? new Date(`${record.effective_to}T00:00:00`) : null;
  return (!effectiveFrom || effectiveFrom <= monthEnd) && (!effectiveTo || effectiveTo >= new Date(`${selectedMonth}-01T00:00:00`));
};

function StatCard({ icon, label, value, detail, tone = "blue" }) {
  return (
    <article className={`financial-stat financial-stat-${tone}`}>
      <span className="financial-stat-icon" aria-hidden="true">{icon}</span>
      <div>
        <span className="financial-stat-label">{label}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </article>
  );
}

function EmptyState({ title, text }) {
  return (
    <div className="financial-empty">
      <span aria-hidden="true">▤</span>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}

function FinancialInformation() {
  const { rbac, userData, isLoading: authLoading } = useContext(AppContext);
  const employeeId = rbac?.employee_id;
  const [fy, setFy] = useState(currentFy);
  const [selectedMonth, setSelectedMonth] = useState("");
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({
    salary: null,
    employee: null,
    components: [],
    variable: [],
    advances: [],
    tds: null,
    analytics: null,
  });

  const load = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    setError("");
    try {
      const [employeeResult, salaryResult, componentResult, variableResult, advanceResult, tdsResult, analyticsResult] =
        await Promise.allSettled([
          getEmployeeIdentity(employeeId),
          getSalary(employeeId),
          getSalaryComponents(employeeId),
          getVariableComponents(employeeId),
          getAdvances(employeeId),
          getTdsSummary(employeeId, fy),
          getSalaryAnalytics(employeeId, fy),
        ]);

      const salaryRows = salaryResult.status === "fulfilled"
        ? salaryResult.value?.salaries || []
        : [];
      const componentRows = componentResult.status === "fulfilled"
        ? componentResult.value?.salary_components || []
        : [];
      const variableRows = variableResult.status === "fulfilled"
        ? variableResult.value?.data || []
        : [];
      const advanceRows = advanceResult.status === "fulfilled"
        ? advanceResult.value?.data || []
        : [];
      const analytics = analyticsResult.status === "fulfilled"
        ? analyticsResult.value
        : null;

      setData({
        salary: salaryRows[0] || null,
        employee: employeeResult.status === "fulfilled" ? employeeResult.value : null,
        salaryHistory: salaryRows,
        components: componentRows,
        variable: variableRows,
        advances: Array.isArray(advanceRows) ? advanceRows : [],
        tds: tdsResult.status === "fulfilled" ? tdsResult.value?.data || null : null,
        analytics,
      });

      const failures = [
        salaryResult, componentResult, variableResult, advanceResult, tdsResult, analyticsResult,
      ].filter((result) => result.status === "rejected");
      if (failures.length) {
        const denied = failures.some((result) => result.reason?.response?.status === 403);
        setError(denied
          ? "Some financial information is not available for this account."
          : "Some financial sections could not be loaded. Available information is shown below.");
      }
    } catch (requestError) {
      setError(requestError?.response?.data?.error || "Unable to load financial information.");
    } finally {
      setLoading(false);
    }
  }, [employeeId, fy]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedSalary = data.salaryHistory?.find((salary) => isEffectiveForMonth(salary, selectedMonth)) || data.salary;
  const activeComponents = data.components.find((component) => isEffectiveForMonth(component, selectedMonth)) || {};
  const analyticsSummary = data.analytics?.summary || {};
  const monthlyAnalytics = data.analytics?.charts?.monthly || [];
  const payslips = data.analytics?.records?.data || [];
  const filteredPayslips = selectedMonth
    ? payslips.filter((slip) => String(slip.payroll_period || "").slice(0, 7) === selectedMonth)
    : payslips;
  const filteredVariable = selectedMonth
    ? data.variable.filter((item) => String(item.payroll_period || "").slice(0, 7) === selectedMonth)
    : data.variable;
  const filteredTdsMonths = selectedMonth
    ? (data.tds?.months || []).filter((item) => String(item.payroll_period || "").slice(0, 7) === selectedMonth)
    : data.tds?.months || [];
  const selectedMonthlyAnalytics = selectedMonth
    ? monthlyAnalytics.find((item) => String(item.payroll_period || "").slice(0, 7) === selectedMonth)
    : null;
  const overviewSummary = selectedMonthlyAnalytics || analyticsSummary;
  const maxNet = Math.max(
    1,
    ...monthlyAnalytics.map((item) => Number(item.net_pay || 0))
  );
  const fyOptions = useMemo(() => {
    const year = currentFy();
    return [year, year - 1, year - 2, year - 3];
  }, []);

  const download = async (payslipId) => {
    try {
      const result = await downloadPayslip(payslipId);
      const url = window.URL.createObjectURL(new Blob([result.blob], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      toast.error(requestError?.response?.data?.error || "Unable to download payslip.");
    }
  };

  const tabs = [
    ["overview", "Overview"],
    ["salary", "Salary & Components"],
    ["variable", "Variable Components"],
    ["advance", "Advances"],
    ["tds", "TDS"],
    ["payslips", "Payslips"],
  ];

  return (
    <>
      <Navbar />
      <main className="financial-page">
        <section className="financial-hero">
          <div>
            <span className="financial-eyebrow">Human Resources · Employee Self Service</span>
            <h1>Financial Information</h1>
            <p>A clear, secure view of your compensation, deductions, advances, and payslips.</p>
          </div>
          <div className="financial-identity">
            <div className="financial-identity-profile">
              <div className="financial-identity-name">{userData?.f_name || "Employee"} {userData?.l_name || ""}</div>
              <span>Employee financial profile</span>
            </div>
            <div className="financial-employee-codes">
              <span><small>New code</small><b>{data.employee?.emp_code || data.salary?.emp_code || "—"}</b></span>
              <span><small>Old code</small><b>{data.employee?.old_emp_code || data.salary?.old_emp_code || "—"}</b></span>
            </div>
            <div className="financial-period-filters">
              <label className="financial-filter-control">
                Financial year
                <select value={fy} onChange={(event) => setFy(Number(event.target.value))}>
                  {fyOptions.map((year) => <option key={year} value={year}>{year}-{String(year + 1).slice(-2)}</option>)}
                </select>
              </label>
              <label className="financial-filter-control">
                Month
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(event) => setSelectedMonth(event.target.value)}
                />
              </label>
              {selectedMonth && <button type="button" className="financial-clear-filter" onClick={() => setSelectedMonth("")}>Full FY</button>}
            </div>
          </div>
        </section>

        {!employeeId && !authLoading ? (
          <EmptyState title="Employee profile unavailable" text="Your account is not linked to an employee record." />
        ) : loading ? (
          <div className="financial-loading"><span className="financial-spinner" />Loading your financial information…</div>
        ) : (
          <div className="financial-shell">
            {error && <div className="financial-alert">{error}<button onClick={load}>Retry</button></div>}

            <nav className="financial-tabs" aria-label="Financial information sections">
              {tabs.map(([key, label]) => (
                <button key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>{label}</button>
              ))}
            </nav>

            {tab === "overview" && (
              <section className="financial-section">
                <div className="financial-stat-grid">
                  <StatCard icon="₹" label={selectedMonth ? `Gross · ${period(`${selectedMonth}-01`)}` : "Monthly gross salary"} value={currency(selectedSalary?.gross)} detail={selectedSalary ? `Effective ${date(selectedSalary.effective_from)}` : "No salary for selected month"} tone="blue" />
                  <StatCard icon="↗" label={selectedMonth ? "Net pay this month" : "Net pay this FY"} value={currency(overviewSummary.net_pay)} detail={`${selectedMonth ? (selectedMonthlyAnalytics ? 1 : 0) : overviewSummary.payroll_count || 0} locked payslip(s)`} tone="green" />
                  <StatCard icon="−" label="Total deductions" value={currency(overviewSummary.total_deductions)} detail={`TDS ${currency(overviewSummary.tds_total)}`} tone="amber" />
                  <StatCard icon="⌂" label="Advance outstanding" value={currency(data.advances.reduce((sum, item) => sum + Number(item.current_balance || 0), 0))} detail={`${data.advances.filter((item) => item.status === "OPEN").length} active advance(s)`} tone="purple" />
                </div>

                <div className="financial-grid financial-grid-analytics">
                  <article className="financial-card">
                    <div className="financial-card-heading">
                      <div><span className="financial-kicker">Salary trend</span><h2>Monthly net pay</h2></div>
                      <strong>{currency(analyticsSummary.net_pay)}</strong>
                    </div>
                    {monthlyAnalytics.length ? (
                      <div className="financial-chart" aria-label="Monthly net pay chart">
                        {monthlyAnalytics.map((item) => (
                          <div className="financial-chart-column" key={item.payroll_period}>
                            <span className="financial-chart-value">{currency(item.net_pay)}</span>
                            <div className="financial-chart-track">
                              <span style={{ height: `${Math.max(8, (Number(item.net_pay) / maxNet) * 100)}%` }} />
                            </div>
                            <small>{period(item.payroll_period)}</small>
                          </div>
                        ))}
                      </div>
                    ) : <EmptyState title="No finalized payslips" text="The salary trend appears after payslips are locked." />}
                  </article>

                  <article className="financial-card financial-card-summary">
                    <div className="financial-card-heading"><div><span className="financial-kicker">FY summary</span><h2>Where your money went</h2></div></div>
                    <dl className="financial-breakdown">
                      <div><dt>Total earnings</dt><dd>{currency(analyticsSummary.total_earnings)}</dd></div>
                      <div><dt>Salary earnings</dt><dd>{currency(analyticsSummary.salary_earnings)}</dd></div>
                      <div><dt>Variable earnings</dt><dd>{currency(analyticsSummary.variable_earnings)}</dd></div>
                      <div><dt>TDS deducted</dt><dd>{currency(analyticsSummary.tds_total)}</dd></div>
                      <div><dt>Advance recovered</dt><dd>{currency(analyticsSummary.advance_total)}</dd></div>
                      <div className="financial-breakdown-total"><dt>Net pay</dt><dd>{currency(analyticsSummary.net_pay)}</dd></div>
                    </dl>
                  </article>
                </div>
              </section>
            )}

            {tab === "salary" && (
              <section className="financial-grid">
                <article className="financial-card">
                  <div className="financial-card-heading"><div><span className="financial-kicker">Current salary</span><h2>Compensation structure</h2></div></div>
                  {selectedSalary ? (
                    <dl className="financial-breakdown">
                      <div><dt>Monthly gross</dt><dd>{currency(selectedSalary.gross)}</dd></div>
                      <div><dt>Effective from</dt><dd>{date(selectedSalary.effective_from)}</dd></div>
                      <div><dt>Revision type</dt><dd>{selectedSalary.revision_type || "—"}</dd></div>
                      <div><dt>Increment</dt><dd>{currency(selectedSalary.increment)}</dd></div>
                    </dl>
                  ) : <EmptyState title="Salary not configured" text="Contact HR if your salary record is missing." />}
                </article>
                <article className="financial-card">
                  <div className="financial-card-heading"><div><span className="financial-kicker">Salary components</span><h2>Earnings and deductions</h2></div></div>
                  {Object.keys(activeComponents).length ? (
                    <div className="financial-component-list">
                      {Object.entries(activeComponents)
                        .filter(([key, value]) => !["id", "salary_id", "employee_id", "effective_from", "effective_to", "created_at", "updated_at"].includes(key) && value !== null && value !== "")
                        .map(([key, value]) => <div key={key}><span>{key.replaceAll("_", " ")}</span><strong>{Number.isFinite(Number(value)) ? currency(value) : String(value)}</strong></div>)}
                    </div>
                  ) : <EmptyState title="No active components" text="Your current component breakdown is not available." />}
                </article>
              </section>
            )}

            {tab === "variable" && (
              <section className="financial-card">
                <div className="financial-card-heading"><div><span className="financial-kicker">Finalized entries only</span><h2>Variable components</h2></div></div>
                {filteredVariable.length ? <div className="financial-table-wrap"><table className="financial-table"><thead><tr><th>Payroll month</th><th>Component</th><th>Type</th><th>Amount</th></tr></thead><tbody>
                  {filteredVariable.map((item) => <tr key={item.id}><td>{period(item.payroll_period)}</td><td>{item.component_name || item.component_code}</td><td><span className={`financial-badge ${item.kind === "EARNING" ? "positive" : "warning"}`}>{item.kind}</span></td><td>{currency(item.amount)}</td></tr>)}
                </tbody></table></div> : <EmptyState title="No finalized variable components" text="Locked variable earnings or deductions will appear here." />}
              </section>
            )}

            {tab === "advance" && (
              <section className="financial-card">
                <div className="financial-card-heading"><div><span className="financial-kicker">Loan/advance tracking</span><h2>Salary advances</h2></div></div>
                {data.advances.length ? <div className="financial-advance-grid">
                  {data.advances.map((advance) => <article className="financial-advance" key={advance.id}><div><span>{advance.advance_ref}</span><span className={`financial-badge ${advance.status === "OPEN" ? "warning" : "positive"}`}>{advance.status}</span></div><strong>{currency(advance.current_balance)}</strong><small>Outstanding balance</small><dl><div><dt>Original principal</dt><dd>{currency(advance.original_principal)}</dd></div><div><dt>Monthly EMI</dt><dd>{currency(advance.current_emi)}</dd></div><div><dt>Issued</dt><dd>{date(advance.advance_date)}</dd></div></dl></article>)}
                </div> : <EmptyState title="No salary advances" text="You do not have any advance records." />}
              </section>
            )}

            {tab === "tds" && (
              <section className="financial-grid">
                <article className="financial-card">
                  <div className="financial-card-heading"><div><span className="financial-kicker">FY {fy}-{String(fy + 1).slice(-2)}</span><h2>TDS summary</h2></div></div>
                  <dl className="financial-breakdown">
                    <div><dt>Locked monthly deduction</dt><dd>{currency(data.tds?.locked_monthly_total)}</dd></div>
                    <div><dt>Positive deduction months</dt><dd>{data.tds?.positive_deduction_month_count ?? 0}</dd></div>
                    <div><dt>Zero deduction months</dt><dd>{data.tds?.zero_deduction_month_count ?? 0}</dd></div>
                    <div><dt>Finance-confirmed total</dt><dd>{data.tds?.finance_confirmed_total === null || data.tds?.finance_confirmed_total === undefined ? "Not confirmed" : currency(data.tds.finance_confirmed_total)}</dd></div>
                  </dl>
                </article>
                <article className="financial-card">
                  <div className="financial-card-heading"><div><span className="financial-kicker">Monthly deductions</span><h2>TDS history</h2></div></div>
                  {filteredTdsMonths.length ? <div className="financial-table-wrap"><table className="financial-table"><thead><tr><th>Month</th><th>Amount</th><th>Status</th></tr></thead><tbody>{filteredTdsMonths.map((item) => <tr key={item.payroll_period}><td>{period(item.payroll_period)}</td><td>{item.tds_amount === null ? "—" : currency(item.tds_amount)}</td><td><span className="financial-badge positive">{item.item_lock_status || "LOCKED"}</span></td></tr>)}</tbody></table></div> : <EmptyState title="No finalized TDS deductions" text="No locked TDS deduction exists for this month." />}
                </article>
              </section>
            )}

            {tab === "payslips" && (
              <section className="financial-card">
                <div className="financial-card-heading"><div><span className="financial-kicker">Finalized documents</span><h2>Generated payslips</h2></div><span>{filteredPayslips.length} document(s)</span></div>
                {filteredPayslips.length ? <div className="financial-payslip-list">{filteredPayslips.map((slip) => <article key={slip.payslip_id}><div className="financial-file-icon">PDF</div><div><strong>{period(slip.payroll_period)}</strong><span>Net pay: {currency(slip.net_pay)} · Paid days: {slip.paid_days ?? "—"}</span><small>Locked {date(slip.locked_at)}</small></div><button onClick={() => download(slip.payslip_id)}>Download PDF</button></article>)}</div> : <EmptyState title="No finalized payslips" text="No locked payslip exists for this month." />}
              </section>
            )}
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}

export default FinancialInformation;
