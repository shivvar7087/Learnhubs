import unittest
from io import BytesIO
from unittest.mock import patch

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app import main
from backend.app.database import Base, get_db
from backend.app.models import Resource


def make_test_pdf() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    contents = BytesIO()
    writer.write(contents)
    return contents.getvalue()


class PdfDeliveryTests(unittest.TestCase):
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
        cls.client = TestClient(main.app)

    @classmethod
    def tearDownClass(cls):
        main.app.dependency_overrides.pop(get_db, None)
        Base.metadata.drop_all(bind=cls.engine)
        cls.engine.dispose()

    def setUp(self):
        self.db = self.session_factory()
        self.db.add(
            Resource(
                id="test-resource",
                title="Test paper",
                course="Test course",
                code="TEST101",
                type="Question Paper",
                pages=1,
                file_name="Test paper.pdf",
                file_path="resources/test-paper.pdf",
                uploaded=True,
            )
        )
        self.db.commit()
        self.pdf = make_test_pdf()

    def tearDown(self):
        self.db.query(Resource).delete()
        self.db.commit()
        self.db.close()

    def test_preview_is_inline_and_download_is_attachment(self):
        with patch.object(main.storage, "download", return_value=self.pdf):
            preview = self.client.get("/api/resources/test-resource/file")
            download = self.client.get("/api/resources/test-resource/file?download=true")

        self.assertEqual(preview.status_code, 200)
        self.assertEqual(preview.headers["content-type"], "application/pdf")
        self.assertTrue(preview.headers["content-disposition"].startswith("inline;"))
        self.assertEqual(preview.content, self.pdf)
        self.assertEqual(download.status_code, 200)
        self.assertTrue(download.headers["content-disposition"].startswith("attachment;"))
        self.assertEqual(download.content, self.pdf)

    def test_missing_resource_and_storage_object_return_404(self):
        missing_resource = self.client.get("/api/resources/missing/file")
        with patch.object(main.storage, "download", side_effect=RuntimeError("Object not found")):
            missing_file = self.client.get("/api/resources/test-resource/file")

        self.assertEqual(missing_resource.status_code, 404)
        self.assertEqual(missing_file.status_code, 404)

    def test_storage_outage_and_corrupt_pdf_have_specific_errors(self):
        with patch.object(main.storage, "download", side_effect=RuntimeError("Storage unavailable")):
            outage = self.client.get("/api/resources/test-resource/file")
        with patch.object(main.storage, "download", side_effect=RuntimeError("Bucket not found")):
            missing_bucket = self.client.get("/api/resources/test-resource/file")
        with patch.object(main.storage, "download", return_value=b"not a PDF"):
            corrupt = self.client.get("/api/resources/test-resource/file")

        self.assertEqual(outage.status_code, 503)
        self.assertEqual(missing_bucket.status_code, 503)
        self.assertEqual(corrupt.status_code, 422)
