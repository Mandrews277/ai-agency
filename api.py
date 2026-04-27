import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import psycopg2
import psycopg2.extras

DATABASE_URL = os.environ.get("DATABASE_URL")

app = FastAPI(title="Task Queue API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_conn():
    return psycopg2.connect(DATABASE_URL)


class TaskCreate(BaseModel):
    agent: str
    prompt: str


@app.get("/tasks")
def list_tasks():
    try:
        conn = get_conn()
        cursor = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
        cursor.execute(
            "SELECT id, agent, prompt, status, created_at, resume_after "
            "FROM task_queue ORDER BY id DESC"
        )
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/tasks", status_code=201)
def create_task(body: TaskCreate):
    if body.agent not in ("claude", "gemini"):
        raise HTTPException(status_code=400, detail="agent must be 'claude' or 'gemini'")
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO task_queue (agent, prompt) VALUES (%s, %s) RETURNING id",
            (body.agent, body.prompt),
        )
        task_id = cursor.fetchone()[0]
        conn.commit()
        cursor.close()
        conn.close()
        return {"id": task_id, "agent": body.agent, "prompt": body.prompt, "status": "pending"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
