from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, ConfigDict

# Data received when a user creates an account
class UserRegister(BaseModel):
    full_name: str = Field(
        min_length=2,
        max_length=150,
    )

    email: EmailStr

    password: str = Field(
        min_length=8,
        max_length=128,
    )

# Data returned after successful registration
class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: EmailStr
    auth_provider: str
    created_at: datetime
    
# Data received when a user logs in
class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)
    
# Data returned after successful authentication
class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
    
# Product data returned by the API
class ProductResponse(BaseModel):
    id: int
    category_id: int
    category_name: str
    # Used by the meals page
    category_slug: str | None = None
    meal_type: str | None = None
    image_url: str | None = None
    customizable: bool = False
    name: str
    description: str | None
    price: str
    calories: int | None
    protein_g: str | None
    carbs_g: str | None
    fat_g: str | None
    is_available: bool

class ChatHistoryItem(BaseModel):
    role: str  # "user" or "assistant"
    text: str
    shown_products: list[str] = []


class ChatMessageRequest(BaseModel):
    message: str
    history: list[ChatHistoryItem] = []



