# OfferTrust Backend

## System Dependencies for Modification Detection (`modification_ai`)

The `backend/app/services/modification_ai/` service uses `pdfplumber` for digital PDFs and falls back to `pytesseract` + `pdf2image` for scanned PDFs.

To enable scanned-PDF OCR and `pdf2image` rendering on your host, install:

1. **Tesseract OCR** (`tesseract-ocr`):
   - **Windows:** Install from UB Mannheim Tesseract builds and add `tesseract.exe` to `PATH`.
   - **Ubuntu/Debian:** `sudo apt-get install tesseract-ocr`
   - **macOS:** `brew install tesseract`
2. **Poppler** (`poppler-utils`):
   - **Windows:** Download Poppler for Windows and add its `bin/` directory to `PATH`.
   - **Ubuntu/Debian:** `sudo apt-get install poppler-utils`
   - **macOS:** `brew install poppler`
