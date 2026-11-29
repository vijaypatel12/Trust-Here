# OfferTrust — API Design

**Status:** Design only. Routes are not implemented.  
**Style:** JSON REST over HTTPS  
**Base path:** `/api/v1`  
**Auth:** Bearer access JWT on protected routes. Refresh token in an `HttpOnly` cookie named `refresh_token`.

This document lists modules, resources, and authorization. Request bodies stay small. File bytes travel as `multipart/form-data` on the upload routes only.

---

## 1. Conventions

### 1.1 Success

- `200` read or update
- `201` create, with `Location` when a new resource id exists
- `204` logout, revoke, and other empty successes

Single resource:

```json
{ "data": { } }
```

List:

```json
{
  "data": [],
  "page": { "next_cursor": null }
}
```

### 1.2 Errors

```json
{
  "error": {
    "code": "consent_required",
    "message": "You do not have access to those fields.",
    "details": {}
  }
}
```

| HTTP | When |
| --- | --- |
| 400 | malformed JSON or missing multipart |
| 401 | missing or expired access token |
| 403 | authenticated but not allowed |
| 404 | missing, or exists outside the caller’s tenant |
| 409 | illegal state transition or duplicate conflict |
| 413 | file too large |
| 415 | file type not allowed |
| 422 | schema valid JSON but business validation failed |
| 429 | rate limit |

Cross-tenant offer, consent, and case ids return **404**, not 403, so callers cannot discover records by guessing ids. Platform administrators are the exception: they receive 403 only when the record exists and their case scope does not include it. If it does not exist, 404.

### 1.3 Auth header

```http
Authorization: Bearer <access-token>
```

Public routes: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`.

### 1.4 Idempotency

`POST /offers` and `POST /fraud-reports` accept `Idempotency-Key`. The server stores the key with the user id for 24 hours and replays the same response.

### 1.5 Pagination

`GET` collections accept `cursor` and `limit` (default 20, max 100).

---

## 2. Module: identity

Prefix: `/api/v1/auth`, `/api/v1/me`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Create candidate, or HR / company admin in `pending` |
| POST | `/auth/login` | Public | Access token + refresh cookie |
| POST | `/auth/refresh` | Cookie | Rotate refresh, issue access token |
| POST | `/auth/logout` | Cookie or Bearer | Revoke refresh |
| GET | `/me` | Any active user | Profile shell |
| PATCH | `/me` | Any active user | Update `display_name`, `phone` |

### 2.1 Register body

```json
{
  "email": "ada@acme.com",
  "password": "string",
  "role": "candidate",
  "display_name": "Ada",
  "company_legal_name": null,
  "company_domain": null
}
```

- `candidate`: no company fields. User status `active`.
- `hr` or `company_admin`: require `company_legal_name` and `company_domain`. Email must be on that domain. Creates or joins a `pending` company and a `pending` membership. Does not approve itself.
- `administrator`: rejected on this route. Admins are seeded.

Password rules: minimum 12 characters. The API never returns the hash.

### 2.2 Login response

```json
{
  "data": {
    "access_token": "jwt",
    "expires_in": 900,
    "user": {
      "id": "uuid",
      "email": "ada@acme.com",
      "role": "hr",
      "status": "pending",
      "company_id": "uuid"
    }
  }
}
```

Suspended users receive `403` with `code=account_suspended`.

### 2.3 Me response

Omits phone unless the caller is reading themselves (they are). Other users have no `/users/{id}` public profile route in v1.

---

## 3. Module: companies

Prefix: `/api/v1/companies`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/companies/mine` | HR or company admin | Own company and membership status |
| GET | `/companies` | Administrator | Review queue. Filter `status` |
| POST | `/companies/{id}/decision` | Administrator | `approved` or `rejected` |
| GET | `/companies/{id}/members` | Company admin of that company, or administrator | Roster |
| POST | `/companies/{id}/members/{userId}/decision` | Company admin or administrator | Activate or revoke membership |

Decision body:

```json
{ "status": "approved", "note": "Domain matches public site." }
```

Approving a company does not verify historical offers. It only allows future issuer actions.

There is no public unauthenticated company directory in v1, to avoid turning the portal into a scrapeable HR list. Candidates see a company name on offers they already hold.

---

## 4. Module: offers

