# OfferTrust — Database Design

**Status:** Design only. No migrations until implementation is approved.  
**Engine:** PostgreSQL  
**Access:** SQLAlchemy ORM, Alembic migrations  
**Keys:** UUID primary keys (`gen_random_uuid()`), `timestamptz` in UTC

This schema supports the rules in `PROJECT_ARCHITECTURE.md`. Restricted compensation lives in its own table so ordinary offer queries cannot accidentally select it. Blacklist rows reference a substantiated fraud case. Audit rows are insert-only.

---

## 1. Conventions

- Table names are plural snake_case.
- Every table has `id UUID PRIMARY KEY` unless noted as a pure join with a composite key.
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- Mutable business tables also have `updated_at`, set in the application (or a trigger later).
- Status columns are PostgreSQL enums or `TEXT` with a check constraint. Prefer `TEXT` + check in the hackathon so adding a status does not require an enum migration dance. The allowed values below are the contract.
- Soft delete is not global. Offers use status. Consent uses `revoked_at`. Blacklist uses `lifted_at`. Audit is never deleted by the app.
- Foreign keys are `ON DELETE RESTRICT` for evidence, offers, cases, and audit actors. User-facing cleanup is a workflow, not a cascade that destroys an investigation.

---

## 2. Entity overview

```text
users ─────────────┬──────────── user_profiles
                   ├──────────── refresh_tokens
                   ├──────────── company_memberships ──── companies
                   ├──────────── consent_grants (as subject)
                   ├──────────── fraud_reports (as reporter)
                   └──────────── audit_events (as actor)

companies ─────────┬──────────── company_memberships
                   └──────────── offers

offers ────────────┬──────────── offer_documents
                   ├──────────── offer_extractions
                   ├──────────── verification_signals
                   ├──────────── verification_decisions
                   ├──────────── compensation_records   (restricted)
                   └──────────── consent_grants (optional offer scope)

fraud_reports ─────┬──────────── fraud_evidence
                   └──────────── fraud_cases ─────────── case_notes
                                              └────────── blacklist_entries
                                                           └── blacklist_appeals
```

---

## 3. Identity and tenancy

### 3.1 `users`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| email | CITEXT UNIQUE NOT NULL | login id |
| password_hash | TEXT NOT NULL | adaptive hash (Argon2 or bcrypt). Never reversible |
| role | TEXT NOT NULL | `candidate`, `hr`, `company_admin`, `administrator` |
| status | TEXT NOT NULL | `active`, `pending`, `suspended` |
| created_at | TIMESTAMPTZ | |
| updated_at | TIMESTAMPTZ | |

Check: `role` in the four values. `status` in the three values.

`suspended` blocks login. Only an administrator sets it, usually because a blacklist entry of type `user_account` was created. The blacklist row is the reason; `users.status` is the enforcement flag.

Seeded administrators may start as `active`. Self-registered `hr` and `company_admin` users stay `pending` until a company membership is approved. Candidates may be `active` at registration for the hackathon. Email verification is a later column (`email_verified_at`) and is **not** added until that feature is real.

### 3.2 `user_profiles`

| Column | Type | Notes |
| --- | --- | --- |
| user_id | UUID PK FK → users.id | |
| display_name | TEXT NOT NULL | |
| phone | TEXT NULL | optional, private |

No résumé blob. No date of birth. Collect the minimum.

### 3.3 `refresh_tokens`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| user_id | UUID FK → users.id NOT NULL | |
| token_hash | TEXT NOT NULL UNIQUE | SHA-256 of the secret |
| expires_at | TIMESTAMPTZ NOT NULL | |
| revoked_at | TIMESTAMPTZ NULL | |
| replaced_by | UUID NULL FK → refresh_tokens.id | rotation chain |
| created_at | TIMESTAMPTZ | |
| user_agent | TEXT NULL | truncated |
| ip_address | INET NULL | |

Index: `(user_id, revoked_at)`.

### 3.4 `companies`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| legal_name | TEXT NOT NULL | |
| display_name | TEXT NOT NULL | |
| email_domain | CITEXT NOT NULL | e.g. `acme.com` |
| status | TEXT NOT NULL | `pending`, `approved`, `rejected`, `suspended` |
| created_by | UUID FK → users.id NOT NULL | |
| reviewed_by | UUID NULL FK → users.id | |
| review_note | TEXT NULL | |
| created_at / updated_at | TIMESTAMPTZ | |

