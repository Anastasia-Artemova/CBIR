from typing import Optional
from datetime import timezone, datetime, timedelta
from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from psycopg import Connection
from pwdlib import PasswordHash

from auxilary import require_env, get_connection
from .user_handling import get_user, get_user_by_id

import jwt


SECRET_KEY = require_env("SECRET_KEY")

ACCESS_TOKEN_EXPIRE_MINUTES = int(
    require_env("ACCESS_TOKEN_EXPIRE_MINUTES")
)

ALGORITHM = "HS256"

pwd_context = PasswordHash.recommended()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")

def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def create_access_token(
    data: dict,
    expires_minutes: int = ACCESS_TOKEN_EXPIRE_MINUTES
) -> str:

    to_encode = data.copy()

    now = datetime.now(timezone.utc)

    expire = now + timedelta(
        minutes=expires_minutes
    )

    to_encode.update({"iat": now, "exp": expire})

    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def authenticate_user(conn: Connection, username: str, password: str) -> Optional[dict]:

    user = get_user(conn, username)

    if not user:
        return None

    password_hash = user["password_hash"]

    valid = verify_password(password, password_hash)

    if not valid or not user["is_active"]:
        return None

    return user


def get_current_user(
    token: str = Depends(oauth2_scheme),
    conn: Connection = Depends(get_connection)
) -> dict:

    credentials_exception = HTTPException(
        status_code=401,
        detail="Invalid or expired credentials",
        headers={"WWW-Authenticate": "Bearer"}
    )

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            options={
                "require": ["sub", "exp", "iat"]
            }
        )

        user_id = str(UUID(payload["sub"]))

    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise credentials_exception

    user = get_user_by_id(conn, user_id)

    if not user or not user["is_active"]:
        raise credentials_exception

    return user