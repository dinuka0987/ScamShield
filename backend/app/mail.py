import os
import smtplib
import secrets
from pathlib import Path
from email.message import EmailMessage
from abc import ABC, abstractmethod


class EmailProvider(ABC):
    @abstractmethod
    def send_email(self, to, subject, body): ...


class ConfiguredEmail(EmailProvider):
    def send_email(self, to, subject, body):
        host = os.getenv("SMTP_HOST")
        if not host:
            if os.getenv("APP_ENV", "development") == "production":
                raise RuntimeError("Email delivery is not configured.")
            directory = Path("backend/outbox")
            directory.mkdir(parents=True, exist_ok=True)
            (directory / (secrets.token_hex(16) + ".txt")).write_text(
                f"To: {to}\nSubject: {subject}\n\n{body}", encoding="utf-8"
            )
            return
        message = EmailMessage()
        message["From"] = os.environ["SMTP_FROM"]
        message["To"] = to
        message["Subject"] = subject
        message.set_content(body)
        with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587")), timeout=10) as smtp:
            smtp.starttls()
            if os.getenv("SMTP_USER"):
                smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
            smtp.send_message(message)


EMAIL = ConfiguredEmail()
