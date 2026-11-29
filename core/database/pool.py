from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


def create_pool(database_url: str) -> ConnectionPool:
    """Rows come back as dicts. The pool is opened by the app lifespan."""
    return ConnectionPool(
        database_url, min_size=1, max_size=10, kwargs={"row_factory": dict_row}, open=False
    )
