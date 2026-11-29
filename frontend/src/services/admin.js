// Admin service — mock data & API-ready functions for Flask backend integration.
// IMPORTANT POLICY:
// Never blacklist a candidate, HR professional, or company based solely on an allegation.
// Every blacklist entry requires verified supporting evidence and completed admin review.

// import api from './api';

const delay = (ms = 280) => new Promise((resolve) => setTimeout(resolve, ms));

export const INITIAL_ADMIN_CANDIDATES = [
  {
    id: 'CAN-101',
    name: 'Priya Sharma',
    email: 'candidate@demo.com',
    college: 'IIT Delhi',
    graduationYear: 2027,
    offersCount: 4,
    verifiedCount: 2,
    pendingCount: 1,
    flaggedCount: 1,
    accountStatus: 'Active',
    joinedAt: '2026-10-12',
  },
  {
    id: 'CAN-102',
    name: 'Arjun Nair',
    email: 'arjun.nair@nitk.edu.in',
    college: 'NIT Surathkal',
    graduationYear: 2027,
    offersCount: 2,
    verifiedCount: 1,
    pendingCount: 1,
    flaggedCount: 0,
    accountStatus: 'Active',
    joinedAt: '2026-10-18',
  },
  {
    id: 'CAN-103',
    name: 'Rohan Deshmukh',
    email: 'rohan.d@vit.ac.in',
    college: 'VIT Vellore',
    graduationYear: 2027,
    offersCount: 2,
    verifiedCount: 1,
    pendingCount: 1,
    flaggedCount: 0,
    accountStatus: 'Active',
    joinedAt: '2026-10-25',
  },
  {
    id: 'CAN-104',
    name: 'Meera Iyer',
    email: 'meera.iyer@iitm.ac.in',
    college: 'IIT Madras',
    graduationYear: 2027,
    offersCount: 3,
    verifiedCount: 3,
    pendingCount: 0,
    flaggedCount: 0,
    accountStatus: 'Active',
    joinedAt: '2026-10-29',
  },
  {
    id: 'CAN-105',
    name: 'Vikram Joshi',
    email: 'vikram.joshi@iiith.ac.in',
    college: 'IIIT Hyderabad',
    graduationYear: 2027,
    offersCount: 2,
    verifiedCount: 1,
    pendingCount: 0,
    flaggedCount: 1,
    accountStatus: 'Under Review',
    joinedAt: '2026-11-04',
  },
  {
    id: 'CAN-106',
    name: 'Sneha Kulkarni',
    email: 'sneha.k@coep.ac.in',
    college: 'COEP Pune',
    graduationYear: 2027,
    offersCount: 1,
    verifiedCount: 0,
    pendingCount: 1,
    flaggedCount: 0,
    accountStatus: 'Active',
    joinedAt: '2026-11-11',
  },
  {
    id: 'CAN-107',
    name: 'Kunal Verma',
    email: 'kunal.v@dtu.ac.in',
    college: 'DTU Delhi',
    graduationYear: 2027,
    offersCount: 2,
    verifiedCount: 1,
    pendingCount: 0,
    flaggedCount: 1,
    accountStatus: 'Active',
    joinedAt: '2026-11-14',
  },
];

export const INITIAL_ADMIN_HR = [
  {
    id: 'HR-301',
    name: 'Rahul Mehta',
    email: 'hr@demo.com',
    company: 'TechCorp Inc.',
    designation: 'Lead Talent Acquisition Partner',
    verificationsReviewed: 28,
    consentRequestsSent: 14,
    fraudEscalations: 2,
    accountStatus: 'Active',
    joinedAt: '2026-10-05',
  },
  {
    id: 'HR-302',
    name: 'Ananya Bose',
    email: 'ananya.bose@finflow.io',
    company: 'FinFlow Systems',
    designation: 'Senior HR Compliance Lead',
    verificationsReviewed: 41,
    consentRequestsSent: 19,
    fraudEscalations: 3,
    accountStatus: 'Active',
    joinedAt: '2026-09-21',
  },
  {
    id: 'HR-303',
    name: 'Suresh Menon',
    email: 'suresh.m@cloudnova.in',
    company: 'CloudNova Solutions',
    designation: 'University Recruiting Manager',
    verificationsReviewed: 33,
    consentRequestsSent: 11,
    fraudEscalations: 1,
    accountStatus: 'Active',
    joinedAt: '2026-10-02',
  },
  {
    id: 'HR-304',
    name: 'Kavita Nair',
    email: 'kavita.nair@apextech.ai',
    company: 'ApexTech Labs',
    designation: 'Talent Operations Specialist',
    verificationsReviewed: 9,
    consentRequestsSent: 4,
    fraudEscalations: 0,
    accountStatus: 'Pending Review',
    joinedAt: '2026-11-19',
  },
  {
    id: 'HR-305',
    name: 'Ramesh Nair',
    email: 'ramesh.careers.ind@gmail.com',
    company: 'Independent Agency (Impersonated FinFlow)',
    designation: 'External Recruiter',
    verificationsReviewed: 0,
    consentRequestsSent: 0,
    fraudEscalations: 6,
    accountStatus: 'Blacklisted',
    joinedAt: '2026-10-30',
  },
];

