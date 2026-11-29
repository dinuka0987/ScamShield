"""Idempotent educational seed. Demo identities require --demo and explicit passwords."""

import argparse
import getpass
import os
from sqlalchemy import select, delete
from datetime import timedelta
from .db import SessionLocal, now
from .models import Content, User, Scan, Session, Token, ReportEvidence, Report
from .security import hasher
from .scanner import BRANDS

LESSONS = [
    (
        "phishing",
        "Recognize a phishing message",
        "Phishing uses a familiar identity to ask you to reveal information or act on a harmful link. A logo or a convincing display name is easy to copy.",
        "Read the full sender address and the actual hostname. Unexpected urgency, a request for credentials and an unfamiliar destination deserve independent verification. A misspelling alone does not establish fraud.",
        "Open the organization’s app yourself or use a contact from a statement you already trust. Do not reply to the message to verify it. If you entered a password, change it through the official service and revoke unfamiliar sessions.",
        "What is the best way to verify an unexpected login request?",
        "Open the official app yourself",
    ),
    (
        "shopping",
        "Check an unfamiliar online shop",
        "An attractive price is not evidence that a seller will deliver. Fraudulent shops may copy genuine product photographs, reviews and business details.",
        "Compare the price with established sellers. Look for a consistent business identity, a usable returns policy and independent feedback. A padlock only describes encryption, not the honesty of the seller.",
        "Prefer payment methods with a documented dispute process. Avoid transfers to personal accounts when dealing with an unknown shop. Save receipts and contact your payment provider promptly if delivery or billing seems fraudulent.",
        "Does HTTPS prove that a shop is honest?",
        "No",
    ),
    (
        "social-media",
        "Spot social account impersonation",
        "An account using a friend’s name and photo may be a copy or a compromised account. Follower counts and familiar conversation history are not proof that the current sender is your friend.",
        "Be cautious about sudden requests for money, login links, votes or codes. A second account claiming to be a friend should be verified before you share personal information.",
        "Call your friend using a number already saved in your contacts. Report impersonation through the platform’s reporting tools. If your own account is compromised, recover it through the official app and review connected devices.",
        "How should you check an urgent money request from a friend?",
        "Call a known number",
    ),
    (
        "fake-jobs",
        "Evaluate a job offer",
        "Job scams use attractive salaries and flexible work to collect fees, identity documents or bank information. Legitimate recruitment also requires personal information, so timing and independent checks matter.",
        "Look for a role listed on the employer’s independently found careers page. An offer without an interview or a requirement to pay for access is a warning sign. A corporate-looking email address can still be forged or compromised.",
        "Contact the employer through its public switchboard. Do not buy equipment using a cheque from an unknown recruiter or forward money for them. Share identity documents only after verifying the employer and the purpose.",
        "Should you pay a recruiter to unlock a guaranteed job?",
        "No",
    ),
    (
        "investment",
        "Question guaranteed returns",
        "All investments involve uncertainty. A promise of guaranteed large profits with little or no risk is a warning sign, even when accompanied by a professional dashboard or apparent testimonials.",
        "Pressure to invest immediately, secrecy, referral bonuses and difficulty withdrawing funds deserve scrutiny. A small successful withdrawal does not prove a platform is legitimate; scammers may use it to build trust.",
        "Check the relevant financial regulator independently and verify the exact legal entity and permissions. Avoid sending more money to release supposed profits. Seek independent advice before committing funds you cannot afford to lose.",
        "What should a guaranteed high-return claim trigger?",
        "Independent verification",
    ),
    (
        "banking",
        "Verify a bank warning",
        "A bank warning may look urgent and use your real name. Personal details can come from leaks and do not authenticate the sender. Caller ID can also be spoofed.",
        "Requests to move money to a “safe account,” install remote access software or disclose a PIN should raise concern. A bank’s name in a URL path or subdomain does not establish who controls the domain.",
        "End the conversation and contact the bank through its official app or the number printed on your card. If you shared credentials or made a transfer, contact the bank immediately using that trusted route.",
        "Where should you obtain the bank contact number?",
        "Your card or official app",
    ),
    (
        "otp",
        "Keep one-time codes private",
        "One-time passwords can authorize a login, password change or payment. Someone who already knows your password may still need the code to take over your account.",
        "Read what the code message says it authorizes. A request from “support,” a friend or a delivery agent does not make sharing it appropriate. Push approval requests you did not initiate also need attention.",
        "Never give a login or payment code to a person contacting you. Decline unexpected approval prompts. If you shared a code, use the official account recovery flow and revoke sessions; contact your bank if money is involved.",
        "Should you share a login code with unsolicited support?",
        "No",
    ),
    (
        "identity",
        "Reduce identity document exposure",
        "Identity documents can be used to impersonate you or support fraudulent applications. A request for a copy should have a clear purpose and come from a verified organization.",
        "Be wary of collecting documents before any meaningful job interview or asking for a selfie and identity card over a personal chat. Verify the organization’s retention and privacy policy.",
        "Use the organization’s verified secure submission channel. Where accepted, mark copies for their intended purpose without obscuring necessary details. If misuse is suspected, contact the relevant institution and local reporting authority.",
        "What should you establish before submitting an identity document?",
        "Recipient and purpose",
    ),
    (
        "romance",
        "Recognize relationship payment pressure",
        "Romance scammers build emotional trust, sometimes over months. They may use stolen photographs or generated images and avoid meaningful independent verification.",
        "Repeated emergencies, secrecy, investment suggestions and requests for money can be warning signs. A video call alone is not conclusive proof of identity because accounts and media can be manipulated.",
        "Discuss the situation with someone you trust before sending funds. Do not forward money for a person you only know online. Preserve evidence if fraud is suspected and contact the payment provider promptly.",
        "What is a sensible response to repeated emergency payment requests?",
        "Pause and seek trusted advice",
    ),
    (
        "qr",
        "Inspect a QR destination",
        "A QR code is simply another way to encode information, often a web address. Stickers can be placed over genuine codes at parking meters, shops or public notices.",
        "Inspect the displayed destination before opening it. A code may lead to a payment page or ask you to install an app. Do not assume its physical location makes it trustworthy.",
        "Use the official payment app or manually find the service when in doubt. Check the merchant name and amount before approving a payment. Never enter account credentials solely because a scanned code asks for them.",
        "Does a public location guarantee a QR code is trustworthy?",
        "No",
    ),
    (
        "crypto",
        "Avoid crypto recovery scams",
        "Cryptocurrency transfers are often difficult to reverse. Scammers use this property in fake investments, giveaways and recovery services promising to retrieve previously lost funds.",
        "Requests for a wallet recovery phrase or private key are especially dangerous. A recovery agent asking for another advance fee may be attempting a second scam. An apparent balance in a website can be fabricated.",
        "Keep private keys and recovery phrases offline and private. Verify wallet software from independently found official sources. Report losses through appropriate channels; do not send additional money based on a recovery guarantee.",
        "Should you share a wallet recovery phrase with support?",
        "No",
    ),
    (
        "deepfake",
        "Verify an unexpected voice request",
        "A familiar voice can be imitated with recorded or generated audio. Emotional urgency can make an unexpected request seem more credible.",
        "A call claiming that a relative is in danger may demand secrecy or immediate payment. A recognizable voice and caller ID do not independently prove who is speaking.",
        "Hang up and call the person through a known number. Check with another trusted contact. Families can agree on a private verification question, but continue to use independent contact routes if money is requested.",
        "What should you do after an unexpected urgent voice payment request?",
        "Call back through a known number",
    ),
    (
        "passwords",
        "Build stronger account protection",
        "Unique passwords limit the damage when one service is breached. A password manager can create and store long, random passwords without requiring you to memorize each one.",
        "Reusing a password lets attackers try it on other services. Security questions can also be weak when their answers are public or easy to guess. Never send a password in response to a message.",
        "Use a reputable password manager, enable device locks and keep recovery options current. If a password is exposed, replace it everywhere it was reused and review account sessions and recovery details.",
        "Should important accounts share a password?",
        "No",
    ),
    (
        "two-factor",
        "Understand two-factor authentication",
        "Two-factor authentication adds a second proof beyond a password. Authenticator apps, security keys and passkeys can reduce risk, though no method removes the need for careful verification.",
        "Attackers may ask for codes, send repeated approval prompts or create lookalike sign-in pages. Approving an unexpected prompt can give someone else access.",
        "Use phishing-resistant options such as passkeys or security keys where available. Store recovery codes securely and do not share them. Review unfamiliar devices after any suspicious sign-in notification.",
        "Should you approve a sign-in you did not initiate?",
        "No",
    ),
    (
        "privacy",
        "Share less when asking for help",
        "A scam screenshot may contain names, phone numbers, account balances, addresses or one-time codes. Uploading it to another service can disclose information beyond the suspicious message.",
        "Review screenshots before sharing. External reputation services receive the URL when you consent, and an AI provider receives submitted text when enabled. Private tokens in a URL may be sensitive.",
        "Crop or redact unnecessary details before submission. Use local analysis when you do not want to disclose content to a provider. Save scan history only when you need it and delete it when it is no longer useful.",
        "What should you do before sharing a scam screenshot?",
        "Remove unnecessary personal information",
    ),
]

