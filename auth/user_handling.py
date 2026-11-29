from psycopg import Connection
from psycopg.rows import dict_row
from typing import Optional


def get_user(conn: Connection, username: str) -> Optional[dict]:

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT id, username, password_hash, email, is_active
            FROM users
            WHERE username = %s;
        """, (username,))

        return cur.fetchone()


def create_user(conn: Connection, username: str,
    password_hash: str, email: str) -> dict:

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            INSERT INTO users (username, password_hash, email)
            VALUES (%s, %s, %s)
            RETURNING id, username, email;
        """, (username, password_hash, email))

        return cur.fetchone()


def get_user_by_id(conn: Connection, user_id: str) -> Optional[dict]:

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT id, username, email, is_active
            FROM users
            WHERE id = %s;
        """, (user_id,))

        return cur.fetchone()