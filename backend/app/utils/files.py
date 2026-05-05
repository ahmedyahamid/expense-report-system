"""
File upload utilities: magic-byte validation and safe storage.

Receipt files are stored as UUID-named files to prevent path traversal.
Only the generated filename is persisted in the DB; the full filesystem
path is never returned to the client.
"""
import os
import re
import uuid
import logging

import aiofiles
from fastapi import HTTPException, UploadFile

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

# Allowed MIME types (used for a quick initial check before magic bytes)
_ALLOWED_CONTENT_TYPES = frozenset({
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
})

# Magic-byte signatures: maps MIME type → list of byte-prefix patterns that prove the file type.
# We check the actual file content, not just the Content-Type header.
_MAGIC_BYTES: dict[str, list[bytes]] = {
    "image/jpeg": [b"\xff\xd8\xff"],
    "image/png":  [b"\x89PNG\r\n\x1a\n"],
    "image/webp": [b"RIFF"],      # RIFF....WEBP; we verify the WEBP marker below
    "application/pdf": [b"%PDF-"],
}

# Only allow alphanumeric + safe extension characters in the extension part
_SAFE_EXT_RE = re.compile(r"^[a-zA-Z0-9]{1,10}$")


def _verify_magic_bytes(content: bytes, content_type: str) -> bool:
    """Return True if file bytes match the declared content_type."""
    patterns = _MAGIC_BYTES.get(content_type, [])
    if not patterns:
        return False

    # Special case: WEBP files start with RIFF and have 'WEBP' at offset 8
    if content_type == "image/webp":
        return content[:4] == b"RIFF" and content[8:12] == b"WEBP"

    return any(content[:len(p)] == p for p in patterns)


def _safe_extension(original_filename: str) -> str:
    """Extract a safe, lowercase file extension from the original filename."""
    if "." in original_filename:
        ext = original_filename.rsplit(".", 1)[-1].lower()
        if _SAFE_EXT_RE.match(ext):
            return ext
    return "bin"


async def save_receipt(file: UploadFile) -> tuple[str, str]:
    """
    Validate and persist an uploaded receipt file.

    Returns:
        (stored_filename, original_filename)
        stored_filename is the UUID-based name saved on disk (e.g. "a3f1...c9.jpg").
        Callers should persist this value; the full path is computed on demand via
        `receipt_full_path()`.  The public URL is `/uploads/{stored_filename}`.

    Raises:
        HTTPException 400 if the file type is invalid or the file is too large.
    """
    # 1. Quick Content-Type gate (client-supplied, so not trusted alone)
    if file.content_type not in _ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Receipt must be a JPEG, PNG, WEBP, or PDF file",
        )

    content = await file.read()

    # 2. Size check
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"Receipt file is too large (maximum {settings.max_upload_size_mb} MB)",
        )

    # 3. Magic-byte validation — prevents MIME-type spoofing
    if not _verify_magic_bytes(content, file.content_type):
        raise HTTPException(
            status_code=400,
            detail="Receipt file content does not match the declared file type",
        )

    # 4. Write with a UUID filename so the stored name never reflects user input
    ext = _safe_extension(file.filename or "")
    stored_filename = f"{uuid.uuid4().hex}.{ext}"
    dest_path = receipt_full_path(stored_filename)

    os.makedirs(settings.upload_dir, exist_ok=True)
    async with aiofiles.open(dest_path, "wb") as f:
        await f.write(content)

    logger.info("Receipt saved: %s (original: %s)", stored_filename, file.filename)
    return stored_filename, file.filename or stored_filename


def receipt_full_path(stored_filename: str) -> str:
    """Absolute path to a stored receipt file."""
    return os.path.join(settings.upload_dir, stored_filename)


def receipt_url(stored_filename: str) -> str:
    """Public URL for a stored receipt file."""
    return f"/uploads/{stored_filename}"
