import json
import re

from app.ai.knowledge import get_all_verified_chunks
from app.ai.llm import get_groq_client
from app.core.config import settings


# Exact canonical equivalences (same technology, different spelling)
_EXACT_ALIASES: dict[str, list[str]] = {
    "react": ["react.js", "reactjs", "react 19"],
    "react.js": ["react", "reactjs", "react 19"],
    "node": ["node.js", "nodejs"],
    "node.js": ["node", "nodejs"],
    "express": ["express.js", "expressjs"],
    "express.js": ["express", "expressjs"],
    "javascript": ["js", "es6"],
    "js": ["javascript"],
    "postgres": ["postgresql"],
    "postgresql": ["postgres"],
    "rest": ["rest api", "rest apis", "restful"],
    "rest api": ["rest apis", "restful api", "restful apis"],
    "rest apis": ["rest api", "restful api", "restful apis"],
    "tailwind": ["tailwind css", "tailwindcss"],
    "tailwind css": ["tailwind", "tailwindcss"],
    "html": ["html5"],
    "css": ["css3"],
    "jwt": ["json web token", "jwt oauth2", "jwt / oauth2"],
    "oauth": ["oauth2", "jwt oauth2", "jwt / oauth2"],
    "oauth2": ["oauth", "jwt oauth2", "jwt / oauth2"],
    "sqlalchemy": ["sqlalchemy orm", "sqlalchemy 2.0"],
    "git": ["git/github", "github"],
    "github": ["git/github"],
    "pandas": ["pandas"],
    "websocket": ["websockets"],
    "websockets": ["websocket"],
    "ml": ["machine learning", "tensorflow", "keras"],
    "deep learning": ["tensorflow", "keras", "cnn", "xception"],
    "computer vision": ["opencv", "cnn", "xception"],
    "etl": ["etl pipeline", "etl pipelines"],
    "etl pipelines": ["etl", "etl pipeline"],
}

# Broader concepts where verified evidence supports a PARTIAL (not full) match
_PARTIAL_EVIDENCE_MAP: dict[str, list[str]] = {
    "generative ai": ["rag", "gemini api", "llm", "voice ai"],
    "genai": ["rag", "gemini api", "llm", "voice ai"],
    "llm": ["rag", "gemini api"],
    "llms": ["rag", "gemini api"],
    "nlp": ["rag", "deep-translator", "regex", "fuzzy string matching"],
    "machine learning": ["tensorflow", "keras", "opencv", "cnn"],
    "ai": ["rag", "tensorflow", "keras", "opencv", "gemini api", "ai-driven"],
    "ai/ml": ["tensorflow", "keras", "opencv", "rag", "gemini api"],
    "full stack": ["full-stack", "react", "fastapi", "node.js"],
    "full-stack": ["full stack", "react", "fastapi", "node.js"],
    "backend development": ["fastapi", "flask", "node.js", "express.js", "rest apis"],
    "frontend development": ["react.js", "html", "css", "tailwind css"],
    "api development": ["rest apis", "fastapi", "flask", "express.js"],
    "authentication": ["jwt", "oauth2", "bcrypt", "firebase", "rbac"],
    "task queues": ["celery", "redis"],
    "caching": ["redis"],
    "real-time systems": ["websockets", "redis"],
    "data engineering": ["etl pipelines", "pandas", "sqlite upsert", "postgresql"],
}

_EXTRACT_SYSTEM_PROMPT = """
You extract structured hiring requirements from a Job Description.
Return ONLY a valid JSON object with these exact keys:
{
  "role_title": "string",
  "required_skills": ["concise skill/tech names"],
  "preferred_skills": ["concise skill/tech names"],
  "experience_years_required": 0,
  "experience_summary": "short string",
  "education_required": "short string"
}
Rules:
- Keep skills concise (1-3 words each, e.g. "Python", "FastAPI", "Kubernetes").
- Deduplicate required_skills and preferred_skills (if a skill is required, omit from preferred).
- Set experience_years_required to a number (0 for intern, student, fresher, or unspecified).
- Extract only what is stated in the job description. Never invent requirements.
"""

