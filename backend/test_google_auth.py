"""Offline HTTP tests using real signed ID tokens, a local certificate and SQLite.
Run: python -m unittest test_google_auth -v. No Google/SMTP/production DB calls.
"""
import json
import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import jwt
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from fastapi import FastAPI
from fastapi.testclient import TestClient
from google.auth.exceptions import TransportError
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import google_auth
from models import User
from order_routes import get_db
from security import JWT_ALGORITHM, JWT_SECRET_KEY

CLIENT_ID = "balance-test.apps.googleusercontent.com"
NONCE = "balance-nonce-for-tests-1234567890"


class GoogleAuthTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "BALANCE Test Key")])
        now = datetime.now(timezone.utc)
        cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name)
                .public_key(cls.key.public_key()).serial_number(x509.random_serial_number())
                .not_valid_before(now-timedelta(days=1)).not_valid_after(now+timedelta(days=1))
                .sign(cls.key, hashes.SHA256()))
        cls.certificate = cert.public_bytes(serialization.Encoding.PEM).decode()

    def setUp(self):
        self.engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        User.__table__.create(self.engine)
        self.db = Session(self.engine)
        app = FastAPI()
        app.include_router(google_auth.router)
        app.dependency_overrides[get_db] = lambda: self.db
        self.client = TestClient(app)
        self.enterContext(patch.dict(os.environ, {"GOOGLE_WEB_CLIENT_ID": CLIENT_ID, "GOOGLE_CLIENT_IDS": ""}))
        response = type("CertResponse", (), {"status": 200, "data": json.dumps({"test-key": self.certificate}).encode()})()
        self.enterContext(patch.object(google_auth.google_requests, "Request", return_value=lambda *a, **kw: response))
        self.welcome = self.enterContext(patch.object(google_auth, "send_welcome_email"))

    def tearDown(self):
        self.client.close()
        self.db.close()
        self.engine.dispose()

    def token(self, **overrides):
        now = int(datetime.now(timezone.utc).timestamp())
        claims = {"iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": "google-user-123",
                  "email": "balance-qa@gmail.com", "email_verified": True, "name": "Google QA",
                  "iat": now-5, "exp": now+300, "nonce": NONCE}
        claims.update(overrides)
        return jwt.encode(claims, self.key, algorithm="RS256", headers={"kid": "test-key"})

    def login(self, token=None, **body):
        return self.client.post("/auth/google", json={"id_token": token or self.token(), **body})

    def test_public_config(self):
        self.assertEqual(self.client.get("/auth/google/config").json(), {"configured": True, "web_client_id": CLIENT_ID})

    def test_new_and_returning_users_get_valid_balance_sessions(self):
        response = self.login(nonce=NONCE)
        self.assertEqual(response.status_code, 200, response.text)
        result = response.json()
        claims = jwt.decode(result["access_token"], JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
        self.assertEqual(claims["sub"], str(result["user"]["id"]))
        self.assertEqual(result["user"]["auth_provider"], "google")
        self.assertNotIn("google_sub", result["user"])
        self.assertNotIn("password_hash", result["user"])
        self.assertEqual(self.login().json()["user"]["id"], result["user"]["id"])
        self.assertEqual(len(self.db.scalars(select(User)).all()), 1)
        self.welcome.assert_called_once()

    def test_rejects_invalid_claims(self):
        for claims in [{"exp": 1}, {"aud": "another-app"}, {"iss": "https://attacker.example"},
                       {"email_verified": False}, {"email_verified": "true"}, {"sub": ""}, {"email": ""}]:
            with self.subTest(claims=claims):
                self.assertEqual(self.login(self.token(**claims)).status_code, 401)
        self.assertEqual(len(self.db.scalars(select(User)).all()), 0)

    def test_rejects_tampered_signature(self):
        header, payload, signature = self.token().split('.')
        claims = json.loads(jwt.utils.base64url_decode(payload))
        claims['sub'] = 'attacker-subject'
        payload = jwt.utils.base64url_encode(json.dumps(claims).encode()).decode()
        self.assertEqual(self.login(f'{header}.{payload}.{signature}').status_code, 401)

    def test_rejects_nonce_mismatch(self):
        self.assertEqual(self.login(nonce="wrong-nonce-value-12345").status_code, 401)

    def test_rejects_unsigned_token(self):
        fake = jwt.encode({"sub": "forged", "email": "balance-qa@gmail.com"}, key="", algorithm="none")
        self.assertEqual(self.login(fake).status_code, 401)

    def test_missing_configuration_fails_closed(self):
        with patch.dict(os.environ, {"GOOGLE_WEB_CLIENT_ID": "", "GOOGLE_CLIENT_IDS": ""}):
            self.assertEqual(self.login().status_code, 503)
            self.assertFalse(self.client.get("/auth/google/config").json()["configured"])

    def test_google_outage_is_retryable(self):
        with patch.object(google_auth.google_id_token, "verify_oauth2_token", side_effect=TransportError("offline")):
            self.assertEqual(self.login().status_code, 503)

    def test_verified_gmail_link_preserves_password(self):
        self.db.add(User(full_name="Existing", email="balance-qa@gmail.com", password_hash="existing-hash", auth_provider="email"))
        self.db.commit()
        self.assertEqual(self.login().status_code, 200)
        self.assertEqual(self.db.scalar(select(User)).password_hash, "existing-hash")
        self.welcome.assert_not_called()

    def test_never_replaces_another_google_identity(self):
        self.db.add(User(full_name="Existing", email="balance-qa@gmail.com", password_hash=None, auth_provider="google", google_sub="other"))
        self.db.commit()
        self.assertEqual(self.login().status_code, 409)
        self.assertEqual(self.db.scalar(select(User)).google_sub, "other")

    def test_external_email_requires_existing_signin(self):
        self.db.add(User(full_name="Existing", email="qa@example.com", password_hash="hash", auth_provider="email"))
        self.db.commit()
        self.assertEqual(self.login(self.token(email="qa@example.com")).status_code, 409)
        self.assertIsNone(self.db.scalar(select(User)).google_sub)


if __name__ == "__main__":
    unittest.main()
