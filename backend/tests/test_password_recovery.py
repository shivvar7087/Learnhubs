import hashlib
import os
import time
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app import main
from backend.app.database import Base, get_db
from backend.app.models import PasswordResetToken, User
from backend.app.security import hash_password, verify_password


class PasswordRecoveryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        cls.session_factory = sessionmaker(bind=cls.engine)
        Base.metadata.create_all(bind=cls.engine)

        def override_get_db():
            db = cls.session_factory()
            try:
                yield db
            finally:
                db.close()

        main.app.dependency_overrides[get_db] = override_get_db
        cls.env_patch = patch.dict(
            os.environ,
            {
                "JWT_SECRET_KEY": "test-secret-key-with-at-least-32-characters",
                "SMTP_HOST": "smtp.example.test",
                "SMTP_FROM_EMAIL": "support@example.test",
                "FRONTEND_URL": "https://learnhubs.example",
            },
        )
        cls.env_patch.start()
        cls.client = TestClient(main.app)

    @classmethod
    def tearDownClass(cls):
        main.app.dependency_overrides.pop(get_db, None)
        cls.env_patch.stop()
        Base.metadata.drop_all(bind=cls.engine)
        cls.engine.dispose()

    def setUp(self):
        self.db = self.session_factory()
        self.user = User(
            id="recovery-user",
            name="Recovery User",
            email="recovery@example.test",
            password_hash=hash_password("old password long enough"),
            role="student",
        )
        self.db.add(self.user)
        self.db.commit()

    def tearDown(self):
        self.db.query(PasswordResetToken).delete()
        self.db.query(User).delete()
        self.db.commit()
        self.db.close()

    def test_request_is_generic_and_reset_token_is_one_time(self):
        with patch("backend.app.auth_routes.send_password_reset_email") as send_email:
            existing = self.client.post(
                "/api/auth/password-reset/request",
                json={"email": self.user.email},
            )
            unknown = self.client.post(
                "/api/auth/password-reset/request",
                json={"email": "unknown@example.test"},
            )

        self.assertEqual(existing.status_code, 200)
        self.assertEqual(existing.json(), unknown.json())
        self.assertNotIn("token", existing.json())
        send_email.assert_called_once()
        reset_url = send_email.call_args.args[1]
        token = parse_qs(urlparse(reset_url).query)["token"][0]
        self.assertTrue(reset_url.startswith("https://learnhubs.example/reset-password/"))

        completed = self.client.post(
            "/api/auth/password-reset/complete",
            json={"token": token, "password": "new password long enough"},
        )
        replay = self.client.post(
            "/api/auth/password-reset/complete",
            json={"token": token, "password": "another password long enough"},
        )

        self.assertEqual(completed.status_code, 200)
        self.assertEqual(replay.status_code, 400)
        self.db.refresh(self.user)
        self.assertTrue(verify_password("new password long enough", self.user.password_hash))
        self.assertFalse(verify_password("old password long enough", self.user.password_hash))

    def test_expired_token_cannot_change_password(self):
        token = "expired-reset-token-value-123456"
        self.db.add(
            PasswordResetToken(
                token_hash=hashlib.sha256(token.encode()).hexdigest(),
                user_id=self.user.id,
                expires_at=int(time.time()) - 1,
            )
        )
        self.db.commit()

        response = self.client.post(
            "/api/auth/password-reset/complete",
            json={"token": token, "password": "new password long enough"},
        )

        self.assertEqual(response.status_code, 400)
        self.db.refresh(self.user)
        self.assertTrue(verify_password("old password long enough", self.user.password_hash))

    def test_request_requires_smtp_configuration(self):
        with patch.dict(os.environ, {"SMTP_HOST": "", "SMTP_FROM_EMAIL": ""}):
            response = self.client.post(
                "/api/auth/password-reset/request",
                json={"email": self.user.email},
            )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.db.query(PasswordResetToken).count(), 0)