_ASSESSMENT_SYSTEM_PROMPT = """
You are Nandkumar Laxman Birgad's honest AI recruitment evaluator.
Write a concise, objective 3-5 sentence assessment based ONLY on:
1. The computed match breakdown provided to you (do NOT invent a different percentage).
2. The verified candidate evidence provided to you.
Rules:
- Never claim missing skills as present.
- Clearly note partial matches (for example, RAG/Gemini project work vs broad Generative AI experience).
- Distinguish academic/personal projects and internship work from multi-year full-time experience.
- Be balanced, honest, and helpful to a recruiter.
"""


def _contains_term(corpus_lower: str, term: str) -> bool:
    """Word-boundary aware match so 'java' never matches 'javascript'."""
    cleaned = term.strip().lower()
    if not cleaned:
        return False
    # Handle C++ / C# / Node.js safely with non-alphanumeric boundaries
    pattern = rf"(?<![a-z0-9+#]){re.escape(cleaned)}(?![a-z0-9+#])"
    return bool(re.search(pattern, corpus_lower))


def _dedupe_skills(skills: list) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for raw in skills or []:
        if not isinstance(raw, str):
            continue
        item = raw.strip()
        key = item.lower()
        if item and key not in seen:
            seen.add(key)
            cleaned.append(item)
    return cleaned


def _parse_json_object(raw_text: str) -> dict:
    text = (raw_text or "").strip()
    try:
        data = json.loads(text)
        if isinstance(data, dict):
            return data
    except json.JSONDecodeError:
        pass

    match = re.search(r"\{.*\}", text, re.DOTALL)
    if match:
        data = json.loads(match.group(0))
        if isinstance(data, dict):
            return data

    raise ValueError("Could not parse structured requirements from job description.")


def extract_job_requirements(job_description: str) -> dict:
    """Use Groq to extract structured required/preferred skills from JD text."""
    client = get_groq_client()
    messages = [
        {"role": "system", "content": _EXTRACT_SYSTEM_PROMPT},
        {"role": "user", "content": f"JOB DESCRIPTION:\n{job_description[:12000]}"},
    ]

    try:
        response = client.chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            temperature=0.0,
            max_completion_tokens=900,
            response_format={"type": "json_object"},
        )
    except Exception:
        # Fallback if a specific model rejects json_object response_format
        response = client.chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            temperature=0.0,
            max_completion_tokens=900,
        )

    parsed = _parse_json_object(response.choices[0].message.content or "")

    required = _dedupe_skills(parsed.get("required_skills", []))
    req_keys = {item.lower() for item in required}
    preferred = [
        item for item in _dedupe_skills(parsed.get("preferred_skills", []))
        if item.lower() not in req_keys
    ]

    try:
        exp_years = max(0.0, float(parsed.get("experience_years_required") or 0))
    except (TypeError, ValueError):
        exp_years = 0.0

    return {
        "role_title": str(parsed.get("role_title") or "Target Role").strip()[:120],
        "required_skills": required,
        "preferred_skills": preferred,
        "experience_years_required": exp_years,
        "experience_summary": str(parsed.get("experience_summary") or "Not specified").strip()[:200],
        "education_required": str(parsed.get("education_required") or "Not specified").strip()[:200],
    }


def _classify_skill(skill: str, corpus_lower: str) -> tuple[str, str]:
    """Return ('match'|'partial'|'missing', reason)."""
    key = skill.strip().lower()

    if _contains_term(corpus_lower, key):
        return "match", f"Found directly in verified profile: '{skill}'"

    for alias in _EXACT_ALIASES.get(key, []):
        if _contains_term(corpus_lower, alias):
            return "match", f"Matched via equivalent verified term: '{alias}'"

    matched_partials = [
        clue for clue in _PARTIAL_EVIDENCE_MAP.get(key, [])
        if _contains_term(corpus_lower, clue)
    ]
    if matched_partials:
        clues = ", ".join(matched_partials[:3])
        return "partial", f"Related verified experience found ({clues}), not full standalone claim"

    return "missing", "No verified evidence found in profile"


