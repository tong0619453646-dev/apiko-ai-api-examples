import importlib.util
from pathlib import Path
import unittest
from unittest.mock import mock_open, patch
import urllib.error
import urllib.request


spec = importlib.util.spec_from_file_location("apiko_media", Path(__file__).with_name("apiko_media.py"))
apiko_media = importlib.util.module_from_spec(spec)
spec.loader.exec_module(apiko_media)


class DownloadAuthTests(unittest.TestCase):
    def test_save_sends_authorization_only_to_the_configured_api_origin(self):
        cases = (
            ("https://api.apiko.app", "https://api.apiko.app/result", True),
            ("https://api.apiko.app", "http://api.apiko.app/result", False),
            ("https://api.apiko.app", "https://api.apiko.app:443/result", False),
            ("https://api.apiko.app", "https://cdn.example.com/result", False),
            ("http://api.apiko.app", "http://api.apiko.app/result", False),
            ("http://localhost:9000", "http://localhost:9000/result", True),
            ("https://localhost:9000", "http://localhost:9000/result", False),
            ("http://127.0.0.1:9000", "http://127.0.0.1:9000/result", True),
        )
        with patch.dict(apiko_media.os.environ, {"APIKO_API_KEY": "test-key"}), patch("builtins.open", mock_open()):
            for base, url, authorized in cases:
                with self.subTest(base=base, url=url), patch.object(apiko_media, "API_BASE", base):
                    with patch.object(urllib.request, "build_opener") as build_opener:
                        opener = build_opener.return_value
                        opener.open.return_value.__enter__.return_value.read.return_value = b""
                        self.assertEqual(apiko_media.save(url, "result.bin"), "result.bin")
                        self.assertIsInstance(build_opener.call_args.args[0], apiko_media.DownloadRedirectHandler)
                        req = opener.open.call_args.args[0]
                        self.assertEqual(req.get_header("Authorization"), "Bearer test-key" if authorized else None)

    def test_https_redirect_to_http_is_refused(self):
        handler = apiko_media.DownloadRedirectHandler()
        req = urllib.request.Request("https://cdn.example.com/result")
        with self.assertRaisesRegex(urllib.error.HTTPError, "Refusing HTTPS-to-HTTP") as blocked:
            handler.redirect_request(req, None, 302, "Found", {}, "http://cdn.example.com/result")
        blocked.exception.close()

    def test_redirect_drops_authorization_when_the_origin_changes(self):
        handler = apiko_media.DownloadRedirectHandler()
        req = urllib.request.Request("https://api.apiko.app/result", headers={"Authorization": "Bearer test-key"})
        with patch.object(apiko_media, "API_BASE", "https://api.apiko.app"):
            same = handler.redirect_request(req, None, 302, "Found", {}, "https://api.apiko.app/final")
            self.assertEqual(same.get_header("Authorization"), "Bearer test-key")

            for url in ("https://cdn.example.com/final", "https://api.apiko.app:444/final"):
                with self.subTest(url=url):
                    other = handler.redirect_request(req, None, 302, "Found", {}, url)
                    self.assertIsNone(other.get_header("Authorization"))
                    returned = handler.redirect_request(other, None, 302, "Found", {}, "https://api.apiko.app/final")
                    self.assertIsNone(returned.get_header("Authorization"))


if __name__ == "__main__":
    unittest.main()
