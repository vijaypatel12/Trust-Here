# OfferTrust — Development Roadmap

**Status:** Proposed sequence. Do not start a phase until the previous phase’s exit criteria are met and the architecture pack is still accurate.  
**Rule:** One phase at a time. No frontend or backend code until this roadmap and the three design documents are approved.

Each phase lists what will exist, what will explicitly not exist, and how to prove it. “Looks verified” is not a test.

---

## 0. Approval gate (current)

Deliverables already requested:

- `PROJECT_ARCHITECTURE.md`
- `DATABASE_DESIGN.md`
- `API_DESIGN.md`
- `DEVELOPMENT_ROADMAP.md`

Exit criteria:

- Team agrees roles, privacy boundaries, verification states, and blacklist rules.
- Any change is written into those documents before code contradicts them.

Not in this phase: repositories, dependencies, UI, or database creation.

---

## Phase 1 — Skeleton and identity

**Goal:** A runnable API and a React shell where a user can register, log in, and see a role-specific empty home. No offers yet.

### Backend

- App factory, configuration from environment, `.env.example`.
- PostgreSQL, SQLAlchemy, Alembic.
- Migrations for `users`, `user_profiles`, `refresh_tokens`, `audit_events` only.
- Argon2 or bcrypt password hashing.
- JWT access token and rotating refresh cookie.
- Routes in the identity module only.
- Audit writer for login success, login failure, logout.
- API tests: wrong password, suspended user cannot be logged in yet (status column exists; suspension endpoint comes in phase 4), refresh reuse fails.

### Frontend

- Vite, React, TypeScript, Tailwind.
- Login, register, and an empty layout per role.
- API client attaching the bearer token.
- No offer forms.

### Dependencies to add in this phase

Backend: Flask, a CORS helper, SQLAlchemy, Alembic, a PostgreSQL driver, a password hash library, a JWT library, a validation library, pytest.

Frontend: React, TypeScript, Vite, Tailwind, a router.

Do not add PyMuPDF, EasyOCR, or scikit-learn until Phase 3.

### Exit criteria

- A candidate and an HR user can register and receive an access token.
- HR user remains `pending` and the UI says approval is required.
- Secrets are not committed.
- Tests cover auth failure and refresh rotation.

### Out of scope

Companies approval UI can be a minimal admin action in this phase **only** if needed so HR is not stuck. If included, it is the companies module’s decision route and nothing else. Prefer a documented seed command for one approved company so Phase 1 stays about identity.

---

## Phase 2 — Companies, offers, and private storage

**Goal:** Users can upload a real file, the system stores it privately, records SHA-256, and shows status `uploaded`. No claim of verification.

### Backend

- Migrations: `companies`, `company_memberships`, `offer_documents`, `offers`, `offer_issuances`, `compensation_records`.
- Local `DocumentStore`.
- `POST /offers` with size and type checks, magic-byte sniffing, hash, idempotency key.
- List and detail shell **without** joining compensation into the default serializer.
- Download route with an audit row.
- Compensation write on upload, read only for the candidate owner. Consent grants are not built yet, so HR does not receive structured pay fields.
- Tests: candidate cannot company-issue; HR cannot upload as a candidate; second tenant receives 404 for the first tenant’s offer; download writes an audit row; compensation keys absent from HR JSON.

### Frontend

- Candidate upload form.
- HR issue form.
- Offer list and detail showing server status only.
- Copy on the detail page: “Stored. Not verified.”

### Exit criteria

- File is absent from the database as bytes and absent from the git tree.
- Hash in PostgreSQL matches a manual SHA-256 of the stored file.
- Unauthorized download fails.
- HR response body has no `base_amount`.

### Out of scope

OCR, similarity, admin verify button, fraud, blacklist, public dashboard numbers beyond a placeholder.

---

## Phase 3 — Verification pipeline

**Goal:** Honest signals and a human review decision. `verified` only when the written preconditions pass.

### Backend

- Migrations: `offer_extractions`, `verification_signals`, `verification_decisions`, `issuer_confirmations`.
- Worker module and `verify_offer` job.
- PyMuPDF first, EasyOCR fallback.
- Exact hash match query.
- TF-IDF cosine similarity via scikit-learn, threshold in config.
- Issuer confirmation route.
- Admin decision route that rejects `verify` when preconditions fail.
- Tests with fixture files: digital PDF, image-only PDF or PNG, exact duplicate upload, two different PDFs with similar text. Assert statuses. Do not assert that OCR “proves” authenticity.

### Frontend

- Status timeline from server reasons.
- Issuer confirm / deny for HR.
- Admin queue and decision form with a required note.
- Duplicate state explained as a flag, not as a public fraud label.

### Dependencies added in this phase

PyMuPDF, EasyOCR, scikit-learn, and their real transitive requirements. Pin versions in the project file after they install cleanly. No extra ML frameworks.

### Exit criteria

