"""Relógio central. Testes podem fixar o instante com set_now()."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

_override: datetime | None = None


def utcnow() -> datetime:
    return _override if _override is not None else datetime.now(timezone.utc)


def set_now(value: datetime | None) -> None:
    global _override
    _override = value


def zone(tz: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(tz or "America/Sao_Paulo")
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("America/Sao_Paulo")


def valid_timezone(tz: str) -> bool:
    try:
        ZoneInfo(tz)
        return True
    except (ZoneInfoNotFoundError, ValueError):
        return False


def local_now(tz: str | None) -> datetime:
    return utcnow().astimezone(zone(tz))


def local_today(tz: str | None) -> date:
    return local_now(tz).date()


def local_date_of(value: datetime | None, tz: str | None) -> date | None:
    """Data local (no fuso do paciente) de um instante salvo em UTC."""
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(zone(tz)).date()


def monday_of(d: date) -> date:
    return d - timedelta(days=d.weekday())


WEEKDAYS = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"]
WEEKDAYS_SHORT = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"]


def weekday_name(d: date) -> str:
    return WEEKDAYS[d.weekday()]


def weekday_plain(d: date) -> str:
    """'terça' em vez de 'terça-feira' para frases curtas."""
    return WEEKDAYS[d.weekday()].replace("-feira", "")
