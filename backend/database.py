import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker
load_dotenv()

# Read PostgreSQL connection settings
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_NAME = os.getenv("DB_NAME", "balance_db")
DB_USER = os.getenv("DB_USER", "balance_app")
DB_PASSWORD = os.getenv("DB_PASSWORD")
# Stop if the database password is missing
if not DB_PASSWORD:
    raise ValueError("DB_PASSWORD is missing from the .env file")

# Build the database connection URL safely
DATABASE_URL = URL.create(
    drivername="postgresql+psycopg",
    username=DB_USER,
    password=DB_PASSWORD,
    host=DB_HOST,
    port=DB_PORT,
    database=DB_NAME,
)

# Create the SQLAlchemy engine
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
)

# Create a session factory for future database operations
SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    expire_on_commit=False,
)

# Test the PostgreSQL connection
def test_connection():
    with engine.connect() as connection:
        result = connection.execute(
            text("SELECT current_database(), current_user")
        )
        return result.one()


if __name__ == "__main__":
    database_name, database_user = test_connection()

    print("PostgreSQL connection successful!")
    print(f"Database: {database_name}")
    print(f"User: {database_user}")
