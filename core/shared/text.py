import re

_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_PHONE_JUNK = re.compile(r"[\s\-().]")


def normalize_digits(value: str) -> str:
    """Persian/Arabic-Indic digits -> ASCII."""
    return value.translate(_DIGITS)


def clean_phone(value: str | None) -> str | None:
    """ASCII digits, no separators, optional leading '+'. Empty -> None."""
    if value is None:
        return None
    cleaned = _PHONE_JUNK.sub("", normalize_digits(value))
    return cleaned or None
