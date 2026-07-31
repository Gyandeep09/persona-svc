# MODULE 04: User Profile Engine

## 1. System Overview

The User Profile Engine operates as a standalone microservice responsible for decoupled user metadata, personal preferences, and avatar management. It holds no knowledge of authentication credentials — that responsibility belongs entirely to the IAM-Engine (Module 01) — and no knowledge of file storage itself, which is delegated to the Media & File Vault (Module 03).

This separation keeps each service doing exactly one job. Module 01 answers "is this a legitimate, authenticated user?" Module 04 answers "what does this user look like, and what have they told us about themselves?" A profile cannot exist without a valid identity behind it, but identity and profile are never stored in the same place, and never share a database table.

Every profile-related request is authenticated against a JWT issued by Module 01. Beyond authentication, this module also enforces **authorization** — proof that a valid, logged-in user is actually permitted to see or change the specific data they're requesting. A stranger viewing another user's public profile sees a deliberately narrow set of fields; only the profile's owner, or an administrator, can see or modify the rest.

## 2. Core Capabilities

- **Full Self-Service Profile Lifecycle:** Authenticated users can create, view, update, and delete their own profile.
- **Field-Level Authorization on Public Views:** A separate, intentionally narrow query powers public profile lookups — private fields (mobile number, date of birth, address) are never included in a response about another user, regardless of the requester's identity.
- **Role-Based Admin Override:** Users with the `admin` role can view, update, or delete _any_ user's profile through dedicated admin routes. This bypass skips the ownership check only — authentication is still required in full, with no shortcuts.
- **Server-Side Input Validation:** Username format, mobile number format, and date-of-birth sanity (no future dates, no implausibly old dates) are enforced before anything reaches the database.
- **Username Availability Check:** A lightweight endpoint lets a client verify whether a desired username is free before a full profile submission is attempted.
- **Decoupled Avatar Management:** Profile pictures are uploaded directly to Module 03 by the client; this module only stores the resulting URL. Neither module needs to know internal details of the other.
- **Schema-Flexible Preferences & Address:** Both fields are stored as JSONB, allowing any downstream platform to store its own shape of settings or address data without requiring a migration here.
- **Timezone-Safe Date Handling:** A custom type parser ensures `date_of_birth` values are stored and returned exactly as given, avoiding a common driver-level bug where date-only values get silently shifted by a server's local timezone.

## 3. Technology Stack

- **Runtime Environment:** Node.js
- **Web Framework:** Express.js
- **Relational Database:** PostgreSQL (interfaced via the `pg` library)
- **Authentication Core:** jsonwebtoken (JWT), verifying tokens issued by Module 01's IAM-Engine
- **Environment Management:** dotenv

## 4. Development & Testing Environment

- **Terminal Operations:** Git Bash was used for process execution, environment variable injection, and database script execution.
- **API Testing & Verification:** Bruno (VS Code extension) was used to simulate authenticated requests, validate role-based access control, and confirm structured JSON error responses across every failure path (400, 401, 403, 404, 409).
- **Database Hosting:** PostgreSQL hosted on Railway, shared across modules in local development via strictly isolated, non-foreign-keyed tables.

## 5. Architecture & Data Flow

<table width="100%">
  <tr>
    <td width="60%" valign="top">
      <h2>Part 1: Profile Lifecycle & Validation Gate</h2>
      <p>
        Every mutating request must first pass the <strong>Token Verification</strong> checkpoint — identity is established before anything else runs.
      </p>
      <p>
        Once authenticated, incoming field values pass through a dedicated <strong>Validation Layer</strong>. Username format, mobile number format, and date-of-birth plausibility are all checked here, before a single query touches the database.
      </p>
      <p>
        Only validated data reaches the final <strong>PostgreSQL write</strong>. A duplicate <code>user_id</code> or <code>username</code> is rejected by the database's own unique constraints as a second, independent line of defense beyond the application-level checks.
      </p>
    </td>
    <td width="40%" valign="top" align="center">
      <img src="./docs/Fig1.png" alt="Profile Lifecycle Diagram" width="100%" />
      <br><br>
      <i><strong>Fig 1:</strong> Authentication, field validation, and constrained persistence.</i>
    </td>
  </tr>
