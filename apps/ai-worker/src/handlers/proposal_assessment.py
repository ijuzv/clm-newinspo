import json
import logging
import re
import uuid

from src.assessment.citations import (
    accept_benefits,
    accept_finding,
    accept_score,
    parse_json_object,
)
from src.core.config import settings
from src.core.sqs import enqueue_assessment_retry
from src.llm_gateway.gateway import complete, embed

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 15
TERMINAL = {"completed", "failed"}
BUDGET_KEYS = ("budget_type", "currency", "minimum_budget", "maximum_budget")

MEANING = (
    "Judge the meaning, not whether the proposal uses the same words. "
    "Different words still count as fully covered when the proposal actually covers the ask. "
    "Lower the result only when a required number, date, or scope is missing. "
    "Write one short plain sentence a buyer can read. "
    "Do not use tables, bullet grids, pipes, arrows, dashed lines, "
    "or requirement IDs copied from a PDF."
)
COMPLIANCE_EXPLANATION = (
    f"{MEANING} Use MET when the meaning covers the requirement."
)
SCORE_EXPLANATION = (
    f"{MEANING} Give 100 when the meaning covers the criterion. "
    "Do not mention extras."
)
# ponytail: first 8_000 chars in page order, not the whole file; raise the cap if late extras are missed
PASSAGE_CHARS = 8000


def handle(body: dict, conn) -> None:
    proposal_id = body.get("proposalId")
    run_id = body.get("runId")
    rfp_id = body.get("rfpId")
    attempt = int(body.get("attempt") or 0)
    if not proposal_id or not run_id:
        return
    assessment = _assessment(conn, proposal_id)
    if (
        not assessment
        or assessment["status"] != "pending"
        or str(assessment["runId"]) != str(run_id)
    ):
        return
    files = _file_statuses(conn, proposal_id)
    waiting = [row for row in files if (row.get("status") or "") not in TERMINAL]
    if waiting and attempt < MAX_ATTEMPTS:
        if enqueue_assessment_retry(
            proposal_id, rfp_id or assessment["rfpSubmissionId"], run_id, attempt + 1
        ):
            return
    try:
        _assess(conn, assessment, proposal_id, str(run_id))
    except Exception:
        logger.exception("Proposal assessment failed for %s", proposal_id)
        conn.rollback()
        _mark_failed(conn, str(assessment["id"]), str(run_id), "Assessment failed.")


def _assess(conn, assessment: dict, proposal_id: str, run_id: str) -> None:
    rfp_id = str(assessment["rfpSubmissionId"])
    requirements = _requirements(conn, rfp_id)
    answers = _proposal_answers(conn, proposal_id)
    file_ids = _proposal_file_ids(conn, proposal_id)
    findings = []
    for index, requirement in enumerate(requirements):
        chunks = _search_chunks(conn, requirement["text"], file_ids)
        findings.append(
            _classify(requirement, answers, chunks, index)
        )
    criteria = _criteria(conn, rfp_id)
    scores = []
    for criterion in criteria:
        query = " ".join(
            part for part in (criterion["name"], criterion["description"]) if part
        )
        chunks = _search_chunks(conn, query or criterion["name"] or "", file_ids)
        scores.append(_score(criterion, answers, chunks))
    benefits = _benefits(
        criteria, requirements, answers, _proposal_passages(conn, file_ids)
    )
    _save(conn, str(assessment["id"]), run_id, findings, scores, benefits)


