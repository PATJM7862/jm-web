import asyncio
import re
from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from .config import load_settings
from .jm_service import AlbumNotFoundError, JmBackendService, QuotaExceededError
from .security import SlidingWindowRateLimiter, verify_proxy_url

settings = load_settings()
service = JmBackendService(settings)
album_limiter = SlidingWindowRateLimiter(settings.rate_limit_album_per_min, 60)
image_limiter = SlidingWindowRateLimiter(settings.rate_limit_image_per_min, 60)

app = FastAPI(title="jm-web-api", version="1.0.0", docs_url=None, redoc_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_methods=["GET"],
    allow_headers=["Accept"],
)

COMIC_ID_RE = re.compile(r"^\d{1,10}$")


def get_client_ip(request: Request) -> str:
    if settings.trust_proxy:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def get_base_url(request: Request) -> str:
    if settings.public_base_url:
        return settings.public_base_url
    return str(request.base_url).rstrip("/")


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/v1/albums/{comic_id}")
async def get_album(comic_id: str, request: Request):
    normalized = re.sub(r"^jm", "", comic_id.strip(), flags=re.IGNORECASE).lstrip("0")
    if not COMIC_ID_RE.match(normalized):
        raise HTTPException(status_code=400, detail="漫画 ID 格式无效")

    ip = get_client_ip(request)
    if not album_limiter.allow(ip):
        raise HTTPException(status_code=429, detail="请求过于频繁，请稍后再试")

    try:
        return await service.fetch_album_meta(normalized, get_base_url(request))
    except AlbumNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except QuotaExceededError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except (TimeoutError, asyncio.TimeoutError) as exc:
        raise HTTPException(status_code=504, detail="获取漫画信息超时") from exc
    except Exception:
        raise HTTPException(status_code=502, detail="上游数据源暂时不可用")


@app.get("/api/v1/images/proxy")
async def proxy_image(
    request: Request,
    url: str = Query(...),
    exp: int = Query(...),
    sig: str = Query(...),
):
    ip = get_client_ip(request)
    if not image_limiter.allow(ip):
        raise HTTPException(status_code=429, detail="图片请求过于频繁，请稍后再试")

    if not verify_proxy_url(url, exp, sig, settings.proxy_signing_secret):
        raise HTTPException(status_code=403, detail="图片访问签名无效或已过期")

    try:
        data, content_type = await service.fetch_image_bytes(url)
        return Response(
            content=data,
            media_type=content_type,
            headers={"Cache-Control": "private, max-age=1800"},
        )
    except QuotaExceededError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except Exception:
        raise HTTPException(status_code=502, detail="图片获取失败")
