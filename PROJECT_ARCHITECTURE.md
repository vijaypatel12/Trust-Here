# OfferTrust — Application Architecture

**Project:** OfferTrust — A Transparent and Verified Recruitment Offer Portal  
**Status:** Architecture proposal (no implementation)  
**Audience:** Hackathon team, reviewers, future contributors

This document is the system design. It does not authorize building features that are not specified here, and it does not treat machine extraction as proof that an offer is genuine.

---

## 1. Problem and design intent

Recruitment offer letters are easy to forge, reuse, or misrepresent. Candidates need a place to store their own offers. HR and companies need a way to issue or confirm offers they actually sent. Administrators need an evidence trail before anyone is labeled fraudulent or blacklisted.

OfferTrust is a **multi-tenant document and consent system** with a **verification pipeline** and an **admin-gated fraud process**.

Design rules that override convenience:

1. **The server decides access.** The browser never grants a role, a verification result, or a blacklist decision.
2. **Compensation is private by default.** Salary, bonus, equity, and similar fields are not part of the public offer record. They are released only under an active consent grant.
3. **Verification is evidence, not a verdict from a model.** Hashing, text extraction, duplicate similarity, and issuer checks produce signals. A human review step is required when signals conflict or confidence is low.
4. **Blacklist entries exist only after an administrator decision** tied to a substantiated fraud case. A report alone never blacklists a person, company, domain, or document.
5. **Every sensitive read and write is audited.** Audit rows are append-only.
6. **No fake success paths.** If OCR fails, the issuer is unverified, or a reviewer has not acted, the offer stays in an honest non-verified state.

---

## 2. Quality goals

| Goal | What it means in this system |
| --- | --- |
| Security | JWT access tokens, refresh rotation, RBAC on every route, private file storage, hashed passwords, no secrets in the repo |
| Privacy | Field-level separation of compensation, consent with purpose and expiry, revocation, minimal dashboards |
| Integrity | Immutable original files, SHA-256 at ingest, verification history that is not overwritten |
| Traceability | Audit log for auth, document access, consent changes, review decisions, blacklist changes |
| Modularity | Feature modules with their own routes, services, and schemas. Shared kernel stays small |
| Hackathon realism | Local filesystem storage and a simple job runner first. Interfaces allow object storage and a queue later |
| Honesty of AI | OCR and similarity assist reviewers. They do not auto-verify or auto-blacklist |

---

## 3. Context

```text
                    +---------------------------+
                    |        Web client         |
                    |  React + TypeScript       |
                    |  Tailwind                 |
                    +-------------+-------------+
                                  | HTTPS / JSON
                                  | multipart for uploads
                                  v
                    +---------------------------+
                    |     Flask REST API        |
                    |  AuthN/Z, modules, audit  |
                    +--+----------+----------+--+
                       |          |          |
           SQLAlchemy  |          |          | storage port
                       v          |          v
                +------------+    |   +------------------+
                | PostgreSQL |    |   | Document store   |
                +------------+    |   | local now /      |
                                  |   | S3-compatible    |
                                  |   | later            |
                                  v
                         +------------------+
                         | Verification     |
                         | worker           |
                         | hash, PyMuPDF,   |
                         | EasyOCR,         |
                         | TF-IDF similarity|
                         +------------------+
```

External identity providers, email delivery, and malware scanning are **ports** (interfaces). The hackathon build may use a local stub that records “scan not configured” and blocks publish until an admin policy says otherwise. The architecture does not pretend a scanner ran.

---

## 4. Logical architecture

Four layers. Dependencies point inward. Routes do not contain business rules. Workers do not talk to the HTTP layer.

### 4.1 Delivery

- React SPA.
- Role-aware navigation.
- Talks only to the Flask API.
- Holds no authorization secrets other than the user’s tokens in memory, with refresh handled by an httpOnly cookie strategy (see §7).

### 4.2 Application (Flask)

- Blueprints per module.
- Request validation (Pydantic or Marshmallow; pick one and use it everywhere).
- Use-case services.
- Unit of work around SQLAlchemy sessions.
- Authorization policies invoked inside services, not only in route decorators. Decorators are a first gate; services re-check because workers and future callers must obey the same rules.