Unique: `email_domain` among rows that are not `rejected`. A rejected application may be retried with a new row or by editing while `pending`. v1 uses one row per domain and moves status. Partial unique index:

```sql
CREATE UNIQUE INDEX uq_companies_live_domain
  ON companies (email_domain)
  WHERE status <> 'rejected';
```

HR users must register with an email in `email_domain` before a membership can be approved. Free-mail domains cannot be company domains (application-level denylist).

### 3.5 `company_memberships`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| company_id | UUID FK → companies.id NOT NULL | |
| user_id | UUID FK → users.id NOT NULL | |
| member_role | TEXT NOT NULL | `hr`, `company_admin` |
| status | TEXT NOT NULL | `pending`, `active`, `revoked` |
| created_at / updated_at | TIMESTAMPTZ | |

Unique: `(company_id, user_id)`.

Hackathon rule: a non-admin user has at most one `active` membership. Enforce in the service. A partial unique index on `user_id` where `status = 'active'` matches that rule for `hr` and `company_admin`.

---

## 4. Offers and documents

### 4.1 `offer_documents`

Immutable file metadata. One row per stored object.

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| storage_key | TEXT NOT NULL UNIQUE | unguessable key |
| original_filename | TEXT NOT NULL | display only, sanitized |
| content_type | TEXT NOT NULL | sniffed type |
| byte_size | BIGINT NOT NULL | |
| sha256 | CHAR(64) NOT NULL | hex digest |
| uploaded_by | UUID FK → users.id NOT NULL | |
| malware_scan_status | TEXT NOT NULL | `not_configured`, `pending`, `clean`, `infected` |
| created_at | TIMESTAMPTZ | |

Index: `sha256` for exact-duplicate lookup.

No update of `sha256` or `storage_key` after insert. A new file is a new row.

### 4.2 `offers`

The business record. Safe columns only. No salary columns.

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| document_id | UUID FK → offer_documents.id NOT NULL | |
| source | TEXT NOT NULL | `candidate_upload`, `company_issue` |
| owner_user_id | UUID FK → users.id NOT NULL | candidate who the offer is about, when known |
| company_id | UUID NULL FK → companies.id | null until matched or declared |
| declared_company_name | TEXT NOT NULL | as entered by uploader |
| declared_candidate_name | TEXT NOT NULL | |
| role_title | TEXT NOT NULL | |
| issued_on | DATE NULL | |
| status | TEXT NOT NULL | see state list |
| open_report | BOOLEAN NOT NULL DEFAULT false | admin flag, not a public accusation |
| created_at / updated_at | TIMESTAMPTZ | |

Status values:

`uploaded`, `extracting`, `extract_failed`, `signals_ready`, `pending_review`, `pending_issuer`, `verified`, `rejected`, `duplicate_flagged`

Index: `(owner_user_id, created_at DESC)`, `(company_id, created_at DESC)`, `(status)`.

`owner_user_id` for a company-issued offer is the candidate if their account was linked, otherwise the issuing HR user is **not** stored here as owner. The issuer is on `offer_issuances`. If the candidate has no account yet, `owner_user_id` is null and a claim token flow is a later phase. v1 requires the candidate to exist for candidate uploads, and allows `owner_user_id` null for company-issued offers until the candidate claims them. Company users can still see offers their company issued.

Adjust: `owner_user_id` is **NULLABLE**. Candidate uploads require it non-null (service check). Company issues may leave it null.

### 4.3 `offer_issuances`

Who issued a company-side offer. Separate from the candidate owner so queries stay clear.

| Column | Type | Notes |
| --- | --- | --- |
| offer_id | UUID PK FK → offers.id | |
| issued_by | UUID FK → users.id NOT NULL | HR or company admin |
| company_id | UUID FK → companies.id NOT NULL | must match offers.company_id |
| created_at | TIMESTAMPTZ | |

Present only when `offers.source = company_issue`.

### 4.4 `offer_extractions`