def _classify(requirement: dict, answers: list[dict], chunks: list[dict], index: int) -> dict:
    allowed_chunks = {row["id"] for row in chunks}
    allowed_fields = {row["fieldKey"] for row in answers}
    if not allowed_chunks and not allowed_fields:
        return _finding(
            requirement,
            index,
            "INSUFFICIENT_EVIDENCE",
            "No proposal evidence was available.",
            [],
        )
    prompt = (
        "Compare one RFP requirement with the proposal evidence. "
        "Return JSON only: "
        '{"result":"MET|PARTIAL|GAP|INSUFFICIENT_EVIDENCE","explanation":"...",'
        '"citations":[{"chunkId":"..."} or {"fieldKey":"..."}]}. '
        "Cite only ids listed below. Do not invent evidence. "
        f"{COMPLIANCE_EXPLANATION}\n\n"
        f"Requirement ({requirement['label']}):\n{requirement['text'][:4000]}\n\n"
        f"{_evidence_block(answers, chunks)}"
    )
    parsed = accept_finding(
        parse_json_object(complete("PROPOSAL_ASSESSMENT", prompt)),
        allowed_chunks,
        allowed_fields,
    )
    if not parsed:
        return _finding(
            requirement,
            index,
            "INSUFFICIENT_EVIDENCE",
            "The assessment did not cite the supplied evidence.",
            [],
        )
    return _finding(
        requirement,
        index,
        parsed["result"],
        parsed["explanation"],
        _enrich(parsed["citations"], chunks, answers),
    )


def _score(criterion: dict, answers: list[dict], chunks: list[dict]) -> dict:
    allowed_chunks = {row["id"] for row in chunks}
    allowed_fields = {row["fieldKey"] for row in answers}
    base = {
        "evaluationCriteriaId": criterion["id"],
        "suggestedScore": None,
        "explanation": "No proposal evidence was available.",
        "evidence": [],
    }
    if not allowed_chunks and not allowed_fields:
        return base
    prompt = (
        "Score how well the proposal meets this evaluation criterion, from 0 to 100. "
        "Return JSON only: "
        '{"score":0,"explanation":"...","citations":[{"chunkId":"..."} or {"fieldKey":"..."}]}. '
        "Cite only ids listed below. Do not calculate a weighted total. "
        f"{SCORE_EXPLANATION}\n\n"
        f"Criterion: {criterion['name'] or ''}\n{criterion['description'] or ''}\n\n"
        f"{_evidence_block(answers, chunks)}"
    )
    parsed = accept_score(
        parse_json_object(complete("PROPOSAL_ASSESSMENT", prompt)),
        allowed_chunks,
        allowed_fields,
    )
    if not parsed:
        base["explanation"] = "The assessment did not cite the supplied evidence."
        return base
    return {
        "evaluationCriteriaId": criterion["id"],
        "suggestedScore": parsed["score"],
        "explanation": parsed["explanation"],
        "evidence": _enrich(parsed["citations"], chunks, answers),
    }


def _finding(requirement, index, result, explanation, evidence) -> dict:
    return {
        "fieldKey": requirement["fieldKey"],
        "label": requirement["label"],
        "requirementText": requirement["text"][:4000],
        "result": result,
        "explanation": explanation,
        "evidence": evidence,
        "sortOrder": index,
    }


def _enrich(citations: list[dict], chunks: list[dict], answers: list[dict]) -> list[dict]:
    by_chunk = {row["id"]: row for row in chunks}
    by_field = {row["fieldKey"]: row for row in answers}
    enriched = []
    for item in citations:
        if item["kind"] == "chunk":
            src = by_chunk.get(item["chunkId"]) or {}
            enriched.append(
                {
                    "kind": "chunk",
                    "chunkId": item["chunkId"],
                    "page": src.get("page"),
                    "fileName": src.get("file_name"),
                    "quote": (src.get("content") or "")[:400],
                }
            )
        else:
            src = by_field.get(item["fieldKey"]) or {}
            enriched.append(
                {
                    "kind": "field",
                    "fieldKey": item["fieldKey"],
                    "label": src.get("label") or item["fieldKey"],
                    "quote": (src.get("text") or "")[:400],
                }
            )
    return enriched


def _evidence_block(answers: list[dict], chunks: list[dict]) -> str:
    lines = ["Proposal fields:"]
    for row in answers:
        lines.append(f"- fieldKey: {row['fieldKey']}\n{row['text'][:1500]}")
    lines.append("Proposal passages:")
    for row in chunks:
        lines.append(
            f"- chunkId: {row['id']} page: {row.get('page')} file: {row.get('file_name')}\n"
            f"{(row.get('content') or '')[:1200]}"
        )
    return "\n".join(lines)