</table>

<br>

<table width="100%">
  <tr>
    <td width="60%" valign="top">
      <h2>Part 2: Authorization Split — Ownership vs. Admin, Private vs. Public</h2>
      <p>
        Beyond authentication, this module enforces two independent authorization decisions. The first is <strong>field-level</strong>: a request for another user's profile is served from a query that only ever selects public-safe columns, regardless of who is asking.
      </p>
      <p>
        The second is <strong>role-level</strong>: self-service routes always compare the token's identity against the record being modified, while admin routes require the <code>requireAdmin</code> middleware and deliberately skip that comparison — a verified admin may act on any user's record, but never without first proving their own identity.
      </p>
    </td>
    <td width="40%" valign="top" align="center">
      <img src="./docs/Fig2.png" alt="Authorization Split Diagram" width="100%" />
      <br><br>
      <i><strong>Fig 2:</strong> Ownership-based and role-based authorization operating independently.</i>
    </td>
  </tr>
</table>

## 6. Database Schema & Architecture

**Table Structure: `user_profiles`**

| Column Name     | Data Type    | Constraints      | Description                                                                                                                        |
| :-------------- | :----------- | :--------------- | :--------------------------------------------------------------------------------------------------------------------------------- |
| `id`            | SERIAL       | PRIMARY KEY      | Unique numerical identifier for the profile row.                                                                                   |
| `user_id`       | INTEGER      | NOT NULL, UNIQUE | The owning user's ID, sourced from a verified JWT — never from client input. One profile per user, enforced at the database level. |
| `display_name`  | VARCHAR(100) | NULLABLE         | The user's chosen display name.                                                                                                    |
| `username`      | VARCHAR(50)  | UNIQUE, NULLABLE | A unique handle, validated for format before storage.                                                                              |
| `bio`           | TEXT         | NULLABLE         | Free-text "about" section.                                                                                                         |
| `mobile_number` | VARCHAR(20)  | NULLABLE         | Contact number, validated for format before storage.                                                                               |
| `date_of_birth` | DATE         | NULLABLE         | Stored and returned as a plain date, with no timezone conversion applied.                                                          |
| `address`       | JSONB        | DEFAULT '{}'     | Schema-flexible address data — shape is left to the consuming platform.                                                            |
| `avatar_url`    | TEXT         | NULLABLE         | A reference to a file stored and validated by Module 03; this module trusts but does not independently verify the link.            |
| `preferences`   | JSONB        | DEFAULT '{}'     | Schema-flexible platform-specific settings (theme, notification toggles, etc.).                                                    |
| `created_at`    | TIMESTAMP    | DEFAULT NOW()    | Server timestamp of profile creation.                                                                                              |
| `updated_at`    | TIMESTAMP    | DEFAULT NOW()    | Server timestamp of the most recent modification.                                                                                  |

The `UNIQUE` constraints on `user_id` and `username` each generate their own index automatically, covering the module's two most common lookups without any additional index definitions required.

## 7. Setup & Installation Sequence

**Step 1: Environment Variable Configuration**

Create a `.env` file in the module root (see `.env.example` for the template):

```text
PORT=5003
DATABASE_URL=postgresql://[user]:[password]@[host]:[port]/[database]
JWT_SECRET=[must exactly match Module 01's JWT_SECRET]
```

`JWT_SECRET` must be identical to Module 01's value — this module verifies tokens independently, without calling back to Module 01 at request time.

**Step 2: Dependency Installation**

```bash
npm install
```

**Step 3: Database Schema**