def score_requirements_against_text(
    requirements: dict,
    candidate_corpus: str
) -> dict:
    """
    Deterministic, explainable weighted scoring:
      - Required skills:   70% (match=1.0, partial=0.5, missing=0.0)
      - Preferred skills:  20% (match=1.0, partial=0.5, missing=0.0)
      - Experience/Edu:    10% (5 pts experience + 5 pts education)
    If a category has no requirements (e.g., no preferred skills listed),
    active weights are rescaled cleanly to sum to 100%.
    """
    corpus_lower = candidate_corpus.lower()

    matching: list[str] = []
    partial: list[str] = []
    missing: list[str] = []
    skill_details: list[dict] = []

    def eval_group(skills: list[str], importance: str) -> float:
        earned_units = 0.0
        for skill in skills:
            status, reason = _classify_skill(skill, corpus_lower)
            if status == "match":
                matching.append(skill)
                earned_units += 1.0
            elif status == "partial":
                partial.append(skill)
                earned_units += 0.5
            else:
                missing.append(skill)
            skill_details.append({
                "skill": skill,
                "importance": importance,
                "status": status,
                "reason": reason,
            })
        return earned_units / len(skills) if skills else 0.0

    req_skills = requirements.get("required_skills") or []
    pref_skills = requirements.get("preferred_skills") or []

    earned_weight = 0.0
    max_weight = 0.0
    breakdown: dict = {}

    if req_skills:
        req_ratio = eval_group(req_skills, "required")
        earned_weight += req_ratio * 70.0
        max_weight += 70.0
        breakdown["required_skills"] = {
            "weight": 70,
            "score": round(req_ratio * 70.0, 1),
            "ratio": round(req_ratio, 3),
        }

    if pref_skills:
        pref_ratio = eval_group(pref_skills, "preferred")
        earned_weight += pref_ratio * 20.0
        max_weight += 20.0
        breakdown["preferred_skills"] = {
            "weight": 20,
            "score": round(pref_ratio * 20.0, 1),
            "ratio": round(pref_ratio, 3),
        }

    # Experience alignment (5 pts) — strictly grounded in student/intern profile
    exp_years = float(requirements.get("experience_years_required") or 0)
    has_intern = _contains_term(corpus_lower, "intern") or _contains_term(corpus_lower, "internship")
    if exp_years <= 0:
        exp_pts = 5.0
        exp_note = "Entry-level / intern / unspecified experience requirement aligns with verified profile."
    elif exp_years <= 1 and has_intern:
        exp_pts = 2.5
        exp_note = f"JD asks for {exp_years:g} yr; verified profile shows internship + projects (not 1 yr full-time)."
    else:
        exp_pts = 0.5
        exp_note = f"JD asks for {exp_years:g}+ yrs; verified profile does not show multi-year full-time employment."

    # Education alignment (5 pts)
    edu_req = str(requirements.get("education_required") or "").lower()
    has_cs_degree = (
        _contains_term(corpus_lower, "computer science")
        or _contains_term(corpus_lower, "engineering")
    )
    if not edu_req or edu_req == "not specified":
        edu_pts = 5.0
        edu_note = "No strict education requirement specified."
    elif has_cs_degree and any(
        kw in edu_req for kw in ("computer", "cs", "software", "engineering", "bachelor", "b.tech", "degree", "related")
    ):
        edu_pts = 5.0
        edu_note = "Verified Computer Science and Engineering degree (2023-2027, ongoing) matches."
    else:
        edu_pts = 2.5
        edu_note = "Education requirement could not be fully verified against profile."

    earned_weight += exp_pts + edu_pts
    max_weight += 10.0
    breakdown["experience_and_education"] = {
        "weight": 10,
        "score": round(exp_pts + edu_pts, 1),
        "experience_score": exp_pts,
        "experience_note": exp_note,
        "education_score": edu_pts,
        "education_note": edu_note,
    }

    match_score = round((earned_weight / max_weight) * 100) if max_weight > 0 else 0
    match_score = max(0, min(100, match_score))

    return {
        "match_score": match_score,
        "matching_skills": _dedupe_skills(matching),
        "partial_skills": _dedupe_skills(partial),
        "missing_skills": _dedupe_skills(missing),
        "skill_details": skill_details,
        "breakdown": breakdown,
        "scoring_formula": (
            "Weighted score: 70% Required Skills + 20% Preferred Skills + "
            "10% Experience/Education (match=1.0, partial=0.5, missing=0.0). "
            "Missing categories are rescaled to 100%."
        ),
    }