export const INITIAL_ADMIN_COMPANIES = [
  {
    id: 'COMP-204',
    companyName: 'TechCorp Inc.',
    officialEmail: 'company@demo.com',
    website: 'https://techcorp.com',
    domain: 'techcorp.com',
    registrationNumber: 'U72900KA2021PTC148920',
    industry: 'Enterprise Software & Cloud',
    headquarters: 'Bengaluru, India',
    verificationStatus: 'Pending Approval',
    approvedByAdmin: false,
    aiDomainScore: 95,
    submittedAt: '2026-11-22',
    offersIssued: 5,
    verifiedOffers: 2,
    pendingOffers: 2,
    rejectedOffers: 1,
    reviewedBy: null,
    reviewNote: 'Corporate domain SPF/DKIM and CIN documents validated; awaiting final Admin review.',
    checklist: [
      { label: 'Corporate Email Domain Check (techcorp.com)', completed: true },
      { label: 'Company Incorporation / CIN Upload', completed: true },
      { label: 'Authorized Signatory Letter Verified', completed: true },
    ],
  },
  {
    id: 'COMP-201',
    companyName: 'FinFlow Systems',
    officialEmail: 'hr-compliance@finflow.io',
    website: 'https://finflow.io',
    domain: 'finflow.io',
    registrationNumber: 'U65990MH2019PTC321104',
    industry: 'FinTech & Payments Infrastructure',
    headquarters: 'Mumbai, India',
    verificationStatus: 'Verified',
    approvedByAdmin: true,
    aiDomainScore: 98,
    submittedAt: '2026-11-15',
    offersIssued: 14,
    verifiedOffers: 12,
    pendingOffers: 2,
    rejectedOffers: 0,
    reviewedBy: 'Admin User',
    reviewNote: 'CIN U65990MH2019PTC321104 matched MCA registry; official DKIM verified.',
    checklist: [
      { label: 'Corporate Email Domain Check (finflow.io)', completed: true },
      { label: 'Company Incorporation / CIN Upload', completed: true },
      { label: 'Authorized Signatory Letter Verified', completed: true },
    ],
  },
  {
    id: 'COMP-202',
    companyName: 'CloudNova Solutions',
    officialEmail: 'talent@cloudnova.in',
    website: 'https://cloudnova.in',
    domain: 'cloudnova.in',
    registrationNumber: 'U72900TN2020PTC139842',
    industry: 'Cloud Infrastructure & DevOps',
    headquarters: 'Chennai, India',
    verificationStatus: 'Verified',
    approvedByAdmin: true,
    aiDomainScore: 96,
    submittedAt: '2026-11-10',
    offersIssued: 11,
    verifiedOffers: 9,
    pendingOffers: 1,
    rejectedOffers: 1,
    reviewedBy: 'Admin User',
    reviewNote: 'All registration credentials and DNS records verified.',
    checklist: [
      { label: 'Corporate Email Domain Check (cloudnova.in)', completed: true },
      { label: 'Company Incorporation / CIN Upload', completed: true },
      { label: 'Authorized Signatory Letter Verified', completed: true },
    ],
  },
  {
    id: 'COMP-205',
    companyName: 'ApexTech Labs',
    officialEmail: 'verify@apextech.ai',
    website: 'https://apextech.ai',
    domain: 'apextech.ai',
    registrationNumber: 'U72200MH2022PTC391044',
    industry: 'AI & Data Engineering',
    headquarters: 'Pune, India',
    verificationStatus: 'Pending Approval',
    approvedByAdmin: false,
    aiDomainScore: 86,
    submittedAt: '2026-11-26',
    offersIssued: 3,
    verifiedOffers: 0,
    pendingOffers: 3,
    rejectedOffers: 0,
    reviewedBy: null,
    reviewNote: 'Registration documents submitted; signatory letter pending manual review.',
    checklist: [
      { label: 'Corporate Email Domain Check (apextech.ai)', completed: true },
      { label: 'Company Incorporation / CIN Upload', completed: true },
      { label: 'Authorized Signatory Letter Verified', completed: false },
    ],
  },
  {
    id: 'COMP-207',
    companyName: 'NovaByte Ventures',
    officialEmail: 'careers@novabyte.org',
    website: 'https://novabyte.org',
    domain: 'novabyte.org',
    registrationNumber: 'AAZ-4918-LLP',
    industry: 'Product Engineering Studio',
    headquarters: 'Hyderabad, India',
    verificationStatus: 'Pending Approval',
    approvedByAdmin: false,
    aiDomainScore: 89,
    submittedAt: '2026-11-27',
    offersIssued: 2,
    verifiedOffers: 0,
    pendingOffers: 2,
    rejectedOffers: 0,
    reviewedBy: null,
    reviewNote: 'Awaiting admin verification of LLP incorporation document.',
    checklist: [
      { label: 'Corporate Email Domain Check (novabyte.org)', completed: true },
      { label: 'LLP Incorporation Certificate Upload', completed: true },
      { label: 'Authorized Signatory Letter Verified', completed: true },
    ],
  },
  {
    id: 'COMP-206',
    companyName: 'Horizon Global Staffing',
    officialEmail: 'ops@horizon-staffing.co',
    website: 'https://horizon-staffing.co',
    domain: 'horizon-staffing.co',
    registrationNumber: 'UNVERIFIED-9102',
    industry: 'Staffing & Recruitment',
    headquarters: 'Noida, India',
    verificationStatus: 'Rejected',
    approvedByAdmin: false,
    aiDomainScore: 41,
    submittedAt: '2026-11-18',
    offersIssued: 0,
    verifiedOffers: 0,
    pendingOffers: 0,
    rejectedOffers: 0,
    reviewedBy: 'Admin User',
    reviewNote: 'Rejected: Submitted registration ID did not resolve in corporate registry and website WHOIS age is 9 days.',
    checklist: [
      { label: 'Corporate Email Domain Check (horizon-staffing.co)', completed: false },
      { label: 'Company Incorporation / CIN Upload', completed: false },
      { label: 'Authorized Signatory Letter Verified', completed: false },
    ],
  },
];

