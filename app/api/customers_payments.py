import os
import psycopg
from psycopg.rows import dict_row
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from app.services.crypto_service import FieldEncryptor

router = APIRouter(prefix="/api", tags=["Encrypted Customer & Payment Records"])
encryptor = FieldEncryptor()


def get_conn():
    return psycopg.connect(os.getenv("DATABASE_URL"), row_factory=dict_row)


# --- Pydantic Schemas ---
class CustomerCreate(BaseModel):
    first_name: str = Field(..., min_length=1, max_length=100)
    last_name: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    phone: str | None = None
    shipping_address: str | None = None


class PaymentMethodCreate(BaseModel):
    card_brand: str = Field(..., max_length=30)
    cardholder_name: str = Field(..., min_length=2)
    card_number: str = Field(..., min_length=13, max_length=19)
    expiry_date: str = Field(..., pattern=r"^(0[1-9]|1[0-2])\/\d{2}$")
    billing_zip: str = Field(..., min_length=3, max_length=15)
    is_default: bool = False


# --- Endpoints ---
@router.post("/customers", status_code=status.HTTP_201_CREATED)
def create_customer(payload: CustomerCreate):
    email_idx = encryptor.blind_index(payload.email)

    with get_conn() as conn:
        with conn.cursor() as cur:
            try:
                cur.execute(
                    """
                    INSERT INTO customers (
                        first_name, last_name_enc, email_enc, phone_enc,
                        shipping_address_enc, email_blind_idx
                    ) VALUES (%s, %s, %s, %s, %s, %s)
                    RETURNING customer_id
                    """,
                    (
                        payload.first_name,
                        encryptor.encrypt(payload.last_name, "customers.last_name"),
                        encryptor.encrypt(payload.email, "customers.email"),
                        encryptor.encrypt(payload.phone, "customers.phone"),
                        encryptor.encrypt(payload.shipping_address, "customers.address"),
                        email_idx,
                    ),
                )
                row = cur.fetchone()
                conn.commit()
                return {"customer_id": row["customer_id"], "status": "encrypted_at_rest"}
            except psycopg.errors.UniqueViolation:
                conn.rollback()
                raise HTTPException(status_code=400, detail="Email already registered.")


@router.get("/customers/{customer_id}")
def get_customer(customer_id: int):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM customers WHERE customer_id = %s", (customer_id,))
            row = cur.fetchone()

    if not row:
        raise HTTPException(status_code=404, detail="Customer not found")

    return {
        "customer_id": row["customer_id"],
        "first_name": row["first_name"],
        "last_name": encryptor.decrypt(row["last_name_enc"], "customers.last_name"),
        "email": encryptor.decrypt(row["email_enc"], "customers.email"),
        "phone": encryptor.decrypt(row["phone_enc"], "customers.phone"),
        "shipping_address": encryptor.decrypt(
            row["shipping_address_enc"], "customers.address"
        ),
    }


@router.post("/customers/{customer_id}/payments", status_code=status.HTTP_201_CREATED)
def add_payment_method(customer_id: int, payload: PaymentMethodCreate):
    digits_only = "".join(ch for ch in payload.card_number if ch.isdigit())
    last_four = digits_only[-4:]

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO customer_payment_methods (
                    customer_id, card_brand, last_four, cardholder_name_enc,
                    pan_or_token_enc, expiry_date_enc, billing_zip_enc, is_default
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING payment_id
                """,
                (
                    customer_id,
                    payload.card_brand.upper(),
                    last_four,
                    encryptor.encrypt(payload.cardholder_name, "payments.holder"),
                    encryptor.encrypt(digits_only, "payments.pan"),
                    encryptor.encrypt(payload.expiry_date, "payments.expiry"),
                    encryptor.encrypt(payload.billing_zip, "payments.zip"),
                    payload.is_default,
                ),
            )
            row = cur.fetchone()
            conn.commit()

    return {
        "payment_id": row["payment_id"],
        "card_brand": payload.card_brand.upper(),
        "masked_card": f"****-****-****-{last_four}",
    }
