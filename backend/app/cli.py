"""Manutenção pelo terminal do servidor.

  python -m app.cli reset-password auleon.aln   -> gera senha temporária (troca obrigatória)
  python -m app.cli unlock auleon.aln           -> remove bloqueio por tentativas
  python -m app.cli seed-demo                   -> cria contas fictícias para homologação
"""
from __future__ import annotations

import secrets
import sys

from sqlalchemy import select

from . import db as dbmod
from .main import init_database
from .models import AuthSession, User
from .clock import utcnow
from .security import hash_password


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 1
    init_database()
    cmd = argv[0]
    with dbmod.SessionLocal() as db:
        if cmd in ("reset-password", "unlock") and len(argv) >= 2:
            user = db.scalar(select(User).where(User.username == argv[1].lower()))
            if user is None:
                print("Usuário não encontrado.")
                return 2
            user.failed_logins = 0
            user.locked_until = None
            if cmd == "reset-password":
                temp = "Tmp-" + secrets.token_urlsafe(9)
                user.password_hash = hash_password(temp)
                user.must_change_password = True
                for s in db.scalars(select(AuthSession).where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))).all():
                    s.revoked_at = utcnow()
                print(f"Senha temporária de {user.username}: {temp}")
            else:
                print("Conta desbloqueada.")
            db.commit()
            return 0
        if cmd == "seed-demo":
            from .seed import DEMO_PASSWORD, seed_demo

            users = seed_demo(db)
            db.commit()
            print("Contas de demonstração (senha: %s): %s" % (DEMO_PASSWORD, ", ".join(u.username for u in users.values())))
            return 0
    print(__doc__)
    return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