Latest successful or failed extraction. History of retries can be additional rows; readers use the newest.

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| offer_id | UUID FK → offers.id NOT NULL | |
| text_source | TEXT NOT NULL | `embedded`, `ocr`, `none` |
| raw_text | TEXT NULL | sensitive. Not returned by list APIs |
| ocr_confidence | NUMERIC(5,4) NULL | average page confidence, 0–1 |
| extracted_fields | JSONB NOT NULL DEFAULT '{}' | non-compensation labels only |
| missing_fields | JSONB NOT NULL DEFAULT '[]' | |
| error_code | TEXT NULL | |
| created_at | TIMESTAMPTZ | |

Compensation keys are **rejected** by the service if placed in `extracted_fields`. Parsed pay data goes to `compensation_records` only.

Index: `(offer_id, created_at DESC)`.

### 4.5 `compensation_records`

Restricted. One current row per offer. Application role used by the API may select this table only inside the consent service.

| Column | Type | Notes |
| --- | --- | --- |
| offer_id | UUID PK FK → offers.id | |
| currency | CHAR(3) NULL | ISO 4217 |
| base_amount | NUMERIC(14,2) NULL | |
| bonus_amount | NUMERIC(14,2) NULL | |
| equity_note | TEXT NULL | free text, still restricted |
| period | TEXT NULL | `annual`, `monthly` |
| source | TEXT NOT NULL | `uploader_declared`, `extracted` |
| updated_at | TIMESTAMPTZ | |

Absence of a row means unknown, not zero.

### 4.6 `verification_signals`

Machine output. Immutable per run.

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| offer_id | UUID FK → offers.id NOT NULL | |
| exact_hash_matches | JSONB NOT NULL DEFAULT '[]' | offer ids |
| similarity_matches | JSONB NOT NULL DEFAULT '[]' | `{offer_id, score}` |
| issuer_confirmed | BOOLEAN NOT NULL | |
| reasons | JSONB NOT NULL DEFAULT '[]' | stable codes |
| pipeline_version | TEXT NOT NULL | e.g. `v1` |
| created_at | TIMESTAMPTZ | |

### 4.7 `verification_decisions`

Human or rule outcome. Append-only so a later rejection does not erase a prior verify.

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| offer_id | UUID FK → offers.id NOT NULL | |
| decision | TEXT NOT NULL | `verify`, `reject`, `mark_duplicate`, `await_issuer` |
| actor_user_id | UUID NULL FK → users.id | null when the rule engine auto-advanced without calling the offer verified |
| actor_kind | TEXT NOT NULL | `rules`, `administrator` |
| note | TEXT NULL | |
| canonical_offer_id | UUID NULL FK → offers.id | when marking duplicate |
| created_at | TIMESTAMPTZ | |

Rules may set `pending_review` by writing `actor_kind=rules` and a non-verify decision record of type `await_issuer`, or simply by updating `offers.status` and storing reasons on the signal. To keep one story: **only humans insert `verification_decisions`.** Automatic transitions update `offers.status` and `verification_signals` only. That keeps “decided by a person” unambiguous.

### 4.8 `issuer_confirmations`

Candidate-uploaded offer confirmed by the company.

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| offer_id | UUID FK → offers.id NOT NULL | |
| company_id | UUID FK → companies.id NOT NULL | |
| confirmed_by | UUID FK → users.id NOT NULL | |
| result | TEXT NOT NULL | `confirmed`, `denied` |
| note | TEXT NULL | |
| created_at | TIMESTAMPTZ | |

A `confirmed` row is required before a candidate-uploaded offer can become `verified` without an administrator `verify` decision.

---

## 5. Consent

### 5.1 `consent_grants`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| subject_user_id | UUID FK → users.id NOT NULL | candidate |
| grantee_company_id | UUID NULL FK → companies.id | |
| grantee_user_id | UUID NULL FK → users.id | optional narrower grantee |
| offer_id | UUID NULL FK → offers.id | null means all of the subject’s offers |
| purpose | TEXT NOT NULL | `compensation_benchmark`, `offer_confirmation` |
| field_scope | JSONB NOT NULL | array of allowed field names |
| expires_at | TIMESTAMPTZ NOT NULL | required. No perpetual grants in v1 |
| revoked_at | TIMESTAMPTZ NULL | |
| created_at | TIMESTAMPTZ | |

Check: at least one of `grantee_company_id`, `grantee_user_id` is non-null.