def _requirements(conn, rfp_id: str) -> list[dict]:
    rows = _richtext_requirements(conn, rfp_id)
    rows.extend(_rfp_file_requirements(conn, rfp_id))
    budget = _budget_requirement(conn, rfp_id)
    if budget:
        rows.append(budget)
    return rows


def _richtext_requirements(conn, rfp_id: str) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT f."fieldKey" AS field_key, f.label, r."valueText" AS value_text
            FROM forms."rfpSubmissionResponses" r
            JOIN forms."formFields" f ON f.id = r."fieldId"
            WHERE r."rfpSubmissionId" = %s
              AND f.required IS TRUE
              AND lower(f.type) = 'richtext'
              AND COALESCE(f."isActive", true)
            ORDER BY f."sortOrder" NULLS LAST, f."fieldKey"
            """,
            (rfp_id,),
        )
        responses = list(cur.fetchall())
    rows = []
    seen = set()
    for response in responses:
        key = (response.get("field_key") or "").strip()
        text = _plain(response.get("value_text"))
        if not key or not text or key in seen:
            continue
        seen.add(key)
        rows.append(
            {
                "fieldKey": key,
                "label": (response.get("label") or key).strip(),
                "text": text,
            }
        )
    return rows


def _rfp_file_requirements(conn, rfp_id: str) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT fa.id::text AS file_id,
                   COALESCE(fa."originalFileName", rd."documentName") AS file_name,
                   string_agg(c.content, E'\n' ORDER BY c."pageNumber", c."chunkNumber") AS text
            FROM forms."rfpDocuments" rd
            JOIN forms."fileAttachments" fa ON fa.id = rd."fileId"
            JOIN ai.documents d
              ON d."fileAttachmentId" = rd."fileId" AND d."isActive" = true
            JOIN ai."documentChunks" c
              ON c."documentId" = d.id AND c."isActive" = true
            WHERE rd."rfpSubmissionId" = %s AND rd."isActive" IS TRUE
            GROUP BY fa.id, fa."originalFileName", rd."documentName"
            ORDER BY MIN(rd."displayOrder") NULLS LAST, fa.id
            """,
            (rfp_id,),
        )
        files = list(cur.fetchall())
    rows = []
    for file in files:
        text = _plain(file.get("text"))
        if not text:
            continue
        name = (file.get("file_name") or "RFP document").strip()
        rows.append(
            {
                "fieldKey": f"rfp_file:{file['file_id']}",
                "label": name,
                "text": text[:4000],
            }
        )
    return rows