Prefix: `/api/v1/offers`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/offers` | Candidate, HR, company admin | Upload and create |
| GET | `/offers` | Authenticated | List within policy |
| GET | `/offers/{id}` | Policy | Shell, plus restricted fields if allowed |
| GET | `/offers/{id}/document` | Policy | Download original |
| POST | `/offers/{id}/issuer-confirmation` | HR or company admin of the declared company | Confirm or deny a candidate upload |
| POST | `/offers/{id}/retry-extraction` | Owner or issuer | Re-queue if `extract_failed` |

### 4.1 Create

`multipart/form-data`:

| Part | Required | Notes |
| --- | --- | --- |
| file | yes | PDF, PNG, or JPEG. Max 10 MB |
| source | yes | `candidate_upload` or `company_issue` |
| declared_company_name | yes | |
| declared_candidate_name | yes | |
| role_title | yes | |
| issued_on | no | `YYYY-MM-DD` |
| company_id | for company_issue | must be the caller’s approved company |
| owner_user_id | no | company issue may omit |
| currency, base_amount, bonus_amount, equity_note, period | no | stored in `compensation_records`, not in the offer shell |

Role checks:

- Candidate may only send `candidate_upload` and becomes `owner_user_id`.
- HR and company admin may only send `company_issue` for their active membership’s approved company.
- Pending membership receives `403` with `code=membership_pending`.

Response `202` if the job was queued (processing is asynchronous), body:

```json
{
  "data": {
    "id": "uuid",
    "status": "uploaded",
    "malware_scan_status": "not_configured"
  }
}
```

`202` is used instead of `201` so clients do not treat acceptance as verification.

### 4.2 List filters

| Caller | Sees |
| --- | --- |
| Candidate | offers where `owner_user_id` is self |
| HR / company admin | offers issued by their company, plus candidate uploads naming their `company_id` that are `pending_issuer` or already confirmed |
| Administrator | not this list. Use the review queue. Prevents browsing all candidates. |

Query: `status`, `cursor`, `limit`.

List items are the shell only:

```json
{
  "id": "uuid",
  "source": "company_issue",
  "declared_company_name": "Acme",
  "role_title": "Analyst",
  "status": "pending_review",
  "issued_on": "2026-11-01",
  "created_at": "2026-11-29T04:00:00Z"
}
```

Candidate name is included for the candidate and for the issuing company. It is omitted from any future shared view.

### 4.3 Detail

Shell fields plus:

- `verification_reasons`: array of codes from the latest signal
- `duplicate_of`: offer id if the caller may see that offer, else the boolean `duplicate_suspected`
- `compensation`: object present only when the consent service allows at least one field. Omitted entirely otherwise. Never `null` filled with hidden numbers.

### 4.4 Download

`GET /offers/{id}/document` checks the same shell policy, writes `audit_events.action = offer.download`, and streams the file with `Content-Disposition: attachment`. No permanent signed URL in v1.

### 4.5 Issuer confirmation

```json
{ "result": "confirmed", "note": "Matches the letter we sent." }
```

Allowed when offer `source` is `candidate_upload`, caller’s company matches `company_id` or the declared domain after an approved company claims it, and membership is `active`.

`denied` moves the offer to `rejected` only if an administrator has not already verified it. If the company denies and there is no admin verify decision, status becomes `rejected`.

---

## 5. Module: verification

Prefix: `/api/v1/verification`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/verification/offers/{id}` | Owner, issuer, or administrator | Status and signal summary |
| GET | `/verification/queue` | Administrator | `pending_review` and `extract_failed` counts plus page |
| POST | `/verification/offers/{id}/decision` | Administrator | Human decision |

Decision body:

```json
{
  "decision": "verify",
  "note": "Issuer confirmed and hash is unique.",
  "canonical_offer_id": null
}
```

`decision`: `verify`, `reject`, `mark_duplicate`, `await_issuer`.

Service checks §9.1 of the architecture before accepting `verify`. If checks fail, `409` with `code=verify_preconditions_failed` and `details.missing` listing codes such as `issuer_not_confirmed` or `near_duplicate_unreviewed`. `mark_duplicate` requires `canonical_offer_id`.

Signal summary returned to non-admins:

```json
{
  "status": "pending_review",
  "text_source": "embedded",
  "reasons": ["near_duplicate"],
  "issuer_confirmed": false
}
```

