"""Only used by the isolated Playwright harness; never an application startup hook."""

import os
from backend.app.db import SessionLocal
from backend.app.seed import seed
from backend.app.models import User
from backend.app.security import hasher

if os.getenv("SCAMSHIELD_E2E") != "1":
    raise SystemExit("Explicit E2E harness environment required.")
with SessionLocal() as db:
    seed(db)
    for email, role in [
        ("user@e2e.example.com", "user"),
        ("admin@e2e.example.com", "admin"),
    ]:
        db.add(
            User(
                email=email,
                name="E2E " + role,
                password_hash=hasher.hash("e2e-only-password-123!"),
                verified=True,
                role=role,
            )
        )
    db.commit()
