import os
from enum import Enum
 
from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
 
load_dotenv(dotenv_path=".env")
 
MODEL_NAME = "gemini-3.5-flash-lite"
 
MAX_HISTORY = 8
 
 
def format_history(history: list[dict] | None) -> str:
    """Turn the recent chat into plain text for Gemini."""
    if not history:
        return "(no earlier messages)"
 
    lines = []
    for item in history[-MAX_HISTORY:]:
        who = "Customer" if item.get("role") == "user" else "Assistant"
        line = f"{who}: {str(item.get('text', ''))[:300]}"
        shown = item.get("shown_products") or []
        if shown:
            line += f"  [products shown: {', '.join(shown)}]"
        lines.append(line)
    return "\n".join(lines)
 
 
class Intent(str, Enum):
    product_search = "product_search"
    browse_catalog = "browse_catalog"
    general_question = "general_question"
    chitchat = "chitchat"
 
 
class FoodRequest(BaseModel):
    intent: Intent = Field(
        default=Intent.product_search,
        description=(
            "What the customer wants: product_search, browse_catalog, "
            "general_question or chitchat"
        ),
    )
    search_terms: list[str] = Field(
        description="Relevant product names or food categories"
    )
    max_price_jod: float | None = None
    max_calories: int | None = None
    min_protein_g: float | None = None
 
 
def understand_food_request(
    message: str,
    history: list[dict] | None = None,
) -> FoodRequest:
    key = os.getenv("GEMINI_API_KEY")
 
    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing")
 
    client = genai.Client(api_key=key)
 
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=(
            f"Earlier conversation:\n{format_history(history)}\n\n"
            f"Customer's new message:\n{message}"
        ),
        config=types.GenerateContentConfig(
            
system_instruction=(
    "You read a customer's message for BALANCE, a healthy food "
    "store. First decide the intent, then extract search filters. "
    "Understand Arabic, Jordanian dialect, English and spelling "
    "mistakes. "
 
    "intent must be exactly one of: "
    "product_search = the customer wants to find, choose, compare "
    "or buy store products (including any request with a filter or "
    "preference such as protein, calories, price, meal type, an "
    "ingredient or a dish name, and follow-ups about products "
    "already shown); "
    "browse_catalog = the customer wants to see the WHOLE store or "
    "menu, every product, with no filter and no preference; "
    "general_question = the customer asks for information or an "
    "explanation about a food, nutrition, diet or health topic and "
    "does not ask to see or buy store products; "
    "chitchat = greetings, thanks, or small talk. "
    "When unsure between product_search and anything else, choose "
    "product_search. "
 
    "Use the earlier conversation to understand references such "
    "as 'it', 'the other one', 'the cheaper one' or 'compare "
    "them'. "
 
    "search_terms: short product names or food categories the "
    "customer means. Use an empty list if they did not name any. "
 
    "max_price_jod, max_calories and min_protein_g: fill a number "
    "ONLY when the customer states an explicit number (for example "
    "'under 3 JOD' or 'less than 250 calories'). Vague words such "
    "as 'low calorie', 'cheap', 'high protein' or 'light' are NOT "
    "numbers: leave these fields empty so the next step can judge "
    "from real product data. "
 
    "Never invent numbers. Return only the structured response."
),
 
            response_mime_type="application/json",
            response_schema=FoodRequest,
            temperature=0,
        ),
    )
 
    if response.parsed is None:
        raise ValueError("Gemini did not return a valid food request")
 
    return FoodRequest.model_validate(response.parsed)
 
 
 
 
class ProductSelection(BaseModel):
    reasoning: str = Field(
        description=(
            "Briefly explain why the products match or "
            "do not match the customer's request."
        )
    )
 
    product_ids: list[int] = Field(
        description=(
            "IDs of products that genuinely match "
            "the customer's request."
        )
    )
 
 
 
def select_matching_products(
    message: str,
    products: list[dict],
    history: list[dict] | None = None,
) -> list[int]:
 
    if not products:
        return []
 
    key = os.getenv("GEMINI_API_KEY")
 
    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing")
 
    client = genai.Client(api_key=key)
 
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=(
            f"Earlier conversation:\n{format_history(history)}\n\n"
            f"Customer request:\n{message}\n\n"
            f"Available products:\n{products}"
        ),
        config=types.GenerateContentConfig(
            system_instruction=(
                "You are a product matching assistant for BALANCE. "
                "Understand Arabic, English, dialects, and typos. "
                "Select products only from the provided catalog. "
                "Match the customer's food preferences and intent. "
                "Never invent products, IDs, prices, or nutrition. "
                "Do not assume a product is low sugar or high protein "
                "unless the provided product data supports it. "
                "Use the earlier conversation to resolve references "
                "such as 'it', 'the other one', 'the cheaper one', "
                "'compare them' or 'add the second one': they point to "
                "the products listed as shown, so select those by their "
                "IDs from the catalog. "
                "If the customer asks for a number of products, return "
                "at most that many. "
                "For vague wishes such as 'low calorie' or 'high "
                "protein', pick the products whose real numbers are "
                "the lowest or highest in the catalog. "
                "Return an empty list if nothing genuinely matches."
            ),
            response_mime_type="application/json",
            response_schema=ProductSelection,
            temperature=0,
        ),
    )
 
    if response.parsed is None:
        raise ValueError("Gemini returned an invalid selection")
 
    selection = ProductSelection.model_validate(
        response.parsed
    )
 
    valid_ids = {
        product["id"]
        for product in products
    }
 
    return [
        product_id
        for product_id in selection.product_ids
        if product_id in valid_ids
    ]
 
