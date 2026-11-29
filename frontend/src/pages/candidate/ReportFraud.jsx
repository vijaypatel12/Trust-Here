import Card from '../../components/Card';
import Badge from '../../components/Badge';
import FraudReportForm from '../../components/fraud/FraudReportForm';
import { useCandidate } from '../../context/CandidateContext';
import { formatDate } from '../../utils/helpers';
import { FileText } from 'lucide-react';

export default function ReportFraud() {
  const { offers, fraudReports, addFraudReport } = useCandidate();

  const handleCreateReport = async (reportPayload) => {
    return await addFraudReport(reportPayload);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Fraud Reporting (Module 3)</h1>
        <p className="mt-1 text-sm text-gray-500">
          Flag suspicious recruiters, duplicate offer templates, or upfront fee scams with supporting evidence attachments.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Module 3: Fraud Report Form */}
        <div className="lg:col-span-7">
          <FraudReportForm
            offers={offers}
            onSubmitReport={handleCreateReport}
            title="Submit Fraud Report"
            subtitle="Reports are routed to OfferTrust Trust & Safety for forensic evidence investigation."
          />
        </div>

        {/* Past Reports List */}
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
                fraudReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl border border-gray-100 bg-gray-50/80 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-navy-900">
                            {rep.companyName || rep.companyClaimed}
                          </p>
                          {rep.reportType && (
                            <Badge color="accent" size="sm">
                              {rep.reportType}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-gray-500">{rep.recruiterContact}</p>
                      </div>
                      <Badge
                        color={rep.status === 'Confirmed Fraud' ? 'danger' : 'warning'}
                        size="sm"
                      >
                        {rep.status}
                      </Badge>
                    </div>

                    <p className="mt-2 text-xs text-gray-600 line-clamp-3">
                      {rep.description || rep.summary}
                    </p>

                    {rep.evidenceFiles && rep.evidenceFiles.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {rep.evidenceFiles.map((ev) => (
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
                      <span className="font-mono">{rep.id}</span>
                      <span>{formatDate(rep.submittedAt)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
