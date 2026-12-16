from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder


def api_error(status: int, code: str, message: str, **extra) -> HTTPException:
    """Erro com código estável para o cliente e mensagem em português."""
    return HTTPException(status_code=status, detail=jsonable_encoder({"code": code, "message": message, **extra}))


def not_found(message: str = "Não encontrado.") -> HTTPException:
    return api_error(404, "NOT_FOUND", message)
