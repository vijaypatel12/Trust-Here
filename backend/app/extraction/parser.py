"""Deterministic parser extracting offer letter fields from PyMuPDF/EasyOCR text."""

from __future__ import annotations

import re
from collections.abc import Callable, Mapping, Sequence
from datetime import date
from decimal import Decimal, InvalidOperation

from app.extraction.types import (
    ExtractedField,
    ExtractedLine,
    PageExtraction,
)

_SPLIT_LABEL_LOOKAHEAD = (
    r"(?:Candidate(?:'s)?\s+Name|Applicant\s+Name|Employee\s+Name|"
    r"Recipient\s+Name|Full\s+Name|Company\s+Name|Organization\s+Name|Organisation\s+Name|"
    r"Organization|Organisation|Employer(?:\s+Name)?|Issued\s+By|"
    r"Job\s+Role|Job\s+Title|Role\s+Title|Position(?:\s+Title)?|Designation|Role|"
    r"Annual\s+Fixed\s+(?:Compensation|Pay|CTC|Salary)|Fixed\s+(?:Compensation|Pay|CTC|Salary|Component)|"
    r"Base\s+(?:Salary|Pay)|"
    r"Annual\s+Variable\s+(?:Compensation|Pay|CTC|Bonus)|Variable\s+(?:Compensation|Pay|CTC|Bonus|Incentive)|"
    r"Performance\s+Bonus|Target\s+Bonus|Total\s+CTC|Annual\s+CTC|Cost\s+to\s+Company|CTC|"
    r"Offer\s+(?:Reference\s+)?(?:ID|Id|No\.?|Number|Ref(?:\.?\s*No\.?)?)|Reference\s+(?:ID|No\.?)|Ref\.?\s*No\.?|"
    r"Offer\s+Issue\s+Date|Date\s+of\s+Issue|Issue\s+Date|Issued\s+(?:On|Date)|Offer\s+Date|"
    r"Expected\s+Joining\s+Date|Joining\s+Date|Date\s+of\s+Joining|Start\s+Date|DOJ|Date)"
    r"\s*[:\-]"
)

_SEGMENT_SPLIT_RE = re.compile(
    rf"\s*\|\s*|\t+|\s{{2,}}(?={_SPLIT_LABEL_LOOKAHEAD})",
    re.IGNORECASE,
)

# Parse order checks Fixed/Variable labels before CTC to ensure "Fixed CTC" never matches CTC.
_PARSE_FIELD_ORDER: tuple[str, ...] = (
    "candidate_name",
    "company_name",
    "job_role",
    "fixed_compensation",
    "variable_compensation",
    "ctc",
    "offer_id",
    "offer_issue_date",
    "joining_date",
)

_PLACEHOLDER_VALUES = frozenset(
    {
        "n/a",
        "na",
        "nil",
        "none",
        "null",
        "tbd",
        "to be decided",
        "to be announced",
        "tba",
        "unknown",
        "-",
        "--",
        "---",
        "xxxx",
    }
)

_GENERIC_SALUTATIONS = frozenset(
    {
        "candidate",
        "applicant",
        "recipient",
        "sir",
        "madam",
        "sir/madam",
        "team",
        "all",
        "user",
        "friend",
    }
)

_MONTHS: dict[str, int] = {
    "jan": 1,
    "january": 1,
    "feb": 2,
    "february": 2,
    "mar": 3,
    "march": 3,
    "apr": 4,
    "april": 4,
    "may": 5,
    "jun": 6,
    "june": 6,
    "jul": 7,
    "july": 7,
    "aug": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "oct": 10,
    "october": 10,
    "nov": 11,
    "november": 11,
    "dec": 12,
    "december": 12,
}

