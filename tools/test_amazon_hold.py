#!/usr/bin/env python3
"""The owner's hold of 2026-12-14: these tools must not request a public Amazon page."""
import os
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

for name in ("CREATORS_API_CLIENT_ID", "CREATORS_API_CLIENT_SECRET", "CREATORS_CREDENTIAL_ID", "CREATORS_CREDENTIAL_SECRET"):
    os.environ.pop(name, None)

import sys
sys.path.insert(0, str(Path(__file__).parent))
import asin_lookup  # noqa: E402
import validate_asin_mappings  # noqa: E402
import validate_asins  # noqa: E402


def refuse(*args, **kwargs):
    raise AssertionError("a network request was attempted")


class AmazonHold(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(urllib.request, "urlopen", side_effect=refuse)
        self.urlopen = patcher.start()
        self.addCleanup(patcher.stop)

    def test_lookup_without_credentials_makes_no_request(self):
        with mock.patch.object(asin_lookup, "CREATORS_API_CLIENT_ID", ""), mock.patch.object(asin_lookup, "CREATORS_API_CLIENT_SECRET", ""):
            result = asin_lookup.verify_asin("B000000000", "Test product")
        self.assertEqual(result.source, "hold")
        self.assertFalse(result.ok)
        self.urlopen.assert_not_called()

    def test_page_helpers_make_no_request(self):
        self.assertIsNone(asin_lookup._scrape_amazon("B000000000")[0])
        self.assertEqual(validate_asin_mappings.scrape_lookup("B000000000").verdict, "INCONCLUSIVE")
        self.urlopen.assert_not_called()

    def test_held_lookup_is_unverified_not_failed(self):
        record = {"destination_type": "asin", "asin": "B000000000", "product": "Test product"}
        with mock.patch.object(asin_lookup, "CREATORS_API_CLIENT_ID", ""):
            report = validate_asins.validate_records([record], static_only=False)
        self.assertEqual((report["failed"], report["dead_asins"], report["unverified_live_checks"]), (0, 0, 1))
        self.urlopen.assert_not_called()

    def test_local_search_link_rule_still_blocks(self):
        record = {"destination_type": "search", "url": "https://www.amazon.com/s?k=x", "product": "X", "asin": ""}
        self.assertEqual(validate_asins.validate_records([record], static_only=False)["failed"], 1)


if __name__ == "__main__":
    unittest.main()
