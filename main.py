"""Simple manifest test harness."""

from tests.test_manifest import run as run_manifest_tests


def main() -> int:
    return run_manifest_tests()


if __name__ == "__main__":
    raise SystemExit(main())
