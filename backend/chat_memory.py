"""Permanent chat memory: one conversation per user, kept in PostgreSQL.
 
- The server (not the phone) builds the context for Gemini, so the
  memory survives closing the app and restarting the server.
- Every user can only read and clear THEIR OWN messages.
- Only successful answers are saved (an error message is never stored).
"""
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
 
from models import ChatMessage
 
# Messages given to Gemini as context for each new message
PROMPT_HISTORY_LIMIT = 8
 
# Messages sent back to the app when it opens the chat
RESTORE_DEFAULT_LIMIT = 40
RESTORE_MAX_LIMIT = 100
 
 
def shown_product_names(response: dict) -> list[str]:
    """Names of the products an answer showed (from the card blocks)."""
    names: list[str] = []
    for block in response.get("ui") or []:
        if block.get("type") == "product_card":
            names.append(str(block["product"]["name"]))
        elif block.get("type") == "product_list":
            names.extend(str(p["name"]) for p in block["products"])
    return names
 
 
def _last_messages(db: Session, user_id: int, limit: int):
    rows = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.user_id == user_id)
        .order_by(ChatMessage.id.desc())
        .limit(limit)
    ).all()
    return list(reversed(rows))  # oldest first
 
 
def load_history_for_prompt(db: Session, user_id: int) -> list[dict]:
    """Recent messages in the format Gemini receives."""
    return [
        {
            "role": row.role,
            "text": row.text,
            "shown_products": row.shown_products or [],
        }
        for row in _last_messages(db, user_id, PROMPT_HISTORY_LIMIT)
    ]
 
 
def load_messages(
    db: Session,
    user_id: int,
    limit: int = RESTORE_DEFAULT_LIMIT,
) -> list[dict]:
    """Messages for the app, with their cards, oldest first."""
    limit = max(1, min(limit, RESTORE_MAX_LIMIT))
    return [
        {
            "id": row.id,
            "role": row.role,
            "text": row.text,
            "ui": row.ui or [],
            "a2ui": row.a2ui or [],
            "created_at": row.created_at.isoformat()
            if row.created_at
            else None,
        }
        for row in _last_messages(db, user_id, limit)
    ]
 
 
def save_exchange(
    db: Session,
    user_id: int,
    user_text: str,
    response: dict,
) -> None:
    """Save the customer's message and the assistant's answer."""
    db.add(
        ChatMessage(user_id=user_id, role="user", text=user_text)
    )
    db.add(
        ChatMessage(
            user_id=user_id,
            role="assistant",
            text=str(response.get("text", "")),
            shown_products=shown_product_names(response),
            ui=response.get("ui") or None,
            a2ui=response.get("a2ui") or None,
        )
    )
    db.commit()
 
 
def clear_messages(db: Session, user_id: int) -> int:
    """Delete this user's conversation. Returns how many were deleted."""
    result = db.execute(
        delete(ChatMessage).where(ChatMessage.user_id == user_id)
    )
    db.commit()
    return result.rowcount or 0
 
