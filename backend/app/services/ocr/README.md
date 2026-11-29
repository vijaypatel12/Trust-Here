# OfferTrust OCR Service (`backend/app/services/ocr/`)

Isolated PDF text & structured field extraction service using `pdfplumber` (digital PDFs) and `pytesseract` + `pdf2image` + OpenCV (scanned PDFs).

## System Dependencies

1. **Tesseract OCR** (`tesseract-ocr`, language packs: `eng`, `hin`)
   - **Windows:** Install from UB Mannheim Tesseract builds and select `eng` and `hin` language packs. Set `TESSERACT_CMD` if not on `PATH`.
   - **Ubuntu/Debian:** `sudo apt-get install tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin`
   - **macOS:** `brew install tesseract tesseract-lang`
2. **Poppler** (`poppler-utils`)
   - **Windows:** Download Poppler for Windows and add `bin/` to `PATH`.
   - **Ubuntu/Debian:** `sudo apt-get install poppler-utils`
   - **macOS:** `brew install poppler`

## Environment Variables

- `TESSERACT_CMD`: Path to `tesseract` executable (optional if on `PATH`).
- `OCR_CONFIDENCE_THRESHOLD`: Default `0.6` (fields below this are marked `needs_manual_review: true`).
- `OCR_MAX_PAGES`: Default `25`.

## Usage

```python
from app.services.ocr import process_offer_pdf

result = process_offer_pdf("offer.pdf")
print(result["status"], result["pdf_type"], result["fields"]["ctc"])
```

## Known Limitations

- Extraction is **not** proof of genuineness.
- Scanned OCR accuracy depends on scan DPI and contrast; fields below threshold require manual review.