### 4.3 Domain

Pure rules where practical:

- Offer state machine.
- Consent validity (active, unexpired, not revoked, scope match).
- Fraud case state machine.
- Blacklist eligibility (case substantiated + admin actor + evidence reference).
- What may appear on the transparency dashboard.

### 4.4 Infrastructure

- SQLAlchemy repositories.
- Document storage adapter.
- Password hasher.
- JWT issuer.
- OCR / PDF text adapter.
- Similarity adapter.
- Audit writer.
- Clock abstraction so expiry tests do not depend on wall time.

---

## 5. Folder structure

Create this tree when implementation starts. Do not fill it with unused packages.

```text
offertrust/
├── PROJECT_ARCHITECTURE.md
├── DATABASE_DESIGN.md
├── API_DESIGN.md
├── DEVELOPMENT_ROADMAP.md
├── backend/
│   ├── pyproject.toml
│   ├── .env.example
│   ├── app/
│   │   ├── __init__.py              # app factory
│   │   ├── config.py
│   │   ├── extensions.py            # db, migrate, jwt, cors
│   │   ├── errors.py                # consistent error envelope
│   │   ├── security/
│   │   │   ├── passwords.py
│   │   │   ├── tokens.py
│   │   │   ├── rbac.py
│   │   │   └── policies.py
│   │   ├── audit/
│   │   │   ├── models.py
│   │   │   └── writer.py
│   │   ├── storage/
│   │   │   ├── port.py              # DocumentStore protocol
│   │   │   └── local.py
│   │   ├── modules/
│   │   │   ├── identity/            # users, login, refresh, profile
│   │   │   ├── companies/           # company + membership
│   │   │   ├── offers/              # upload metadata, offer record
│   │   │   ├── verification/        # pipeline, signals, review
│   │   │   ├── consent/             # grants, revocation, field release
│   │   │   ├── transparency/        # aggregates only
│   │   │   ├── fraud/               # reports, evidence, cases
│   │   │   ├── blacklist/           # admin decisions only
│   │   │   └── admin/               # queues, user status, audit read
│   │   └── workers/
│   │       ├── runner.py            # in-process queue for hackathon
│   │       └── verify_offer.py
│   ├── migrations/
│   └── tests/
│       ├── unit/
│       └── api/
└── frontend/
    ├── package.json
    ├── index.html
    ├── vite.config.ts
    ├── tailwind.config.ts
    └── src/
        ├── main.tsx
        ├── app/                     # router, providers, role gates
        ├── api/                     # typed client, no business rules
        ├── auth/
        ├── features/
        │   ├── candidate/
        │   ├── hr/
        │   ├── company/
        │   ├── verification/
        │   ├── consent/
        │   ├── transparency/
        │   ├── fraud/
        │   └── admin/
        └── components/              # shared UI only
```

Each backend module owns:

- `routes.py` — HTTP mapping only
- `schemas.py` — request and response DTOs
- `service.py` — use cases
- `models.py` — SQLAlchemy models for that module
- `policies.py` — who may call the use case

Cross-module calls go through services, not through another module’s models, except shared kernel types (`UserId`, `CompanyId`).

---

## 6. Frontend and backend responsibilities

### 6.1 Frontend owns

- Pages, forms, empty states, and validation messages for UX.
- Role-based routes. A hidden nav item is **not** a security control.
- Calling the API and rendering the status the server returned.
- Upload progress and file-type hints before submit. The server still rejects bad files.
- Consent screens that show purpose, recipient, fields, and expiry in plain language.
- Admin review screens that show signals and evidence links, and require an explicit decision.

### 6.2 Frontend must not

- Decide that an offer is verified.
- Show compensation fields unless the API included them for this caller.
- Infer blacklist status from a fraud report.
- Embed extraction, hashing, or similarity logic.
- Store offer file bytes in `localStorage` or application state longer than the upload request.

### 6.3 Backend owns