Similarity scores and matched offer ids are administrator-only, so candidates cannot mine other people’s offers through match lists. The owner sees `near_duplicate` as a reason code without the other document.

---

## 6. Module: consent

Prefix: `/api/v1/consents`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/consents` | Candidate | Grant |
| GET | `/consents` | Candidate | Own grants, including revoked |
| POST | `/consents/{id}/revoke` | Subject | Set `revoked_at` |
| GET | `/consents/received` | HR or company admin | Active grants where their company is grantee. No field values, only scope |

Create body:

```json
{
  "grantee_company_id": "uuid",
  "grantee_user_id": null,
  "offer_id": "uuid",
  "purpose": "compensation_benchmark",
  "field_scope": ["currency", "base_amount"],
  "expires_at": "2026-12-31T00:00:00Z"
}
```

Validation:

- Caller is the offer owner when `offer_id` is set.
- `expires_at` is in the future and no more than 365 days out.
- `field_scope` is a non-empty subset of the allowed names.
- Grantee company exists and is `approved`.

Revoke response `204`. Subsequent offer detail calls omit compensation on the next read. Already-downloaded files are outside this control; the API does not embed compensation inside the original PDF rewrite. The letter file itself may already show pay. Download of the original remains limited to people who may see the offer shell (owner and issuing company). Consent governs the **structured** compensation record, which is what benchmarking would use. Document this limitation in the UI copy so candidates are not told that revoking consent redacts the PDF.

---

## 7. Module: transparency

Prefix: `/api/v1/transparency`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/transparency/summary` | Any active user | Aggregates |
| GET | `/transparency/suspended-companies` | Any active user | Organization names only |

Summary shape:

```json
{
  "data": {
    "offers_by_status": { "verified": 0, "pending_review": 0 },
    "cases_by_status": { "under_review": 0, "substantiated": 0 },
    "active_blacklist": {
      "document_hash": 0,
      "company": 0,
      "user_account": 0,
      "email_domain": 0
    }
  }
}
```

No query parameters for company, user, or salary. If a filter would identify a person, it does not exist.

Suspended company item: `company_id`, `display_name`, `suspended_at`. No member list.

---

## 8. Module: fraud

Prefix: `/api/v1/fraud-reports`, `/api/v1/fraud-cases`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/fraud-reports` | Any active user | File a report |
| GET | `/fraud-reports/mine` | Reporter | Own reports, coarse status |
| POST | `/fraud-reports/{id}/evidence` | Reporter, while `submitted` | Attach a document |
| GET | `/fraud-cases` | Administrator | Queue |
| POST | `/fraud-cases` | Administrator | Open a case from report ids |
| GET | `/fraud-cases/{id}` | Administrator | Full case |
| POST | `/fraud-cases/{id}/notes` | Administrator | Private note |
| POST | `/fraud-cases/{id}/transition` | Administrator | Move status |
| POST | `/fraud-cases/{id}/response` | The subject user, if they have an account and the case names them | One response |

Create report:

```json
{
  "target_type": "offer",
  "target_id": "uuid",
  "category": "forged_document",
  "narrative": "The seal does not match the letter I received."
}
```

The service checks the reporter is allowed to know the target (they can open the offer, or they are reporting a company they can name by id from their own offer). Random id probing returns 404.

Reporter list item:

```json
{
  "id": "uuid",
  "category": "forged_document",
  "status": "under_review",
  "created_at": "2026-11-29T04:00:00Z"
}
```

`under_review` is derived when a linked case is `triaged` or `under_review`. `closed` when the case is `substantiated`, `dismissed`, or `insufficient_evidence`. Outcome code is included (`substantiated` or `not_substantiated`) without the finding text, so private notes stay private.

Transition body:

```json
{
  "status": "substantiated",
  "finding": "Document hash matched a letter the company denied issuing."
}
```

`finding` required for any terminal status. Transition to `substantiated` does **not** create a blacklist entry.

Setting `offers.open_report = true` happens when a case moves to `under_review` for an offer target, and clears when the case reaches a terminal state without substantiation. Substantiation leaves a case record; the offer status changes only if a reviewer separately rejects it.

---

## 9. Module: blacklist

Prefix: `/api/v1/blacklist`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/blacklist` | Administrator | Create from a substantiated case |
| GET | `/blacklist` | Administrator | Full entries |
| POST | `/blacklist/{id}/lift` | Administrator | Lift with reason |
| POST | `/blacklist/{id}/appeals` | The affected user, or a company admin of an affected company | File appeal |
| POST | `/blacklist/appeals/{id}/decision` | Administrator | Accept or deny |

