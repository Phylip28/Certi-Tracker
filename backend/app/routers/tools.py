from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentProject, get_or_404
from app.models import StudySession, Tool
from app.schemas import ToolIn, ToolOut
from app.services.sessions import duration_minutes

router = APIRouter(prefix="/api/tools", tags=["herramientas"])


def _with_minutes(db: Session, tools: list[Tool]) -> list[ToolOut]:
    minutes: dict[int, float] = defaultdict(float)
    for s in db.scalars(select(StudySession).where(StudySession.tool_id.is_not(None))):
        minutes[s.tool_id] += duration_minutes(s)
    return [ToolOut.model_validate(t).model_copy(update={"minutes": round(minutes[t.id], 1)}) for t in tools]


@router.get("", response_model=list[ToolOut])
def list_tools(project: CurrentProject, db: Session = Depends(get_db)):
    q = select(Tool).where(Tool.certification_id == project.id).order_by(Tool.is_active.desc(), Tool.id)
    return _with_minutes(db, list(db.scalars(q)))


@router.post("", response_model=ToolOut, status_code=201)
def create_tool(body: ToolIn, project: CurrentProject, db: Session = Depends(get_db)):
    tool = Tool(certification_id=project.id, **body.model_dump())
    db.add(tool)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, f"Ya existe una herramienta llamada «{body.name}»")
    return _with_minutes(db, [tool])[0]


@router.put("/{tool_id}", response_model=ToolOut)
def update_tool(tool_id: int, body: ToolIn, project: CurrentProject, db: Session = Depends(get_db)):
    tool = get_or_404(db, project, Tool, tool_id, "Herramienta")
    for key, value in body.model_dump().items():
        setattr(tool, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, f"Ya existe una herramienta llamada «{body.name}»")
    return _with_minutes(db, [tool])[0]


@router.delete("/{tool_id}", status_code=204)
def delete_tool(tool_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    """Las sesiones y exámenes que la usaban quedan sin herramienta, no se borran."""
    tool = get_or_404(db, project, Tool, tool_id, "Herramienta")
    db.delete(tool)
    db.commit()
