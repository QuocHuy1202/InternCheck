from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.database import Database

from app.database import get_db, get_next_id
from app.models import make_user_doc
from app.schemas import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.security import create_access_token, get_current_user, get_password_hash, verify_password

router = APIRouter(prefix="/api/auth", tags=["Auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Database = Depends(get_db)):
    user = db["users"].find_one({"username": payload.username.strip()}, {"_id": 0})
    if not user or not verify_password(payload.password, user["hashed_password"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tên đăng nhập hoặc mật khẩu không chính xác",
        )
    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ Admin.",
        )

    token = create_access_token(data={"sub": str(user["id"]), "role": user["role"]})
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Database = Depends(get_db)):
    username = payload.username.strip()
    email = payload.email.strip()
    if db["users"].find_one({"username": username}):
        raise HTTPException(status_code=400, detail="Tên đăng nhập đã tồn tại")
    if db["users"].find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email đã được sử dụng")

    user_doc = make_user_doc(
        user_id=get_next_id(db, "users"),
        username=username,
        full_name=payload.full_name.strip(),
        email=email,
        department=payload.department.strip() or "Thực tập sinh",
        role="intern",
        hashed_password=get_password_hash(payload.password),
        is_active=True,
    )
    db["users"].insert_one(user_doc)
    user_doc.pop("_id", None)

    token = create_access_token(data={"sub": str(user_doc["id"]), "role": user_doc["role"]})
    return TokenResponse(access_token=token, user=UserOut.model_validate(user_doc))


@router.get("/me", response_model=UserOut)
def get_me(current_user: dict = Depends(get_current_user)):
    return current_user
