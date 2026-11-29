from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import OAuth2PasswordRequestForm

from psycopg import Connection
from psycopg.errors import UniqueViolation

from auxilary import get_connection

from .helper import (
    hash_password,
    authenticate_user,
    create_access_token,
    get_current_user
)

from .user_handling import create_user
from .schemas import RegisterRequest


router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", status_code=201)
def register_user(
    request: RegisterRequest,
    conn: Connection = Depends(get_connection)
):

    hashed = hash_password(request.password)

    try:
        user = create_user(
            conn,
            request.username,
            hashed,
            str(request.email)
        )

    except UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="Username or email already registered"
        )

    return user


@router.post("/login")
def login(
    form: OAuth2PasswordRequestForm = Depends(),
    conn: Connection = Depends(get_connection)
):

    user = authenticate_user(
        conn,
        form.username,
        form.password
    )

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Invalid credentials",
            headers={"WWW-Authenticate": "Bearer"}
        )

    access_token = create_access_token({
        "sub": str(user["id"])
    })

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }


@router.get("/me")
def get_me(
    current_user: dict = Depends(get_current_user)
):
    return current_user