from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import active_certification
from app.schemas import CertificationOut, CertificationUpdate

router = APIRouter(prefix="/api/certification", tags=["certificación"])


@router.get("", response_model=CertificationOut)
def get_certification(db: Session = Depends(get_db)):
    return active_certification(db)


@router.patch("", response_model=CertificationOut)
def update_certification(body: CertificationUpdate, db: Session = Depends(get_db)):
    cert = active_certification(db)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(cert, key, value)
    db.commit()
    return cert