SCENARIOS = [
    (
        "banking",
        "Bank account warning",
        "Your account is suspended. Send your OTP immediately to restore access.",
        "scam",
        "Banks do not need you to share a login code with a caller. Independently contact your bank.",
        "beginner",
    ),
    (
        "shopping",
        "Order update",
        "Your order is ready. Open the shop app you already use to see collection details. No payment is requested in this message.",
        "legitimate",
        "This example directs you to an independently opened app and requests no sensitive information. Real messages still need context.",
        "beginner",
    ),
    (
        "fake-jobs",
        "Remote job offer",
        "You are hired with no interview. Pay a training deposit by gift card today.",
        "scam",
        "An advance fee and gift-card payment request are strong warning signs.",
        "beginner",
    ),
    (
        "investment",
        "Investment group",
        "Guaranteed 30% weekly profit. Transfer crypto now; only three places remain.",
        "scam",
        "Guaranteed profits and urgency are pressure tactics.",
        "intermediate",
    ),
    (
        "otp",
        "Friend needs a code",
        "I accidentally sent my verification code to your number. Can you send it back?",
        "scam",
        "The code may authorize access to your own account. Never relay it.",
        "beginner",
    ),
    (
        "delivery",
        "Delivery fee",
        "Your parcel is held. Pay a fee through this unfamiliar link within 15 minutes.",
        "scam",
        "Use the courier’s independently opened tracking service to check.",
        "intermediate",
    ),
    (
        "romance",
        "Unexpected emergency",
        "We have never met, but please send money secretly for an emergency. I cannot call.",
        "scam",
        "Pause before paying and seek independent verification and trusted advice.",
        "intermediate",
    ),
    (
        "qr",
        "Parking sticker",
        "A new sticker covers the parking meter QR code and asks for your banking password.",
        "scam",
        "Payment services should not require your banking password through an unknown code.",
        "beginner",
    ),
    (
        "deepfake",
        "A familiar voice",
        "A caller sounds like your sibling and demands an urgent transfer while asking you not to call anyone else.",
        "scam",
        "Voices can be imitated. Call your sibling using a known contact.",
        "advanced",
    ),
    (
        "social-media",
        "Prize message",
        "You won a lottery you never entered. Pay a processing fee to claim it.",
        "scam",
        "Unexpected prizes with advance fees are a common scam pattern.",
        "beginner",
    ),
    (
        "phishing",
        "Security email",
        "Support asks you to install AnyDesk and show them your bank account to remove a virus.",
        "scam",
        "Unsolicited remote access requests can expose your device and money.",
        "intermediate",
    ),
    (
        "privacy",
        "Account settings",
        "Inside the official app you opened yourself, the settings page suggests enabling two-factor authentication.",
        "legitimate",
        "Independently opening the official app is a better verification route. This is a simulated context.",
        "advanced",
    ),
    (
        "identity",
        "Document request",
        "A stranger offering a prize requests an identity card and selfie through a personal chat.",
        "scam",
        "Verify the organization and purpose before sharing identity documents.",
        "intermediate",
    ),
]


