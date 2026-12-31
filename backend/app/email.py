import os
import smtplib
import ssl
from email.message import EmailMessage


def smtp_is_configured() -> bool:
    return bool(os.getenv("SMTP_HOST") and os.getenv("SMTP_FROM_EMAIL"))


def send_password_reset_email(recipient: str, reset_url: str) -> None:
    host = os.environ["SMTP_HOST"]
    sender = os.environ["SMTP_FROM_EMAIL"]
    port = int(os.getenv("SMTP_PORT", "587"))
    use_ssl = os.getenv("SMTP_USE_SSL", "").lower() == "true"
    starttls = os.getenv("SMTP_STARTTLS", "true").lower() == "true"
    username = os.getenv("SMTP_USERNAME", "")
    password = os.getenv("SMTP_PASSWORD", "")

    if bool(username) != bool(password):
        raise ValueError("SMTP_USERNAME and SMTP_PASSWORD must be set together.")
    if use_ssl and starttls:
        raise ValueError("SMTP_USE_SSL and SMTP_STARTTLS cannot both be enabled.")

    message = EmailMessage()
    message["Subject"] = "Reset your LearnHubs password"
    message["From"] = sender
    message["To"] = recipient
    message.set_content(
        "We received a request to reset your LearnHubs password.\n\n"
        f"Choose a new password using this link (valid for 30 minutes):\n{reset_url}\n\n"
        "If you did not request this, you can ignore this email."
    )

    context = ssl.create_default_context()
    if use_ssl:
        with smtplib.SMTP_SSL(host, port, timeout=10, context=context) as server:
            if username:
                server.login(username, password)
            server.send_message(message)
        return

    with smtplib.SMTP(host, port, timeout=10) as server:
        if starttls:
            server.starttls(context=context)
        if username:
            server.login(username, password)
        server.send_message(message)