Create body:

```json
{
  "case_id": "uuid",
  "subject_type": "document_hash",
  "subject_ref": "64 hex chars",
  "reason_code": "forged_document",
  "finding": "Reused offer PDF with altered addressee.",
  "domain_scope_ack": false
}
```

Failures:

| Code | HTTP | Meaning |
| --- | --- | --- |
| `case_not_substantiated` | 409 | Case is not in the required status |
| `subject_mismatch` | 422 | `subject_ref` is not the case target |
| `public_mailbox_domain` | 422 | Domain is on the denylist |
| `domain_ack_required` | 422 | `email_domain` without acknowledgement |

Lift body: `{ "lift_reason": "Appeal accepted. Issuer confirmed the original." }`

There is no public `GET /blacklist` of people. Organization suspensions are served only by the transparency route in §7.

---

## 10. Module: admin

Prefix: `/api/v1/admin`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/admin/audit-events` | Administrator | Filter by `action`, `resource_id`, `actor_user_id`, cursor |
| POST | `/admin/users/{id}/status` | Administrator | `active` or `suspended` |

Suspending a user without a blacklist entry is allowed for credential abuse (`reason_code` required) and writes an audit event. It is not a blacklist. The UI must label it “account suspension”, not “blacklist”.

Blacklist of type `user_account` also sets `users.status = suspended` and revokes refresh tokens in the same transaction.

Audit query results exclude nothing an admin can already open, but metadata must still follow the redaction rules. The route is rate-limited and audited as `audit.read`.

---

## 11. Authorization matrix by route group

| Route group | candidate | hr | company_admin | administrator |
| --- | --- | --- | --- | --- |
| auth, me | yes | yes | yes | yes |
| company decision | | | members of own company | all companies |
| offer upload | self | own company issue | own company issue | no |
| offer list | own | own company | own company | no (use queue) |
| verification decision | | | | yes |
| issuer confirmation | | own company | own company | |
| consent create / revoke | own | | | |
| consents received | | own company | own company | |
| transparency | yes | yes | yes | yes |
| fraud report | yes | yes | yes | yes |
| fraud case | | | | yes |
| blacklist write | | | | yes |
| audit read | | | | yes |

Empty cell means no.

---

## 12. Stable reason and error codes

Verification reason codes (non-exhaustive, extend by adding a string, never by overloading):

- `hash_recorded`
- `exact_duplicate`
- `near_duplicate`
- `extraction_incomplete`
- `ocr_low_confidence`
- `issuer_not_confirmed`
- `issuer_confirmed`
- `issuer_denied`
- `malware_scan_not_configured`
- `malware_infected`
- `hash_blacklisted`

Error codes used above are part of the contract: `consent_required`, `membership_pending`, `account_suspended`, `verify_preconditions_failed`, `case_not_substantiated`, `subject_mismatch`, `public_mailbox_domain`, `domain_ack_required`.

---

## 13. Worker boundary

The HTTP process commits the offer, then enqueues `{ "job": "verify_offer", "offer_id": "uuid" }`.

The worker:

1. Sets status `extracting` if current status is `uploaded`.
2. Loads bytes via the storage port.
3. Recomputes SHA-256. On mismatch, status `rejected`, reason `hash_mismatch`, stop.
4. Runs PyMuPDF, then EasyOCR only if needed.
5. Writes `offer_extractions` and, if pay fields were parsed, `compensation_records` with `source=extracted`.
6. Runs duplicate and similarity queries.
7. Writes `verification_signals`.
8. Sets status to `pending_issuer`, `pending_review`, `duplicate_flagged`, or leaves a company-issued offer eligible for rule-based `verified` only when architecture §9.1 is fully satisfied.

The worker never inserts `blacklist_entries` and never sets `users.status`.

Job failures set `extract_failed` with `error_code` and do not throw away the file.

---

## 14. Out of band (not in v1 API)

- Password reset endpoints
- Email verification endpoints
- Webhooks
- Bulk CSV import of offers
- Public unauthenticated verification widget
- Salary benchmark computation endpoint

Adding them requires an update to this document and to the privacy rules before code.