def _budget_requirement(conn, rfp_id: str) -> dict | None:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT "budgetType"::text AS budget_type,
                   currency,
                   "maximumBudget"::text AS maximum_budget
            FROM forms."rfpSubmissions"
            WHERE id = %s
            """,
            (rfp_id,),
        )
        parent = cur.fetchone() or {}
        cur.execute(
            """
            SELECT f."fieldKey" AS field_key,
                   r."valueText" AS value_text,
                   r."valueNum" AS value_num
            FROM forms."rfpSubmissionResponses" r
            JOIN forms."formFields" f ON f.id = r."fieldId"
            WHERE r."rfpSubmissionId" = %s
              AND f."fieldKey" = ANY(%s)
            """,
            (rfp_id, list(BUDGET_KEYS)),
        )
        responses = list(cur.fetchall())
    by_key = {row["field_key"]: row for row in responses}
    return _budget_row(
        _budget_kind(
            parent.get("budget_type") or _response_text(by_key.get("budget_type"))
        ),
        _plain(parent.get("currency")) or _response_text(by_key.get("currency")),
        _response_text(by_key.get("minimum_budget")),
        _plain(parent.get("maximum_budget")) or _response_text(by_key.get("maximum_budget")),
    )


def _proposal_answers(conn, proposal_id: str) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT "proposalSummary", "proposedSolution", "proposalAmount"
            FROM forms."proposalSubmissions"
            WHERE id = %s
            """,
            (proposal_id,),
        )
        row = cur.fetchone() or {}
        cur.execute(
            """
            SELECT f."fieldKey" AS field_key,
                   f.label,
                   r."valueText" AS value_text,
                   r."valueNum" AS value_num
            FROM forms."proposalSubmissionResponses" r
            JOIN forms."formFields" f ON f.id = r."fieldId"
            WHERE r."proposalSubmissionId" = %s
              AND COALESCE(f."isActive", true)
            ORDER BY f."sortOrder" NULLS LAST, f."fieldKey"
            """,
            (proposal_id,),
        )
        responses = list(cur.fetchall())
    answers = []
    seen = set()

    def add(key: str, text: str, label: str | None = None) -> None:
        cleaned = _plain(text)
        if not key or not cleaned or cleaned.startswith("[object Object]") or key in seen:
            return
        seen.add(key)
        answers.append({"fieldKey": key, "label": label or key, "text": cleaned})

    add("proposal_summary", row.get("proposalSummary") or "", "Proposal summary")
    add("proposed_response", row.get("proposedSolution") or "", "Proposed solution")
    amount = row.get("proposalAmount")
    if amount is not None:
        add("proposal_amount", str(amount), "Proposal amount")
    for response in responses:
        add(
            (response.get("field_key") or "").strip(),
            _response_text(response),
            (response.get("label") or response.get("field_key") or "").strip(),
        )
    return answers


def _criteria(conn, rfp_id: str) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id::text AS id, "criteriaName" AS name, description
            FROM forms."rfpEvaluationCriteria"
            WHERE "rfpSubmissionId" = %s AND "isActive" IS TRUE
            ORDER BY "createdAt" ASC
            """,
            (rfp_id,),
        )
        return [
            {
                "id": row["id"],
                "name": row.get("name"),
                "description": _plain(row.get("description")),
            }
            for row in cur.fetchall()
        ]


def _search_chunks(conn, query: str, file_ids: list[str]) -> list[dict]:
    text = _plain(query)
    if not text or not file_ids:
        return []
    vectors = embed("EMBEDDING_GENERATION", [text[:8000]])
    if not vectors or not vectors[0]:
        return []
    literal = "[" + ",".join(str(float(value)) for value in vectors[0]) + "]"
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT c.id::text AS id,
                   c."pageNumber" AS page,
                   c.content,
                   fa."originalFileName" AS file_name
            FROM ai."documentChunks" c
            JOIN ai.documents d ON d.id = c."documentId"
            JOIN forms."fileAttachments" fa ON fa.id = d."fileAttachmentId"
            WHERE d."fileAttachmentId"::text = ANY(%s)
              AND c.embedding IS NOT NULL
              AND c."isActive" = true
              AND d."isActive" = true
            ORDER BY c.embedding <=> %s::vector
            LIMIT 8
            """,
            ([str(file_id) for file_id in file_ids], literal),
        )
        return list(cur.fetchall())


def _proposal_file_ids(conn, proposal_id: str) -> list[str]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT "fileId"::text AS file_id
            FROM forms."proposalDocuments"
            WHERE "proposalSubmissionId" = %s AND "isActive" IS TRUE
            """,
            (proposal_id,),
        )
        return [row["file_id"] for row in cur.fetchall()]


def _file_statuses(conn, proposal_id: str) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT d.status
            FROM forms."proposalDocuments" pd
            LEFT JOIN ai.documents d ON d."fileAttachmentId" = pd."fileId"
            WHERE pd."proposalSubmissionId" = %s AND pd."isActive" IS TRUE
            """,
            (proposal_id,),
        )
        return list(cur.fetchall())