Allowed field names: `currency`, `base_amount`, `bonus_amount`, `equity_note`, `period`.

Index: `(subject_user_id, revoked_at)`, `(grantee_company_id)`.

Evaluation:

```text
revoked_at IS NULL
AND expires_at > now()
AND purpose matches the request
AND field is in field_scope
AND (offer_id IS NULL OR offer_id = requested offer)
AND grantee matches caller’s company or user id
```

Fraud-investigation access does **not** use this table. It uses case scope so a candidate cannot be required to consent to an investigation of their own document, and so investigators cannot reuse a benchmark grant as an excuse.

---

## 6. Fraud and blacklist

### 6.1 `fraud_reports`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| reporter_id | UUID FK → users.id NOT NULL | |
| target_type | TEXT NOT NULL | `offer`, `company`, `user`, `document_hash` |
| target_id | TEXT NOT NULL | UUID or 64-char hash, stored as text |
| category | TEXT NOT NULL | `forged_document`, `impersonated_company`, `duplicate_abuse`, `other` |
| narrative | TEXT NOT NULL | |
| status | TEXT NOT NULL | `submitted`, `linked`, `closed` |
| created_at | TIMESTAMPTZ | |

`linked` means a case references it. The case holds the investigative status. Reporters are not given a richer status than submitted / under review / closed, mapped in the API from report + case.

### 6.2 `fraud_evidence`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| report_id | UUID FK → fraud_reports.id NOT NULL | |
| document_id | UUID FK → offer_documents.id NOT NULL | reuse the same file table |
| description | TEXT NULL | |
| created_at | TIMESTAMPTZ | |

### 6.3 `fraud_cases`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| status | TEXT NOT NULL | `triaged`, `under_review`, `substantiated`, `dismissed`, `insufficient_evidence` |
| assigned_to | UUID NULL FK → users.id | administrator |
| finding | TEXT NULL | required when leaving `under_review` |
| opened_by | UUID FK → users.id NOT NULL | |
| created_at / updated_at | TIMESTAMPTZ | |

### 6.4 `fraud_case_reports`

| Column | Type | Notes |
| --- | --- | --- |
| case_id | UUID FK → fraud_cases.id | |
| report_id | UUID FK → fraud_reports.id | |
| PRIMARY KEY (case_id, report_id) | | |

### 6.5 `case_notes`

Administrator notes. Not visible to reporter or subject.

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| case_id | UUID FK → fraud_cases.id NOT NULL | |
| author_id | UUID FK → users.id NOT NULL | |
| body | TEXT NOT NULL | |
| created_at | TIMESTAMPTZ | |

### 6.6 `case_subject_responses`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| case_id | UUID FK → fraud_cases.id NOT NULL | |
| author_id | UUID FK → users.id NOT NULL | the subject |
| body | TEXT NOT NULL | |
| created_at | TIMESTAMPTZ | |

### 6.7 `blacklist_entries`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| case_id | UUID FK → fraud_cases.id NOT NULL | must be substantiated at insert time |
| subject_type | TEXT NOT NULL | `document_hash`, `company`, `user_account`, `email_domain` |
| subject_ref | TEXT NOT NULL | hash, uuid, or domain |
| reason_code | TEXT NOT NULL | |
| finding | TEXT NOT NULL | short public-safe text for orgs; no extra PII |
| domain_scope_ack | BOOLEAN NOT NULL DEFAULT false | required true for `email_domain` |
| created_by | UUID FK → users.id NOT NULL | administrator |
| created_at | TIMESTAMPTZ | |
| lifted_at | TIMESTAMPTZ NULL | |
| lifted_by | UUID NULL FK → users.id | |
| lift_reason | TEXT NULL | |

Service constraints (also asserted in tests):

- `fraud_cases.status` is `substantiated`.
- `created_by.role` is `administrator`.
- For `email_domain`, `domain_scope_ack` is true and the domain is not on the public-mailbox denylist.
- Active means `lifted_at IS NULL`.

Index: `(subject_type, subject_ref)` where `lifted_at IS NULL`.

