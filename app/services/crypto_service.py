import base64
import hashlib
import hmac
import os
from typing import Optional
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class FieldEncryptor:
    """AES-256-GCM field-level encryption with key-versioning and HMAC blind indexing."""

    def __init__(self) -> None:
        raw_aes_key = os.getenv("FIELD_ENCRYPTION_KEY_B64")
        raw_hmac_key = os.getenv("BLIND_INDEX_KEY_B64")

        if not raw_aes_key or not raw_hmac_key:
            raise RuntimeError(
                "Missing FIELD_ENCRYPTION_KEY_B64 or BLIND_INDEX_KEY_B64 in environment."
            )

        self.aes_key = base64.b64decode(raw_aes_key)
        self.hmac_key = base64.b64decode(raw_hmac_key)

        if len(self.aes_key) != 32:
            raise ValueError("AES-256 requires a strictly 32-byte (256-bit) key.")

        self.key_version = os.getenv("ENCRYPTION_KEY_VERSION", "v1")
        self.aesgcm = AESGCM(self.aes_key)

    def encrypt(self, plaintext: Optional[str], associated_data: str = "") -> Optional[str]:
        """Encrypts a UTF-8 string using AES-256-GCM and returns a versioned Base64 payload."""
        if plaintext is None:
            return None

        nonce = os.urandom(12)  # 96-bit NIST-recommended nonce for GCM
        aad = associated_data.encode("utf-8") if associated_data else None
        ciphertext = self.aesgcm.encrypt(nonce, plaintext.encode("utf-8"), aad)

        packed = base64.b64encode(nonce + ciphertext).decode("ascii")
        return f"{self.key_version}:{packed}"

    def decrypt(self, encrypted_payload: Optional[str], associated_data: str = "") -> Optional[str]:
        """Verifies GCM authentication tag and decrypts a versioned payload."""
        if encrypted_payload is None:
            return None

        try:
            version, packed = encrypted_payload.split(":", 1)
            if version != self.key_version:
                raise ValueError(f"Unsupported encryption key version: {version}")

            raw_bytes = base64.b64decode(packed)
            nonce, ciphertext = raw_bytes[:12], raw_bytes[12:]
            aad = associated_data.encode("utf-8") if associated_data else None

            plaintext_bytes = self.aesgcm.decrypt(nonce, ciphertext, aad)
            return plaintext_bytes.decode("utf-8")
        except Exception as exc:
            raise ValueError("Field decryption or integrity verification failed.") from exc

    def blind_index(self, value: str) -> str:
        """Generates a deterministic HMAC-SHA256 hash for exact-match SQL lookups."""
        normalized = value.strip().lower().encode("utf-8")
        return hmac.new(self.hmac_key, normalized, hashlib.sha256).hexdigest()
