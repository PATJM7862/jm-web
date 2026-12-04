import asyncio
from concurrent.futures import ThreadPoolExecutor
import time
from typing import Any
from urllib.parse import urlencode

import httpx
import jmcomic

from .config import Settings
from .security import sign_proxy_url


class AlbumNotFoundError(Exception):
    pass


class QuotaExceededError(Exception):
    pass


class JmBackendService:
    """Thin, stateless wrapper around jmcomic for metadata & signed image proxying."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._option = jmcomic.JmOption.default()
        self._meta_semaphore = asyncio.Semaphore(4)

    async def fetch_album_meta(self, comic_id: str, base_url: str) -> dict[str, Any]:
        async with self._meta_semaphore:
            return await asyncio.wait_for(
                asyncio.to_thread(self._fetch_album_sync, comic_id, base_url),
                timeout=self.settings.request_timeout_seconds,
            )

    def _fetch_album_sync(self, comic_id: str, base_url: str) -> dict[str, Any]:
        client = self._option.new_jm_client()
        try:
            album = client.get_album_detail(comic_id)
        except Exception as exc:
            raise AlbumNotFoundError(f"未找到编号为 {comic_id} 的漫画") from exc

        chapters: list[dict[str, Any]] = []
        total_pages = 0
        expires_at = int(time.time()) + 1800  # 30 minutes validity

        episode_list = list(album)

        def fetch_photo(photo_item: Any):
            return client.get_photo_detail(photo_item.photo_id, False)

        with ThreadPoolExecutor(max_workers=6) as pool:
            photo_details = list(pool.map(fetch_photo, episode_list))

        for idx, photo_detail in enumerate(photo_details, start=1):
            scramble_id = int(getattr(photo_detail, "scramble_id", 220980) or 220980)
            raw_urls = []
            for img in photo_detail:
                u = getattr(img, "download_url", None) or str(img)
                if u.startswith("JmImageDetail(image-[") and u.endswith("])"):
                    u = u[len("JmImageDetail(image-[") : -2]
                raw_urls.append(u)

            total_pages += len(raw_urls)
            if total_pages > self.settings.max_pages_per_album:
                raise QuotaExceededError(
                    f"漫画页数超过单次允许上限 ({self.settings.max_pages_per_album} 页)"
                )

            signed_urls = []
            for raw_url in raw_urls:
                sig = sign_proxy_url(
                    raw_url, expires_at, self.settings.proxy_signing_secret
                )
                query = urlencode(
                    {"url": raw_url, "exp": str(expires_at), "sig": sig}
                )
                signed_urls.append(f"{base_url}/api/v1/images/proxy?{query}")

            chapters.append(
                {
                    "id": str(photo_detail.photo_id),
                    "title": str(getattr(photo_detail, "name", f"第 {idx} 话")),
                    "order": idx,
                    "scrambleId": scramble_id,
                    "imageUrls": signed_urls,
                }
            )

        authors = [str(a) for a in (getattr(album, "authors", None) or [])]
        tags = [str(t) for t in (getattr(album, "tags", None) or [])]

        return {
            "id": str(album.album_id),
            "title": str(getattr(album, "name", f"JM{comic_id}")),
            "authors": authors,
            "tags": tags,
            "totalPages": total_pages,
            "chapters": chapters,
        }

    async def fetch_image_bytes(self, image_url: str) -> tuple[bytes, str]:
        timeout = httpx.Timeout(self.settings.request_timeout_seconds)
        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/128.0.0.0 Safari/537.36"
            )
        }
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            async with client.stream("GET", image_url, headers=headers) as resp:
                if resp.status_code >= 400:
                    raise httpx.HTTPStatusError(
                        f"上游图片响应异常 ({resp.status_code})",
                        request=resp.request,
                        response=resp,
                    )

                content_type = resp.headers.get("content-type", "image/jpeg")
                chunks: list[bytes] = []
                total = 0
                async for chunk in resp.aiter_bytes():
                    total += len(chunk)
                    if total > self.settings.max_image_bytes:
                        raise QuotaExceededError("单张图片体积超出限制")
                    chunks.append(chunk)

                data = b"".join(chunks)
                if not _looks_like_image(data):
                    raise ValueError("上游返回的不是有效的图片数据")
                return data, content_type


def _looks_like_image(data: bytes) -> bool:
    if len(data) < 12:
        return False
    return (
        data.startswith(b"\xff\xd8\xff")
        or data.startswith(b"\x89PNG")
        or (data[:4] == b"RIFF" and data[8:12] == b"WEBP")
        or data.startswith(b"GIF8")
    )
