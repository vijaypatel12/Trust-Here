import { FileText } from 'lucide-react';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import PageHeader from '../../components/common/PageHeader';
import FraudReportForm from '../../components/fraud/FraudReportForm';
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';

/**
 * Summary of one fraud report the candidate has submitted.
 *
 * @param {object} props
 * @param {object} props.report - Submitted fraud report record.
 */
function SubmittedReportItem({ report }) {
  const hasEvidence = report.evidenceFiles && report.evidenceFiles.length > 0;

  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50/80 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-navy-900">
              {report.companyName || report.companyClaimed}
            </p>
            {report.reportType && (
              <Badge color="accent" size="sm">
                {report.reportType}
              </Badge>
            )}
          </div>
          <p className="text-xs text-gray-500">{report.recruiterContact}</p>
        </div>
        <Badge color={report.status === 'Confirmed Fraud' ? 'danger' : 'warning'} size="sm">
          {report.status}
        </Badge>
      </div>

      <p className="mt-2 text-xs text-gray-600 line-clamp-3">
        {report.description || report.summary}
      </p>

      {hasEvidence && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {report.evidenceFiles.map((ev) => (
            <span
              key={ev.id || ev.name}
              className="inline-flex items-center gap-1 rounded-md bg-white border border-gray-200 px-2 py-0.5 text-[10px] font-medium text-navy-700"
            >
              <FileText className="h-3 w-3" />
              {ev.name}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between text-[11px] text-gray-400">
        <span className="font-mono">{report.id}</span>
        <span>{formatDate(report.submittedAt)}</span>
      </div>
    </div>
  );
}

/**
 * Candidate fraud reporting page: the report form alongside the list of
 * reports the candidate has already submitted.
 */
export default function ReportFraud() {
  const { offers, fraudReports, addFraudReport } = useCandidate();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fraud Reporting (Module 3)"
        description="Flag suspicious recruiters, duplicate offer templates, or upfront fee scams with supporting evidence attachments."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <FraudReportForm
            offers={offers}
            onSubmitReport={addFraudReport}
            title="Submit Fraud Report"
            subtitle="Reports are routed to OfferTrust Trust & Safety for forensic evidence investigation."
          />
        </div>

        <div className="lg:col-span-5">
          <Card>
            <Card.Header>
              <div>
                <Card.Title>Your Submitted Reports</Card.Title>
                <Card.Description>Track Trust &amp; Safety investigation status</Card.Description>
              </div>
              <Badge color="navy" size="sm">{fraudReports.length} Submitted</Badge>
            </Card.Header>

            <div className="space-y-3">
              {fraudReports.length === 0 ? (
                <p className="rounded-xl bg-gray-50 p-6 text-center text-xs text-gray-500">
                  You haven&apos;t submitted any fraud reports yet.
                </p>
              ) : (
                fraudReports.map((report) => (
                  <SubmittedReportItem key={report.id} report={report} />
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