export const INITIAL_VERIFICATION_REQUESTS = [
  {
    id: 'VR-401',
    type: 'Company Registration',
    companyId: 'COMP-204',
    entityName: 'TechCorp Inc.',
    submittedBy: 'company@demo.com',
    detail: 'CIN U72900KA2021PTC148920 · Domain techcorp.com',
    aiScore: 95,
    submittedAt: '2026-11-22',
    status: 'Pending',
    artifacts: ['CIN Certificate PDF', 'SPF/DKIM DNS Pass', 'Authorized Signatory Letter'],
    adminNote: '',
  },
  {
    id: 'VR-402',
    type: 'Company Registration',
    companyId: 'COMP-205',
    entityName: 'ApexTech Labs',
    submittedBy: 'verify@apextech.ai',
    detail: 'CIN U72200MH2022PTC391044 · Domain apextech.ai',
    aiScore: 86,
    submittedAt: '2026-11-26',
    status: 'Pending',
    artifacts: ['CIN Certificate PDF', 'WHOIS Domain Proof'],
    adminNote: '',
  },
  {
    id: 'VR-403',
    type: 'Company Registration',
    companyId: 'COMP-207',
    entityName: 'NovaByte Ventures',
    submittedBy: 'careers@novabyte.org',
    detail: 'LLP AAZ-4918-LLP · Domain novabyte.org',
    aiScore: 89,
    submittedAt: '2026-11-27',
    status: 'Pending',
    artifacts: ['LLP Incorporation Proof', 'Corporate Domain Match'],
    adminNote: '',
  },
  {
    id: 'VR-404',
    type: 'Offer Verification',
    companyId: 'COMP-202',
    entityName: 'Offer OT-CN-2026-8821 (Ananya Verma)',
    submittedBy: 'ananya.v@nitw.ac.in',
    detail: 'Claiming CloudNova Solutions · AI Flag: Minor PDF font mismatch (Score 68%)',
    aiScore: 68,
    submittedAt: '2026-11-28',
    status: 'Pending',
    artifacts: ['Uploaded Offer PDF', 'AI Font Forensics Log', 'CloudNova Registry Query'],
    adminNote: '',
  },
  {
    id: 'VR-405',
    type: 'Company Registration',
    companyId: 'COMP-201',
    entityName: 'FinFlow Systems',
    submittedBy: 'hr-compliance@finflow.io',
    detail: 'CIN U65990MH2019PTC321104 · Domain finflow.io',
    aiScore: 98,
    submittedAt: '2026-11-15',
    status: 'Approved',
    artifacts: ['CIN Certificate PDF', 'SPF/DKIM DNS Pass', 'Signatory Verification'],
    adminNote: 'Approved after MCA registry and corporate DNS validation.',
  },
  {
    id: 'VR-406',
    type: 'Company Registration',
    companyId: 'COMP-206',
    entityName: 'Horizon Global Staffing',
    submittedBy: 'ops@horizon-staffing.co',
    detail: 'UNVERIFIED-9102 · Domain horizon-staffing.co',
    aiScore: 41,
    submittedAt: '2026-11-18',
    status: 'Rejected',
    artifacts: ['Unverified Registration Upload'],
    adminNote: 'Rejected due to failed corporate registry lookup and newly registered lookalike domain.',
  },
];

