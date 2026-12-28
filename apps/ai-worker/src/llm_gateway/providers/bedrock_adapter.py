import json
import logging
import os

import boto3

from src.core.config import settings
from src.llm_gateway.providers.base import BaseLlmProvider

logger = logging.getLogger(__name__)


class BedrockAdapter(BaseLlmProvider):
    def __init__(self) -> None:
        region = settings.bedrock_region or os.environ.get("AWS_REGION") or "ap-southeast-2"
        self.client = boto3.client("bedrock-runtime", region_name=region)
        self.embed_model = settings.bedrock_embed_model
        self.summary_model = (
            settings.bedrock_inference_profile_arn.strip()
            or settings.bedrock_summary_model.strip()
            or "us.amazon.nova-lite-v1:0"
        )

    def complete(self, prompt: str, *, max_tokens: int = 1024) -> str:
        try:
            resp = self.client.converse(
                modelId=self.summary_model,
                messages=[
                    {"role": "user", "content": [{"text": prompt}]},
                ],
                inferenceConfig={"maxTokens": max_tokens, "temperature": 0.2},
            )
            output = resp.get("output", {})
            message = output.get("message", {})
            content = message.get("content", [])
            texts = [c.get("text", "") for c in content if isinstance(c, dict) and "text" in c]
            if texts:
                return "\n".join(texts).strip()
        except Exception as err:
            logger.info(f"Converse API call failed ({err}), falling back to invoke_model")

        body = {
            "messages": [
                {"role": "user", "content": [{"text": prompt}]},
            ],
            "inferenceConfig": {"maxTokens": max_tokens, "temperature": 0.2},
        }
        resp = self.client.invoke_model(
            modelId=self.summary_model,
            body=json.dumps(body),
            contentType="application/json",
            accept="application/json",
        )
        payload = json.loads(resp["body"].read())
        output = payload.get("output") or payload
        message = output.get("message") or {}
        content = message.get("content") or []
        texts = [c.get("text", "") for c in content if isinstance(c, dict)]
        if texts:
            return "\n".join(texts).strip()
        return json.dumps(payload)[:4000]

    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for text in texts:
            resp = self.client.invoke_model(
                modelId=self.embed_model,
                body=json.dumps({"inputText": text[:8000]}),
                contentType="application/json",
                accept="application/json",
            )
            payload = json.loads(resp["body"].read())
            vectors.append(payload.get("embedding") or [])
        return vectors