- Authentication, refresh, logout, and RBAC.
- Company membership and “this HR user belongs to this company” checks.
- File acceptance, size limits, MIME sniffing, hashing, and storage.
- Offer state transitions.
- Extraction and similarity jobs.
- Consent evaluation at read time.
- Fraud case transitions and blacklist writes.
- Audit records.
- Response redaction. Serializers drop fields the caller may not see. Do not rely on the UI to hide them.

### 6.4 Shared contract

- JSON envelope for errors: `code`, `message`, `details`.
- Identifiers are UUIDs.
- Timestamps are UTC ISO-8601.
- Enums are lowercase strings shared via a small generated or hand-maintained list. The server list wins if they drift.

---

## 7. Authentication and RBAC

### 7.1 Roles

| Role | Primary actor | Tenant |
| --- | --- | --- |
| `candidate` | A person who holds or receives offers | Self |
| `hr` | A recruiter or HR user acting for one company | Company membership |
| `company_admin` | A user who manages that company’s HR roster | Company membership |
| `administrator` | Platform operator | Platform, not a hiring company |

The product language “Company” is a **role plus an organization record**. A company is not a single shared login. People act through memberships. This avoids shared passwords and makes the audit trail name a person.

`company_admin` is the implementation of the Company portal. Public copy can still say “Company”.

A user has one platform role in the hackathon build. HR users also have exactly one active company membership. Multi-company HR is a later extension, not a silent shortcut.

### 7.2 Tokens

- Access token: JWT, short lifetime (15 minutes), claims `sub`, `role`, `company_id` (nullable), `token_use=access`.
- Refresh token: random secret stored hashed server-side, rotated on use, delivered as `HttpOnly`, `Secure`, `SameSite=Strict` cookie.
- Logout revokes the refresh token.
- Password reset and email verification are roadmap items. Until they exist, seed accounts are created by an admin or a documented dev command. Do not ship a fake “verified email” flag.

### 7.3 Authorization pattern

```text
route decorator: require authenticated + role in { ... }
service policy:  require relationship
                 (owns offer, member of company, active consent, admin case assignment)
serializer:      drop fields outside scope
audit:           record the allow or the deny for sensitive resources
```

Deny by default. A new endpoint is inaccessible until a policy names it.

### 7.4 High-level permission matrix

| Action | Candidate | HR | Company admin | Administrator |
| --- | --- | --- | --- | --- |
| Register and manage own profile | Yes | Yes | Yes | Yes |
| Upload an offer about self | Yes | No | No | No |
| Register an offer the company issued | No | Yes, own company | Yes, own company | No |
| Read own offers | Yes | n/a | n/a | Audit-only, case-scoped |
| Read offers issued by own company | No | Yes, non-compensation by default | Yes, same | Case-scoped |
| Read compensation | Self, always for own offer | Only with candidate consent | Only with candidate consent | Case-scoped, audited |
| Grant or revoke consent | Yes, as subject | No | No | No |
| Submit fraud report | Yes | Yes | Yes | Yes |
| Decide fraud case | No | No | No | Yes |
| Create or lift blacklist entry | No | No | No | Yes, and only from a substantiated case |
| Read transparency aggregates | Yes | Yes | Yes | Yes |
| Read raw audit log | No | No | No | Yes |
| Read another candidate’s identity | No | Only if that person is the subject of an offer this company issued | Same | Case-scoped |

“Case-scoped” means the administrator opened a fraud case or a review item that already references that record, and the read is written to the audit log with the case id.

---

## 8. Document upload and storage

### 8.1 Principles

- Original bytes are immutable.
- The database stores metadata and the SHA-256 digest, not the file.
- Objects are private. Downloads use a short-lived API route that checks policy, writes an audit row, then streams or redirects.
- Derived text (extracted strings) is separate from the original and can be deleted or restricted without destroying the evidence file.
- Storage keys are unguessable (`offers/{uuid}`), not the user’s filename.

### 8.2 Ingest sequence

