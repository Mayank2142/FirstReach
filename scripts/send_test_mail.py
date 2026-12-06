"""Send one reviewed MIME message for the local, fixed-recipient FirstReach API."""

import base64
import json
import os
import smtplib
import ssl
import sys
import uuid
from email.message import EmailMessage
from email.policy import SMTP


def main():
    data = json.load(sys.stdin.buffer)
    sender = os.environ["OWNER_FROM"]
    owner = os.environ["OWNER_TEST_TO"]
    if data["to"] != owner or data["from"] != sender:
        raise ValueError("Recipient or sender differs from the owner configuration")

    message = EmailMessage(policy=SMTP)
    message["From"] = sender
    message["To"] = owner
    message["Subject"] = data["subject"]
    message_id = f"<{uuid.uuid4()}@proofr.local>"
    message["Message-ID"] = message_id
    message.set_type("text/plain")
    message.set_param("charset", "utf-8")
    message["Content-Transfer-Encoding"] = "base64"
    message.set_payload(base64.encodebytes(data["text"].encode("utf-8")).decode("ascii"))

    host = os.environ["SMTP_HOST"]
    port = int(os.environ["SMTP_PORT"])
    mode = os.environ.get("SMTP_MODE", "starttls")
    user = os.environ.get("SMTP_USER")
    password = os.environ.get("SMTP_PASSWORD")
    if bool(user) != bool(password):
        raise ValueError("SMTP credentials are incomplete")

    if mode == "ssl":
        client = smtplib.SMTP_SSL(host, port, local_hostname="localhost", context=ssl.create_default_context(), timeout=6)
    elif mode == "starttls" or (mode == "loopback_fixture" and host == "127.0.0.1" and not user):
        client = smtplib.SMTP(host, port, local_hostname="localhost", timeout=6)
    else:
        raise ValueError("Use TLS for an external SMTP connection")

    try:
        with client:
            if mode == "starttls":
                client.starttls(context=ssl.create_default_context())
            if user:
                client.login(user, password)
            client.sendmail(sender, [owner], message.as_bytes())
    except (smtplib.SMTPRecipientsRefused, smtplib.SMTPSenderRefused, smtplib.SMTPDataError):
        print(json.dumps({"rejected": True}))
        return

    print(json.dumps({"messageId": message_id}))


if __name__ == "__main__":
    try:
        main()
    except (KeyError, ValueError, OSError, smtplib.SMTPException):
        sys.exit(1)