export const INITIAL_FRAUD_REPORTS = [
  {
    id: 'FR-901',
    title: 'Suspected Refundable Security Deposit Request',
    reportType: 'Upfront Fee / Deposit Scam',
    companyName: 'ApexTech Recruiting Desk',
    reportedEntity: 'ApexTech Recruiting Desk (careers-apextech.in)',
    entityType: 'Company / Domain',
    reporter: 'Sneha Kulkarni (Candidate)',
    severity: 'High',
    submittedAt: '2026-11-28',
    status: 'Submitted',
    evidenceReviewed: false,
    adminDecision: 'Pending Review',
    adminDecisionNote: '',
    blacklisted: false,
    blacklistId: null,
    description:
      'Candidate reported receiving an offer letter from a third-party domain requesting ₹4,500 for laptop shipping insurance.',
    summary:
      'Candidate reported receiving an offer letter from a third-party domain requesting ₹4,500 for laptop shipping insurance.',
    evidence: [
      {
        id: 'EV-101',
        label: 'Candidate allegation statement & email thread preview',
        type: 'Reporter Upload',
        verified: false,
        fileName: 'email_thread_deposit_request.pdf',
        mimeType: 'application/pdf',
        previewSummary:
          'Email thread from contact@careers-apextech.in demanding ₹4,500 refundable security deposit into UPI ID apex.tech.ops@oksbi.',
      },
      {
        id: 'EV-102',
        label: 'Lookalike domain header (careers-apextech.in vs official apextech.ai)',
        type: 'AI Metadata Capture',
        verified: false,
        fileName: 'domain_header_analysis.txt',
        mimeType: 'text/plain',
        previewSummary:
          'Header inspection confirms sender IP does not match apextech.ai SPF records. WHOIS registration age: 11 days.',
      },
    ],
    investigationNotes:
      'Awaiting investigator review of supporting headers before taking any enforcement action.',
    decisionHistory: [
      {
        timestamp: '2026-11-28 14:10:00 IST',
        decision: 'Submitted (Pending Review)',
        remarks: 'Case ingested from candidate portal and queued for Trust & Safety review.',
        actor: 'OfferTrust Ingestion Bot',
      },
    ],
  },
  {
    id: 'FR-902',
    title: 'Forged TechCorp Offer Letter OT-FAKE-9981',
    reportType: 'Fake Offer Letter',
    companyName: 'TechCorp Inc.',
    reportedEntity: 'External Sender (hr-desk@techcorp-careers.org)',
    entityType: 'HR / Recruiter Account',
    reporter: 'Rahul Mehta (HR · TechCorp Inc.)',
    severity: 'High',
    submittedAt: '2026-11-26',
    status: 'Under Investigation',
    evidenceReviewed: true,
    adminDecision: 'Investigation Ongoing',
    adminDecisionNote: 'Registry mismatch verified; tracing domain registrar details.',
    blacklisted: false,
    blacklistId: null,
    description:
      'Uploaded offer letter OT-FAKE-9981 claiming TechCorp Inc. is absent from TechCorp official offer registry.',
    summary:
      'Uploaded offer letter OT-FAKE-9981 claiming TechCorp Inc. is absent from TechCorp official offer registry.',
    evidence: [
      {
        id: 'EV-201',
        label: 'TechCorp Registry Cross-Check: Offer ID OT-FAKE-9981 absent',
        type: 'Company Registry Audit',
        verified: true,
        fileName: 'techcorp_registry_audit_log.json',
        mimeType: 'application/json',
        previewSummary:
          'Registry query returned 0 matches for ID OT-FAKE-9981 across TechCorp 2025-2027 authorized issuances.',
      },
      {
        id: 'EV-202',
        label: 'Forged PDF signature hash anomaly report (AI Score 18%)',
        type: 'AI Forensics',
        verified: true,
        fileName: 'forensic_signature_diff.pdf',
        mimeType: 'application/pdf',
        previewSummary:
          'Visual and cryptographic diff against TechCorp authorized signatory seal reveals copied raster layer and altered font blocks.',
      },
      {
        id: 'EV-203',
        label: 'WHOIS registrar trace for techcorp-careers.org',
        type: 'Domain Intelligence',
        verified: false,
        fileName: 'whois_techcorp_careers_trace.txt',
        mimeType: 'text/plain',
        previewSummary:
          'Registrar trace points to private proxy in Reykjavik. Awaiting abuse desk response.',
      },
    ],
    investigationNotes:
      'TechCorp HR confirmed letter was forged. Collecting final registrar evidence before decision.',
    decisionHistory: [
      {
        timestamp: '2026-11-26 11:30:00 IST',
        decision: 'Submitted',
        remarks: 'Escalated by TechCorp Talent Acquisition Lead.',
        actor: 'Rahul Mehta (HR)',
      },
      {
        timestamp: '2026-11-27 16:45:10 IST',
        decision: 'Investigation Ongoing',
        remarks: 'Registry mismatch confirmed. Domain registrar investigation active.',
        actor: 'Admin User',
      },
    ],
  },
  {
    id: 'FR-904',
    title: 'Counterfeit FinFlow Internship Offers Sold for Fee',
    reportType: 'Upfront Fee / Deposit Scam',
    companyName: 'FinFlow Systems',
    reportedEntity: 'Karan Malhotra (recruiter.finflow@gmail.com)',
    entityType: 'HR / Recruiter Account',
    reporter: 'Ananya Bose (HR · FinFlow Systems)',
    severity: 'High',
    submittedAt: '2026-11-24',
    status: 'Confirmed Fraud',
    evidenceReviewed: true,
    adminDecision: 'Confirmed Fraud',
    adminDecisionNote:
      'Verified forged PDF metadata and confirmed bank payment demand receipt from two campus candidates.',
    blacklisted: false,
    blacklistId: null,
    description:
      'External individual used free Gmail address to distribute counterfeit FinFlow internship letters charging ₹7,000 onboarding fee.',
    summary:
      'External individual used free Gmail address to distribute counterfeit FinFlow internship letters charging ₹7,000 onboarding fee.',
    evidence: [
      {
        id: 'EV-401',
        label: 'PDF structural diff vs FinFlow authentic letterhead (Verified)',
        type: 'AI Forensics',
        verified: true,
        fileName: 'finflow_template_comparison.pdf',
        mimeType: 'application/pdf',
        previewSummary:
          'Authentic FinFlow documents use corporate SVG letterhead and DKIM signatures; reported PDF uses low-res bitmap seal.',
      },
      {
        id: 'EV-402',
        label: 'UPI transfer demand receipt & bank statement proof',
        type: 'Financial Evidence',
        verified: true,
        fileName: 'upi_payment_receipt_7000.png',
        mimeType: 'image/png',
        previewSummary:
          'UPI Transaction ID 432910849202 confirms payment of ₹7,000 to personal account karan.m@paytm under pretext of internship fee.',
      },
      {
        id: 'EV-403',
        label: 'Signed confirmation from FinFlow HR Compliance Lead',
        type: 'Official Attestation',
        verified: true,
        fileName: 'finflow_official_affidavit.pdf',
        mimeType: 'application/pdf',
        previewSummary:
          'Formal attestation from Ananya Bose confirming Karan Malhotra is not affiliated with FinFlow Systems.',
      },
    ],
    investigationNotes:
      'Investigation completed with 3 verified evidence artifacts. Case confirmed; ready for Blacklist governance action.',
    decisionHistory: [
      {
        timestamp: '2026-11-24 09:15:00 IST',
        decision: 'Submitted',
        remarks: 'Report received with initial candidate payment screenshots.',
        actor: 'Ananya Bose (HR)',
      },
      {
        timestamp: '2026-11-25 14:20:00 IST',
        decision: 'Under Investigation',
        remarks: 'Financial proof and template diff submitted to forensics.',
        actor: 'Admin User',
      },
      {
        timestamp: '2026-11-28 17:15:04 IST',
        decision: 'Confirmed Fraud',
        remarks: 'All 3 evidence artifacts verified. Cleared for Blacklist addition.',
        actor: 'Admin User',
      },
    ],
  },
  {
    id: 'FR-903',
    title: 'Fake CIN & Multi-Candidate Deposit Scam',
    reportType: 'Company Impersonation',
    companyName: 'Vertex Global Consultancy',
    reportedEntity: 'Vertex Global Consultancy (vertex-consult-jobs.com)',
    entityType: 'Company / Agency',
    reporter: 'OfferTrust AI & 3 Candidates',
    severity: 'High',
    submittedAt: '2026-11-21',
    status: 'Confirmed Fraud',
    evidenceReviewed: true,
    adminDecision: 'Confirmed Fraud',
    adminDecisionNote:
      'Confirmed fake CIN and corroborated fee receipts across 3 independent candidates. Committed to Blacklist BL-501.',
    blacklisted: true,
    blacklistId: 'BL-501',
    description:
      'Entity circulated 3 identical PDF offer templates using an invalid CIN and collected refundable verification deposits.',
    summary:
      'Entity circulated 3 identical PDF offer templates using an invalid CIN and collected refundable verification deposits.',
    evidence: [
      {
        id: 'EV-301',
        label: 'MCA Registry lookup failed for claimed CIN 99999XYZ',
        type: 'Registry Check',
        verified: true,
        fileName: 'mca_cin_lookup_failure.png',
        mimeType: 'image/png',
        previewSummary:
          'Ministry of Corporate Affairs database confirmed CIN 99999XYZ does not exist in active registrar files.',
      },
      {
        id: 'EV-302',
        label: 'Verified candidate UPI deposit receipt (₹18,500)',
        type: 'Financial Evidence',
        verified: true,
        fileName: 'candidate_deposit_receipt_18500.pdf',
        mimeType: 'application/pdf',
        previewSummary:
          'Corroborated bank deposit receipt showing ₹18,500 transfer to Vertex Global recruitment collection account.',
      },
      {
        id: 'EV-303',
        label: '3 duplicate offer PDF hashes sharing forged signature block',
        type: 'AI Duplicate Detection',
        verified: true,
        fileName: 'duplicate_hash_cluster_report.json',
        mimeType: 'application/json',
        previewSummary:
          '3 student uploads shared identical SHA-256 binary chunks despite varying recipient names.',
      },
    ],
    investigationNotes:
      'Admin investigation concluded on 2026-11-23. Entity added to Blacklist (BL-501).',
    decisionHistory: [
      {
        timestamp: '2026-11-21 10:00:00 IST',
        decision: 'Submitted',
        remarks: 'AI cluster detection triggered by 3 duplicate hash uploads.',
        actor: 'AI Forensics Monitor',
      },
      {
        timestamp: '2026-11-22 13:40:00 IST',
        decision: 'Under Investigation',
        remarks: 'Candidate payment proofs verified.',
        actor: 'Admin User',
      },
      {
        timestamp: '2026-11-23 11:08:22 IST',
        decision: 'Confirmed Fraud',
        remarks: 'Blacklisted under BL-501.',
        actor: 'Admin User',
      },
    ],
  },
  {
    id: 'FR-905',
    title: 'Disputed Joining Bonus Timeline Claim',
    reportType: 'Tampered Salary / CTC',
    companyName: 'CloudNova Solutions',
    reportedEntity: 'CloudNova Solutions',
    entityType: 'Company / Domain',
    reporter: 'Anonymous Submission',
    severity: 'Low',
    submittedAt: '2026-11-17',
    status: 'Dismissed',
    evidenceReviewed: true,
    adminDecision: 'Insufficient Evidence',
    adminDecisionNote:
      'No offer PDF, email header, or financial demand evidence provided. CloudNova registry verified authentic.',
    blacklisted: false,
    blacklistId: null,
    description:
      'Anonymous claim alleging delayed joining bonus disbursement without supporting offer documents.',
    summary:
      'Anonymous claim alleging delayed joining bonus disbursement without supporting offer documents.',
    evidence: [
      {
        id: 'EV-501',
        label: 'No supporting offer letter or communication attached',
        type: 'Missing Proof',
        verified: false,
        fileName: 'allegation_text_only.txt',
        mimeType: 'text/plain',
        previewSummary:
          'No documents or verified headers submitted. CloudNova is an authorized verified organization.',
      },
    ],
    investigationNotes:
      'Closed with no blacklist action per OfferTrust evidence-required policy.',
    decisionHistory: [
      {
        timestamp: '2026-11-17 11:20:00 IST',
        decision: 'Submitted',
        remarks: 'Ingested from web form.',
        actor: 'Web Portal',
      },
      {
        timestamp: '2026-11-17 15:02:37 IST',
        decision: 'Dismissed (Insufficient Evidence)',
        remarks: 'Dismissed allegation without proof. Blacklisting denied.',
        actor: 'Admin User',
      },
    ],
  },
];