# Stop tail capture if another field label appears on the same line after spacing.
_NEXT_LABEL_STOP = (
    r"(?=\s{2,}(?:Candidate\s+Name|Employee\s+Name|Applicant\s+Name|"
    r"Company\s+Name|Organization|Organisation|Job\s+Role|Job\s+Title|Role\s+Title|"
    r"Position|Designation|Offer\s+ID|Offer\s+Ref|Offer\s+No|Reference\s+No|"
    r"Offer\s+Issue\s+Date|Issue\s+Date|Issued\s+On|Date\s+of\s+Issue|"
    r"Joining\s+Date|Date\s+of\s+Joining|Start\s+Date|DOJ|"
    r"Total\s+CTC|Annual\s+CTC|Cost\s+to\s+Company|CTC|"
    r"Fixed\s+(?:Compensation|Pay|CTC|Salary)|Base\s+(?:Salary|Pay)|"
    r"Variable\s+(?:Compensation|Pay|Bonus)|Performance\s+Bonus|Target\s+Bonus)"
    r"\s*[:\-]|$)"
)

_LABEL_PATTERNS: dict[str, tuple[re.Pattern[str], ...]] = {
    "candidate_name": (
        re.compile(
            rf"^(?:Candidate(?:'s)?\s+Name|Applicant\s+Name|Employee\s+Name|"
            rf"Recipient\s+Name|Name\s+of\s+(?:the\s+)?Candidate|Full\s+Name)\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
        re.compile(
            rf"^Name\s*[:\-]\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
    ),
    "company_name": (
        re.compile(
            rf"^(?:Company\s+Name|Organization\s+Name|Organisation\s+Name|"
            rf"Employer\s+Name|Employer|Organization|Organisation|"
            rf"Issuing\s+Company|Issued\s+By)\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
        re.compile(
            rf"^Company\s*[:\-]\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
    ),
    "job_role": (
        re.compile(
            rf"^(?:Job\s+Role|Job\s+Title|Role\s+Title|Position\s+Title|"
            rf"Position\s+Offered|Designation|Job\s+Position)\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
        re.compile(
            rf"^(?:Role|Position|Title)\s*[:\-]\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
    ),
    "fixed_compensation": (
        re.compile(
            rf"^(?:Annual\s+Fixed\s+(?:Compensation|Pay|CTC|Salary)|"
            rf"Fixed\s+(?:Compensation|Pay|CTC|Salary|Component)|"
            rf"Annual\s+Base\s+(?:Salary|Pay|Compensation)|"
            rf"Base\s+(?:Salary|Pay|Compensation))\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
    ),
    "variable_compensation": (
        re.compile(
            rf"^(?:Annual\s+Variable\s+(?:Compensation|Pay|CTC|Bonus)|"
            rf"Variable\s+(?:Compensation|Pay|CTC|Salary|Component|Bonus|Incentive)|"
            rf"Performance\s+Bonus|Target\s+(?:Variable\s+)?Bonus|"
            rf"Annual\s+(?:Bonus|Incentive))\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
    ),
    "ctc": (
        re.compile(
            rf"^(?:Total\s+CTC|Annual\s+CTC|Gross\s+CTC|"
            rf"Total\s+Cost\s+to\s+Company|Cost\s+to\s+Company|"
            rf"Total\s+(?:Annual\s+)?Compensation|Annual\s+Compensation|"
            rf"Total\s+Package|Gross\s+Annual\s+(?:Salary|Compensation))\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
        re.compile(
            rf"^(?<!Fixed\s)(?<!Variable\s)CTC(?:\s*\(Annual\))?\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
    ),
    "offer_id": (
        re.compile(
            rf"^(?:Offer\s+(?:Reference\s+)?(?:ID|Id|No\.?|Number|Code)|"
            rf"Offer\s+Ref(?:\.?\s*No\.?)?|Letter\s+(?:ID|Ref(?:\.?\s*No\.?)?)|"
            rf"Reference\s+(?:ID|No\.?|Number)|Ref\.?\s*No\.?)\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
    ),
    "offer_issue_date": (
        re.compile(
            rf"^(?:Offer\s+Issue\s+Date|Date\s+of\s+Issue|Issue\s+Date|"
            rf"Issued\s+(?:On|Date)|Offer\s+Date|Letter\s+Date)\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
        re.compile(
            rf"^Date\s*[:\-]\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
    ),
    "joining_date": (
        re.compile(
            rf"^(?:Expected\s+Joining\s+Date|Proposed\s+Joining\s+Date|"
            rf"Joining\s+Date|Date\s+of\s+Joining|DOJ|Start\s+Date|"
            rf"(?:Date\s+of\s+)?Commencement(?:\s+Date)?|Reporting\s+Date)\s*[:\-]?\s*(.*?){_NEXT_LABEL_STOP}",
            re.IGNORECASE,
        ),
    ),
}

_ALL_HEADER_LABEL_RE = re.compile(
    r"^(?:Candidate(?:'s)?\s+Name|Applicant\s+Name|Employee\s+Name|"
    r"Company\s+Name|Organization|Organisation|Job\s+Role|Job\s+Title|"
    r"Position|Designation|Total\s+CTC|Annual\s+CTC|Cost\s+to\s+Company|CTC|"
    r"Fixed\s+(?:Compensation|Pay|CTC|Salary)|Base\s+(?:Salary|Pay)|"
    r"Variable\s+(?:Compensation|Pay|Bonus)|Performance\s+Bonus|Target\s+Bonus|"
    r"Offer\s+(?:ID|Ref|No)|Offer\s+Issue\s+Date|Issue\s+Date|Issued\s+On|"
    r"Joining\s+Date|Date\s+of\s+Joining|Start\s+Date|DOJ)\s*[:\-]?",
    re.IGNORECASE,
)

# Prose fallback regexes for unstructured offer letters
_SALUTATION_RE = re.compile(
    r"^\s*Dear\s+(?:(?:Mr|Ms|Mrs|Dr|Mx)\.?\s+)?([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){0,3})\s*[,:]?\s*$"
)
_COMPANY_SUFFIX_RE = re.compile(
    r"\b(?:Pvt\.?\s*Ltd\.?|Private\s+Limited|Limited|Ltd\.?|Inc\.?|Corp\.?|"
    r"Corporation|LLP|LLC|Technologies|Solutions|Systems|Consulting)\b",
    re.IGNORECASE,
)
_COMPANY_PROSE_RE = re.compile(
    r"(?:welcome\s+to|on\s+behalf\s+of|offer\s+of\s+employment\s+(?:with|at|from)|"
    r"employment\s+with)\s+([A-Z][A-Za-z0-9&.,'()\-\s]{2,80}?)"
    r"(?=\s*(?:for\s+the\s+(?:role|position)|as\s+(?:a|an)\b|\.|,|!|\n|$))",
    re.IGNORECASE,
)
_ROLE_PROSE_RE = re.compile(
    r"(?:offer\s+you\s+the\s+(?:role|position)\s+of|position\s+of|role\s+of|"
    r"appointed\s+as|designated\s+as|employment\s+as)\s+"
    r"([A-Z][A-Za-z0-9/+&.,\-\s]{2,70}?)"
    r"(?=\s*(?:with|at|in|effective|starting|on|from|\.|,|!|\n|$))",
    re.IGNORECASE,
)
_JOINING_PROSE_RE = re.compile(
    r"(?:expected\s+to\s+join\s+(?:us\s+)?on(?:\s+or\s+before)?|"
    r"join(?:ing)?\s+(?:on|date\s+will\s+be)|commence(?:ment)?\s+on|"
    r"start\s+on)\s+([A-Za-z0-9,/\-\s]{6,32}?)(?=\s*(?:\.|;|$|\n|at\b|with\b))",
    re.IGNORECASE,
)
_CTC_PROSE_RE = re.compile(
    r"(?:total\s+(?:annual\s+)?(?:cost\s+to\s+company|CTC|compensation)|annual\s+CTC)\s+"
    r"(?:will\s+be|is|of)\s+([^\n.;]{3,50})",
    re.IGNORECASE,
)

# Date parsing helpers
_MONTHS_PER_YEAR = 12
# ``(matched_token, parsed_date)``; the date is ``None`` when the token is not a real date.
_DateMatch = tuple[str, date | None]
_ISO_DATE_RE = re.compile(r"\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b")
_SLASH_DATE_RE = re.compile(r"\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b")
_DMY_WORD_DATE_RE = re.compile(
    r"\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9}),?\s+(\d{4})\b",
    re.IGNORECASE,
)
_MDY_WORD_DATE_RE = re.compile(
    r"\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b",
    re.IGNORECASE,
)

# Monetary parsing helpers
_CURRENCY_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"(?:₹|\bINR\b|\bRs\.?\b)", re.IGNORECASE), "INR"),
    (re.compile(r"(?:\$|\bUSD\b)", re.IGNORECASE), "USD"),
    (re.compile(r"(?:€|\bEUR\b)", re.IGNORECASE), "EUR"),
    (re.compile(r"(?:£|\bGBP\b)", re.IGNORECASE), "GBP"),
)
_AMOUNT_RE = re.compile(
    r"(-?\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|-?\d+(?:\.\d+)?)\s*"
    r"(?:(LPA|Lakhs?(?:\s+per\s+annum)?|Cr(?:ores?)?|K\b))?",
    re.IGNORECASE,
)
_INDIAN_GROUPING_RE = re.compile(r"\b\d{1,2},\d{2},\d{3}\b")
_ZERO_AMOUNT_RE = re.compile(r"(?:nil|zero|none|₹?\s*0(?:\.0+)?)", re.IGNORECASE)
_MONTHLY_PAY_TOKENS = ("/month", "per month", "p.m.", "monthly")
_THOUSAND = Decimal("1000")
_LAKH = Decimal("100000")
_CRORE = Decimal("10000000")

_OFFER_ID_TOKEN_RE = re.compile(r"([A-Za-z0-9][A-Za-z0-9\-/_.]{1,62})")

# A company letterhead is only looked for in the first few short lines.
_LETTERHEAD_SCAN_LINES = 6
_LETTERHEAD_MAX_CHARS = 100


def _expand_segments(pages: Sequence[PageExtraction]) -> list[ExtractedLine]:
    """Split each line into label/value segments.

    Table-like layouts put several ``Label: value`` pairs on one visual line,
    separated by pipes, tabs or wide gaps; each becomes its own segment.
    """
    segments: list[ExtractedLine] = []
    for page in pages:
        for line in page.lines:
            parts = _SEGMENT_SPLIT_RE.split(line.text)
            for part in parts:
                cleaned = part.strip()
                if cleaned:
                    segments.append(
                        ExtractedLine(
                            page_number=line.page_number,
                            text=cleaned,
                            source=line.source,
                            confidence=line.confidence,
                        )
                    )
    return segments


def _clean_captured_text(value: str) -> str:
    """Strip label punctuation and collapse runs of whitespace."""
    cleaned = value.strip().lstrip(":-|").strip()
    cleaned = re.sub(r"\s{2,}", " ", cleaned)
    return cleaned.strip(" ;|")


def _is_placeholder(value: str) -> bool:
    """Return whether ``value`` is a "not available" style placeholder."""
    return value.strip().lower() in _PLACEHOLDER_VALUES


def _safe_date(year: int, month: int, day: int) -> date | None:
    """Return the calendar date, or ``None`` when the components are not a real date."""
    try:
        return date(year, month, day)
    except ValueError:
        return None


def _parse_iso_date(text: str) -> _DateMatch | None:
    """Match ``YYYY-MM-DD`` (or with slashes)."""
    match = _ISO_DATE_RE.search(text)
    if not match:
        return None
    year, month, day = (int(group) for group in match.groups())
    return match.group(0), _safe_date(year, month, day)


def _parse_word_date(
    text: str, pattern: re.Pattern[str], *, day_group: int, month_group: int
) -> _DateMatch | None:
    """Match a date whose month is spelled out; the year is always group 3.

    An unrecognised month word yields ``None`` so later formats can still try.
    """
    match = pattern.search(text)
    if not match:
        return None
    month = _MONTHS.get(match.group(month_group).lower())
    if not month:
        return None
    return match.group(0), _safe_date(int(match.group(3)), month, int(match.group(day_group)))


def _parse_dmy_word_date(text: str) -> _DateMatch | None:
    """Match ``12th March 2025`` style dates."""
    return _parse_word_date(text, _DMY_WORD_DATE_RE, day_group=1, month_group=2)


def _parse_mdy_word_date(text: str) -> _DateMatch | None:
    """Match ``March 12, 2025`` style dates."""
    return _parse_word_date(text, _MDY_WORD_DATE_RE, day_group=2, month_group=1)


def _parse_slash_date(text: str) -> _DateMatch | None:
    """Match numeric ``DD/MM/YYYY`` dates, falling back to ``MM/DD/YYYY``.

    Day-first is assumed unless only the month-first reading is possible.
    """
    match = _SLASH_DATE_RE.search(text)
    if not match:
        return None
    first, second, year = (int(group) for group in match.groups())
    if second > _MONTHS_PER_YEAR and 1 <= first <= _MONTHS_PER_YEAR:
        month, day = first, second
    else:
        day, month = first, second
    return match.group(0), _safe_date(year, month, day)


# Tried in order; the first format that matches decides the result.
_DATE_PARSERS: tuple[Callable[[str], _DateMatch | None], ...] = (
    _parse_iso_date,
    _parse_dmy_word_date,
    _parse_mdy_word_date,
    _parse_slash_date,
)


def parse_date_value(raw: str) -> tuple[str, date | None]:
    """Normalize a date substring if present; preserve raw token for validation.

    Returns ``(token, parsed)``. ``parsed`` is ``None`` when a date-like token
    was found but is not a real calendar date, or when no date was found (in
    which case ``token`` is the cleaned input).
    """
    text = _clean_captured_text(raw)
    for parser in _DATE_PARSERS:
        result = parser(text)
        if result is not None:
            return result
    return text, None


def _detect_currency(text: str) -> str | None:
    """Return the ISO currency code signalled by a symbol, code or number grouping."""
    for pattern, code in _CURRENCY_PATTERNS:
        if pattern.search(text):
            return code
    if _INDIAN_GROUPING_RE.search(text):
        # Indian numbering system (xx,xx,xxx) when currency glyph was dropped by PDF font/OCR.
        return "INR"
    return None


def _indian_unit_multiplier(unit: str) -> Decimal | None:
    """Return the multiplier for a lakh/crore unit, or ``None`` for any other unit."""
    if unit.startswith(("lpa", "lakh")):
        return _LAKH
    if unit.startswith("cr"):
        return _CRORE
    return None


def parse_money_value(
    raw: str, *, allow_zero: bool = False
) -> tuple[Decimal | None, str | None, str | None]:
    """Parse monetary text into ``(normalized_amount, currency, pay_period)``."""
    text = _clean_captured_text(raw)
    if not text:
        return None, None, None

    currency = _detect_currency(text)
    # Amounts are annual unless the text explicitly says they are monthly.
    lowered = text.lower()
    pay_period = "monthly" if any(tok in lowered for tok in _MONTHLY_PAY_TOKENS) else "annual"

    if allow_zero and _ZERO_AMOUNT_RE.fullmatch(text):
        return Decimal("0.00"), currency or "INR", pay_period

    match = _AMOUNT_RE.search(text)
    if not match:
        return None, currency, pay_period

    num_str = match.group(1).replace(",", "")
    unit = (match.group(2) or "").strip().lower()

    try:
        amount = Decimal(num_str)
    except InvalidOperation:
        return None, currency, pay_period

    indian_multiplier = _indian_unit_multiplier(unit)
    if indian_multiplier is not None:
        # Lakh and crore are Indian annual-package units.
        amount *= indian_multiplier
        currency = currency or "INR"
        pay_period = "annual"
    elif unit == "k":
        amount *= _THOUSAND

    return amount.quantize(Decimal("0.01")), currency, pay_period


def _parse_offer_id_token(raw: str) -> str:
    """Pull the reference-code token out of a captured offer ID value."""
    text = _clean_captured_text(raw)
    match = _OFFER_ID_TOKEN_RE.search(text)
    if not match:
        return text
    return match.group(1).strip(".,;")


def _build_field(field_name: str, raw_value: str, line: ExtractedLine) -> ExtractedField:
    """Create an ``ExtractedField`` with the normalization appropriate to its type."""
    raw_clean = _clean_captured_text(raw_value)
    if field_name in {"offer_issue_date", "joining_date"}:
        token, parsed_date = parse_date_value(raw_clean)
        return ExtractedField(
            name=field_name,
            raw_value=token,
            normalized_value=parsed_date,
            confidence=line.confidence,
            source=line.source,
            page_number=line.page_number,
        )

    if field_name in {"ctc", "fixed_compensation", "variable_compensation"}:
        amount, currency, pay_period = parse_money_value(
            raw_clean, allow_zero=(field_name == "variable_compensation")
        )
        return ExtractedField(
            name=field_name,
            raw_value=raw_clean,
            normalized_value=amount,
            currency=currency,
            pay_period=pay_period,
            confidence=line.confidence,
            source=line.source,
            page_number=line.page_number,
        )

    normalized = _parse_offer_id_token(raw_clean) if field_name == "offer_id" else raw_clean
    return ExtractedField(
        name=field_name,
        raw_value=raw_clean,
        normalized_value=normalized,
        confidence=line.confidence,
        source=line.source,
        page_number=line.page_number,
    )


def _capture_label_value(
    pattern: re.Pattern[str], segments: Sequence[ExtractedLine], idx: int
) -> tuple[str, ExtractedLine] | None:
    """Return ``(value, source_line)`` when ``pattern`` labels a value at ``idx``.

    If the label has no value on its own line, the next line on the same page
    is used, unless that line is itself another field label.
    """
    line = segments[idx]
    match = pattern.search(line.text)
    if not match:
        return None
    value = _clean_captured_text(match.group(1))
    if value:
        return value, line

    if idx + 1 < len(segments):
        next_line = segments[idx + 1]
        if next_line.page_number == line.page_number and not _ALL_HEADER_LABEL_RE.match(
            next_line.text
        ):
            value = _clean_captured_text(next_line.text)
            if value:
                return value, next_line
    return None


def _field_from_label(field_name: str, value: str, line: ExtractedLine) -> ExtractedField:
    """Build the field for a labelled value, keeping placeholders un-normalized.

    An explicit placeholder ("TBD", "N/A") is preserved with
    ``normalized_value=None`` so the validator can report it. "Nil"/"Zero"
    variable compensation is a real value and is parsed normally.
    """
    is_zero_variable = field_name == "variable_compensation" and value.strip().lower() in {
        "nil",
        "zero",
    }
    if _is_placeholder(value) and not is_zero_variable:
        return ExtractedField(
            name=field_name,
            raw_value=value,
            normalized_value=None,
            confidence=line.confidence,
            source=line.source,
            page_number=line.page_number,
        )
    return _build_field(field_name, value, line)


def _labelled_field_at(
    segments: Sequence[ExtractedLine], idx: int, already_extracted: Mapping[str, ExtractedField]
) -> ExtractedField | None:
    """Return the first not-yet-extracted field labelled on line ``idx``, if any."""
    for field_name in _PARSE_FIELD_ORDER:
        if field_name in already_extracted:
            continue
        for pattern in _LABEL_PATTERNS[field_name]:
            captured = _capture_label_value(pattern, segments, idx)
            if captured is not None:
                value, source_line = captured
                return _field_from_label(field_name, value, source_line)
    return None


def _first_prose_field(
    field_name: str,
    pattern: re.Pattern[str],
    segments: Sequence[ExtractedLine],
    *,
    require_normalized: bool = False,
) -> ExtractedField | None:
    """Build ``field_name`` from the first line whose prose matches ``pattern``.

    With ``require_normalized`` a match whose value cannot be normalized is
    skipped and the search continues on later lines.
    """
    for line in segments:
        match = pattern.search(line.text)
        if not match:
            continue
        field = _build_field(field_name, match.group(1), line)
        if not require_normalized or field.normalized_value is not None:
            return field
    return None


def _fallback_candidate_name(segments: Sequence[ExtractedLine]) -> ExtractedField | None:
    """Take the candidate name from a "Dear <Name>," salutation."""
    for line in segments:
        salutation = _SALUTATION_RE.match(line.text)
        if salutation:
            name = _clean_captured_text(salutation.group(1))
            if name.lower() not in _GENERIC_SALUTATIONS:
                return _build_field("candidate_name", name, line)
    return None


def _fallback_company_name(segments: Sequence[ExtractedLine]) -> ExtractedField | None:
    """Take the company from welcome prose, else from a letterhead line."""
    field = _first_prose_field("company_name", _COMPANY_PROSE_RE, segments)
    if field is not None:
        return field
    for line in segments[:_LETTERHEAD_SCAN_LINES]:
        if (
            not _ALL_HEADER_LABEL_RE.match(line.text)
            and _COMPANY_SUFFIX_RE.search(line.text)
            and len(line.text) <= _LETTERHEAD_MAX_CHARS
        ):
            return _build_field("company_name", line.text, line)
    return None


def _fallback_job_role(segments: Sequence[ExtractedLine]) -> ExtractedField | None:
    """Take the role from prose such as "the position of <Role>"."""
    return _first_prose_field("job_role", _ROLE_PROSE_RE, segments)


def _fallback_ctc(segments: Sequence[ExtractedLine]) -> ExtractedField | None:
    """Take the CTC from prose, accepting only a parseable amount."""
    return _first_prose_field("ctc", _CTC_PROSE_RE, segments, require_normalized=True)


def _fallback_joining_date(segments: Sequence[ExtractedLine]) -> ExtractedField | None:
    """Take the joining date from prose, accepting only a real calendar date."""
    return _first_prose_field(
        "joining_date", _JOINING_PROSE_RE, segments, require_normalized=True
    )


_FALLBACK_FINDERS: tuple[
    tuple[str, Callable[[Sequence[ExtractedLine]], ExtractedField | None]], ...
] = (
    ("candidate_name", _fallback_candidate_name),
    ("company_name", _fallback_company_name),
    ("job_role", _fallback_job_role),
    ("ctc", _fallback_ctc),
    ("joining_date", _fallback_joining_date),
)


class OfferFieldParser:
    """Extracts the 9 OfferTrust offer fields from embedded or OCR'd pages."""

    def parse(self, pages: Sequence[PageExtraction]) -> dict[str, ExtractedField]:
        """Return the offer fields found in ``pages``, keyed by field name.

        Explicitly labelled values win; prose and letterhead heuristics only
        fill fields that no label provided. Absent fields are simply omitted.
        """
        segments = _expand_segments(pages)
        extracted: dict[str, ExtractedField] = {}

        # Tier 1: explicit labelled fields (with next-line continuation support).
        # Each line contributes at most one field.
        for idx in range(len(segments)):
            field = _labelled_field_at(segments, idx, extracted)
            if field is not None:
                extracted[field.name] = field

        # Tier 2: contextual / letterhead / prose fallback for unlabelled documents.
        self._apply_fallbacks(segments, extracted)
        return extracted

    def _apply_fallbacks(
        self,
        segments: Sequence[ExtractedLine],
        extracted: dict[str, ExtractedField],
    ) -> None:
        """Fill fields still missing from ``extracted`` using prose heuristics."""
        for field_name, finder in _FALLBACK_FINDERS:
            if field_name in extracted:
                continue
            field = finder(segments)
            if field is not None:
                extracted[field_name] = field
