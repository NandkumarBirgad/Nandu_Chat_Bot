from pathlib import Path

import hashlib
import re

import chromadb

from chromadb.utils.embedding_functions import (
    SentenceTransformerEmbeddingFunction
)

from app.core.config import settings


# Initialize ChromaDB
client = chromadb.PersistentClient(
    path=settings.chroma_path
)


# Initialize embedding model
embedding_function = SentenceTransformerEmbeddingFunction(
    model_name="sentence-transformers/all-MiniLM-L6-v2"
)


# Create knowledge collection
collection = client.get_or_create_collection(
    name="nandkumar_verified_knowledge",

    embedding_function=embedding_function,

    metadata={"hnsw:space": "cosine"}
)


HEADING_PATTERN = re.compile(
    r"^(#{1,6}\s+.+|[A-Z][A-Z &/\-]{3,40})$"
)


def _split_long_block(
    text: str,
    chunk_size: int,
    overlap: int
):

    text = re.sub(r"\s+", " ", text).strip()

    if not text:
        return []

    chunks = []

    start = 0

    while start < len(text):

        end = min(start + chunk_size, len(text))

        if end < len(text):

            boundary = text.rfind(" ", start, end)

            if boundary > start + chunk_size // 2:

                end = boundary

        chunk = text[start:end].strip()

        if chunk:
            chunks.append(chunk)

        if end == len(text):
            break

        next_start = max(start + 1, end - overlap)
        space = text.find(" ", next_start, end)
        if space != -1:
            next_start = space + 1
        start = next_start

    return chunks


# Split document into smaller section-aware chunks
def split_text(
    text: str,
    chunk_size: int = 550,
    overlap: int = 100
):

    raw_lines = text.replace("\r\n", "\n").replace("\r", "\n").splitlines()
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in raw_lines]
    lines = [line for line in lines if line]

    if not lines:
        return []

    sections = []
    current_heading = ""
    current_lines = []

    for line in lines:
        if HEADING_PATTERN.match(line):
            if current_lines:
                sections.append((current_heading, "\n".join(current_lines)))
                current_lines = []
            current_heading = line.lstrip("#").strip()
        else:
            current_lines.append(line)

    if current_lines:
        sections.append((current_heading, "\n".join(current_lines)))

    chunks = []

    for heading, body in sections:
        if not heading:
            chunks.extend(_split_long_block(body, chunk_size, overlap))
            continue

        full_section = f"{heading}\n{body}"
        if len(full_section) <= chunk_size:
            chunks.append(full_section)
        else:
            # Keep the heading on every sub-chunk so context is preserved
            prefix = f"{heading}: "
            body_chunks = _split_long_block(
                body,
                max(150, chunk_size - len(prefix)),
                overlap
            )
            for piece in body_chunks:
                chunks.append(f"{prefix}{piece}")

    return chunks


# Add verified document to vector database
def add_verified_document(
    text: str,
    filename: str,
    category: str,
    document_id: str
):

    chunks = split_text(text)

    if not chunks:

        raise ValueError("No readable text found")

    ids = []

    metadatas = []

    for index, chunk in enumerate(chunks):

        chunk_id = hashlib.sha256(
            f"{document_id}:{index}:{chunk}".encode()
        ).hexdigest()[:20]

        ids.append(chunk_id)

        metadatas.append({

            "source": filename,

            "category": category,

            "document_id": document_id,

            "chunk_index": index,

            "verified": "true"

        })

    # Remove previous chunks for the same document_id to avoid duplicates
    collection.delete(where={"document_id": document_id})

    collection.upsert(

        ids=ids,

        documents=chunks,

        metadatas=metadatas

    )

    return len(chunks)


# Retrieve relevant information
def retrieve(query: str, top_k: int = 6, max_distance: float = 0.8):

    total = count_chunks()

    if total == 0:
        return []

    results = collection.query(

        query_texts=[query],

        n_results=min(top_k, total),

        where={"verified": "true"}

    )

    documents = results["documents"][0]

    metadata = results["metadatas"][0]

    distances = results["distances"][0]

    retrieved_data = []

    for document, meta, distance in zip(
        documents,
        metadata,
        distances
    ):

        if float(distance) > max_distance:
            continue

        retrieved_data.append({

            "text": document,

            "source": meta["source"],

            "category": meta["category"],

            "chunk_index": meta["chunk_index"],

            "distance": float(distance)

        })

    return retrieved_data


# Get knowledge base size
def count_chunks():

    return collection.count()


# List indexed documents grouped by document_id
def list_documents() -> list[dict]:

    total = count_chunks()
    if total == 0:
        return []

    rows = collection.get(include=["metadatas"])
    grouped: dict[str, dict] = {}

    for meta in rows.get("metadatas") or []:
        doc_id = meta.get("document_id", "unknown")
        if doc_id not in grouped:
            grouped[doc_id] = {
                "document_id": doc_id,
                "source": meta.get("source", "unknown"),
                "category": meta.get("category", "profile"),
                "chunks": 0,
            }
        grouped[doc_id]["chunks"] += 1

    return list(grouped.values())


# Delete all chunks for a document_id
def delete_document(document_id: str) -> int:

    existing = collection.get(
        where={"document_id": document_id},
        include=[]
    )
    removed = len(existing.get("ids") or [])
    if removed > 0:
        collection.delete(where={"document_id": document_id})
    return removed


# Get all verified chunks (used by explainable job matching)
def get_all_verified_chunks() -> list[dict]:

    total = count_chunks()
    if total == 0:
        return []

    rows = collection.get(
        where={"verified": "true"},
        include=["documents", "metadatas"]
    )
    items = []
    for doc, meta in zip(rows.get("documents") or [], rows.get("metadatas") or []):
        items.append({
            "text": doc,
            "source": meta.get("source", "unknown"),
            "category": meta.get("category", "profile"),
            "document_id": meta.get("document_id", "unknown"),
            "chunk_index": meta.get("chunk_index", 0),
        })
    return items