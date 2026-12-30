from pathlib import Path

from pypdf import PdfReader

from docx import Document


def extract_text(file_path: Path) -> str:

    extension = file_path.suffix.lower()

    # Extract PDF
    if extension == ".pdf":

        reader = PdfReader(str(file_path))

        text = ""

        for page in reader.pages:

            page_text = page.extract_text() or ""

            text += page_text + "\n"

        return text


    # Extract DOCX
    elif extension == ".docx":

        document = Document(str(file_path))

        paragraphs = []

        for paragraph in document.paragraphs:

            paragraphs.append(paragraph.text)

        return "\n".join(paragraphs)


    # Extract TXT or Markdown
    elif extension in [".txt", ".md"]:

        return file_path.read_text(
            encoding="utf-8",
            errors="replace"
        )


    else:

        raise ValueError("Unsupported file format")