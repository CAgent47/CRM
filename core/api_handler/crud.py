"""One router factory for every resource: no per-resource copy-pasted endpoints."""
from typing import Iterable

from fastapi import APIRouter, Depends, Query, Request, Response

from core.api_handler.deps import require, tx
from core.shared.schemas import Page

ALL_OPERATIONS = ("list", "get", "create", "update", "delete")


# NOTE: no `from __future__ import annotations` here on purpose: the endpoint annotations
# below reference the schema classes passed to the factory and must be evaluated at definition time.
def crud_router(*, resource: str, usecases, out: type, create: type | None = None, update: type | None = None,
                filters: Iterable[str] = (), operations: Iterable[str] = ALL_OPERATIONS) -> APIRouter:
    ops = set(operations)
    filters = tuple(filters)
    router = APIRouter(prefix=f"/{resource}", tags=[resource])

    if "list" in ops:
        @router.get("", response_model=Page[out], dependencies=[Depends(require(f"{resource}:read"))])
        def list_items(request: Request, q: str | None = None, limit: int = Query(50, ge=1, le=200),
                       offset: int = Query(0, ge=0)):
            wanted = {name: request.query_params.get(name) for name in filters}
            with tx(request) as conn:
                return usecases.list(conn, filters=wanted, search=q, limit=limit, offset=offset)

    if "get" in ops:
        @router.get("/{item_id}", response_model=out, dependencies=[Depends(require(f"{resource}:read"))])
        def get_item(item_id: int, request: Request):
            with tx(request) as conn:
                return usecases.get(conn, item_id)

    if "create" in ops:
        @router.post("", response_model=out, status_code=201,
                     dependencies=[Depends(require(f"{resource}:write"))])
        def create_item(body: create, request: Request):  # type: ignore[valid-type]
            with tx(request) as conn:
                return usecases.create(conn, body.model_dump())

    if "update" in ops:
        @router.patch("/{item_id}", response_model=out, dependencies=[Depends(require(f"{resource}:write"))])
        def update_item(item_id: int, body: update, request: Request):  # type: ignore[valid-type]
            with tx(request) as conn:
                return usecases.update(conn, item_id, body.model_dump(exclude_unset=True))

    if "delete" in ops:
        @router.delete("/{item_id}", status_code=204, response_class=Response,
                       dependencies=[Depends(require(f"{resource}:delete"))])
        def delete_item(item_id: int, request: Request):
            with tx(request) as conn:
                usecases.delete(conn, item_id)
            return Response(status_code=204)

    return router