def seed(db):
    for brand, domains in BRANDS.items():
        if not db.scalar(select(Content).where(Content.slug == brand)):
            db.add(
                Content(
                    kind="brand",
                    slug=brand,
                    title=brand.title(),
                    category="brand",
                    published=True,
                    data={"domains": domains},
                )
            )
    for category, title, intro, signals, actions, question, answer in LESSONS:
        slug = category + "-safety"
        if not db.scalar(select(Content).where(Content.slug == slug)):
            db.add(
                Content(
                    kind="article",
                    slug=slug,
                    title=title,
                    category=category,
                    published=True,
                    data={
                        "body": intro + "\n\n" + signals + "\n\n" + actions,
                        "difficulty": "beginner",
                        "reading_minutes": 3,
                        "question": question,
                        "options": [answer, "Trust the message immediately"],
                        "answer": answer,
                        "explanation": actions,
                        "tip": "Verify using an independent official channel.",
                        "language": "en",
                    },
                )
            )
    for index, (category, title, body, answer, explanation, difficulty) in enumerate(
        SCENARIOS
    ):
        slug = f"scenario-{index + 1}"
        if not db.scalar(select(Content).where(Content.slug == slug)):
            db.add(
                Content(
                    kind="scenario",
                    slug=slug,
                    title=title,
                    category=category,
                    published=True,
                    data={
                        "body": body,
                        "answer": answer,
                        "explanation": explanation,
                        "tip": "Pause, check independently and protect private information.",
                        "difficulty": difficulty,
                        "simulation": True,
                    },
                )
            )
    for category, *_ in LESSONS:
        if not db.scalar(select(Content).where(Content.slug == "category-" + category)):
            db.add(
                Content(
                    kind="category",
                    slug="category-" + category,
                    title=category.replace("-", " ").title(),
                    category=category,
                    published=True,
                    data={},
                )
            )
    db.commit()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--admin", help="Create a verified administrator email")
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("--cleanup", action="store_true")
    args = parser.parse_args()
    with SessionLocal() as db:
        if args.cleanup:
            cutoff = now() - timedelta(days=int(os.getenv("SCAN_RETENTION_DAYS", "30")))
            db.execute(delete(Scan).where(Scan.created_at < cutoff))
            db.execute(delete(Session).where(Session.expires_at < now()))
            db.execute(delete(Token).where(Token.expires_at < now()))
            expired_evidence = db.scalars(
                select(ReportEvidence).where(ReportEvidence.created_at < cutoff)
            ).all()
            for evidence in expired_evidence:
                report = db.get(Report, evidence.report_id)
                if report:
                    report.details = {
                        key: value
                        for key, value in report.details.items()
                        if key != "has_evidence"
                    }
                db.delete(evidence)
            db.commit()
        else:
            seed(db)
            if args.admin or args.demo:
                if os.getenv("APP_ENV") == "production" and args.demo:
                    raise SystemExit("Demo mode is forbidden in production.")
                email = args.admin or "demo@example.com"
                if db.scalar(select(User).where(User.email == email.lower())):
                    raise SystemExit("Account already exists; no changes made.")
                password = getpass.getpass("New account password (12+ characters): ")
                if len(password) < 12 or len(password) > 128:
                    raise SystemExit("Password must be 12–128 characters.")
                db.add(
                    User(
                        email=email.lower(),
                        name="Administrator" if args.admin else "Demo User",
                        password_hash=hasher.hash(password),
                        verified=True,
                        role="admin" if args.admin else "user",
                    )
                )
                db.commit()
    print("Seed/maintenance complete.")
