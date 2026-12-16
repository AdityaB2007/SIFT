import os

from fastapi import HTTPException
import httpx

OCR_URL = "https://api.ocr.space/parse/image"


async def extract_text(
    file_data: bytes,
    filename: str,
    content_type: str = "application/octet-stream",
) -> str:
    key = os.getenv("OCR_SPACE_API_KEY")
    if not key:
        raise HTTPException(
            status_code=500,
            detail="OCR API key is unconfigured.",
        )
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                OCR_URL,
                headers={"apikey": key},
                files={
                    "file": (
                        filename,
                        file_data,
                        content_type or "application/octet-stream",
                    )
                },
                data={"OCREngine": "2"},
            )
        response.raise_for_status()
        try:
            result = response.json()
        except ValueError as exc:
            raise HTTPException(
                status_code=502,
                detail="Received an invalid response from the OCR service.",
            ) from exc
    except httpx.TimeoutException as exc:
        raise HTTPException(
            status_code=504,
            detail="OCR service timed out. Please try again.",
        ) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail="Unable to communicate with the OCR service. Please try again.",
        ) from exc

    if not isinstance(result, dict):
        raise HTTPException(
            status_code=502,
            detail="Received an invalid response from the OCR service.",
        )

    if result.get("IsErroredOnProcessing"):
        error_msg = result.get("ErrorMessage") or "Failure in processing OCR."
        if isinstance(error_msg, list):
            error_msg = ", ".join(str(msg) for msg in error_msg if msg) or "Failure in processing OCR."
        raise HTTPException(
            status_code=422,
            detail=str(error_msg),
        )

    results_parsed = result.get("ParsedResults")
    if not isinstance(results_parsed, list) or not results_parsed:
        raise HTTPException(
            status_code=422,
            detail="Unable to extract any text.",
        )

    pages_text: list[str] = []
    for page in results_parsed:
        if not isinstance(page, dict):
            continue
        parsed_text = page.get("ParsedText")
        if isinstance(parsed_text, str) and parsed_text.strip():
            pages_text.append(parsed_text.strip())

    if not pages_text:
        raise HTTPException(status_code=422, detail="Unable to extract any text.")

    return "\n".join(pages_text)