def _assessment(conn, proposal_id: str) -> dict | None:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id::text AS id, "rfpSubmissionId"::text AS "rfpSubmissionId",
                   "runId"::text AS "runId", status
            FROM forms."proposalAssessments"
            WHERE "proposalSubmissionId" = %s
            """,
            (proposal_id,),
        )
        return cur.fetchone()


def _benefits(
    criteria: list[dict],
    requirements: list[dict],
    answers: list[dict],
    chunks: list[dict],
) -> list[dict]:
    allowed_chunks = {row["id"] for row in chunks}
    allowed_fields = {row["fieldKey"] for row in answers}
    if not allowed_chunks and not allowed_fields:
        return []
    asked = []
    for criterion in criteria:
        asked.append(
            f"- {criterion.get('name') or ''}: {criterion.get('description') or ''}".strip()
        )
    for requirement in requirements:
        asked.append(f"- {requirement['label']}")
    asked_text = "\n".join(asked) or "(none)"
    prompt = (
        "List extras the proposal offers that the criteria and requirements did not ask for. "
        "Include unrelated extras. "
        "Return JSON only: "
        '{"benefits":[{"text":"...","citations":[{"chunkId":"..."} or {"fieldKey":"..."}]}]}. '
        "Each text is one short plain sentence a buyer can read. "
        "Use an empty benefits array when there are no extras. "
        "Do not restate something that only meets a criterion or requirement. "
        "Cite only ids listed below. Do not invent evidence.\n\n"
        "Already asked:\n"
        f"{asked_text}\n\n"
        f"{_evidence_block(answers, chunks)}"
    )
    parsed = accept_benefits(
        parse_json_object(complete("PROPOSAL_ASSESSMENT", prompt)),
        allowed_chunks,
        allowed_fields,
    )
    return [
        {
            "text": item["text"],
            "evidence": _enrich(item["citations"], chunks, answers),
        }
        for item in parsed
    ]


def _proposal_passages(conn, file_ids: list[str]) -> list[dict]:
    if not file_ids:
        return []
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT c.id::text AS id,
                   c."pageNumber" AS page,
                   c.content,
                   fa."originalFileName" AS file_name
            FROM ai."documentChunks" c
            JOIN ai.documents d ON d.id = c."documentId"
            JOIN forms."fileAttachments" fa ON fa.id = d."fileAttachmentId"
            WHERE d."fileAttachmentId"::text = ANY(%s)
              AND c."isActive" = true
              AND d."isActive" = true
            ORDER BY fa.id, c."pageNumber", c."chunkNumber"
            LIMIT 40
            """,
            ([str(file_id) for file_id in file_ids],),
        )
        rows = list(cur.fetchall())
    kept = []
    used = 0
    for row in rows:
        if used >= PASSAGE_CHARS:
            break
        content = row.get("content") or ""
        clipped = content[: PASSAGE_CHARS - used]
        used += len(clipped)
        kept.append({**row, "content": clipped})
    return kept


def _save(
    conn,
    assessment_id: str,
    run_id: str,
    findings: list[dict],
    scores: list[dict],
    benefits: list[dict],
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT "runId"::text AS "runId"
            FROM forms."proposalAssessments"
            WHERE id = %s
            FOR UPDATE
            """,
            (assessment_id,),
        )
        current = cur.fetchone()
        if not current or current["runId"] != run_id:
            conn.rollback()
            return
        cur.execute(
            'DELETE FROM forms."proposalComplianceFindings" WHERE "assessmentId" = %s',
            (assessment_id,),
        )
        cur.execute(
            'DELETE FROM forms."proposalCriterionScores" WHERE "assessmentId" = %s',
            (assessment_id,),
        )
        for finding in findings:
            cur.execute(
                """
                INSERT INTO forms."proposalComplianceFindings" (
                    id, "assessmentId", "fieldKey", label, "requirementText",
                    result, explanation, evidence, "sortOrder"
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s)
                """,
                (
                    str(uuid.uuid4()),
                    assessment_id,
                    finding["fieldKey"],
                    finding["label"],
                    finding["requirementText"],
                    finding["result"],
                    finding["explanation"],
                    json.dumps(finding["evidence"]),
                    finding["sortOrder"],
                ),
            )
        for score in scores:
            cur.execute(
                """
                INSERT INTO forms."proposalCriterionScores" (
                    id, "assessmentId", "evaluationCriteriaId",
                    "suggestedScore", explanation, evidence
                ) VALUES (%s, %s, %s, %s, %s, %s::jsonb)
                """,
                (
                    str(uuid.uuid4()),
                    assessment_id,
                    score["evaluationCriteriaId"],
                    score["suggestedScore"],
                    score["explanation"],
                    json.dumps(score["evidence"]),
                ),
            )
        cur.execute(
            """
            UPDATE forms."proposalAssessments"
            SET status = 'ready',
                "modelId" = %s,
                "additionalBenefits" = %s::jsonb,
                error = NULL,
                "updatedAt" = now()
            WHERE id = %s AND "runId" = %s
            """,
            (
                settings.bedrock_summary_model,
                json.dumps(benefits),
                assessment_id,
                run_id,
            ),
        )
    conn.commit()


def _mark_failed(conn, assessment_id: str, run_id: str, message: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE forms."proposalAssessments"
            SET status = 'failed', error = %s, "updatedAt" = now()
            WHERE id = %s AND "runId" = %s AND status = 'pending'
            """,
            (message, assessment_id, run_id),
        )
    conn.commit()