export const INITIAL_BLACKLIST = [
  {
    id: 'BL-501',
    entityName: 'Vertex Global Consultancy',
    entityType: 'Company / Agency',
    identifier: 'vertex-consult-jobs.com',
    fraudReportId: 'FR-903',
    reason:
      'Confirmed recruitment fee scam and fabricated CIN registration targeting 3 campus candidates.',
    confirmedBy: 'Admin User',
    confirmedAt: '2026-11-23',
    appealStatus: 'Under Appeal Review',
    appealNote:
      'Entity submitted an incorporation addendum claiming previous domain misuse; awaiting review.',
    evidence: [
      'MCA corporate registry check returned no record for CIN 99999XYZ',
      'Verified UPI payment demand receipt (₹18,500) from affected candidate',
      'AI Duplicate Detection matched 3 counterfeit PDFs sharing identical forged signature hash',
    ],
    investigationHistory: [
      {
        date: '2026-11-21',
        actor: 'OfferTrust AI Engine',
        action: 'Case Flagged',
        note: 'Duplicate template hashes detected across 3 uploads.',
      },
      {
        date: '2026-11-22',
        actor: 'Admin User',
        action: 'Evidence Verified',
        note: 'Confirmed invalid CIN and verified candidate deposit receipts.',
      },
      {
        date: '2026-11-23',
        actor: 'Admin User',
        action: 'Blacklisted (Confirmed)',
        note: 'Committed to platform blacklist following completed investigation.',
      },
      {
        date: '2026-11-27',
        actor: 'Vertex Legal Counsel',
        action: 'Appeal Submitted',
        note: 'Requested appeal review with supporting incorporation filing.',
      },
    ],
  },
  {
    id: 'BL-502',
    entityName: 'Ramesh Nair',
    entityType: 'HR / Recruiter Account',
    identifier: 'ramesh.careers.ind@gmail.com',
    fraudReportId: 'FR-884',
    reason:
      'Confirmed impersonation of FinFlow Systems HR and distribution of 6 forged offer letters demanding background-check fees.',
    confirmedBy: 'Admin User',
    confirmedAt: '2026-11-16',
    appealStatus: 'No Appeal',
    appealNote: 'No appeal filed within the 14-day review window.',
    evidence: [
      'Email headers failed SPF/DKIM authentication for finflow.io',
      '6 altered PDF offers flagged by OfferTrust AI watermarking engine',
      'Signed attestation from FinFlow Systems HR Compliance Lead',
    ],
    investigationHistory: [
      {
        date: '2026-11-14',
        actor: 'Ananya Bose (FinFlow HR)',
        action: 'Fraud Report Filed',
        note: 'Reported unauthorized use of FinFlow branding.',
      },
      {
        date: '2026-11-15',
        actor: 'Admin User',
        action: 'Evidence Reviewed',
        note: 'Verified email headers and 6 counterfeit PDFs.',
      },
      {
        date: '2026-11-16',
        actor: 'Admin User',
        action: 'Blacklisted (Confirmed)',
        note: 'Account suspended and added to blacklist registry.',
      },
    ],
  },
  {
    id: 'BL-503',
    entityName: 'SwiftHire Placement Services',
    entityType: 'Company / Agency',
    identifier: 'swifthire-placements.co',
    fraudReportId: 'FR-871',
    reason:
      'Confirmed serial offer forgery and unauthorized registration fee collection across 2 engineering colleges.',
    confirmedBy: 'Admin User',
    confirmedAt: '2026-11-10',
    appealStatus: 'Appeal Denied',
    appealNote: 'Appeal denied on 2026-11-19 after appellant failed to refute invoice evidence.',
    evidence: [
      'AI PDF metadata log showing altered signatory seal layers',
      'Fee demand invoices submitted by placement cells of 2 colleges',
    ],
    investigationHistory: [
      {
        date: '2026-11-08',
        actor: 'College Placement Desk',
        action: 'Fraud Report Filed',
        note: 'Submitted fee demand invoices for review.',
      },
      {
        date: '2026-11-10',
        actor: 'Admin User',
        action: 'Blacklisted (Confirmed)',
        note: 'Confirmed forgery evidence and approved blacklist entry.',
      },
      {
        date: '2026-11-19',
        actor: 'Admin User',
        action: 'Appeal Denied',
        note: 'Verified invoice trail upheld original confirmed decision.',
      },
    ],
  },
];