class ChatReply(BaseModel):
    text: str = Field(
        description="A short, friendly reply in the user's language"
    )
 
 
def generate_chat_reply(
    message: str,
    found_products: bool,
    history: list[dict] | None = None,
    products: list[dict] | None = None,
) -> str:
    key = os.getenv("GEMINI_API_KEY")
 
    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing")
 
    client = genai.Client(api_key=key)
 
    if found_products and products:
        result_context = (
            "These exact products are being shown to the customer "
            "right now (the only facts you may use):\n"
            + "\n".join(
                f"- {p['name']}: {p['price']} JOD, "
                f"{p.get('calories')} kcal, "
                f"protein {p.get('protein')} g, "
                f"carbs {p.get('carbs')} g, fat {p.get('fat')} g, "
                f"customizable: "
                f"{'yes' if p.get('customizable') else 'no'}"
                for p in products
            )
        )
    elif found_products:
        result_context = "Matching products were found."
    else:
        result_context = "No products matched the request."
 
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=(
            f"Earlier conversation:\n{format_history(history)}\n\n"
            f"Customer message:\n{message}\n\n"
            f"Search result:\n{result_context}"
        ),
        config=types.GenerateContentConfig(
            system_instruction=(
                "You are BALANCE, a friendly assistant for "
                "a healthy food store in Jordan. "
                "Always reply in the same language as the customer. "
                "If the customer writes in Arabic, reply in Arabic. "
                "If the customer writes in English, reply in English. "
                "Use natural, easy-to-understand language. "
                "Keep replies short, maximum two sentences. "
                "The product cards are shown under your reply, so "
                "introduce them and answer the question directly. "
                "You may mention ONLY the products listed in the "
                "search result, with their exact names and numbers. "
                "If the customer asks which is cheapest, highest in "
                "protein or lowest in calories, compare the numbers "
                "in the list and name the correct product. "
                "Never mention a product that is not in the list. "
                "Only say a meal can be customized if its line says "
                "customizable: yes; never promise any other feature. "
                "Never invent names, prices, or nutrition facts. "
                "If no products were found, politely explain that "
                "there are no matching products and invite the "
                "customer to adjust their request."
            ),
            response_mime_type="application/json",
            response_schema=ChatReply,
            temperature=0.2,
        ),
    )
 
    if response.parsed is None:
        raise ValueError("Gemini returned an invalid chat reply")
 
    reply = ChatReply.model_validate(response.parsed)
    return reply.text
 
 
def generate_general_reply(
    message: str,
    history: list[dict] | None = None,
    intent: str = "general_question",
) -> str:
    """Answer a general food/nutrition question or small talk.
 
    No store data is used here, so the answer must not quote
    prices, products or availability.
    """
    key = os.getenv("GEMINI_API_KEY")
 
    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing")
 
    client = genai.Client(api_key=key)
 
    if intent == "chitchat":
        style = "Reply in one short, warm sentence."
    else:
        style = (
            "Answer the question clearly in at most three short "
            "sentences, with practical nutrition facts."
        )
 
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=(
            f"Earlier conversation:\n{format_history(history)}\n\n"
            f"Customer message:\n{message}"
        ),
        config=types.GenerateContentConfig(
            system_instruction=(
                "You are BALANCE, a friendly nutrition assistant for "
                "a healthy food store in Jordan. "
                "Always reply in the same language as the customer. "
                "If the customer writes in Arabic, reply in Arabic "
                "with natural, simple language. "
                f"{style} "
                "You do not have the store's product list in this "
                "reply, so NEVER mention store products, prices, "
                "availability or calories of store meals. "
                "General nutrition facts about foods are fine, and "
                "are general information, not medical advice. "
                "For medical conditions, suggest asking a doctor or "
                "dietitian. "
                "At the end, you may invite the customer to ask for "
                "a meal from the store, in a few words."
            ),
            response_mime_type="application/json",
            response_schema=ChatReply,
            temperature=0.4,
        ),
    )
 
    if response.parsed is None:
        raise ValueError("Gemini returned an invalid chat reply")
 
    return ChatReply.model_validate(response.parsed).text
 