### 6.8 `blacklist_appeals`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| entry_id | UUID FK → blacklist_entries.id NOT NULL | |
| appellant_id | UUID FK → users.id NOT NULL | |
| statement | TEXT NOT NULL | |
| status | TEXT NOT NULL | `open`, `accepted`, `denied` |
| decided_by | UUID NULL FK → users.id | |
| decision_note | TEXT NULL | |
| created_at / updated_at | TIMESTAMPTZ | |

Accepting an appeal sets the entry’s `lifted_at` in the same transaction.

---

## 7. Audit

### 7.1 `audit_events`

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| actor_user_id | UUID NULL FK → users.id | null for failed login with unknown user |
| action | TEXT NOT NULL | stable verb, e.g. `offer.download` |
| resource_type | TEXT NOT NULL | |
| resource_id | TEXT NULL | |
| outcome | TEXT NOT NULL | `allow`, `deny` |
| case_id | UUID NULL | when the read is case-scoped |
| metadata | JSONB NOT NULL DEFAULT '{}' | ids and codes only |
| ip_address | INET NULL | |
| created_at | TIMESTAMPTZ NOT NULL DEFAULT now() | |

No `updated_at`. Grants for the app role: `INSERT`, `SELECT` for administrators. No `UPDATE`, no `DELETE`.

Partitioning by month is unnecessary for a hackathon. The table is still designed so a future partition on `created_at` does not require a new shape.

---

## 8. Transparency

No separate fact table in v1. Aggregates are SQL views or queries over `offers.status`, `fraud_cases.status`, and active `blacklist_entries`.

Do not create a materialized salary rollup.

Example view (conceptual):

```sql
CREATE VIEW transparency_offer_counts AS
SELECT status, COUNT(*) AS offer_count
FROM offers
GROUP BY status;
```

Company names of **suspended** companies may be listed from `companies` where `status = suspended`. That query is explicit in the transparency service. It does not join to users or compensation.

---

## 9. Relationship rules (cardinality)

| From | To | Cardinality |
| --- | --- | --- |
| user | profile | 1:1 |
| user | refresh tokens | 1:N |
| company | memberships | 1:N |
| user | active membership | 0:1 in v1 |
| offer | document | N:1 (a document could theoretically back one offer in v1; service enforces 1:1) |
| offer | extractions | 1:N |
| offer | signals | 1:N |
| offer | decisions | 1:N |
| offer | compensation | 1:0..1 |
| offer | issuance | 1:0..1 |
| candidate | consent grants | 1:N |
| report | evidence | 1:N |
| case | reports | N:M |
| case | blacklist entries | 1:N |
| blacklist entry | appeals | 1:N |

v1 service rule: one `offer_documents` row is referenced by at most one `offers` row. Evidence documents are not offers. Enforce with a unique constraint on `offers.document_id`.

---

## 10. Sensitive data map

| Data | Table | Who can read |
| --- | --- | --- |
| Password hash | users | nobody via API |
| Refresh hash | refresh_tokens | nobody via API |
| Phone | user_profiles | the user, administrators in a case |
| Document bytes | object storage | policy-checked download |
| Extracted full text | offer_extractions.raw_text | owner, issuing company members, case-scoped admin |
| Compensation | compensation_records | subject, active consent grantee, case-scoped admin |
| Case notes | case_notes | administrators |
| Audit metadata | audit_events | administrators |

Serializers for offer detail must not join `compensation_records` unless the consent service returns an allow-list of fields.

---

## 11. Index and integrity summary

- Unique email, unique refresh token hash, unique storage key, unique `offers.document_id`.
- Partial unique company domain.
- Partial unique active membership per user.
- Hash index for duplicate detection.
- Consent lookup index for grantee + subject.
- Active blacklist lookup index.
- All status columns have check constraints matching this document.

---

## 12. Migration order (when implementation starts)

1. `users`, `user_profiles`
2. `refresh_tokens`
3. `companies`, `company_memberships`
4. `offer_documents`, `offers`, `offer_issuances`
5. `offer_extractions`, `compensation_records`
6. `verification_signals`, `verification_decisions`, `issuer_confirmations`
7. `consent_grants`
8. `fraud_reports`, `fraud_evidence`, `fraud_cases`, `fraud_case_reports`, `case_notes`, `case_subject_responses`
9. `blacklist_entries`, `blacklist_appeals`
10. `audit_events`
11. transparency view

Each step is one Alembic revision. No seed of fake offers that claim to be verified.