export const INITIAL_AUDIT_LOGS = [
  {
    id: 'AUD-1094',
    timestamp: '2026-11-29 09:42:18 IST',
    actor: 'Admin User',
    role: 'Admin',
    category: 'Fraud Investigation',
    action: 'Updated Investigation Notes',
    target: 'FR-902 (hr-desk@techcorp-careers.org)',
    details: 'Confirmed registry mismatch against TechCorp Inc.; awaiting domain registrar abuse trace.',
    severity: 'warning',
  },
  {
    id: 'AUD-1093',
    timestamp: '2026-11-28 17:15:04 IST',
    actor: 'Admin User',
    role: 'Admin',
    category: 'Fraud Investigation',
    action: 'Recorded Decision: Confirmed Fraud',
    target: 'FR-904 (Karan Malhotra)',
    details: 'Verified 3 evidence items (forged PDF diff, UPI proof, FinFlow attestation); cleared for Blacklist review.',
    severity: 'danger',
  },
  {
    id: 'AUD-1092',
    timestamp: '2026-11-27 14:30:51 IST',
    actor: 'Admin User',
    role: 'Admin',
    category: 'Blacklist Action',
    action: 'Appeal Logged for Review',
    target: 'BL-501 (Vertex Global Consultancy)',
    details: 'Appeal status changed to Under Appeal Review after submission of incorporation addendum.',
    severity: 'info',
  },
  {
    id: 'AUD-1091',
    timestamp: '2026-11-23 11:08:22 IST',
    actor: 'Admin User',
    role: 'Admin',
    category: 'Blacklist Action',
    action: 'Committed Confirmed Blacklist Entry',
    target: 'BL-501 (Vertex Global Consultancy)',
    details: 'Blacklisted based on confirmed evidence in FR-903 (invalid CIN + verified ₹18,500 fee receipts).',
    severity: 'danger',
  },
  {
    id: 'AUD-1090',
    timestamp: '2026-11-20 16:45:09 IST',
    actor: 'Admin User',
    role: 'Admin',
    category: 'Company Verification',
    action: 'Rejected Company Registration',
    target: 'COMP-206 (Horizon Global Staffing)',
    details: 'Rejected due to failed CIN verification and 9-day domain WHOIS age.',
    severity: 'warning',
  },
  {
    id: 'AUD-1089',
    timestamp: '2026-11-18 10:19:44 IST',
    actor: 'Admin User',
    role: 'Admin',
    category: 'Company Verification',
    action: 'Approved Company Verification',
    target: 'COMP-201 (FinFlow Systems)',
    details: 'Verified MCA registration U65990MH2019PTC321104 and corporate domain finflow.io.',
    severity: 'success',
  },
  {
    id: 'AUD-1088',
    timestamp: '2026-11-17 15:02:37 IST',
    actor: 'Admin User',
    role: 'Admin',
    category: 'Fraud Investigation',
    action: 'Dismissed Unsubstantiated Allegation',
    target: 'FR-905 (CloudNova Solutions)',
    details: 'Marked Insufficient Evidence; no blacklist action permitted without verified proof.',
    severity: 'info',
  },
];