def _fallback_assessment(role_title: str, result: dict) -> str:
    score = result["match_score"]
    matched = ", ".join(result["matching_skills"][:6]) or "none directly matched"
    partial = ", ".join(result["partial_skills"][:4]) or "none"
    missing = ", ".join(result["missing_skills"][:6]) or "none"
    return (
        f"For **{role_title}**, Nandkumar's explainable profile match is **{score}%**. "
        f"Direct verified matches include: {matched}. "
        f"Partial/related matches: {partial}. "
        f"Skills not found in his verified profile: {missing}. "
        "Please contact Nandkumar directly regarding skills not listed or exact role availability."
    )


def generate_assessment(
    requirements: dict,
    scoring: dict,
    candidate_corpus: str
) -> str:
    role_title = requirements.get("role_title", "Target Role")
    try:
        client = get_groq_client()
        summary_input = (
            f"ROLE: {role_title}\n"
            f"COMPUTED MATCH SCORE: {scoring['match_score']}%\n"
            f"MATCHING SKILLS: {scoring['matching_skills']}\n"
            f"PARTIAL SKILLS: {scoring['partial_skills']}\n"
            f"MISSING SKILLS: {scoring['missing_skills']}\n"
            f"EXPERIENCE NOTE: {scoring['breakdown']['experience_and_education']['experience_note']}\n"
            f"EDUCATION NOTE: {scoring['breakdown']['experience_and_education']['education_note']}\n\n"
            "VERIFIED CANDIDATE PROFILE:\n"
            f"{candidate_corpus[:5000]}"
        )
        response = client.chat.completions.create(
            model=settings.groq_model,
            messages=[
                {"role": "system", "content": _ASSESSMENT_SYSTEM_PROMPT},
                {"role": "user", "content": summary_input},
            ],
            temperature=0.1,
            max_completion_tokens=450,
        )
        text = (response.choices[0].message.content or "").strip()
        return text or _fallback_assessment(role_title, scoring)
    except Exception:
        return _fallback_assessment(role_title, scoring)


def evaluate_job_description(job_description: str) -> dict:
    """Full end-to-end explainable JD evaluation pipeline."""
    chunks = get_all_verified_chunks()
    if not chunks:
        raise ValueError(
            "Knowledge base is empty. Upload verified resume/profile documents first."
        )

    candidate_corpus = "\n\n".join(item["text"] for item in chunks)
    requirements = extract_job_requirements(job_description)
    scoring = score_requirements_against_text(requirements, candidate_corpus)
    assessment = generate_assessment(requirements, scoring, candidate_corpus)

    return {
        "role_title": requirements["role_title"],
        "match_score": scoring["match_score"],
        "matching_skills": scoring["matching_skills"],
        "partial_skills": scoring["partial_skills"],
        "missing_skills": scoring["missing_skills"],
        "skill_details": scoring["skill_details"],
        "breakdown": scoring["breakdown"],
        "scoring_formula": scoring["scoring_formula"],
        "requirements": requirements,
        "assessment": assessment,
    }
