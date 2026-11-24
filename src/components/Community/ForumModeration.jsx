import React, { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Flag, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { dataService } from '../../services/dataService';
import { AsyncBoundary } from '../Common/AsyncStates';

const reasons = { spam: 'Spam', harassment: 'Harassment', scam: 'Scam', other: 'Other' };
const errorMessage = (error) =>
  error.response?.data?.message || error.message || 'Please try again.';

export function ReportForumContent({ postId, commentId, label }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const dialog = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const qc = useQueryClient();
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  const close = () => {
    dialog.current?.close();
    setOpen(false);
  };
  const report = useMutation({
    mutationFn: () => dataService.community.report({ postId, commentId, reason, details }),
    onSuccess: () => {
      close();
      qc.invalidateQueries({ queryKey: ['forum-reports'] });
    },
  });
  if (report.isSuccess)
    return (
      <span className="forum-report-feedback" role="status">
        {report.data.alreadyReported ? 'Already reported' : 'Report sent'}
      </span>
    );
  return (
    <div className="forum-report-control">
      <button
        type="button"
        className="forum-report-button"
        aria-haspopup="dialog"
        onClick={() => {
          report.reset();
          setReason('');
          setDetails('');
          setOpen(true);
        }}
      >
        <Flag /> {label}
      </button>
      {open && (
        <dialog
          ref={dialog}
          className="forum-report-dialog"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          onCancel={(event) => {
            event.preventDefault();
            if (!report.isPending) close();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget && !report.isPending) close();
          }}
        >
          <form
            className="forum-report-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (reason && !report.isPending) report.mutate();
            }}
          >
            <header>
              <h2 id={titleId}>Submit a report</h2>
              <button
                type="button"
                className="forum-report-close"
                aria-label="Close report"
                disabled={report.isPending}
                onClick={close}
              >
                <X aria-hidden="true" />
              </button>
            </header>
            <p id={descriptionId}>Choose a reason so the moderation team knows what to review.</p>
            <fieldset className="forum-report-reasons" disabled={report.isPending}>
              <legend>Reason</legend>
              {Object.entries(reasons).map(([value, text]) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="reason"
                    value={value}
                    checked={reason === value}
                    onChange={() => setReason(value)}
                  />
                  <span>{text}</span>
                </label>
              ))}
            </fieldset>
            <label className="forum-report-note">
              Details <span>(optional)</span>
              <textarea
                rows={3}
                maxLength={500}
                value={details}
                disabled={report.isPending}
                onChange={(event) => setDetails(event.target.value)}
              />
            </label>
            {report.error && <p role="alert">{errorMessage(report.error)}</p>}
            <footer>
              <button type="submit" disabled={!reason || report.isPending}>
                {report.isPending ? 'Sending…' : 'Send report'}
              </button>
            </footer>
          </form>
        </dialog>
      )}
    </div>
  );
}

function ReportCard({ report }) {
  const qc = useQueryClient();
  const [action, setAction] = useState(null);
  const [note, setNote] = useState('');
  const review = useMutation({
    mutationFn: () => dataService.community.reviewReport(report.id, { action, note }),
    onSuccess: () => {
      setAction(null);
      qc.invalidateQueries({ queryKey: ['forum-reports'] });
      qc.invalidateQueries({ queryKey: ['posts'] });
      qc.invalidateQueries({ queryKey: ['forum-post', report.postId] });
      qc.invalidateQueries({ queryKey: ['post-comments', report.postId] });
    },
  });
  const kind = report.commentId ? 'Comment or reply' : 'Post';
  return (
    <article className="forum-report-card">
      <header>
        <h3>
          {reasons[report.reason]} · {kind}
        </h3>
        <time dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleString()}</time>
      </header>
      <p>
        Posted by {report.author}
        {report.contentRemoved ? ' · Content removed' : ''}
      </p>
      <blockquote>{report.reportedBody}</blockquote>
      <Link
        className="forum-report-post-link"
        to={`/community?post=${encodeURIComponent(report.postId)}`}
        state={{ fromModeration: true }}
      >
        View post <ArrowRight aria-hidden="true" />
      </Link>
      {!report.contentRemoved && report.currentBody !== report.reportedBody && (
        <div>
          <p>Current version</p>
          <blockquote>{report.currentBody}</blockquote>
        </div>
      )}
      {report.details && <p className="forum-report-details">Report details: {report.details}</p>}
      {report.status !== 'pending' && (
        <p>
          {report.status === 'removed' ? 'Removed' : 'Dismissed'} on{' '}
          {new Date(report.reviewedAt).toLocaleString()}
          {report.reviewNote && ` · ${report.reviewNote}`}
        </p>
      )}
      {report.status === 'pending' && !action && (
        <div className="forum-review-actions">
          <button type="button" onClick={() => setAction('remove')}>
            {report.contentRemoved ? 'Mark as removed' : 'Remove content'}
          </button>
          <button type="button" onClick={() => setAction('dismiss')}>
            Dismiss report
          </button>
        </div>
      )}
      {action && (
        <form
          className="forum-review-form"
          onSubmit={(event) => {
            event.preventDefault();
            review.mutate();
          }}
        >
          {action === 'remove' && !report.contentRemoved && (
            <p>This hides the reported content and its replies.</p>
          )}
          <label>
            Note (optional)
            <textarea
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          {review.error && <p role="alert">{errorMessage(review.error)}</p>}
          <div className="forum-review-actions">
            <button type="submit" disabled={review.isPending}>
              {action === 'remove' ? 'Confirm removal' : 'Confirm dismissal'}
            </button>
            <button
              type="button"
              disabled={review.isPending}
              onClick={() => {
                review.reset();
                setAction(null);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

export function ForumModeration() {
  const [status, setStatus] = useState('pending');
  const [cursor, setCursor] = useState('0');
  const reports = useQuery({
    queryKey: ['forum-reports', status, cursor],
    queryFn: () => dataService.community.reports(status, cursor),
  });
  const items = reports.data?.items;
  return (
    <section className="forum-moderation">
      <h2>Forum reports</h2>
      <label>
        Status
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setCursor('0');
          }}
        >
          <option value="pending">Pending</option>
          <option value="removed">Removed</option>
          <option value="dismissed">Dismissed</option>
        </select>
      </label>
      <AsyncBoundary
        isLoading={reports.isLoading}
        error={reports.error}
        data={reports.data}
        onRetry={reports.refetch}
      >
        {items?.length === 0 && <p>No {status} reports on this page.</p>}
        {items?.map((report) => (
          <ReportCard key={report.id} report={report} />
        ))}
      </AsyncBoundary>
      <div className="forum-review-actions">
        {cursor !== '0' && (
          <button type="button" onClick={() => setCursor(String(Math.max(0, Number(cursor) - 20)))}>
            Previous page
          </button>
        )}
        {reports.data?.nextCursor && (
          <button type="button" onClick={() => setCursor(reports.data.nextCursor)}>
            Next page
          </button>
        )}
      </div>
    </section>
  );
}
