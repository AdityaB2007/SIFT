from contextlib import contextmanager
import os

from dotenv import load_dotenv
import psycopg

load_dotenv()


def _parse_db_port() -> int:
    raw_port = os.getenv("DB_PORT", "5432")
    try:
        port = int(raw_port)
    except ValueError as exc:
        raise ValueError(f"Invalid DB_PORT value: {raw_port!r}") from exc
    if not 1 <= port <= 65535:
        raise ValueError(f"DB_PORT out of range (1-65535): {port}")
    return port


def get_db_connection():
    """Open a PostgreSQL connection configured from environment variables."""
    return psycopg.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=_parse_db_port(),
        dbname=os.getenv("DB_NAME", "sift"),
        user=os.getenv("DB_USER", "postgres"),
        password=os.getenv("POSTGRES_PASSWORD"),
        connect_timeout=5,
    )


@contextmanager
def db_cursor():
    """Yield a cursor inside a managed connection transaction."""
    with get_db_connection() as connection:
        with connection.cursor() as cursor:
            yield cursor