export const INITIAL_ADMIN_NOTIFICATIONS = [
  {
    id: 'AN-1',
    title: '3 Company Registrations Pending Approval',
    message: 'TechCorp Inc., ApexTech Labs, and NovaByte Ventures await verification review.',
    time: '12m ago',
    read: false,
    link: '/admin/companies',
  },
  {
    id: 'AN-2',
    title: 'New Fraud Report FR-901 Requires Review',
    message: 'Candidate reported laptop deposit demand; awaiting evidence validation.',
    time: '45m ago',
    read: false,
    link: '/admin/fraud-reports',
  },
  {
    id: 'AN-3',
    title: 'Blacklist Appeal Pending (BL-501)',
    message: 'Vertex Global Consultancy submitted appeal materials for Admin review.',
    time: '3h ago',
    read: false,
    link: '/admin/blacklist',
  },
];

export const ADMIN_ANALYTICS_TREND = [
  { month: 'Jun', offersVerified: 42, pendingChecks: 9, fraudConfirmed: 2 },
  { month: 'Jul', offersVerified: 56, pendingChecks: 11, fraudConfirmed: 1 },
  { month: 'Aug', offersVerified: 68, pendingChecks: 14, fraudConfirmed: 3 },
  { month: 'Sep', offersVerified: 79, pendingChecks: 10, fraudConfirmed: 2 },
  { month: 'Oct', offersVerified: 94, pendingChecks: 13, fraudConfirmed: 4 },
  { month: 'Nov', offersVerified: 112, pendingChecks: 12, fraudConfirmed: 2 },
];