```text
Client
  -> POST /offers (multipart) or POST /offers/uploads then complete
API
  1. Authenticate and authorize the uploader role.
  2. Reject oversize files and disallowed types (PDF, PNG, JPEG).
  3. Read a bounded stream. Do not buffer unbounded input.
  4. Compute SHA-256 while streaming to a temp object.
  5. Sniff content type from magic bytes. Reject mismatch.
  6. Persist object via DocumentStore.
  7. Insert offer_document + offer in one transaction, status = uploaded.
  8. Enqueue verification job.
  9. Return offer id and status. Do not return a public file URL.
```

If step 7 fails, delete the stored object. If enqueue fails, leave the offer in `uploaded` and expose a retry for the owner. Do not mark it verified.

### 8.3 Storage port

```text
put(key, stream, content_type) -> stored_key
open(key) -> stream
delete(key) -> None
```

Hackathon adapter: directory outside the web root, path from configuration.  
Later adapter: S3-compatible bucket with encryption at rest and blocked public ACLs.

The rest of the app depends on the port, not on a vendor SDK.

### 8.4 Optional gates (interfaces only until configured)

| Gate | Hackathon behavior |
| --- | --- |
| Malware scan | Port exists. If no scanner is configured, documents may be stored and extracted but cannot reach `verified` while policy `require_malware_scan` is true. Default that policy to **false** for local demo and **true** before any public deployment. The UI must show “malware scan not configured” rather than “clean”. |
| PDF encryption | Encrypted PDFs fail extraction with `needs_password`. No password cracking. The owner may supply a password in a later story; v1 asks them to upload an unprotected copy they are allowed to share. |

### 8.5 What is never stored

- Passwords in plaintext or reversible form.
- Refresh tokens in plaintext.
- Full document bytes in PostgreSQL.
- Compensation inside the transparency aggregate tables.
- Secrets in frontend bundles.

---

## 9. Offer verification workflow

Verification answers: “Do we have a consistent, non-duplicate document, tied to a known issuer, with extracted fields that match what the uploader declared?”

It does **not** answer, by itself: “Did this company decide to hire this person?” That requires an issuer confirmation from a verified company membership, or an administrator review.

### 9.1 States

```text
uploaded
  -> extracting
       -> extract_failed          (terminal until owner re-uploads or retries)
       -> signals_ready
            -> pending_review     (flags or low confidence)
            -> pending_issuer     (candidate upload, company not yet confirmed)
            -> verified           (rules below)
            -> rejected           (reviewer or hard integrity failure)
            -> duplicate_flagged  (exact or near duplicate; not auto-fraud)
```

`verified` is allowed only when all of the following are true:

1. File hash stored and matches a re-read of the object.
2. Text extraction produced a minimum set: claimed company name, candidate name, role title. Compensation extraction is optional and stays in the private store.
3. No exact duplicate of the same hash is already `verified` for a **different** candidate or a conflicting company.
4. Issuer path:
   - **Company-issued:** uploader is an active HR or company admin of a company in `approved` status, and the declared company id matches that membership.
   - **Candidate-uploaded:** a matching company user has confirmed the offer, **or** an administrator has manually verified it against evidence.
5. Similarity score against other offers is below the near-duplicate threshold, or a reviewer has explicitly accepted the similarity with a written reason.
6. No active blacklist entry matches the document hash. A blacklisted hash cannot become `verified`.
7. If malware scanning is required by policy, the scan result is `clean`.

Near-duplicate detection uses normalized text and TF-IDF cosine similarity (scikit-learn). Thresholds live in configuration and are reported on the signal record. They are tuning values, not truth.

### 9.2 Pipeline steps

| Step | Component | Output |
| --- | --- | --- |
| Hash | SHA-256 | `content_sha256`, exact-duplicate hits |
| Text | PyMuPDF text layer first | `text_source=embedded` or fallback |
| OCR | EasyOCR only if embedded text is empty or below a length floor | `text_source=ocr`, per-page confidence |
| Parse | Deterministic field rules on the text (labels such as “Position”, “Annual CTC”) | structured fields + missing list |
| Similarity | scikit-learn TF-IDF against recent normalized texts | top matches and scores |
| Issuer | SQL checks on company status and membership | `issuer_confirmed` boolean |
| Decide | Rules in §9.1, else `pending_review` | status + reasons[] |

OCR confidence never upgrades a document to `verified` on its own.

