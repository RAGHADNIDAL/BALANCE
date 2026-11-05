
import os

from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv(dotenv_path=".env")

MODEL_NAME = "gemini-3.5-flash-lite"


class FoodRequest(BaseModel):
    search_terms: list[str] = Field(
        description="Relevant product names or food categories"
    )
    max_price_jod: float | None = None
    max_calories: int | None = None
    min_protein_g: float | None = None


def understand_food_request(message: str) -> FoodRequest:
    key = os.getenv("GEMINI_API_KEY")

    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing")

    client = genai.Client(api_key=key)

    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=message,
        config=types.GenerateContentConfig(
            
system_instruction=(
    "You are a semantic product matching assistant for "
    "BALANCE, a healthy food store. "

    "Your task is to choose relevant products from the "
    "provided catalog based on the customer's meaning, "
    "not exact keyword matching. "

    "Understand Arabic, Jordanian dialect, English, "
    "and spelling mistakes. "

    "Interpret general food descriptions naturally. "
    "For example, if someone asks for something sweet "
    "with protein, a protein brownie can be relevant. "

    "Distinguish preferences from strict requirements. "
    "A request for 'something with protein' does not "
    "mean the product must have 20 grams of protein. "

    "A product with a matching name, description, and "
    "nutrition information may be selected even if "
    "the customer did not mention its exact name. "

    "Only select products from the supplied catalog. "
    "Never invent products, IDs, prices, or nutrition. "

    "Do not assume unlisted nutrition properties. "
    "Respect explicit allergies, exclusions, budgets, "
    "and numeric nutrition requirements. "

    "Return an empty product_ids list only when none "
    "of the provided products is genuinely relevant. "
    "Return only the structured response."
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
) -> str:
    key = os.getenv("GEMINI_API_KEY")

    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing")

    client = genai.Client(api_key=key)

    if found_products:
        result_context = "Matching products were found."
    else:
        result_context = "No products matched the request."

    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=(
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
                "If products were found, introduce the results. "
                "If no products were found, politely explain that "
                "there are no matching products and invite the "
                "customer to adjust their request. "
                "Never invent product names, prices, or nutrition facts. "
                "Do not claim products are available unless the "
                "search result confirms it."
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