- A company-issued offer from an approved, active HR user with a unique hash and complete extraction can reach `verified` through the rule path or an admin decision, and the test names which path.
- A candidate upload without issuer confirmation cannot reach `verified` through the admin `verify` call (API returns `verify_preconditions_failed`) unless the test first records a confirmation or the decision path under test is specified as admin override. **Decision locked by architecture:** admin `verify` is allowed only when issuer is confirmed **or** the decision note is present and a separate precondition `admin_override` is explicitly not used in v1. v1 has no silent override. If the company cannot confirm, the offer stays `pending_review` or `pending_issuer`. An administrator may `reject`. They may `verify` only after `issuer_confirmations.result = confirmed` or `offers.source = company_issue` from an approved company.
- EasyOCR failure produces `extract_failed` or `extraction_incomplete`, not `verified`.
- Worker test proves blacklist and user status tables are untouched (those tables may still be absent in this phase).

### Out of scope

Training a model. Auto-rejecting near duplicates without review. Emailing the candidate.

---

## Phase 4 — Consent, transparency, fraud, blacklist, audit reads

**Goal:** Privacy controls and an evidence-based enforcement loop.

### Backend

- Remaining migrations: consent, fraud, blacklist, transparency view.
- Consent evaluate-on-read for HR compensation access.
- Revocation hides fields on the next request.
- Fraud report, case transition, notes, subject response.
- Blacklist service with the five guards (role, substantiated case, subject match, finding, domain ack).
- Appeal accept lifts in one transaction and restores user or company status when no other active entry still applies.
- Admin audit list.
- Tests that try to blacklist with a dismissed case and expect `409`. Test that a report does not change `blacklist_entries`. Test that a benchmark consent does not authorize a case-note read. Test transparency payload has no salary and no person name.

### Frontend

- Consent create / revoke screen with purpose, fields, and expiry.
- Offer detail that shows pay only when the API sends it.
- Transparency page bound to `/transparency/summary`.
- Report form.
- Admin case screen separate from the blacklist screen. Blacklist action disabled until case status is substantiated.
- Appeal form for the affected company admin or user.

### Exit criteria

- Scripted walkthrough:
  1. Candidate uploads.
  2. Company confirms.
  3. Offer becomes verified only after preconditions pass.
  4. Candidate grants salary scope to that company.
  5. HR detail includes `base_amount`.
  6. Candidate revokes.
  7. HR detail omits `base_amount`.
  8. Third user files a report.
  9. Admin substantiates.
  10. Admin blacklist of the document hash succeeds.
  11. Re-upload of the same bytes cannot become `verified`.
  12. Attempted blacklist before substantiation fails.
- Audit rows exist for download, consent revoke, case transition, and blacklist create.
- Dashboard network response contains no email addresses.

### Out of scope

Notifications, password reset, public embed widget, salary charts.

---

## Phase 5 — Hardening for a demo or submission

Only after Phase 4’s walkthrough passes.

- Rate limits on login, upload, and report.
- Consistent error pages in the UI.
- README with setup steps, role descriptions, and an honest “what verification does and does not prove” section.
- Seed script for one admin, one approved company, and one HR user. The script must not insert verified offers or blacklist entries.
- Review CORS, cookie flags, and upload limit against the design.
- Remove dead code and unused packages.

Demo script for judges should use the Phase 4 walkthrough so the story they see is the real state machine.

---

## Suggested build order inside a phase

1. Migration and models.
2. Service tests for the state rule.
3. Route and serializer, including a redaction test.
4. UI that renders the API without re-implementing the rule.
5. Manual pass of the exit criteria.

If a step needs a rule that the design docs do not contain, stop and update the docs first.

---

## Team split (if more than one person)

| Track | Phase 1–2 | Phase 3 | Phase 4 |
| --- | --- | --- | --- |
| Backend | identity, storage, offers | worker and review API | consent, fraud, blacklist |
| Frontend | auth shell, upload | status and review UI | consent, dashboard, case UI |
| Shared | API error shape, seed company | fixture PDFs | walkthrough script |

Frontend does not invent endpoints. If a screen needs data, add the field to `API_DESIGN.md` in the same change.

---

## Risk register

| Risk | Mitigation in the plan |
| --- | --- |
| OCR is slow or inaccurate on photos | Embedded text first. Failure is a visible status. Demo PDF should have a text layer. |
| EasyOCR install is heavy on Windows | Phase 3 only. Budget time for the native install. Similarity and hash tests can land before OCR if the worker feature-flags OCR. |
| Demo data leaks a real person’s offer | Use synthetic letters written by the team. |
| Judges think “verified” means legally authentic | UI and README state the actual checks: hash, extraction, issuer membership, duplicate signals, human decision. |
| Blacklist feels automatic | Separate buttons, disabled until substantiated, API test for the refusal. |
| Scope explosion | Phases 1–4 are the submission. Phase 5 is polish. Items in “out of scope” wait. |

---

## Definition of done for the hackathon submission

- Architecture documents match the code.
- Phase 4 walkthrough passes against a clean database.
- No route returns compensation without owner, consent, or case scope.
- No blacklist row exists without a substantiated case id and an administrator actor.
- README describes setup, roles, and verification limits.
- Unused ML or cloud packages are not in the dependency files.
