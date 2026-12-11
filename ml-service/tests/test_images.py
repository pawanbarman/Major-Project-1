"""Image trust boundary: the URL allowlist and the download cap (Phase 16).

The allowlist is pure and tested directly. The 10 MB streaming cap and the
redirect refusal are exercised against a throwaway local http.server, with the
host allowlist patched off so the transport logic is what is under test --
otherwise the local 127.0.0.1 URL would be rejected before a socket opens.

Run from ml-service/:  python -m unittest discover
"""

from __future__ import annotations

import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

from services import matcher


class AllowlistTest(unittest.TestCase):
    def test_accepts_cloudinary_https(self) -> None:
        for url in (
            "https://res.cloudinary.com/demo/image/upload/x.jpg",
            "https://foo.res.cloudinary.com/x.jpg",
        ):
            self.assertEqual(matcher._validate_remote_url(url), url)

    def test_rejects_everything_else(self) -> None:
        for url in (
            "http://res.cloudinary.com/x.jpg",
            "ftp://res.cloudinary.com/x.jpg",
            "file:///etc/passwd",
            "data:image/png;base64,AAAA",
            "https://res.cloudinary.com.evil.test/x.jpg",
            "https://res.cloudinary.com@evil.test/x.jpg",
            "https://evil.test/x.jpg",
        ):
            with self.subTest(url=url), self.assertRaises(ValueError):
                matcher._validate_remote_url(url)


class _Handler(BaseHTTPRequestHandler):
    def log_message(self, *args) -> None:  # silence per-request stderr noise
        pass

    def do_GET(self) -> None:  # noqa: N802 (http.server API)
        try:
            if self.path == "/redirect":
                self.send_response(302)
                self.send_header("Location", "/ok")
                self.end_headers()
                return
            if self.path == "/big-nolength":
                # no Content-Length: the client must rely on the streaming cap
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.end_headers()
                chunk = b"x" * (1024 * 1024)
                for _ in range(11):
                    self.wfile.write(chunk)
                return
            if self.path == "/big-length":
                # declared over the cap: the cheap header check should refuse
                self.send_response(200)
                self.send_header(
                    "Content-Length", str(matcher.MAX_REMOTE_IMAGE_BYTES + 1)
                )
                self.end_headers()
                return
            self.send_response(404)
            self.end_headers()
        except (BrokenPipeError, ConnectionResetError):
            # the client cut us off after enforcing the cap; expected
            pass


class DownloadCapTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        host, port = cls.server.server_address
        cls.base = f"http://{host}:{port}"

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=5)

    def _download(self, path: str) -> None:
        # the allowlist is covered above; here we only exercise the transport,
        # so let the local http URL through
        with mock.patch.object(
            matcher, "_validate_remote_url", side_effect=lambda value: value
        ):
            matcher._download_image(f"{self.base}{path}")

    def test_streaming_cap_refuses_oversize_body(self) -> None:
        with self.assertRaises(ValueError):
            self._download("/big-nolength")

    def test_declared_length_refuses_oversize_body(self) -> None:
        with self.assertRaises(ValueError):
            self._download("/big-length")

    def test_redirects_are_refused(self) -> None:
        with self.assertRaises(ValueError):
            self._download("/redirect")


if __name__ == "__main__":
    unittest.main()