def _budget_kind(value) -> str:
    text = _plain(value).lower().replace("_", " ")
    if text in ("fixed", "range"):
        return text
    return ""


def _budget_row(
    kind: str, currency: str, minimum: str, maximum: str
) -> dict | None:
    if kind == "fixed" and not maximum:
        return None
    if kind == "range" and not minimum and not maximum:
        return None
    if kind not in ("fixed", "range"):
        return None
    parts = [f"Budget type: {kind}."]
    if currency:
        parts.append(f"Currency: {currency}.")
    if kind == "range" and minimum:
        parts.append(f"Minimum budget: {minimum}.")
    if maximum:
        label = "Fixed amount" if kind == "fixed" else "Maximum budget"
        parts.append(f"{label}: {maximum}.")
    parts.append("Say whether the proposal price sits inside this budget.")
    return {"fieldKey": "budget", "label": "Budget", "text": " ".join(parts)}


def _response_text(row: dict | None) -> str:
    if not row:
        return ""
    text = _plain(row.get("value_text"))
    if text:
        return text
    number = row.get("value_num")
    if number is None:
        return ""
    return _plain(number)


def _plain(value) -> str:
    if value is None:
        return ""
    text = re.sub(r"<[^>]+>", " ", str(value))
    return re.sub(r"\s+", " ", text).strip()


def _check_budget_rows() -> None:
    fixed = _budget_row("fixed", "USD", "10", "50000")
    assert fixed and "Fixed amount: 50000" in fixed["text"] and "Minimum" not in fixed["text"]
    ranged = _budget_row("range", "AUD", "1000", "9000")
    assert ranged and "Minimum budget: 1000" in ranged["text"]
    assert _budget_row("not disclosed", "USD", "1", "2") is None
    assert _budget_row("to be determined", "", "", "") is None
    assert _budget_row("fixed", "USD", "1", "") is None
    assert _budget_kind("Not_Disclosed") == ""
    assert _budget_kind("range") == "range"


def _check_benefits() -> None:
    chunks = {"c1"}
    fields = {"summary"}
    assert accept_benefits({"benefits": []}, chunks, fields) == []
    kept = accept_benefits(
        {
            "benefits": [
                {"text": "no cite"},
                {"text": "  Phone support. ", "citations": [{"fieldKey": "summary"}]},
                {"text": "bad", "citations": [{"chunkId": "missing"}]},
                *[
                    {"text": f"Extra {index}.", "citations": [{"chunkId": "c1"}]}
                    for index in range(8)
                ],
            ]
        },
        chunks,
        fields,
    )
    assert len(kept) == 6
    assert kept[0]["text"] == "Phone support."
    assert kept[0]["citations"] == [{"kind": "field", "fieldKey": "summary"}]


if __name__ == "__main__":
    _check_budget_rows()
    _check_benefits()
