# LMS Frontend Integration Prompt

## Purpose

Build a production-ready, responsive frontend for the existing Leave Management System (LMS) PHP API.

This document describes the current backend contract. Do not invent endpoints, authorization rules, workflow states, pagination metadata, or modification behavior. The backend response is authoritative.

The frontend must support two overlapping experiences:

- Every authenticated LMS user can apply for and view their own leave.
- A user who has leave requests assigned to their email can also review, approve, reject, and view assigned team requests.

A manager remains an employee. Approval screens must not replace or hide the employee screens.

## Backend Facts

### Authentication and LMS access

Every LMS endpoint requires a valid JWT. Send:

```http
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

The backend also supports an `access_token` cookie. Use the existing application's approved token mechanism and do not create a second authentication system.

`authenticateLmsJWT()` requires all of the following database access conditions:

```text
module_id = 2
user_role_id = 5
enabled = 1
```

The role is the base LMS employee role. Having a manager or HR title does not automatically grant a separate frontend permission. The API decides whether the authenticated email is the assigned approver for an approval action.

Expected authentication responses:

- `401`: missing, invalid, expired, or unusable token.
- `403`: authenticated user does not have base LMS employee access.

Never use an email, employee ID, or request ID supplied by the UI as proof of identity or authorization.

### Status values

Use the returned status fields and these backend values:

```text
16 = Pending
17 = Approved
18 = Rejected
19 = Cancelled
```

Do not hard-code status labels in a way that prevents the UI from displaying the returned `status_name`.

### Leave-day calculation and balance

When a request is created, the backend calculates `planned_leave_days` from the inclusive date range, excluding configured weekends and dates in `hr_holiday_calendar`.

Approval sets:

```text
status = 17
is_active = 1
```

The current balance implementation counts active approved requests and uses:

```sql
COALESCE(actual_leave_days, planned_leave_days, 0)
```

Therefore the balance should reduce immediately after approval using the planned working-day count when `actual_leave_days` is empty. The frontend must refresh the balance after approval and must not wait until the end date.

The backend has two balance routes:

- Preferred: `/api/lms/balance/get.php?year=2026`
- Legacy: `/api/lms/leave/get.php?type=leave-balance`

Use the preferred route. The legacy route has no year parameter and returns a different response shape.

## Employee Experience

### Required navigation

Always provide these employee areas:

- Dashboard
- Apply for Leave
- My Leave Requests
- My Leave History, limited to data actually returned by the API
- My Leave Balance
- Manager Information

Show approval navigation only when the user has assigned approval work or when the approval request succeeds. Do not infer approval permission from a user-entered role, route parameter, or employee selector.

### Apply for Leave

Use:

```http
GET  /api/lms/leave-type/get.php?type=combo
GET  /api/lms/leave/get.php?type=manager-info
POST /api/lms/leave/create.php
```

The create body is exactly:

```json
{
  "leaveTitle": "Annual Leave",
  "startDate": "2026-10-12",
  "endDate": "2026-10-14",
  "leaveType": 1,
  "reason": "Family vacation"
}
```

Do not send `emailOfEmployee`, `userId`, `employeeId`, `approverEmail`, or any other employee identity field. The backend takes the employee email from the JWT and resolves the manager through Microsoft Graph, with a configured fallback approver.

Validate in the UI:

- Required title, dates, leave type, and reason.
- Dates in `YYYY-MM-DD` format.
- End date is not before start date.
- Display the selected manager as read-only information.

The current backend response is:

```json
{
  "message": "Leave request created successfully."
}
```

There is currently no request ID in the success response. After creation, show the confirmation and refetch the pending or all-leave list.

Important backend limitation: duplicate-date validation exists in the class but is commented out in the create endpoint. Do not promise a `409` duplicate response or build a frontend workflow that depends on it. The frontend may warn about visible overlaps, but the server remains authoritative.

### My leave requests

Use these routes as appropriate:

```http
GET /api/lms/leave/get.php?type=my-leaves&page=1&limit=10
GET /api/lms/leave/get.php?type=my-pending-leaves&page=1&limit=10
GET /api/lms/leave/get.php?type=my-approved-leaves&page=1&limit=10
GET /api/lms/leave/get.php?type=my-rejected-leaves&page=1&limit=10
GET /api/lms/leave/get.php?type=my-active-leaves&page=1&limit=10
GET /api/lms/leave/get.php?type=my-cancelled-leaves&page=1&limit=10
GET /api/lms/leave/get.php?type=leave-report
```

Leave list responses have this shape:

```json
{
  "data": [
    {
      "id": 123,
      "leave_title": "Annual Leave",
      "leave_type_name": "Annual Leave",
      "start_date": "2026-10-12",
      "end_date": "2026-10-14",
      "status": 17,
      "status_name": "Approved",
      "is_active": true,
      "planned_leave_days": 3,
      "actual_leave_days": null,
      "approver_name": "Manager Name",
      "approver_email": "manager@example.com",
      "admin_comments": null
    }
  ]
}
```

The exact fields depend on the database row, so render optional values defensively. Display title, leave type, dates, planned days, actual days when present, status, approver, and comments. Do not display internal IDs as user-facing labels.

Pagination accepts positive `page` and `limit`, defaults to page `1` and limit `10`, and returns no total count or pagination metadata. Treat a page with fewer than `limit` items as the only available client-side indication that the list may be exhausted.

Important behavior: the current `my-leaves` query returns rows where `user_id` matches the authenticated user **or** `approver_email` matches the authenticated email. It can therefore include requests assigned to the user as approver. Keep employee-owned and approval-assigned views visually distinct and filter defensively by the returned fields. Do not claim that `my-leaves` is strictly employee-owned until the backend query is corrected.

The backend does not currently implement request-by-ID, `root-req-id`, leave history, or current-effective-leave routes. Do not add UI controls that call those nonexistent routes. A detail drawer may use a row already returned by a list, but it must not imply server-backed history.

### Leave balance

Use:

```http
GET /api/lms/balance/get.php?year=2026
```

The preferred response is:

```json
{
  "year": 2026,
  "data": [
    {
      "employee_id": 10,
      "employee_email": "employee@example.com",
      "employee_name": "Employee Name",
      "leave_type_id": 1,
      "leave_type_name": "Annual Leave",
      "year": 2026,
      "annual_quota": 20,
      "leaves_taken": 3,
      "remaining_leaves": 17
    }
  ]
}
```

Use `leave_type_name`, `annual_quota`, `leaves_taken`, and `remaining_leaves` in the UI. Do not build an all-employee balance screen by changing `id`, `email`, or looping over employees. The backend checks ownership for those compatibility parameters; prefer the year-only request.

After create, approve, reject, or any balance-affecting action, refetch the balance for the selected year. Show empty and error states clearly.

### Manager information

Use:

```http
GET /api/lms/leave/get.php?type=manager-info
```

Response:

```json
{
  "data": {
    "name": "Manager Name",
    "email": "manager@example.com"
  }
}
```

This is read-only context. The employee must not replace the approver from the frontend.

## Approval Experience

### Approval navigation and lists

Use:

```http
GET /api/lms/leave/get.php?type=pending-approvals&page=1&limit=10
GET /api/lms/leave/get.php?type=approved-leaves&page=1&limit=10
GET /api/lms/leave/get.php?type=rejected-leaves&page=1&limit=10
```

These queries are restricted by the backend to rows whose `approver_email` equals the authenticated email. They return `{ "data": [...] }` with the same leave-request row fields.

Show employee name/email, leave title/type, requested dates, planned days, reason, creation date, current status, and comments where returned. Keep the lists read-only except for pending approval actions.

Do not show approval actions merely because a request ID exists. The server decides whether the current user is the assigned approver.

### Approve and reject

Approve:

```http
POST /api/lms/leave/approve.php
```

Reject:

```http
POST /api/lms/leave/reject.php
```

Both accept:

```json
{
  "id": 123,
  "adminComments": "Approved for the requested dates."
}
```

Require confirmation before submitting. Disable the action while it is in progress, display the server message, then refetch the approval list, employee list, report, and balance as applicable.

Approval behavior:

- Only a pending request assigned to the authenticated approver can be approved.
- Approval sets status `17` and `is_active = 1`.
- An overlapping active approved leave for the same employee is set to status `19` and inactive before the new leave is approved.

Rejection sets status `18`. The current API returns `400` for missing, invalid, unauthorized, or non-pending approval attempts. Do not assume these cases will be returned as `403` or `404`; show the server error and refresh the list.

## Leave Types and Policies

Leave types:

```http
GET    /api/lms/leave-type/get.php
GET    /api/lms/leave-type/get.php?type=combo
GET    /api/lms/leave-type/get.php?id=<leave_type_id>
POST   /api/lms/leave-type/create.php
PUT    /api/lms/leave-type/update.php?id=<leave_type_id>
DELETE /api/lms/leave-type/delete.php?id=<leave_type_id>
```

Leave policies:

```http
GET    /api/lms/leave-policy/get.php
GET    /api/lms/leave-policy/get.php?year=2026
GET    /api/lms/leave-policy/get.php?id=<policy_id>
POST   /api/lms/leave-policy/create.php
PUT    /api/lms/leave-policy/update.php?id=<policy_id>
DELETE /api/lms/leave-policy/delete.php?id=<policy_id>
```

All read endpoints return `{ "data": ... }`; a missing individual resource returns `404`.

Current backend limitation: the mutation endpoints authenticate only the base LMS employee role. HR-admin authorization is not implemented in these files. Do not expose type or policy mutations to ordinary users in the frontend. Keep them out of the employee application, and document them as blocked pending a backend permission fix rather than hiding the issue behind a frontend flag.

## Modification Scope

Modification endpoints and classes are not implemented in this backend. There are no supported routes for:

- Creating a modification.
- Listing modifications.
- Modification history.
- Current effective versions.
- Approving or rejecting modifications.

Do not implement or document calls to `/api/lms/modification/*`, `rootRequestId`, or modification history as if they were available. A modification UI may be designed separately as a future feature, but it must remain disabled until the backend contract, authorization, database model, and endpoints exist.

## UI, Error, and Security Requirements

### States and refresh behavior

Every page and list needs loading, empty, success, and recoverable error states.

After create, approve, or reject:

1. Disable the submitting control.
2. Show progress.
3. Display the backend success or error message.
4. Refetch affected lists and the balance.
5. Preserve the current filter and page when possible; reset only when the current page becomes invalid.

Map errors as follows, while preserving the actual backend status:

- `401`: clear the local session and redirect to login.
- `403`: show access denied and do not retry automatically.
- `404`: show that the resource is unavailable.
- `400`: show the returned validation or workflow error. This is currently used by approval failures and invalid input.
- `405`: report unsupported method/configuration error.
- `500`: show a retryable server error.

### Security rules

- Do not expose employee selectors on the leave form.
- Do not send employee email or employee ID when creating leave.
- Do not treat route parameters as authorization.
- Do not permit a user to approve or reject their own request unless the server legitimately identifies them as its approver.
- Do not use the legacy balance route for another employee.
- Do not display another user's data after an authorization error.
- Escape server-provided text before rendering.
- Keep API calls in a typed service layer with centralized token and error handling.
- Use returned names and labels for leave types and statuses; use IDs only for API calls and internal state.

## Suggested Frontend Structure

Create separate services for:

- Authentication/session handling.
- Leave types.
- Leave policies, read-only until backend admin authorization exists.
- Leave requests and manager approvals.
- Leave balance.

Create shared components for:

- Request table/list with status display.
- Leave request form.
- Balance table.
- Approval confirmation dialog.
- Loading, empty, and error states.

The first implementation must cover employee leave creation, employee leave lists, manager information, approval inboxes, approval/rejection actions, and the preferred balance endpoint. Do not include unsupported modification or server-backed history workflows in the delivered UI.

## Acceptance Criteria

- An authenticated base LMS employee can load leave types and manager information.
- A user can submit leave only for their JWT identity.
- The UI refetches pending requests after successful creation.
- An assigned approver can see pending, approved, and rejected assigned requests.
- Approval and rejection send only the request ID and optional admin comments.
- Approval immediately refreshes and displays the balance using planned days when actual days are absent.
- A user can view only their own preferred balance response.
- Pagination uses the backend's `page` and `limit` parameters and does not assume total metadata.
- Unsupported modification and request-history features are absent or clearly disabled.
- Type and policy mutation screens are not exposed to ordinary employees.
- `401`, `403`, `400`, `404`, `405`, and `500` states are handled without inventing authorization behavior.

## Points to remember:
- Make sure the design is consistent with the existing application shell and navigation.
- use toast for notifications and error messages.
- ensure to display the correct response messages from the backend for all actions.
- the response may have id integers, but do not display them in the UI. Use them only for API calls and internal state management.
- the frontend should only show the values not the ids for leave type, status, and other enumerations.
-Add the Leave management system to the naviation bar of the existing application. 