Execute the `user_profiles` table definition (see Section 6) against your PostgreSQL instance before first boot.

**Step 4: Engine Initialization**

```bash
node src/server.js
```

_Expected Output:_ Console confirms the server is listening on port `5003`. The database pool connects lazily on the first query, not at boot.

## 8. API Interface Contract

### 8.1 Public Routes

- **`GET /health`**
  - _Purpose:_ Confirms the service is running and can reach the database.

### 8.2 Self-Service Routes (require `Authorization: Bearer <token>`)

- **`POST /api/profile`**
  - _Purpose:_ Creates a profile for the authenticated user.
  - _Failure Modes:_ `400` (validation failure), `401` (no/invalid token), `409` (profile or username already exists)

- **`GET /api/profile/me`**
  - _Purpose:_ Retrieves the authenticated user's full profile.
  - _Failure Modes:_ `401`, `404` (no profile exists yet)

- **`PATCH /api/profile/me`**
  - _Purpose:_ Partially updates the authenticated user's own profile.
  - _Failure Modes:_ `400`, `401`, `404`, `409` (username conflict)

- **`DELETE /api/profile/me`**
  - _Purpose:_ Deletes the authenticated user's own profile.
  - _Failure Modes:_ `401`, `404`

- **`GET /api/profile/check-username/:username`**
  - _Purpose:_ Checks whether a given username is available.

- **`GET /api/profile/:userId`**
  - _Purpose:_ Retrieves another user's public-safe profile fields only (`display_name`, `username`, `bio`, `avatar_url`, `created_at`).
  - _Failure Modes:_ `401`, `404`

### 8.3 Admin-Only Routes (require `Authorization: Bearer <token>` + `admin` role)

- **`GET /api/profile/admin/:userId`**
  - _Purpose:_ Retrieves any user's full profile.
  - _Failure Modes:_ `401`, `403` (authenticated but not an admin), `404`

- **`PATCH /api/profile/admin/:userId`**
  - _Purpose:_ Updates any user's profile, bypassing the ownership check.
  - _Failure Modes:_ `400`, `401`, `403`, `404`, `409`

- **`DELETE /api/profile/admin/:userId`**
  - _Purpose:_ Deletes any user's profile, bypassing the ownership check.
  - _Failure Modes:_ `401`, `403`, `404`

## 9. Known Limitations & Roadmap

Documented deliberately rather than discovered later:

- **Avatar links are trusted, not verified.** `avatar_url` is accepted as-is from the client; this module does not confirm the file actually exists in Module 03, or that it belongs to the user setting it.
- **Orphaned profiles are possible.** If a user is ever deleted in Module 01, this module has no mechanism to detect or clean up the now-orphaned profile row — the same cross-service tradeoff documented in Module 03.
- **No profile search or listing.** There is currently no way to look up users by partial name or browse a directory of profiles.
- **Public/private field visibility is fixed, not user-configurable.** Every user's public view exposes the same fields; there is no per-user privacy setting yet.
- **Gateway integration pending.** Module 02's reverse proxy does not yet route to this service — clients reach it directly on port `5003` for now.

## 10. Testing Guide: Running the Full Ecosystem

This module depends on Module 01 for token issuance, and optionally on Module 03 for avatar uploads.

**Step 1: Boot the IAM-Engine (Module 01)**

```bash
node server.js
```

_Expected:_ Listening on port `5001`.

**Step 2: Boot the User Profile Engine (Module 04)**

```bash
node src/server.js
```

_Expected:_ Listening on port `5003`.

**Step 3: Obtain a token**

`POST http://localhost:5001/api/auth/login` with valid credentials, and copy the returned `accessToken`.

**Step 4: Exercise the endpoints**

Use Bruno to call the self-service and public routes against `http://localhost:5003`, attaching `Authorization: Bearer <accessToken>` to each request. Admin routes require a token belonging to a user whose `role` is `admin`.
