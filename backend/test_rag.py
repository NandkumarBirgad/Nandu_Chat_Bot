from app.ai.knowledge import retrieve, count_chunks
from app.ai.llm import answer_with_evidence

print(f"RAG Tester ready! Chunks in DB: {count_chunks()} ('exit' lihun band kar)")

while True:
    q = input("\nTuza Question: ").strip()
    if q.lower() in ("exit", "quit"):
        break
    if not q:
        continue

    evidence = retrieve(q)
    print(f"-> Retrieved {len(evidence)} chunks:")
    for e in evidence:
        print(f"   [{e['distance']:.3f}] {e['source']} (chunk {e['chunk_index']}): {e['text'][:100]}...")

    print("-> Answer:", answer_with_evidence(q, evidence))