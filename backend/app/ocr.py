import io
import os
import warnings
from abc import ABC, abstractmethod
from PIL import Image, UnidentifiedImageError
import pytesseract

Image.MAX_IMAGE_PIXELS = 16_000_000


def sanitized_image(data, mime):
    """Decode and re-encode evidence without metadata, names or executable formats."""
    if len(data) > 8 * 1024 * 1024:
        raise ValueError("Image exceeds 8 MB.")
    formats = {"image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WEBP"}
    if mime not in formats:
        raise ValueError("Choose a PNG, JPEG or WEBP image.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as image:
                if image.format != formats[mime] or getattr(image, "n_frames", 1) != 1:
                    raise ValueError("Image signature or animation is unsupported.")
                if image.width * image.height > 16_000_000:
                    raise ValueError("Image exceeds 16 megapixels.")
                image.verify()
            with Image.open(io.BytesIO(data)) as image:
                clean = image.convert("RGB")
                clean.thumbnail((2400, 2400))
                output = io.BytesIO()
                clean.save(output, format="PNG")
                value = output.getvalue()
                if len(value) > 8 * 1024 * 1024:
                    raise ValueError(
                        "Processed image is too large. Please crop it first."
                    )
                return value
    except (
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
        UnidentifiedImageError,
        OSError,
    ):
        raise ValueError("Image could not be decoded safely.")


class OCRProvider(ABC):
    @abstractmethod
    def extract_text(self, data, mime): ...


class LocalTesseract(OCRProvider):
    def extract_text(self, data, mime):
        if len(data) > 8 * 1024 * 1024:
            raise ValueError("Image exceeds 8 MB.")
        formats = {"image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WEBP"}
        if mime not in formats:
            raise ValueError("Choose a PNG, JPEG or WEBP image.")
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                with Image.open(io.BytesIO(data)) as image:
                    if (
                        image.format != formats[mime]
                        or getattr(image, "n_frames", 1) != 1
                    ):
                        raise ValueError("Image signature or animation is unsupported.")
                    if image.width * image.height > 16_000_000:
                        raise ValueError("Image exceeds 16 megapixels.")
                    image.verify()
                with Image.open(io.BytesIO(data)) as image:
                    image.load()
                    if os.getenv("TESSERACT_CMD"):
                        pytesseract.pytesseract.tesseract_cmd = os.environ[
                            "TESSERACT_CMD"
                        ]
                    text = pytesseract.image_to_string(
                        image.convert("RGB"),
                        lang=os.getenv("OCR_LANGUAGES", "eng"),
                        timeout=15,
                    )
        except (
            Image.DecompressionBombError,
            Image.DecompressionBombWarning,
            UnidentifiedImageError,
            OSError,
        ):
            raise ValueError("Image could not be decoded safely.")
        except (
            pytesseract.TesseractNotFoundError,
            pytesseract.TesseractError,
            RuntimeError,
        ):
            raise RuntimeError(
                "Local OCR is unavailable or timed out. Install Tesseract and its configured language packs, or paste the text in Message Analyzer."
            )
        if len(text) > 20000:
            raise ValueError("Extracted text exceeds 20,000 characters.")
        if not text.strip():
            raise ValueError(
                "No readable text found. Paste the text in Message Analyzer."
            )
        return text


OCR = LocalTesseract()
