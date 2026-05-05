"""
Notification service: in-app bell notifications + async email delivery.

Email failures are logged but never propagate — a broken SMTP server must
not prevent expense reports from advancing through the approval workflow.
"""
import asyncio
import html
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.notification import Notification
from app.models.user import User

logger = logging.getLogger(__name__)
settings = get_settings()


# ── In-app notifications ─────────────────────────────────────────────────────

async def create_notification(
    db: AsyncSession,
    *,
    user_id: int,
    title: str,
    message: str,
    report_id: int | None = None,
) -> Notification:
    notif = Notification(user_id=user_id, title=title, message=message, report_id=report_id)
    db.add(notif)
    await db.flush()
    return notif


# ── Email delivery ───────────────────────────────────────────────────────────

def _build_email(to_email: str, subject: str, body_html: str) -> MIMEMultipart:
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = settings.smtp_from
    msg["To"] = to_email
    msg.attach(MIMEText(body_html, "html"))
    return msg


def _send_email_sync(to_email: str, subject: str, body_html: str) -> None:
    msg = _build_email(to_email, subject, body_html)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port) as smtp:
        if settings.smtp_tls:
            smtp.starttls()
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password)
        smtp.sendmail(settings.smtp_from, [to_email], msg.as_string())


async def _send_email(to_email: str, subject: str, body_html: str) -> None:
    """Fire-and-forget email; SMTP failures are logged but never re-raised."""
    if not settings.smtp_user:
        logger.info("Email (SMTP not configured) → %s: %s", to_email, subject)
        return
    try:
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, _send_email_sync, to_email, subject, body_html)
    except Exception as exc:
        logger.error("Failed to send email to %s: %s", to_email, exc)


def _report_url(report_id: int) -> str:
    return f"{settings.app_base_url}/expenses/{report_id}"


def _email_footer(report_id: int, link_label: str = "View Report") -> str:
    url = html.escape(_report_url(report_id))
    return f'<p style="margin-top:16px"><a href="{url}">{link_label}</a></p>'


# ── Notification helpers ─────────────────────────────────────────────────────

async def notify_submitted(db: AsyncSession, report, approver: User) -> None:
    """Notify the next approver that a report is waiting for their review."""
    submitter_name = html.escape(report.submitter.full_name)
    report_title = html.escape(report.title)
    title = f"Awaiting Your Approval: {report.report_number}"
    message = (
        f"{report.submitter.full_name} submitted '{report.title}' "
        f"({report.report_number}) for your approval."
    )
    await create_notification(db, user_id=approver.id, title=title, message=message, report_id=report.id)
    body = (
        f"<p><strong>{submitter_name}</strong> submitted "
        f"<em>{report_title}</em> ({html.escape(report.report_number)}) for your approval.</p>"
        + _email_footer(report.id, "Review Report")
    )
    await _send_email(approver.email, title, body)


async def notify_approved(db: AsyncSession, report, submitter: User) -> None:
    """Notify the submitter that their report has been fully approved."""
    title = f"Expense Report Approved: {report.report_number}"
    message = (
        f"Your expense report '{report.title}' ({report.report_number}) "
        "has been fully approved."
    )
    await create_notification(db, user_id=submitter.id, title=title, message=message, report_id=report.id)
    body = f"<p>{html.escape(message)}</p>" + _email_footer(report.id)
    await _send_email(submitter.email, title, body)


async def notify_rejected(db: AsyncSession, report, submitter: User, reason: str) -> None:
    """Notify the submitter that their report was rejected and why."""
    title = f"Expense Report Rejected: {report.report_number}"
    message = (
        f"Your expense report '{report.title}' ({report.report_number}) was rejected. "
        f"Reason: {reason}"
    )
    await create_notification(db, user_id=submitter.id, title=title, message=message, report_id=report.id)
    body = (
        f"<p>Your expense report <strong>{html.escape(report.report_number)}</strong> "
        f"(<em>{html.escape(report.title)}</em>) was rejected.</p>"
        f"<p><strong>Reason:</strong> {html.escape(reason)}</p>"
        + _email_footer(report.id)
    )
    await _send_email(submitter.email, title, body)