### 9.3 Review

Reviewers are administrators in v1. They see signals, extracted fields, and the document. They choose:

- `verify` with a note
- `reject` with a reason code
- `duplicate_flagged` with a link to the canonical offer
- `request_issuer_confirmation` which moves the offer to `pending_issuer`

They cannot blacklist from this screen. Blacklist is a separate workflow.

### 9.4 Duplicate policy

| Situation | System action |
| --- | --- |
| Same hash, same candidate, same company, already verified | Return the existing offer. Do not create a second verified record. |
| Same hash, different candidate or conflicting terms | `duplicate_flagged`. Open no fraud case automatically. The owner may file a report. |
| High text similarity, different hash | `pending_review` with matches listed. |

---

## 10. Consent and privacy workflow

Compensation and free-text notes are **restricted attributes**. Identity shown to a company is limited to what that company already put on an offer they issued, or what the candidate consented to release.

### 10.1 Consent record

A grant includes:

- subject (candidate user id)
- grantee (company id, or a specific HR user id)
- purpose (`compensation_benchmark`, `offer_confirmation`, `fraud_investigation_subject`)
- field scope (explicit list, e.g. `base_salary`, `currency`, `bonus`)
- expiry timestamp
- optional offer id if the grant is for one offer only

The candidate creates the grant. The API checks the subject is the caller. Grants are inactive when `revoked_at` is set or `expires_at` has passed. Revocation is immediate and does not delete historical audit rows. It stops future reads.

### 10.2 Read path

```text
caller requests offer detail
  -> policy: may see the offer shell?
       no  -> 404 (do not reveal existence across tenants)
       yes -> shell DTO (company, role, status, dates)
  -> for each restricted field:
       caller is the candidate subject -> include
       active consent covers grantee + purpose + field + offer -> include
       administrator with case scope -> include and audit
       else -> omit the key entirely
```

Use 404 for cross-tenant offer ids so callers cannot probe which ids exist.

### 10.3 Transparency dashboard

Public-to-authenticated aggregates only:

- counts of offers by status
- counts of fraud reports by status
- count of active blacklist entries by subject type
- verification outcomes over time

No names, emails, salaries, document text, or company-level salary averages until a later design adds differential privacy or explicit company opt-in. v1 does not publish salary benchmarks on the dashboard. Benchmarks, if built, are a consented export to a specific grantee, not a public chart.

### 10.4 Retention

| Data | Proposal |
| --- | --- |
| Original document | Kept while the offer is active. Candidate may request deletion if no open fraud case references it. |
| Extracted text | Deletable with the document. |
| Audit log | Retained. Redact direct identifiers in log metadata; store ids. |
| Fraud evidence | Held for the life of the case plus a defined retention window. Not deleted by the reported party while the case is open. |
| Consent | Revoked grants remain as history with scopes, not with copied salary values. |

---

## 11. Fraud investigation and blacklist workflow

### 11.1 Report

Any authenticated user may file a report about an offer, a company, an HR membership, or a document hash. The report stores:

- reporter id
- target type and id
- category (`forged_document`, `impersonated_company`, `duplicate_abuse`, `other`)
- narrative
- evidence file ids (same upload pipeline, linked as evidence)
- status `submitted`

Filing a report notifies the admin queue. It does not change offer verification status except to add a visible flag `open_report` for administrators. Parties under report are not publicly labeled.

### 11.2 Case

An administrator opens a case from a report (or groups several reports).

```text
submitted -> triaged -> under_review -> substantiated
                                     -> dismissed
                                     -> insufficient_evidence
```

While `under_review`, the administrator may read case-linked documents and compensation if the allegation requires it. Each read is audited with the case id.

The reporter sees status only (`submitted`, `under_review`, `closed`) and a generic outcome. They do not see the other party’s documents or private notes.

The subject, if they are a user on the platform, may be asked for a response. v1 records that response on the case. Silence is not an admission.

### 11.3 Blacklist

A blacklist entry can be created only by an administrator, and the service rejects the write unless:

1. A case in `substantiated` status is referenced.
2. The actor’s role is `administrator`.
3. A reason code and a short written finding are present.
4. The subject type is one of: `document_hash`, `company`, `user_account`, `email_domain`.
5. The entry’s subject is the same subject the case was about.

Effects:

- `document_hash`: matching uploads cannot reach `verified`.
- `company`: company status becomes `suspended`. Its members cannot issue new offers. Existing verified offers stay verified but are marked `issuer_suspended` for readers who are allowed to see them.
- `user_account`: that user cannot authenticate. Sessions are revoked.
- `email_domain`: new registrations and new company domains matching it are blocked. This is dangerous if the domain is broad. The service requires an extra confirmation flag `domain_scope_ack=true` and rejects public mailbox domains (`gmail.com`, `outlook.com`, and a small denylist) entirely.

Lifting an entry is also an administrator action with a reason, and it does not delete the entry. It sets `lifted_at` and `lifted_by`.

Appeals: the subject submits an appeal linked to the entry. Status `open -> accepted | denied`. Acceptance lifts the entry. Denial keeps it. Appeals are not automatic.

### 11.4 What the public transparency view shows

- “N blacklist entries active” by type.
- No personal names.
- Company names appear on the company-suspension list only after substantiation, because the company is an organization the platform already displays to its own members and to candidates who hold its offers. Person names do not appear.

---

## 12. Audit trail

Append-only table. Application code has insert permission. No update or delete API.

Audited actions include: login success and failure, logout, role or membership change, document upload, document download, verification decision, consent grant and revoke, restricted-field read, fraud report, case decision, blacklist create and lift.

Metadata is a JSON object of ids and reason codes. It must not contain raw document text, passwords, tokens, or compensation amounts.

---

## 13. API module map

Details and routes are in `API_DESIGN.md`.

| Module | Responsibility |
| --- | --- |
| identity | register, login, refresh, logout, me |
| companies | company application, approval, membership |
| offers | create, list, detail, download |
| verification | job status, signals, admin review |
| consent | grant, list, revoke, evaluate |
| transparency | aggregate reads |
| fraud | reports, evidence, case updates |
| blacklist | admin decisions, appeals |
| admin | queues, user suspend, audit query |

---

## 14. Cross-cutting concerns

- **Errors:** no stack traces to clients. Stable `code` for the UI.
- **Idempotency:** offer upload accepts `Idempotency-Key` so retries do not duplicate rows.
- **Pagination:** cursor based for lists.
- **Rate limits:** login, upload, and report endpoints. In-memory is acceptable for a single hackathon process; the config notes that it is per-process.
- **CORS:** explicit frontend origin. Credentials enabled only for that origin.
- **Migrations:** Alembic. Models change only through migrations.
- **Configuration:** environment variables. `.env.example` documents keys without real secrets.
- **Testing:** state-machine unit tests and API tests for authz and redaction before UI polish.

---

## 15. Deployment sketch (hackathon)

- One Flask process, one worker thread or a CLI command `flask verify-pending` if background threads are awkward in the demo.
- PostgreSQL local or Docker.
- Frontend Vite dev server, production build as static files behind the same origin if time allows.
- No Kubernetes, no microservices. Module boundaries inside one deployable are the scalability path. Split a service only when a boundary already exists in code (the verification worker is the first candidate).

---

## 16. Explicit non-goals for v1

- Public salary leaderboards.
- Automatic legal determinations or police reports.
- Training a custom fraud classifier on user documents.
- Blockchain anchoring.
- Scraping external companies to “verify” offers.
- Candidate-to-candidate comparison.
- Blacklisting from a similarity score alone.
- Shared company-wide passwords.

---

## 17. Approval needed before implementation

Implementation should start only after this pack is accepted:

1. Roles: `candidate`, `hr`, `company_admin`, `administrator`, with company as an organization.
2. Compensation hidden unless the subject consents, with admin exception only inside a case.
3. `verified` requires issuer confirmation or admin review, not OCR confidence alone.
4. Blacklist requires a substantiated case and an administrator.
5. Local document store and in-process worker for the hackathon.
6. Four delivery phases in `DEVELOPMENT_ROADMAP.md`, one phase at a time.
