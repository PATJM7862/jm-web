import time

from app.security import SlidingWindowRateLimiter, sign_proxy_url, verify_proxy_url


def test_rate_limiter_enforces_quota():
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    assert limiter.allow("1.2.3.4") is True
    assert limiter.allow("1.2.3.4") is True
    assert limiter.allow("1.2.3.4") is False
    assert limiter.allow("5.6.7.8") is True


def test_hmac_proxy_signature_prevents_tampering_and_expiry():
    secret = "test-secret"
    url = "https://cdn.example.com/00001.webp"
    exp = int(time.time()) + 60
    sig = sign_proxy_url(url, exp, secret)

    assert verify_proxy_url(url, exp, sig, secret) is True
    assert verify_proxy_url("http://127.0.0.1/secret", exp, sig, secret) is False
    assert verify_proxy_url(url, int(time.time()) - 10, sig, secret) is False