export const ADMIN_ENTITY_VERIFICATION_CHART = [
  { category: 'Offers', verified: 21, pending: 7, rejected: 3 },
  { category: 'Companies', verified: 2, pending: 3, rejected: 1 },
  { category: 'HR Accounts', verified: 3, pending: 1, rejected: 1 },
  { category: 'Fraud Cases', verified: 2, pending: 2, rejected: 1 },
];

/* ── API-ready async wrappers (replace mocks with Flask endpoints later) ── */

export async function fetchAdminDashboardApi() {
  await delay(250);
  // return api.get('/admin/overview');
  return { ok: true };
}

export async function updateCompanyVerificationApi(companyId, decision, reviewNote) {
  await delay(280);
  // return api.post(`/admin/companies/${companyId}/verify`, { decision, reviewNote });
  return {
    companyId,
    decision,
    reviewNote,
    reviewedAt: new Date().toISOString(),
  };
}

export async function resolveVerificationRequestApi(requestId, decision, adminNote) {
  await delay(260);
  // return api.post(`/admin/verification-requests/${requestId}`, { decision, adminNote });
  return {
    requestId,
    decision,
    adminNote,
    resolvedAt: new Date().toISOString(),
  };
}

export async function updateFraudReportApi(reportId, payload) {
  await delay(280);
  // return api.patch(`/admin/fraud-reports/${reportId}`, payload);
  return { reportId, ...payload };
}

export async function commitBlacklistCaseApi(payload) {
  await delay(300);
  // return api.post('/admin/blacklist', payload);
  return {
    ...payload,
    id: `BL-${Math.floor(505 + Math.random() * 490)}`,
    confirmedAt: new Date().toISOString().slice(0, 10),
  };
}

export async function updateBlacklistAppealApi(blacklistId, appealStatus, appealNote) {
  await delay(260);
  // return api.patch(`/admin/blacklist/${blacklistId}/appeal`, { appealStatus, appealNote });
  return { blacklistId, appealStatus, appealNote };
}

export async function updateAccountStatusApi(userType, userId, accountStatus, reason) {
  await delay(240);
  // return api.patch(`/admin/users/${userType}/${userId}/status`, { accountStatus, reason });
  return { userType, userId, accountStatus, reason };
}

export async function saveAdminSettingsApi(settingsPayload) {
  await delay(250);
  // return api.put('/admin/settings', settingsPayload);
  return settingsPayload;
}
