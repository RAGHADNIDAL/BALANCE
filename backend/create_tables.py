from database import engine
from models import Base, User

# Create database tables defined in SQLAlchemy models
def create_tables():
    Base.metadata.create_all(bind=engine)

    print("Database tables created successfully!")
    print(f"Table: {User.__tablename__}")

if __name__ == "__main__":
    create_tables()
