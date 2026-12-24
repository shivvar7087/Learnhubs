"""Private Supabase Storage access for resource PDFs."""

import os
from uuid import uuid4

from fastapi import HTTPException
from supabase import Client, create_client


class SupabaseStorage:
    def __init__(self) -> None:
        self.url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
        self.key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        self.bucket = os.getenv("SUPABASE_STORAGE_BUCKET", "learnhubs-files").strip()

    def _client(self) -> Client:
        if not self.url or not self.key or not self.bucket:
            raise RuntimeError("Supabase Storage is not configured.")
        return create_client(self.url, self.key)

    def upload(self, resource_id: str, contents: bytes) -> str:
        # The resource id is intentionally excluded from the key: even older
        # imported ids cannot influence an internal storage path.
        key = f"resources/{uuid4().hex}.pdf"
        bucket = self._client().storage.from_(self.bucket)
        try:
            bucket.upload(
                key,
                contents,
                {"content-type": "application/pdf", "cache-control": "3600", "upsert": "false"},
            )
        except Exception:
            # A transport failure can happen after the server accepted the
            # object. Best effort cleanup prevents that from becoming orphaned.
            try:
                bucket.remove([key])
            except Exception:
                pass
            raise
        return key

    def download(self, key: str) -> bytes:
        return self._client().storage.from_(self.bucket).download(key)

    def delete(self, key: str) -> None:
        self._client().storage.from_(self.bucket).remove([key])


storage = SupabaseStorage()


def storage_error() -> HTTPException:
    return HTTPException(status_code=503, detail="PDF storage is temporarily unavailable.")
